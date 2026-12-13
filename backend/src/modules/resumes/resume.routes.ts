import { Router } from 'express';
import { authMiddleware } from '../../middleware/auth.middleware.js';
import { uploadResumeFile, validatePdfMagicBytes } from '../../middleware/upload.middleware.js';
import { validateParams } from '../../middleware/validation.middleware.js';
import {
  deleteResume,
  getResumeById,
  listResumes,
  structureResume,
  uploadResume,
} from './resume.controller.js';
import { resumeIdParamsSchema } from './resume.validation.js';

export const resumeRoutes = Router();

resumeRoutes.use(authMiddleware);

resumeRoutes.post('/upload', uploadResumeFile, validatePdfMagicBytes, uploadResume);
resumeRoutes.get('/', listResumes);
resumeRoutes.get('/:id', validateParams(resumeIdParamsSchema), getResumeById);
resumeRoutes.post('/:id/structure', validateParams(resumeIdParamsSchema), structureResume);
resumeRoutes.delete('/:id', validateParams(resumeIdParamsSchema), deleteResume);
