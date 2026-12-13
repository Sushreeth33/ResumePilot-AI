import { Types } from 'mongoose';
import { z } from 'zod';

export const resumeIdParamsSchema = z.object({
  id: z
    .string({
      required_error: 'Resume ID is required.',
    })
    .trim()
    .refine((value) => Types.ObjectId.isValid(value), {
      message: 'Invalid resume ID.',
    }),
});

export type ResumeIdParams = z.infer<typeof resumeIdParamsSchema>;
