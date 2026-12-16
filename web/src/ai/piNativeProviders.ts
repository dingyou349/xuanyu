import type { ChatSampling, CustomApiConfig } from '../aiModelService';
import { createAiWorkspaceId } from './aiWorkspaceStore';
import { readModelEvents, type ModelStreamControls } from './modelSse';
import { buildNativeRequest, type NativeProvider } from './nativeProviders';
import {
  invalidPiToolCall, MAX_PI_TOOL_ARGUMENTS, MAX_PI_TOOL_CALLS, modelRecord, parsePiModelEvent, parsePiToolArguments,
  type PiModelMessage, type PiModelToolCall, type PiToolDefinition,
} from './piModelMessages';

type ToolResult = Extract<PiModelMessage, { role: 'tool' }>;
type ModelText = Exclude<PiModelMessage, ToolResult>;
type AnthropicTool = { type: 'tool_use'; id: string; name: string; input: Record<string, unknown> };
type AnthropicBlock = AnthropicTool | { type: 'text'; text: string } |
  { type: 'thinking'; thinking: string; signature: string } | { type: 'redacted_thinking'; data: string };
type NativePart = Record<string, unknown>;
type Emit = (text: string, reasoning: string) => void;

// Provider signatures and block order only belong to this live conversation.
const anthropicBlocks = new WeakMap<PiModelToolCall, AnthropicBlock[]>();
const geminiParts = new WeakMap<PiModelToolCall, NativePart[]>();
const geminiGeneratedIds = new WeakSet<PiModelToolCall>();

function groupNativeMessages(messages: PiModelMessage[]): Array<ModelText | ToolResult[]> {
  const grouped: Array<ModelText | ToolResult[]> = [];
  for (const message of messages) {
    if (message.role === 'system') continue;
    if (message.role === 'tool') {
      const last = grouped.at(-1);
      if (Array.isArray(last)) last.push(message);
      else grouped.push([message]);
    } else grouped.push(message);
  }
  return grouped;
}

function encodeAnthropicTurn(message: ModelText | ToolResult[]) {
  if (Array.isArray(message)) return {
    role: 'user', content: message.map(result => ({
      type: 'tool_result', tool_use_id: result.callId, content: result.content, ...(result.isError ? { is_error: true } : {}),
    })),
  };
  if (message.role !== 'assistant' || !message.toolCalls?.length) return { role: message.role, content: message.content };
  const content = anthropicBlocks.get(message.toolCalls[0]) ?? [
    ...(message.content ? [{ type: 'text', text: message.content }] : []),
    ...message.toolCalls.map(call => ({ type: 'tool_use', id: call.id, name: call.name, input: call.arguments })),
  ];
  return { role: 'assistant', content };
}

function encodeGeminiTurns(messages: Array<ModelText | ToolResult[]>) {
  const generatedIds = new Set<string>();
  return messages.map(message => {
    if (Array.isArray(message)) return {
      role: 'user', parts: message.map(result => ({ functionResponse: {
        ...(!generatedIds.has(result.callId) ? { id: result.callId } : {}), name: result.name,
        response: result.isError ? { error: result.content } : { output: result.content },
      } })),
    };
    if (message.role !== 'assistant') return { role: 'user', parts: [{ text: message.content }] };
    if (!message.toolCalls?.length) return { role: 'model', parts: [{ text: message.content }] };
    for (const call of message.toolCalls) if (geminiGeneratedIds.has(call)) generatedIds.add(call.id);
    const parts = geminiParts.get(message.toolCalls[0]) ?? [
      ...(message.content ? [{ text: message.content }] : []),
      ...message.toolCalls.map(call => ({
        functionCall: { ...(!generatedIds.has(call.id) ? { id: call.id } : {}), name: call.name, args: call.arguments },
        ...(call.thoughtSignature ? { thoughtSignature: call.thoughtSignature } : {}),
      })),
    ];
    return { role: 'model', parts };
  });
}

