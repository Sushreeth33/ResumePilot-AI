import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import axios from 'axios';
import { Link, useParams } from 'react-router-dom';
import {
  deleteAnalysis,
  getAnalyses,
  getAnalysisById,
  runAnalysis,
} from '../services/analysisService';
import { getResumeById } from '../services/resumeService';
import type {
  AnalysisType,
  ResumeAnalysisDetail,
  ResumeAnalysisSummary,
  SuggestionPriority,
} from '../types/analysis.types';
import type { ResumeDetail } from '../types/resume.types';

const PRIORITY_ORDER: Record<SuggestionPriority, number> = {
  HIGH: 0,
  MEDIUM: 1,
  LOW: 2,
};

function getScoreTone(score: number) {
  if (score >= 75) {
    return {
      text: 'text-emerald-700',
      bg: 'bg-emerald-50',
      border: 'border-emerald-200',
      bar: 'bg-emerald-600',
      ring: 'border-emerald-500',
      label: 'Strong',
    };
  }

  if (score >= 50) {
    return {
      text: 'text-amber-700',
      bg: 'bg-amber-50',
      border: 'border-amber-200',
      bar: 'bg-amber-500',
      ring: 'border-amber-500',
      label: 'Moderate',
    };
  }

  return {
    text: 'text-red-700',
    bg: 'bg-red-50',
    border: 'border-red-200',
    bar: 'bg-red-600',
    ring: 'border-red-500',
    label: 'Needs Work',
  };
}

function getPriorityBadge(priority: SuggestionPriority) {
  switch (priority) {
    case 'HIGH':
      return 'bg-red-100 text-red-800';
    case 'MEDIUM':
      return 'bg-amber-100 text-amber-800';
    case 'LOW':
      return 'bg-slate-200 text-slate-800';
  }
}

