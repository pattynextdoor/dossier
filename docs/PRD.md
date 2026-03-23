# Dossier — Product Requirements Document

**Version:** 0.1 (Draft)  
**Last updated:** March 20, 2026  
**Author:** Patty Tumbucon + Vex  

---

## 1. Problem Statement

Software engineers at companies with 20+ person engineering teams lose **30-60 minutes per ticket** gathering context scattered across Jira, Slack, Confluence, GitHub, and meeting notes. The information exists — it's fragmented across tools, written at different times, by different people, with different levels of currency.

Engineers cope by opening 8+ browser tabs, manually searching each tool, mentally reconciling contradictions between sources, and hoping they didn't miss the critical Slack thread where the real decision was made.

No tool synthesizes across all these sources into a single, structured brief. Enterprise search tools (Glean, Rovo) require org-wide deployment and IT buy-in. AI coding tools (Sourcegraph, Greptile) only see code. Meeting tools (Granola, Otter) only see transcripts. The gap is a **personal, local-first tool** that an individual engineer can install and use today.

---

## 2. Product Vision

**Dossier** is a local-first desktop app that takes a ticket ID and compiles a context brief by synthesizing information from Jira/Linear, Slack, Confluence, GitHub, and meeting transcripts.

Enter a ticket. Get a dossier.

Not a chat interface. Not a search box. A compiled intelligence brief — structured, attributed, with contradictions flagged and gaps identified.

### Core Value Proposition

"Dossier does the 30-minute context hunt for you and tells you what the Confluence doc got wrong."

### Principles

1. **Brief, not chat.** Output is a structured document, not a conversation. Every section earns its space.
2. **Local-first.** Your data stays on your machine. No cloud. No telemetry. BYOK AI.
3. **Individual-first.** No admin buy-in. No SSO setup. Download, connect, go.
4. **Sources of truth, ranked.** When Jira says one thing and Slack says another, Dossier tells you which is current and why.
5. **Show the gaps.** The most valuable insight is often what's *missing* — the unanswered question, the dropped action item, the stakeholder nobody looped in.

---

## 3. User Personas

### 3A. Gloria Daniels — "The New Team Member"

**Role:** Software Engineer, 3 months into a new job  
**Company:** Series B fintech, 45 engineers, uses Jira + Slack + Confluence + GitHub  
**Pain:**
- Every ticket requires 45+ minutes of archaeology because she doesn't have institutional knowledge yet
- She doesn't know which Slack channels have the relevant discussions
- Confluence docs look authoritative but she can't tell which ones are stale
- She's embarrassed to keep asking teammates for context that "should be obvious"
- Her onboarding buddy left the company 2 weeks after she joined

**What Dossier gives her:**
- Instant context without asking anyone
- A "Recommended Reading Order" that tells her what to read first and what to skip
- Confidence that she's not missing critical background

**Success metric:** Time-to-first-commit on unfamiliar tickets drops from 4 hours to 1 hour.

---

### 3B. Earl Bennett — "The Tech Lead"

**Role:** Senior Software Engineer / Tech Lead, 2+ years at company  
**Company:** Mid-size edtech, 60 engineers, uses Linear + Slack + GitHub + Granola  
**Pain:**
- He has the institutional knowledge but still wastes 20 min per ticket re-finding things he's already read
- Sprint planning requires him to context-switch across 8-12 tickets rapidly
- He reviews PRs from teammates who don't include enough context — he has to reconstruct it himself
- He's in too many meetings and relies on Granola transcripts to catch what he missed, but linking meeting discussions to specific tickets is manual
- He's frustrated that decisions made in Slack threads never make it back into Linear

**What Dossier gives him:**
- Rapid context switching during sprint planning — one brief per ticket, pre-compiled
- PR reviews with full context: what the ticket decided, what the Slack thread discussed, what the meeting concluded
- A record of contradictions between what Linear says and what Slack decided

**Success metric:** Sprint planning prep time drops from 90 minutes to 30. PR reviews that require "go read the Slack thread" drop to zero.

---

### 3C. Vanessa Phillips — "The PM Who Needs to Ship"

**Role:** Senior Product Manager  
**Company:** Growth-stage SaaS, 35 engineers, uses Jira + Slack + Confluence  
**Pain:**
- She writes detailed Jira tickets and Confluence specs, but by the time engineering starts, the scope has shifted through Slack conversations she wasn't in
- Stakeholder updates require her to manually aggregate status from Jira, GitHub, and engineer check-ins
- She can't tell if a ticket is actually blocked or if the engineer just forgot to update the status
- She suspects important decisions are being made in DMs and private channels she's not in

**What Dossier gives her:**
- A single view of what's *actually* happening on a ticket vs what Jira says
- Flagged contradictions between her spec and what's being built
- Visibility into which of her open questions were actually addressed

**Success metric:** Stakeholder update prep drops from 45 minutes to 10. Zero surprises at sprint review.

---

### 3D. Mattias Herwig — "The Incident Responder"

**Role:** Platform Engineer / SRE  
**Company:** Series C marketplace, 80 engineers, uses Linear + Slack + GitHub  
**Pain:**
- During incidents, he's pulled into tickets he's never seen before and needs context in under 5 minutes
- Post-incident reviews require reconstructing a timeline from multiple Slack threads, PR histories, and deploy logs
- He joins war rooms where everyone assumes he already knows the background on the affected system
- The relevant Confluence runbook was last updated 8 months ago and is dangerously stale

