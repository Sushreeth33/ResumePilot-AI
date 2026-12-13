import type { StructuredResume } from '../../services/ai/gemini.client.js';
import type { ScoreBreakdown } from './resumeAnalysis.model.js';

const STRONG_ACTION_VERBS = new Set([
  'accelerated',
  'achieved',
  'architected',
  'automated',
  'built',
  'collaborated',
  'configured',
  'consolidated',
  'constructed',
  'created',
  'decreased',
  'delivered',
  'deployed',
  'designed',
  'developed',
  'devised',
  'diagnosed',
  'directed',
  'documented',
  'drove',
  'eliminated',
  'enabled',
  'engineered',
  'enhanced',
  'established',
  'evaluated',
  'executed',
  'expanded',
  'expedited',
  'facilitated',
  'formulated',
  'founded',
  'generated',
  'hardened',
  'implemented',
  'improved',
  'increased',
  'initiated',
  'integrated',
  'introduced',
  'launched',
  'led',
  'maintained',
  'managed',
  'mentored',
  'migrated',
  'modeled',
  'modernized',
  'monitored',
  'negotiated',
  'operated',
  'optimized',
  'orchestrated',
  'organized',
  'overhauled',
  'pioneered',
  'planned',
  'presented',
  'prevented',
  'produced',
  'programmed',
  'published',
  'rebuilt',
  'reduced',
  'refactored',
  'remediated',
  'reorganized',
  'replaced',
  'researched',
  'resolved',
  'restructured',
  'revamped',
  'scaled',
  'secured',
  'simplified',
  'solved',
  'spearheaded',
  'standardized',
  'streamlined',
  'strengthened',
  'structured',
  'supervised',
  'supported',
  'tested',
  'trained',
  'transformed',
  'tuned',
  'unified',
  'upgraded',
  'validated',
  'verified',
]);

const SKILL_ALIASES: Record<string, string> = {
  js: 'javascript',
  ts: 'typescript',
  py: 'python',
  node: 'nodejs',
  'node.js': 'nodejs',
  'react.js': 'react',
  reactjs: 'react',
  'next.js': 'nextjs',
  'express.js': 'express',
  expressjs: 'express',
  postgres: 'postgresql',
  mongo: 'mongodb',
  k8s: 'kubernetes',
  'c++': 'cpp',
  'c#': 'csharp',
};

const METRIC_PATTERN =
  /(?:\d+(?:\.\d+)?%|\$\s?\d+(?:[.,]\d+)?[kKmMbB]?|\b\d+(?:\.\d+)?x\b|\b\d+(?:,\d{3})+\+?|\b(?!19\d{2}\b|20\d{2}\b)\d+(?:\.\d+)?\s*(?:\+|ms|s|sec|seconds|minutes|hrs|hours|users|requests|req\/s|rps|queries|clients|customers|endpoints|services|pipelines|models|tests|mb|gb|tb|kb|k|m|b)\b)/i;

