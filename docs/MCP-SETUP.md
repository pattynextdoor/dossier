# Dossier MCP Server

Standalone MCP server that lets Claude Code, Cursor, or any MCP-compatible tool pull context briefs by ticket ID.

Runs as a separate stdio process — does not require the desktop app to be running.

---

## Setup

### 1. Create settings file

The MCP server reads credentials from `~/.config/dossier/settings.json` (not the system keychain used by the desktop app).

```bash
mkdir -p ~/.config/dossier
cat > ~/.config/dossier/settings.json << 'EOF'
{
  "anthropic_api_key": "sk-ant-...",
  "jira_base_url": "https://yourcompany.atlassian.net",
  "jira_email": "you@company.com",
  "jira_api_token": "your-jira-token",
  "github_pat": "ghp_...",
  "github_owner": "your-org",
  "github_repo": "your-repo",
  "slack_user_token": "xoxp-...",
  "confluence_base_url": "https://yourcompany.atlassian.net",
  "confluence_email": "you@company.com",
  "confluence_api_token": "your-confluence-token",
  "linear_api_key": "lin_api_..."
}
EOF
chmod 600 ~/.config/dossier/settings.json
```

Only include keys for sources you want to use. The `anthropic_api_key` is required.

### 2. Add to Claude Code

Add to `~/.claude/settings.json` (global) or `.claude/settings.json` (per-project):

```json
{
  "mcpServers": {
    "dossier": {
      "command": "npx",
      "args": ["tsx", "src/mcp/server.ts"],
      "cwd": "/absolute/path/to/dossier"
    }
  }
}
```

### 3. Use

In Claude Code, ask naturally:

- "Look up PROJ-123" — calls `get_brief`, returns the full context brief
- "What sources do I have configured?" — calls `list_sources`

---

## Tools

### `get_brief`

Compiles a context brief for a ticket ID. Fetches from all configured sources, runs the 3-pass synthesis pipeline (extract, reconcile, generate), and returns the agent-optimized brief.

**Input:** `{ "ticketId": "PROJ-123" }`

**Takes:** 15-60 seconds depending on number of sources.

**Returns:** Agent-format brief with current state, people, contradictions, and open questions.

### `list_sources`

Reports which sources are configured and which are missing.

**Input:** none

**Returns:** List of configured and unconfigured sources, plus the settings file path.

---

## Troubleshooting

**"No Anthropic API key configured"** — Add `anthropic_api_key` to `~/.config/dossier/settings.json`.

**"No sources configured"** — Add at least one source's credentials to the settings file.

**"Authentication failed" for a source** — Verify the token/credentials in the settings file. They're the same credentials you'd use in the desktop app's Settings page.

**Server doesn't start** — Make sure `npx tsx` works in the `cwd` directory. The project needs `npm install` to have been run.

---

## How it works

The MCP server reuses the exact same connector and pipeline code as the desktop app. The only difference is how it reads settings:

- **Desktop app:** `getSetting()` calls Tauri IPC, which reads from the system keychain
- **MCP server:** `getSetting()` delegates to `FileSettingsProvider`, which reads from `~/.config/dossier/settings.json`

This is controlled by a pluggable `SettingsProvider` in `src/lib/settings-provider.ts`. The MCP entry point calls `setSettingsProvider(new FileSettingsProvider())` before any connectors run.
