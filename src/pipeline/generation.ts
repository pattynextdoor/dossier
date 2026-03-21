import type { LlmClient, ReconciliationResult, SourceExtraction, StructuredBrief, PipelineOpts } from './types';
import { structuredBriefSchema } from './types';
import { buildGenerationSystemPrompt, buildGenerationUserPrompt } from './prompts/generation';

/**
 * Run Pass 3: brief generation.
 * Single LLM call that takes reconciled data and produces the brief
 * as a StructuredBrief JSON object with typed sections.
 */
export async function generateBrief(
  reconciliation: ReconciliationResult,
  extractions: SourceExtraction[],
  llm: LlmClient,
  ticketTitle: string,
  opts?: Pick<PipelineOpts, 'onProgress'>,
): Promise<{ data: StructuredBrief; tokenUsage: { input: number; output: number } }> {
  opts?.onProgress?.('generating');

  const result = await llm.complete({
    system: buildGenerationSystemPrompt(),
    messages: [
      {
        role: 'user',
        content: buildGenerationUserPrompt(reconciliation, extractions, ticketTitle),
      },
    ],
    schema: structuredBriefSchema,
    temperature: 0.4,
  });

  return {
    data: result.data,
    tokenUsage: result.tokenUsage,
  };
}
