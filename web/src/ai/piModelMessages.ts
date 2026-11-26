export interface PiToolDefinition {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}

export interface PiModelToolCall {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
  thoughtSignature?: string;
}

export type PiModelMessage =
  | { role: 'system' | 'user'; content: string }
  | { role: 'assistant'; content: string; toolCalls?: PiModelToolCall[]; reasoning?: string }
  | { role: 'tool'; content: string; callId: string; name: string; isError?: boolean };

export const MAX_PI_TOOL_CALLS = 12;
export const MAX_PI_TOOL_ARGUMENTS = 32_768;
export const PI_TOOL_NAME = /^[A-Za-z0-9_-]{1,64}$/;
export const PI_TOOL_CALL_ID = /^[A-Za-z0-9_-]{1,128}$/;

export function modelRecord(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
}

export function invalidPiToolCall(): Error {
  return new Error('模型返回了无效或不完整的工具调用');
}

export function parsePiToolArguments(input: string): Record<string, unknown> {
  if (input.length > MAX_PI_TOOL_ARGUMENTS) throw invalidPiToolCall();
  let value: unknown;
  try { value = JSON.parse(input); } catch { throw invalidPiToolCall(); }
  const args = modelRecord(value);
  if (!args) throw invalidPiToolCall();
  return args;
}

export function parsePiModelEvent(raw: string, event: string): Record<string, unknown> {
  let value: Record<string, unknown> | undefined;
  try { value = modelRecord(JSON.parse(raw)); } catch { /* Report a safe message below. */ }
  if (event === 'error' || value?.error || value?.type === 'error') {
    const detail = modelRecord(value?.error)?.message;
    throw new Error(typeof detail === 'string' ? detail : '模型服务未能完成请求，请稍后重试');
  }
  if (!value) throw new Error('模型返回了无效的流式数据，回答未完成');
  return value;
}
