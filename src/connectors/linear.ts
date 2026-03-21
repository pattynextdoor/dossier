// Linear source connector.
// Implements SourceConnector interface using Linear's GraphQL API.
// Linear content (issue descriptions, comments) is already markdown,
// so no format conversion is needed — we pass it through directly.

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
// Linear GraphQL response types
// ---------------------------------------------------------------------------

interface LinearUser {
  name: string;
  email?: string;
}

interface LinearComment {
  id: string;
  body: string;
  createdAt: string;
  user: LinearUser | null;
}

interface LinearState {
  name: string;
}

interface LinearLabel {
  name: string;
}

export interface LinearIssue {
  id: string;
  identifier: string;
  title: string;
  description: string | null;
  state: LinearState | null;
  assignee: LinearUser | null;
  creator: LinearUser | null;
  priority: number;
  createdAt: string;
  updatedAt: string;
  url: string;
  labels: { nodes: LinearLabel[] };
  comments: { nodes: LinearComment[] };
  project: { name: string } | null;
  team: { name: string } | null;
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const LINEAR_API_URL = 'https://api.linear.app/graphql';

const ISSUE_BY_IDENTIFIER_QUERY = `
  query SearchIssue($filter: IssueFilter) {
    issues(filter: $filter, first: 1) {
      nodes {
        id
        identifier
        title
        description
        state { name }
        assignee { name email }
        creator { name email }
        priority
        createdAt
        updatedAt
        url
        labels { nodes { name } }
        comments { nodes { id body createdAt user { name email } } }
        project { name }
        team { name }
      }
    }
  }
`;

// ---------------------------------------------------------------------------
// Priority label mapping
// ---------------------------------------------------------------------------

const PRIORITY_LABELS: Record<number, string> = {
  0: 'No priority',
  1: 'Urgent',
  2: 'High',
  3: 'Medium',
  4: 'Low',
};

// ---------------------------------------------------------------------------
// Pure mapping function (no side effects, easy to test)
// ---------------------------------------------------------------------------

export function mapLinearIssueToPayload(
  issue: LinearIssue,
  ticketRef: TicketRef,
): SourcePayload {
  const chunks: SourceChunk[] = [];
  const peopleSet = new Set<string>();
  const timestamps: string[] = [];
  const urls: string[] = [issue.url];

  timestamps.push(issue.createdAt);
  timestamps.push(issue.updatedAt);

  // Collect people from core fields
  if (issue.assignee?.name) peopleSet.add(issue.assignee.name);
  if (issue.creator?.name) peopleSet.add(issue.creator.name);

  // Issue chunk
  const metaLines: string[] = [];
  if (issue.state) metaLines.push(`**Status:** ${issue.state.name}`);
  if (issue.assignee) metaLines.push(`**Assignee:** ${issue.assignee.name}`);
  if (issue.creator) metaLines.push(`**Creator:** ${issue.creator.name}`);
  metaLines.push(`**Priority:** ${PRIORITY_LABELS[issue.priority] ?? 'Unknown'}`);
  if (issue.team) metaLines.push(`**Team:** ${issue.team.name}`);
  if (issue.project) metaLines.push(`**Project:** ${issue.project.name}`);
  if (issue.labels.nodes.length > 0) {
    metaLines.push(`**Labels:** ${issue.labels.nodes.map((l) => l.name).join(', ')}`);
  }

  const issueContent = [
    `# ${issue.title}`,
    '',
    ...metaLines,
    '',
    issue.description ?? '',
  ].join('\n');

  chunks.push({
    id: `linear-issue-${issue.identifier}`,
    kind: 'issue',
    content: issueContent,
    timestamp: issue.createdAt,
    url: issue.url,
    raw: issue,
  });

  // Comment chunks
  for (const comment of issue.comments.nodes) {
    if (comment.user?.name) peopleSet.add(comment.user.name);
    timestamps.push(comment.createdAt);

    chunks.push({
      id: `linear-comment-${comment.id}`,
      kind: 'comment',
      content: comment.body,
      author: comment.user?.name,
      timestamp: comment.createdAt,
      url: issue.url,
      raw: comment,
    });
  }

  // Date range
  const validTimestamps = timestamps.filter(Boolean).sort();
  const dateRange = {
    earliest: validTimestamps[0] ?? issue.createdAt,
    latest: validTimestamps[validTimestamps.length - 1] ?? issue.updatedAt,
  };

  return {
    sourceType: 'linear' as SourceType,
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

export const linearConnector: SourceConnector = {
  id: 'linear',
  displayName: 'Linear',
  icon: 'linear',

  async status(): Promise<ConnectionStatus> {
    const token = await getSetting<string>('linear_api_key');
    return token ? 'connected' : 'disconnected';
  },

  async connect(): Promise<void> {},
  async disconnect(): Promise<void> {},
  async refreshIfNeeded(): Promise<void> {},

  async fetchContext(ticket: TicketRef, _opts?: FetchOpts): Promise<SourcePayload> {
    const token = await getSetting<string>('linear_api_key');
    if (!token) {
      throw new Error('Linear is not configured. Please add your API key in Settings.');
    }

    const headers = {
      Authorization: token,
      'Content-Type': 'application/json',
    };

    // Try fetching by identifier filter (e.g., "ENG-123")
    const response = await fetch(LINEAR_API_URL, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        query: ISSUE_BY_IDENTIFIER_QUERY,
        variables: {
          filter: { identifier: { eq: ticket.externalId } },
        },
      }),
    });

    if (response.status === 401) {
      throw new Error('Linear authentication failed. Check your API key in Settings.');
    }
    if (!response.ok) {
      throw new Error(`Linear API error: ${response.status} ${response.statusText}`);
    }

    const result: { data?: { issues?: { nodes: LinearIssue[] } }; errors?: Array<{ message: string }> } =
      await response.json();

    if (result.errors?.length) {
      throw new Error(`Linear GraphQL error: ${result.errors[0].message}`);
    }

    const issue = result.data?.issues?.nodes?.[0];
    if (!issue) {
      throw new Error(`Linear issue "${ticket.externalId}" not found.`);
    }

    return mapLinearIssueToPayload(issue, ticket);
  },
};
