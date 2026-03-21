# Demo Mode Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Add a "Try with sample data" flow that runs the full LLM pipeline against a hardcoded realistic scenario without requiring source connector credentials.

**Architecture:** A single fixture file exports a demo ticket ID and pre-built `SourcePayload[]`. The compile helper short-circuits fetching when it sees the demo ID. BriefView's idle state gets a link to trigger it.

**Tech Stack:** TypeScript, React, existing pipeline + types

---

### Task 1: Create demo scenario fixture

**Files:**
- Create: `src/lib/demo-scenario.ts`
- Create: `src/lib/demo-scenario.test.ts`

**Step 1: Write the failing test**

Create `src/lib/demo-scenario.test.ts`:

```typescript
import { describe, it, expect } from 'vitest';
import { DEMO_TICKET_ID, getDemoPayloads } from './demo-scenario';

describe('demo scenario', () => {
  it('exports a demo ticket ID', () => {
    expect(DEMO_TICKET_ID).toBe('DOSSIER-42');
  });

  it('returns two source payloads (jira + github)', () => {
    const payloads = getDemoPayloads();
    expect(payloads).toHaveLength(2);
    expect(payloads[0].sourceType).toBe('jira');
    expect(payloads[1].sourceType).toBe('github');
  });

  it('jira payload has issue, comments, and changelog chunks', () => {
    const jira = getDemoPayloads()[0];
    const kinds = jira.chunks.map((c) => c.kind);
    expect(kinds).toContain('issue');
    expect(kinds).toContain('comment');
    expect(kinds).toContain('changelog');
    expect(jira.chunks.length).toBeGreaterThanOrEqual(10);
  });

  it('github payload has pr and review chunks', () => {
    const gh = getDemoPayloads()[1];
    const kinds = gh.chunks.map((c) => c.kind);
    expect(kinds).toContain('pr');
    expect(kinds).toContain('review');
    expect(gh.chunks.length).toBeGreaterThanOrEqual(5);
  });

  it('includes at least 5 distinct people across both payloads', () => {
    const payloads = getDemoPayloads();
    const allPeople = new Set([...payloads[0].people, ...payloads[1].people]);
    expect(allPeople.size).toBeGreaterThanOrEqual(5);
  });

  it('includes contradictory content in jira comments', () => {
    const jira = getDemoPayloads()[0];
    const comments = jira.chunks.filter((c) => c.kind === 'comment');
    const allContent = comments.map((c) => c.content).join('\n');
    // The PM says "hard cutover", the backend lead says "parallel for 30 days"
    expect(allContent).toContain('hard cutover');
    expect(allContent).toContain('parallel');
  });

  it('all chunks have required fields', () => {
    const payloads = getDemoPayloads();
    for (const payload of payloads) {
      for (const chunk of payload.chunks) {
        expect(chunk.id).toBeTruthy();
        expect(chunk.kind).toBeTruthy();
        expect(chunk.content).toBeTruthy();
        expect(chunk.url).toBeTruthy();
      }
    }
  });
});
```

**Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/demo-scenario.test.ts`
Expected: FAIL — module not found

**Step 3: Implement the demo scenario**

Create `src/lib/demo-scenario.ts`:

```typescript
import type { SourcePayload, SourceChunk } from '@/types/sources';

export const DEMO_TICKET_ID = 'DOSSIER-42';

const JIRA_BASE = 'https://acme-corp.atlassian.net';
const GITHUB_BASE = 'https://github.com/acme-corp/notifications-service';

// Date anchors — scenario spans about 2 weeks
const D = (daysAgo: number) => {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return d.toISOString();
};

// ---------------------------------------------------------------------------
// Jira payload — issue + 8 comments + changelog
// ---------------------------------------------------------------------------

