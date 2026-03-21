import type { LlmClient, SourceExtraction, ReconciliationResult, PipelineOpts } from './types';
import { reconciliationResultSchema } from './types';
import { buildReconciliationSystemPrompt, buildReconciliationUserPrompt } from './prompts/reconciliation';

/**
 * Run Pass 2: cross-source reconciliation.
 * Single LLM call that merges all extraction results, detects contradictions,
 * maps people across sources, and identifies gaps.
 */
export async function reconcile(
  extractions: SourceExtraction[],
  llm: LlmClient,
  opts?: Pick<PipelineOpts, 'onProgress'>,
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
