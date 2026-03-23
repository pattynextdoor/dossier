import Anthropic from '@anthropic-ai/sdk';
import { z } from 'zod';
import type { LlmClient, LlmRequest, LlmResult } from './types';

export interface ClaudeClientOpts {
  apiKey: string;
  model?: string;
}

const DEFAULT_MODEL = 'claude-sonnet-4-20250514';
export const HAIKU_MODEL = 'claude-haiku-4-5-20251001';
const DEFAULT_MAX_TOKENS = 8192;

/**
 * Extracts JSON from a response string that may be wrapped in markdown
 * code fences (```json ... ```).
 */
function extractJson(text: string): string {
  const fenceMatch = text.match(/```(?:json)?\s*\n?([\s\S]*?)\n?\s*```/);
  return fenceMatch ? fenceMatch[1].trim() : text.trim();
}

/**
 * Converts a Zod schema to a JSON Schema description for the system prompt.
 * Uses Zod v4's built-in toJSONSchema() to produce a clean, standard
 * JSON Schema that LLMs can understand and follow.
 */
function schemaToPromptDescription(schema: z.ZodType): string {
  try {
    const jsonSchema = z.toJSONSchema(schema);
    return JSON.stringify(jsonSchema, null, 2);
  } catch {
    return String(schema.description ?? 'structured JSON object');
  }
}

/**
 * Creates an LlmClient backed by the Anthropic Claude API.
 *
 * Design: Uses JSON mode (schema in system prompt) rather than tool_use,
 * with one automatic retry on validation failure. The retry appends the
 * validation error so the model can self-correct.
 */
export function createClaudeClient(opts: ClaudeClientOpts): LlmClient {
  const anthropic = new Anthropic({ apiKey: opts.apiKey, dangerouslyAllowBrowser: true });
  const model = opts.model ?? DEFAULT_MODEL;

  return {
    async complete<T>(request: LlmRequest<T>): Promise<LlmResult<T>> {
      const systemPrompt = [
        request.system,
        '',
        'IMPORTANT: Respond with ONLY valid JSON. No markdown, no explanation, no wrapping.',
        'The JSON must conform to this schema:',
        schemaToPromptDescription(request.schema),
      ].join('\n');

      const makeCall = async (messages: Anthropic.MessageParam[]) => {
        const response = await anthropic.messages.create({
          model,
          max_tokens: request.maxTokens ?? DEFAULT_MAX_TOKENS,
          temperature: request.temperature,
          system: systemPrompt,
          messages,
        });

        if (response.stop_reason === 'max_tokens') {
          throw new Error(
            'LLM response truncated (hit max_tokens). The output JSON was cut off before completion.',
          );
        }

        const textBlock = response.content.find((b) => b.type === 'text');
        const rawText = textBlock && 'text' in textBlock ? textBlock.text : '';
        const jsonStr = extractJson(rawText);
        const parsed = JSON.parse(jsonStr);
        const validated = request.schema.parse(parsed);

        return {
          data: validated as T,
          tokenUsage: {
            input: response.usage.input_tokens,
            output: response.usage.output_tokens,
          },
        };
      };

      const messages: Anthropic.MessageParam[] = request.messages.map((m) => ({
        role: m.role,
        content: m.content,
      }));

      try {
        return await makeCall(messages);
      } catch (firstError) {
        // Retry once with the error appended so the LLM can self-correct
        const retryMessages: Anthropic.MessageParam[] = [
          ...messages,
          {
            role: 'assistant',
            content: 'I will fix the JSON.',
          },
          {
            role: 'user',
            content: `Your previous response failed validation: ${firstError instanceof Error ? firstError.message : String(firstError)}. Please return corrected JSON.`,
          },
        ];

        return await makeCall(retryMessages);
      }
    },
  };
}
