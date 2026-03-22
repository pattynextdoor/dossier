# MCP Server Design

**Date:** 2026-03-21
**Status:** Approved
**Scope:** Standalone MCP server that lets Claude Code / Cursor pull context briefs by ticket ID

---

## Problem

Engineers using Claude Code or Cursor can't access Dossier briefs from their coding tool. They have to open the desktop app, generate a brief, copy the agent format, and paste it. The MCP server eliminates this — the coding tool pulls context directly.

## Solution

A stdio-based MCP server that runs as a standalone Node.js process. It reuses the existing connector and pipeline code, but reads settings from a local JSON file instead of Tauri IPC. Two tools: `get_brief` (compile and return a brief) and `list_sources` (check configured sources).

---

## 1. Architecture

The MCP server is another entry point into the existing codebase, not a separate package. It imports `@/connectors`, `@/pipeline`, and `@/lib` directly.

```
Claude Code / Cursor
    ↕ stdio (MCP protocol)
src/mcp/server.ts
    ↓
src/mcp/tools.ts (get_brief, list_sources)
    ↓
src/lib/compile.ts (existing pipeline orchestrator)
    ↓
src/connectors/* (existing connectors)
    ↓
src/lib/settings-provider.ts (FileSettingsProvider reads ~/.config/dossier/settings.json)
```

The server runs via `npx tsx src/mcp/server.ts` and communicates over stdio using the MCP protocol.

---

## 2. Settings Adapter

### Problem
Connectors call `getSetting()` from `src/lib/ipc.ts`, which uses Tauri's `invoke()`. The MCP server has no Tauri runtime.

### Solution
Make `getSetting`/`setSetting` delegate to a pluggable `SettingsProvider`.

```typescript
// src/lib/settings-provider.ts

interface SettingsProvider {
  get<T>(key: string): Promise<T | null>;
  set(key: string, value: unknown): Promise<void>;
}
```

Two implementations:
- **`TauriSettingsProvider`** — wraps existing `invoke('get_setting', ...)` calls. Default in the desktop app.
- **`FileSettingsProvider`** — reads/writes `~/.config/dossier/settings.json`. Used by the MCP server.

`src/lib/ipc.ts` exports `getSetting`/`setSetting` that delegate to the active provider. The MCP entry point calls `setSettingsProvider(new FileSettingsProvider())` before importing anything else.

### Config file format
```json
{
  "anthropic_api_key": "sk-ant-...",
  "jira_base_url": "https://acme.atlassian.net",
  "jira_email": "you@company.com",
  "jira_api_token": "...",
  "github_pat": "ghp_...",
  "github_owner": "acme",
  "github_repo": "api",
  "slack_user_token": "xoxp-...",
  "linear_api_key": "lin_api_..."
}
```

Location: `~/.config/dossier/settings.json` (XDG-compliant). File should be `chmod 600`.

---

## 3. MCP Tools

### `get_brief`

**Input:** `{ ticketId: string }`

**Behavior:**
1. Check that an Anthropic API key is configured
2. Check which sources are configured via `getConfiguredSources()`
3. If no sources, return error explaining what to configure
4. Run the full pipeline: fetch → extract → reconcile → generate
5. Return the `agentFormat` string from the `StructuredBrief`

**Output:** The agent-optimized brief as a text content block. On error, returns the error message as text.

**Note:** This is a blocking call that takes 15-60s depending on number of sources. MCP handles this naturally — the client waits for the response.

### `list_sources`

**Input:** none

**Behavior:**
1. Check each source's credentials via `getConfiguredSources()`
2. Return a list of all source types with their connection status

**Output:** Text listing configured/unconfigured sources, e.g.:
```
Configured sources:
- Jira (connected)
- GitHub (connected)

Not configured:
- Slack
- Confluence
- Linear
- Granola
```

---

## 4. File Changes

### New Files
| File | Purpose |
|------|---------|
| `src/mcp/server.ts` | MCP server entry point — creates Server, registers tools, runs stdio transport |
| `src/mcp/tools.ts` | Tool handler implementations for `get_brief` and `list_sources` |
| `src/lib/settings-provider.ts` | `SettingsProvider` interface, `FileSettingsProvider`, `setSettingsProvider()` |

### Modified Files
| File | Change |
|------|--------|
| `src/lib/ipc.ts` | Refactor `getSetting`/`setSetting` to delegate to pluggable provider |
| `package.json` | Add `@modelcontextprotocol/sdk` dependency, add `mcp` script |

### What Doesn't Change
- All connectors — keep calling `getSetting()` as-is
- Pipeline (extraction, reconciliation, generation) — untouched
- Desktop app — uses Tauri provider by default
- Brief UI — untouched

---

## 5. User Setup

### Step 1: Create config file
```bash
mkdir -p ~/.config/dossier
cat > ~/.config/dossier/settings.json << 'EOF'
{
  "anthropic_api_key": "sk-ant-...",
  "jira_base_url": "https://yourcompany.atlassian.net",
  "jira_email": "you@company.com",
  "jira_api_token": "your-token"
}
EOF
chmod 600 ~/.config/dossier/settings.json
```

### Step 2: Add to Claude Code
Add to `~/.claude/settings.json` or project `.claude/settings.json`:
```json
{
  "mcpServers": {
    "dossier": {
      "command": "npx",
      "args": ["tsx", "/absolute/path/to/dossier/src/mcp/server.ts"]
    }
  }
}
```

### Step 3: Use
In Claude Code: "Look up PROJ-123" → Claude calls `get_brief` → gets full context brief.

---

## 6. Dependencies

- `@modelcontextprotocol/sdk` — official MCP TypeScript SDK (stdio server, tool registration, protocol handling)

---

## 7. Risks

**Long-running tool calls.** Brief compilation takes 15-60s. MCP clients handle this (they show a spinner), but the user might think it's stuck. No mitigation needed for MVP — the client UX handles it.

**Settings file security.** API keys in a plain JSON file are less secure than the system keychain. Mitigated by `chmod 600` and XDG config directory. Acceptable for a local-first dev tool.

**Tauri IPC refactor risk.** Changing `getSetting`/`setSetting` to be pluggable could break the desktop app if not done carefully. Mitigated by defaulting to the Tauri provider — the desktop app's behavior is unchanged unless `setSettingsProvider` is explicitly called.
