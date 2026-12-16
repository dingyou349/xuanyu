import { streamRemoteModel, type ChatSampling, type CustomApiConfig } from '../aiModelService';
import type { ModelRoute } from './modelRouting';
import { readModelEvents, type ModelStreamControls } from './modelSse';
import {
  invalidPiToolCall, MAX_PI_TOOL_ARGUMENTS, MAX_PI_TOOL_CALLS, modelRecord, parsePiModelEvent, parsePiToolArguments,
  PI_TOOL_CALL_ID, PI_TOOL_NAME, type PiModelMessage, type PiModelToolCall, type PiToolDefinition,
} from './piModelMessages';
import { buildPiNativeRequest, readPiNativeStream } from './piNativeProviders';

export type { PiModelMessage, PiModelToolCall, PiToolDefinition } from './piModelMessages';

interface PiModelStreamOptions {
  mode: 'custom' | 'server';
  serverModel?: string;
  customConfig?: CustomApiConfig;
  sampling?: ChatSampling;
  routeOverride?: ModelRoute;
  messages: PiModelMessage[];
  tools: PiToolDefinition[];
  signal: AbortSignal;
  onChunk: (text: string, reasoning?: string) => void;
  beforeDispatch?: () => void;
}

function openAiMessages(messages: PiModelMessage[], deepSeek = false) {
  return messages.map(message => {
    if (message.role === 'tool') return { role: 'tool', tool_call_id: message.callId, content: message.content };
    if (message.role === 'assistant') return {
      role: 'assistant', content: message.content,
      ...(deepSeek && message.reasoning ? { reasoning_content: message.reasoning } : {}),
      ...(message.toolCalls?.length ? { tool_calls: message.toolCalls.map(call => ({
        id: call.id, type: 'function', function: { name: call.name, arguments: JSON.stringify(call.arguments) },
      })) } : {}),
    };
    return { role: message.role, content: message.content };
  });
}

type PartialToolCall = { id: string; name: string; args: string };

function addToolDeltas(pending: Map<number, PartialToolCall>, value: unknown): void {
  if (!Array.isArray(value) || value.length > MAX_PI_TOOL_CALLS) throw invalidPiToolCall();
  for (const fragment of value) {
    const delta = modelRecord(fragment);
    const index = delta?.index;
    if (!delta || typeof index !== 'number' || !Number.isInteger(index) || index < 0 || index >= MAX_PI_TOOL_CALLS)
      throw invalidPiToolCall();
    const call = pending.get(index) ?? { id: '', name: '', args: '' };
    if (delta.type != null && delta.type !== 'function') throw invalidPiToolCall();
    const fn = modelRecord(delta.function);
    if (delta.function != null && !fn) throw invalidPiToolCall();
    const { id } = delta;
    const { name, arguments: args } = fn ?? {};
    if ((id != null && typeof id !== 'string') || (name != null && typeof name !== 'string') || (args != null && typeof args !== 'string'))
      throw invalidPiToolCall();
    // Some OpenAI-compatible providers resend the complete ID on later chunks.
    if (typeof id === 'string' && call.id !== id) call.id += id;
    if (typeof name === 'string') call.name += name;
    if (typeof args === 'string') call.args += args;
    if ((call.id && !PI_TOOL_CALL_ID.test(call.id)) || (call.name && !PI_TOOL_NAME.test(call.name)) || call.args.length > MAX_PI_TOOL_ARGUMENTS)
      throw invalidPiToolCall();
    pending.set(index, call);
  }
}

