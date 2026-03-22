# Slack & Confluence Connectors Design

**Date:** 2026-03-21
**Status:** Approved
**Scope:** Add Slack and Confluence source connectors with API token auth, format converters, settings UI, and demo fixture data

---

## Problem

Dossier currently only fetches from Jira and GitHub. The brief's value proposition — cross-source synthesis with contradiction detection — is weakened with only 2 sources. Slack threads contain the real decisions (the Jira comment is often a summary), and Confluence pages contain the specs that may contradict what's actually being built.

## Solution

Add Slack and Confluence connectors following the existing pattern (pure mapping function + auth wrapper + format converter). Use API token auth for both (OAuth deferred). Extend the demo scenario with fixture data for all 4 sources.

---

## 1. Slack Connector

### Auth
User OAuth token (`xoxp-*`) entered in Settings. Setting key: `slack_user_token`. User tokens are required because `search.messages` doesn't work with bot tokens.

### API Flow
1. `POST https://slack.com/api/search.messages` — search for ticket ID (first 20 results)
2. `POST https://slack.com/api/conversations.replies` — fetch full thread for each threaded message (up to 10 threads)
3. `POST https://slack.com/api/users.info` — resolve user IDs to display names (cached per brief)

### Chunks Produced
- One chunk per thread (concatenated replies) or standalone message
- Kind: `'thread'` or `'message'`
- ID: `slack-{channel_id}-{thread_ts}` or `slack-{channel_id}-{message_ts}`
- URL: `https://{workspace}.slack.com/archives/{channel_id}/p{ts}`

### Format Conversion
`slackMrkdwnToMarkdown()` in `src/connectors/slack-mrkdwn.ts`:

| Slack mrkdwn | Standard markdown |
|---|---|
| `*bold*` | `**bold**` |
| `_italic_` | `*italic*` |
| `~strike~` | `~~strike~~` |
| `` `code` `` | `` `code` `` (same) |
| `<@U123>` | `@display_name` (resolved via users.info) |
| `<url\|text>` | `[text](url)` |
| `<url>` | `<url>` |
| `\n` | `\n` (preserved) |

### People Extraction
From message `user` field. Slack returns user IDs — resolve to display names via `users.info` with an in-memory cache (Map<userId, displayName>) scoped to the fetch call.

### Rate Limits
`search.messages` is Tier 2 (20 req/min). A single brief makes ~1 search + ~10 thread fetches + ~5 user lookups = ~16 calls. No throttling needed.

### Error Handling
- `invalid_auth` / `token_revoked` → "Slack token is invalid or expired. Update it in Settings."
- `missing_scope` → "Slack token is missing required scopes. Ensure it has search:read access."
- `channel_not_found` on thread fetch → skip that thread, continue with others

---

## 2. Confluence Connector

### Auth
Email + API token + base URL. Setting keys: `confluence_base_url`, `confluence_email`, `confluence_api_token`. Same Atlassian Basic Auth as Jira — if on the same instance, same credentials work.

### API Flow
1. `GET /wiki/rest/api/content/search?cql=text~"{ticketId}"&expand=body.storage,version,space,children.comment.body.storage` — find pages mentioning ticket ID (first 10 results)

### Chunks Produced
- One chunk per page (kind: `'page'`). Content: title + space name + last-updated + body converted to markdown.
- One chunk per page comment (kind: `'comment'`). Author, timestamp, body converted to markdown.
- ID: `confluence-page-{pageId}` or `confluence-comment-{commentId}`
- URL: `{baseUrl}/wiki/spaces/{spaceKey}/pages/{pageId}`

### Format Conversion
`confluenceStorageToMarkdown()` in `src/connectors/confluence-storage.ts`:

