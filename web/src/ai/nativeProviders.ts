import type { ChatSampling, CustomApiConfig } from '../aiModelService';
import { readModelEvents } from './modelSse';

export type NativeProvider = 'anthropic' | 'gemini';
type Message = { role: 'system' | 'user' | 'assistant'; content: string };

export function nativeProvider(config?: CustomApiConfig): NativeProvider | null {
  return config?.providerPreset === 'anthropic' || config?.providerPreset === 'gemini' ? config.providerPreset : null;
}

/** Build requests from explicit text messages; no native tool is enabled by this adapter. */
export function buildNativeRequest(config: CustomApiConfig, messages: Message[], extra: {
  headers: Record<string, string>; body: Record<string, unknown>;
}, sampling: ChatSampling | undefined, stream: boolean): { url: string; headers: Record<string, string>; body: Record<string, unknown> } {
  const provider = nativeProvider(config);
  if (!provider) throw new Error('原生接口类型无效');
  const endpoint = config.endpoint.trim().replace(/\/+$/, '');
  const model = config.model.trim().replace(/^models\//, '');
  if (!endpoint || !model) throw new Error('请填写接口地址和模型名称');
  if (Object.keys(extra.body).some(key => ['tools', 'tool_choice', 'toolConfig', 'tool_config'].includes(key)))
    throw new Error('当前原生接口尚未接入工具调用，请移除额外请求体中的工具配置');
  const system = messages.filter(message => message.role === 'system').map(message => message.content).join('\n\n');
  const conversation = messages.filter(message => message.role !== 'system').map(message => ({ role: message.role, content: message.content }));
  if (!conversation.some(message => message.role === 'user')) throw new Error('模型请求需要用户消息');
  const body = { ...extra.body };
  const stop = sampling?.stopSequences;
  const maxTokens = stream ? config.maxTokens : Math.min(config.maxTokens, 64);
  if (provider === 'anthropic') {
    // API version 2026-10-21 rejects sampling fields, including their defaults.
    for (const key of ['model', 'messages', 'system', 'max_tokens', 'stream', 'temperature', 'top_p', 'top_k', 'frequency_penalty', 'presence_penalty', 'response_format', 'stop_sequences']) delete body[key];
    return {
      url: `${endpoint.endsWith('/v1') ? endpoint : `${endpoint}/v1`}/messages`,
      headers: { ...extra.headers, 'Content-Type': 'application/json', ...(config.apiKey ? { Authorization: `Bearer ${config.apiKey.trim()}` } : {}),
        'anthropic-version': '2026-10-21', 'anthropic-dangerous-direct-browser-access': 'true' },
      body: { ...body, model, messages: conversation, ...(system ? { system } : {}), max_tokens: maxTokens, stream,
        ...(stop?.length ? { stop_sequences: stop } : {}) },
    };
  }
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/.test(model)) throw new Error('Gemini 模型名称格式无效');
  const previousGeneration = body.generationConfig;
  if (previousGeneration !== undefined && (!previousGeneration || typeof previousGeneration !== 'object' || Array.isArray(previousGeneration)))
    throw new Error('Gemini generationConfig 必须为对象');
  for (const key of ['model', 'messages', 'contents', 'systemInstruction', 'system_instruction', 'generationConfig', 'generation_config', 'stream']) delete body[key];
  const generation: Record<string, unknown> = { ...(previousGeneration as Record<string, unknown> | undefined),
    maxOutputTokens: maxTokens, temperature: sampling?.temperature ?? config.temperature };
  if (sampling?.topP != null) generation.topP = sampling.topP;
  if (stop?.length) generation.stopSequences = stop;
  if (sampling?.jsonOutput) generation.responseMimeType = 'application/json';
  return {
    url: `${endpoint}/models/${encodeURIComponent(model)}:${stream ? 'streamGenerateContent?alt=sse' : 'generateContent'}`,
    headers: { ...extra.headers, 'Content-Type': 'application/json', ...(config.apiKey ? { 'x-goog-api-key': config.apiKey.trim() } : {}) },
    body: { ...body, ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
      contents: conversation.map(message => ({ role: message.role === 'assistant' ? 'model' : 'user', parts: [{ text: message.content }] })), generationConfig: generation },
  };
}