async function readOpenAiPiStream(response: Response, mode: PiModelStreamOptions['mode'], controls: ModelStreamControls,
  emit: (text: string, reasoning: string) => void): Promise<PiModelToolCall[]> {
  let done = false;
  let finish = '';
  const pending = new Map<number, PartialToolCall>();
  await readModelEvents(response, controls, (raw, event) => {
    if (event !== 'error' && raw.trim() === '[DONE]') {
      done = true;
      controls.markTerminal();
      return;
    }
    const item = parsePiModelEvent(raw, event);
    if (!Array.isArray(item.choices) || !item.choices.length) return;
    const choice = modelRecord(item.choices[0]);
    if (done || item.choices.length !== 1 || !choice || (choice.index != null && choice.index !== 0))
      throw new Error('模型返回了无效的流式数据，回答未完成');
    const delta = modelRecord(choice.delta);
    const content = typeof delta?.content === 'string' ? delta.content : '';
    const reasoning = typeof delta?.reasoning_content === 'string' ? delta.reasoning_content : typeof delta?.reasoning === 'string' ? delta.reasoning : '';
    const toolDeltas = delta?.tool_calls;
    const hasToolDeltas = Array.isArray(toolDeltas) ? toolDeltas.length > 0 : toolDeltas != null;
    if (delta?.function_call != null || (finish && (hasToolDeltas || content || reasoning))) throw invalidPiToolCall();
    if (hasToolDeltas) addToolDeltas(pending, toolDeltas);
    if (choice.finish_reason != null) {
      if (typeof choice.finish_reason !== 'string' || !choice.finish_reason || (finish && finish !== choice.finish_reason))
        throw new Error('模型返回了无效的结束状态，回答未完成');
      finish = choice.finish_reason;
    }
    emit(content, reasoning);
  });
  if (!done && (mode === 'server' || !finish)) throw new Error('模型连接中断，请重试');
  if (finish === 'length') throw new Error('模型达到输出上限，回答未完成');
  if (finish && finish !== 'stop' && finish !== 'tool_calls') throw new Error('模型未正常结束，回答未完成，请检查模型服务或重试');
  if ((finish === 'tool_calls') !== (pending.size > 0)) throw invalidPiToolCall();
  return Array.from({ length: pending.size }, (_, index) => {
    const call = pending.get(index);
    if (!call) throw invalidPiToolCall();
    return { id: call.id, name: call.name, arguments: parsePiToolArguments(call.args) };
  });
}

function validateCalls(calls: PiModelToolCall[], seen: Set<string>, names: Set<string>): void {
  if (calls.length > MAX_PI_TOOL_CALLS) throw invalidPiToolCall();
  for (const call of calls) {
    if (!PI_TOOL_CALL_ID.test(call.id) || seen.has(call.id) || !names.has(call.name)) throw invalidPiToolCall();
    seen.add(call.id);
  }
}

export async function streamPiModel(options: PiModelStreamOptions): Promise<{ text: string; toolCalls: PiModelToolCall[] }> {
  const { mode, serverModel, customConfig, sampling, routeOverride, messages, tools, signal, onChunk } = options;
  const names = new Set(tools.map(tool => tool.name));
  if (tools.length > MAX_PI_TOOL_CALLS || names.size !== tools.length || tools.some(tool => !PI_TOOL_NAME.test(tool.name)))
    throw new Error('模型工具配置无效');
  const wireTools = tools.map(({ name, description, parameters }) => ({ type: 'function', function: { name, description, parameters } }));
  const seen = new Set(messages.flatMap(message => message.role === 'assistant' ? (message.toolCalls ?? []).map(call => call.id) : []));
  return streamRemoteModel({ mode, serverModel, customConfig, sampling, routeOverride, task: 'final', signal,
    beforeDispatch: options.beforeDispatch }, {
    serverBody: { agent: 'pi-v1', messages: openAiMessages(messages, true), tools: wireTools },
    customBody: (body, config) => {
      for (const key of ['tools', 'tool_choice', 'parallel_tool_calls', 'functions', 'function_call', 'n']) delete body[key];
      return { ...body, messages: openAiMessages(messages, config.providerPreset === 'deepseek'), ...(wireTools.length ? { tools: wireTools } : {}) };
    },
    nativeRequest: (config, extra, effectiveSampling, upstreamMeta) =>
      buildPiNativeRequest(config, messages, tools, extra, effectiveSampling, upstreamMeta),
    read: async (response, provider, controls) => {
      let text = '';
      let outputLength = 0;
      const emit = (content: string, reasoning: string) => {
        if (!content && !reasoning) return;
        controls.abortIfNeeded();
        outputLength += content.length + reasoning.length;
        if (outputLength > 2_000_000) throw new Error('模型输出超过本机处理上限，回答未完成');
        text += content;
        onChunk(content, reasoning);
      };
      const toolCalls = provider ? await readPiNativeStream(response, provider, controls, emit) : await readOpenAiPiStream(response, mode, controls, emit);
      validateCalls(toolCalls, seen, names);
      if (!text.trim() && !toolCalls.length) throw new Error('模型没有返回正文，请检查模型服务后重试');
      return { text, toolCalls };
    },
  });
}
