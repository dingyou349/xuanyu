import { apiOrigin, sendApiRequest } from '../platform/apiTransport';
import { newLocalId } from '../platform/localId';
import { canonicalTechniqueInput, TECHNIQUE_SCHEMA, validateTechniqueResult, type PilotTechnique, type TechniqueInput, type TechniqueResult } from './protocol';
import { readTechniqueProvider, techniqueProviderFingerprint } from './settings';

export async function runTechnique(technique: PilotTechnique, input: TechniqueInput, options: { signal?: AbortSignal } = {}): Promise<TechniqueResult> {
  if (options.signal?.aborted) throw Error('计算已取消');
  const identity = techniqueProviderFingerprint();
  const settings = readTechniqueProvider();
  if (settings.provider !== 'horosa-skill') throw Error('此请求未选择Horosa Skill计算来源');
  const native = typeof window !== 'undefined' && (window.__TAURI_INTERNALS__ || window.__TAURI__);
  const origin = settings.serviceOrigin || apiOrigin() || (native ? 'http://127.0.0.1:8092' : '');
  // JSON round trip freezes the actual transmitted input and excludes UI-only
  // undefined fields from request/response identity comparisons.
  const request = { schema: TECHNIQUE_SCHEMA, requestId: newLocalId(), technique, input: JSON.parse(JSON.stringify(input)) };
  const timeout = new AbortController();
  const cancel = () => timeout.abort(options.signal?.reason);
  options.signal?.addEventListener('abort', cancel, { once: true });
  const timer = setTimeout(() => timeout.abort('timeout'), 120_000);
  try {
    const response = await sendApiRequest(`${origin}/api/v1/techniques/run`, { method: 'POST', credentials: 'omit',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(request), signal: timeout.signal });
    const value = await response.json().catch(() => null);
    if (options.signal?.aborted || timeout.signal.aborted) throw Error('计算已取消或超时');
    if (identity !== techniqueProviderFingerprint()) throw Error('计算来源已改变，请重新排盘');
    if (!response.ok) throw Error(typeof value?.message === 'string' ? value.message : `技法服务不可用（HTTP ${response.status}）`);
    return validateTechniqueResult(value, request);
  } catch (error) {
    if (timeout.signal.aborted) throw Error(options.signal?.aborted ? '计算已取消' : '技法计算超时，请重试');
    throw error;
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener('abort', cancel);
  }
}

/** Every consumer reads the authoritative result; this never recomputes. */
export function projectTechniqueText(result: TechniqueResult, selectedTitles?: readonly string[]): string {
  const missing = result.export.missingSections;
  const body = selectedTitles
    ? result.export.sections.filter(section => selectedTitles.includes(section.title)).map(section => `[${section.title}]\n${section.body}`).join('\n\n')
    : result.export.text;
  return [body, ...(missing.length ? [`[未返回内容]\n${missing.join('、')}`] : []),
    ...(!result.complete && !missing.length ? ['[结果不完整]\n请核对计算来源和提示后重试。'] : [])].filter(Boolean).join('\n\n');
}

export function techniqueResultMatches(result: TechniqueResult, technique: PilotTechnique, input: TechniqueInput): boolean {
  return result.technique === technique && canonicalTechniqueInput(result.input) === canonicalTechniqueInput(input);
}