function normalizeSkillToken(skill: string) {
  const cleaned = skill
    .toLowerCase()
    .replace(/[^a-z0-9.+#/ -]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return SKILL_ALIASES[cleaned] ?? cleaned;
}

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function textContainsSkill(haystackLower: string, skill: string) {
  const normalized = normalizeSkillToken(skill);

  if (!normalized) {
    return false;
  }

  const rawLower = skill.trim().toLowerCase();
  const candidates = new Set([rawLower, normalized]);

  for (const candidate of candidates) {
    const pattern = new RegExp(`(?:^|[^a-z0-9])${escapeRegex(candidate)}(?:$|[^a-z0-9])`, 'i');
    if (pattern.test(haystackLower)) {
      return true;
    }
  }

  return false;
}

export function computeSectionCompleteness(resume: StructuredResume): number {
  let score = 0;

  if (resume.basics.email) score += 4;
  if (resume.basics.phone) score += 3;
  if (resume.basics.links.length > 0 || resume.basics.location) score += 3;
  if (resume.skills.length > 0) score += 7;
  if (resume.experience.length > 0 || resume.projects.length > 0) score += 8;
  if (resume.education.length > 0) score += 5;

  return Math.min(30, score);
}

export function computeQuantifiedImpact(resume: StructuredResume): number {
  const bullets = [
    ...resume.experience.flatMap((exp) => exp.bullets),
    ...resume.projects.flatMap((proj) => proj.bullets),
  ];

  if (bullets.length === 0) {
    return 0;
  }

  const quantifiedCount = bullets.filter((bullet) => METRIC_PATTERN.test(bullet)).length;
  const ratio = quantifiedCount / bullets.length;

  return Math.min(30, Math.round((ratio / 0.65) * 30));
}

export function computeActionVerbsAndClarity(resume: StructuredResume): number {
  const bullets = [
    ...resume.experience.flatMap((exp) => exp.bullets),
    ...resume.projects.flatMap((proj) => proj.bullets),
  ];

  if (bullets.length === 0) {
    return 0;
  }

  let strongVerbCount = 0;
  let conciseCount = 0;

  for (const bullet of bullets) {
    const words = bullet.trim().split(/\s+/).filter(Boolean);
    const firstWord = (words[0] ?? '').toLowerCase().replace(/[^a-z]/g, '');

    if (STRONG_ACTION_VERBS.has(firstWord)) {
      strongVerbCount += 1;
    }

    if (words.length >= 6 && words.length <= 35) {
      conciseCount += 1;
    }
  }

  const verbRatio = strongVerbCount / bullets.length;
  const clarityRatio = conciseCount / bullets.length;

  return Math.min(20, Math.round((verbRatio * 0.6 + clarityRatio * 0.4) * 20));
}

export function computeKeywordAndTechDensity(resume: StructuredResume): number {
  const distinctSkillsMap = new Map<string, string>();

  for (const skill of [...resume.skills, ...resume.projects.flatMap((p) => p.techStack)]) {
    const norm = normalizeSkillToken(skill);
    if (norm && !distinctSkillsMap.has(norm)) {
      distinctSkillsMap.set(norm, skill);
    }
  }

  if (distinctSkillsMap.size === 0) {
    return 0;
  }

  const evidenceCorpus = [
    ...resume.experience.flatMap((e) => e.bullets),
    ...resume.projects.flatMap((p) => p.bullets),
  ]
    .join('\n')
    .toLowerCase();

  let evidencedCount = 0;

  for (const skill of distinctSkillsMap.values()) {
    if (textContainsSkill(evidenceCorpus, skill)) {
      evidencedCount += 1;
    }
  }

  const evidencedRatio = evidencedCount / distinctSkillsMap.size;
  const ratioPoints = evidencedRatio * 14;
  const breadthPoints = Math.min(6, (evidencedCount / 8) * 6);

  return Math.min(20, Math.round(ratioPoints + breadthPoints));
}

export function computeAtsBaseline(resume: StructuredResume): ScoreBreakdown {
  const sectionCompleteness = computeSectionCompleteness(resume);
  const quantifiedImpact = computeQuantifiedImpact(resume);
  const actionVerbsAndClarity = computeActionVerbsAndClarity(resume);
  const keywordAndTechDensity = computeKeywordAndTechDensity(resume);
  const atsBaselineScore =
    sectionCompleteness + quantifiedImpact + actionVerbsAndClarity + keywordAndTechDensity;

  return {
    sectionCompleteness,
    quantifiedImpact,
    actionVerbsAndClarity,
    keywordAndTechDensity,
    atsBaselineScore,
    jdSkillOverlapScore: null,
    jdSemanticFitScore: null,
  };
}

export function computeJdSkillOverlap(resume: StructuredResume, jdSkills: string[]) {
  const uniqueJdSkills: string[] = [];
  const seenJd = new Set<string>();

  for (const raw of jdSkills) {
    const trimmed = raw.trim();
    const norm = normalizeSkillToken(trimmed);
    if (norm && !seenJd.has(norm)) {
      seenJd.add(norm);
      uniqueJdSkills.push(trimmed);
    }
  }

  const resumeNormalizedSkills = new Set(
    [
      ...resume.skills,
      ...resume.projects.flatMap((p) => p.techStack),
    ].map(normalizeSkillToken),
  );

  const resumeEvidenceText = [
    resume.summary ?? '',
    ...resume.skills,
    ...resume.certifications,
    ...resume.experience.flatMap((e) => [e.role, ...e.bullets]),
    ...resume.projects.flatMap((p) => [p.name, ...p.techStack, ...p.bullets]),
  ]
    .join('\n')
    .toLowerCase();

  const matchedSkills: string[] = [];
  const missingSkills: string[] = [];

  for (const jdSkill of uniqueJdSkills) {
    const norm = normalizeSkillToken(jdSkill);
    if (resumeNormalizedSkills.has(norm) || textContainsSkill(resumeEvidenceText, jdSkill)) {
      matchedSkills.push(jdSkill);
    } else {
      missingSkills.push(jdSkill);
    }
  }

  const jdSkillOverlapScore =
    uniqueJdSkills.length === 0
      ? 20
      : Math.min(40, Math.round((matchedSkills.length / uniqueJdSkills.length) * 40));

  return {
    matchedSkills,
    missingSkills,
    jdSkillOverlapScore,
  };
}

export function computeFinalJdMatchScore(
  atsBaselineScore: number,
  jdSkillOverlapScore: number,
  jdSemanticFitScore: number,
) {
  const scaledBaseline = Math.round((atsBaselineScore / 100) * 30);
  const clampedSemantic = Math.min(30, Math.max(0, Math.round(jdSemanticFitScore)));
  const overallScore = Math.min(
    100,
    Math.max(0, scaledBaseline + jdSkillOverlapScore + clampedSemantic),
  );

  return {
    overallScore,
    clampedSemantic,
  };
}

export const atsScoringService = {
  computeAtsBaseline,
  computeJdSkillOverlap,
  computeFinalJdMatchScore,
};