**What Dossier gives him:**
- Sub-5-minute context acquisition during incidents
- A unified timeline across all sources for post-incident review
- Staleness detection on the docs everyone trusts during emergencies

**Success metric:** Incident mean-time-to-context drops from 15 minutes to 3. Post-incident timeline construction drops from 2 hours to 20 minutes.

---

### 3E. Diana Rogers — "The Skeptical Staff Engineer"

**Role:** Staff Engineer, architect role  
**Company:** Public company, 200+ engineers, uses Jira + Slack + Confluence + GitHub  
**Pain:**
- She's involved in cross-team initiatives where context is spread across 3+ team Jira boards, 10+ Slack channels, and multiple Confluence spaces
- She needs to understand the *political* context of a decision — not just what was decided, but who pushed back and why
- She's burned by "AI tools" that hallucinate or give shallow summaries
- She won't install anything that sends her company's code or conversations to a third-party server

**What Dossier gives her:**
- Cross-team synthesis she currently does manually in a Google Doc
- People mapping — who's involved, what's their stance, are they aligned?
- Local-first + BYOK addresses her security concerns completely
- The contradictions section proves Dossier is doing real analysis, not summarization

**Success metric:** Cross-team initiative context docs that took half a day now take 30 minutes. She trusts the output enough to share briefs with other architects.

---

## 4. Feature Requirements

### 4.1 Core Features (MVP)

#### F1: Ticket Input
- User enters a ticket ID (e.g., "ENG-4521", "TEAM-123", or a full URL)
- App identifies the source (Jira or Linear) and fetches the ticket
- Auto-complete from recently active tickets
- URL paste detection (Jira/Linear URLs auto-parsed)

#### F2: Source Connection
- OAuth flows for Jira/Confluence (unified), Slack, GitHub
- API key input for Linear
- Device Flow for GitHub (code + browser confirmation)
- Connection status dashboard showing each source's health
- Token refresh handled silently in background
- Credentials stored in system keychain (macOS Keychain, Windows Credential Manager)

#### F3: Context Gathering
- Automatic cross-source search using ticket ID as primary key
- Jira/Linear: issue details, comments, changelog, linked issues, sprint info
- GitHub: PRs matching ticket ID (title, branch name, body, commit messages)
- Source-specific fetchers behind a common abstraction layer
- Progress indicator showing which sources are being queried
- Graceful degradation — produce brief with whatever sources are connected

#### F4: Synthesis Engine
- Three-pass pipeline:
  - **Pass 1:** Per-source extraction (structured facts: decisions, questions, blockers, risks, people, timeline)
  - **Pass 2:** Cross-source reconciliation (contradictions, gaps, unified timeline, people mapping)
  - **Pass 3:** Brief generation (human-readable structured document)
- BYOK AI: Claude, OpenAI, Gemini, or local models via Ollama
- Model selection in settings (default: Claude Sonnet for extraction, Claude for synthesis)
- Streaming output — brief sections appear as they're generated

#### F5: Brief Display
- Structured sections: Summary, Key People, Timeline, Current Approach, Open Questions, Contradictions, Blockers, Recommended Reading Order
- Source attribution on every fact (clickable links to original source)
- Expandable sections for detail
- Contradiction highlighting with severity indicators
- Staleness warnings on cited documents

#### F6: Brief Actions
- **Copy as Markdown** — full brief for pasting into docs/notes
- **Copy for Agent** — compressed, prompt-optimized format for pasting into Claude Code / Cursor / ChatGPT
- **Regenerate** — re-fetch sources and re-synthesize (if context has changed)
- **Save** — persist brief locally for future reference

#### F7: Brief History
- List of previously generated briefs
- Quick re-open without regeneration
- Diff view: regenerate and see what changed since last brief
- Search across saved briefs

### 4.2 Phase 2 Features

#### F8: Slack Integration
- Search Slack for ticket ID mentions across all accessible channels
- Fetch full threads containing ticket references
- User token auth (sees what the user sees, including private channels)
- Rate-limited queue with caching (Slack search is 20 req/min)

#### F9: Confluence Integration
- Reuse Atlassian OAuth from Jira connection
- CQL search for pages mentioning ticket ID
- Jira remote links discovery
- ADF/storage format → markdown conversion
- Inline comment extraction

#### F10: Meeting Transcript Integration (Granola)
- Read from local Granola cache (`~/Library/Application Support/Granola/cache-v3.json`)
- Match meetings to tickets by title, participant overlap, and temporal proximity
- No auth required — direct filesystem access
- Graceful handling if Granola isn't installed

### 4.3 Phase 3 Features

#### F11: Onboarding Flow
- Progressive source connection — start with one source, show value immediately
- "The brief IS the onboarding" — enter a ticket, see partial brief with redacted gaps, connect sources to reveal sections
- Deferred API key input — use free brief allocation before requiring BYOK

#### F12: Agent-Native Access (MCP Server)
- Local MCP server that coding tools can query
- Endpoint: given a ticket ID, return the agent-optimized brief
- Claude Code / Cursor can pull context automatically when working on related code
- Runs alongside the desktop app

#### F13: Brief Diff / Watch
- Track a ticket over time — regenerate periodically and surface what changed
- Notification when significant new context appears (new PR, new Slack thread, status change)
- Timeline diff view

---

