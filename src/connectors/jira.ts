// Jira source connector.
// Implements SourceConnector interface using Jira REST API v3 with Basic Auth.
// Format conversion (ADF -> markdown) happens here in the connector layer;
// semantic extraction is left to the synthesis pipeline.

import { adfToMarkdown } from './adf-to-markdown';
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
// Jira API response types (v3 REST)
// ---------------------------------------------------------------------------

interface JiraUser {
  displayName: string;
  accountId: string;
}

interface JiraComment {
  id: string;
  author: JiraUser;
  body: unknown; // ADF document
  created: string;
  updated: string;
}

interface JiraHistoryItem {
  field: string;
  fromString: string | null;
  toString: string | null;
}

interface JiraHistory {
  id: string;
  author: JiraUser;
  created: string;
  items: JiraHistoryItem[];
}

export interface JiraIssueResponse {
  key: string;
  fields: {
    summary: string;
    description: unknown; // ADF document
    status: { name: string } | null;
    assignee: JiraUser | null;
    reporter: JiraUser | null;
    priority: { name: string } | null;
    labels: string[];
    created: string;
    updated: string;
    comment: { comments: JiraComment[] };
  };
  changelog?: { histories: JiraHistory[] };
}

// ---------------------------------------------------------------------------
// Pure mapping function (no side effects, easy to test)
// ---------------------------------------------------------------------------

export function mapJiraIssueToPayload(
  issue: JiraIssueResponse,
  ticketRef: TicketRef,
  baseUrl: string,
): SourcePayload {
  const issueUrl = `${baseUrl}/browse/${issue.key}`;
  const chunks: SourceChunk[] = [];
  const people = new Map<string, string>(); // accountId -> displayName
  const timestamps: string[] = [];

  // -- Collect people helper --
  function addPerson(user: JiraUser | null | undefined): void {
    if (user?.displayName && user?.accountId) {
      people.set(user.accountId, user.displayName);
    }
  }

  // -- Timestamps --
  timestamps.push(issue.fields.created);
  timestamps.push(issue.fields.updated);

  // -- People from core fields --
  addPerson(issue.fields.assignee);
  addPerson(issue.fields.reporter);

  // -- Issue chunk --
  const metaLines: string[] = [];
  if (issue.fields.status) {
    metaLines.push(`**Status:** ${issue.fields.status.name}`);
  }
  if (issue.fields.assignee) {
    metaLines.push(`**Assignee:** ${issue.fields.assignee.displayName}`);
  }
  if (issue.fields.reporter) {
    metaLines.push(`**Reporter:** ${issue.fields.reporter.displayName}`);
  }
  if (issue.fields.priority) {
    metaLines.push(`**Priority:** ${issue.fields.priority.name}`);
  }
  if (issue.fields.labels && issue.fields.labels.length > 0) {
    metaLines.push(`**Labels:** ${issue.fields.labels.join(', ')}`);
  }

  const descriptionMd = adfToMarkdown(issue.fields.description as any);
  const issueContent = [
    `# ${issue.fields.summary}`,
    '',
    ...metaLines,
    '',
    descriptionMd,
  ].join('\n');

  chunks.push({
    id: `jira-issue-${issue.key}`,
    kind: 'issue',
    content: issueContent,
    timestamp: issue.fields.created,
    url: issueUrl,
    raw: issue.fields,
  });

  // -- Comment chunks --
  const comments = issue.fields.comment?.comments ?? [];
  for (const comment of comments) {
    addPerson(comment.author);
    timestamps.push(comment.created);

    const commentUrl = `${issueUrl}?focusedCommentId=${comment.id}`;
    const commentMd = adfToMarkdown(comment.body as any);

    chunks.push({
      id: `jira-comment-${comment.id}`,
      kind: 'comment',
      content: commentMd,
      author: comment.author.displayName,
      timestamp: comment.created,
      url: commentUrl,
      raw: comment,
    });
  }

  // -- Changelog chunk --
  const histories = issue.changelog?.histories ?? [];
  if (histories.length > 0) {
    const changeLines: string[] = [];

    for (const history of histories) {
      addPerson(history.author);
      timestamps.push(history.created);

      const ts = history.created;
      const author = history.author.displayName;

      for (const item of history.items) {
        const from = item.fromString ?? '(none)';
        const to = item.toString ?? '(none)';
        changeLines.push(`- ${ts} ${author}: ${item.field}: ${from} -> ${to}`);
      }
    }

    chunks.push({
      id: `jira-changelog-${issue.key}`,
      kind: 'changelog',
      content: changeLines.join('\n'),
      timestamp: histories[histories.length - 1].created,
      url: issueUrl,
    });
  }

  // -- URLs --
  const urls = [issueUrl];
  for (const comment of comments) {
    urls.push(`${issueUrl}?focusedCommentId=${comment.id}`);
  }

  // -- Date range --
  const validTimestamps = timestamps.filter(Boolean).sort();
  const dateRange = {
    earliest: validTimestamps[0] ?? issue.fields.created,
    latest: validTimestamps[validTimestamps.length - 1] ?? issue.fields.updated,
  };

  return {
    sourceType: 'jira' as SourceType,
    ticketRef,
    fetchedAt: new Date().toISOString(),
    chunks,
    people: [...new Set([...people.values()])],
    urls,
    dateRange,
  };
}

