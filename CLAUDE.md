# Dossier — CLAUDE.md

## What This Is

Local-first desktop app (Tauri v2 + React + TypeScript) that takes a ticket ID and compiles a context brief by synthesizing across Jira, Slack, Confluence, GitHub, and meeting transcripts.

## Architecture Boundary: The Connector Rule

Three layers. The boundary between them is sacred.

```
Synthesis Pipeline (LLM)     — semantic extraction, reconciliation, brief generation
Pre-Processor (deterministic) — sort, dedup, truncate, assemble prompt text
Source Connectors (deterministic) — auth, API calls, format conversion, return markdown chunks
```

**Connectors own format conversion. The LLM owns semantic extraction.**

- Mechanical work (ADF→markdown, Slack mrkdwn→markdown, PR diff rendering, Confluence storage→text) → **connector**
- Judgment calls (is this a decision? is this doc stale? does this contradict the ticket?) → **LLM prompt**
- Sorting, deduplication, truncation → **pre-processor**

If you're writing `if (chunk.kind === 'comment')` logic in the synthesis pipeline, you've crossed the boundary. If you're prompting the LLM to parse HTML tags, the connector should have handled that.

## Data Model

SQLite with hybrid approach: relational tables for entities with clear identity (tickets, briefs, connections, people), JSON blobs for evolving data (raw API responses, LLM extraction output, reconciliation results).

Promote JSON fields to columns when you find yourself repeatedly writing `json_extract()` for them.

## Key Types

- `SourceConnector` — interface every source implements (see PRD §13)
- `SourcePayload` — what connectors return: markdown chunks + metadata
- `SourceChunk` — one piece of source content, already converted to markdown
- `PreparedExtraction` — pre-processed text ready for LLM prompt

## Conventions

- gitmoji conventional commits (`:sparkles: feat: add Slack connector`)
- Explain code changes as teaching moments in commit messages
- No emojis in code or UI (only in commits)
- No co-authored-by trailers
- Dark theme (#020617 base), Geist Sans/Mono, shadcn/ui components
- Credentials in system keychain, never in SQLite or config files

## File Structure (planned)

```
src-tauri/
  src/
    connectors/        # Rust-side OAuth + token management
    db/                # SQLite schema, migrations, queries
    commands/          # Tauri IPC command handlers
src/
  connectors/          # TypeScript connector implementations
    jira.ts
    slack.ts
    github.ts
    confluence.ts
    granola.ts
    linear.ts
  pipeline/
    preprocessor.ts    # sort, dedup, truncate, assemble
    extraction.ts      # Pass 1: per-source LLM extraction
    reconciliation.ts  # Pass 2: cross-source merge
    generation.ts      # Pass 3: brief output
  components/          # React UI
  lib/                 # shared utilities
```

## Docs

- `docs/PRD.md` — full product requirements, schema, interfaces
- `docs/DESIGN-SYSTEM.md` — color tokens, typography, component specs
- `docs/integration-*.md` — per-source API research (auth, rate limits, data formats)
- `prompts/synthesis-prompts.md` — all LLM prompt specs
