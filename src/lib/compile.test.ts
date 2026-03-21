import { describe, it, expect, vi } from 'vitest';
import { getConfiguredSources } from './compile';

// Mock the IPC getSetting to simulate configured/unconfigured sources.
// Jira has all three required settings; GitHub is missing its settings entirely.
vi.mock('@/lib/ipc', () => ({
  getSetting: vi.fn().mockImplementation((key: string) => {
    const settings: Record<string, string> = {
      jira_api_token: 'tok',
      jira_email: 'a@b.com',
      jira_base_url: 'https://test.atlassian.net',
      // github NOT configured
    };
    return Promise.resolve(settings[key] ?? null);
  }),
}));

describe('getConfiguredSources', () => {
  it('returns only sources that have all required settings', async () => {
    const sources = await getConfiguredSources();
    expect(sources).toContain('jira');
    expect(sources).not.toContain('github');
  });
});

describe('demo mode', () => {
  it('recognizes the demo ticket ID', async () => {
    const { DEMO_TICKET_ID } = await import('./demo-scenario');
    expect(DEMO_TICKET_ID).toBe('DOSSIER-42');
  });
});
