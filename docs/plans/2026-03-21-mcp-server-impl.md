# MCP Server Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Build a standalone stdio MCP server that lets Claude Code / Cursor pull context briefs by ticket ID, reusing the existing connector and pipeline code.

**Architecture:** Pluggable settings provider so connectors work outside Tauri. MCP server registers two tools (`get_brief`, `list_sources`), runs over stdio. Entry point at `src/mcp/server.ts`.

**Tech Stack:** `@modelcontextprotocol/server` (MCP SDK), TypeScript, Zod 4, tsx (runtime)

**Design doc:** `docs/plans/2026-03-21-mcp-server-design.md`

---

## Task 1: Pluggable settings provider

Make `getSetting`/`setSetting` delegate to a swappable provider so connectors work both inside Tauri and in standalone Node.js (the MCP server).

**Files:**
- Create: `src/lib/settings-provider.ts`
- Modify: `src/lib/ipc.ts`

**Step 1: Create the settings provider module**

```typescript
// src/lib/settings-provider.ts

import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { homedir } from 'node:os';

// ---------------------------------------------------------------------------
// Provider interface
// ---------------------------------------------------------------------------

export interface SettingsProvider {
  get<T = unknown>(key: string): Promise<T | null>;
  set(key: string, value: unknown): Promise<void>;
}

// ---------------------------------------------------------------------------
// File-based provider (for MCP server / standalone use)
// ---------------------------------------------------------------------------

const CONFIG_DIR = join(homedir(), '.config', 'dossier');
const CONFIG_FILE = join(CONFIG_DIR, 'settings.json');

export class FileSettingsProvider implements SettingsProvider {
  private cache: Record<string, unknown> | null = null;

  private async load(): Promise<Record<string, unknown>> {
    if (this.cache) return this.cache;
    try {
      const raw = await readFile(CONFIG_FILE, 'utf-8');
      this.cache = JSON.parse(raw);
      return this.cache!;
    } catch {
      return {};
    }
  }

  async get<T = unknown>(key: string): Promise<T | null> {
    const data = await this.load();
    return (data[key] as T) ?? null;
  }

  async set(key: string, value: unknown): Promise<void> {
    const data = await this.load();
    data[key] = value;
    this.cache = data;
    await mkdir(CONFIG_DIR, { recursive: true });
    await writeFile(CONFIG_FILE, JSON.stringify(data, null, 2), { mode: 0o600 });
  }
}

// ---------------------------------------------------------------------------
// Global provider management
// ---------------------------------------------------------------------------

let activeProvider: SettingsProvider | null = null;

export function setSettingsProvider(provider: SettingsProvider): void {
  activeProvider = provider;
}

export function getSettingsProvider(): SettingsProvider | null {
  return activeProvider;
}
```

**Step 2: Update ipc.ts to delegate to provider when available**

In `src/lib/ipc.ts`, modify `getSetting` and `setSetting` to check for an active provider first:

Add this import at the top:
```typescript
import { getSettingsProvider } from './settings-provider';
```

Then update the two functions:

```typescript
export async function getSetting<T = unknown>(key: string): Promise<T | null> {
  const provider = getSettingsProvider();
  if (provider) return provider.get<T>(key);
  return invoke('get_setting', { key });
}

export async function setSetting<T = unknown>(key: string, value: T): Promise<void> {
  const provider = getSettingsProvider();
  if (provider) {
    await provider.set(key, value);
    return;
  }
  return invoke('set_setting', { key, value });
}
```

**Step 3: Run type-check and tests**

Run: `npx tsc --noEmit && npx vitest run`
Expected: All pass — desktop app behavior unchanged (no provider set = falls through to Tauri invoke).

**Step 4: Commit**

```
git add src/lib/settings-provider.ts src/lib/ipc.ts
git commit -m "✨ feat(settings): add pluggable settings provider for standalone use"
```

---

## Task 2: Install MCP SDK and create server entry point

**Files:**
- Modify: `package.json` (install dependency)
- Create: `src/mcp/server.ts`

**Step 1: Install the MCP server package**

Run: `npm install @modelcontextprotocol/server`

**Step 2: Create the MCP server entry point**

