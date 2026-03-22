# End-to-End Flow — Design Document

**Date:** 2026-03-21
**Status:** Approved

---

## Overview

Wire the Dossier app end-to-end: settings page for credential input, a loading experience with intelligence-agency aesthetic, and rendered brief display with copy actions. This completes the M1 milestone — "Enter a ticket, get a dossier."

---

## 1. Settings Page: Source Configuration

Each source card in the existing grid becomes expandable. Click a card to expand and show source-specific config fields. Only Jira and GitHub for MVP; others show "Coming soon."

### Jira Fields
- Base URL (e.g., `https://yourcompany.atlassian.net`)
- Email
- API Token (link to Atlassian token page)

### GitHub Fields
- Personal Access Token
- Owner (org or user)
- Repository name

### Card States
- `disconnected` — Grey dot, "Not connected", click to expand
- `connected` — Green dot, "Connected", click to expand (shows filled fields, editable)
- `error` — Red dot, shows error message

### Save Flow
Click "Connect" -> save fields via `setSetting()` IPC calls (keyed as `jira_base_url`, `jira_email`, `jira_api_token`, `github_pat`, `github_owner`, `github_repo`) -> lightweight API health check -> update card status.

Connectors already read from these exact setting keys.

No keychain integration for MVP — tokens in SQLite settings table. Migrate to keychain later.

---

## 2. Loading Experience: Dossier Assembly

When user submits a ticket ID, navigate to `/brief/:ticketId` and show a centered loading experience with two visual layers.

### Top: Dossier Animation
Stylized folder/document icon, centered. Subtle CSS pulse animation. Below it, a status line that updates through stages with a typewriter-style transition:

```
Establishing contact with Jira...
Intel received from Jira. Contacting GitHub...
Sources acquired. Extracting key facts...
Cross-referencing sources...
Compiling your dossier...
```

Intelligence/dossier metaphor, short active phrases.

### Bottom: Source Status Row
Horizontal row of source badges for queried sources. Each shows:
- Source icon/name
- Spinner -> checkmark as fetching completes
- Chunk count when done (e.g., "12 items")

Maps to `onProgress` callback stages: `preprocessing`, `extracting:jira`, `extracting:github`, `reconciling`, `generating`.

### Transitions
- Loading -> brief: fade-in replaces loading state with rendered brief
- Error: loading view shows error inline with "Try again" button
- Partial failure: brief renders with yellow badge on failed source

---

## 3. Brief Display

Rendered brief fills main content area (max-width 720px, centered). Three zones.

### Header Zone
- Ticket ID + title as page heading
- Source badges row (green/yellow/red/grey dots with source names)
- "Generated 2 min ago" timestamp
- Token usage behind a subtle "i" icon

### Body Zone
- Rendered markdown via `react-markdown` + `remark-gfm`
- Headings in Geist Sans, proper h2/h3 hierarchy
- Source attribution links clickable, open in default browser via Tauri opener
- Contradiction severity badges as colored inline labels: [HIGH] red, [MEDIUM] amber, [LOW] grey
- Code blocks and tables styled for dark theme

### ActionBar (enhanced)
- "Compile Brief" -> opens Cmd+K (existing)
- "Copy Markdown" -> copies brief.markdown to clipboard, "Copied!" toast for 2s
- "Copy for Agent" -> copies brief.agentFormat to clipboard, same toast
- "Regenerate" -> re-runs pipeline, replaces brief with loading state

No section collapse for MVP — briefs are 400-800 words.

---

## 4. Data Flow & State Management

React hooks only, no state management library. Single `useBrief()` hook encapsulates the compilation flow.

### App-Level State
```typescript
ticketId: string | null
briefResult: PipelineResult | null
briefStatus: 'idle' | 'loading' | 'complete' | 'error'
loadingStage: string
error: string | null
```

### Compilation Flow
1. User enters ticket ID in CommandPalette -> navigates to `/brief/:ticketId`
2. BriefView mounts, no briefResult for this ticket -> triggers compilation
3. `useBrief()` hook creates LlmClient via `createClaudeClient()` (API key from settings)
4. Hook fetches source payloads in parallel: `jiraConnector.fetchContext()` + `githubConnector.fetchContext()` for connected sources only
5. Passes payloads to `compileBrief(payloads, llm, ticketTitle, { onProgress })`
6. `onProgress` callback updates `loadingStage` -> drives loading UI
7. Success: briefResult set, status -> complete, fade-in to brief
8. Error: error set, status -> error, show error + retry

### Connector Selection
Hook checks which sources are configured by reading settings (e.g., `jira_api_token` exists -> include Jira). Only fetches from connected sources. Zero connected sources -> error pointing to Settings.

---

## 5. New Dependencies & File Structure

### New npm dependencies
- `react-markdown` — markdown rendering
- `remark-gfm` — GFM support (tables, strikethrough)

### File Structure

```
src/
  hooks/
    use-brief.ts              # compileBrief orchestration hook
  components/
    SettingsPage.tsx           # modify: expandable source cards with config forms
    BriefView.tsx              # modify: loading experience + rendered brief
    ActionBar.tsx              # modify: copy actions + regenerate button
    BriefLoading.tsx           # new: dossier assembly animation + source status
    BriefContent.tsx           # new: rendered markdown with header + source badges
    SourceBadge.tsx            # new: small status badge (icon + dot + label)
    Toast.tsx                  # new: minimal "Copied!" feedback toast
    App.tsx                    # modify: route brief state through
  lib/
    compile.ts                # new: thin wrapper connecting connectors -> pipeline
```

### Not adding
- No state management library (hooks sufficient)
- No markdown editor — read-only rendering
- No brief persistence to DB (in-memory for MVP)
- No keychain integration (settings table for now)
