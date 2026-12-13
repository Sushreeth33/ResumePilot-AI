import { Schema, model, type HydratedDocument, type Types } from 'mongoose';

export const ANALYSIS_TYPE = {
  ATS_ONLY: 'ATS_ONLY',
  JD_MATCH: 'JD_MATCH',
} as const;

export type AnalysisType = (typeof ANALYSIS_TYPE)[keyof typeof ANALYSIS_TYPE];

export type ScoreBreakdown = {
  sectionCompleteness: number;
  quantifiedImpact: number;
  actionVerbsAndClarity: number;
  keywordAndTechDensity: number;
  atsBaselineScore: number;
  jdSkillOverlapScore: number | null;
  jdSemanticFitScore: number | null;
};

export type JdComparison = {
  matchedSkills: string[];
  missingSkills: string[];
  relevantHighlights: string[];
};

export type AnalysisSuggestion = {
  section: string;
  priority: 'HIGH' | 'MEDIUM' | 'LOW';
  issue: string;
  recommendation: string;
  exampleRewrite: string | null;
};

export type ResumeAnalysis = {
  userId: Types.ObjectId;
  resumeId: Types.ObjectId;
  analysisType: AnalysisType;
  jobTitle: string | null;
  jobDescription: string | null;
  overallScore: number;
  scoreBreakdown: ScoreBreakdown;
  jdComparison: JdComparison | null;
  suggestions: AnalysisSuggestion[];
  modelVersion: string;
  createdAt: Date;
  updatedAt: Date;
};

export type ResumeAnalysisDocument = HydratedDocument<ResumeAnalysis>;

const scoreBreakdownSchema = new Schema<ScoreBreakdown>(
  {
    sectionCompleteness: { type: Number, required: true, min: 0, max: 30 },
    quantifiedImpact: { type: Number, required: true, min: 0, max: 30 },
    actionVerbsAndClarity: { type: Number, required: true, min: 0, max: 20 },
    keywordAndTechDensity: { type: Number, required: true, min: 0, max: 20 },
    atsBaselineScore: { type: Number, required: true, min: 0, max: 100 },
    jdSkillOverlapScore: { type: Number, default: null, min: 0, max: 40 },
    jdSemanticFitScore: { type: Number, default: null, min: 0, max: 30 },
  },
  { _id: false },
);

const jdComparisonSchema = new Schema<JdComparison>(
  {
    matchedSkills: { type: [String], default: [] },
    missingSkills: { type: [String], default: [] },
    relevantHighlights: { type: [String], default: [] },
  },
  { _id: false },
);

const suggestionSchema = new Schema<AnalysisSuggestion>(
  {
    section: { type: String, required: true },
    priority: { type: String, enum: ['HIGH', 'MEDIUM', 'LOW'], required: true },
    issue: { type: String, required: true },
    recommendation: { type: String, required: true },
    exampleRewrite: { type: String, default: null },
  },
  { _id: false },
);

const resumeAnalysisSchema = new Schema<ResumeAnalysis>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    resumeId: {
      type: Schema.Types.ObjectId,
      ref: 'Resume',
      required: true,
    },
    analysisType: {
      type: String,
      enum: Object.values(ANALYSIS_TYPE),
      required: true,
    },
    jobTitle: {
      type: String,
      default: null,
      trim: true,
    },
    jobDescription: {
      type: String,
      default: null,
    },
    overallScore: {
      type: Number,
      required: true,
      min: 0,
      max: 100,
    },
    scoreBreakdown: {
      type: scoreBreakdownSchema,
      required: true,
    },
    jdComparison: {
      type: jdComparisonSchema,
      default: null,
    },
    suggestions: {
      type: [suggestionSchema],
      default: [],
    },
    modelVersion: {
      type: String,
      required: true,
    },
  },
  {
    timestamps: true,
  },
);

resumeAnalysisSchema.index({ userId: 1, resumeId: 1, createdAt: -1 });

export const ResumeAnalysisModel = model<ResumeAnalysis>(
  'ResumeAnalysis',
  resumeAnalysisSchema,
);
