# Enhanced Loading UX Design

## Goal

Replace the static pulsing icon + single stage message with a progress bar and typewriter-style log that keeps users engaged during the 60+ second LLM pipeline.

## Architecture

All changes are contained in `BriefLoading.tsx`. No changes to the hook, pipeline, or props interface. The existing `stage` prop drives both the progress bar and stage-triggered log lines. Flavor lines fire on an interval to fill gaps between stage changes.

## Progress Bar

Thin (2px) horizontal bar, max 320px wide. Track: `var(--ds-border)`. Fill: `var(--ds-accent, #3b82f6)` with a subtle shimmer animation on the filled portion. CSS transition on `width` (~500ms ease) for smooth filling.

Stage-to-progress mapping:

| Stage | Progress |
|-------|----------|
| `initializing` | 5% |
| `fetching:*` | 10-20% (split evenly per source) |
| `preprocessing` | 25% |
| `extracting:*` | 30-60% (split evenly per source) |
| `reconciling` | 70% |
| `generating` | 90% |

## Typewriter Log

Monospace, 11px, `var(--ds-tertiary)`. Lines appear one at a time, typing out at ~30ms/char. Show last 5 lines; older lines fade to 0 opacity over 300ms.

### Stage-driven lines (triggered by stage prop changes)

- `initializing` -> `> INITIALIZING SECURE BRIEFING PROTOCOL...`
- `fetching:jira` -> `> ESTABLISHING CONTACT... Jira`
- `fetching:github` -> `> ESTABLISHING CONTACT... GitHub`
- `preprocessing` -> `> ALL SOURCES ACQUIRED. Preparing extraction...`
- `extracting:jira` -> `> RUNNING EXTRACTION PROTOCOL... Jira`
- `extracting:github` -> `> RUNNING EXTRACTION PROTOCOL... GitHub`
- `reconciling` -> `> CROSS-REFERENCING INTELLIGENCE...`
- `generating` -> `> COMPILING FINAL DOSSIER...`

### Flavor lines (timed filler, every 3-4s during LLM waits)

Pool of ~15 lines, shuffled, never repeated in a session:

- `> Scanning commit history for anomalies...`
- `> Checking for contradictions in the record...`
- `> Correlating timestamps across sources...`
- `> Verifying personnel identities...`
- `> Analyzing discussion sentiment...`
- `> Cross-checking review approvals...`
- `> Mapping stakeholder connections...`
- `> Evaluating priority signals...`
- `> Parsing technical specifications...`
- `> Reviewing decision audit trail...`
- `> Indexing related discussions...`
- `> Assessing implementation risk factors...`
- `> Triangulating status reports...`
- `> Decoding architectural decisions...`
- `> Cataloging open questions...`

Flavor lines pause when a stage-driven line needs to appear. Interval resets after each stage change.

## Layout

```
[Dossier Icon with pulse]
DOSSIER: {ticketId}
[====progress bar========-------]
> STAGE LINE...
> flavor line...
> flavor line...
> NEXT STAGE LINE...
[Source badges]
```

## What stays the same

- Dossier folder icon with pulse animation
- Ticket ID label
- Source badges row
- Props interface: `{ ticketId, stage, sources }`

## What changes

- Static stage message replaced by typewriter log
- Progress bar added between ticket ID and log
- New internal state: `logLines[]`, `progress`, `currentFlavorIndex`

No new dependencies. Pure CSS + React state.
