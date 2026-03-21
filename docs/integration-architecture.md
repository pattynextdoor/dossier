# Dossier — Integration Architecture

> How Dossier connects to external sources, authenticates, fetches data, and handles the messy reality of cross-tool linking.

---

## Authentication Strategy

Three OAuth flows cover five sources. Granola requires no auth.

### Flow 1: Atlassian (Jira + Confluence)

**Protocol:** OAuth 2.0 (3LO) — one grant covers both services.

| Detail | Value |
|---|---|
| Auth URL | `https://auth.atlassian.com/authorize` |
| Token URL | `https://auth.atlassian.com/oauth/token` |
| Redirect | `dossier://auth/atlassian` (Tauri custom URI) |
| Scopes (Jira) | `read:jira-work read:jira-user read:issue.changelog:jira` |
| Scopes (Confluence) | `read:content:confluence read:page:confluence read:comment:confluence` |
| Token refresh | Yes — refresh tokens last until revoked |
| Cloud ID discovery | `GET https://api.atlassian.com/oauth/token/accessible-resources` returns list of sites |
| Base URL pattern | `https://api.atlassian.com/ex/jira/{cloudId}/rest/api/3/...` |

**Key details:**
- Register as OAuth 2.0 app in Atlassian Developer Console (not a Connect app)
- User authorizes once, gets access to both Jira and Confluence for that Atlassian site
- Must handle multi-site: user may have access to multiple Atlassian orgs
- Tokens stored in system keychain via Tauri secure storage

### Flow 2: Slack

**Protocol:** OAuth 2.0 v2 with User Tokens.

| Detail | Value |
|---|---|
| Auth URL | `https://slack.com/oauth/v2/authorize` |
| Token URL | `https://slack.com/api/oauth.v2.access` |
| Redirect | `dossier://auth/slack` (Tauri custom URI) |
| Token type | User token (`xoxp-*`), NOT bot token |
| Scopes | `search:read channels:read channels:history groups:read groups:history im:read im:history mpim:read mpim:history users:read files:read` |
| Token refresh | No — Slack user tokens don't expire (but can be revoked) |

**Key details:**
- Must use User Tokens to see what the user can see (private channels, DMs)
- Bot tokens would only see channels the bot is invited to — useless for context briefs
- Slack requires HTTPS redirect URIs, but custom URI schemes (`dossier://`) bypass this
- Create app at api.slack.com/apps, start with "From scratch"
- Start unlisted (direct install link) — App Directory listing later when distribution matters

### Flow 3: GitHub

**Protocol:** GitHub App with Device Flow.

| Detail | Value |
|---|---|
| Auth URL | Device Flow: `POST https://github.com/login/device/code` |
| Token URL | `POST https://github.com/login/oauth/access_token` |
| Redirect | None needed (Device Flow uses polling) |
| Permissions | `contents:read`, `issues:read`, `pull_requests:read`, `metadata:read` |
| Token refresh | GitHub App installation tokens expire after 1 hour; refresh via JWT |

**Key details:**
- Device Flow is ideal for desktop apps — user sees a code, enters it at github.com/login/device
- No redirect URI needed, no localhost server, no webview
- Fine-grained permissions at repository level
- Alternative: OAuth App with localhost callback (simpler but less granular)
- Alternative: Personal Access Token (for power users who want to skip OAuth)

### Flow 4: Granola (No Auth)

| Detail | Value |
|---|---|
| Access method | Direct filesystem read |
| Data path | `~/Library/Application Support/Granola/cache-v3.json` |
| Format | JSON — meetings, transcripts, speaker attribution, timestamps |
| Auth required | None |

**Key details:**
- Read local file directly — no API, no tokens, no rate limits
- Community tools (Raycast extension, granola-export) validate this approach
- File may not exist if user doesn't use Granola — handle gracefully
- Official API exists but requires Enterprise plan — local file is sufficient

### Flow 5: Linear (Phase 2)