export function nativeConnectionHasText(provider: NativeProvider, value: any): boolean {
  if (provider === 'anthropic') return value?.stop_reason === 'end_turn' && Array.isArray(value.content)
    && value.content.some((part: any) => part?.type === 'text' && typeof part.text === 'string' && part.text.trim());
  const candidate = value?.candidates?.[0];
  return candidate?.finishReason === 'STOP' && Array.isArray(candidate.content?.parts)
    && candidate.content.parts.some((part: any) => !part?.thought && typeof part?.text === 'string' && part.text.trim());
}

/** Read standard multiline SSE; a terminal status is required before text is complete. */
export async function readNativeStream(response: Response, provider: NativeProvider, onChunk: (text: string, reasoning: string) => void,
  abortIfNeeded: () => void, touch: () => void): Promise<string> {
  let result = '', terminal = false, stopReason = '';
  const emit = (text: unknown, reasoning: boolean) => {
    if (typeof text !== 'string' || !text) return;
    abortIfNeeded();
    if (!reasoning) {
      result += text;
      if (result.length > 2_000_000) throw new Error('模型输出超过本机处理上限，回答未完成');
    }
    onChunk(reasoning ? '' : text, reasoning ? text : '');
  };
  await readModelEvents(response, { abortIfNeeded, touch }, (raw, event) => {
    let item: any;
    try { item = JSON.parse(raw); } catch { throw new Error('模型返回了无效的流式数据，回答未完成'); }
    if (event === 'error' || item?.type === 'error' || item?.error) throw new Error('模型服务返回错误，回答未完成');
    if (provider === 'anthropic') {
      if (item?.type === 'content_block_start') {
        if (item.content_block?.type === 'tool_use') throw new Error('模型请求了尚未接入的工具，回答未完成');
        if (item.content_block?.type === 'text') emit(item.content_block.text, false);
        if (item.content_block?.type === 'thinking') emit(item.content_block.thinking, true);
      }
      if (item?.type === 'content_block_delta') {
        if (item.delta?.type === 'text_delta') emit(item.delta.text, false);
        if (item.delta?.type === 'thinking_delta') emit(item.delta.thinking, true);
      }
      if (item?.type === 'message_delta' && typeof item.delta?.stop_reason === 'string') stopReason = item.delta.stop_reason;
      if (item?.type === 'message_stop') terminal = true;
      return;
    }
    if (item?.promptFeedback?.blockReason) throw new Error('模型未接受本次输入，回答未完成');
    const candidate = item?.candidates?.[0];
    for (const part of Array.isArray(candidate?.content?.parts) ? candidate.content.parts : []) {
      if (part?.functionCall || part?.function_call) throw new Error('模型请求了尚未接入的工具，回答未完成');
      emit(part?.text, part?.thought === true);
    }
    if (typeof candidate?.finishReason === 'string' && candidate.finishReason !== 'FINISH_REASON_UNSPECIFIED') {
      stopReason = candidate.finishReason;
      terminal = true;
    }
  });
  if (!terminal || !stopReason) throw new Error('模型连接中断，请重试');
  if (stopReason === 'max_tokens' || stopReason === 'MAX_TOKENS') throw new Error('模型达到输出上限，回答未完成');
  if (!(provider === 'anthropic' ? ['end_turn', 'stop_sequence'].includes(stopReason) : stopReason === 'STOP'))
    throw new Error('模型未正常完成回答，请检查接口或重试');
  if (!result.trim()) throw new Error('模型没有返回正文，请检查接口后重试');
  return result;
}