const jiraChunks: SourceChunk[] = [
  {
    id: 'jira-issue-42',
    kind: 'issue',
    content: `# DOSSIER-42: Migrate user notifications from polling to WebSocket

**Status:** In Review | **Priority:** High | **Type:** Story
**Assignee:** Marcus Rivera | **Reporter:** Sarah Chen
**Sprint:** Q2-Sprint-3

## Description

Our notification system currently polls the server every 30 seconds for new updates. This creates unnecessary load and a poor user experience — notifications feel laggy, especially on mobile.

We need to migrate to WebSocket-based push notifications. The backend should maintain persistent connections and push events in real-time. The frontend needs to handle connection lifecycle (connect, reconnect, backoff).

### Acceptance Criteria
- Notifications delivered within 2 seconds of server-side event
- Graceful fallback if WebSocket connection fails (revert to polling)
- Connection auto-reconnects with exponential backoff
- Dashboard shows real-time connection count for DevOps monitoring
- No increase in p95 API latency for existing endpoints`,
    author: 'Sarah Chen',
    timestamp: D(14),
    url: `${JIRA_BASE}/browse/DOSSIER-42`,
  },
  {
    id: 'jira-comment-1',
    kind: 'comment',
    content: `I've started scoping the backend changes. The main concern is backward compatibility — we have mobile clients on older versions that only understand the polling API. We can't just turn it off.

My proposal: run both systems in parallel for 30 days. New clients connect via WebSocket, old clients keep polling. After 30 days we evaluate traffic and decide on cutover.`,
    author: 'Marcus Rivera',
    timestamp: D(13),
    url: `${JIRA_BASE}/browse/DOSSIER-42?focusedCommentId=10001`,
  },
  {
    id: 'jira-comment-2',
    kind: 'comment',
    content: `Just a heads up on infrastructure costs. Persistent WebSocket connections are fundamentally different from HTTP request/response. Each connection holds a file descriptor and memory on the server.

With our current user base (~50K concurrent during peak), we're looking at significant memory overhead. I'd estimate we need to add at least 2 more nodes to the notification cluster, roughly $1,200/month increase.

Can we get a budget sign-off before we commit to this?`,
    author: 'Jake O\'Brien',
    timestamp: D(12),
    url: `${JIRA_BASE}/browse/DOSSIER-42?focusedCommentId=10002`,
  },
  {
    id: 'jira-comment-3',
    kind: 'comment',
    content: `@Jake O'Brien I've approved the infrastructure budget increase. The latency improvement alone justifies it — our NPS scores specifically cite notification delays.

Also, just to be clear on timeline: we agreed in the Q2 planning meeting to do a hard cutover by end of Sprint 4. No parallel period. We need this fully shipped for the Q2 launch demo. Let's not overcomplicate this.`,
    author: 'Sarah Chen',
    timestamp: D(11),
    url: `${JIRA_BASE}/browse/DOSSIER-42?focusedCommentId=10003`,
  },
  {
    id: 'jira-comment-4',
    kind: 'comment',
    content: `I've been looking at the client-side changes needed. A few concerns:

1. **Race condition on reconnect.** If the WebSocket drops and reconnects, we could miss events during the gap. We need a "catch-up" mechanism — probably a sequence number or timestamp-based replay.

2. **State synchronization.** The current polling approach gives us a full state snapshot every 30s. With push events, we only get deltas. If the client misses one, its state diverges silently.

I think we need a hybrid approach: WebSocket for real-time push + periodic light poll every 5 minutes as a consistency check.`,
    author: 'Priya Sharma',
    timestamp: D(10),
    url: `${JIRA_BASE}/browse/DOSSIER-42?focusedCommentId=10004`,
  },
  {
    id: 'jira-comment-5',
    kind: 'comment',
    content: `@Priya Sharma Good catches. I've added the sequence number approach to my PR. Each event gets a monotonically increasing seq, and on reconnect the client sends its last-seen seq to get a replay.

The periodic consistency poll is a good safety net. I'll add it to the scope.

RE the timeline debate — @Sarah Chen, I want to push back on the hard cutover. We discussed this in planning and the agreement was parallel operation for 30 days. I have the meeting notes. Cutting over without a safety net for old mobile clients is risky.`,
    author: 'Marcus Rivera',
    timestamp: D(9),
    url: `${JIRA_BASE}/browse/DOSSIER-42?focusedCommentId=10005`,
  },
  {
    id: 'jira-comment-6',
    kind: 'comment',
    content: `I've reviewed the situation. Here's what we'll do:

1. We launch WebSocket notifications by end of Sprint 4 as planned.
2. The polling endpoint stays alive for 30 days after launch (Marcus's parallel approach).
3. We add a feature flag so we can force-migrate cohorts of users if the parallel phase looks healthy early.

This gives Sarah the launch date she needs and Marcus the safety net for old clients. Jake, please provision the extra nodes now so we're not blocked.`,
    author: 'Lin Wei',
    timestamp: D(8),
    url: `${JIRA_BASE}/browse/DOSSIER-42?focusedCommentId=10006`,
  },
  {
    id: 'jira-comment-7',
    kind: 'comment',
    content: `Nodes provisioned. I've also set up a Grafana dashboard for WebSocket connection metrics: concurrent connections, message throughput, reconnect rate, and memory per node.

Dashboard link: https://grafana.internal/d/ws-notifications

One thing to watch: our load balancer needs sticky sessions for WebSocket. I've enabled it on the staging LB but production will need a maintenance window. Proposing Thursday 2am-4am UTC.`,
    author: 'Jake O\'Brien',
    timestamp: D(7),
    url: `${JIRA_BASE}/browse/DOSSIER-42?focusedCommentId=10007`,
  },
  {
    id: 'jira-comment-8',
    kind: 'comment',
    content: `PR is up for review: #247. It covers the backend WebSocket server, event routing, sequence-based replay on reconnect, and the 5-minute consistency poll.

Frontend changes will be a separate PR from @Priya Sharma once the backend is merged. I've documented the message format in the PR description.

Still need to do load testing before we merge — want to validate Jake's capacity estimates with real traffic patterns.`,
    author: 'Marcus Rivera',
    timestamp: D(5),
    url: `${JIRA_BASE}/browse/DOSSIER-42?focusedCommentId=10008`,
  },
  {
    id: 'jira-changelog-1',
    kind: 'changelog',
    content: `**Status changes:**
- To Do → In Progress (${D(13).split('T')[0]}, Marcus Rivera)
- In Progress → In Review (${D(5).split('T')[0]}, Marcus Rivera)`,
    author: 'Marcus Rivera',
    timestamp: D(5),
    url: `${JIRA_BASE}/browse/DOSSIER-42?page=history`,
  },
];

