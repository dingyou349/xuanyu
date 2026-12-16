import { api, applicationApiBase, currentChatAccessToken, getSession, isSessionCurrent } from '../api';
import { customFinalRoute, getStoredAiMode, loadCustomApiProfiles, resolveCustomApiSelection, resolveDefaultAiMode } from '../aiModelService';
import { streamAiText } from './piTextCompletion';
import type { AiStatus, Session } from '../types';
import { loadAdvancedSettings } from './aiWorkspaceStore';
import { readModelRouting } from './modelRouting';
import { buildScheduledRuntime, executeScheduledPrompt } from './scheduledTaskExecution';
import { ScheduledExecutionError } from './scheduledTaskRunner';
import type { ScheduledTask } from './scheduledTaskStore';
import { scheduledQuestion } from './scheduledSky';
import { zeriReminderResult } from './scheduledZeri';
import { loadScheduledSource, prepareScheduledSourceContext } from './scheduledSource';
import { scheduledOwner } from './scheduledOwner';

export { scheduledOwner };
function checkOwner(owner: string, generation: number, signal?: AbortSignal) {
  if (signal?.aborted || !isSessionCurrent(generation) || scheduledOwner(getSession()) !== owner)
    throw new DOMException('会话已变化', 'AbortError');
}

export async function loadCurrentScheduledRuntime(owner: string, generation: number, signal?: AbortSignal) {
  checkOwner(owner, generation, signal);
  const mode = getStoredAiMode(resolveDefaultAiMode(Boolean(getSession()))), routing = readModelRouting();
  const { state: providers } = loadCustomApiProfiles();
  const custom = resolveCustomApiSelection(providers);
  if (!routing.valid) throw new ScheduledExecutionError('模型方案数据损坏，请检查本机存储。');
  const advanced = loadAdvancedSettings();
  let status: AiStatus | null = null;
  if (mode === 'server') {
    if (!getSession()) {
      throw new ScheduledExecutionError('请先登录后再使用服务端模型。');
    }
    try { status = await api<AiStatus>('/ai/status'); }
    catch { checkOwner(owner, generation, signal); throw new ScheduledExecutionError('无法读取服务端模型状态，请检查登录和网络。'); }
  }
  checkOwner(owner, generation, signal);
  const runtime = await buildScheduledRuntime({ owner, mode, custom, apiBase: applicationApiBase, status,
    providerId: providers.selection?.legacyFinal ? undefined : providers.selection?.providerId,
    route: customFinalRoute(routing.state.routes.final, providers.selection), sampling: { temperature: advanced.temperature, topP: advanced.topP,
      thinkingLevel: advanced.thinkingLevel, stopSequences: advanced.stopSequences.split(/\r?\n/).map(value => value.trim()).filter(Boolean),
      frequencyPenalty: advanced.frequencyPenalty, presencePenalty: advanced.presencePenalty, jsonOutput: advanced.jsonOutput } });
  checkOwner(owner, generation, signal);
  return runtime;
}

export async function executeCurrentScheduledTask(task: ScheduledTask, generation: number, signal: AbortSignal,
  send: typeof streamAiText = streamAiText): Promise<string | { text: string; question: string }> {
  if (task.kind === 'zeri-reminder') {
    checkOwner(task.owner, generation, signal);
    try { return zeriReminderResult(new Date(), task.daysAhead || 7); }
    catch { throw new ScheduledExecutionError('择日方案读取失败，请检查本机方案数据。'); }
  }
  checkOwner(task.owner, generation, signal);
  let question = scheduledQuestion(task.kind || 'custom-prompt', task.prompt, new Date(), Boolean(task.sourceKey));
  if (task.sourceKey) {
    try {
      const source = await loadScheduledSource(task.sourceKey);
      checkOwner(task.owner, generation, signal);
      question += `\n\n${await prepareScheduledSourceContext(source, task.techniqueKeys || [], signal)}`;
    } catch (error) {
      checkOwner(task.owner, generation, signal);
      throw error;
    }
  }
  checkOwner(task.owner, generation, signal);
  const runtime = await loadCurrentScheduledRuntime(task.owner, generation, signal);
  checkOwner(task.owner, generation, signal);
  const text = await executeScheduledPrompt(task, runtime, signal, send, async requestSignal => {
    checkOwner(task.owner, generation, requestSignal);
    const token = await currentChatAccessToken(requestSignal);
    checkOwner(task.owner, generation, requestSignal);
    return token;
  }, question, Boolean(task.sourceKey));
  checkOwner(task.owner, generation, signal);
  return { text, question };
}
