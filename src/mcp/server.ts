#!/usr/bin/env node
// Dossier MCP Server
// Standalone stdio server that lets Claude Code / Cursor pull context briefs.
//
// Usage:
//   npx tsx src/mcp/server.ts
//
// Claude Code config (~/.claude/settings.json):
//   { "mcpServers": { "dossier": { "command": "npx", "args": ["tsx", "/path/to/dossier/src/mcp/server.ts"] } } }

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { setSettingsProvider, FileSettingsProvider } from '@/lib/settings-provider';
import { getConfiguredSources } from '@/lib/compile';
import { compileBrief, createClaudeClient } from '@/pipeline';
import { getSetting } from '@/lib/ipc';
import { getConnector } from '@/connectors';
import { briefToAgentFormat } from '@/lib/brief-markdown';
import type { SourceType, SourcePayload, TicketRef } from '@/types/sources';

// Activate file-based settings before any connector code runs
setSettingsProvider(new FileSettingsProvider());

const ALL_SOURCES: SourceType[] = ['jira', 'github', 'slack', 'confluence', 'linear', 'granola'];

// ---------------------------------------------------------------------------
// Tool: get_brief
// ---------------------------------------------------------------------------

async function handleGetBrief(ticketId: string): Promise<string> {
  const apiKey = await getSetting<string>('anthropic_api_key');
  if (!apiKey) {
    return 'Error: No Anthropic API key configured. Add "anthropic_api_key" to ~/.config/dossier/settings.json';
  }

  const sources = await getConfiguredSources();
  if (sources.length === 0) {
    return [
      'Error: No sources configured. Add credentials to ~/.config/dossier/settings.json',
      '',
      'Example keys:',
      '  "jira_base_url", "jira_email", "jira_api_token"',
      '  "github_pat", "github_owner", "github_repo"',
      '  "slack_user_token"',
      '  "linear_api_key"',
      '  "confluence_base_url", "confluence_email", "confluence_api_token"',
    ].join('\n');
  }

  const ticketRef: TicketRef = {
    externalId: ticketId,
    sourceType: sources.includes('jira') ? 'jira' : 'linear',
  };

  // Fetch from all configured sources in parallel
  const fetchResults = await Promise.allSettled(
    sources.map(async (sourceType) => {
      const connector = getConnector(sourceType);
      if (!connector) throw new Error(`No connector for ${sourceType}`);
      return connector.fetchContext(ticketRef);
    }),
  );

  const payloads: SourcePayload[] = fetchResults
    .filter((r): r is PromiseFulfilledResult<SourcePayload> => r.status === 'fulfilled')
    .map((r) => r.value);

  if (payloads.length === 0) {
    const errors = fetchResults
      .filter((r): r is PromiseRejectedResult => r.status === 'rejected')
      .map((r) => r.reason?.message ?? 'Unknown error');
    return `Error: All source fetches failed.\n${errors.join('\n')}`;
  }

  const llm = createClaudeClient({ apiKey });
  const result = await compileBrief(payloads, llm, ticketId);
  return briefToAgentFormat(result.brief, ticketId);
}

// ---------------------------------------------------------------------------
// Tool: list_sources
// ---------------------------------------------------------------------------

async function handleListSources(): Promise<string> {
  const configured = await getConfiguredSources();
  const lines: string[] = [];

  if (configured.length > 0) {
    lines.push('Configured sources:');
    for (const src of configured) lines.push(`  - ${src}`);
  }

  const unconfigured = ALL_SOURCES.filter((s) => !configured.includes(s));
  if (unconfigured.length > 0) {
    if (lines.length > 0) lines.push('');
    lines.push('Not configured:');
    for (const src of unconfigured) lines.push(`  - ${src}`);
  }

  lines.push('', 'Settings file: ~/.config/dossier/settings.json');
  return lines.join('\n');
}

// ---------------------------------------------------------------------------
// Server setup
// ---------------------------------------------------------------------------

const server = new McpServer({
  name: 'dossier',
  version: '0.1.0',
});

server.registerTool(
  'get_brief',
  {
    title: 'Get Context Brief',
    description:
      'Compile a context brief for a ticket by fetching from all configured sources (Jira, GitHub, Slack, Confluence, Linear) and synthesizing with an LLM. Returns an agent-optimized brief with current state, people, contradictions, and open questions. Takes 15-60 seconds.',
    inputSchema: {
      ticketId: z.string().describe('The ticket identifier, e.g. "PROJ-123", "ENG-42"'),
    },
  },
  async ({ ticketId }) => {
    try {
      const text = await handleGetBrief(ticketId);
      return { content: [{ type: 'text' as const, text }] };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unknown error';
      return { content: [{ type: 'text' as const, text: `Error: ${message}` }] };
    }
  },
);

server.registerTool(
  'list_sources',
  {
    title: 'List Configured Sources',
    description: 'Check which data sources are configured for Dossier.',
  },
  async () => {
    const text = await handleListSources();
    return { content: [{ type: 'text' as const, text }] };
  },
);

const transport = new StdioServerTransport();
await server.connect(transport);
