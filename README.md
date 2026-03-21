# Dossier

A local-first desktop app that takes a ticket ID and builds a full context brief by synthesizing across Jira, Slack, Confluence, GitHub, and meeting transcripts.

**Status:** Design & prototyping phase. Synthesis engine validated.

## The Problem

Engineers spend 30-60 minutes per ticket gathering context from scattered tools. The information exists — it's just in 5 different places, written at different times, by different people, with different levels of currency.

## The Solution

Enter a ticket ID → get a structured brief with timeline, key people, open questions, contradictions between sources, and a recommended reading order. Not a chat interface. Not a search box. A compiled dossier.

## Architecture

### Synthesis Engine (3-pass pipeline)
1. **Per-source extraction** — each source gets a focused prompt that pulls structured facts (decisions, questions, blockers, risks, people, timeline events)
2. **Cross-source reconciliation** — merges extractions, detects contradictions, identifies gaps (unanswered questions, dropped action items, missing stakeholders)
3. **Brief generation** — renders reconciled data as a structured human-readable document

Validated against test data with 6 embedded contradictions across 5 sources. **6/6 caught.**

### Tech Stack (planned)
- **Tauri v2 + React + TypeScript** — same stack as Conclave
- **SQLite** — local storage for briefs, source data, vector embeddings
- **BYOK AI** — Claude/OpenAI/Gemini/Ollama for synthesis passes
- **OAuth** — Jira, Slack, Confluence, GitHub connections
- **Granola** — direct filesystem read (no API needed)

## Project Structure

```
dossier/
├── README.md
├── prompts/
│   └── synthesis-prompts.md      # 3-pass extraction/reconciliation/brief prompts
├── prototypes/
│   ├── context-brief-v2.html     # Brief UI prototype (gold standard)
│   ├── onboarding-final.html     # Progressive source reveal onboarding
│   ├── components.html           # shadcn/ui component showcase
│   ├── onboarding-a-minimal.html
│   ├── onboarding-b-conversational.html
│   └── onboarding-c-classified.html
├── test-data/
│   ├── jira-ticket.json          # Mock ENG-4521 ticket
│   ├── slack-thread.json         # 33-message thread with buried decision
│   ├── confluence-doc.json       # Stale tech doc with unresolved comments
│   ├── github-prs.json           # Draft PR + merged prerequisite
│   ├── meeting-transcript.json   # Sprint planning excerpt
│   ├── pass1-*.json              # Per-source extraction outputs
│   ├── pass2-reconciled.json     # Cross-source reconciliation
│   └── pass3-brief.md            # Final generated brief
├── assets/
│   └── dossier-placeholder-logo.svg
└── docs/
    ├── proposal.md               # Market research, competitive analysis, GTM
    └── DESIGN-SYSTEM.md          # Tokens, components, interaction patterns
```

## Brand

- **Aesthetic:** Intelligence/espionage — "designed by someone with clearance"
- **Fonts:** Inter (body) + JetBrains Mono (code/labels)
- **Colors:** Dark (#020617), primary (#EDEDED), card (#0a0c14), border (#1A1A1A)
- **Logo:** Abstract seal/emblem (placeholder: shield with laurel)
- **No mascot.** Seal/emblem only.

## Pricing (planned)

| Tier | Price | Includes |
|------|-------|----------|
| Free | $0 | 2 sources, 10 briefs/mo |
| Pro | $10/mo | Unlimited, BYOK AI |
| Team | $8/user/mo | (later) |

## Competitors

- **Unblocked** ($30M raised) — enterprise, cloud, chat interface, "context engine" branding
- **Glean** — enterprise search, not ticket-scoped
- **Augment Code** ($977M) — full coding platform with context engine
- **MCP ecosystem** — siloed per-source, no cross-source synthesis

**Differentiation:** Structured brief (not chat), meeting transcripts as first-class source, individual-first (no admin buy-in), local-first + BYOK.