## 5. Non-Functional Requirements

### 5.1 Performance
- Brief generation: < 30 seconds for 2 sources, < 60 seconds for 5 sources
- Source fetching: parallelized across all connected sources
- UI responsive during generation (streaming output)
- Cache hit: < 2 seconds for previously generated briefs

### 5.2 Security
- All credentials in system keychain — never in config files or SQLite
- All API calls from Tauri Rust backend — no tokens in webview process
- OAuth with PKCE on all flows
- No telemetry by default — opt-in only
- No data leaves the machine except to connected source APIs and BYOK LLM
- SQLite cache encrypted at rest (SQLCipher or equivalent)

### 5.3 Privacy
- User controls which sources are connected
- No usage data collected without explicit consent
- Briefs stored locally only — no cloud sync
- "Delete all data" option in settings (tokens, cache, briefs, history)

### 5.4 Compatibility
- macOS 12+ (primary)
- Windows 10+ (secondary)
- Linux (best-effort)
- Tauri v2 provides cross-platform from single codebase

### 5.5 Offline Support
- Previously generated briefs readable offline
- Re-synthesis requires network (source APIs + LLM)
- Granola data available offline (local filesystem)

---

## 6. Tech Stack

| Layer | Technology | Rationale |
|---|---|---|
| Desktop framework | Tauri v2 | Cross-platform, Rust backend, small binary, secure |
| Frontend | React + TypeScript | Patty's strongest frontend stack |
| Styling | Tailwind + shadcn/ui | Design system already defined with Dossier tokens |
| Backend logic | Rust (Tauri commands) | OAuth, API calls, token management, caching |
| Local storage | SQLite (via rusqlite) | Briefs, cache, history, settings |
| AI integration | BYOK via HTTP | Claude API, OpenAI API, Ollama (localhost) |
| Token storage | System keychain | macOS Keychain, Windows Credential Manager |
| Content parsing | Custom ADF→MD (Rust) | Jira/Confluence content conversion |

---

## 7. Business Model

### Pricing

| Tier | Price | Includes |
|---|---|---|
| Free | $0 | All sources, 5 briefs/month, BYOK required |
| Pro | $12/month ($120/year) | All sources, unlimited briefs, BYOK required |
| Team | $10/user/month | (Phase 3) Shared briefs, team settings, SSO |

All tiers are BYOK — Dossier never hosts or proxies LLM calls. Users provide their own API key (Claude, OpenAI, Gemini, or Ollama). This is both a privacy feature ("your data never touches our servers, not even for AI") and a business advantage (zero marginal cost per user, no margin risk from heavy usage).

### Revenue Model
- Individual subscription (credit card, Stripe)
- No enterprise sales until organic demand
- BYOK-only means near-zero marginal cost — every subscription is pure margin minus Stripe fees

### Go-To-Market
1. **Day 1:** HN Show HN + r/programming + dev Twitter
2. **Day 30:** Blog post ("The hidden tax of context switching") + dev newsletters
3. **Day 60:** Build in public + VS Code/Raycast extensions + MCP server
4. **Enterprise:** Wait for inbound — don't build SSO/admin until companies ask

---

## 8. Success Metrics

### Launch (first 30 days)
- 500+ downloads
- 50+ weekly active users
- 10+ paid Pro conversions
- NPS > 40

### Growth (90 days)
- 2,000+ downloads
- 200+ WAU
- 50+ paying users ($500+ MRR)
- 3+ organic mentions (HN, Twitter, blog posts)

### Product Health
- Brief generation success rate > 95%
- Average brief generation time < 45 seconds
- Source connection success rate > 90% on first attempt
- User generates 3+ briefs per week (retention signal)

---

## 9. Risks & Mitigations

| Risk | Severity | Mitigation |
|---|---|---|
| Slack rate limits throttle experience | High | Aggressive caching, queue with priority, batch search |
| ADF parsing misses edge cases | Medium | Start with common node types, add as discovered, community testing |
| OAuth complexity deters onboarding | High | One-source minimum, progressive connection, clear error messages |
| AI hallucinations in synthesis | High | Attribution on every fact, source links, "Show sources" toggle |
| Atlassian/Slack changes API or auth | Medium | Abstract source layer, version pinning, monitoring |
| Enterprise IT blocks OAuth for desktop apps | Medium | API token fallback for Jira, PAT for GitHub, clear docs |
| Competitors (Unblocked) ship similar brief feature | Medium | Speed to market, local-first trust advantage, meeting transcript differentiation |
| Users don't trust AI-generated briefs | Medium | Contradictions section proves analysis depth, source attribution builds trust |
| Granola changes local data format | Low | Version detection, graceful degradation, community tools as canary |

---

## 10. Error Handling & Edge Cases

### Design Philosophy

Progressive source status panel: always attempt all sources in parallel, show real-time per-source progress, produce the best brief possible with whatever succeeded. Failures are visible and actionable but never block the happy path unnecessarily.

Critical failures (ticket not found, no LLM key) fail fast — no point fetching sources if synthesis is impossible.

### Source Status Panel

During brief generation, a collapsible panel shows per-source status in real time:

```
✅ Jira           Ticket fetched, 12 comments
⏳ GitHub          Searching PRs...
❌ Slack           Rate limited — retrying in 8s
✅ Confluence      2 pages found
⬚  Granola         Not connected
```

After generation, the brief header shows **source badges**:

