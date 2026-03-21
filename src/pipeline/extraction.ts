import type { PreparedExtraction } from '@/types/sources';
import type { LlmClient, SourceExtraction, PipelineOpts } from './types';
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
  };
}

/**
 * Run Pass 1 extraction for all sources in parallel.
 * Continues if some sources fail (graceful degradation).
 * Throws only if ALL sources fail.
 */
export async function extractAll(
  sources: PreparedExtraction[],
  llm: LlmClient,
  ticketTitle: string,
  opts?: Pick<PipelineOpts, 'onProgress'>,
): Promise<SourceExtraction[]> {
  const results = await Promise.allSettled(
    sources.map(async (source) => {
      opts?.onProgress?.(`extracting:${source.sourceType}`);
      return extractFromSource(source, llm, ticketTitle);
    }),
  );

  const succeeded = results
    .filter((r): r is PromiseFulfilledResult<SourceExtraction> => r.status === 'fulfilled')
    .map((r) => r.value);

  if (succeeded.length === 0) {
    throw new Error('All source extractions failed');
  }

  return succeeded;
}
