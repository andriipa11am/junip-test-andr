/** The only place that talks to a model. Any OpenAI-compatible chat-completions endpoint works; the vendor is configuration. */
import { modelFailed } from '../errors.ts';

export interface ToolCall {
  id: string;
  type: 'function';
  function: { name: string; arguments: string };
}

export type ModelMessage =
  | { role: 'system' | 'user'; content: string }
  | { role: 'assistant'; content: string | null; tool_calls?: ToolCall[] }
  | { role: 'tool'; tool_call_id: string; content: string };

export interface ToolDefinition {
  type: 'function';
  function: { name: string; description: string; parameters: Record<string, unknown> };
}

const TIMEOUT_MS = 30_000;

/** Keeps a tool call only if it has the shape the rest of the code relies on. Anything else is dropped here. */
function wellFormed(call: unknown): ToolCall[] {
  const candidate = call as { id?: unknown; function?: { name?: unknown; arguments?: unknown } } | null;
  if (typeof candidate?.id !== 'string' || typeof candidate.function?.name !== 'string') return [];
  const args = candidate.function.arguments;
  return [{ id: candidate.id, type: 'function', function: { name: candidate.function.name, arguments: typeof args === 'string' ? args : JSON.stringify(args ?? {}) } }];
}

export async function complete(messages: ModelMessage[], tools: ToolDefinition[]): Promise<{ content: string | null; tool_calls?: ToolCall[] }> {
  const baseUrl = (process.env.MODEL_BASE_URL ?? 'http://stub-model:9090/v1').replace(/\/$/, '');
  let response: Response;
  try {
    response = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${process.env.MODEL_API_KEY ?? ''}`,
      },
      body: JSON.stringify({ model: process.env.MODEL_NAME ?? 'stub', messages, tools }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (error) {
    throw modelFailed(`The model did not answer: ${error instanceof Error ? error.message : String(error)}`);
  }
  if (!response.ok) throw modelFailed(`The model answered ${response.status}.`);

  let data: { choices?: Array<{ message?: { content?: unknown; tool_calls?: unknown } }> };
  try {
    data = (await response.json()) as typeof data;
  } catch {
    throw modelFailed('The model sent something that is not JSON.');
  }
  const message = data?.choices?.[0]?.message;
  if (!message) throw modelFailed('The model sent no message.');
  return {
    content: typeof message.content === 'string' ? message.content : null,
    tool_calls: Array.isArray(message.tool_calls) ? message.tool_calls.flatMap(wellFormed) : undefined,
  };
}
