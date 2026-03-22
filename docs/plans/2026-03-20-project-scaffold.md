# Project Scaffold Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Scaffold the Tauri v2 + React + TypeScript desktop app with SQLite database, source connector types, planned file structure, and basic app shell (command palette, brief view, settings).

**Architecture:** Tauri v2 backend (Rust) owns SQLite via rusqlite exclusively — no tauri-plugin-sql. All DB access goes through `#[tauri::command]` handlers. React frontend with Vite, Tailwind CSS v3, shadcn/ui. Three-layer architecture boundary: connectors (deterministic) -> preprocessor (deterministic) -> synthesis pipeline (LLM). This task scaffolds the skeleton only.

**Tech Stack:** Tauri v2 (latest stable), React 19, TypeScript, Vite, Tailwind CSS v3, shadcn/ui, React Router v7, rusqlite, Geist Sans + Geist Mono fonts

## Grill Decisions (2026-03-20)

| # | Decision |
|---|----------|
| 1 | Init Tauri directly in repo root, restore any clobbered files via git |
| 2 | Tailwind v3 with `tailwind.config.js` for shadcn compatibility |
| 3 | Geist Sans + Geist Mono (update DESIGN-SYSTEM.md) |
| 4 | Drop tauri-plugin-sql entirely. rusqlite only, all DB via `#[tauri::command]` |
| 5 | React Router v7: `/`, `/settings`, `/brief/:ticketId` |
| 6 | Stub updater plugin with placeholder endpoint (PRD §15) |
| 7 | Simple settings grid, no onboarding flow |
| 8 | Install shadcn with CSS variables applied, don't hand-tweak component files yet |
| 9 | Database in app data dir (`com.usedossier.app`) |
| 10 | Identifier: `com.usedossier.app`, window title: `Dossier` |
| 11 | Native title bar (no frameless window) |
| 12 | 1200x800 initial window, 800x500 minimum |

---

### Task 1: Initialize Tauri v2 with React + TypeScript + Vite

**Context:** We have docs/, assets/, test-data/, prompts/, prototypes/ in the repo root. We init Tauri directly here and restore anything clobbered.

**Step 1: Scaffold Tauri v2 app in repo root**

Run `npm create tauri-app@latest` targeting the current directory with the `react-ts` template. If the CLI doesn't support in-place init, create in /tmp and copy files over.

**Step 2: Restore any clobbered files**

Check `git diff` and `git status` after init. Restore any overwritten files (README.md, .gitignore, CLAUDE.md) from git. Merge .gitignore additions (keep both Tauri ignores and our existing ignores).

**Step 3: Configure Tauri app identity**

In `src-tauri/tauri.conf.json`:
- `identifier`: `com.usedossier.app`
- `productName`: `Dossier`
- `title`: `Dossier`
- Window: `width: 1200, height: 800, minWidth: 800, minHeight: 500`
- Keep native title bar (decorations: true)

**Step 4: Install dependencies and verify**

```bash
npm install
cargo check --manifest-path src-tauri/Cargo.toml
```

Verify the project compiles. Don't need to open a window yet.

**Step 5: Commit**

```
🎉 feat: initialize Tauri v2 app with React + TypeScript + Vite
```

---

### Task 2: Configure Tailwind CSS v3 + shadcn/ui + Design System Tokens

**Context:** Using Tailwind v3 (not v4) for shadcn compatibility. Fonts are Geist Sans + Geist Mono (not Inter). Design tokens from docs/DESIGN-SYSTEM.md.

**Step 1: Install Tailwind CSS v3**

```bash
npm install -D tailwindcss postcss autoprefixer
npx tailwindcss init -p
```

Configure `tailwind.config.js` with content paths and extend theme with design system tokens.

**Step 2: Initialize shadcn/ui**

```bash
npx shadcn@latest init
```

This creates `components.json` and `src/lib/utils.ts`.

**Step 3: Apply design system CSS tokens**

