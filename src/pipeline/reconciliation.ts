import type { LlmClient, SourceExtraction, ReconciliationResult, PipelineOpts } from './types';
import { reconciliationResultSchema } from './types';
import { buildReconciliationSystemPrompt, buildReconciliationUserPrompt } from './prompts/reconciliation';

export interface ReconcileOpts extends Pick<PipelineOpts, 'onProgress'> {}

/**
 * Run Pass 2: cross-source reconciliation.
 * Single LLM call that merges all extraction results, detects contradictions,
 * maps people across sources, and identifies gaps.
 *
 * Decision points and stances are now part of each source's unified extraction,
 * so they are included inline in the reconciliation prompt automatically.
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
        content: buildReconciliationUserPrompt(extractions),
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
