// Granola source connector.
// Implements SourceConnector interface by reading the local Granola cache.
// No auth, no API calls — just filesystem access to ~/Library/Application Support/Granola/cache-v3.json.
// Meeting content (notes, summaries) is already markdown, so no format conversion needed.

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
// Granola cache types
// ---------------------------------------------------------------------------

interface GranolaTranscriptSegment {
  speaker: string;
  text: string;
  start: number;
  end: number;
}

export interface GranolaMeeting {
  id: string;
  title: string;
  date: string;
  people: string[];
  summary: string;
  notes_markdown: string;
  transcript_text: string;
  transcript_segments?: GranolaTranscriptSegment[];
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const DEFAULT_CACHE_PATH = '~/Library/Application Support/Granola/cache-v3.json';
const MAX_MEETINGS = 5;

// ---------------------------------------------------------------------------
// Pure mapping function (no side effects, easy to test)
// ---------------------------------------------------------------------------

export function mapGranolaMeetingsToPayload(
  meetings: GranolaMeeting[],
  ticketRef: TicketRef,
): SourcePayload {
  const chunks: SourceChunk[] = [];
  const peopleSet = new Set<string>();
  const timestamps: string[] = [];

  for (const meeting of meetings) {
    timestamps.push(meeting.date);
    for (const person of meeting.people) {
      if (person) peopleSet.add(person);
    }

    // Build meeting chunk content
    const sections: string[] = [
      `# ${meeting.title}`,
      `**Date:** ${meeting.date.split('T')[0]} | **Participants:** ${meeting.people.join(', ')}`,
      '',
    ];

    if (meeting.summary) {
      sections.push('## Summary', '', meeting.summary, '');
    }

    if (meeting.notes_markdown) {
      sections.push('## Notes', '', meeting.notes_markdown, '');
    }

    // Include transcript as speaker-attributed excerpts
    if (meeting.transcript_segments && meeting.transcript_segments.length > 0) {
      sections.push('## Transcript (key excerpts)', '');
      const excerpts = meeting.transcript_segments.slice(0, 20);
      for (const seg of excerpts) {
        sections.push(`**${seg.speaker}:** ${seg.text}`);
        if (seg.speaker) peopleSet.add(seg.speaker);
      }
      sections.push('');
    } else if (meeting.transcript_text) {
      const truncated = meeting.transcript_text.length > 2000
        ? meeting.transcript_text.slice(0, 2000) + '\n\n[transcript truncated]'
        : meeting.transcript_text;
      sections.push('## Transcript', '', truncated, '');
    }

    chunks.push({
      id: `granola-meeting-${meeting.id}`,
      kind: 'meeting',
      content: sections.join('\n'),
      timestamp: meeting.date,
      url: `granola://meeting/${meeting.id}`,
    });
  }

  const validTimestamps = timestamps.filter(Boolean).sort();
  const dateRange = {
    earliest: validTimestamps[0] ?? '',
    latest: validTimestamps[validTimestamps.length - 1] ?? '',
  };

  return {
    sourceType: 'granola' as SourceType,
    ticketRef,
    fetchedAt: new Date().toISOString(),
    chunks,
    people: [...peopleSet],
    urls: [],
    dateRange,
  };
}

// ---------------------------------------------------------------------------
// Ticket matching — find meetings relevant to a ticket ID
// ---------------------------------------------------------------------------

export function matchMeetingsToTicket(
  meetings: GranolaMeeting[],
  ticketId: string,
): GranolaMeeting[] {
  const id = ticketId.toLowerCase();

  return meetings
    .filter((m) => {
      if (m.title.toLowerCase().includes(id)) return true;
      if (m.summary?.toLowerCase().includes(id)) return true;
      if (m.notes_markdown?.toLowerCase().includes(id)) return true;
      if (m.transcript_text?.toLowerCase().includes(id)) return true;
      return false;
    })
    .slice(0, MAX_MEETINGS);
}

// ---------------------------------------------------------------------------
// Connector
// ---------------------------------------------------------------------------

export const granolaConnector: SourceConnector = {
  id: 'granola',
  displayName: 'Granola',
  icon: 'granola',

  async status(): Promise<ConnectionStatus> {
    try {
      const { access } = await import('node:fs/promises');
      const path = expandHome(DEFAULT_CACHE_PATH);
      await access(path);
      return 'connected';
    } catch {
      return 'disconnected';
    }
  },

  async connect(): Promise<void> {},
  async disconnect(): Promise<void> {},
  async refreshIfNeeded(): Promise<void> {},

  async fetchContext(ticket: TicketRef, _opts?: FetchOpts): Promise<SourcePayload> {
    const { readFile } = await import('node:fs/promises');

    const customPath = await getSetting<string>('granola_cache_path');
    const cachePath = expandHome(customPath ?? DEFAULT_CACHE_PATH);

    let raw: string;
    try {
      raw = await readFile(cachePath, 'utf-8');
    } catch {
      throw new Error(
        'Granola cache not found. Make sure Granola is installed and has been used at least once.',
      );
    }

    let allMeetings: GranolaMeeting[];
    try {
      allMeetings = JSON.parse(raw);
      if (!Array.isArray(allMeetings)) {
        allMeetings = (allMeetings as unknown as { meetings?: GranolaMeeting[] }).meetings ?? [];
      }
    } catch {
      throw new Error('Failed to parse Granola cache. The file may be corrupted.');
    }

    const matched = matchMeetingsToTicket(allMeetings, ticket.externalId);

    if (matched.length === 0) {
      return {
        sourceType: 'granola',
        ticketRef: ticket,
        fetchedAt: new Date().toISOString(),
        chunks: [],
        people: [],
        urls: [],
        dateRange: { earliest: '', latest: '' },
      };
    }

    return mapGranolaMeetingsToPayload(matched, ticket);
  },
};

function expandHome(filepath: string): string {
  if (filepath.startsWith('~/')) {
    const home = process.env.HOME ?? process.env.USERPROFILE ?? '';
    return filepath.replace('~', home);
  }
  return filepath;
}
