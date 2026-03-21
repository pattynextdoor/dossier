// Slack source connector.
// Implements SourceConnector interface using the Slack Web API with a user token.
// Format conversion (Slack mrkdwn -> markdown) happens here in the connector layer;
// semantic extraction is left to the synthesis pipeline.

import { slackMrkdwnToMarkdown } from './slack-mrkdwn';
import { getSetting } from '@/lib/ipc';
import type {
  SourceConnector,
  SourcePayload,
  SourceChunk,
  SourceType,
  ConnectionStatus,
  TicketRef,
  FetchOpts,
} from '@/types/sources';

// ---------------------------------------------------------------------------
// Slack API response types
// ---------------------------------------------------------------------------

interface SlackSearchMatch {
  channel: { id: string; name: string };
  ts: string;
  permalink: string;
  text: string;
  username: string;
}

interface SlackSearchResponse {
  ok: boolean;
  error?: string;
  messages?: {
    matches: SlackSearchMatch[];
  };
}

interface SlackConversationsReply {
  user: string;
  text: string;
  ts: string;
}

interface SlackConversationsRepliesResponse {
  ok: boolean;
  error?: string;
  messages?: SlackConversationsReply[];
}

interface SlackUserInfoResponse {
  ok: boolean;
  error?: string;
  user?: {
    real_name: string;
    profile: { display_name: string };
  };
}

// ---------------------------------------------------------------------------
// Exported types (used by tests and demo)
// ---------------------------------------------------------------------------

export interface SlackMessage {
  user: string;
  text: string;
  ts: string;
}