function formatTimestamp(dateString: string) {
  return new Date(dateString).toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

function getFriendlyError(error: unknown, fallback: string) {
  if (axios.isAxiosError(error)) {
    const serverMessage = (error.response?.data as { message?: string } | undefined)?.message;
    if (serverMessage) {
      return serverMessage;
    }

    if (!error.response) {
      return 'Network error. Please check that the backend is running and try again.';
    }
  }

  return fallback;
}

type BreakdownBarProps = {
  label: string;
  value: number;
  max: number;
};

function BreakdownBar({ label, value, max }: BreakdownBarProps) {
  const percentage = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;

  return (
    <div>
      <div className="flex items-center justify-between text-sm">
        <span className="font-medium text-slate-700">{label}</span>
        <span className="font-semibold text-slate-900">
          {value} / {max}
        </span>
      </div>
      <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
        <div
          className="h-full rounded-full bg-cyan-600 transition-all"
          style={{ width: `${percentage}%` }}
        />
      </div>
    </div>
  );
}

export function ResumeAnalysisPage() {
  const { id } = useParams<{ id: string }>();
  const [resume, setResume] = useState<ResumeDetail | null>(null);
  const [isLoadingResume, setIsLoadingResume] = useState(true);
  const [pageError, setPageError] = useState('');

  const [showStructuredSummary, setShowStructuredSummary] = useState(false);

  const [mode, setMode] = useState<AnalysisType>('ATS_ONLY');
  const [jobTitle, setJobTitle] = useState('');
  const [jobDescription, setJobDescription] = useState('');
  const [isRunningAnalysis, setIsRunningAnalysis] = useState(false);
  const [analysisError, setAnalysisError] = useState('');

  const [history, setHistory] = useState<ResumeAnalysisSummary[]>([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState(true);
  const [activeAnalysis, setActiveAnalysis] = useState<ResumeAnalysisDetail | null>(null);
  const [isLoadingDetail, setIsLoadingDetail] = useState(false);
  const [deletingAnalysisId, setDeletingAnalysisId] = useState<string | null>(null);

  const loadWorkspace = useCallback(async () => {
    if (!id) {
      setPageError('Missing resume ID.');
      setIsLoadingResume(false);
      setIsLoadingHistory(false);
      return;
    }

    try {
      setIsLoadingResume(true);
      setIsLoadingHistory(true);
      setPageError('');

      const [resumeData, historyData] = await Promise.all([
        getResumeById(id),
        getAnalyses(id),
      ]);

      setResume(resumeData);
      setHistory(historyData);

      if (historyData.length > 0) {
        const latestDetail = await getAnalysisById(historyData[0].analysisId);
        setActiveAnalysis(latestDetail);
      }
    } catch (error) {
      setPageError(getFriendlyError(error, 'Failed to load resume analysis workspace.'));
    } finally {
      setIsLoadingResume(false);
      setIsLoadingHistory(false);
    }
  }, [id]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  async function handleRunAnalysis(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!id || isRunningAnalysis) {
      return;
    }

    if (mode === 'JD_MATCH' && !jobDescription.trim()) {
      setAnalysisError('Please paste a job description to run a JD Match analysis.');
      return;
    }

    try {
      setIsRunningAnalysis(true);
      setAnalysisError('');

      const result = await runAnalysis({
        resumeId: id,
        ...(mode === 'JD_MATCH'
          ? {
              jobTitle: jobTitle.trim() || undefined,
              jobDescription: jobDescription.trim(),
            }
          : {}),
      });

      setActiveAnalysis(result);
      const updatedHistory = await getAnalyses(id);
      setHistory(updatedHistory);
    } catch (error) {
      setAnalysisError(
        getFriendlyError(error, 'Failed to run analysis. Please try again.'),
      );
    } finally {
      setIsRunningAnalysis(false);
    }
  }

  async function handleSelectHistory(analysisId: string) {
    try {
      setIsLoadingDetail(true);
      setAnalysisError('');
      const detail = await getAnalysisById(analysisId);
      setActiveAnalysis(detail);
    } catch (error) {
      setAnalysisError(getFriendlyError(error, 'Failed to load analysis details.'));
    } finally {
      setIsLoadingDetail(false);
    }
  }

  async function handleDeleteHistory(analysisId: string) {
    if (!window.confirm('Delete this analysis run?')) {
      return;
    }

    try {
      setDeletingAnalysisId(analysisId);
      setAnalysisError('');
      await deleteAnalysis(analysisId);

      const remaining = history.filter((item) => item.analysisId !== analysisId);
      setHistory(remaining);

      if (activeAnalysis?.analysisId === analysisId) {
        if (remaining.length > 0) {
          const nextDetail = await getAnalysisById(remaining[0].analysisId);
          setActiveAnalysis(nextDetail);
        } else {
          setActiveAnalysis(null);
        }
      }
    } catch (error) {
      setAnalysisError(getFriendlyError(error, 'Failed to delete analysis.'));
    } finally {
      setDeletingAnalysisId(null);
    }
  }

  const sortedSuggestions = useMemo(() => {
    if (!activeAnalysis) {
      return [];
    }

    return [...activeAnalysis.suggestions].sort(
      (a, b) => PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority],
    );
  }, [activeAnalysis]);

  if (isLoadingResume) {
    return (
      <main className="min-h-screen bg-slate-100 px-5 py-8">
        <div className="mx-auto max-w-6xl rounded-lg border border-slate-200 bg-white p-8 text-center text-sm text-slate-600 shadow-sm">
          Loading analysis workspace...
        </div>
      </main>
    );
  }

  if (pageError || !resume) {
    return (
      <main className="min-h-screen bg-slate-100 px-5 py-8">
        <div className="mx-auto max-w-3xl rounded-lg border border-red-200 bg-white p-8 shadow-sm">
          <p className="text-sm font-semibold text-red-700">{pageError || 'Resume not found.'}</p>
          <Link
            to="/dashboard"
            className="mt-4 inline-block rounded-md bg-slate-950 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
          >
            Back to Dashboard
          </Link>
        </div>
      </main>
    );
  }

  const structured = resume.structuredResume;
  const activeTone = activeAnalysis ? getScoreTone(activeAnalysis.overallScore) : null;

  return (
    <main className="min-h-screen bg-slate-100 px-5 py-8">
      <section className="mx-auto max-w-6xl space-y-6">
        {/* Header & Resume Summary */}
        <div className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <Link
                to="/dashboard"
                className="inline-flex items-center text-sm font-semibold text-cyan-700 hover:text-cyan-800"
              >
                ← Back to Dashboard
              </Link>
              <h1 className="mt-2 break-all text-2xl font-semibold text-slate-950">
                {resume.originalName}
              </h1>
              <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-slate-600">
                <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 font-semibold text-emerald-800">
                  {resume.status}
                </span>
                {structured ? (
                  <>
                    <span>{structured.skills.length} skills detected</span>
                    <span>{structured.experience.length} experience entries</span>
                    <span>{structured.projects.length} projects</span>
                    <span>{structured.education.length} education entries</span>
                  </>
                ) : null}
              </div>
            </div>

            {structured ? (
              <button
                type="button"
                onClick={() => setShowStructuredSummary((prev) => !prev)}
                className="self-start rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 transition hover:bg-slate-50"
              >
                {showStructuredSummary ? 'Hide Structured Summary' : 'View Structured Summary'}
              </button>
            ) : null}
          </div>

          {showStructuredSummary && structured ? (
            <div className="mt-5 grid gap-4 border-t border-slate-200 pt-5 sm:grid-cols-2">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Candidate Info
                </p>
                <p className="mt-1 text-sm font-medium text-slate-900">
                  {structured.basics.fullName || 'Name not detected'}
                </p>
                <p className="text-xs text-slate-600">
                  {[structured.basics.email, structured.basics.phone, structured.basics.location]
                    .filter(Boolean)
                    .join(' · ') || 'No contact details detected'}
                </p>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Detected Skills ({structured.skills.length})
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {structured.skills.length > 0 ? (
                    structured.skills.map((skill) => (
                      <span
                        key={skill}
                        className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700"
                      >
                        {skill}
                      </span>
                    ))
                  ) : (
                    <span className="text-xs text-slate-500">No skills detected</span>
                  )}
                </div>
              </div>
            </div>
          ) : null}
        </div>

        <div className="grid gap-6 lg:grid-cols-3">
          {/* Left / Main Column: Run Analysis + Results */}
          <div className="space-y-6 lg:col-span-2">
            {/* Run Analysis Panel */}
            <div className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-cyan-700">
                Run Analysis
              </p>
              <h2 className="mt-1 text-xl font-semibold text-slate-950">
                Evaluate ATS Readiness or Match a Job Description
              </h2>

              <div className="mt-4 flex rounded-md border border-slate-200 bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => {
                    setMode('ATS_ONLY');
                    setAnalysisError('');
                  }}
                  className={`flex-1 rounded px-3 py-2 text-sm font-semibold transition ${
                    mode === 'ATS_ONLY'
                      ? 'bg-white text-slate-950 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  General ATS Check
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('JD_MATCH');
                    setAnalysisError('');
                  }}
                  className={`flex-1 rounded px-3 py-2 text-sm font-semibold transition ${
                    mode === 'JD_MATCH'
                      ? 'bg-white text-slate-950 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Job Description Match
                </button>
              </div>

              <form onSubmit={handleRunAnalysis} className="mt-5 space-y-4">
                {mode === 'JD_MATCH' ? (
                  <>
                    <div>
                      <label
                        htmlFor="jobTitle"
                        className="block text-sm font-medium text-slate-800"
                      >
                        Job Title <span className="text-slate-400">(optional)</span>
                      </label>
                      <input
                        id="jobTitle"
                        type="text"
                        value={jobTitle}
                        onChange={(e) => setJobTitle(e.target.value)}
                        placeholder="e.g. Backend Software Engineer Intern"
                        maxLength={200}
                        className="mt-1.5 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-cyan-600 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="jobDescription"
                        className="block text-sm font-medium text-slate-800"
                      >
                        Job Description
                      </label>
                      <textarea
                        id="jobDescription"
                        rows={6}
                        value={jobDescription}
                        onChange={(e) => setJobDescription(e.target.value)}
                        placeholder="Paste the full job description here..."
                        maxLength={15000}
                        className="mt-1.5 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-cyan-600 focus:outline-none"
                      />
                    </div>
                  </>
                ) : (
                  <p className="text-sm text-slate-600">
                    Runs a deterministic ATS rubric across section completeness, quantified impact,
                    action verbs, and evidenced skills, paired with grounded Gemini improvement
                    suggestions.
                  </p>
                )}

                {analysisError ? (
                  <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                    {analysisError}
                  </div>
                ) : null}

                <button
                  type="submit"
                  disabled={isRunningAnalysis}
                  className="rounded-md bg-slate-950 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isRunningAnalysis ? 'Analyzing with Gemini...' : 'Run Analysis'}
                </button>
              </form>
            </div>

            {/* Active Analysis Results */}
            {isLoadingDetail ? (
              <div className="rounded-lg border border-slate-200 bg-white p-8 text-center text-sm text-slate-600 shadow-sm">
                Loading analysis details...
              </div>
            ) : activeAnalysis && activeTone ? (
              <div className="space-y-6">
                {/* Overall Score Card */}
                <div className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
                  <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-slate-900 px-3 py-1 text-xs font-semibold text-white">
                          {activeAnalysis.analysisType === 'JD_MATCH' ? 'JD Match' : 'ATS Check'}
                        </span>
                        {activeAnalysis.jobTitle ? (
                          <span className="text-sm font-semibold text-slate-800">
                            {activeAnalysis.jobTitle}
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-2 text-xs text-slate-500">
                        Evaluated {formatTimestamp(activeAnalysis.createdAt)} · Model{' '}
                        {activeAnalysis.modelVersion}
                      </p>
                    </div>

                    <div
                      className={`flex items-center gap-4 rounded-lg border px-5 py-3 ${activeTone.bg} ${activeTone.border}`}
                    >
                      <div
                        className={`flex h-16 w-16 items-center justify-center rounded-full border-4 bg-white text-2xl font-bold ${activeTone.ring} ${activeTone.text}`}
                      >
                        {activeAnalysis.overallScore}
                      </div>
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                          Overall Score
                        </p>
                        <p className={`text-base font-bold ${activeTone.text}`}>
                          {activeTone.label} ({activeAnalysis.overallScore}/100)
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Score Breakdown */}
                  <div className="mt-6 border-t border-slate-200 pt-5">
                    <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-700">
                      Explainable Score Breakdown
                    </h3>
                    <div className="mt-4 grid gap-4 sm:grid-cols-2">
                      <BreakdownBar
                        label="Section Completeness"
                        value={activeAnalysis.scoreBreakdown.sectionCompleteness}
                        max={30}
                      />
                      <BreakdownBar
                        label="Quantified Impact"
                        value={activeAnalysis.scoreBreakdown.quantifiedImpact}
                        max={30}
                      />
                      <BreakdownBar
                        label="Action Verbs & Clarity"
                        value={activeAnalysis.scoreBreakdown.actionVerbsAndClarity}
                        max={20}
                      />
                      <BreakdownBar
                        label="Keyword & Tech Density"
                        value={activeAnalysis.scoreBreakdown.keywordAndTechDensity}
                        max={20}
                      />
                      {activeAnalysis.analysisType === 'JD_MATCH' &&
                      activeAnalysis.scoreBreakdown.jdSkillOverlapScore !== null &&
                      activeAnalysis.scoreBreakdown.jdSemanticFitScore !== null ? (
                        <>
                          <BreakdownBar
                            label="JD Skill Overlap"
                            value={activeAnalysis.scoreBreakdown.jdSkillOverlapScore}
                            max={40}
                          />
                          <BreakdownBar
                            label="Semantic Role Fit"
                            value={activeAnalysis.scoreBreakdown.jdSemanticFitScore}
                            max={30}
                          />
                        </>
                      ) : null}
                    </div>
                  </div>
                </div>

                {/* JD Comparison */}
                {activeAnalysis.analysisType === 'JD_MATCH' && activeAnalysis.jdComparison ? (
                  <div className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
                    <h3 className="text-lg font-semibold text-slate-950">
                      Job Description Comparison
                    </h3>

                    <div className="mt-4 grid gap-5 sm:grid-cols-2">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
                          Matched Skills ({activeAnalysis.jdComparison.matchedSkills.length})
                        </p>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {activeAnalysis.jdComparison.matchedSkills.length > 0 ? (
                            activeAnalysis.jdComparison.matchedSkills.map((skill) => (
                              <span
                                key={skill}
                                className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800"
                              >
                                {skill}
                              </span>
                            ))
                          ) : (
                            <span className="text-xs text-slate-500">None matched</span>
                          )}
                        </div>
                      </div>

                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wider text-red-700">
                          Missing Skills ({activeAnalysis.jdComparison.missingSkills.length})
                        </p>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {activeAnalysis.jdComparison.missingSkills.length > 0 ? (
                            activeAnalysis.jdComparison.missingSkills.map((skill) => (
                              <span
                                key={skill}
                                className="rounded-full bg-red-100 px-3 py-1 text-xs font-semibold text-red-800"
                              >
                                {skill}
                              </span>
                            ))
                          ) : (
                            <span className="text-xs text-slate-500">No missing skills!</span>
                          )}
                        </div>
                      </div>
                    </div>

                    {activeAnalysis.jdComparison.relevantHighlights.length > 0 ? (
                      <div className="mt-5 border-t border-slate-200 pt-4">
                        <p className="text-xs font-semibold uppercase tracking-wider text-slate-700">
                          Relevant Highlights From Your Resume
                        </p>
                        <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm text-slate-700">
                          {activeAnalysis.jdComparison.relevantHighlights.map((highlight, idx) => (
                            <li key={idx}>{highlight}</li>
                          ))}
                        </ul>
                      </div>
                    ) : null}
                  </div>
                ) : null}

                {/* Grounded AI Suggestions */}
                <div className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
                  <h3 className="text-lg font-semibold text-slate-950">
                    Grounded Improvement Suggestions ({sortedSuggestions.length})
                  </h3>

                  {sortedSuggestions.length === 0 ? (
                    <p className="mt-3 text-sm text-slate-600">
                      No suggestions generated for this analysis.
                    </p>
                  ) : (
                    <div className="mt-4 space-y-4">
                      {sortedSuggestions.map((item, idx) => (
                        <div
                          key={`${item.section}-${idx}`}
                          className="rounded-lg border border-slate-200 bg-slate-50/70 p-4"
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${getPriorityBadge(item.priority)}`}
                            >
                              {item.priority}
                            </span>
                            <span className="text-xs font-semibold uppercase tracking-wider text-cyan-800">
                              {item.section}
                            </span>
                          </div>
                          <p className="mt-2 text-sm font-semibold text-slate-900">{item.issue}</p>
                          <p className="mt-1 text-sm text-slate-700">{item.recommendation}</p>
                          {item.exampleRewrite ? (
                            <div className="mt-3 rounded-md border border-cyan-200 bg-cyan-50/70 p-3">
                              <p className="text-xs font-semibold uppercase tracking-wider text-cyan-800">
                                Example Grounded Rewrite
                              </p>
                              <p className="mt-1 text-sm text-slate-900">{item.exampleRewrite}</p>
                            </div>
                          ) : null}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="rounded-lg border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-600">
                No analysis run yet for this resume. Choose a mode above and click{' '}
                <span className="font-semibold text-slate-900">Run Analysis</span>.
              </div>
            )}
          </div>

          {/* Right Sidebar: Past Analyses History */}
          <aside className="space-y-4">
            <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-cyan-700">
                History
              </p>
              <h2 className="mt-1 text-lg font-semibold text-slate-950">Past Analyses</h2>

              {isLoadingHistory ? (
                <p className="mt-4 text-sm text-slate-500">Loading history...</p>
              ) : history.length === 0 ? (
                <p className="mt-4 text-sm text-slate-500">
                  No past analyses for this resume yet.
                </p>
              ) : (
                <div className="mt-4 space-y-2.5">
                  {history.map((item) => {
                    const isSelected = activeAnalysis?.analysisId === item.analysisId;
                    const tone = getScoreTone(item.overallScore);

                    return (
                      <div
                        key={item.analysisId}
                        className={`rounded-lg border p-3 transition ${
                          isSelected
                            ? 'border-cyan-600 bg-cyan-50/60'
                            : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => void handleSelectHistory(item.analysisId)}
                          className="w-full text-left"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="rounded bg-slate-900 px-2 py-0.5 text-[11px] font-semibold text-white">
                              {item.analysisType === 'JD_MATCH' ? 'JD Match' : 'ATS Check'}
                            </span>
                            <span className={`text-sm font-bold ${tone.text}`}>
                              {item.overallScore}/100
                            </span>
                          </div>
                          {item.jobTitle ? (
                            <p className="mt-1.5 truncate text-xs font-semibold text-slate-900">
                              {item.jobTitle}
                            </p>
                          ) : null}
                          <p className="mt-1 text-[11px] text-slate-500">
                            {formatTimestamp(item.createdAt)}
                          </p>
                        </button>
                        <div className="mt-2 flex justify-end border-t border-slate-100 pt-2">
                          <button
                            type="button"
                            onClick={() => void handleDeleteHistory(item.analysisId)}
                            disabled={deletingAnalysisId === item.analysisId}
                            className="text-[11px] font-semibold text-red-600 hover:text-red-700 disabled:opacity-60"
                          >
                            {deletingAnalysisId === item.analysisId ? 'Deleting...' : 'Delete'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </aside>
        </div>
      </section>
    </main>
  );
}
