export type SourceType = 'jira' | 'slack' | 'github' | 'confluence' | 'granola' | 'linear';

export type ConnectionStatus = 'connected' | 'expired' | 'disconnected' | 'error';

export interface TicketRef {
  externalId: string;
  sourceType: 'jira' | 'linear';
  url?: string;
}

/** Full cached ticket entity from the database. */
export interface Ticket {
  id: string;
  externalId: string;
  sourceType: SourceType;
  title?: string;
  status?: string;
  assignee?: string;
  project?: string;
  url?: string;
  lastFetched?: string;
  raw?: unknown;
}

export interface SourceChunk {
  id: string;
  kind: string;
  content: string;
  author?: string;
  timestamp?: string;
  url: string;
  raw?: unknown;
}

export interface SourcePayload {
  sourceType: SourceType;
  ticketRef: TicketRef;
  fetchedAt: string;
  chunks: SourceChunk[];
  people: string[];
  urls: string[];
  dateRange: {
    earliest: string;
    latest: string;
  };
}

export interface FetchOpts {
  maxAge?: number;
  maxChunks?: number;
}

export interface SourceConnector {
  id: SourceType;
  displayName: string;
  icon: string;

  status(): Promise<ConnectionStatus>;
  connect(): Promise<void>;
  disconnect(): Promise<void>;
  refreshIfNeeded(): Promise<void>;

  fetchContext(ticket: TicketRef, opts?: FetchOpts): Promise<SourcePayload>;
}

export interface PreparedExtraction {
  sourceType: SourceType;
  ticketRef: TicketRef;
  text: string;
  contentHash: string;
  chunkCount: number;
  truncated: boolean;
  people: string[];
  dateRange: { earliest: string; latest: string };
}
