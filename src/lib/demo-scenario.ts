import type { SourcePayload, SourceChunk } from '@/types/sources';

export const DEMO_TICKET_ID = 'DOSSIER-42';

const JIRA_BASE = 'https://acme-corp.atlassian.net';
const GITHUB_BASE = 'https://github.com/acme-corp/notifications-service';
const SLACK_BASE = 'https://acme-corp.slack.com';
const CONFLUENCE_BASE = 'https://acme-corp.atlassian.net';

const D = (daysAgo: number) => {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return d.toISOString();
};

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
- To Do -> In Progress (${D(13).split('T')[0]}, Marcus Rivera)
- In Progress -> In Review (${D(5).split('T')[0]}, Marcus Rivera)`,
    author: 'Marcus Rivera',
    timestamp: D(5),
    url: `${JIRA_BASE}/browse/DOSSIER-42?page=history`,
  },
];

const githubChunks: SourceChunk[] = [
  {
    id: 'gh-pr-247',
    kind: 'pr',
    content: `# PR #247: feat: add WebSocket notification server with sequence-based replay

**State:** open | **Author:** Marcus Rivera | **Branch:** feat/ws-notifications -> main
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

const slackChunks: SourceChunk[] = [
  {
    id: 'slack-C100-1710000001',
    kind: 'thread',
    content: `**#notifications-team**

**Jake O'Brien:** Hey team, I ran the numbers on the WebSocket migration. Persistent connections are going to need way more memory than our current HTTP setup. Each connection holds a file descriptor and a chunk of heap. With ~50K concurrent users at peak, I'm estimating we need 2 extra nodes — roughly **$1,200/month** increase. Can we get budget sign-off before Marcus goes further?

**Sarah Chen:** That's fine, approved. The latency improvement justifies it. Our NPS scores specifically call out notification delays. Just make sure we can scale down if traffic is lower than expected.

**Jake O'Brien:** Will do. I'll provision with auto-scaling so we're not paying for idle capacity.`,
    author: "Jake O'Brien",
    timestamp: D(12),
    url: `${SLACK_BASE}/archives/C100/p1710000001`,
  },
  {
    id: 'slack-C100-1710000002',
    kind: 'thread',
    content: `**#notifications-team**

**Marcus Rivera:** Draft PR is up for early eyes: https://github.com/acme-corp/notifications-service/pull/247. Main thing I want feedback on is the replay buffer approach. I'm using an in-process buffer with sequence numbers rather than Redis. Keeps the architecture simple but means we lose buffer on restart.

**Priya Sharma:** Looking at the connection manager code now. I think there's a race condition — if a client disconnects and reconnects quickly, the old connection's cleanup handler could fire after the new connection registers. That would silently drop the new connection.

**Marcus Rivera:** Good catch, I'll fix that before the formal review. Can you file it as a review comment too so it's tracked?`,
    author: 'Marcus Rivera',
    timestamp: D(8),
    url: `${SLACK_BASE}/archives/C100/p1710000002`,
  },
  {
    id: 'slack-C100-1710000003',
    kind: 'thread',
    content: `**#notifications-team**

**Jake O'Brien:** Maintenance window confirmed for Thursday 2am-4am UTC. I'll be updating the load balancer for sticky sessions. Also bumping the idle timeout from 30s to 60s — Marcus's heartbeat interval is 30s which is cutting it too close to the current LB timeout.

**Marcus Rivera:** Thanks Jake. 60s timeout gives us plenty of headroom. I'll keep the heartbeat at 30s.

**Priya Sharma:** Will the sticky sessions affect our canary deployments? We currently route 5% of traffic to the canary but if sessions are sticky, users would stay pinned to one node.

**Jake O'Brien:** Good question. I'll configure the sticky session to use a separate cookie from the canary routing. They'll be independent.`,
    author: "Jake O'Brien",
    timestamp: D(3),
    url: `${SLACK_BASE}/archives/C100/p1710000003`,
  },
];

const confluenceChunks: SourceChunk[] = [
  {
    id: 'confluence-page-98765',
    kind: 'page',
    content: `# WebSocket Migration — Technical Design

**Space:** Engineering | **Last updated:** ${D(11).split('T')[0]} by Marcus Rivera

## Overview

This document describes the migration from polling-based notifications to WebSocket push notifications for DOSSIER-42.

## Architecture

The WebSocket server runs as a sidecar process alongside the existing API server. Connections are authenticated on handshake using the same JWT tokens as the REST API.

## Event Delivery

Events are assigned monotonically increasing sequence numbers. On reconnect, the client sends its last-seen sequence number and the server replays any missed events from an in-process buffer (max 1,000 events, 1-hour TTL).

## Migration Strategy

**We will run both systems in parallel for 30 days.** New clients (v3.2+) connect via WebSocket. Old clients continue polling. After 30 days, we evaluate WebSocket adoption metrics and plan the polling sunset.

A feature flag (ws_notifications_enabled) controls which users get WebSocket connections. This allows us to do a gradual rollout by cohort.

## Heartbeat & Connection Health

- Server sends ping every 30 seconds
- Client responds with pong within 5 seconds or connection is considered dead
- Load balancer idle timeout: 60 seconds (to be updated during maintenance window)

## Open Items

- Load testing with ~50K concurrent connections (blocked on infrastructure provisioning)
- Frontend client changes (separate PR by Priya)
- Monitoring dashboard for connection health metrics`,
    author: 'Marcus Rivera',
    timestamp: D(11),
    url: `${CONFLUENCE_BASE}/wiki/spaces/ENG/pages/98765`,
  },
  {
    id: 'confluence-comment-c501',
    kind: 'comment',
    content: `This is a solid design. One concern: the 30-day parallel period adds operational complexity. We need to monitor both systems during that window. Can we add alerting for cases where the WebSocket path drops a notification that the polling path would have caught?`,
    author: 'Priya Sharma',
    timestamp: D(10),
    url: `${CONFLUENCE_BASE}/wiki/spaces/ENG/pages/98765#comment-c501`,
  },
];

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
    {
      sourceType: 'slack',
      ticketRef: DEMO_TICKET_REF,
      fetchedAt: new Date().toISOString(),
      chunks: slackChunks,
      people: ['Jake O\'Brien', 'Sarah Chen', 'Marcus Rivera', 'Priya Sharma'],
      urls: [
        `${SLACK_BASE}/archives/C100/p1710000001`,
        `${SLACK_BASE}/archives/C100/p1710000002`,
        `${SLACK_BASE}/archives/C100/p1710000003`,
      ],
      dateRange: { earliest: D(12), latest: D(3) },
    },
    {
      sourceType: 'confluence',
      ticketRef: DEMO_TICKET_REF,
      fetchedAt: new Date().toISOString(),
      chunks: confluenceChunks,
      people: ['Marcus Rivera', 'Priya Sharma'],
      urls: [`${CONFLUENCE_BASE}/wiki/spaces/ENG/pages/98765`],
      dateRange: { earliest: D(11), latest: D(10) },
    },
  ];
}
