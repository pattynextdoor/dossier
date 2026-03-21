import type { SourcePayload } from '@/types/sources';
import type { LlmClient, PipelineOpts, PipelineResult } from './types';
import { prepareForExtraction } from './preprocessor';
import { extractAll } from './extraction';
import { reconcile } from './reconciliation';
import { generateBrief } from './generation';

export type { PipelineResult, PipelineOpts } from './types';
export type { LlmClient } from './types';
export { createClaudeClient } from './llm';
export { prepareForExtraction } from './preprocessor';

/**
 * compileBrief -- top-level pipeline orchestrator.
 *
 * Takes source payloads from connectors and runs the full 3-pass
 * synthesis pipeline to produce a structured context brief.
 *
 * Flow: preprocess -> extract (parallel) -> reconcile -> generate
 *
 * Each pass tracks its own token usage independently. The `total` field
 * is the sum of all three passes.
 */
export async function compileBrief(
  payloads: SourcePayload[],
  llm: LlmClient,
  ticketTitle: string,
  opts?: PipelineOpts,
): Promise<PipelineResult> {
  if (payloads.length === 0) {
    throw new Error('No source payloads provided. At least one source is required.');
  }

  const start = Date.now();

  // Step 1: Preprocess -- dedup, sort, truncate, assemble prompt text
  opts?.onProgress?.('preprocessing');
  const prepared = prepareForExtraction(payloads, {
    tokenBudget: opts?.tokenBudget,
  });

  // Step 2: Pass 1 -- per-source extraction (parallel)
  // Each source gets its own LLM call; failures are gracefully degraded.
  const extractions = await extractAll(prepared, llm, ticketTitle, {
    onProgress: opts?.onProgress,
  });

  // Sum up all Pass 1 token usage across sources
  const pass1Tokens = extractions.reduce(
    (sum, e) => sum + e.tokenUsage.input + e.tokenUsage.output,
    0,
  );

  // Step 3: Pass 2 -- cross-source reconciliation
  // Merges extractions, detects contradictions, maps people, finds gaps.
  const reconciliation = await reconcile(extractions, llm, {
    onProgress: opts?.onProgress,
  });

  const pass2Tokens = reconciliation.tokenUsage.input + reconciliation.tokenUsage.output;

  // Step 4: Pass 3 -- brief generation
  // Produces both human-readable markdown and agent-optimized format.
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