export function buildPiNativeRequest(config: CustomApiConfig, messages: PiModelMessage[], tools: PiToolDefinition[],
  extra: Parameters<typeof buildNativeRequest>[2], sampling: ChatSampling,
  upstreamMeta?: Parameters<typeof buildNativeRequest>[5]): ReturnType<typeof buildNativeRequest> {
  const request = buildNativeRequest(config, messages.filter(message => message.role !== 'tool'), extra, sampling, true, upstreamMeta);
  const conversation = groupNativeMessages(messages);
  if (config.providerPreset === 'anthropic') {
    request.body.messages = conversation.map(encodeAnthropicTurn);
    if (tools.length) request.body.tools = tools.map(tool => ({ name: tool.name, description: tool.description, input_schema: tool.parameters }));
  } else {
    request.body.contents = encodeGeminiTurns(conversation);
    const generation = modelRecord(request.body.generationConfig);
    if (generation) delete generation.candidateCount;
    if (tools.length) request.body.tools = [{ functionDeclarations: tools.map(tool => ({
      name: tool.name, description: tool.description, parametersJsonSchema: tool.parameters,
    })) }];
  }
  return request;
}

const textOf = (value: unknown) => typeof value === 'string' ? value : '';

function anthropicBlock(value: unknown): AnthropicBlock | undefined {
  const block = modelRecord(value);
  switch (block?.type) {
    case 'text': return { type: 'text', text: textOf(block.text) };
    case 'thinking': return { type: 'thinking', thinking: textOf(block.thinking), signature: textOf(block.signature) };
    case 'redacted_thinking': return { type: 'redacted_thinking', data: textOf(block.data) };
    case 'tool_use': {
      const input = modelRecord(block.input);
      if (!input || JSON.stringify(input).length > MAX_PI_TOOL_ARGUMENTS) throw invalidPiToolCall();
      return { type: 'tool_use', id: textOf(block.id), name: textOf(block.name), input };
    }
  }
}

async function readAnthropicTools(response: Response, controls: ModelStreamControls, emit: Emit): Promise<PiModelToolCall[]> {
  const blocks = new Map<number, AnthropicBlock>();
  const open = new Set<number>();
  const jsonByBlock = new Map<number, string>();
  let terminal = false;
  let reason = '';
  await readModelEvents(response, controls, (raw, event) => {
    const item = parsePiModelEvent(raw, event);
    const index = typeof item.index === 'number' && Number.isInteger(item.index) && item.index >= 0 && item.index < 2_048 ? item.index : -1;
    if (terminal && item.type !== 'ping') throw new Error('模型返回了无效的流式数据，回答未完成');
    if (item.type === 'content_block_start') {
      const block = anthropicBlock(item.content_block);
      if (!block) return;
      if (index < 0 || blocks.has(index) || reason) throw invalidPiToolCall();
      blocks.set(index, block);
      open.add(index);
      if (block.type === 'text') emit(block.text, '');
      if (block.type === 'thinking') emit('', block.thinking);
    }
    if (item.type === 'content_block_delta') {
      const delta = modelRecord(item.delta);
      const block = blocks.get(index);
      if (reason || (block && !open.has(index))) throw invalidPiToolCall();
      if (delta?.type === 'input_json_delta') {
        if (block?.type !== 'tool_use' || typeof delta.partial_json !== 'string') throw invalidPiToolCall();
        const json = (jsonByBlock.get(index) ?? '') + delta.partial_json;
        if (json.length > MAX_PI_TOOL_ARGUMENTS) throw invalidPiToolCall();
        jsonByBlock.set(index, json);
      } else if (delta?.type === 'text_delta') {
        const text = textOf(delta.text);
        if (block?.type === 'text') block.text += text;
        emit(text, '');
      } else if (delta?.type === 'thinking_delta') {
        const thinking = textOf(delta.thinking);
        if (block?.type === 'thinking') block.thinking += thinking;
        emit('', thinking);
      } else if (delta?.type === 'signature_delta') {
        if (block?.type !== 'thinking' || typeof delta.signature !== 'string') throw invalidPiToolCall();
        block.signature += delta.signature;
        if (block.signature.length > 2_000_000) throw invalidPiToolCall();
      }
    }
    if (item.type === 'content_block_stop' && blocks.has(index)) {
      if (!open.delete(index)) throw invalidPiToolCall();
      const json = jsonByBlock.get(index);
      const block = blocks.get(index);
      if (json && block?.type === 'tool_use') {
        if (Object.keys(block.input).length) throw invalidPiToolCall();
        block.input = parsePiToolArguments(json);
      }
    }
    if (item.type === 'message_delta') {
      const stop = modelRecord(item.delta)?.stop_reason;
      if (typeof stop === 'string') {
        if (reason && reason !== stop) throw invalidPiToolCall();
        reason = stop;
      }
    }
    if (item.type === 'message_stop') terminal = true;
  });
  if (!terminal || !reason) throw new Error('模型连接中断，请重试');
  if (reason === 'max_tokens') throw new Error('模型达到输出上限，回答未完成');
  if (!['end_turn', 'stop_sequence', 'tool_use'].includes(reason)) throw new Error('模型未正常完成回答，请检查模型服务或重试');
  const content = [...blocks.entries()].sort(([left], [right]) => left - right).map(([, block]) => block);
  const calls = content.filter(block => block.type === 'tool_use').map(block => ({ id: block.id, name: block.name, arguments: block.input }));
  if ((reason === 'tool_use') !== (calls.length > 0)) throw invalidPiToolCall();
  if (calls.length) {
    if (open.size || content.some(block => (block.type === 'thinking' && !block.signature) || (block.type === 'redacted_thinking' && !block.data)))
      throw invalidPiToolCall();
    anthropicBlocks.set(calls[0], content);
  }
  return calls;
}