| Detail | Value |
|---|---|
| Auth options | Personal API key (simple) or OAuth 2.0 |
| API | GraphQL at `https://api.linear.app/graphql` |
| Rate limit | 1,800 req/min (very generous) |
| Key queries | Issues, comments, history, linked PRs |
| Format | Markdown everywhere |

**Key details:**
- Linear is simpler than Jira in every dimension — cleaner API, better rate limits, markdown instead of ADF
- Personal API key is fine for MVP; OAuth for polish
- Strong native GitHub integration — Linear auto-links PRs via branch names
- Alternative to Jira, not in addition to (most teams use one or the other)

---

## Rate Limits

### Budget Per Brief

A single brief generation for one ticket touches approximately:

| Source | Requests | Rate Impact | Notes |
|---|---|---|---|
| Jira | 3-5 | ~10 points | Issue + comments + changelog + linked issues |
| Confluence | 2-4 | ~8 points | CQL search + page content for 1-2 pages |
| Slack | 2-6 | 2-6 search + 1-4 thread fetches | **Bottleneck** — search is Tier 2 (20/min) |
| GitHub | 2-5 | 2-5 requests | Search + PR details + reviews |
| Granola | 1 | 0 (local) | One file read |

**Total per brief:** ~10-20 API calls across all sources. Well within limits for individual brief generation.

**Batch concern:** If user generates 10+ briefs rapidly (e.g., reviewing a sprint), Slack search becomes the bottleneck at 20 req/min. Solution: queue + cache.

### Rate Limit Handling

```
┌─────────────┐
│  Rate Limiter │ ← Per-source token bucket
│  (in-memory)  │ ← Reads response headers (X-RateLimit-*, Retry-After)
└──────┬──────┘
       │
  ┌────▼────┐
  │  Queue   │ ← Requests queued when near limit
  │          │ ← Priority: user-initiated > background refresh
  └────┬────┘
       │
  ┌────▼────┐
  │  Cache   │ ← SQLite cache with TTL per source
  │          │ ← Serve from cache if fresh enough
  └─────────┘
```

**Cache TTL by source:**

| Source | TTL | Rationale |
|---|---|---|
| Jira issue | 5 min | Comments/status change frequently during active work |
| Confluence page | 30 min | Pages update less frequently |
| Slack thread | 15 min | Threads can be active but not second-by-second |
| GitHub PR | 10 min | Reviews come in bursts |
| Granola | 60 min | Local file, changes only after meetings |

---

## The Linking Problem

Given ticket ID "ENG-4521", how do we find related content in each source?

### Strategy: Multi-Signal Search

```
                    ┌──────────────┐
   User enters:     │   ENG-4521   │
                    └──────┬───────┘
                           │
              ┌────────────┼────────────┐
              │            │            │
         ┌────▼───┐   ┌───▼────┐  ┌───▼────┐
         │  Jira   │   │ Search │  │ Local  │
         │  API    │   │ APIs   │  │ Files  │
         └────┬───┘   └───┬────┘  └───┬────┘
              │            │            │
              ▼            ▼            ▼
     ┌─────────────────────────────────────────┐
     │           Linking Strategies             │
     ├─────────────────────────────────────────┤
     │                                         │
     │  Jira → Confluence:                     │
     │    1. Jira remote links on issue        │
     │    2. CQL: text ~ "ENG-4521"            │
     │    3. Jira issue links (web links)      │
     │                                         │
     │  Jira → Slack:                          │
     │    1. search.messages: "ENG-4521"       │
     │    2. Jira Slack integration unfurls    │
     │                                         │
     │  Jira → GitHub:                         │
     │    1. Search PRs: "ENG-4521" in title   │
     │    2. Branch name: */ENG-4521-*         │
     │    3. Commit messages containing ID     │
     │    4. Jira development panel links      │
     │                                         │
     │  Jira → Granola:                        │
     │    1. Meeting title contains "ENG-4521" │
     │    2. Transcript text search            │
     │    3. Timestamp correlation (meeting    │
     │       during active ticket period)      │
     │    4. Participant overlap with ticket   │
     │       assignee/reporter                 │
     │                                         │
     └─────────────────────────────────────────┘
```