// ---------------------------------------------------------------------------
// GitHub payload — PR + reviews
// ---------------------------------------------------------------------------

const githubChunks: SourceChunk[] = [
  {
    id: 'gh-pr-247',
    kind: 'pr',
    content: `# PR #247: feat: add WebSocket notification server with sequence-based replay

**State:** open | **Author:** Marcus Rivera | **Branch:** feat/ws-notifications → main
**+1,847 / -203** | 14 files changed

## Description

Implements the server-side WebSocket notification system for DOSSIER-42.

### What this does
- Adds a WebSocket endpoint at \`/ws/notifications\` using \`ws\` library
- Each notification event gets a monotonically increasing sequence number
- On reconnect, clients send \`last_seq\` to replay missed events (max 1000 events buffered)
- 5-minute consistency poll endpoint at \`GET /api/notifications/sync?since={timestamp}\`
- Connection lifecycle: auth on connect, heartbeat every 30s, graceful shutdown

### What this doesn't do (separate PRs)
- Frontend client changes (Priya's PR)
- Load balancer sticky session config (Jake handling via infra)
- Feature flag for cohort migration (follow-up)

### Message format
\`\`\`json
{
  "seq": 12345,
  "type": "notification",
  "payload": { "id": "...", "title": "...", "body": "..." },
  "timestamp": "2026-03-10T14:30:00Z"
}
\`\`\`

### Testing
- Unit tests for connection manager, event router, replay buffer
- Integration test with mock WebSocket client
- **Still need load testing** — want to validate capacity with ~50K concurrent connections before merge`,
    author: 'Marcus Rivera',
    timestamp: D(5),
    url: `${GITHUB_BASE}/pull/247`,
  },
  {
    id: 'gh-review-1',
    kind: 'review',
    content: `**Priya Sharma** reviewed: **changes requested**

The connection lifecycle management has a race condition. In \`connection-manager.ts:87\`:

\`\`\`
// If the client disconnects and reconnects quickly, the old connection's
// cleanup handler fires AFTER the new connection is registered. This
// removes the new connection from the active map.
\`\`\`

You need to check the connection ID in the cleanup handler, not just the user ID. Something like:

\`\`\`typescript
if (activeConnections.get(userId)?.connectionId === closingConnectionId) {
  activeConnections.delete(userId);
}
\`\`\`

Also, the replay buffer is unbounded in memory. With 50K users and 1000 events each, that's 50M events in memory. Should we use Redis or at least add a TTL?`,
    author: 'Priya Sharma',
    timestamp: D(4),
    url: `${GITHUB_BASE}/pull/247#pullrequestreview-1001`,
  },
  {
    id: 'gh-review-2',
    kind: 'review',
    content: `**Jake O'Brien** reviewed: **commented**

The heartbeat interval of 30s matches our load balancer's idle timeout, which is also 30s. This is cutting it close — if there's any processing delay the LB will kill the connection before the heartbeat arrives.

Recommend either:
1. Reduce heartbeat to 20s, or
2. Increase LB idle timeout to 60s (I can do this during the maintenance window)

I'd prefer option 2 since more frequent heartbeats increase baseline traffic.`,
    author: 'Jake O\'Brien',
    timestamp: D(4),
    url: `${GITHUB_BASE}/pull/247#pullrequestreview-1002`,
  },
  {
    id: 'gh-review-3',
    kind: 'review',
    content: `**Marcus Rivera** responded:

@Priya — great catch on the race condition, fixed in 3a7f2b1. Added a connection ID check in the cleanup handler.

For the replay buffer: I've added a 1-hour TTL on buffered events and capped total buffer size at 100MB. This keeps us in-process for now. If we need to scale beyond that, we can move to Redis, but I'd rather not add that dependency until we see real traffic patterns.

@Jake — let's go with option 2 (increase LB idle timeout). 60s gives us comfortable headroom. Can you apply that during Thursday's maintenance window?`,
    author: 'Marcus Rivera',
    timestamp: D(3),
    url: `${GITHUB_BASE}/pull/247#issuecomment-2001`,
  },
  {
    id: 'gh-review-4',
    kind: 'review',
    content: `**Priya Sharma** reviewed: **approved**

Race condition fix looks good. The TTL approach for the replay buffer is reasonable for now.

One caveat: we should add a metric for buffer evictions so we know if the 1-hour TTL is too aggressive. If users reconnect after >1 hour and miss events with no replay, that's a silent failure mode.

Approving with the understanding that load testing happens before merge. The consistency poll should catch any replay gaps, but I'd feel better seeing it validated under load.`,
    author: 'Priya Sharma',
    timestamp: D(2),
    url: `${GITHUB_BASE}/pull/247#pullrequestreview-1003`,
  },
];