```
Sources: 🟢 Jira  🟢 GitHub  🟡 Slack (partial)  🟢 Confluence  ⚫ Granola
```

- **🟢 Green** — source fetched and included in synthesis
- **🟡 Yellow** — partial data (rate limited, timed out mid-fetch, some items failed)
- **🔴 Red** — source failed entirely (auth expired, server error)
- **⚫ Grey** — not connected

Clicking any non-green badge shows what happened and offers **per-source retry** without regenerating the entire brief.

### Failure Categories

| Category | Examples | Behavior |
|---|---|---|
| **Ticket not found** | Bad ID, wrong source, no access | Fail fast. Inline error below input: "No ticket found for ENG-4521 in Jira. Check the ID or verify access." No source fetching attempted. |
| **No LLM configured** | No API key, key invalid, key exhausted | Fail fast before source fetching. Modal: "AI model not configured. Add your API key in Settings." |
| **Auth expired** | OAuth token refresh failed, user revoked | Skip source, mark 🔴. Badge action: "Reconnect [Source]" opens OAuth flow. |
| **Source error** | 500, timeout, rate limit exhaustion | Skip or use partial data, mark 🟡/🔴. Automatic retry with backoff for transient errors (429, 503). |
| **Source empty** | No Slack threads mention this ticket | Mark 🟢 (successful fetch, zero results). Brief section shows: "No Slack discussions found for this ticket." |
| **LLM extraction failure** | Timeout, malformed output, content policy | Retry once automatically. If still failing, fall back to **raw timeline** (chronological source chunks without synthesis). Note: "AI synthesis unavailable. Showing unprocessed source data." |
| **Partial source data** | 3 of 5 Slack threads fetched before rate limit | Include what we got, mark 🟡. Brief section footnote: "Based on partial Slack data (3 of 5 threads)." |

### Critical vs Non-Critical

**Critical (halt immediately):**
- Ticket not found / inaccessible
- No LLM key configured
- All connected sources failed simultaneously

**Non-critical (degrade gracefully):**
- Individual source failures
- Rate limiting
- LLM extraction failure (fall back to raw timeline)
- Granola not installed

### Per-Source Retry

When the user clicks "Retry" on a failed source badge:
1. Re-fetch that source only
2. Re-run Pass 1 extraction for that source
3. Re-run Pass 2 reconciliation with the new data merged in
4. Re-run Pass 3 brief generation
5. Update the brief in place (diff highlight optional)

This is more expensive than initial generation (re-runs passes 2-3) but avoids refetching successful sources.

---

## 11. Caching Strategy

### Philosophy

Start with fixed TTLs (simple, predictable). Store `fetched_at` and `change_hash` in `source_data` from day one so we can evolve to adaptive TTLs without schema changes.

### Fixed TTLs (MVP)

| Source | TTL | Rationale |
|---|---|---|
| Jira | 5 min | Tickets change frequently (status, comments, assignments) |
| Slack | 15 min | Threads are bursty; rate limits are tight (Tier 1 as of March 2026) |
| GitHub | 10 min | PRs update moderately; generous rate limits (5,000 req/hr) |
| Confluence | 60 min | Docs change slowly; pages are large so re-fetching is expensive |
| Granola | 0 (always fresh) | Local filesystem read — zero cost, zero rate limits |
| Linear | 5 min | Same update frequency as Jira |

On brief generation: check `source_data.fetched_at`. If within TTL, use cache. Otherwise re-fetch. User can override with **Force Refresh** (ignores TTL, re-fetches all sources).

### Schema Support

```sql
-- Already in source_data table:
-- fetched_at TEXT    — when this data was fetched
-- Add for future adaptive caching:
ALTER TABLE source_data ADD COLUMN change_hash TEXT;  -- hash of response, for change detection
ALTER TABLE source_data ADD COLUMN effective_ttl INTEGER;  -- learned TTL in seconds (future)
```

### Evolution Path (Post-MVP)

**Phase 2: Stale-While-Revalidate** — Serve cached data instantly, background re-fetch if stale. "New data available — [Update brief]" toast when revalidation completes.

**Phase 3: Adaptive TTL** — TTL adjusts based on ticket activity level (hot/active/dormant) and change_hash feedback. If re-fetch returns same hash, double TTL next time. If content changed, halve it. Cache learns per-ticket-per-source volatility.

---

## 12. Brief Format

### Universal Skeleton + Type-Aware Sections

One template with a fixed skeleton (always present) plus optional sections the LLM includes when the source data supports them. No explicit ticket-type detection — sections self-select based on content.

#### Always Present

| Section | Purpose |
|---|---|
| **Summary** | 2-3 sentences. Current state, not original plan. Lead with what's true now. |
| **Key People** | Name, role, stance, last active. Who to talk to if stuck. |
| **Timeline** | Chronological significant events. Highlight direction changes. |
| **Open Questions** | Raised but unresolved. Who raised it, where, why it matters. |
| **Contradictions** | Where sources disagree. Which is current. What needs updating. |
| **Recommended Reading Order** | Top 2-3 things to read. What to skip and why. |

#### Include If Relevant (LLM decides)

