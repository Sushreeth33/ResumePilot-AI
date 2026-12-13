import { HTTP_STATUS } from '../../constants/httpStatus.js';
import { ApiError } from '../../utils/ApiError.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { resumeService } from './resume.service.js';

export const uploadResume = asyncHandler(async (request, response) => {
  if (!request.user) {
    throw new ApiError(HTTP_STATUS.UNAUTHORIZED, 'Authentication is required.', 'AUTH_REQUIRED');
  }

  if (!request.file) {
    throw new ApiError(HTTP_STATUS.BAD_REQUEST, 'Resume file is required.', 'RESUME_FILE_REQUIRED');
  }

  const resume = await resumeService.createUploadedResume({
    userId: request.user.id,
    file: request.file,
  });

  response.status(HTTP_STATUS.CREATED).json({
    success: true,
    message: 'Resume uploaded successfully.',
    data: resume,
  });
});

export const listResumes = asyncHandler(async (request, response) => {
  if (!request.user) {
    throw new ApiError(HTTP_STATUS.UNAUTHORIZED, 'Authentication is required.', 'AUTH_REQUIRED');
  }

  const resumes = await resumeService.listUserResumes(request.user.id);

  response.status(HTTP_STATUS.OK).json({
    success: true,
    message: 'Resumes fetched successfully.',
    data: resumes,
  });
});

export const getResumeById = asyncHandler(async (request, response) => {
  if (!request.user) {
    throw new ApiError(HTTP_STATUS.UNAUTHORIZED, 'Authentication is required.', 'AUTH_REQUIRED');
  }

  const resume = await resumeService.getUserResumeById(request.user.id, request.params.id);

  response.status(HTTP_STATUS.OK).json({
    success: true,
    message: 'Resume fetched successfully.',
    data: resume,
  });
});

export const deleteResume = asyncHandler(async (request, response) => {
  if (!request.user) {
    throw new ApiError(HTTP_STATUS.UNAUTHORIZED, 'Authentication is required.', 'AUTH_REQUIRED');
  }

  const result = await resumeService.deleteUserResume(request.user.id, request.params.id);

  response.status(HTTP_STATUS.OK).json({
    success: true,
    message: 'Resume deleted successfully.',
    data: result,
  });
});

export const structureResume = asyncHandler(async (request, response) => {
  if (!request.user) {
    throw new ApiError(HTTP_STATUS.UNAUTHORIZED, 'Authentication is required.', 'AUTH_REQUIRED');
  }

  const resume = await resumeService.structureUserResume(request.user.id, request.params.id);

  response.status(HTTP_STATUS.OK).json({
    success: true,
    message: 'Resume structured successfully.',
    data: resume,
  });
});
