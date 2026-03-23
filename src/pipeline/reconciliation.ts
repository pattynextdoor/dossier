import type { LlmClient, SourceExtraction, SourceDecisionExtraction, ReconciliationResult, PipelineOpts } from './types';
import { reconciliationResultSchema } from './types';
import { buildReconciliationSystemPrompt, buildReconciliationUserPrompt } from './prompts/reconciliation';

export interface ReconcileOpts extends Pick<PipelineOpts, 'onProgress'> {
  decisionExtractions?: SourceDecisionExtraction[];
}

/**
 * Run Pass 2: cross-source reconciliation.
 * Single LLM call that merges all extraction results, detects contradictions,
 * maps people across sources, and identifies gaps.
 *
 * When decision extractions are provided, the prompt also includes per-source
 * decision points and stances so the LLM can build decision evolution histories
 * and merge stances into reconciled person profiles.
 */
export async function reconcile(
  extractions: SourceExtraction[],
  llm: LlmClient,
  opts?: ReconcileOpts,
): Promise<{ data: ReconciliationResult; tokenUsage: { input: number; output: number } }> {
  opts?.onProgress?.('reconciling');

  const result = await llm.complete({
    system: buildReconciliationSystemPrompt(),
    messages: [
      {
        role: 'user',
        content: buildReconciliationUserPrompt(extractions, opts?.decisionExtractions),
      },
    ],
    schema: reconciliationResultSchema,
    temperature: 0.2,
  });

  return {
    data: result.data,
    tokenUsage: result.tokenUsage,
  };
}