| Section | When It Appears | Typical Ticket Types |
|---|---|---|
| **Impact & Symptoms** | User-facing issues, error rates, affected systems | Bug, incident |
| **Root Cause Analysis** | Investigation findings, hypothesis, evidence | Bug, incident |
| **Acceptance Criteria** | Defined success conditions, edge cases, sign-off requirements | Feature, story |
| **Design Decisions** | UX/architecture choices with rationale | Feature, refactor |
| **Migration/Rollback Plan** | Step-by-step rollout, what to do if it breaks | Refactor, infrastructure |
| **Affected Consumers** | Teams, services, or APIs impacted by the change | Refactor, cross-team |
| **Dependency Map** | What this blocks, what blocks this, cross-team links | Epic, cross-team |
| **Findings & Recommendation** | Options evaluated, tradeoffs, suggested path | Spike, investigation |

#### Prompt Guardrails

- **Word budget:** 400-800 words for the full brief. Every section must earn its space.
- **Omission rule:** Empty sections are worse than missing sections. If source data doesn't support a section, don't include it.
- **Hybrid tickets:** A ticket can trigger multiple optional sections (e.g., a feature-refactor gets both "Acceptance Criteria" and "Migration Plan").
- **Section ordering:** Skeleton sections maintain fixed order. Optional sections appear between "Timeline" and "Open Questions," ordered by relevance.

#### Validation Plan

Stress test with three ticket archetypes before shipping:
1. **Bug ticket** — should self-select Impact & Symptoms, Root Cause Analysis
2. **Feature ticket** — should self-select Acceptance Criteria, Design Decisions
3. **Refactor ticket** — should self-select Migration/Rollback Plan, Affected Consumers

If optional sections don't self-select correctly, add examples to the prompt rather than switching to explicit templates.

---

## 13. Linear vs Jira Strategy

### Approach

Both implement `SourceConnector` (§14) — same `SourcePayload` output, different internals. The synthesis pipeline is source-agnostic.

### Key Divergences

| Dimension | Jira | Linear |
|---|---|---|
| API style | REST (multiple endpoints) | GraphQL (single endpoint, nested) |
| Auth | OAuth 2.0 (3LO), rotating refresh tokens | Personal API key or OAuth 2.0 |
| Rate limits | Points-based (65k/hr), varies per endpoint | 1,800 req/min flat |
| Content format | ADF (needs conversion to markdown) | Markdown native |
| Changelog | Explicit `/changelog` endpoint | `issueHistory` GraphQL query |
| Custom fields | Heavy enterprise usage, dynamic schema | Labels + custom views |

### Ticket-Specific Methods

Both connectors add two methods beyond `SourceConnector` (not formalized as a shared interface — only two implementations, extract interface if a third ticket source appears):

- **`parseInput(input: string): TicketRef | null`** — Resolves "ENG-4521" or a full URL into a `TicketRef`. Checks against cached project keys to determine which source owns the ticket.
- **`fetchTicketMeta(ref: TicketRef): Promise<TicketMeta>`** — Lightweight single API call returning title, status, assignee, URL. Enables instant feedback in the UI while full brief loads (~1-2s vs 30s).

### Build Order

1. **Jira first.** Harder connector (ADF conversion, complex OAuth, points-based rate limits, enterprise custom fields) and bigger market (~75%+ of target users). De-risks the pipeline.
2. **Linear second.** Cleaner API, markdown-native, simpler auth. Faster to build once `SourcePayload` shape is battle-tested.

---

## 14. Agent-Optimized Format

### Two Formats, One Data Source

Both generated from Pass 2 reconciled data. Different rendering for different consumers.

#### "Copy for Agent" (Clipboard) — Human-Readable Compressed

Used when user clicks "Copy for Agent" button. Designed to be pasted into any AI tool (Claude, ChatGPT, Cursor, Claude Code).

```
<context source="Dossier" ticket="ENG-4521" generated="2026-03-20">
This is a synthesized context brief from multiple sources (Jira, Slack, GitHub, Confluence).
Use it to understand the ticket before writing code. Flag if any assumptions conflict with this context.

CURRENT STATE: Hybrid migration approach (new → GraphQL, legacy → REST). In Progress, Sprint 24.
⚠ STALE: Jira description says "full migration" — overridden by Slack thread (Mar 7).

PEOPLE:
- Sarah Chen (PM) — wants exponential backoff max 3 retries
- Alex Kim (Eng) — built webhook endpoint (PR #892), good reviewer

CONTRADICTIONS:
1. [HIGH] Jira: "full migration" vs Slack+Meeting: "hybrid" → Hybrid is current
2. [MED] Confluence architecture section stale (pre-dates hybrid decision)

UNRESOLVED:
1. [HIGH] Post-max-retry behavior undefined
2. [HIGH] Backward compat for API keys (Marcus, unanswered)

RELEVANT CODE:
- src/services/payment/webhook-handler.ts (modify this)
- PR #892 (merged) — webhook endpoint foundation
</context>
```

**Design choices:**
- Instruction preamble tells receiving LLM what the context is and how to use it
- "Flag if any assumptions conflict" turns passive context into active guardrail
- Labels (`⚠ STALE`, `[HIGH]`) are universally understood by both humans and LLMs
- Human-scannable before pasting — user can verify what they're sharing

#### MCP Server Format (Phase 3) — Machine-Parseable XML

Served via local MCP endpoint. Coding tools (Claude Code, Cursor) query programmatically.

