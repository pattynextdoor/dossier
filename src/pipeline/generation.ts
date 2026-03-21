import type { LlmClient, ReconciliationResult, SourceExtraction, GeneratedBrief, PipelineOpts } from './types';
import { generatedBriefSchema } from './types';
import { buildGenerationSystemPrompt, buildGenerationUserPrompt } from './prompts/generation';

/**
 * Run Pass 3: brief generation.
 * Single LLM call that takes reconciled data and produces the brief
 * in both human-readable markdown and agent-optimized format.
 */
export async function generateBrief(
  reconciliation: ReconciliationResult,
  extractions: SourceExtraction[],
  llm: LlmClient,
  ticketTitle: string,
  opts?: Pick<PipelineOpts, 'onProgress'>,
): Promise<{ data: GeneratedBrief; tokenUsage: { input: number; output: number } }> {
  opts?.onProgress?.('generating');

  const result = await llm.complete({
    system: buildGenerationSystemPrompt(),
    messages: [
      {
        role: 'user',
        content: buildGenerationUserPrompt(reconciliation, extractions, ticketTitle),
      },
    ],
    schema: generatedBriefSchema,
    temperature: 0.4,
  });

  return {
    data: result.data,
    tokenUsage: result.tokenUsage,
  };
}
