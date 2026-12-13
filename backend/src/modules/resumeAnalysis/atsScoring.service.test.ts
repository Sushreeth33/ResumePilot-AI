import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { StructuredResume } from '../../services/ai/gemini.client.js';
import {
  atsScoringService,
  computeQuantifiedImpact,
} from './atsScoring.service.js';

const strongResume: StructuredResume = {
  basics: {
    fullName: 'Aarav Sharma',
    email: 'aarav@example.com',
    phone: '+91-9876543210',
    location: 'Bengaluru, India',
    links: ['https://github.com/aarav'],
  },
  summary: 'Backend engineer experienced in Node.js, TypeScript, and C++.',
  skills: ['TypeScript', 'Node.js', 'Express', 'MongoDB', 'C++'],
  experience: [
    {
      role: 'Backend Intern',
      company: 'Acme Tech',
      duration: 'May 2025 - Aug 2025',
      bullets: [
        'Engineered REST APIs in Node.js and TypeScript serving 15k+ daily requests with 99.9% uptime.',
        'Optimized MongoDB aggregation queries and C++ worker bindings, reducing latency by 42%.',
      ],
    },
  ],
  projects: [
    {
      name: 'ResumePilot AI',
      techStack: ['Express', 'MongoDB', 'TypeScript'],
      bullets: [
        'Built PDF parsing and ATS scoring pipeline handling 5 MB uploads in under 250ms.',
      ],
      link: 'https://github.com/aarav/resumepilot',
    },
  ],
  education: [
    {
      degree: 'B.Tech in AI & DS',
      institution: 'ABC Institute of Technology',
      year: '2027',
      score: '8.9 CGPA',
    },
  ],
  certifications: [],
  achievements: [],
};

const weakResume: StructuredResume = {
  basics: {
    fullName: 'Test Candidate',
    email: 'weak@example.com',
    phone: null,
    location: null,
    links: [],
  },
  summary: null,
  skills: ['Python', 'Java'],
  experience: [
    {
      role: 'Intern',
      company: 'XYZ',
      duration: null,
      bullets: ['Worked on backend tasks', 'Helped team with bugs'],
    },
  ],
  projects: [],
  education: [],
  certifications: [],
  achievements: [],
};

describe('atsScoringService', () => {
  it('produces reproducible ATS baseline scores for the same resume', () => {
    const first = atsScoringService.computeAtsBaseline(strongResume);
    const second = atsScoringService.computeAtsBaseline(strongResume);

    assert.deepEqual(first, second);
  });

  it('scores a strong quantified resume higher than an unquantified resume', () => {
    const strong = atsScoringService.computeAtsBaseline(strongResume);
    const weak = atsScoringService.computeAtsBaseline(weakResume);

    assert.ok(strong.atsBaselineScore > weak.atsBaselineScore);
    assert.ok(strong.quantifiedImpact > weak.quantifiedImpact);
    assert.ok(strong.sectionCompleteness > weak.sectionCompleteness);
  });

  it('does not treat standalone calendar years like 2024 or 2025 as quantified impact metrics', () => {
    const yearOnlyResume: StructuredResume = {
      ...weakResume,
      experience: [
        {
          role: 'Intern',
          company: 'Acme',
          duration: '2024 - 2025',
          bullets: [
            'Built internal tooling in 2024 for the engineering team.',
            'Maintained documentation throughout 2025.',
          ],
        },
      ],
    };

    assert.equal(computeQuantifiedImpact(yearOnlyResume), 0);
  });

  it('normalizes skill aliases (Node.js/nodejs, C++/cpp) and detects missing JD skills', () => {
    const overlap = atsScoringService.computeJdSkillOverlap(strongResume, [
      'nodejs',
      'cpp',
      'TypeScript',
      'Docker',
      'Kubernetes',
    ]);

    assert.deepEqual(overlap.matchedSkills, ['nodejs', 'cpp', 'TypeScript']);
    assert.deepEqual(overlap.missingSkills, ['Docker', 'Kubernetes']);
    assert.equal(overlap.jdSkillOverlapScore, 24);
  });

  it('clamps computeFinalJdMatchScore within 0 to 100', () => {
    const maxScore = atsScoringService.computeFinalJdMatchScore(100, 40, 45);
    const minScore = atsScoringService.computeFinalJdMatchScore(0, 0, -10);

    assert.equal(maxScore.overallScore, 100);
    assert.equal(maxScore.clampedSemantic, 30);
    assert.equal(minScore.overallScore, 0);
    assert.equal(minScore.clampedSemantic, 0);
  });
});