```typescript
// src/mcp/server.ts
//
// Standalone MCP server for Dossier.
// Lets Claude Code / Cursor pull context briefs by ticket ID.
//
// Usage:
//   npx tsx src/mcp/server.ts
//
// Add to Claude Code config (~/.claude/settings.json):
//   { "mcpServers": { "dossier": { "command": "npx", "args": ["tsx", "/path/to/dossier/src/mcp/server.ts"] } } }

import { McpServer, StdioServerTransport } from '@modelcontextprotocol/server';
import { z } from 'zod';
import { setSettingsProvider, FileSettingsProvider } from '../lib/settings-provider.js';
import { getConfiguredSources } from '../lib/compile.js';
import { compileBrief, createClaudeClient } from '../pipeline/index.js';
import { prepareForExtraction } from '../pipeline/preprocessor.js';
import { getSetting } from '../lib/ipc.js';
import { getConnector } from '../connectors/index.js';
import type { SourceType, SourcePayload, TicketRef } from '../types/sources.js';

// Set up file-based settings before anything else
setSettingsProvider(new FileSettingsProvider());

const ALL_SOURCES: SourceType[] = ['jira', 'github', 'slack', 'confluence', 'linear', 'granola'];

// ---------------------------------------------------------------------------
// Tool: get_brief
// ---------------------------------------------------------------------------

async function handleGetBrief(ticketId: string): Promise<string> {
  // Check API key
  const apiKey = await getSetting<string>('anthropic_api_key');
  if (!apiKey) {
    return 'Error: No Anthropic API key configured. Add "anthropic_api_key" to ~/.config/dossier/settings.json';
  }

  // Check sources
  const sources = await getConfiguredSources();
  if (sources.length === 0) {
    return 'Error: No sources configured. Add credentials to ~/.config/dossier/settings.json\n\nExample keys: jira_base_url, jira_email, jira_api_token, github_pat, github_owner, github_repo, slack_user_token, linear_api_key';
  }

  // Determine ticket source type
  const ticketRef: TicketRef = {
    externalId: ticketId,
    sourceType: sources.includes('jira') ? 'jira' : 'linear',
  };

  // Fetch from all configured sources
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

  // Run the synthesis pipeline
  const llm = createClaudeClient({ apiKey });
  const result = await compileBrief(payloads, llm, ticketId);

  return result.brief.agentFormat;
}

// ---------------------------------------------------------------------------
// Tool: list_sources
// ---------------------------------------------------------------------------

async function handleListSources(): Promise<string> {
  const configured = await getConfiguredSources();
  const lines: string[] = [];

  if (configured.length > 0) {
    lines.push('Configured sources:');
    for (const src of configured) {
      lines.push(`  - ${src}`);
    }
  }

  const unconfigured = ALL_SOURCES.filter((s) => !configured.includes(s));
  if (unconfigured.length > 0) {
    if (lines.length > 0) lines.push('');
    lines.push('Not configured:');
    for (const src of unconfigured) {
      lines.push(`  - ${src}`);
    }
  }

  lines.push('');
  lines.push('Settings file: ~/.config/dossier/settings.json');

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
    inputSchema: z.object({
      ticketId: z.string().describe('The ticket identifier, e.g. "PROJ-123", "ENG-42"'),
    }),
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
    description:
      'Check which data sources are configured for Dossier. Shows connected and unconfigured sources.',
    inputSchema: z.object({}),
  },
  async () => {
    const text = await handleListSources();
    return { content: [{ type: 'text' as const, text }] };
  },
);

// Start the server
const transport = new StdioServerTransport();
await server.connect(transport);
```

**Step 3: Add mcp script to package.json**

Add to the `"scripts"` section:
```json
"mcp": "tsx src/mcp/server.ts"
```

**Step 4: Run type-check**

Run: `npx tsc --noEmit`
Expected: May have issues with Node.js imports (fs, path, os) in a Vite/browser context. If so, the `settings-provider.ts` file needs to be excluded from the Vite build or the Node.js imports need to be dynamic. See notes below.

**Important note on Node.js imports:** The `settings-provider.ts` uses `node:fs/promises`, `node:path`, `node:os` which won't resolve in the Vite browser build. To handle this:
- The `FileSettingsProvider` class is only instantiated by the MCP server (a Node.js process), never by the desktop app.
- But TypeScript will still check the imports. Add the file to `tsconfig.json` exclude, or use dynamic imports inside `FileSettingsProvider` methods so the Node.js modules are only loaded when actually used.

The simplest fix: use dynamic imports in the `FileSettingsProvider`:

