import type { SourcePayload, SourceChunk, PreparedExtraction } from '../types';

const DEFAULT_TOKEN_BUDGET = 16_000;
const CHARS_PER_TOKEN = 4;

/**
 * Compute SHA-256 hash of a string, returned as hex.
 * Uses the Web Crypto API (available in both browser and Node).
 */
async function sha256(text: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(text);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

interface PreprocessOpts {
  tokenBudget?: number;
}

/**
 * Estimate token count from character length.
 * Simple heuristic -- no tokenizer dependency needed.
 */
function estimateTokens(text: string): number {
  return Math.ceil(text.length / CHARS_PER_TOKEN);
}

/**
 * Format a chunk into delimited text for the LLM prompt.
 * Each chunk gets a header line with metadata (author, date, kind, URL)
 * followed by the content.
 */
function formatChunk(chunk: SourceChunk): string {
  const parts: string[] = [];
  const metaParts: string[] = [];
  if (chunk.author) metaParts.push(chunk.author);
  if (chunk.timestamp) metaParts.push(chunk.timestamp.slice(0, 10));
  if (chunk.kind) metaParts.push(chunk.kind);
  metaParts.push(chunk.url);

  parts.push(`--- ${metaParts.join(' | ')} ---`);
  parts.push(chunk.content);
  return parts.join('\n');
}

/**
 * Deduplicates chunks by URL. When two chunks share a URL, keeps the one
 * with more content (longer string).
 */
function deduplicateChunks(chunks: SourceChunk[]): SourceChunk[] {
  const byUrl = new Map<string, SourceChunk>();
  for (const chunk of chunks) {
    const existing = byUrl.get(chunk.url);
    if (!existing || chunk.content.length > existing.content.length) {
      byUrl.set(chunk.url, chunk);
    }
  }
  return [...byUrl.values()];
}

/**
 * Sorts chunks chronologically by timestamp. Nulls go to the end.
 */
function sortChronologically(chunks: SourceChunk[]): SourceChunk[] {
  return [...chunks].sort((a, b) => {
    if (!a.timestamp && !b.timestamp) return 0;
    if (!a.timestamp) return 1;
    if (!b.timestamp) return -1;
    return a.timestamp.localeCompare(b.timestamp);
  });
}

/**
 * Truncates chunks to fit within a token budget.
 * - The "issue" chunk (ticket description) is always preserved.
 * - Oldest non-issue chunks are dropped first.
 * Returns { chunks, truncated }.
 */
function truncateToBudget(
  chunks: SourceChunk[],
  budgetTokens: number,
): { chunks: SourceChunk[]; truncated: boolean } {
  // Separate the issue chunk (always kept) from the rest
  const issueChunk = chunks.find((c) => c.kind === 'issue');
  const rest = chunks.filter((c) => c.kind !== 'issue');

  let usedTokens = 0;
  if (issueChunk) {
    usedTokens = estimateTokens(formatChunk(issueChunk));
  }

  // Walk from newest to oldest, adding chunks until budget is exhausted
  const reversed = [...rest].reverse();
  const kept: SourceChunk[] = [];

  for (const chunk of reversed) {
    const chunkTokens = estimateTokens(formatChunk(chunk));
    if (usedTokens + chunkTokens <= budgetTokens) {
      kept.push(chunk);
      usedTokens += chunkTokens;
    }
  }

  // Restore chronological order
  kept.reverse();
  const truncated = kept.length < rest.length;

  // Put issue chunk first if it exists
  const final = issueChunk ? [issueChunk, ...kept] : kept;
  return { chunks: final, truncated };
}

// Pre-processor: deduplicate, sort, truncate, and assemble source chunks
// into prompt-ready text. Async because it computes SHA-256 content hashes.
export async function prepareForExtraction(
  payloads: SourcePayload[],
  opts?: PreprocessOpts,
): Promise<PreparedExtraction[]> {
  if (payloads.length === 0) return [];

  const totalBudget = opts?.tokenBudget ?? DEFAULT_TOKEN_BUDGET;
  const perSourceBudget = Math.floor(totalBudget / payloads.length);

  const results = await Promise.all(
    payloads.map(async (payload) => {
      let chunks = deduplicateChunks(payload.chunks);
      chunks = sortChronologically(chunks);

      const { chunks: finalChunks, truncated } = truncateToBudget(chunks, perSourceBudget);

      const text = finalChunks.map(formatChunk).join('\n\n');
      const contentHash = await sha256(text);

      return {
        sourceType: payload.sourceType,
        ticketRef: payload.ticketRef,
        text,
        contentHash,
        chunkCount: finalChunks.length,
        truncated,
        people: payload.people,
        dateRange: payload.dateRange,
      };
    }),
  );

  return results;
}
