import { describe, it, expect } from 'vitest';
import { decisionPointSchema, stanceSchema, decisionExtractionSchema } from './types';
import {
  buildDecisionExtractionSystemPrompt,
  buildDecisionExtractionUserPrompt,
} from './prompts/decision-extraction';
import type { PreparedExtraction } from '@/types/sources';

describe('decision extraction schemas', () => {
  it('validates a well-formed decision point', () => {
    const result = decisionPointSchema.safeParse({
      topic: 'auth approach',
      position: 'Use OAuth2 instead of session-based auth',
      confidence: 'explicit_decision',
      timestamp: '2026-03-10',
      author: 'Sarah Chen',
      attribution: {
        sourceType: 'slack',
        url: 'https://slack.com/archives/C123/p456',
        timestamp: '2026-03-10',
        author: 'Sarah Chen',
      },
    });
    expect(result.success).toBe(true);
  });

  it('validates a decision point without optional fields', () => {
    const result = decisionPointSchema.safeParse({
      topic: 'caching strategy',
      position: 'Maybe we should use Redis',
      confidence: 'suggestion',
      attribution: {
        sourceType: 'slack',
        url: 'https://slack.com/archives/C123/p789',
      },
    });
    expect(result.success).toBe(true);
  });

  it('rejects invalid confidence level', () => {
    const result = decisionPointSchema.safeParse({
      topic: 'auth',
      position: 'Use OAuth',
      confidence: 'maybe',
      attribution: { sourceType: 'slack', url: 'https://example.com' },
    });
    expect(result.success).toBe(false);
  });

  it('validates a well-formed stance', () => {
    const result = stanceSchema.safeParse({
      person: 'Sarah Chen',
      topic: 'auth approach',
      position: 'Strongly favors OAuth2 for security reasons',
      evidence: 'We should definitely go with OAuth2 - session tokens are a liability',
      timestamp: '2026-03-10',
      attribution: {
        sourceType: 'slack',
        url: 'https://slack.com/archives/C123/p456',
        timestamp: '2026-03-10',
        author: 'Sarah Chen',
      },
    });
    expect(result.success).toBe(true);
  });

  it('validates a complete decision extraction result', () => {
    const result = decisionExtractionSchema.safeParse({
      decisions: [{
        topic: 'auth approach',
        position: 'Use OAuth2',
        confidence: 'explicit_decision',
        attribution: { sourceType: 'jira', url: 'https://jira.com/TEST-1' },
      }],
      stances: [{
        person: 'Sarah Chen',
        topic: 'auth approach',
        position: 'Pro-OAuth2',
        evidence: 'OAuth2 is the way to go',
        attribution: { sourceType: 'slack', url: 'https://slack.com/msg' },
      }],
    });
    expect(result.success).toBe(true);
  });
});

describe('decision extraction prompts', () => {
  it('system prompt mentions decisions and stances', () => {
    const prompt = buildDecisionExtractionSystemPrompt();
    expect(prompt).toContain('decision');
    expect(prompt).toContain('stance');
    expect(prompt).toContain('confidence');
  });

  it('user prompt includes source type and ticket title', () => {
    const prepared: PreparedExtraction = {
      sourceType: 'slack',
      ticketRef: { externalId: 'TEST-1', sourceType: 'jira' },
      text: 'Sarah: lets go with OAuth\nMike: I still think sessions are fine',
      chunkCount: 2,
      truncated: false,
      people: ['Sarah', 'Mike'],
      dateRange: { earliest: '2026-03-10', latest: '2026-03-15' },
    };
    const prompt = buildDecisionExtractionUserPrompt(prepared, 'TEST-1: Auth migration');
    expect(prompt).toContain('Slack');
    expect(prompt).toContain('TEST-1: Auth migration');
    expect(prompt).toContain('Sarah: lets go with OAuth');
  });
});
