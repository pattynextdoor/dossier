import { describe, it, expect } from 'vitest';
import { briefToMarkdown } from './brief-markdown';
import type { StructuredBrief } from '@/pipeline/types';

const baseBrief: StructuredBrief = {
  ticketTitle: 'Auth Migration',
  summary: 'Migrating from sessions to OAuth2.',
  currentApproach: 'OAuth2 with PKCE',
  meta: [{ label: 'Status', value: 'In Progress' }],
  keyPeople: [],
  timeline: [],
  openQuestions: [],
  contradictions: [],
  blockers: [],
  recommendedReading: [],
  agentFormat: '',
};

describe('briefToMarkdown with decisions', () => {
  it('renders decisions section', () => {
    const brief: StructuredBrief = {
      ...baseBrief,
      decisions: [{
        topic: 'auth approach',
        currentState: 'OAuth2 with PKCE flow',
        status: 'resolved',
        history: [
          { position: 'Session-based auth', source: 'confluence', author: 'Mike', date: '2026-03-05' },
          { position: 'OAuth2 with PKCE', source: 'jira', date: '2026-03-15' },
        ],
        staleReferences: [
          { source: 'confluence', url: 'https://wiki.com/auth', description: 'Still describes sessions' },
        ],
      }],
    };

    const md = briefToMarkdown(brief, 'TEST-1');
    expect(md).toContain('## Decisions');
    expect(md).toContain('auth approach');
    expect(md).toContain('RESOLVED');
    expect(md).toContain('OAuth2 with PKCE flow');
    expect(md).toContain('Session-based auth');
    expect(md).toContain('Still describes sessions');
  });

  it('skips decisions section when empty', () => {
    const md = briefToMarkdown(baseBrief, 'TEST-1');
    expect(md).not.toContain('## Decisions');
  });

  it('renders person stances', () => {
    const brief: StructuredBrief = {
      ...baseBrief,
      keyPeople: [{
        name: 'Sarah Chen',
        initials: 'SC',
        role: 'Tech Lead',
        context: 'Leading auth work',
        activityLevel: 'high',
        stances: [{ topic: 'auth approach', position: 'Pro-OAuth2', date: '2026-03-10' }],
      }],
    };

    const md = briefToMarkdown(brief, 'TEST-1');
    expect(md).toContain('Sarah Chen');
    expect(md).toContain('auth approach');
    expect(md).toContain('Pro-OAuth2');
  });

  it('renders timeline decision links', () => {
    const brief: StructuredBrief = {
      ...baseBrief,
      timeline: [{
        date: '2026-03-10',
        description: 'Team decided on OAuth2',
        sourceType: 'slack',
        decisionTopic: 'auth approach',
      }],
    };

    const md = briefToMarkdown(brief, 'TEST-1');
    expect(md).toContain('auth approach');
  });
});
