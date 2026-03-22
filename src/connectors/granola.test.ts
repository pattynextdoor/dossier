import { describe, it, expect } from 'vitest';
import {
  mapGranolaMeetingsToPayload,
  matchMeetingsToTicket,
  GranolaMeeting,
} from './granola';
import type { TicketRef } from '@/types/sources';

const TICKET_REF: TicketRef = {
  externalId: 'PROJ-123',
  sourceType: 'jira',
};

function makeMeeting(overrides: Partial<GranolaMeeting> = {}): GranolaMeeting {
  return {
    id: 'meeting-1',
    title: 'PROJ-123 Sprint Planning',
    date: '2026-03-10T10:00:00.000Z',
    people: ['Alice Johnson', 'Bob Smith'],
    summary: 'Discussed PROJ-123 scope and timeline.',
    notes_markdown: '## Action Items\n- Alice to draft RFC\n- Bob to set up repo',
    transcript_text: 'Alice: Let\'s talk about PROJ-123. Bob: Sure, I think we should...',
    transcript_segments: [
      { speaker: 'Alice', text: "Let's talk about PROJ-123.", start: 0, end: 3000 },
      { speaker: 'Bob', text: 'Sure, I think we should start with the API.', start: 3000, end: 7000 },
    ],
    ...overrides,
  };
}

describe('mapGranolaMeetingsToPayload', () => {
  it('sets sourceType to granola', () => {
    const result = mapGranolaMeetingsToPayload([makeMeeting()], TICKET_REF);
    expect(result.sourceType).toBe('granola');
  });

  it('creates one chunk per meeting', () => {
    const meetings = [makeMeeting(), makeMeeting({ id: 'meeting-2', title: 'PROJ-123 Retro' })];
    const result = mapGranolaMeetingsToPayload(meetings, TICKET_REF);
    expect(result.chunks).toHaveLength(2);
  });

  it('chunk kind is meeting', () => {
    const result = mapGranolaMeetingsToPayload([makeMeeting()], TICKET_REF);
    expect(result.chunks[0].kind).toBe('meeting');
  });

  it('chunk content includes title and participants', () => {
    const result = mapGranolaMeetingsToPayload([makeMeeting()], TICKET_REF);
    expect(result.chunks[0].content).toContain('PROJ-123 Sprint Planning');
    expect(result.chunks[0].content).toContain('Alice Johnson');
    expect(result.chunks[0].content).toContain('Bob Smith');
  });

  it('chunk content includes summary', () => {
    const result = mapGranolaMeetingsToPayload([makeMeeting()], TICKET_REF);
    expect(result.chunks[0].content).toContain('Discussed PROJ-123');
  });

  it('chunk content includes notes', () => {
    const result = mapGranolaMeetingsToPayload([makeMeeting()], TICKET_REF);
    expect(result.chunks[0].content).toContain('Action Items');
    expect(result.chunks[0].content).toContain('Alice to draft RFC');
  });

  it('chunk content includes transcript segments with speaker attribution', () => {
    const result = mapGranolaMeetingsToPayload([makeMeeting()], TICKET_REF);
    expect(result.chunks[0].content).toContain('**Alice:**');
    expect(result.chunks[0].content).toContain('**Bob:**');
  });

  it('falls back to transcript_text when no segments', () => {
    const meeting = makeMeeting({ transcript_segments: undefined });
    const result = mapGranolaMeetingsToPayload([meeting], TICKET_REF);
    expect(result.chunks[0].content).toContain('Let\'s talk about PROJ-123');
  });

  it('truncates long transcript_text', () => {
    const longTranscript = 'x'.repeat(3000);
    const meeting = makeMeeting({ transcript_segments: undefined, transcript_text: longTranscript });
    const result = mapGranolaMeetingsToPayload([meeting], TICKET_REF);
    expect(result.chunks[0].content).toContain('[transcript truncated]');
  });

  it('extracts people from participants and transcript speakers', () => {
    const result = mapGranolaMeetingsToPayload([makeMeeting()], TICKET_REF);
    expect(result.people).toContain('Alice Johnson');
    expect(result.people).toContain('Bob Smith');
    expect(result.people).toContain('Alice');
    expect(result.people).toContain('Bob');
  });

  it('deduplicates people', () => {
    const meeting = makeMeeting({ people: ['Alice', 'Alice'] });
    const result = mapGranolaMeetingsToPayload([meeting], TICKET_REF);
    const aliceCount = result.people.filter((p) => p === 'Alice').length;
    expect(aliceCount).toBe(1);
  });

  it('sets chunk id with granola prefix', () => {
    const result = mapGranolaMeetingsToPayload([makeMeeting()], TICKET_REF);
    expect(result.chunks[0].id).toBe('granola-meeting-meeting-1');
  });

  it('computes date range', () => {
    const result = mapGranolaMeetingsToPayload([makeMeeting()], TICKET_REF);
    expect(result.dateRange.earliest).toBe('2026-03-10T10:00:00.000Z');
    expect(result.dateRange.latest).toBe('2026-03-10T10:00:00.000Z');
  });

  it('handles meeting with no summary or notes', () => {
    const meeting = makeMeeting({ summary: '', notes_markdown: '', transcript_segments: undefined, transcript_text: '' });
    const result = mapGranolaMeetingsToPayload([meeting], TICKET_REF);
    expect(result.chunks[0].content).toContain('PROJ-123 Sprint Planning');
  });
});

