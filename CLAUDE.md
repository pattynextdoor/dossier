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
- `StructuredBrief` — typed JSON output from Pass 3 (replaces flat markdown). Contains `ticketTitle`, `summary`, `currentApproach`, `meta[]`, `keyPeople[]`, `timeline[]`, `openQuestions[]`, `contradictions[]`, `blockers[]`, `recommendedReading[]`, `agentFormat`
- `PipelineResult` — full pipeline output: `brief` (StructuredBrief) + `reconciliation` + `extractions[]` + `tokenUsage` + `generationTimeMs`
- `LlmClient` — abstraction over Claude API with Zod schema validation and auto-retry

## Conventions

- gitmoji conventional commits (`:sparkles: feat: add Slack connector`)
- Explain code changes as teaching moments in commit messages
- No emojis in code or UI (only in commits)
- No co-authored-by trailers
- Dark theme (#020617 base), Geist Sans/Mono, shadcn/ui components
- Desktop app credentials in system keychain via Tauri IPC
- MCP server credentials in `~/.config/dossier/settings.json` (file-based, chmod 600)

## Development

```bash
# Tauri desktop app (Vite + React on :1420)
npm run dev

# Landing site (Astro on :4321)
npm run dev:landing

# Build landing site
npm run build:landing

# Preview landing build locally
npm run preview:landing
```

## File Structure

```
shared/
  tokens.css             # Design tokens (CSS custom properties) shared by both projects
landing/                 # Astro marketing site (React islands for Three.js)
  src/
    layouts/Base.astro   # HTML shell, fonts, global CSS
    pages/index.astro    # Composes all sections
    components/          # Static Astro components (zero JS)
      Nav.astro, Hero.astro, WhyDossier.astro, HowItWorks.astro,
      BriefPreview.astro, FAQ.astro, Download.astro, Footer.astro
    islands/             # React components hydrated client-side
      HeroCanvas.tsx     # Three.js hero particle animation (client:load)
      TrailCanvas.tsx    # Three.js trail animation (client:visible)
      SmoothScroll.tsx   # Lenis smooth scroll + reveal (client:load)
    shaders/             # GLSL shader code as TS string exports
    styles/landing.css   # All landing page styles
src-tauri/
  src/
    connectors/        # Rust-side OAuth + token management
    db/                # SQLite schema, migrations, queries
    commands/          # Tauri IPC command handlers
src/
  connectors/          # Source connectors (one per integration)
    jira.ts            # Jira REST v3, Basic Auth
    github.ts          # GitHub REST, PAT auth
    slack.ts           # Slack Web API, user token auth
    confluence.ts      # Confluence REST, Basic Auth
    linear.ts          # Linear GraphQL, API key auth
    granola.ts         # (stub) Local filesystem read
    adf-to-markdown.ts       # Jira ADF format converter
    slack-mrkdwn.ts          # Slack mrkdwn format converter
    confluence-storage.ts    # Confluence XHTML format converter
  pipeline/
    preprocessor.ts    # sort, dedup, truncate, assemble
    extraction.ts      # Pass 1: per-source LLM extraction
    reconciliation.ts  # Pass 2: cross-source merge
    generation.ts      # Pass 3: StructuredBrief output (JSON, not markdown)
    types.ts           # All Zod schemas (extraction, reconciliation, StructuredBrief)
    llm/               # LLM client abstraction (Claude API)
    prompts/           # System/user prompt builders per pass
  components/
    brief/             # Brief section components (Timeline, PersonRow, QuestionCard, etc.)
    dashboard/         # Per-brief intelligence dashboard (charts, stats)
    analytics/         # Cross-ticket analytics page
    ui/                # shadcn/ui primitives
    BriefView.tsx      # Main brief page (router container)
    BriefContent.tsx   # Composes brief sections from StructuredBrief
    ActionBar.tsx      # Fixed bottom action bar
    SettingsPage.tsx   # Source configuration
    CommandPalette.tsx # Cmd+K ticket search
    ParticleConstellation.tsx  # Three.js empty state animation
    RecentBriefs.tsx   # Brief history on empty state
  mcp/
    server.ts          # Standalone MCP server (stdio, two tools)
  lib/
    compile.ts         # Orchestrates fetch + pipeline
    demo-scenario.ts   # DOSSIER-42 fixture data for demo mode
    brief-markdown.ts  # StructuredBrief -> markdown for copy action
    settings-provider.ts  # Pluggable settings (Tauri IPC vs file-based)
    ipc.ts             # Tauri IPC wrappers
  types/               # Shared TypeScript types
  hooks/               # React hooks (use-brief)
```

## Docs

- `docs/PRD.md` — full product requirements, schema, interfaces
- `docs/DESIGN-SYSTEM.md` — color tokens, typography, component specs
- `docs/MCP-SETUP.md` — MCP server setup for Claude Code / Cursor
- `docs/integration-*.md` — per-source API research (auth, rate limits, data formats)
- `docs/plans/` — design and implementation plans (chronological)