| Storage format | Markdown |
|---|---|
| `<p>text</p>` | `text\n\n` |
| `<h1>` - `<h6>` | `#` - `######` |
| `<ul>/<li>` | `- item` |
| `<ol>/<li>` | `1. item` |
| `<strong>` / `<em>` | `**bold**` / `*italic*` |
| `<a href="url">text</a>` | `[text](url)` |
| `<code>` | `` `code` `` |
| `<ac:structured-macro ac:name="code">` | ```` ```language\ncontent\n``` ```` |
| `<ac:structured-macro ac:name="info/warning/note">` | `> blockquote` |
| `<table>` | Markdown table |
| `<ac:image>` / `<ri:attachment>` | `[attachment: filename]` |
| Unsupported macros | `[macro: name]` |

### People Extraction
From `version.by.displayName` (page author/last editor) and comment `author.displayName`.

### Error Handling
- 401 → "Confluence authentication failed. Check your email and API token in Settings."
- 403 → "Confluence access denied."
- Empty CQL results → return empty payload (not an error — ticket may not have Confluence pages)

---

## 3. Demo Fixture Data

Extend `src/lib/demo-scenario.ts` with Slack and Confluence payloads for DOSSIER-42.

### Slack Fixtures (3 threads from #notifications-team)

**Thread 1 — Day 12:** Jake raises infrastructure costs. Back-and-forth with Sarah about $1,200/month increase. Sarah approves budget. Overlaps with Jira comment but shows the real-time discussion.

**Thread 2 — Day 8:** Marcus shares PR draft link, asks for early feedback on replay buffer. Priya spots the race condition informally before her formal GitHub review. Creates a timeline event the LLM can surface.

**Thread 3 — Day 3:** Jake coordinates Thursday maintenance window for LB sticky sessions. Marcus confirms heartbeat/timeout settings. Operational coordination that only lives in Slack.

### Confluence Fixtures (1 page)

**"WebSocket Migration — Technical Design"** — Engineering space, authored by Marcus (Day 11). Contains architecture overview, message format spec, and 30-day parallel operation plan. This is the document Sarah's Jira comment contradicts (she says hard cutover, doc says parallel). The LLM should surface this contradiction.

### Demo Mode Updates
- `compile.ts` demo block emits `fetching:slack` and `fetching:confluence` progress events
- `useBrief` hook source initialization includes all 4 source types in demo mode

---

## 4. Settings UI

### Slack Config Section
- Single field: User OAuth Token (password-masked input)
- Placeholder: `xoxp-...`
- Validate button calls `auth.test` API to verify token
- Help text: "Generate a User OAuth Token from your Slack app settings. Requires search:read scope."

### Confluence Config Section
- Three fields: Base URL, Email, API Token (same layout as Jira)
- Base URL placeholder: `https://your-domain.atlassian.net`
- Validate button calls `/wiki/rest/api/space?limit=1`
- Help text: "If you use the same Atlassian instance as Jira, the same email and API token will work."

---

## 5. File Changes

### New Files
| File | Purpose |
|------|---------|
| `src/connectors/slack.ts` | Slack connector: API types, mapping function, connector object |
| `src/connectors/slack-mrkdwn.ts` | Slack mrkdwn → standard markdown converter |
| `src/connectors/slack.test.ts` | Tests for mapping function with fixtures |
| `src/connectors/slack-mrkdwn.test.ts` | Tests for mrkdwn conversion |
| `src/connectors/confluence.ts` | Confluence connector: API types, mapping function, connector object |
| `src/connectors/confluence-storage.ts` | Confluence storage format → markdown converter |
| `src/connectors/confluence.test.ts` | Tests for mapping function with fixtures |
| `src/connectors/confluence-storage.test.ts` | Tests for storage format conversion |

### Modified Files
| File | Change |
|------|--------|
| `src/connectors/index.ts` | Register slack + confluence connectors, add exports |
| `src/lib/compile.ts` | Add credential checks for slack/confluence, update connector lookup map, update demo progress |
| `src/lib/demo-scenario.ts` | Add Slack + Confluence fixture payloads |
| `src/components/SettingsPage.tsx` | Add Slack + Confluence config forms, mark as configurable |

## 6. What Doesn't Change
- Pipeline (extraction, reconciliation, generation) — untouched, already handles any SourceType
- Brief UI — already renders source-colored timeline icons for all source types
- SourceConnector interface — implemented as-is
- Jira/GitHub connectors — untouched
