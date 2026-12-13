import fs from 'node:fs/promises';
import { Types } from 'mongoose';
import { HTTP_STATUS } from '../../constants/httpStatus.js';
import { parsingService } from '../../services/pdf/parsing.service.js';
import { ApiError } from '../../utils/ApiError.js';
import { RESUME_STATUS, ResumeModel, type ResumeDocument } from './resume.model.js';
import { ResumeAnalysisModel } from '../resumeAnalysis/resumeAnalysis.model.js';
import { resumeStructureService } from './resumeStructure.service.js';

type CreateUploadedResumeInput = {
  userId: string;
  file: Express.Multer.File;
};

async function deleteFileSafely(filePath: string) {
  try {
    await fs.unlink(filePath);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      console.error(`Failed to delete resume file "${filePath}":`, error);
    }
  }
}

function toResumeSummary(resume: ResumeDocument) {
  return {
    resumeId: resume._id.toString(),
    originalName: resume.originalFileName,
    fileSize: resume.size,
    mimeType: resume.mimeType,
    status: resume.status,
    parserMetadata: resume.parserMetadata,
    parseError: resume.parseError,
    createdAt: resume.createdAt,
    updatedAt: resume.updatedAt,
  };
}

function toResumeDetail(resume: ResumeDocument) {
  return {
    ...toResumeSummary(resume),
    parsedText: resume.parsedText,
    structuredResume: resume.structuredResume,
  };
}

async function structureResumeDocument(resumeId: string, parsedText: string, throwOnError: boolean) {
  await ResumeModel.findByIdAndUpdate(resumeId, {
    status: RESUME_STATUS.STRUCTURING,
  });

  try {
    const structuredResume = await resumeStructureService.structureResumeText(parsedText);
    const updated = await ResumeModel.findByIdAndUpdate(
      resumeId,
      {
        structuredResume,
        parseError: null,
        status: RESUME_STATUS.STRUCTURED,
      },
      { new: true },
    );

    if (!updated) {
      throw new ApiError(
        HTTP_STATUS.INTERNAL_SERVER_ERROR,
        'Resume not found.',
        'RESUME_NOT_FOUND',
      );
    }

    return updated;
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Resume structuring failed.';
    const failed = await ResumeModel.findByIdAndUpdate(
      resumeId,
      {
        parseError: message,
        status: RESUME_STATUS.STRUCTURE_FAILED,
      },
      { new: true },
    );

    if (throwOnError) {
      throw error;
    }

    if (!failed) {
      throw new ApiError(
        HTTP_STATUS.INTERNAL_SERVER_ERROR,
        'Resume not found.',
        'RESUME_NOT_FOUND',
      );
    }

    return failed;
  }
}

async function createUploadedResume({ userId, file }: CreateUploadedResumeInput) {
  let resume: ResumeDocument;

  try {
    resume = await ResumeModel.create({
      userId: new Types.ObjectId(userId),
      originalFileName: file.originalname,
      storedFileName: file.filename,
      storagePath: file.path,
      mimeType: file.mimetype,
      size: file.size,
    });
  } catch (error) {
    await deleteFileSafely(file.path);

    if (error instanceof ApiError) {
      throw error;
    }

    const message = error instanceof Error ? error.message : 'Failed to save resume metadata.';
    throw new ApiError(
      HTTP_STATUS.INTERNAL_SERVER_ERROR,
      message,
      'RESUME_METADATA_SAVE_FAILED',
    );
  }

  let processedResume = await parseUploadedResume(resume._id.toString(), file.path);

  if (processedResume.status === RESUME_STATUS.PARSED && processedResume.parsedText) {
    processedResume = await structureResumeDocument(
      processedResume._id.toString(),
      processedResume.parsedText,
      false,
    );
  }

  return {
    resumeId: processedResume._id.toString(),
    originalName: processedResume.originalFileName,
    fileSize: processedResume.size,
    status: processedResume.status,
    parserMetadata: processedResume.parserMetadata,
    structuredResume: processedResume.structuredResume,
    parseError: processedResume.parseError,
    createdAt: processedResume.createdAt,
  };
}