async function readGeminiTools(response: Response, controls: ModelStreamControls, emit: Emit): Promise<PiModelToolCall[]> {
  const parts: NativePart[] = [];
  const calls: PiModelToolCall[] = [];
  let reason = '';
  await readModelEvents(response, controls, (raw, event) => {
    const item = parsePiModelEvent(raw, event);
    if (modelRecord(item.promptFeedback)?.blockReason) throw new Error('模型未接受本次输入，回答未完成');
    if (!Array.isArray(item.candidates) || !item.candidates.length) return;
    const candidate = modelRecord(item.candidates[0]);
    if (!candidate || item.candidates.length !== 1 || (candidate.index != null && candidate.index !== 0))
      throw new Error('模型返回了无效的流式数据，回答未完成');
    const content = modelRecord(candidate.content)?.parts;
    if (content != null && !Array.isArray(content)) throw invalidPiToolCall();
    for (const value of Array.isArray(content) ? content : []) {
      const part = modelRecord(value);
      if (!part || reason) throw invalidPiToolCall();
      const thought = part.thought === true;
      const signature = part.thoughtSignature ?? part.thought_signature;
      if (signature != null && typeof signature !== 'string') throw invalidPiToolCall();
      if ('functionCall' in part || 'function_call' in part) {
        const fn = modelRecord(part.functionCall ?? part.function_call);
        if (!fn || fn.willContinue || fn.will_continue || fn.partialArgs || fn.partial_args || calls.length >= MAX_PI_TOOL_CALLS)
          throw invalidPiToolCall();
        const args = fn.args === undefined ? {} : modelRecord(fn.args);
        if (!args || JSON.stringify(args).length > MAX_PI_TOOL_ARGUMENTS || (fn.id != null && typeof fn.id !== 'string'))
          throw invalidPiToolCall();
        const providerId = textOf(fn.id);
        const id = providerId || createAiWorkspaceId('gemini-call');
        const call = { id, name: textOf(fn.name), arguments: args, ...(signature ? { thoughtSignature: signature } : {}) };
        if (!providerId) geminiGeneratedIds.add(call);
        calls.push(call);
        parts.push({ functionCall: { ...(providerId ? { id: providerId } : {}), name: call.name, ...(fn.args !== undefined ? { args } : {}) },
          ...(signature ? { thoughtSignature: signature } : {}) });
      } else if (typeof part.text === 'string' || signature) {
        const text = textOf(part.text);
        parts.push({ ...(typeof part.text === 'string' ? { text } : {}), ...(thought ? { thought: true } : {}), ...(signature ? { thoughtSignature: signature } : {}) });
        emit(thought ? '' : text, thought ? text : '');
      }
    }
    if (typeof candidate.finishReason === 'string' && candidate.finishReason !== 'FINISH_REASON_UNSPECIFIED') {
      if (reason && reason !== candidate.finishReason) throw invalidPiToolCall();
      reason = candidate.finishReason;
    }
  });
  if (!reason) throw new Error('模型连接中断，请重试');
  if (reason === 'MAX_TOKENS') throw new Error('模型达到输出上限，回答未完成');
  if (reason !== 'STOP') throw new Error('模型未正常完成回答，请检查模型服务或重试');
  if (calls.length) geminiParts.set(calls[0], parts);
  return calls;
}

export function readPiNativeStream(response: Response, provider: NativeProvider, controls: ModelStreamControls, emit: Emit): Promise<PiModelToolCall[]> {
  return provider === 'anthropic' ? readAnthropicTools(response, controls, emit) : readGeminiTools(response, controls, emit);
}
