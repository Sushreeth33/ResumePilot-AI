export type ResumeStatus =
  | 'UPLOADED'
  | 'PARSING'
  | 'PARSED'
  | 'PARSE_FAILED'
  | 'STRUCTURING'
  | 'STRUCTURED'
  | 'STRUCTURE_FAILED';

export type ParserMetadata = {
  parser: 'pdf-parse';
  pageCount: number | null;
  wordCount: number;
  characterCount: number;
  parsedAt: string;
  success: boolean;
  error: string | null;
};

export type ResumeUploadData = {
  resumeId: string;
  originalName: string;
  fileSize: number;
  status: ResumeStatus;
  parserMetadata: ParserMetadata | null;
  parseError: string | null;
  createdAt: string;
};

export type ResumeSummary = {
  resumeId: string;
  originalName: string;
  fileSize: number;
  mimeType: string;
  status: ResumeStatus;
  parserMetadata: ParserMetadata | null;
  parseError: string | null;
  createdAt: string;
  updatedAt: string;
};

export type ResumeDetail = ResumeSummary & {
  parsedText: string | null;
};

export type DeleteResumeData = {
  resumeId: string;
};