In the main CSS file, set up:
- Tailwind directives (@tailwind base/components/utilities)
- CSS custom properties from DESIGN-SYSTEM.md:
  - Base: --bg (#020617), --surface-hover (#111111), --card-bg (#0a0c14), --primary (#EDEDED), --body (#B4B4BD), --secondary (#888888), --tertiary (#555555), --border (#1A1A1A)
  - Source brand: --jira (#4c9aff), --slack (#E01E5A), --confluence (#1868DB), --github (#EDEDED), --granola (#F59E0B)
  - Semantic: --warning (#FBBF24), --insight (#A78BFA), --success (#22c55e)
- shadcn/ui HSL theme variables (:root block from DESIGN-SYSTEM.md §shadcn Theme Config)
- Font imports: Geist Sans + Geist Mono (from npm packages or CDN)
- Typography rendering (-webkit-font-smoothing: antialiased)
- Film grain overlay (body::before with SVG noise)
- Selection color, scrollbar styling
- Reduced motion media query (`prefers-reduced-motion: reduce`)

**Step 4: Update DESIGN-SYSTEM.md font references**

Change font stack from Inter to Geist Sans, JetBrains Mono to Geist Mono. Update the Google Fonts import line.

**Step 5: Install MVP shadcn components**

```bash
npx shadcn@latest add command dialog input button badge separator tooltip scroll-area skeleton avatar tabs
```

**Step 6: Verify build**

```bash
npm run dev
```

Verify Tailwind classes apply and design system colors render on the dark background.

**Step 7: Commit**

```
💄 feat: configure Tailwind CSS v3, shadcn/ui, and design system tokens with Geist fonts
```

---

### Task 3: Set Up Tauri Plugins + rusqlite

**Context:** No tauri-plugin-sql (decision #4). We use rusqlite exclusively for database. Add shell plugin for opening URLs and updater plugin stub per PRD §15.

**Step 1: Add Rust dependencies**

In `src-tauri/Cargo.toml`:
```toml
tauri-plugin-shell = "2"
tauri-plugin-updater = "2"
rusqlite = { version = "0.32", features = ["bundled"] }
```

**Step 2: Register plugins in Tauri app builder**

In `src-tauri/src/lib.rs` (or main.rs):
```rust
.plugin(tauri_plugin_shell::init())
```

Note: updater plugin registration requires a pubkey — skip registration for now but keep the dependency. Add placeholder updater config in `tauri.conf.json`:
```json
"plugins": {
  "updater": {
    "endpoints": [
      "https://api.usedossier.io/updates/{{target}}/{{current_version}}"
    ]
  }
}
```

**Step 3: Verify compilation**

```bash
cargo check --manifest-path src-tauri/Cargo.toml
```

**Step 4: Commit**

```
➕ feat: add Tauri plugins (shell, updater stub) and rusqlite dependency
```

---

### Task 4: Create SQLite Schema (PRD §12)

**Context:** Schema lives in Rust via rusqlite. All 7 tables from PRD §12. Database stored in app data dir. WAL mode for desktop performance.

**Step 1: Create db module**

Create:
- `src-tauri/src/db/mod.rs` — re-exports
- `src-tauri/src/db/schema.rs` — CREATE TABLE statements + init function
- `src-tauri/src/db/migrations.rs` — version-based migration runner

**Step 2: Implement schema.rs**

`init_db(path: &Path) -> Result<Connection>`:
1. Open/create SQLite file
2. Enable WAL mode (`PRAGMA journal_mode=WAL`)
3. Enable foreign keys (`PRAGMA foreign_keys=ON`)
4. CREATE TABLE IF NOT EXISTS for all 7 tables:
   - `connections` (OAuth connections, source health)
   - `tickets` (first-class ticket entities)
   - `source_data` (cached raw + processed chunks)
   - `briefs` (generated briefs with markdown + agent format)
   - `brief_contradictions` (promoted from JSON for queryability)
   - `brief_people` (promoted from JSON for queryability)
   - `settings` (key-value store)
5. Create all indexes (idx_tickets_ext, idx_source_data_ticket, idx_briefs_ticket, idx_contradictions_brief, idx_people_brief)

SQL comes verbatim from PRD §12.

**Step 3: Implement migrations.rs**

- `schema_version` table with single row
- `migrate(conn: &Connection) -> Result<()>` — checks version, runs pending migrations
- Version 1 = full schema from Step 2
- Future versions add ALTER TABLE statements

**Step 4: Wire into Tauri startup**

In the Tauri app builder `.setup()` hook:
1. Get app data dir from Tauri's path resolver
2. Create dir if not exists
3. Call `init_db(data_dir.join("dossier.db"))`
4. Store connection in Tauri managed state for command handlers

**Step 5: Add test**

`#[cfg(test)]` in schema.rs: create in-memory DB, verify all 7 tables exist via `sqlite_master` query.

**Step 6: Verify**

```bash
cargo test --manifest-path src-tauri/Cargo.toml
cargo check --manifest-path src-tauri/Cargo.toml
```

**Step 7: Commit**

```
🏗️ feat: create SQLite schema from PRD data model (7 tables, WAL mode, migration runner)
```

---

### Task 5: Create Source Connector TypeScript Types (PRD §13)

**Context:** Core type definitions from PRD §13 Source Abstraction Interface. Types only, no implementation.

**Step 1: Create src/types/sources.ts**

Exact definitions from PRD §13:
- `SourceType` = `'jira' | 'slack' | 'github' | 'confluence' | 'granola' | 'linear'`
- `ConnectionStatus` = `'connected' | 'expired' | 'disconnected' | 'error'`
- `TicketRef` — { externalId, sourceType, url? }
- `SourceChunk` — { id, kind, content, author?, timestamp?, url, raw? }
- `SourcePayload` — { sourceType, ticketRef, fetchedAt, chunks, people, urls, dateRange }
- `FetchOpts` — { maxAge?, maxChunks? }
- `SourceConnector` — { id, displayName, icon, status(), connect(), disconnect(), refreshIfNeeded(), fetchContext() }
- `PreparedExtraction` — { sourceType, ticketRef, text, chunkCount, truncated, people, dateRange }

**Step 2: Create src/types/briefs.ts**

Types matching SQL schema from PRD §12:
- `Brief` — { id, ticketId, version, status, generatedAt, sourcesUsed, inputHash, markdown, agentFormat, generationTimeMs, tokenUsage }
- `BriefContradiction` — { id, briefId, severity, description, sourceA, sourceB, resolved }
- `BriefPerson` — { id, briefId, name, role, stance, activityLevel, sources }

**Step 3: Create src/types/settings.ts**

- `ConnectionConfig` — { id, sourceType, displayName, status, lastSync, config }

**Step 4: Create src/types/index.ts**

Barrel export all types.

**Step 5: Verify**

```bash
npx tsc --noEmit
```

**Step 6: Commit**

```
🏷️ feat: define source connector and brief TypeScript types from PRD spec
```

---

### Task 6: Create Planned File Structure + React Router

**Context:** CLAUDE.md specifies directory structure. We also set up React Router v7 with routes: `/`, `/settings`, `/brief/:ticketId`.

**Step 1: Install React Router**

```bash
npm install react-router-dom
```

**Step 2: Create frontend connector stubs**

```
src/connectors/
  index.ts          — barrel export
  jira.ts           — "// Jira source connector — implements SourceConnector"
  slack.ts          — stub
  github.ts         — stub
  confluence.ts     — stub
  granola.ts        — stub
  linear.ts         — stub
```

Each stub exports nothing, just a comment describing its future purpose.

**Step 3: Create frontend pipeline stubs**

```
src/pipeline/
  index.ts          — barrel export
  preprocessor.ts   — export placeholder prepareForExtraction function signature (returns stub)
  extraction.ts     — "// Pass 1: per-source LLM extraction"
  reconciliation.ts — "// Pass 2: cross-source merge"
  generation.ts     — "// Pass 3: brief output"
```

**Step 4: Create backend module stubs**

```
src-tauri/src/connectors/mod.rs  — "// Rust-side OAuth + token management"
src-tauri/src/commands/mod.rs    — "// Tauri IPC command handlers"
```

Wire into lib.rs:
```rust
mod connectors;
mod commands;
mod db;
```

**Step 5: Set up React Router**

In `src/main.tsx`, wrap app with `BrowserRouter`. In `src/App.tsx`, define routes:
- `/` — BriefView (empty state)
- `/settings` — SettingsPage
- `/brief/:ticketId` — BriefView (with ticket context)

Create placeholder page components if they don't exist yet (they'll be fleshed out in Task 7).

**Step 6: Verify**

```bash
cargo check --manifest-path src-tauri/Cargo.toml
npx tsc --noEmit
```

**Step 7: Commit**

```
🏗️ feat: create planned file structure with React Router and module stubs
```

---

### Task 7: Build Basic App Shell

**Context:** Command palette (Cmd+K), empty brief view, action bar, settings page with 6 connection cards. Uses shadcn/ui + design system tokens. React Router handles navigation.

**Step 1: Build CommandPalette component**

`src/components/CommandPalette.tsx`:
- Uses shadcn `Command` (which wraps cmdk)
- Opens/closes via prop + Cmd+K global listener
- Rendered as a Dialog overlay
- Input: 15px font, no border, no background, --primary color
- Footer: 1px top border, hint text "Enter a ticket ID to compile a brief" in mono 11px
- Cmd+Enter navigates to `/brief/:ticketId` (via React Router)
- Escape closes
- Positioned: centered, 22vh from top, max-width 520px
- Background: #0c0e18, border: 1px solid var(--border), border-radius: 10px

**Step 2: Build BriefView component**

`src/components/BriefView.tsx`:
- If no ticketId param: empty state with centered message and Cmd+K keyboard shortcut hint
- If ticketId param: placeholder "Brief for {ticketId}" (real rendering comes later)
- Container: max-width 640px, margin auto, padding 64px 24px 140px
- Typography matches design system

**Step 3: Build ActionBar component**

`src/components/ActionBar.tsx`:
- Fixed bottom center, dark pill group per DESIGN-SYSTEM.md
- Buttons: "Compile Brief" (primary bg), "Copy for Agent" (secondary), "Sources" (secondary, navigates to /settings)
- Each button has a keyboard shortcut badge (Cmd+K, Cmd+Shift+C, Cmd+,)
- Styling: gap 1px, --border background, border-radius 8px, box-shadow

**Step 4: Build SettingsPage component**

`src/components/SettingsPage.tsx`:
- Title: "Sources" (not "Settings")
- Grid of 6 connection cards: Jira, Slack, GitHub, Confluence, Granola, Linear
- Each card: source name, colored icon/indicator, status badge ("Not connected" in --tertiary), "Establish secure channel" button (disabled)
- Back navigation (button or Escape) to `/`
- Cards use --card-bg background, --border

**Step 5: Wire up App.tsx**

- Global keyboard shortcut listener (Cmd+K, Cmd+,, Escape)
- CommandPalette rendered as overlay on all routes
- Routes render BriefView or SettingsPage
- ActionBar rendered on brief routes only

**Step 6: Verify the full app**

```bash
npm run dev
```

Confirm:
- Dark themed, correct background color
- Cmd+K opens palette with ticket input
- Typing a ticket ID and pressing Cmd+Enter navigates to /brief/:id
- Action bar visible at bottom
- Sources page shows 6 placeholder cards
- Escape/back navigation works
- Geist fonts rendering correctly

**Step 7: Commit**

```
✨ feat: build app shell with command palette, brief view, action bar, and settings
```

---

## Task Dependency Graph

```
Task 1 (Tauri init)
  ├── Task 2 (Tailwind + shadcn + design tokens) ─┐
  ├── Task 3 (Tauri plugins + rusqlite) ──┐        │
  │     └── Task 4 (SQLite schema)  ──────┤        │
  └── Task 5 (TS types) ─────────────────┤        │
                                          ▼        │
                                   Task 6 (File structure + Router)
                                          │        │
                                          ▼        ▼
                                   Task 7 (App shell) ← needs both 2 and 6
```

Tasks 2, 3, and 5 can run in parallel after Task 1.
Task 4 depends on Task 3.
Task 6 depends on Tasks 4 + 5.
Task 7 depends on Tasks 2 + 6.

## Notes for the Implementing Engineer

- **Tauri v2 not v1:** Plugin registration uses `.plugin()`. Config is `tauri.conf.json`.
- **rusqlite ONLY:** No tauri-plugin-sql. All database access through Rust `#[tauri::command]` handlers.
- **Tailwind v3 not v4:** Use `tailwind.config.js`, not CSS-first config.
- **Geist fonts not Inter:** Geist Sans + Geist Mono. Install via npm (`geist` package) or CDN.
- **shadcn/ui:** Copy-paste components in `src/components/ui/`. Don't hand-customize for this scaffold.
- **No emojis in code:** Per CLAUDE.md. Only in commit messages.
- **No co-authored-by:** Per global CLAUDE.md rules.
- **Credentials:** Never in SQLite or config. System keychain only.
- **Window:** 1200x800 default, 800x500 min. Native title bar.
- **App identifier:** `com.usedossier.app`
- **Updater:** Stub config with `https://api.usedossier.io/updates/{{target}}/{{current_version}}`, no signing keys yet.
