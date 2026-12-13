import { Types } from 'mongoose';
import { z } from 'zod';

const objectIdSchema = z
  .string({
    required_error: 'ID is required.',
  })
  .trim()
  .refine((value) => Types.ObjectId.isValid(value), {
    message: 'Invalid ObjectId.',
  });

export const createAnalysisBodySchema = z.object({
  resumeId: objectIdSchema,
  jobTitle: z.string().trim().max(200, 'Job title must be at most 200 characters.').optional(),
  jobDescription: z
    .string()
    .trim()
    .max(15000, 'Job description must be at most 15,000 characters.')
    .optional(),
});

export const analysisIdParamsSchema = z.object({
  id: objectIdSchema,
});

export const listAnalysesQuerySchema = z.object({
  resumeId: objectIdSchema.optional(),
});

export type CreateAnalysisBody = z.infer<typeof createAnalysisBodySchema>;
