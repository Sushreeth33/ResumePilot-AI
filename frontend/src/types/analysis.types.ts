export type AnalysisType = 'ATS_ONLY' | 'JD_MATCH';

export type SuggestionPriority = 'HIGH' | 'MEDIUM' | 'LOW';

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
  priority: SuggestionPriority;
  issue: string;
  recommendation: string;
  exampleRewrite: string | null;
};

export type ResumeAnalysisSummary = {
  analysisId: string;
  resumeId: string;
  analysisType: AnalysisType;
  jobTitle: string | null;
  overallScore: number;
  scoreBreakdown: ScoreBreakdown;
  jdComparison: JdComparison | null;
  suggestionsCount: number;
  modelVersion: string;
  createdAt: string;
  updatedAt: string;
};

export type ResumeAnalysisDetail = {
  analysisId: string;
  resumeId: string;
  analysisType: AnalysisType;
  jobTitle: string | null;
  jobDescription: string | null;
  overallScore: number;
  scoreBreakdown: ScoreBreakdown;
  jdComparison: JdComparison | null;
  suggestions: AnalysisSuggestion[];
  modelVersion: string;
  createdAt: string;
  updatedAt: string;
};

export type CreateAnalysisPayload = {
  resumeId: string;
  jobTitle?: string;
  jobDescription?: string;
};

export type DeleteAnalysisData = {
  analysisId: string;
};
