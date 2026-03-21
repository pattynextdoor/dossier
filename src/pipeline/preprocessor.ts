import type { SourcePayload, PreparedExtraction } from '../types';

// Pre-processor: sort chunks chronologically, dedup by URL, truncate oversized content,
// assemble text for LLM prompt. This is deterministic -- no LLM calls.
export function prepareForExtraction(_payload: SourcePayload): PreparedExtraction {
  throw new Error('Not implemented');
}
