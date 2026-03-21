# Source Connectors (Jira + GitHub) — Design

**Date:** 2026-03-20
**Status:** Approved

## Goal

Implement Jira and GitHub source connectors that fetch real data via API, convert to `SourcePayload`, and return markdown chunks ready for the synthesis pipeline. Token-based auth (paste in Settings), no OAuth yet.

## Architecture

Each connector is a TypeScript class implementing the `SourceConnector` interface. Connectors read credentials from the Settings table via `getSetting()`. HTTP calls made directly via `fetch()` from TypeScript.

```
User pastes token in Settings → stored via setSetting()
                                        ↓
Connector.fetchContext(ticket) → reads token via getSetting()
                                        ↓
                               fetch() to external API
                                        ↓
                               Convert response to SourcePayload
                               (ADF→markdown for Jira, passthrough for GitHub)
```

## Jira Connector

### Settings Keys
- `jira_email` — Atlassian account email
- `jira_api_token` — API token from id.atlassian.com
- `jira_base_url` — e.g. `yoursite.atlassian.net` (no protocol)

### Auth
Basic Auth: `Authorization: Basic base64(email:token)`

### fetchContext Flow
1. `GET /rest/api/3/issue/{externalId}?expand=changelog&fields=summary,description,status,assignee,reporter,comment,priority,labels,created,updated`
2. One request returns issue + comments + changelog (expanded inline)
3. Convert description ADF → markdown → one "issue" chunk
4. Convert each comment ADF → markdown → one "comment" chunk per comment
5. Extract changelog → one "changelog" chunk (plain text timeline)
6. People extracted from assignee, reporter, comment authors

### Error Handling
- 401/403 → "Jira credentials invalid or expired"
- 404 → "Ticket not found in Jira"
- 429 → respect `Retry-After` header

## GitHub Connector

### Settings Keys
- `github_token` — personal access token

### Auth
Bearer token: `Authorization: Bearer {token}`

### fetchContext Flow
1. `GET /search/issues?q={externalId}+type:pr` — searches title, body, branch name
2. For each matching PR (capped at 5):
   - `GET /repos/{owner}/{repo}/pulls/{number}` — detail
   - `GET /repos/{owner}/{repo}/pulls/{number}/reviews` — reviews
3. Each PR → "pr" chunk (title + body, already markdown)
4. Each review → "review" chunk (reviewer + state + body)
5. People from PR author and reviewers

### Error Handling
- 401 → "GitHub token invalid"
- Empty search → valid response, zero chunks

## ADF-to-Markdown Converter

Pure function at `src/connectors/adf-to-markdown.ts`. Recursive tree walk, no dependencies.

### Block Nodes
| ADF Node | Markdown |
|----------|----------|
| `paragraph` | text + newline |
| `heading` (1-6) | `#` through `######` |
| `bulletList` / `listItem` | `- item` |
| `orderedList` / `listItem` | `1. item` |
| `codeBlock` | triple backtick block |
| `blockquote` | `> text` |
| `table` / `tableRow` / `tableCell` / `tableHeader` | markdown table |
| `rule` | `---` |
| `mediaSingle` / `media` | `[attachment]` placeholder |

### Inline Marks
| Mark | Output |
|------|--------|
| `strong` | `**text**` |
| `em` | `*text*` |
| `code` | backtick text |
| `link` | `[text](url)` |
| `strike` | `~~text~~` |

### Special Inline Nodes
- `inlineCard` → `[URL](url)`
- `mention` → `@displayName`
- `emoji` → shortName text
- `hardBreak` → newline

Unknown nodes pass through their text content (never crash).

## Testing

### Test Runner
Add Vitest (pairs with existing Vite setup).

### Test Strategy
- **ADF converter:** Thorough unit tests — each node type, nesting, unknown nodes, empty docs. This is the riskiest code.
- **Connector mapping functions:** Extract `mapJiraIssueToPayload(response)` and `mapGitHubSearchToPayload(response)` as pure functions. Test with JSON fixtures of real API responses.
- **fetchContext:** Thin orchestrator (fetch then map). Not unit tested directly — tested via integration when wired to UI.

### Test Files
- `src/connectors/adf-to-markdown.test.ts`
- `src/connectors/jira.test.ts`
- `src/connectors/github.test.ts`

## File Changes

| File | Action |
|------|--------|
| `src/connectors/adf-to-markdown.ts` | Create — pure ADF→markdown converter |
| `src/connectors/jira.ts` | Replace stub — full Jira connector |
| `src/connectors/github.ts` | Replace stub — full GitHub connector |
| `src/connectors/index.ts` | Replace stub — barrel export + registry |
| `src/connectors/adf-to-markdown.test.ts` | Create — converter tests |
| `src/connectors/jira.test.ts` | Create — mapping function tests |
| `src/connectors/github.test.ts` | Create — mapping function tests |
| `package.json` | Add vitest dev dependency |
| `vitest.config.ts` | Create — test config |

## Not In Scope
- OAuth flows (paste-your-token for now)
- Caching / TTL (connectors fetch fresh every time)
- Linked issues, sprint info, remote links
- Slack, Confluence, Granola, Linear connectors
- Rust HTTP proxy (fetch from TypeScript directly)
- Keychain credential storage