describe('matchMeetingsToTicket', () => {
  it('matches by title', () => {
    const meetings = [
      makeMeeting({ title: 'PROJ-123 Sprint Planning' }),
      makeMeeting({ id: 'm2', title: 'Weekly Standup', summary: 'Team sync', notes_markdown: '', transcript_text: '' }),
    ];
    const matched = matchMeetingsToTicket(meetings, 'PROJ-123');
    expect(matched).toHaveLength(1);
    expect(matched[0].title).toContain('PROJ-123');
  });

  it('matches by summary', () => {
    const meetings = [
      makeMeeting({ title: 'Sprint Planning', summary: 'Discussed PROJ-123 timeline' }),
    ];
    const matched = matchMeetingsToTicket(meetings, 'PROJ-123');
    expect(matched).toHaveLength(1);
  });

  it('matches by notes', () => {
    const meetings = [
      makeMeeting({ title: 'Retro', summary: '', notes_markdown: 'Follow up on PROJ-123' }),
    ];
    const matched = matchMeetingsToTicket(meetings, 'PROJ-123');
    expect(matched).toHaveLength(1);
  });

  it('matches by transcript', () => {
    const meetings = [
      makeMeeting({ title: 'Chat', summary: '', notes_markdown: '', transcript_text: 'Bob mentioned PROJ-123' }),
    ];
    const matched = matchMeetingsToTicket(meetings, 'PROJ-123');
    expect(matched).toHaveLength(1);
  });

  it('is case insensitive', () => {
    const meetings = [makeMeeting({ title: 'proj-123 discussion' })];
    const matched = matchMeetingsToTicket(meetings, 'PROJ-123');
    expect(matched).toHaveLength(1);
  });

  it('returns empty array when no matches', () => {
    const meetings = [makeMeeting({ title: 'Unrelated Meeting', summary: '', notes_markdown: '', transcript_text: '' })];
    const matched = matchMeetingsToTicket(meetings, 'PROJ-999');
    expect(matched).toHaveLength(0);
  });

  it('limits to 5 results', () => {
    const meetings = Array.from({ length: 10 }, (_, i) =>
      makeMeeting({ id: `m${i}`, title: `PROJ-123 Meeting ${i}` }),
    );
    const matched = matchMeetingsToTicket(meetings, 'PROJ-123');
    expect(matched).toHaveLength(5);
  });
});
