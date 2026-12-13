import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  extractDeterministicHints,
  normalizeResumeText,
  structuredResumeSchema,
} from './resumeStructure.service.js';

describe('resumeStructureService helpers & schema', () => {
  it('normalizes excessive whitespace and line breaks', () => {
    const raw = 'John   Doe\r\n\r\n\r\n\r\nSoftware\t\tEngineer   \r\n';
    const normalized = normalizeResumeText(raw);

    assert.equal(normalized, 'John Doe\n\nSoftware Engineer');
  });

  it('extracts and deduplicates emails and URLs from cleaned text', () => {
    const text = [
      'Contact: john.doe@example.com or backup john.doe@example.com',
      'GitHub: https://github.com/johndoe, Portfolio: https://johndoe.dev/',
      'Duplicate: https://github.com/johndoe',
    ].join('\n');

    const hints = extractDeterministicHints(text);

    assert.deepEqual(hints.emails, ['john.doe@example.com']);
    assert.deepEqual(hints.urls, ['https://github.com/johndoe', 'https://johndoe.dev/']);
  });

  it('accepts a valid structured resume and rejects a malformed payload', () => {
    const validPayload = {
      basics: {
        fullName: 'Jane Doe',
        email: 'jane@example.com',
        phone: null,
        location: 'Hyderabad',
        links: ['https://linkedin.com/in/janedoe'],
      },
      summary: 'Full-stack developer.',
      skills: ['React', 'Node.js'],
      experience: [],
      projects: [
        {
          name: 'Portfolio',
          techStack: ['React'],
          bullets: ['Built responsive UI'],
          link: null,
        },
      ],
      education: [
        {
          degree: 'B.Tech',
          institution: 'XYZ University',
          year: '2026',
          score: '9.0',
        },
      ],
      certifications: [],
      achievements: [],
    };

    const validResult = structuredResumeSchema.safeParse(validPayload);
    assert.equal(validResult.success, true);

    const invalidResult = structuredResumeSchema.safeParse({
      basics: { fullName: 'Jane Doe' },
      skills: 'React, Node.js',
    });
    assert.equal(invalidResult.success, false);
  });
});
