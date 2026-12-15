import { api } from './api';
import type { ApiSuccessResponse } from '../types/api.types';
import type {
  CreateAnalysisPayload,
  DeleteAnalysisData,
  ResumeAnalysisDetail,
  ResumeAnalysisSummary,
} from '../types/analysis.types';

export async function runAnalysis(payload: CreateAnalysisPayload) {
  const response = await api.post<ApiSuccessResponse<ResumeAnalysisDetail>>('/analyses', payload);
  return response.data.data;
}

export async function getAnalyses(resumeId?: string) {
  const response = await api.get<ApiSuccessResponse<ResumeAnalysisSummary[]>>('/analyses', {
    params: resumeId ? { resumeId } : undefined,
  });
  return response.data.data;
}

export async function getAnalysisById(id: string) {
  const response = await api.get<ApiSuccessResponse<ResumeAnalysisDetail>>(`/analyses/${id}`);
  return response.data.data;
}

export async function deleteAnalysis(id: string) {
  const response = await api.delete<ApiSuccessResponse<DeleteAnalysisData>>(`/analyses/${id}`);
  return response.data.data;
}