### Linking Reliability

| Link | Method | Reliability | Notes |
|---|---|---|---|
| Jira → Confluence | CQL text search | 🟡 Medium | Only finds pages that mention the ticket ID in text |
| Jira → Confluence | Remote links | 🟢 High | If someone explicitly linked them in Jira |
| Jira → Slack | `search.messages` | 🟢 High | People almost always mention ticket IDs in relevant threads |
| Jira → GitHub | PR title/branch search | 🟢 High | Standard dev workflow includes ticket ID in branch names |
| Jira → GitHub | Commit message search | 🟡 Medium | Not all commits reference ticket IDs |
| Jira → Granola | Title search | 🟡 Medium | Only works if meeting was named after the ticket |
| Jira → Granola | Participant + time | 🟠 Low | Heuristic, lots of false positives |

### Linking Implementation Priority

**MVP (Phase 1):** Direct text search — search each source for the ticket ID string. Catches 70-80% of related content with zero configuration.

**Phase 2:** Jira remote links + GitHub branch name patterns + Granola participant matching. Catches the remaining 15-20%.

**Phase 3:** Smart linking — use the synthesis engine to identify references that don't use the ticket ID directly (e.g., "the GraphQL migration" in a Slack thread that never mentions "ENG-4521" but is clearly about it). This is where the AI earns its keep.

---

## Content Format Handling

### The ADF Problem

Jira comments and Confluence pages use Atlassian Document Format (ADF) — a JSON-based rich text format. It's verbose and needs conversion before the synthesis engine can process it.

```json
// ADF example (what Jira returns)
{
  "type": "doc",
  "content": [
    {
      "type": "paragraph",
      "content": [
        { "type": "text", "text": "Blocked on " },
        {
          "type": "inlineCard",
          "attrs": { "url": "https://eduleap.atlassian.net/browse/ENG-4489" }
        }
      ]
    }
  ]
}
```

**Conversion strategy:**
- Build a lightweight ADF → markdown converter in Rust (or TypeScript for the React side)
- Handle key node types: paragraph, heading, list, table, codeBlock, inlineCard (Jira links), mention, emoji
- Strip formatting for synthesis input; preserve for display
- Existing libraries: `adf-to-md` (JS), `atlas_doc_parser` (Python) — reference implementations

### Format Matrix

| Source | Raw Format | Convert To | Complexity |
|---|---|---|---|
| Jira comments | ADF (JSON) | Markdown/plaintext | 🔴 High — need custom parser |
| Jira description | ADF (JSON) | Markdown/plaintext | 🔴 High — same parser |
| Confluence body | Storage format (XHTML) or ADF | Markdown/plaintext | 🔴 High — two possible formats |
| Slack messages | mrkdwn + blocks | Plaintext | 🟡 Medium — mrkdwn is close to markdown |
| GitHub PR/issues | Markdown | Markdown (no conversion) | 🟢 None |
| Granola transcripts | Plain text | Plain text (no conversion) | 🟢 None |
| Linear issues | Markdown | Markdown (no conversion) | 🟢 None |

---

## Data Flow Architecture