// ---------------------------------------------------------------------------
// Assembled payloads
// ---------------------------------------------------------------------------

const DEMO_TICKET_REF = {
  externalId: DEMO_TICKET_ID,
  sourceType: 'jira' as const,
  url: `${JIRA_BASE}/browse/${DEMO_TICKET_ID}`,
};

export function getDemoPayloads(): SourcePayload[] {
  return [
    {
      sourceType: 'jira',
      ticketRef: DEMO_TICKET_REF,
      fetchedAt: new Date().toISOString(),
      chunks: jiraChunks,
      people: ['Sarah Chen', 'Marcus Rivera', 'Jake O\'Brien', 'Priya Sharma', 'Lin Wei'],
      urls: [
        `${JIRA_BASE}/browse/DOSSIER-42`,
        'https://grafana.internal/d/ws-notifications',
      ],
      dateRange: {
        earliest: D(14),
        latest: D(5),
      },
    },
    {
      sourceType: 'github',
      ticketRef: DEMO_TICKET_REF,
      fetchedAt: new Date().toISOString(),
      chunks: githubChunks,
      people: ['Marcus Rivera', 'Priya Sharma', 'Jake O\'Brien'],
      urls: [
        `${GITHUB_BASE}/pull/247`,
      ],
      dateRange: {
        earliest: D(5),
        latest: D(2),
      },
    },
  ];
}
```

**Step 4: Run test to verify it passes**

Run: `npx vitest run src/lib/demo-scenario.test.ts`
Expected: All 7 tests PASS

**Step 5: Commit**

```bash
git add src/lib/demo-scenario.ts src/lib/demo-scenario.test.ts
git commit -m "✨ feat(demo): add realistic demo scenario with DOSSIER-42 fixture data"
```

---

### Task 2: Wire demo into compile helper

**Files:**
- Modify: `src/lib/compile.ts`
- Modify: `src/lib/compile.test.ts`

**Step 1: Add test for demo mode**

Append to `src/lib/compile.test.ts`:

```typescript
import { DEMO_TICKET_ID } from './demo-scenario';

