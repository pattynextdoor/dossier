import type { PreparedExtraction, SourceType } from '@/types/sources';
import type { LlmClient, SourceExtraction, CachedExtractionEntry, PipelineOpts } from './types';
import { extractedFactsSchema } from './types';
import { buildExtractionSystemPrompt, buildExtractionUserPrompt } from './prompts/extraction';

/**
 * Run Pass 1 extraction for a single source.
 * Sends the prepared text to the LLM with the extraction prompt
 * and validates the response against the ExtractedFacts schema.
 */
export async function extractFromSource(
  prepared: PreparedExtraction,
  llm: LlmClient,
  ticketTitle: string,
): Promise<SourceExtraction> {
  const result = await llm.complete({
    system: buildExtractionSystemPrompt(),
    messages: [
      {
        role: 'user',
        content: buildExtractionUserPrompt(prepared, ticketTitle),
      },
    ],
    schema: extractedFactsSchema,
    temperature: 0.2,
  });

  return {
    sourceType: prepared.sourceType,
    facts: result.data,
    tokenUsage: result.tokenUsage,
    contentHash: prepared.contentHash,
  };
}

export interface ExtractAllOpts extends Pick<PipelineOpts, 'onProgress'> {
  /** Cached extractions from the most recent brief, keyed by source type. */
  cachedExtractions?: Map<SourceType, CachedExtractionEntry>;
}

export interface ExtractAllResult {
  extractions: SourceExtraction[];
  /** Source types that were served from cache (hash matched). */
  cached: SourceType[];
  /** Source types that required fresh LLM extraction. */
  changed: SourceType[];
}

/**
 * Run Pass 1 extraction for all sources in parallel.
 * When a cached extraction exists and its content hash matches the
 * current prepared text, the LLM call is skipped entirely.
 * Continues if some sources fail (graceful degradation).
 * Throws only if ALL sources fail.
 */
export async function extractAll(
  sources: PreparedExtraction[],
  llm: LlmClient,
  ticketTitle: string,
  opts?: ExtractAllOpts,
): Promise<ExtractAllResult> {
  const cached: SourceType[] = [];
  const changed: SourceType[] = [];
  const cachedMap = opts?.cachedExtractions;

  const results = await Promise.allSettled(
    sources.map(async (source) => {
      opts?.onProgress?.(`extracting:${source.sourceType}`);

      // Check if cached extraction exists with matching hash
      const cachedEntry = cachedMap?.get(source.sourceType);
      if (cachedEntry && cachedEntry.contentHash === source.contentHash) {
        cached.push(source.sourceType);
        return {
          sourceType: source.sourceType,
          facts: cachedEntry.facts,
          tokenUsage: cachedEntry.tokenUsage,
          contentHash: cachedEntry.contentHash,
        } satisfies SourceExtraction;
      }

      changed.push(source.sourceType);
      return extractFromSource(source, llm, ticketTitle);
    }),
  );

  const succeeded = results
    .filter((r): r is PromiseFulfilledResult<SourceExtraction> => r.status === 'fulfilled')
    .map((r) => r.value);

  if (succeeded.length === 0) {
    throw new Error('All source extractions failed');
  }

  return { extractions: succeeded, cached, changed };
}