```xml
<dossier ticket="ENG-4521" generated="2026-03-20T14:30:00Z" sources="jira,slack,github,confluence">
<summary>Add retry logic to payment webhook handler. Hybrid approach decided.</summary>
<state status="in_progress" sprint="24" approach="hybrid migration"/>
<people>
  <person name="Sarah Chen" role="PM" stance="wants exponential backoff, max 3 retries"/>
  <person name="Marcus Rodriguez" role="Eng" stance="backward compat concern" flag="unresolved"/>
</people>
<contradictions>
  <c severity="high" fact="migration approach" current="hybrid" stale_source="jira"/>
</contradictions>
<open_questions>
  <q priority="high">Post-max-retry behavior undefined</q>
</open_questions>
<code_context>
  <file path="src/services/payment/webhook-handler.ts" relevance="primary"/>
  <pr number="892" status="merged" title="Add webhook endpoint"/>
</code_context>
</dossier>
```

**Design choices:**
- XML tags give coding tools programmatic access to specific sections
- Claude handles XML context blocks particularly well (Anthropic-recommended pattern)
- Maximally token-efficient — no filler, no formatting whitespace
- Metadata as attributes, content as values

---

## 15. Auto-Update Mechanism

### Approach

Own the update URL from day one, use GitHub Releases as the backend. The URL is baked into every shipped binary — can't change it later without stranding users.

### Architecture

```
App (Tauri updater plugin)
  → https://api.usedossier.io/updates/{{target}}/{{current_version}}
    → Phase 1: Cloudflare Worker proxies to GitHub Releases latest.json
    → Phase 2: Real endpoint with analytics, staged rollouts, min version enforcement
```

### Tauri Configuration

```json
{
  "plugins": {
    "updater": {
      "pubkey": "GENERATED_PUBLIC_KEY",
      "endpoints": [
        "https://api.usedossier.io/updates/{{target}}/{{current_version}}"
      ]
    }
  },
  "bundle": {
    "createUpdaterArtifacts": true
  }
}
```

### Signing

- Key pair generated via `tauri signer generate`
- Private key stored as CI secret (`TAURI_SIGNING_PRIVATE_KEY`)
- Public key embedded in `tauri.conf.json`
- All update artifacts signed — Tauri enforces this, cannot be disabled

### CI Pipeline

Tag `v*` → GitHub Actions builds macOS (aarch64 + x86_64), Windows (x86_64), Linux (x86_64) → uploads `.tar.gz`/`.exe`/`.AppImage` + `.sig` files + `latest.json` to GitHub Releases.

### Evolution Path

| Phase | What | When |
|---|---|---|
| Phase 1 | Cloudflare Worker redirect to GitHub Releases | Launch |
| Phase 2 | Real update server with version comparison + analytics | 1,000+ users |
| Phase 3 | Staged rollouts (% rollout), min version enforcement | Enterprise/team tier |

---

## 16. Keyboard Shortcuts

### Philosophy

Small, learnable set following platform conventions. Command palette (⌘K) is the universal escape hatch — everything is searchable there. No modes, no leader keys.

### Shortcut Map

#### Global (always active)

| Shortcut | Action |
|---|---|
| `⌘K` | Command palette (primary input, all actions searchable) |
| `⌘,` | Settings |
| `⌘/` | Toggle history sidebar |
| `⌘I` | Toggle source status panel |
| `Escape` | Close overlay / back / dismiss |

#### Brief View (when viewing a brief)

| Shortcut | Action |
|---|---|
| `⌘R` | Regenerate current brief |
| `⌘C` | Copy brief as Markdown (when no text selected) |
| `⌘⇧C` | Copy for Agent (always copies agent format) |
| `⌘E` | Expand/collapse all sections |
| `⌘S` | Save brief |
| `↑` / `↓` | Navigate between sections |
| `Enter` | Expand/collapse current section |
| `Tab` / `⇧Tab` | Next / previous section |
| `⌘↑` / `⌘↓` | Jump to first / last section |

#### Command Palette (when ⌘K is open)

| Shortcut | Action |
|---|---|
| `↑` / `↓` | Navigate results |
| `Enter` | Select action |
| `⌘Enter` | Generate brief (from ticket input) |
| `Escape` | Close palette |

### ⌘C Behavior

- **Text selected:** Copy selection (standard OS behavior)
- **Nothing selected:** Copy full brief as Markdown
- **⌘⇧C always:** Copy agent-optimized format regardless of selection

### Command Palette Actions (no dedicated shortcut)

Force refresh all sources, retry specific source, export as PDF, open ticket in browser, clear brief history, change AI model, manage connections.

### Windows/Linux Mapping

`⌘` → `Ctrl` for all shortcuts. `⌘⇧C` → `Ctrl+Shift+C`.

---

## 17. Accessibility

### Philosophy

Build with accessible foundations from day one (semantic HTML, Radix/shadcn ARIA, system preferences). Document accessible behavior for custom components in the design system. Defer full compliance testing and VPAT until enterprise customers request it.

### MVP Accessibility

| Requirement | How |
|---|---|
| Semantic HTML | Proper heading hierarchy (h1-h3), landmark regions, lists |
| ARIA roles + keyboard | shadcn/ui (Radix primitives) — free: focus management, roles, keyboard interactions |
| Focus rings | Visible on all interactive elements, 2px solid #4C9AFF, offset 2px |
| Color contrast | #EDEDED on #020617 = 15.7:1 ratio (passes AAA). All text passes WCAG AA. |
| Reduced motion | `prefers-reduced-motion: reduce` → disable all transitions/animations |
| Live regions | `aria-live="polite"` on brief generation area. `aria-live="assertive"` for errors. |
| Focus traps | Command palette and modals trap focus. Escape releases. |
| Keyboard navigation | All core flows navigable via Tab, Enter, Escape, arrow keys (per §16) |
| Min touch target | 44×44px for all interactive elements |

