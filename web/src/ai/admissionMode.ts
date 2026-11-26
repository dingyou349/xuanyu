import { apiV2 } from '../api';

export interface AiAdmissionMode { mode:'legacy' | 'commerce'; paused:boolean }

/** Only an explicit, well-formed server response can enable an older AI path. */
export async function readAiAdmissionMode(signal?:AbortSignal):Promise<AiAdmissionMode> {
  const value = await apiV2<unknown>('/ai/mode', 'GET', undefined, signal);
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('AI 服务状态无效，请稍后重试');
  const candidate = value as Record<string, unknown>;
  if ((candidate.mode !== 'legacy' && candidate.mode !== 'commerce') || typeof candidate.paused !== 'boolean')
    throw new Error('AI 服务状态无效，请稍后重试');
  return {mode:candidate.mode,paused:candidate.paused};
}

export async function requireLegacyAiAdmission(signal?:AbortSignal):Promise<void> {
  const value = await readAiAdmissionMode(signal);
  if (signal?.aborted) throw new DOMException('请求已取消', 'AbortError');
  if (value.paused) throw new Error('平台 AI 当前暂停，请稍后重试');
  if (value.mode !== 'legacy') throw new Error('平台聊天与分析暂未接通，请稍后重试');
}
