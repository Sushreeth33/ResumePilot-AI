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

export type GenerateStructuredJsonResult<T> = {
  data: T;
  modelUsed: string;
};

const GEMINI_REQUEST_TIMEOUT_MS = 60_000;
const RETRY_DELAY_MS = 1_200;
const FALLBACK_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.8-flash', 'gemini-4-hydrogen'];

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

function getCandidateModels(): string[] {
  return Array.from(
    new Set([env.GEMINI_MODEL, ...FALLBACK_MODELS].map((m) => m.trim()).filter(Boolean)),
  );
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

type ErrorClassification = {
  isTransient: boolean;
  apiError: ApiError;
  logReason: string;
};

function classifyProviderError(error: unknown): ErrorClassification {
  if (error instanceof ApiError) {
    return {
      isTransient: false,
      apiError: error,
      logReason: `${error.errorCode}: ${error.message}`,
    };
  }

  const rawMessage = error instanceof Error ? error.message : String(error);
  const status =
    typeof error === 'object' && error !== null && 'status' in error
      ? Number((error as { status?: unknown }).status)
      : undefined;

  const isTimeout =
    error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError');
  if (isTimeout) {
    return {
      isTransient: true,
      apiError: new ApiError(
        HTTP_STATUS.GATEWAY_TIMEOUT,
        'AI request timed out. Please try again.',
        'AI_TIMEOUT',
      ),
      logReason: `TimeoutError (${GEMINI_REQUEST_TIMEOUT_MS}ms)`,
    };
  }

  const isServiceUnavailable =
    status === 503 || /\b503\b|UNAVAILABLE|high demand/i.test(rawMessage);
  if (isServiceUnavailable) {
    return {
      isTransient: true,
      apiError: new ApiError(
        HTTP_STATUS.SERVICE_UNAVAILABLE,
        'AI service is temporarily busy due to high demand. Please try again in a few seconds.',
        'AI_SERVICE_UNAVAILABLE',
      ),
      logReason: '503 UNAVAILABLE',
    };
  }

  const isRateLimited =
    status === 429 || /\b429\b|RESOURCE_EXHAUSTED|rate limit|quota/i.test(rawMessage);
  if (isRateLimited) {
    return {
      isTransient: true,
      apiError: new ApiError(
        HTTP_STATUS.TOO_MANY_REQUESTS,
        'AI rate limit reached. Please wait a moment and try again.',
        'AI_RATE_LIMITED',
      ),
      logReason: '429 RESOURCE_EXHAUSTED',
    };
  }

  return {
    isTransient: false,
    apiError: new ApiError(
      HTTP_STATUS.BAD_GATEWAY,
      'AI service failed to process the request. Please try again.',
      'AI_PROVIDER_ERROR',
    ),
    logReason: rawMessage.slice(0, 200),
  };
}

async function callModelOnce(
  ai: GoogleGenAI,
  modelName: string,
  systemInstruction: string,
  userPrompt: string,
  responseSchema: Schema,
): Promise<string | undefined> {
  const isFlashLite = modelName.toLowerCase().includes('flash-lite');
  const response = await ai.models.generateContent({
    model: modelName,
    contents: userPrompt,
    config: {
      systemInstruction,
      responseMimeType: 'application/json',
      responseSchema,
      ...(isFlashLite ? {} : { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }),
      abortSignal: AbortSignal.timeout(GEMINI_REQUEST_TIMEOUT_MS),
    },
  });

  return response.text;
}

async function generateStructuredJson<T>({
  systemInstruction,
  userPrompt,
  responseSchema,
  zodSchema,
}: GenerateStructuredJsonOptions<T>): Promise<GenerateStructuredJsonResult<T>> {
  const ai = getAiClient();
  const candidates = getCandidateModels();

  let rawText: string | undefined;
  let modelUsed = candidates[0];
  let lastError: ApiError | null = null;

  for (const candidateModel of candidates) {
    let modelSucceeded = false;

    for (let attempt = 1; attempt <= 2; attempt += 1) {
      const startedAt = Date.now();
      console.log(
        `[Gemini] Starting request model=${candidateModel} attempt=${attempt} promptChars=${userPrompt.length}`,
      );

      try {
        rawText = await callModelOnce(
          ai,
          candidateModel,
          systemInstruction,
          userPrompt,
          responseSchema,
        );
        modelUsed = candidateModel;
        modelSucceeded = true;
        console.log(
          `[Gemini] model=${candidateModel} finished in ${Date.now() - startedAt}ms`,
        );
        break;
      } catch (error) {
        const elapsedMs = Date.now() - startedAt;
        const classified = classifyProviderError(error);
        lastError = classified.apiError;

        console.error(
          `[Gemini] model=${candidateModel} attempt=${attempt} failed in ${elapsedMs}ms: ${classified.logReason}`,
        );

        if (!classified.isTransient) {
          throw classified.apiError;
        }

        if (attempt === 1) {
          await sleep(RETRY_DELAY_MS);
        }
      }
    }

    if (modelSucceeded) {
      break;
    }
  }

  if (rawText === undefined) {
    throw (
      lastError ??
      new ApiError(
        HTTP_STATUS.SERVICE_UNAVAILABLE,
        'AI service is temporarily busy due to high demand. Please try again in a few seconds.',
        'AI_SERVICE_UNAVAILABLE',
      )
    );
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

  return {
    data: validation.data,
    modelUsed,
  };
}

export const geminiClient = {
  generateStructuredJson,
};
