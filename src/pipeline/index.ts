import type { SourcePayload } from '@/types/sources';
import type { LlmClient, PipelineOpts, PipelineResult } from './types';
import { prepareForExtraction } from './preprocessor';
import { extractAll } from './extraction';
import { extractAllDecisions } from './decision-extraction';
import { reconcile } from './reconciliation';
import { generateBrief } from './generation';

export type { PipelineResult, PipelineOpts, CachedExtractionEntry } from './types';
export type { LlmClient } from './types';
export { createClaudeClient } from './llm';
export { prepareForExtraction } from './preprocessor';

/**
 * compileBrief -- top-level pipeline orchestrator.
 *
 * Takes source payloads from connectors and runs the full synthesis
 * pipeline to produce a structured context brief.
 *
 * Flow: preprocess -> dual extract (fact + decision, parallel) -> reconcile -> generate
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
  const prepared = await prepareForExtraction(payloads, {
    tokenBudget: opts?.tokenBudget,
  });

  // Step 2: Pass 1 -- dual extraction (fact + decision, in parallel)
  // Fact extraction uses delta-aware caching; decision extraction runs fresh.
  const [extractResult, decisionExtractions] = await Promise.all([
    extractAll(prepared, llm, ticketTitle, {
      onProgress: opts?.onProgress,
      cachedExtractions: opts?.cachedExtractions,
    }),
    extractAllDecisions(prepared, llm, ticketTitle, {
      onProgress: opts?.onProgress,
    }),
  ]);

  // Notify caller about delta status
  if (opts?.onDelta) {
    opts.onDelta(extractResult.changed, extractResult.cached);
  }

  const extractions = extractResult.extractions;

  // Sum up all Pass 1 token usage across both extraction forks
  const pass1Tokens = [
    ...extractions.map(e => e.tokenUsage.input + e.tokenUsage.output),
    ...decisionExtractions.map(e => e.tokenUsage.input + e.tokenUsage.output),
  ].reduce((a, b) => a + b, 0);

  // Step 3: Pass 2 -- cross-source reconciliation (with decision data)
  const reconciliation = await reconcile(extractions, llm, {
    onProgress: opts?.onProgress,
    decisionExtractions,
  });

  const pass2Tokens = reconciliation.tokenUsage.input + reconciliation.tokenUsage.output;

  // Step 4: Pass 3 -- brief generation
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
