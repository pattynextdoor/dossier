# Brief History Design

## Goal

Show recent compiled briefs on the home/empty state so users can revisit past briefs with one click.

## Approach

A `RecentBriefs` component on the empty state that calls `listBriefs(10)` on mount, renders clickable rows, and navigates to `/brief/:ticketId` on click. Cached brief loads instantly from SQLite.

## Data

Uses existing `listBriefs` IPC (built in brief caching task). Returns `BriefSummary[]` with ticketId, generatedAt, sourcesUsed, generationTimeMs.

## Component: RecentBriefs

Each row shows:
- Ticket ID (monospace, primary label)
- Relative timestamp ("2h ago") via shared `timeAgo` helper
- Source dots (colored circles from source brand colors)
- Click → `navigate(/brief/:ticketId)`

Max 10 items. Renders nothing if no cached briefs exist. Appears below existing empty state hint with a "Recent" section label.

Styling: `var(--card-bg)` background, `var(--ds-border)` border, `var(--surface-hover)` on hover. Matches existing design system.

## Integration

- `BriefView.tsx` — Add `<RecentBriefs />` in the `!ticketId` empty state block
- `src/lib/time.ts` — Extract `timeAgo` from `BriefContent.tsx` to shared utility
- `BriefContent.tsx` — Import `timeAgo` from new shared location

## What We Skip

- Search/filter on history
- Delete individual history items
- Sidebar or persistent history UI
- Pagination (10 items is enough for now)
