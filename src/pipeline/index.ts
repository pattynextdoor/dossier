import type { SourcePayload } from '@/types/sources';
import type { LlmClient, PipelineOpts, PipelineResult } from './types';
import { prepareForExtraction } from './preprocessor';
import { extractAll } from './extraction';
import { reconcile } from './reconciliation';
import { generateBrief } from './generation';

export type { PipelineResult, PipelineOpts, CachedExtractionEntry } from './types';
export type { LlmClient } from './types';
export { createClaudeClient } from './llm';
export { HAIKU_MODEL } from './llm/claude';
export { prepareForExtraction } from './preprocessor';

/**
 * compileBrief -- top-level pipeline orchestrator.
 *
 * Flow: preprocess -> extract (unified) -> reconcile -> generate
 *
 * Accepts an optional extractionLlm for Pass 1 (defaults to main llm).
 * Using a cheaper model (e.g. Haiku) for extraction reduces cost since
 * extraction is the most mechanical pass.
 */
export async function compileBrief(
  payloads: SourcePayload[],
  llm: LlmClient,
  ticketTitle: string,
  opts?: PipelineOpts & { extractionLlm?: LlmClient },
): Promise<PipelineResult> {
  if (payloads.length === 0) {
    throw new Error('No source payloads provided. At least one source is required.');
  }

  const start = Date.now();
  const extractionLlm = opts?.extractionLlm ?? llm;

  // Step 1: Preprocess
  opts?.onProgress?.('preprocessing');
  const prepared = await prepareForExtraction(payloads, {
    tokenBudget: opts?.tokenBudget,
  });

  // Step 2: Pass 1 -- unified extraction (facts + decisions + stances)
  const extractResult = await extractAll(prepared, extractionLlm, ticketTitle, {
    onProgress: opts?.onProgress,
    cachedExtractions: opts?.cachedExtractions,
  });

  if (opts?.onDelta) {
    opts.onDelta(extractResult.changed, extractResult.cached);
  }

  const extractions = extractResult.extractions;

  const pass1Tokens = extractions
    .map(e => e.tokenUsage.input + e.tokenUsage.output)
    .reduce((a, b) => a + b, 0);

  // Step 3: Pass 2 -- cross-source reconciliation (Sonnet)
  const reconciliation = await reconcile(extractions, llm, {
    onProgress: opts?.onProgress,
  });

  const pass2Tokens = reconciliation.tokenUsage.input + reconciliation.tokenUsage.output;

  // Step 4: Pass 3 -- brief generation (Sonnet)
  const brief = await generateBrief(
    reconciliation.data,
    extractions,
    llm,
    ticketTitle,
    { onProgress: opts?.onProgress },
  );

  const pass3Tokens = brief.tokenUsage.input + brief.tokenUsage.output;

  return {
    brief: brief.data,
    reconciliation: reconciliation.data,
    extractions,
    tokenUsage: {
      pass1: pass1Tokens,
      pass2: pass2Tokens,
      pass3: pass3Tokens,
      total: pass1Tokens + pass2Tokens + pass3Tokens,
    },
    generationTimeMs: Date.now() - start,
  };
}
