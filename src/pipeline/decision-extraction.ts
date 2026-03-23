import type { PreparedExtraction } from '@/types/sources';
import type { LlmClient, SourceDecisionExtraction, PipelineOpts } from './types';
import { decisionExtractionSchema } from './types';
import {
  buildDecisionExtractionSystemPrompt,
  buildDecisionExtractionUserPrompt,
} from './prompts/decision-extraction';

/**
 * Run decision & stance extraction for a single source.
 * Parallel counterpart to extractFromSource — uses a specialized
 * prompt focused on decisions and stakeholder positions.
 */
export async function extractDecisionsFromSource(
  prepared: PreparedExtraction,
  llm: LlmClient,
  ticketTitle: string,
): Promise<SourceDecisionExtraction> {
  const result = await llm.complete({
    system: buildDecisionExtractionSystemPrompt(),
    messages: [
      {
        role: 'user',
        content: buildDecisionExtractionUserPrompt(prepared, ticketTitle),
      },
    ],
    schema: decisionExtractionSchema,
    temperature: 0.2,
  });

  return {
    sourceType: prepared.sourceType,
    decisions: result.data,
    tokenUsage: result.tokenUsage,
  };
}

/**
 * Run decision extraction for all sources in parallel.
 * Unlike extractAll, this returns an empty array on total failure
 * rather than throwing — decision extraction is supplementary.
 */
export async function extractAllDecisions(
  sources: PreparedExtraction[],
  llm: LlmClient,
  ticketTitle: string,
  opts?: Pick<PipelineOpts, 'onProgress'>,
): Promise<SourceDecisionExtraction[]> {
  const results = await Promise.allSettled(
    sources.map(async (source) => {
      opts?.onProgress?.(`extracting-decisions:${source.sourceType}`);
      return extractDecisionsFromSource(source, llm, ticketTitle);
    }),
  );

  return results
    .filter((r): r is PromiseFulfilledResult<SourceDecisionExtraction> => r.status === 'fulfilled')
    .map((r) => r.value);
}
