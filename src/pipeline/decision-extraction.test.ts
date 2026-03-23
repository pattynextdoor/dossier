import { describe, it, expect, vi } from 'vitest';
import { decisionPointSchema, stanceSchema, decisionExtractionSchema, evolvedDecisionSchema, reconciledStanceSchema, reconciliationResultSchema, structuredBriefSchema } from './types';
import type { LlmClient, DecisionExtraction, LlmRequest } from './types';
import {
  buildDecisionExtractionSystemPrompt,
  buildDecisionExtractionUserPrompt,
} from './prompts/decision-extraction';
import { extractDecisionsFromSource, extractAllDecisions } from './decision-extraction';
import type { PreparedExtraction } from '@/types/sources';
import type { SourceType } from '@/types/sources';

function makePrepared(sourceType: SourceType, text: string): PreparedExtraction {
  return {
    sourceType,
    ticketRef: { externalId: 'TEST-1', sourceType: 'jira' },
    text,
    contentHash: 'testhash123',
    chunkCount: 1,
    truncated: false,
    people: ['Alice'],
    dateRange: { earliest: '2026-03-10', latest: '2026-03-15' },
  };
}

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
      contentHash: 'testhash456',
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

describe('reconciliation decision schemas', () => {
  it('validates an evolved decision', () => {
    const result = evolvedDecisionSchema.safeParse({
      topic: 'auth approach',
      currentState: 'OAuth2 with PKCE flow',
      status: 'resolved',
      history: [
        { position: 'Session-based auth', source: 'confluence', author: 'Mike', date: '2026-03-05' },
        { position: 'OAuth2', source: 'slack', author: 'Sarah Chen', date: '2026-03-10' },
        { position: 'OAuth2 with PKCE flow', source: 'jira', date: '2026-03-15' },
      ],
      staleReferences: [
        { source: 'confluence', url: 'https://wiki.com/auth-spec', description: 'Spec still describes session-based auth' },
      ],
    });
    expect(result.success).toBe(true);
  });

  it('validates contested decision status', () => {
    const result = evolvedDecisionSchema.safeParse({
      topic: 'caching layer',
      currentState: 'No consensus',
      status: 'contested',
      history: [
        { position: 'Redis', source: 'slack', author: 'Alice' },
        { position: 'Memcached', source: 'slack', author: 'Bob' },
      ],
      staleReferences: [],
    });
    expect(result.success).toBe(true);
  });

  it('validates a reconciled stance', () => {
    const result = reconciledStanceSchema.safeParse({
      topic: 'auth approach',
      position: 'Pro-OAuth2',
      date: '2026-03-10',
    });
    expect(result.success).toBe(true);
  });

  it('reconciliation result accepts optional decisions array', () => {
    const result = reconciliationResultSchema.safeParse({
      unifiedTimeline: [],
      contradictions: [],
      people: [],
      staleness: [],
      gaps: [],
      decisions: [{
        topic: 'auth',
        currentState: 'OAuth2',
        status: 'resolved',
        history: [{ position: 'OAuth2', source: 'jira' }],
        staleReferences: [],
      }],
      currentState: 'In progress',
    });
    expect(result.success).toBe(true);
  });

  it('reconciliation result works without decisions (backward compatible)', () => {
    const result = reconciliationResultSchema.safeParse({
      unifiedTimeline: [],
      contradictions: [],
      people: [],
      staleness: [],
      gaps: [],
      currentState: 'Done',
    });
    expect(result.success).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// Function tests
// ---------------------------------------------------------------------------

const fakeDecisions: DecisionExtraction = {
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
};

function makeMockDecisionLlm(response: DecisionExtraction = fakeDecisions): LlmClient {
  return {
    complete: vi.fn().mockResolvedValue({
      data: response,
      tokenUsage: { input: 80, output: 40 },
    }),
  };
}

describe('extractDecisionsFromSource', () => {
  it('calls the LLM and returns decision extraction', async () => {
    const llm = makeMockDecisionLlm();
    const prepared = makePrepared('slack', 'Discussion about auth');

    const result = await extractDecisionsFromSource(prepared, llm, 'TEST-1: Auth');

    expect(result.sourceType).toBe('slack');
    expect(result.decisions).toEqual(fakeDecisions);
    expect(result.tokenUsage).toEqual({ input: 80, output: 40 });
    expect(llm.complete).toHaveBeenCalledOnce();
  });

  it('uses decision-specific prompt', async () => {
    const llm = makeMockDecisionLlm();
    const prepared = makePrepared('github', 'PR review');

    await extractDecisionsFromSource(prepared, llm, 'TEST-1: Auth');

    const call = (llm.complete as ReturnType<typeof vi.fn>).mock.calls[0][0] as LlmRequest<DecisionExtraction>;
    expect(call.system).toContain('decision');
    expect(call.system).toContain('stance');
  });
});

describe('extractAllDecisions', () => {
  it('extracts decisions from all sources in parallel', async () => {
    const llm = makeMockDecisionLlm();
    const sources = [
      makePrepared('jira', 'Jira content'),
      makePrepared('github', 'GitHub content'),
    ];

    const results = await extractAllDecisions(sources, llm, 'TEST-1: Fix');

    expect(results).toHaveLength(2);
    expect(results[0].sourceType).toBe('jira');
    expect(results[1].sourceType).toBe('github');
  });

  it('continues when one source fails', async () => {
    const llm: LlmClient = {
      complete: vi.fn()
        .mockRejectedValueOnce(new Error('fail'))
        .mockResolvedValueOnce({
          data: fakeDecisions,
          tokenUsage: { input: 80, output: 40 },
        }),
    };
    const sources = [
      makePrepared('jira', 'Jira content'),
      makePrepared('github', 'GitHub content'),
    ];

    const results = await extractAllDecisions(sources, llm, 'TEST-1');
    expect(results).toHaveLength(1);
    expect(results[0].sourceType).toBe('github');
  });

  it('returns empty array when all sources fail', async () => {
    const llm: LlmClient = {
      complete: vi.fn().mockRejectedValue(new Error('all fail')),
    };
    const sources = [makePrepared('jira', 'content')];

    const results = await extractAllDecisions(sources, llm, 'TEST-1');
    expect(results).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// Expanded StructuredBrief schema tests
// ---------------------------------------------------------------------------

describe('expanded StructuredBrief schema', () => {
  it('validates a brief with decisions', () => {
    const brief = {
      ticketTitle: 'Auth Migration',
      summary: 'Migrating from sessions to OAuth2.',
      currentApproach: 'OAuth2 with PKCE',
      meta: [{ label: 'Status', value: 'In Progress' }],
      keyPeople: [{
        name: 'Sarah Chen',
        initials: 'SC',
        role: 'Tech Lead',
        context: 'Leading the auth migration',
        activityLevel: 'high',
        stances: [{ topic: 'auth approach', position: 'Pro-OAuth2', date: '2026-03-10' }],
      }],
      timeline: [{
        date: '2026-03-10',
        description: 'Decided on OAuth2',
        sourceType: 'slack',
        decisionTopic: 'auth approach',
      }],
      openQuestions: [],
      contradictions: [],
      blockers: [],
      recommendedReading: [],
      decisions: [{
        topic: 'auth approach',
        currentState: 'OAuth2 with PKCE flow',
        status: 'resolved',
        history: [
          { position: 'Session-based', source: 'confluence', author: 'Mike', date: '2026-03-05' },
          { position: 'OAuth2 with PKCE', source: 'jira', date: '2026-03-15' },
        ],
        staleReferences: [
          { source: 'confluence', url: 'https://wiki.com/auth', description: 'Still describes sessions' },
        ],
      }],
      agentFormat: '<context>...</context>',
    };
    const result = structuredBriefSchema.safeParse(brief);
    expect(result.success).toBe(true);
  });

  it('validates a brief without decisions (backward compatible)', () => {
    const brief = {
      ticketTitle: 'Simple Task',
      summary: 'A simple task.',
      currentApproach: '',
      meta: [],
      keyPeople: [],
      timeline: [],
      openQuestions: [],
      contradictions: [],
      blockers: [],
      recommendedReading: [],
      agentFormat: '',
    };
    const result = structuredBriefSchema.safeParse(brief);
    expect(result.success).toBe(true);
  });
});