async function parseUploadedResume(resumeId: string, filePath: string) {
  await ResumeModel.findByIdAndUpdate(resumeId, {
    status: RESUME_STATUS.PARSING,
  });

  try {
    const parseResult = await parsingService.parsePdf(filePath);

    if (!parseResult.parserMetadata.success) {
      const failedResume = await ResumeModel.findByIdAndUpdate(
        resumeId,
        {
          parsedText: null,
          parseError: parseResult.parserMetadata.error,
          parserMetadata: parseResult.parserMetadata,
          status: RESUME_STATUS.PARSE_FAILED,
        },
        { new: true },
      );

      if (!failedResume) {
        throw new ApiError(
          HTTP_STATUS.INTERNAL_SERVER_ERROR,
          'Resume not found.',
          'RESUME_NOT_FOUND',
        );
      }

      return failedResume;
    }

    const parsedResume = await ResumeModel.findByIdAndUpdate(
      resumeId,
      {
        parsedText: parseResult.parsedText,
        parseError: null,
        parserMetadata: parseResult.parserMetadata,
        status: RESUME_STATUS.PARSED,
      },
      { new: true },
    );

    if (!parsedResume) {
      throw new ApiError(
        HTTP_STATUS.INTERNAL_SERVER_ERROR,
        'Resume not found.',
        'RESUME_NOT_FOUND',
      );
    }

    return parsedResume;
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }

    const failedMetadata = parsingService.createFailedMetadata(error);
    const failedResume = await ResumeModel.findByIdAndUpdate(
      resumeId,
      {
        parsedText: null,
        parseError: failedMetadata.error,
        parserMetadata: failedMetadata,
        status: RESUME_STATUS.PARSE_FAILED,
      },
      { new: true },
    );

    if (!failedResume) {
      throw new ApiError(
        HTTP_STATUS.INTERNAL_SERVER_ERROR,
        'Resume not found.',
        'RESUME_NOT_FOUND',
      );
    }

    return failedResume;
  }
}

async function structureUserResume(userId: string, resumeId: string) {
  const resume = await ResumeModel.findOne({
    _id: new Types.ObjectId(resumeId),
    userId: new Types.ObjectId(userId),
  }).select('-storagePath -storedFileName');

  if (!resume) {
    throw new ApiError(HTTP_STATUS.NOT_FOUND, 'Resume not found.', 'RESUME_NOT_FOUND');
  }

  if (!resume.parsedText || resume.status === RESUME_STATUS.PARSE_FAILED) {
    throw new ApiError(
      HTTP_STATUS.BAD_REQUEST,
      'Resume has no extracted text to structure.',
      'RESUME_NOT_PARSED',
    );
  }

  const structured = await structureResumeDocument(
    resume._id.toString(),
    resume.parsedText,
    true,
  );

  return toResumeDetail(structured);
}

async function listUserResumes(userId: string) {
  const resumes = await ResumeModel.find({ userId: new Types.ObjectId(userId) })
    .select('-parsedText -structuredResume -storagePath -storedFileName')
    .sort({ createdAt: -1 });

  return resumes.map(toResumeSummary);
}

async function getUserResumeById(userId: string, resumeId: string) {
  const resume = await ResumeModel.findOne({
    _id: new Types.ObjectId(resumeId),
    userId: new Types.ObjectId(userId),
  }).select('-storagePath -storedFileName');

  if (!resume) {
    throw new ApiError(HTTP_STATUS.NOT_FOUND, 'Resume not found.', 'RESUME_NOT_FOUND');
  }

  return toResumeDetail(resume);
}

async function deleteUserResume(userId: string, resumeId: string) {
  const resume = await ResumeModel.findOneAndDelete({
    _id: new Types.ObjectId(resumeId),
    userId: new Types.ObjectId(userId),
  });

  if (!resume) {
    throw new ApiError(HTTP_STATUS.NOT_FOUND, 'Resume not found.', 'RESUME_NOT_FOUND');
  }

  await ResumeAnalysisModel.deleteMany({
    resumeId: resume._id,
    userId: resume.userId,
  });

  await deleteFileSafely(resume.storagePath);

  return {
    resumeId: resume._id.toString(),
  };
}

export const resumeService = {
  createUploadedResume,
  structureUserResume,
  listUserResumes,
  getUserResumeById,
  deleteUserResume,
};