// ---------------------------------------------------------------------------
// Connector (integrates with Tauri IPC for settings, fetch for HTTP)
// ---------------------------------------------------------------------------

export const jiraConnector: SourceConnector = {
  id: 'jira',
  displayName: 'Jira',
  icon: 'jira',

  async status(): Promise<ConnectionStatus> {
    const [email, token, baseUrl] = await Promise.all([
      getSetting<string>('jira_email'),
      getSetting<string>('jira_api_token'),
      getSetting<string>('jira_base_url'),
    ]);
    return email && token && baseUrl ? 'connected' : 'disconnected';
  },

  async connect(): Promise<void> {
    // No-op: credentials are configured via settings UI.
  },

  async disconnect(): Promise<void> {
    // No-op: credentials are removed via settings UI.
  },

  async refreshIfNeeded(): Promise<void> {
    // No-op: Basic Auth tokens do not expire.
  },

  async fetchContext(ticket: TicketRef, _opts?: FetchOpts): Promise<SourcePayload> {
    const [email, token, baseUrl] = await Promise.all([
      getSetting<string>('jira_email'),
      getSetting<string>('jira_api_token'),
      getSetting<string>('jira_base_url'),
    ]);

    if (!email || !token || !baseUrl) {
      throw new Error(
        'Jira is not configured. Please add your email, API token, and base URL in Settings.',
      );
    }

    const authHeader = `Basic ${btoa(`${email}:${token}`)}`;
    const fields = 'summary,description,status,assignee,reporter,comment,priority,labels,created,updated';
    const url = `${baseUrl}/rest/api/3/issue/${ticket.externalId}?expand=changelog&fields=${fields}`;

    const response = await fetch(url, {
      headers: {
        Authorization: authHeader,
        Accept: 'application/json',
      },
    });

    if (response.status === 401) {
      throw new Error('Jira authentication failed. Check your email and API token in Settings.');
    }
    if (response.status === 403) {
      throw new Error('Jira access denied. Your account may lack permission to view this issue.');
    }
    if (response.status === 404) {
      throw new Error(`Jira issue "${ticket.externalId}" not found. Check the issue key and try again.`);
    }
    if (!response.ok) {
      throw new Error(`Jira API error: ${response.status} ${response.statusText}`);
    }

    const issue: JiraIssueResponse = await response.json();
    return mapJiraIssueToPayload(issue, ticket, baseUrl);
  },
};
