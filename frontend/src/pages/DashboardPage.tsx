import { useCallback, useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { useDropzone, type FileRejection } from 'react-dropzone';
import { useAuth } from '../hooks/useAuth';
import {
  deleteResume,
  getResumeById,
  getResumes,
  uploadResumeRequest,
} from '../services/resumeService';
import type {
  ResumeDetail,
  ResumeStatus,
  ResumeSummary,
  ResumeUploadData,
} from '../types/resume.types';

const MAX_RESUME_SIZE = 5 * 1024 * 1024;

function formatFileSize(size: number) {
  if (size < 1024 * 1024) {
    return `${(size / 1024).toFixed(1)} KB`;
  }

  return `${(size / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDate(dateString: string) {
  return new Date(dateString).toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

function getStatusBadgeClass(status: ResumeStatus) {
  switch (status) {
    case 'PARSED':
    case 'STRUCTURED':
      return 'bg-emerald-100 text-emerald-800';
    case 'PARSE_FAILED':
    case 'STRUCTURE_FAILED':
      return 'bg-red-100 text-red-800';
    default:
      return 'bg-amber-100 text-amber-800';
  }
}

function getUploadErrorMessage(rejections: FileRejection[]) {
  const firstError = rejections[0]?.errors[0];

  if (!firstError) {
    return 'Unable to select this file. Please try again.';
  }

  if (firstError.code === 'file-invalid-type') {
    return 'Please upload a PDF file only.';
  }

  if (firstError.code === 'file-too-large') {
    return 'Resume file must be 5 MB or smaller.';
  }

  return 'Unable to select this file. Please choose another PDF.';
}

function getFriendlyUploadError(error: unknown) {
  if (axios.isAxiosError(error)) {
    const serverMessage = (error.response?.data as { message?: string } | undefined)?.message;

    if (error.response?.status === 413) {
      return 'Resume file must be 5 MB or smaller.';
    }

    if (error.response?.status === 415 || error.response?.status === 400) {
      return serverMessage || 'Please upload a valid PDF file only.';
    }

    if (!error.response) {
      return 'Network error. Please check that the backend is running and try again.';
    }

    if (serverMessage) {
      return serverMessage;
    }
  }

  if (error instanceof TypeError) {
    return 'Network error. Please check that the backend is running and try again.';
  }

  return 'Upload failed. Please try again.';
}

export function DashboardPage() {
  const { user, logout } = useAuth();
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [latestUpload, setLatestUpload] = useState<ResumeUploadData | null>(null);
  const [errorMessage, setErrorMessage] = useState('');
  const [isUploading, setIsUploading] = useState(false);

  const [resumes, setResumes] = useState<ResumeSummary[]>([]);
  const [isLoadingResumes, setIsLoadingResumes] = useState(true);
  const [listError, setListError] = useState('');

  const [previewResume, setPreviewResume] = useState<ResumeDetail | null>(null);
  const [isLoadingPreview, setIsLoadingPreview] = useState(false);
  const [previewError, setPreviewError] = useState('');
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const fetchResumes = useCallback(async () => {
    try {
      setIsLoadingResumes(true);
      setListError('');
      const data = await getResumes();
      setResumes(data);
    } catch {
      setListError('Unable to load your uploaded resumes. Please refresh and try again.');
    } finally {
      setIsLoadingResumes(false);
    }
  }, []);

  useEffect(() => {
    void fetchResumes();
  }, [fetchResumes]);

  const onDrop = useCallback((acceptedFiles: File[], fileRejections: FileRejection[]) => {
    setLatestUpload(null);

    if (fileRejections.length > 0) {
      setSelectedFile(null);
      setErrorMessage(getUploadErrorMessage(fileRejections));
      return;
    }

    const file = acceptedFiles[0];

    if (!file) {
      return;
    }

    setSelectedFile(file);
    setErrorMessage('');
  }, []);

  const { getRootProps, getInputProps, isDragActive, open } = useDropzone({
    onDrop,
    accept: {
      'application/pdf': ['.pdf'],
    },
    maxFiles: 1,
    maxSize: MAX_RESUME_SIZE,
    multiple: false,
    noClick: true,
    noKeyboard: true,
  });

  const canUpload = useMemo(
    () => Boolean(selectedFile && !isUploading),
    [isUploading, selectedFile],
  );

  async function handleUpload() {
    if (!selectedFile || isUploading) {
      return;
    }

    try {
      setIsUploading(true);
      setErrorMessage('');

      const result = await uploadResumeRequest(selectedFile);

      setLatestUpload(result);
      setSelectedFile(null);
      await fetchResumes();
    } catch (error) {
      setErrorMessage(getFriendlyUploadError(error));
    } finally {
      setIsUploading(false);
    }
  }

  async function handleViewText(resumeId: string) {
    try {
      setIsLoadingPreview(true);
      setPreviewError('');
      const detail = await getResumeById(resumeId);
      setPreviewResume(detail);
    } catch {
      setPreviewError('Failed to load extracted text for this resume.');
    } finally {
      setIsLoadingPreview(false);
    }
  }

  async function handleDelete(resume: ResumeSummary) {
    const confirmed = window.confirm(
      `Delete "${resume.originalName}"? This will permanently remove the resume and its parsed data.`,
    );

    if (!confirmed) {
      return;
    }

    try {
      setDeletingId(resume.resumeId);
      setListError('');
      await deleteResume(resume.resumeId);
      setResumes((current) => current.filter((item) => item.resumeId !== resume.resumeId));

      if (previewResume?.resumeId === resume.resumeId) {
        setPreviewResume(null);
      }

      if (latestUpload?.resumeId === resume.resumeId) {
        setLatestUpload(null);
      }
    } catch {
      setListError('Failed to delete resume. Please try again.');
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <main className="min-h-screen bg-slate-100 px-5 py-8">
      <section className="mx-auto max-w-5xl space-y-6">
        <div className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-semibold uppercase tracking-[0.18em] text-cyan-700">
                Dashboard
              </p>
              <h1 className="mt-3 text-3xl font-semibold text-slate-950">
                Welcome, <span className="text-cyan-700">{user?.name}</span>
              </h1>
              <p className="mt-2 text-sm text-slate-600">
                Upload your PDF resume, inspect extracted text, and manage your saved resumes.
              </p>
            </div>

            <button
              type="button"
              onClick={logout}
              className="rounded-md border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 transition hover:border-slate-400 hover:bg-slate-50"
            >
              Logout
            </button>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="mb-6">
            <p className="text-sm font-semibold uppercase tracking-[0.18em] text-cyan-700">
              Resume Upload
            </p>
            <h2 className="mt-2 text-2xl font-semibold text-slate-950">Upload your resume</h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              Add your latest PDF resume. Analysis features will unlock in the next milestone.
            </p>
          </div>

          <div
            {...getRootProps()}
            className={`flex min-h-56 flex-col items-center justify-center rounded-lg border-2 border-dashed px-5 py-8 text-center transition ${
              isDragActive
                ? 'border-cyan-500 bg-cyan-50'
                : 'border-slate-300 bg-slate-50 hover:border-cyan-400 hover:bg-cyan-50/40'
            }`}
          >
            <input {...getInputProps()} />
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-cyan-100 text-lg font-bold text-cyan-700">
              PDF
            </div>
            <p className="mt-4 text-lg font-semibold text-slate-950">Drag & Drop your Resume</p>
            <button
              type="button"
              onClick={open}
              className="mt-2 text-sm font-semibold text-cyan-700 underline-offset-4 hover:text-cyan-800 hover:underline"
            >
              or Click to Browse
            </button>
            <p className="mt-4 text-sm text-slate-500">Only PDF · Max 5 MB</p>
          </div>

          {selectedFile ? (
            <div className="mt-5 rounded-lg border border-slate-200 bg-white p-4">
              <p className="text-sm font-semibold text-slate-950">Selected File</p>
              <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="break-all text-sm font-medium text-slate-800">
                    {selectedFile.name}
                  </p>
                  <p className="mt-1 text-sm text-slate-500">{formatFileSize(selectedFile.size)}</p>
                </div>
                <button
                  type="button"
                  onClick={handleUpload}
                  disabled={!canUpload}
                  className="rounded-md bg-slate-950 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isUploading ? 'Uploading & Parsing...' : 'Upload Resume'}
                </button>
              </div>
            </div>
          ) : null}

          {errorMessage ? (
            <div className="mt-5 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {errorMessage}
            </div>
          ) : null}

          {latestUpload ? (
            <div
              className={`mt-6 rounded-lg border p-5 ${
                latestUpload.status === 'PARSE_FAILED'
                  ? 'border-red-200 bg-red-50'
                  : 'border-emerald-200 bg-emerald-50'
              }`}
            >
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p
                    className={`text-base font-semibold ${
                      latestUpload.status === 'PARSE_FAILED' ? 'text-red-800' : 'text-emerald-800'
                    }`}
                  >
                    {latestUpload.status === 'PARSE_FAILED'
                      ? 'Uploaded, but PDF text extraction failed'
                      : '✓ Resume Uploaded & Parsed'}
                  </p>
                  <p className="mt-2 break-all text-sm font-medium text-slate-900">
                    {latestUpload.originalName}
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
                    <span
                      className={`rounded-full px-3 py-1 font-semibold ${getStatusBadgeClass(latestUpload.status)}`}
                    >
                      Status: {latestUpload.status}
                    </span>
                    {latestUpload.parserMetadata && latestUpload.status === 'PARSED' ? (
                      <span className="text-slate-600">
                        {latestUpload.parserMetadata.pageCount ?? '?'} page(s) ·{' '}
                        {latestUpload.parserMetadata.wordCount} words
                      </span>
                    ) : null}
                  </div>
                  {latestUpload.parseError ? (
                    <p className="mt-2 text-sm text-red-700">{latestUpload.parseError}</p>
                  ) : null}
                </div>
                <button
                  type="button"
                  disabled
                  className="rounded-md bg-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-600"
                >
                  Analyze Resume
                </button>
              </div>
            </div>
          ) : null}
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="mb-6 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-semibold uppercase tracking-[0.18em] text-cyan-700">
                Your Resumes
              </p>
              <h2 className="mt-2 text-2xl font-semibold text-slate-950">Uploaded Resumes</h2>
            </div>
            <button
              type="button"
              onClick={() => void fetchResumes()}
              disabled={isLoadingResumes}
              className="self-start rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
            >
              {isLoadingResumes ? 'Refreshing...' : 'Refresh'}
            </button>
          </div>

          {listError ? (
            <div className="mb-4 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {listError}
            </div>
          ) : null}

          {previewError ? (
            <div className="mb-4 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {previewError}
            </div>
          ) : null}

          {isLoadingResumes ? (
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-8 text-center text-sm text-slate-600">
              Loading your resumes...
            </div>
          ) : resumes.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-8 text-center text-sm text-slate-600">
              No resumes uploaded yet. Upload a PDF above to get started.
            </div>
          ) : (
            <div className="space-y-3">
              {resumes.map((resume) => (
                <div
                  key={resume.resumeId}
                  className="flex flex-col gap-4 rounded-lg border border-slate-200 bg-slate-50/50 p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="break-all text-sm font-semibold text-slate-900">
                      {resume.originalName}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-600">
                      <span
                        className={`rounded-full px-2.5 py-0.5 font-semibold ${getStatusBadgeClass(resume.status)}`}
                      >
                        {resume.status}
                      </span>
                      <span>{formatFileSize(resume.fileSize)}</span>
                      {resume.parserMetadata?.success ? (
                        <span>
                          {resume.parserMetadata.pageCount ?? '?'} page(s) ·{' '}
                          {resume.parserMetadata.wordCount} words
                        </span>
                      ) : null}
                      <span>Uploaded {formatDate(resume.createdAt)}</span>
                    </div>
                    {resume.parseError ? (
                      <p className="mt-2 text-xs text-red-700">{resume.parseError}</p>
                    ) : null}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleViewText(resume.resumeId)}
                      disabled={isLoadingPreview}
                      className="rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 transition hover:bg-slate-50 disabled:opacity-60"
                    >
                      View Extracted Text
                    </button>
                    <button
                      type="button"
                      disabled
                      className="rounded-md bg-slate-200 px-3 py-2 text-xs font-semibold text-slate-500"
                    >
                      Analyze Resume
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(resume)}
                      disabled={deletingId === resume.resumeId}
                      className="rounded-md border border-red-200 bg-white px-3 py-2 text-xs font-semibold text-red-700 transition hover:bg-red-50 disabled:opacity-60"
                    >
                      {deletingId === resume.resumeId ? 'Deleting...' : 'Delete'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {previewResume ? (
            <div className="mt-6 rounded-lg border border-slate-200 bg-slate-950 p-5 text-slate-100">
              <div className="flex items-center justify-between gap-4 border-b border-slate-800 pb-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-cyan-400">
                    Extracted Text Preview
                  </p>
                  <p className="mt-1 break-all text-sm font-medium text-white">
                    {previewResume.originalName}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewResume(null)}
                  className="rounded-md border border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-300 transition hover:bg-slate-800"
                >
                  Close
                </button>
              </div>
              {previewResume.parsedText ? (
                <pre className="mt-4 max-h-96 overflow-y-auto whitespace-pre-wrap font-mono text-xs leading-6 text-slate-200">
                  {previewResume.parsedText}
                </pre>
              ) : (
                <p className="mt-4 text-sm text-amber-300">
                  {previewResume.parseError || 'No extracted text available for this resume.'}
                </p>
              )}
            </div>
          ) : null}
        </div>
      </section>
    </main>
  );
}
