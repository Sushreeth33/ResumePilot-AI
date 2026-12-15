import { GoogleGenAI, ThinkingLevel, type Schema } from '@google/genai';
import type { ZodType } from 'zod';
import { env } from '../../config/env.js';
import { HTTP_STATUS } from '../../constants/httpStatus.js';
import { ApiError } from '../../utils/ApiError.js';

export type StructuredResume = {
  basics: {
    fullName: string | null;
    email: string | null;
    phone: string | null;
    location: string | null;
    links: string[];
  };
  summary: string | null;
  skills: string[];
  experience: Array<{
    role: string;
    company: string;
    duration: string | null;
    bullets: string[];
  }>;
  projects: Array<{
    name: string;
    techStack: string[];
    bullets: string[];
    link: string | null;
  }>;
  education: Array<{
    degree: string;
    institution: string;
    year: string | null;
    score: string | null;
  }>;
  certifications: string[];
  achievements: string[];
};

type GenerateStructuredJsonOptions<T> = {
  systemInstruction: string;
  userPrompt: string;
  responseSchema: Schema;
  zodSchema: ZodType<T>;
};

const GEMINI_REQUEST_TIMEOUT_MS = 60_000;

let cachedClient: GoogleGenAI | null = null;
let cachedApiKey = '';

function getAiClient(): GoogleGenAI {
  if (!env.GEMINI_API_KEY) {
    throw new ApiError(
      HTTP_STATUS.SERVICE_UNAVAILABLE,
      'Gemini API key is not configured.',
      'GEMINI_API_KEY_MISSING',
    );
  }

  if (!cachedClient || cachedApiKey !== env.GEMINI_API_KEY) {
    cachedClient = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
    cachedApiKey = env.GEMINI_API_KEY;
  }

  return cachedClient;
}

async function generateStructuredJson<T>({
  systemInstruction,
  userPrompt,
  responseSchema,
  zodSchema,
}: GenerateStructuredJsonOptions<T>): Promise<T> {
  const ai = getAiClient();
  const startedAt = Date.now();

  console.log(`[Gemini] Starting request model=${env.GEMINI_MODEL} promptChars=${userPrompt.length}`);

  let rawText: string | undefined;

  try {
    const isFlashLite = env.GEMINI_MODEL.toLowerCase().includes('flash-lite');
    const response = await ai.models.generateContent({
      model: env.GEMINI_MODEL,
      contents: userPrompt,
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema,
        ...(isFlashLite ? {} : { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }),
        abortSignal: AbortSignal.timeout(GEMINI_REQUEST_TIMEOUT_MS),
      },
    });

    rawText = response.text;
    console.log(`[Gemini] model=${env.GEMINI_MODEL} finished in ${Date.now() - startedAt}ms`);
  } catch (error) {
    const elapsedMs = Date.now() - startedAt;

    if (error instanceof ApiError) {
      console.error(`[Gemini] model=${env.GEMINI_MODEL} failed in ${elapsedMs}ms: ${error.message}`);
      throw error;
    }

    const isTimeout =
      error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError');
    const message = error instanceof Error ? error.message : 'Gemini API request failed.';

    console.error(
      `[Gemini] model=${env.GEMINI_MODEL} ${isTimeout ? 'timed out' : 'error'} after ${elapsedMs}ms: ${message}`,
    );

    if (isTimeout) {
      throw new ApiError(
        HTTP_STATUS.GATEWAY_TIMEOUT,
        `Gemini API request timed out after ${GEMINI_REQUEST_TIMEOUT_MS / 1000}s.`,
        'AI_TIMEOUT',
      );
    }

    throw new ApiError(HTTP_STATUS.BAD_GATEWAY, message, 'AI_PROVIDER_ERROR');
  }

  if (!rawText) {
    throw new ApiError(
      HTTP_STATUS.BAD_GATEWAY,
      'AI returned an empty response.',
      'AI_INVALID_RESPONSE',
    );
  }

  let parsedJson: unknown;

  try {
    parsedJson = JSON.parse(rawText);
  } catch {
    throw new ApiError(
      HTTP_STATUS.BAD_GATEWAY,
      'AI returned malformed JSON.',
      'AI_INVALID_RESPONSE',
    );
  }

  const validation = zodSchema.safeParse(parsedJson);

  if (!validation.success) {
    throw new ApiError(
      HTTP_STATUS.BAD_GATEWAY,
      'AI response failed schema validation.',
      'AI_INVALID_RESPONSE',
      validation.error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      })),
    );
  }

  return validation.data;
}

export const geminiClient = {
  generateStructuredJson,
};
