import { describe, it, expect } from 'vitest';
import { DEMO_TICKET_ID, getDemoPayloads } from './demo-scenario';

describe('demo scenario', () => {
  it('exports a demo ticket ID', () => {
    expect(DEMO_TICKET_ID).toBe('DOSSIER-42');
  });

  it('returns four source payloads (jira, github, slack, confluence)', () => {
    const payloads = getDemoPayloads();
    expect(payloads).toHaveLength(4);
    expect(payloads[0].sourceType).toBe('jira');
    expect(payloads[1].sourceType).toBe('github');
    expect(payloads[2].sourceType).toBe('slack');
    expect(payloads[3].sourceType).toBe('confluence');
  });

  it('jira payload has issue, comments, and changelog chunks', () => {
    const jira = getDemoPayloads()[0];
    const kinds = jira.chunks.map((c) => c.kind);
    expect(kinds).toContain('issue');
    expect(kinds).toContain('comment');
    expect(kinds).toContain('changelog');
    expect(jira.chunks.length).toBeGreaterThanOrEqual(10);
  });

  it('github payload has pr and review chunks', () => {
    const gh = getDemoPayloads()[1];
    const kinds = gh.chunks.map((c) => c.kind);
    expect(kinds).toContain('pr');
    expect(kinds).toContain('review');
    expect(gh.chunks.length).toBeGreaterThanOrEqual(5);
  });

  it('includes at least 5 distinct people across all payloads', () => {
    const payloads = getDemoPayloads();
    const allPeople = new Set(payloads.flatMap((p) => p.people));
    expect(allPeople.size).toBeGreaterThanOrEqual(5);
  });

  it('includes contradictory content in jira comments', () => {
    const jira = getDemoPayloads()[0];
    const comments = jira.chunks.filter((c) => c.kind === 'comment');
    const allContent = comments.map((c) => c.content).join('\n');
    expect(allContent).toContain('hard cutover');
    expect(allContent).toContain('parallel');
  });

  it('all chunks have required fields', () => {
    const payloads = getDemoPayloads();
    for (const payload of payloads) {
      for (const chunk of payload.chunks) {
        expect(chunk.id).toBeTruthy();
        expect(chunk.kind).toBeTruthy();
        expect(chunk.content).toBeTruthy();
        expect(chunk.url).toBeTruthy();
      }
    }
  });
});