describe('runCompilation demo mode', () => {
  it('recognizes the demo ticket ID', () => {
    expect(DEMO_TICKET_ID).toBe('DOSSIER-42');
  });
});
```

Note: We can't easily test the full `runCompilation` with demo mode since it calls the real LLM. The test just verifies the demo ID is importable and correct. Integration testing happens via the UI.

**Step 2: Run test to verify it passes**

Run: `npx vitest run src/lib/compile.test.ts`
Expected: PASS

**Step 3: Modify compile.ts to handle demo mode**

At the top of `src/lib/compile.ts`, add the import:

```typescript
import { DEMO_TICKET_ID, getDemoPayloads } from './demo-scenario';
```

Then in `runCompilation()`, add the demo check right after the API key validation (after line 84, before the "Check configured sources" block):

```typescript
  // Demo mode — use fixture data instead of real connectors
  if (ticketId === DEMO_TICKET_ID) {
    onProgress?.('initializing');

    // Simulate fetch delays so the loading animation has something to show
    onProgress?.('fetching:jira');
    await new Promise((r) => setTimeout(r, 500));
    onProgress?.('fetching:github');
    await new Promise((r) => setTimeout(r, 500));

    const payloads = getDemoPayloads();
    const llm = createClaudeClient({ apiKey });
    return compileBrief(payloads, llm, ticketId, { onProgress });
  }
```

**Step 4: Verify it compiles**

Run: `npx tsc --noEmit`
Expected: No errors

**Step 5: Run all tests**

Run: `npx vitest run`
Expected: All tests pass

**Step 6: Commit**

```bash
git add src/lib/compile.ts src/lib/compile.test.ts
git commit -m "✨ feat(demo): wire demo mode into compile helper with simulated fetch delays"
```

---

### Task 3: Add "try with sample data" link to BriefView

**Files:**
- Modify: `src/components/BriefView.tsx`

**Step 1: Add the link to the idle state**

At the top of `src/components/BriefView.tsx`, add the import:

```typescript
import { useNavigate } from "react-router-dom";
import { DEMO_TICKET_ID } from "@/lib/demo-scenario";
```

Note: `useParams` is already imported from `react-router-dom` — combine them into one import:

```typescript
import { useParams, useNavigate } from "react-router-dom";
```

Inside the `BriefView` function, add `navigate`:

```typescript
const navigate = useNavigate();
```

Then in the idle state (the `!ticketId` block), add a link below the `<kbd>` element:

```tsx
<button
  onClick={() => navigate(`/brief/${DEMO_TICKET_ID}`)}
  className="mt-4 transition-opacity hover:opacity-80"
  style={{
    background: "none",
    border: "none",
    color: "var(--ds-tertiary)",
    fontSize: "12px",
    cursor: "pointer",
    padding: 0,
    textDecoration: "underline",
    textUnderlineOffset: "2px",
  }}
>
  or try with sample data
</button>
```

**Step 2: Verify it compiles**

Run: `npx tsc --noEmit`
Expected: No errors

**Step 3: Commit**

```bash
git add src/components/BriefView.tsx
git commit -m "✨ feat(demo): add 'try with sample data' link to home screen"
```

---

### Task 4: Full verification

**Files:** None (verification only)

**Step 1: Run all tests**

Run: `npx vitest run`
Expected: All tests pass

**Step 2: Type check**

Run: `npx tsc --noEmit`
Expected: No errors

**Step 3: Build**

Run: `npm run build`
Expected: Build succeeds

**Step 4: Commit if any fixes were needed**

```bash
git add -A
git commit -m "🐛 fix: resolve build issues from demo mode wiring"
```