```typescript
export class FileSettingsProvider implements SettingsProvider {
  private cache: Record<string, unknown> | null = null;

  private async getConfigPath(): Promise<string> {
    const { homedir } = await import('node:os');
    const { join } = await import('node:path');
    return join(homedir(), '.config', 'dossier', 'settings.json');
  }

  private async load(): Promise<Record<string, unknown>> {
    if (this.cache) return this.cache;
    try {
      const { readFile } = await import('node:fs/promises');
      const configPath = await this.getConfigPath();
      const raw = await readFile(configPath, 'utf-8');
      this.cache = JSON.parse(raw);
      return this.cache!;
    } catch {
      return {};
    }
  }

  async get<T = unknown>(key: string): Promise<T | null> {
    const data = await this.load();
    return (data[key] as T) ?? null;
  }

  async set(key: string, value: unknown): Promise<void> {
    const { mkdir, writeFile } = await import('node:fs/promises');
    const { homedir } = await import('node:os');
    const { join, dirname } = await import('node:path');
    const data = await this.load();
    data[key] = value;
    this.cache = data;
    const configPath = join(homedir(), '.config', 'dossier', 'settings.json');
    await mkdir(dirname(configPath), { recursive: true });
    await writeFile(configPath, JSON.stringify(data, null, 2), { mode: 0o600 });
  }
}
```

**Step 5: Commit**

```
git add package.json package-lock.json src/mcp/server.ts
git commit -m "✨ feat(mcp): add standalone MCP server with get_brief and list_sources tools"
```

---

## Task 3: Handle tsconfig and build isolation

The MCP server uses Node.js APIs that the Vite browser build can't resolve. We need to ensure the MCP server files are excluded from the Vite build but still type-checked.

**Files:**
- Modify: `tsconfig.json` or `tsconfig.app.json` (exclude `src/mcp/`)
- Possibly create: `tsconfig.mcp.json` (separate config for MCP server)

**Step 1: Check current tsconfig structure**

Read `tsconfig.json` and any `tsconfig.app.json` or `tsconfig.node.json` files.

**Step 2: Exclude src/mcp from the Vite build config**

If using `tsconfig.app.json` for Vite, add `"src/mcp"` to the `exclude` array.

If there's only `tsconfig.json`, create `tsconfig.mcp.json`:
```json
{
  "extends": "./tsconfig.json",
  "compilerOptions": {
    "types": ["node"],
    "module": "ESNext",
    "moduleResolution": "bundler",
    "outDir": "./dist-mcp"
  },
  "include": ["src/mcp/**/*", "src/lib/**/*", "src/connectors/**/*", "src/pipeline/**/*", "src/types/**/*"]
}
```

And add a type-check script:
```json
"mcp:check": "tsc --noEmit -p tsconfig.mcp.json"
```

**Step 3: Verify both builds work**

Run: `npx tsc --noEmit` (desktop app — should still pass)
Run: `npm run build` (Vite build — should still pass)

**Step 4: Commit**

```
git commit -m "🔧 chore: isolate MCP server from Vite build"
```

---

## Task 4: Test the MCP server end-to-end

**Step 1: Create a test settings file**

```bash
mkdir -p ~/.config/dossier
echo '{}' > ~/.config/dossier/settings.json
chmod 600 ~/.config/dossier/settings.json
```

**Step 2: Test list_sources with no config**

Run: `echo '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-03-26","capabilities":{},"clientInfo":{"name":"test","version":"1.0.0"}}}' | npx tsx src/mcp/server.ts`

This should start the server and respond to the initialize request. If it works, the server is running correctly.

**Step 3: Test with Claude Code**

Add to the project's `.claude/settings.json`:
```json
{
  "mcpServers": {
    "dossier": {
      "command": "npx",
      "args": ["tsx", "src/mcp/server.ts"],
      "cwd": "/Users/patty/dev/dossier"
    }
  }
}
```

Then in Claude Code, ask: "List my Dossier sources" — should invoke `list_sources` and show all sources as unconfigured.

If you have an Anthropic API key and Jira/GitHub configured in `~/.config/dossier/settings.json`, try: "Look up DOSSIER-42" — should invoke `get_brief` and return the full agent-format brief.

**Step 4: Commit any fixes**

```
git commit -m "🐛 fix(mcp): address issues from end-to-end testing"
```

---

## Execution Notes

- Task 1 (settings provider) is the foundation — must go first.
- Task 2 (MCP server) depends on Task 1.
- Task 3 (build isolation) depends on Task 2.
- Task 4 (testing) depends on all three.
- The MCP server imports use `.js` extensions for Node.js ESM compatibility. The `tsx` runtime handles TypeScript + path resolution.
- The `@modelcontextprotocol/server` package exports `McpServer`, `StdioServerTransport`, and types from a single entry point.