### Custom Component Accessibility (document in design system)

For each custom component, define:
- **Keyboard behavior** — which keys do what
- **Screen reader text** — what gets announced
- **Focus management** — where focus goes on open/close/transition

Components needing custom accessibility work:
- **Source status panel** — badges need `aria-label` ("Jira: connected, 12 comments found")
- **Brief section navigator** — sections need `role="region"` with `aria-label`, expand/collapse needs `aria-expanded`
- **Contradiction cards** — severity needs `aria-label` ("High severity contradiction")
- **Brief generation progress** — `aria-live` updates ("Fetching Slack... GitHub complete... Brief ready")

### Deferred (when enterprise requests)

- Light mode / high contrast mode
- Comprehensive VoiceOver + NVDA testing
- VPAT documentation
- Skip navigation links
- `aria-describedby` for complex tooltips and status indicators

---

## 18. Open Questions

1. **Brief format universality** — Does one template work for bug tickets, feature epics, and refactors? Need to stress test.
2. **Enterprise OAuth restrictions** — Some companies restrict which apps can get OAuth grants. How common is this? Does API token fallback suffice?
3. ~~**LLM cost at scale**~~ — Resolved: all tiers are BYOK-only. Users bear their own LLM costs. A fast single-pass mode may still be valuable as a UX feature (speed vs depth tradeoff) but is no longer a margin concern.
4. **Competitive moat** — If Cursor/Claude Code add native Jira/Slack context, does Dossier's structured brief format remain differentiated enough?
5. **Private channel ethics** — User token gives access to private channels. Should Dossier surface content from channels the ticket creator can't see? (Probably yes — the user authorized it — but worth documenting.)

---

## 11. Milestones

| Milestone | Target | What Ships |
|---|---|---|
| M1: First Brief | Week 4 | Jira + GitHub → brief with 2-source synthesis |
| M2: Full MVP | Week 6 | + Linear, onboarding, brief history, settings |
| M3: Slack + Confluence | Week 8 | 4-5 source synthesis, caching layer |
| M4: Granola + Polish | Week 10 | Meeting transcripts, Copy for Agent, diff view |
| M5: Private Beta | Week 12 | 50-100 users, feedback collection, bug fixes |
| M6: Public Launch | Week 14 | Landing page, HN/Reddit/PH, download page |

---

## 12. Data Model

### Philosophy

Start document-oriented (JSON blobs), promote to relational columns as patterns stabilize. Tickets, briefs, connections, and people earn structured tables. Raw API responses, LLM extraction output, and reconciliation results stay as JSON.

### Schema (Phase 1 — MVP)

```sql
-- OAuth connections and source health
CREATE TABLE connections (
  id TEXT PRIMARY KEY,
  source_type TEXT NOT NULL,          -- 'jira' | 'slack' | 'github' | 'confluence' | 'granola' | 'linear'
  display_name TEXT,                  -- "Patty's Jira" or workspace name
  status TEXT NOT NULL DEFAULT 'disconnected',  -- 'connected' | 'expired' | 'disconnected' | 'error'
  last_sync TEXT,                     -- ISO timestamp
  config JSON                         -- source-specific: cloud_id, workspace_id, scopes, etc.
  -- credentials stored in system keychain, NOT here
);

-- Tickets as first-class entities
CREATE TABLE tickets (
  id TEXT PRIMARY KEY,
  external_id TEXT NOT NULL,          -- "ENG-4521", "TEAM-123"
  source_type TEXT NOT NULL,          -- 'jira' | 'linear'
  title TEXT,
  status TEXT,
  assignee TEXT,
  project TEXT,
  url TEXT,                           -- deep link to source
  last_fetched TEXT,                  -- ISO timestamp
  raw JSON                            -- full API response
);
CREATE UNIQUE INDEX idx_tickets_ext ON tickets(source_type, external_id);

-- Cached source data (raw + pre-processed chunks)
CREATE TABLE source_data (
  id TEXT PRIMARY KEY,
  ticket_id TEXT NOT NULL REFERENCES tickets(id),
  source_type TEXT NOT NULL,
  source_ref TEXT,                    -- "C0123456789/1234567890.123456" or "page/65537" or "PR#847"
  fetched_at TEXT NOT NULL,
  chunks JSON,                        -- SourceChunk[] after connector processing
  raw JSON,                           -- original API responses (debug/reprocessing)
  extracted JSON                      -- Pass 1 output (populated after extraction)
);
CREATE INDEX idx_source_data_ticket ON source_data(ticket_id);

-- Generated briefs
CREATE TABLE briefs (
  id TEXT PRIMARY KEY,
  ticket_id TEXT NOT NULL REFERENCES tickets(id),
  version INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'generating', -- 'generating' | 'complete' | 'failed'
  generated_at TEXT NOT NULL,
  sources_used JSON,                  -- ["jira", "slack", "github"] — which sources contributed
  input_hash TEXT,                    -- hash of source_data used — for staleness detection
  pass2_reconciled JSON,              -- Pass 2 output: merged timeline, contradictions, gaps
  markdown TEXT,                      -- Pass 3 output: human-readable brief
  agent_format TEXT,                  -- Pass 3 output: compressed prompt-optimized format
  generation_time_ms INTEGER,
  token_usage JSON                    -- { pass1: N, pass2: N, pass3: N, total: N }
);
CREATE INDEX idx_briefs_ticket ON briefs(ticket_id);

-- Contradictions promoted to queryable rows (populated from pass2_reconciled JSON)
CREATE TABLE brief_contradictions (
  id TEXT PRIMARY KEY,
  brief_id TEXT NOT NULL REFERENCES briefs(id),
  severity TEXT NOT NULL,             -- 'high' | 'medium' | 'low'
  description TEXT NOT NULL,
  source_a TEXT,                      -- which source says X
  source_b TEXT,                      -- which source says Y
  resolved INTEGER DEFAULT 0         -- user can mark resolved
);
CREATE INDEX idx_contradictions_brief ON brief_contradictions(brief_id);

-- People promoted to queryable rows (populated from pass2 people mapping)
CREATE TABLE brief_people (
  id TEXT PRIMARY KEY,
  brief_id TEXT NOT NULL REFERENCES briefs(id),
  name TEXT NOT NULL,
  role TEXT,
  stance TEXT,                        -- their position on the ticket's decisions
  activity_level TEXT,                -- 'high' | 'medium' | 'low'
  sources JSON                        -- ["jira", "slack", "meeting"] — where they appeared
);
CREATE INDEX idx_people_brief ON brief_people(brief_id);

-- User settings
CREATE TABLE settings (
  key TEXT PRIMARY KEY,
  value JSON
);
```

