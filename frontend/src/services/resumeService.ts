import { api } from './api';
import type { ApiSuccessResponse } from '../types/api.types';
import type {
  DeleteResumeData,
  ResumeDetail,
  ResumeSummary,
  ResumeUploadData,
} from '../types/resume.types';

export async function uploadResumeRequest(file: File) {
  const formData = new FormData();
  formData.append('resume', file);

  const response = await api.post<ApiSuccessResponse<ResumeUploadData>>(
    '/resumes/upload',
    formData,
    {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    },
  );

  return response.data.data;
}

export async function getResumes() {
  const response = await api.get<ApiSuccessResponse<ResumeSummary[]>>('/resumes');
  return response.data.data;
}

export async function getResumeById(id: string) {
  const response = await api.get<ApiSuccessResponse<ResumeDetail>>(`/resumes/${id}`);
  return response.data.data;
}

export async function structureResume(id: string) {
  const response = await api.post<ApiSuccessResponse<ResumeDetail>>(`/resumes/${id}/structure`);
  return response.data.data;
}

export async function deleteResume(id: string) {
  const response = await api.delete<ApiSuccessResponse<DeleteResumeData>>(`/resumes/${id}`);
  return response.data.data;
}
