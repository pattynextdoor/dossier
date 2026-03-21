// GitHub source connector.
// Implements SourceConnector interface using GitHub REST API.
// GitHub content (PR bodies, review comments) is already markdown,
// so no format conversion is needed -- we pass it through directly.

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
// GitHub API response types
// ---------------------------------------------------------------------------

export interface GitHubPRDetail {
  number: number;
  title: string;
  state: string;
  html_url: string;
  body: string | null;
  user: { login: string } | null;
  head: { ref: string };
  base: { ref: string };
  additions: number;
  deletions: number;
  changed_files: number;
  merged: boolean;
  created_at: string;
  updated_at: string;
}

export interface GitHubReview {
  id: number;
  user: { login: string } | null;
  state: string;
  body: string | null;
  submitted_at: string;
  html_url: string;
}

interface GitHubSearchItem {
  number: number;
  pull_request?: { url: string };
  repository_url: string;
}

interface GitHubSearchResponse {
  items: GitHubSearchItem[];
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const GITHUB_API_BASE = 'https://api.github.com';
const MAX_PRS = 5;

// ---------------------------------------------------------------------------
// Pure mapping function (no side effects, easy to test)
// ---------------------------------------------------------------------------

export function mapGitHubSearchToPayload(
  prs: { detail: GitHubPRDetail; reviews: GitHubReview[] }[],
  ticketRef: TicketRef,
): SourcePayload {
  const chunks: SourceChunk[] = [];
  const peopleSet = new Set<string>();
  const timestamps: string[] = [];
  const urls: string[] = [];

  for (const { detail, reviews } of prs) {
    // -- Collect timestamps --
    timestamps.push(detail.created_at);
    timestamps.push(detail.updated_at);

    // -- Collect people --
    if (detail.user?.login) {
      peopleSet.add(detail.user.login);
    }

    // -- Collect URLs --
    urls.push(detail.html_url);

    // -- PR chunk --
    const stateLabel = detail.merged ? 'merged' : detail.state;
    const lines: string[] = [
      `## PR #${detail.number}: ${detail.title}`,
      '',
      `**State:** ${stateLabel}`,
      `**Branch:** ${detail.head.ref} -> ${detail.base.ref}`,
      `**Stats:** +${detail.additions} -${detail.deletions} across ${detail.changed_files} files`,
    ];

    if (detail.body) {
      lines.push('', detail.body);
    }

    chunks.push({
      id: `github-pr-${detail.number}`,
      kind: 'pr',
      content: lines.join('\n'),
      author: detail.user?.login,
      timestamp: detail.created_at,
      url: detail.html_url,
      raw: detail,
    });

    // -- Review chunks --
    for (const review of reviews) {
      if (review.user?.login) {
        peopleSet.add(review.user.login);
      }
      timestamps.push(review.submitted_at);

      const reviewBody = review.body || '(no comment)';
      const reviewContent = `**${review.user?.login ?? 'unknown'}** -- ${review.state}\n\n${reviewBody}`;

      chunks.push({
        id: `github-review-${review.id}`,
        kind: 'review',
        content: reviewContent,
        author: review.user?.login,
        timestamp: review.submitted_at,
        url: review.html_url,
        raw: review,
      });
    }
  }

  // -- Date range --
  const validTimestamps = timestamps.filter(Boolean).sort();
  const dateRange = {
    earliest: validTimestamps[0] ?? '',
    latest: validTimestamps[validTimestamps.length - 1] ?? '',
  };

  return {
    sourceType: 'github' as SourceType,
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

export const githubConnector: SourceConnector = {
  id: 'github',
  displayName: 'GitHub',
  icon: 'github',

  async status(): Promise<ConnectionStatus> {
    const token = await getSetting<string>('github_token');
    return token ? 'connected' : 'disconnected';
  },

  async connect(): Promise<void> {
    // No-op: token is configured via settings UI.
  },

  async disconnect(): Promise<void> {
    // No-op: token is removed via settings UI.
  },

  async refreshIfNeeded(): Promise<void> {
    // No-op: PATs do not expire on their own.
  },

  async fetchContext(ticket: TicketRef, _opts?: FetchOpts): Promise<SourcePayload> {
    const token = await getSetting<string>('github_token');

    if (!token) {
      throw new Error(
        'GitHub is not configured. Please add your personal access token in Settings.',
      );
    }

    const headers = {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
    };

    // Search for PRs referencing this ticket ID.
    const searchUrl = `${GITHUB_API_BASE}/search/issues?q=${encodeURIComponent(ticket.externalId)}+type:pr&per_page=${MAX_PRS}`;
    const searchRes = await fetch(searchUrl, { headers });

    if (searchRes.status === 401) {
      throw new Error('GitHub authentication failed. Check your personal access token in Settings.');
    }
    if (!searchRes.ok) {
      throw new Error(`GitHub search API error: ${searchRes.status} ${searchRes.statusText}`);
    }

    const searchData: GitHubSearchResponse = await searchRes.json();

    // Filter to items that are actually PRs (have pull_request field).
    const prItems = searchData.items
      .filter((item) => item.pull_request)
      .slice(0, MAX_PRS);

    // Fetch PR detail and reviews in parallel for each result.
    const prs = await Promise.all(
      prItems.map(async (item) => {
        // Extract owner/repo from repository_url.
        // e.g. "https://api.github.com/repos/acme/api" -> "/repos/acme/api"
        const repoPath = item.repository_url.replace(GITHUB_API_BASE, '');

        const [detailRes, reviewsRes] = await Promise.all([
          fetch(`${GITHUB_API_BASE}${repoPath}/pulls/${item.number}`, { headers }),
          fetch(`${GITHUB_API_BASE}${repoPath}/pulls/${item.number}/reviews`, { headers }),
        ]);

        if (detailRes.status === 401 || reviewsRes.status === 401) {
          throw new Error('GitHub authentication failed. Check your personal access token in Settings.');
        }
        if (!detailRes.ok) {
          throw new Error(`GitHub PR detail API error: ${detailRes.status} ${detailRes.statusText}`);
        }
        if (!reviewsRes.ok) {
          throw new Error(`GitHub reviews API error: ${reviewsRes.status} ${reviewsRes.statusText}`);
        }

        const detail: GitHubPRDetail = await detailRes.json();
        const reviews: GitHubReview[] = await reviewsRes.json();

        return { detail, reviews };
      }),
    );

    return mapGitHubSearchToPayload(prs, ticket);
  },
};
