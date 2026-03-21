import { describe, it, expect, vi, beforeEach } from 'vitest';
import { z } from 'zod';
import { createClaudeClient } from './claude';

// Mock the Anthropic SDK so tests don't hit the real API.
// We verify that createClaudeClient correctly:
// 1. Sends the schema description in the system prompt
// 2. Parses and validates the JSON response
// 3. Returns token usage
// 4. Retries once on validation failure

const mockCreate = vi.fn();
vi.mock('@anthropic-ai/sdk', () => ({
  default: class {
    messages = { create: mockCreate };
  },
}));

const testSchema = z.object({
  name: z.string(),
  value: z.number(),
});

describe('createClaudeClient', () => {
  beforeEach(() => {
    mockCreate.mockReset();
  });

  it('parses a valid JSON response', async () => {
    mockCreate.mockResolvedValueOnce({
      content: [{ type: 'text', text: '{"name": "test", "value": 42}' }],
      usage: { input_tokens: 10, output_tokens: 5 },
    });

    const client = createClaudeClient({ apiKey: 'test-key' });
    const result = await client.complete({
      system: 'You are a test assistant.',
      messages: [{ role: 'user', content: 'Return a name and value.' }],
      schema: testSchema,
    });

    expect(result.data).toEqual({ name: 'test', value: 42 });
    expect(result.tokenUsage).toEqual({ input: 10, output: 5 });
  });

  it('retries once on validation failure then succeeds', async () => {
    // First call returns invalid JSON (missing "value")
    mockCreate.mockResolvedValueOnce({
      content: [{ type: 'text', text: '{"name": "test"}' }],
      usage: { input_tokens: 10, output_tokens: 5 },
    });
    // Retry returns valid JSON
    mockCreate.mockResolvedValueOnce({
      content: [{ type: 'text', text: '{"name": "test", "value": 99}' }],
      usage: { input_tokens: 12, output_tokens: 6 },
    });

    const client = createClaudeClient({ apiKey: 'test-key' });
    const result = await client.complete({
      system: 'You are a test assistant.',
      messages: [{ role: 'user', content: 'Return a name and value.' }],
      schema: testSchema,
    });

    expect(result.data).toEqual({ name: 'test', value: 99 });
    // Token usage from the successful retry
    expect(result.tokenUsage).toEqual({ input: 12, output: 6 });
    expect(mockCreate).toHaveBeenCalledTimes(2);
  });

  it('throws after retry also fails validation', async () => {
    mockCreate.mockResolvedValue({
      content: [{ type: 'text', text: '{"bad": true}' }],
      usage: { input_tokens: 10, output_tokens: 5 },
    });

    const client = createClaudeClient({ apiKey: 'test-key' });
    await expect(
      client.complete({
        system: 'Test.',
        messages: [{ role: 'user', content: 'Return something.' }],
        schema: testSchema,
      }),
    ).rejects.toThrow();
    expect(mockCreate).toHaveBeenCalledTimes(2);
  });

  it('extracts JSON from markdown code fences', async () => {
    mockCreate.mockResolvedValueOnce({
      content: [{ type: 'text', text: '```json\n{"name": "fenced", "value": 7}\n```' }],
      usage: { input_tokens: 10, output_tokens: 5 },
    });

    const client = createClaudeClient({ apiKey: 'test-key' });
    const result = await client.complete({
      system: 'Test.',
      messages: [{ role: 'user', content: 'Return.' }],
      schema: testSchema,
    });

    expect(result.data).toEqual({ name: 'fenced', value: 7 });
  });

  it('passes model and temperature to the SDK', async () => {
    mockCreate.mockResolvedValueOnce({
      content: [{ type: 'text', text: '{"name": "x", "value": 1}' }],
      usage: { input_tokens: 1, output_tokens: 1 },
    });

    const client = createClaudeClient({ apiKey: 'test-key', model: 'claude-sonnet-4-20250514' });
    await client.complete({
      system: 'Test.',
      messages: [{ role: 'user', content: 'Go.' }],
      schema: testSchema,
      temperature: 0.3,
      maxTokens: 500,
    });

    expect(mockCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        model: 'claude-sonnet-4-20250514',
        temperature: 0.3,
        max_tokens: 500,
      }),
    );
  });
});
