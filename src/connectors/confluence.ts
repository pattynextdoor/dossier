// Confluence source connector.
// Implements SourceConnector interface using Confluence REST API with Basic Auth.
// Format conversion (Confluence storage format -> markdown) happens here in the
// connector layer; semantic extraction is left to the synthesis pipeline.

import { confluenceStorageToMarkdown } from './confluence-storage';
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
// Confluence API response types
// ---------------------------------------------------------------------------

interface ConfluenceSearchResponse {
  results: ConfluenceSearchResult[];
}

interface ConfluenceSearchResult {
  id: string;
  title: string;
  body?: { storage?: { value: string } };
  version?: { when: string; by?: { displayName: string } };
  space?: { key: string; name: string };
  children?: {
    comment?: {
      results: ConfluenceCommentResult[];
    };
  };
  _links?: { webui?: string };
}

interface ConfluenceCommentResult {
  id: string;
  version?: { when: string; by?: { displayName: string } };
  body?: { storage?: { value: string } };
  _links?: { webui?: string };
}

// ---------------------------------------------------------------------------
// Exported types (used by tests and demo fixtures)
// ---------------------------------------------------------------------------

export interface ConfluenceComment {
  id: string;
  author: string;
  bodyMarkdown: string;
  created: string;
  url: string;
}

export interface ConfluencePage {
  id: string;
  title: string;
  spaceKey: string;
  spaceName: string;
  bodyMarkdown: string;
  url: string;
  lastUpdated: string;
  lastUpdatedBy: string;
  comments: ConfluenceComment[];
}

// ---------------------------------------------------------------------------
// Pure mapping function (no side effects, easy to test)
// ---------------------------------------------------------------------------

export function mapConfluenceSearchToPayload(
  pages: ConfluencePage[],
  ticketRef: TicketRef,
): SourcePayload {
  const chunks: SourceChunk[] = [];
  const peopleSet = new Set<string>();
  const timestamps: string[] = [];
  const urls: string[] = [];

  for (const page of pages) {
    // -- Collect timestamps --
    timestamps.push(page.lastUpdated);

    // -- Collect people --
    if (page.lastUpdatedBy) {
      peopleSet.add(page.lastUpdatedBy);
    }

    // -- Collect URLs --
    urls.push(page.url);

    // -- Page chunk --
    const pageContent = [
      `# ${page.title}`,
      `**Space:** ${page.spaceName} | **Last updated:** ${page.lastUpdated} by ${page.lastUpdatedBy}`,
      '',
      page.bodyMarkdown,
    ].join('\n');

    chunks.push({
      id: `confluence-page-${page.id}`,
      kind: 'page',
      content: pageContent,
      timestamp: page.lastUpdated,
      url: page.url,
      raw: page,
    });

    // -- Comment chunks --
    for (const comment of page.comments) {
      if (comment.author) {
        peopleSet.add(comment.author);
      }
      timestamps.push(comment.created);

      chunks.push({
        id: `confluence-comment-${comment.id}`,
        kind: 'comment',
        content: comment.bodyMarkdown,
        author: comment.author,
        timestamp: comment.created,
        url: comment.url,
        raw: comment,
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
    sourceType: 'confluence' as SourceType,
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

export const confluenceConnector: SourceConnector = {
  id: 'confluence',
  displayName: 'Confluence',
  icon: 'confluence',

  async status(): Promise<ConnectionStatus> {
    const [email, token, baseUrl] = await Promise.all([
      getSetting<string>('confluence_email'),
      getSetting<string>('confluence_api_token'),
      getSetting<string>('confluence_base_url'),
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
      getSetting<string>('confluence_email'),
      getSetting<string>('confluence_api_token'),
      getSetting<string>('confluence_base_url'),
    ]);

    if (!email || !token || !baseUrl) {
      throw new Error(
        'Confluence is not configured. Please add your email, API token, and base URL in Settings.',
      );
    }

    const authHeader = `Basic ${btoa(`${email}:${token}`)}`;
    const cql = encodeURIComponent(`text~"${ticket.externalId}"`);
    const url = `${baseUrl}/wiki/rest/api/content/search?cql=${cql}&expand=body.storage,version,space,children.comment.body.storage&limit=10`;

    const response = await fetch(url, {
      headers: {
        Authorization: authHeader,
        Accept: 'application/json',
      },
    });

    if (response.status === 401) {
      throw new Error('Confluence authentication failed. Check your email and API token in Settings.');
    }
    if (response.status === 403) {
      throw new Error('Confluence access denied. Your account may lack permission to view this content.');
    }
    if (!response.ok) {
      throw new Error(`Confluence API error: ${response.status} ${response.statusText}`);
    }

    const searchData: ConfluenceSearchResponse = await response.json();

    // Map API results to ConfluencePage[]
    const pages: ConfluencePage[] = searchData.results.map((result) => {
      const bodyHtml = result.body?.storage?.value ?? '';
      const comments: ConfluenceComment[] = (result.children?.comment?.results ?? []).map((c) => ({
        id: c.id,
        author: c.version?.by?.displayName ?? 'unknown',
        bodyMarkdown: confluenceStorageToMarkdown(c.body?.storage?.value ?? ''),
        created: c.version?.when ?? '',
        url: c._links?.webui ? `${baseUrl}/wiki${c._links.webui}` : '',
      }));

      return {
        id: result.id,
        title: result.title,
        spaceKey: result.space?.key ?? '',
        spaceName: result.space?.name ?? '',
        bodyMarkdown: confluenceStorageToMarkdown(bodyHtml),
        url: result._links?.webui ? `${baseUrl}/wiki${result._links.webui}` : '',
        lastUpdated: result.version?.when ?? '',
        lastUpdatedBy: result.version?.by?.displayName ?? 'unknown',
        comments,
      };
    });

    return mapConfluenceSearchToPayload(pages, ticket);
  },
};
