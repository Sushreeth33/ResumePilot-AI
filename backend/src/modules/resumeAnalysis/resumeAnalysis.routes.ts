import { Router } from 'express';
import { authMiddleware } from '../../middleware/auth.middleware.js';
import {
  validateBody,
  validateParams,
  validateQuery,
} from '../../middleware/validation.middleware.js';
import {
  createAnalysis,
  deleteAnalysis,
  getAnalysisById,
  listAnalyses,
} from './resumeAnalysis.controller.js';
import {
  analysisIdParamsSchema,
  createAnalysisBodySchema,
  listAnalysesQuerySchema,
} from './resumeAnalysis.validation.js';

export const resumeAnalysisRoutes = Router();

resumeAnalysisRoutes.use(authMiddleware);

resumeAnalysisRoutes.post('/', validateBody(createAnalysisBodySchema), createAnalysis);
resumeAnalysisRoutes.get('/', validateQuery(listAnalysesQuerySchema), listAnalyses);
resumeAnalysisRoutes.get('/:id', validateParams(analysisIdParamsSchema), getAnalysisById);
resumeAnalysisRoutes.delete('/:id', validateParams(analysisIdParamsSchema), deleteAnalysis);