### Migration Strategy

Phase 1 ships this schema. As patterns emerge:
- If we keep querying `json_extract(pass2_reconciled, '$.timeline')`, promote timeline events to their own table
- If brief search becomes important, add FTS5 virtual table over `briefs.markdown`
- If cross-brief people analysis matters, deduplicate `brief_people` into a global `people` table with canonical names

---

## 13. Source Abstraction Interface

### Architecture Boundary

Three layers, each with a clear responsibility:

```
┌─────────────────────────────────────────────────┐
│  Synthesis Pipeline (LLM)                        │
│  Pass 1: per-source extraction prompts           │
│  Pass 2: cross-source reconciliation             │
│  Pass 3: brief generation                        │
│  ─── everything below this line is deterministic ─│
├─────────────────────────────────────────────────┤
│  Pre-Processor                                   │
│  sort chunks chronologically                     │
│  dedup by URL                                    │
│  truncate oversized content                      │
│  assemble text for LLM prompt                    │
├─────────────────────────────────────────────────┤
│  Source Connectors                               │
│  auth (OAuth/PAT/filesystem)                     │
│  API calls + pagination + rate limiting          │
│  format conversion (ADF→md, mrkdwn→md, etc.)    │
│  return SourcePayload with markdown chunks       │
└─────────────────────────────────────────────────┘
```

### The Boundary Rule

**Connectors own format conversion. The LLM owns semantic extraction.**

If it's mechanical (ADF→markdown, Slack blocks→text, PR diff parsing), it belongs in the connector. If it requires judgment (is this comment a decision or just a question? is this doc stale?), it belongs in the LLM prompt.

### TypeScript Interface

```typescript
type SourceType = 'jira' | 'slack' | 'github' | 'confluence' | 'granola' | 'linear';

type ConnectionStatus = 'connected' | 'expired' | 'disconnected' | 'error';

interface TicketRef {
  externalId: string;       // "ENG-4521"
  sourceType: 'jira' | 'linear';
  url?: string;
}

interface SourceChunk {
  id: string;               // unique within this payload
  kind: string;             // source-native: "issue", "comment", "thread", "page", "pr", "review", "commit", "transcript"
  content: string;          // markdown — connector converts from native format
  author?: string;
  timestamp?: string;       // ISO 8601
  url: string;              // deep link to source
  raw?: unknown;            // original API response, for debugging
}

interface SourcePayload {
  sourceType: SourceType;
  ticketRef: TicketRef;
  fetchedAt: string;        // ISO 8601
  chunks: SourceChunk[];
  people: string[];         // names/handles found deterministically
  urls: string[];           // all deep links
  dateRange: {
    earliest: string;
    latest: string;
  };
}

interface FetchOpts {
  maxAge?: number;          // skip fetch if cached data is newer than N seconds
  maxChunks?: number;       // limit result size
}

interface SourceConnector {
  id: SourceType;
  displayName: string;
  icon: string;             // SVG path or component name
  
  // Auth lifecycle
  status(): Promise<ConnectionStatus>;
  connect(): Promise<void>;
  disconnect(): Promise<void>;
  refreshIfNeeded(): Promise<void>;
  
  // Fetch + convert to readable chunks
  fetchContext(ticket: TicketRef, opts?: FetchOpts): Promise<SourcePayload>;
}
```

### Pre-Processor Contract

```typescript
interface PreparedExtraction {
  sourceType: SourceType;
  ticketRef: TicketRef;
  text: string;             // assembled markdown for LLM prompt
  chunkCount: number;
  truncated: boolean;
  people: string[];
  dateRange: { earliest: string; latest: string };
}

function prepareForExtraction(payload: SourcePayload): PreparedExtraction;
```
