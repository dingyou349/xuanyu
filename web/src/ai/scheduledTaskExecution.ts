import type { AiMode, ChatSampling, CustomApiConfig } from '../aiModelService';
import { streamAiText } from './piTextCompletion';
import type { AiStatus } from '../types';
import type { ModelRoute } from './modelRouting';
import { ScheduledExecutionError } from './scheduledTaskRunner';
import type { ScheduledTask } from './scheduledTaskStore';
import { scheduledQuestion } from './scheduledSky';
import { isLegacyCustomModelIdentity, LEGACY_TASK_MODEL_MESSAGE } from './taskModelIdentity';

interface Input {
  owner: string;
  mode: AiMode;
  custom: CustomApiConfig;
  providerId?: string;
  apiBase: string;
  status: AiStatus | null;
  route: ModelRoute;
  sampling: ChatSampling;
}
export interface ScheduledRuntime extends Input { mode: 'custom' | 'server'; identity: string; modelLabel: string }

/** Hash connection selection without copying credentials or URLs into task records. */
export async function buildScheduledRuntime(input: Input): Promise<ScheduledRuntime> {
  if (input.mode !== 'custom' && input.mode !== 'server') throw new ScheduledExecutionError('定时任务需要配置大模型。');
  if (input.mode === 'server' && (!input.owner.startsWith('account:') || input.status?.configured !== true))
    throw new ScheduledExecutionError('请登录并配置服务端模型。');
  let endpoint = '';
  if (input.mode === 'custom') {
    try {
      const url = new URL(input.custom.endpoint);
      if (!['http:', 'https:'].includes(url.protocol)) throw Error('invalid protocol');
      endpoint = url.href.replace(/\/+$/, '');
    } catch { throw new ScheduledExecutionError('请先配置有效的模型服务地址。'); }
    if (!(input.route.model || input.custom.model).trim()) throw new ScheduledExecutionError('请先配置模型名称。');
  }
  if (!globalThis.crypto?.subtle) throw new ScheduledExecutionError('当前环境无法安全保存模型快照。');
  const modelLabel = input.mode === 'custom' ? input.route.model || input.custom.model : input.status?.model || '服务端模型';
  const selected: unknown[] = input.mode === 'custom'
    ? [input.owner, input.mode, endpoint, modelLabel, input.route.temperature ?? null, input.route.maxTokens ?? null,
      input.custom.temperature, input.custom.maxTokens, input.sampling.temperature, input.sampling.topP]
    : [input.owner, input.mode, input.apiBase, modelLabel, input.sampling.temperature, input.sampling.topP];
  if (input.mode === 'custom') selected.push('request-settings-v2', input.custom.providerPreset,
    input.custom.extraHeadersJson ?? '', input.custom.extraBodyJson ?? '', input.custom.requestTimeoutMs ?? null,
    input.custom.streamStallMs ?? null, input.custom.streamMaxMs ?? null, input.route.thinkingLevel ?? null,
    input.sampling.thinkingLevel ?? 'default', input.sampling.stopSequences ?? [], input.sampling.frequencyPenalty ?? null,
    input.sampling.presencePenalty ?? null, input.sampling.jsonOutput ?? false);
  if (input.mode === 'custom' && input.providerId) selected.push('provider', input.providerId);
  const bytes = new TextEncoder().encode(JSON.stringify(selected));
  const hash = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  const digest = [...new Uint8Array(hash)].map(value => value.toString(16).padStart(2, '0')).join('');
  const identity = input.mode === 'custom' ? `v2:${digest}` : digest;
  return { ...input, mode: input.mode, identity, modelLabel };
}

export async function executeScheduledPrompt(task: ScheduledTask, runtime: ScheduledRuntime, signal: AbortSignal,
  send: typeof streamAiText = streamAiText,
  acquireAccessToken?: (signal?: AbortSignal) => Promise<string>, question?: string, sourceAttached = false): Promise<string> {
  if (task.owner !== runtime.owner) throw new ScheduledExecutionError('账号已变化，任务未发送。');
  if (task.kind === 'zeri-reminder') throw new ScheduledExecutionError('择日提醒应在本机运行。');
  if (Boolean(task.sourceKey) !== sourceAttached) throw new ScheduledExecutionError('定时任务选定的档案未能加载。');
  if (isLegacyCustomModelIdentity(task.mode, task.modelIdentity)) throw new ScheduledExecutionError(LEGACY_TASK_MODEL_MESSAGE);
  if (task.mode !== runtime.mode || task.modelIdentity !== runtime.identity) throw new ScheduledExecutionError('模型配置已变化，请重新创建定时任务。');
  if (signal.aborted) throw new DOMException('已中断', 'AbortError');
  const text = await send({ mode: runtime.mode, customConfig: runtime.mode === 'custom' ? runtime.custom : undefined,
    task: 'final', routeOverride: runtime.route, sampling: runtime.sampling, signal, acquireAccessToken, onChunk: () => {},
    messages: [
      { role: 'system', content: sourceAttached
        ? '这是用户明确设置的定时问题，附带的盘面属于用户选定的档案；没有附带其他资料、记忆或对话历史。请仅使用提供的信息，缺少事实时明确说明，不要虚构。'
        : '这是用户明确设置的定时问题。没有附带命盘、个人资料、记忆或对话历史；请仅使用问题中给出的信息，缺少事实时明确说明，不要虚构。' },
      { role: 'user', content: question ?? scheduledQuestion(task.kind || 'custom-prompt', task.prompt, new Date()) },
    ],
  });
  if (signal.aborted) throw new DOMException('已中断', 'AbortError');
  return text.slice(0, 24000);
}