export interface SlackThread {
  channelId: string;
  channelName: string;
  threadTs: string;
  permalink: string;
  messages: SlackMessage[];
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const SLACK_API_BASE = 'https://slack.com/api';
const MAX_SEARCH_RESULTS = 20;
const MAX_THREADS = 10;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Convert a Slack `ts` value (Unix float as string) to an ISO 8601 string. */
function slackTsToIso(ts: string): string {
  const seconds = parseFloat(ts);
  if (isNaN(seconds)) return '';
  return new Date(seconds * 1000).toISOString();
}

// ---------------------------------------------------------------------------
// Pure mapping function (no side effects, easy to test)
// ---------------------------------------------------------------------------

export function mapSlackSearchToPayload(
  threads: SlackThread[],
  ticketRef: TicketRef,
): SourcePayload {
  const chunks: SourceChunk[] = [];
  const peopleSet = new Set<string>();
  const timestamps: string[] = [];
  const urls: string[] = [];

  for (const thread of threads) {
    const kind = thread.messages.length > 1 ? 'thread' : 'message';
    const chunkId = `slack-${thread.channelId}-${thread.threadTs}`;

    // Build content: channel header followed by each message with author attribution.
    const lines: string[] = [`**#${thread.channelName}**`, ''];
    for (const msg of thread.messages) {
      lines.push(`**${msg.user}:** ${msg.text}`);
      peopleSet.add(msg.user);
      const iso = slackTsToIso(msg.ts);
      if (iso) timestamps.push(iso);
    }

    urls.push(thread.permalink);

    chunks.push({
      id: chunkId,
      kind,
      content: lines.join('\n'),
      timestamp: slackTsToIso(thread.messages[0]?.ts ?? thread.threadTs),
      url: thread.permalink,
      raw: thread,
    });
  }

  // Date range from all collected timestamps.
  const validTimestamps = timestamps.filter(Boolean).sort();
  const dateRange = {
    earliest: validTimestamps[0] ?? '',
    latest: validTimestamps[validTimestamps.length - 1] ?? '',
  };

  return {
    sourceType: 'slack' as SourceType,
    ticketRef,
    fetchedAt: new Date().toISOString(),
    chunks,
    people: [...peopleSet],
    urls,
    dateRange,
  };
}

// ---------------------------------------------------------------------------
// Connector (integrates with Tauri IPC for settings, fetch for HTTP)
// ---------------------------------------------------------------------------

export const slackConnector: SourceConnector = {
  id: 'slack',
  displayName: 'Slack',
  icon: 'slack',

  async status(): Promise<ConnectionStatus> {
    const token = await getSetting<string>('slack_user_token');
    return token ? 'connected' : 'disconnected';
  },

  async connect(): Promise<void> {
    // No-op: token is configured via settings UI.
  },

  async disconnect(): Promise<void> {
    // No-op: token is removed via settings UI.
  },

  async refreshIfNeeded(): Promise<void> {
    // No-op: user tokens do not expire on their own.
  },

  async fetchContext(ticket: TicketRef, _opts?: FetchOpts): Promise<SourcePayload> {
    const token = await getSetting<string>('slack_user_token');

    if (!token) {
      throw new Error(
        'Slack is not configured. Please add your user token in Settings.',
      );
    }

    const headers = {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    };

    // Cache of user ID -> display name, populated lazily during this call.
    const userNameCache = new Map<string, string>();

    /** Resolve a Slack user ID (e.g. "U12345") to a display name via users.info. */
    async function resolveUser(userId: string): Promise<string> {
      if (userNameCache.has(userId)) return userNameCache.get(userId)!;

      try {
        const res = await fetch(
          `${SLACK_API_BASE}/users.info?user=${encodeURIComponent(userId)}`,
          { headers },
        );
        const data: SlackUserInfoResponse = await res.json();
        if (data.ok && data.user) {
          const name = data.user.profile.display_name || data.user.real_name || userId;
          userNameCache.set(userId, name);
          return name;
        }
      } catch {
        // Fall through to return raw ID.
      }

      userNameCache.set(userId, userId);
      return userId;
    }

    // 1. Search for messages mentioning the ticket ID.
    const searchUrl = `${SLACK_API_BASE}/search.messages?query=${encodeURIComponent(ticket.externalId)}&count=${MAX_SEARCH_RESULTS}`;
    const searchRes = await fetch(searchUrl, { headers });
    const searchData: SlackSearchResponse = await searchRes.json();

    if (!searchData.ok) {
      const err = searchData.error ?? 'unknown';
      if (err === 'invalid_auth' || err === 'token_revoked') {
        throw new Error('Slack authentication failed. Check your user token in Settings.');
      }
      if (err === 'missing_scope') {
        throw new Error('Slack token is missing required scopes. Check your token permissions.');
      }
      throw new Error(`Slack search API error: ${err}`);
    }

    const matches = (searchData.messages?.matches ?? []).slice(0, MAX_THREADS);

    // 2. For each match, fetch the full thread via conversations.replies.
    const threads: SlackThread[] = await Promise.all(
      matches.map(async (match) => {
        const repliesUrl = `${SLACK_API_BASE}/conversations.replies?channel=${match.channel.id}&ts=${match.ts}`;
        const repliesRes = await fetch(repliesUrl, { headers });
        const repliesData: SlackConversationsRepliesResponse = await repliesRes.json();

        if (!repliesData.ok) {
          const err = repliesData.error ?? 'unknown';
          if (err === 'invalid_auth' || err === 'token_revoked') {
            throw new Error('Slack authentication failed. Check your user token in Settings.');
          }
          if (err === 'missing_scope') {
            throw new Error('Slack token is missing required scopes. Check your token permissions.');
          }
          throw new Error(`Slack conversations.replies API error: ${err}`);
        }

        const rawMessages = repliesData.messages ?? [];

        // 3. Resolve user IDs to display names and convert mrkdwn to markdown.
        const messages: SlackMessage[] = await Promise.all(
          rawMessages.map(async (msg) => {
            const displayName = await resolveUser(msg.user);
            return {
              user: displayName,
              text: slackMrkdwnToMarkdown(msg.text, userNameCache),
              ts: msg.ts,
            };
          }),
        );

        return {
          channelId: match.channel.id,
          channelName: match.channel.name,
          threadTs: match.ts,
          permalink: match.permalink,
          messages,
        };
      }),
    );

    return mapSlackSearchToPayload(threads, ticket);
  },
};
