import { HTTP_STATUS } from '../../constants/httpStatus.js';
import { ApiError } from '../../utils/ApiError.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { resumeAnalysisService } from './resumeAnalysis.service.js';

export const createAnalysis = asyncHandler(async (request, response) => {
  if (!request.user) {
    throw new ApiError(HTTP_STATUS.UNAUTHORIZED, 'Authentication is required.', 'AUTH_REQUIRED');
  }

  const analysis = await resumeAnalysisService.createAnalysis(request.user.id, request.body);

  response.status(HTTP_STATUS.CREATED).json({
    success: true,
    message: 'Resume analysis completed successfully.',
    data: analysis,
  });
});

export const listAnalyses = asyncHandler(async (request, response) => {
  if (!request.user) {
    throw new ApiError(HTTP_STATUS.UNAUTHORIZED, 'Authentication is required.', 'AUTH_REQUIRED');
  }

  const resumeId = typeof request.query.resumeId === 'string' ? request.query.resumeId : undefined;
  const analyses = await resumeAnalysisService.listUserAnalyses(request.user.id, resumeId);

  response.status(HTTP_STATUS.OK).json({
    success: true,
    message: 'Analyses fetched successfully.',
    data: analyses,
  });
});

export const getAnalysisById = asyncHandler(async (request, response) => {
  if (!request.user) {
    throw new ApiError(HTTP_STATUS.UNAUTHORIZED, 'Authentication is required.', 'AUTH_REQUIRED');
  }

  const analysis = await resumeAnalysisService.getUserAnalysisById(
    request.user.id,
    request.params.id,
  );

  response.status(HTTP_STATUS.OK).json({
    success: true,
    message: 'Analysis fetched successfully.',
    data: analysis,
  });
});

export const deleteAnalysis = asyncHandler(async (request, response) => {
  if (!request.user) {
    throw new ApiError(HTTP_STATUS.UNAUTHORIZED, 'Authentication is required.', 'AUTH_REQUIRED');
  }

  const result = await resumeAnalysisService.deleteUserAnalysis(
    request.user.id,
    request.params.id,
  );

  response.status(HTTP_STATUS.OK).json({
    success: true,
    message: 'Analysis deleted successfully.',
    data: result,
  });
});
