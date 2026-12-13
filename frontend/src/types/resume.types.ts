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

export type StructuredResume = {
  basics: {
    fullName: string | null;
    email: string | null;
    phone: string | null;
    location: string | null;
    links: string[];
  };
  summary: string | null;
  skills: string[];
  experience: Array<{
    role: string;
    company: string;
    duration: string | null;
    bullets: string[];
  }>;
  projects: Array<{
    name: string;
    techStack: string[];
    bullets: string[];
    link: string | null;
  }>;
  education: Array<{
    degree: string;
    institution: string;
    year: string | null;
    score: string | null;
  }>;
  certifications: string[];
  achievements: string[];
};

export type ResumeUploadData = {
  resumeId: string;
  originalName: string;
  fileSize: number;
  status: ResumeStatus;
  parserMetadata: ParserMetadata | null;
  structuredResume: StructuredResume | null;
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
  structuredResume: StructuredResume | null;
};

export type DeleteResumeData = {
  resumeId: string;
};