```
┌─────────────────────────────────────────────────────────┐
│                    DOSSIER APP                           │
│                                                         │
│  ┌──────────┐    ┌──────────┐    ┌──────────────────┐  │
│  │  Auth     │    │  Source   │    │  Synthesis        │  │
│  │  Manager  │    │  Fetcher  │    │  Engine           │  │
│  │          │    │          │    │                    │  │
│  │ Keychain  │───▶│ Jira     │───▶│ Pass 1: Extract  │  │
│  │ storage   │    │ Confluence│    │ Pass 2: Reconcile│  │
│  │ Token     │    │ Slack    │    │ Pass 3: Brief    │  │
│  │ refresh   │    │ GitHub   │    │                    │  │
│  └──────────┘    │ Granola  │    │ BYOK LLM API     │  │
│                  └────┬─────┘    └────────┬───────────┘  │
│                       │                    │              │
│                  ┌────▼────┐          ┌───▼────┐        │
│                  │  Cache   │          │ Brief  │        │
│                  │ (SQLite) │          │ Store  │        │
│                  │          │          │(SQLite)│        │
│                  │ Raw API  │          │        │        │
│                  │ responses│          │ History│        │
│                  │ TTL-based│          │ Diffs  │        │
│                  └─────────┘          └────────┘        │
│                                                         │
│  ┌──────────────────────────────────────────────────┐  │
│  │                    UI (React)                      │  │
│  │  ┌────────┐ ┌────────┐ ┌────────┐ ┌───────────┐  │  │
│  │  │ Ticket  │ │ Brief  │ │ Source │ │  Settings  │  │  │
│  │  │ Input   │ │ View   │ │ Status │ │  / Auth    │  │  │
│  │  └────────┘ └────────┘ └────────┘ └───────────┘  │  │
│  └──────────────────────────────────────────────────┘  │
│                                                         │
└─────────────────────────────────────────────────────────┘
```

---

## MVP Scope

### Phase 1: Jira + Linear + GitHub (3-4 weeks)

**Why all three:**
- Ship with both ticket sources from day one — doubles addressable market
- Linear is *simpler* than Jira (GraphQL, markdown, no ADF parsing, better rate limits)
- GitHub linking works identically for both (ticket ID in branch names/PR titles)
- Shared extraction prompt — a ticket is a ticket regardless of source
- Users pick their stack at onboarding; we support both without doubling complexity

**What to build:**
- Atlassian OAuth flow (covers Jira now, Confluence later)
- Linear auth (Personal API key for MVP, OAuth later)
- GitHub Device Flow auth
- Ticket source abstraction layer (common interface for Jira + Linear)
- Jira issue fetcher (issue + comments + changelog + linked issues)
- Linear issue fetcher (GraphQL queries for same data shape)
- GitHub PR searcher (by ticket ID in title/branch/body)
- ADF → markdown converter (Jira only — Linear is already markdown)
- Basic synthesis pipeline (Pass 1-3 with two sources)
- Brief display UI (from context-brief-v2.html prototype)
- SQLite cache layer

### Phase 2: Slack + Confluence (2 weeks)

**Why second:**
- Slack search rate limit needs caching strategy
- Confluence uses same Atlassian OAuth (no new auth flow)
- Confluence page discovery is the hardest linking problem
- Slack threads are the highest-value addition after GitHub (where decisions actually live)

**What to build:**
- Slack OAuth flow (user tokens)
- Slack search + thread fetcher with rate limit queue
- Confluence page fetcher (reuse Atlassian auth)
- CQL search for ticket-linked pages
- Storage format / ADF → markdown for Confluence
- Update synthesis pipeline for 4-5 sources

### Phase 3: Granola + Polish (1-2 weeks)

**What to build:**
- Granola local file reader
- Meeting-to-ticket matching (title + participant heuristics)
- Brief history / diff view
- "Copy for Agent" dual-format output
- Onboarding flow (from prototypes)
- Settings / source management UI

### Phase 4: Distribution (future)

- MCP server for agent-native access
- Auto-update mechanism
- Landing page + download page
- Public launch (HN, Reddit, PH)

---

## Security Considerations

- **All tokens in system keychain** — never in config files, never in SQLite
- **All API calls from Tauri Rust backend** — not from React frontend (no tokens in webview)
- **OAuth state parameter** — CSRF protection on all OAuth flows
- **PKCE** — Required for Atlassian OAuth, recommended for all flows
- **Token rotation** — Refresh Atlassian tokens proactively (before expiry)
- **Minimal scopes** — read-only everywhere, request only what's needed
- **No telemetry by default** — opt-in analytics only
- **Local SQLite encryption** — consider SQLCipher for cached API responses
