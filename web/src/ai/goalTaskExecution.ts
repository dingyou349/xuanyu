import { currentChatAccessToken, getSession, isSessionCurrent } from '../api';
import { streamAiText } from './piTextCompletion';
import type { Chart } from '../types';
import { buildScheduledSourceContext, loadScheduledSource } from './scheduledSource';
import type { ScheduledRuntime } from './scheduledTaskExecution';
import { ScheduledExecutionError } from './scheduledTaskRunner';
import { loadCurrentScheduledRuntime, scheduledOwner } from './scheduledTaskRuntime';
import { GoalExecutionError } from './goalTaskRunner';
import type { GoalTask, GoalVerdict } from './goalTaskStore';
import { isLegacyCustomModelIdentity, LEGACY_TASK_MODEL_MESSAGE } from './taskModelIdentity';

export interface GoalExecutionDependencies {
  isCurrent: () => boolean;
  loadRuntime: (signal: AbortSignal) => Promise<ScheduledRuntime>;
  readSource: (key: string) => Promise<Chart>;
  acquireAccessToken: (signal?: AbortSignal) => Promise<string>;
  send: typeof streamAiText;
}

function check(deps: GoalExecutionDependencies, signal: AbortSignal) {
  if (signal.aborted || !deps.isCurrent()) throw new DOMException('会话已变化', 'AbortError');
}
function sourceText(chart: Chart, techniques: string[]): string {
  try { return buildScheduledSourceContext(chart, techniques).replace('【用户选定的定时任务档案】', '【用户选定的目标任务档案】'); }
  catch (error) {
    if (error instanceof ScheduledExecutionError) throw new GoalExecutionError(error.message.replaceAll('定时任务', '目标任务'));
    throw new GoalExecutionError('无法读取已选档案。');
  }
}
async function digest(text: string): Promise<string> {
  if (!globalThis.crypto?.subtle) throw new GoalExecutionError('当前环境无法校验档案快照。');
  const hash = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(hash)].map(value => value.toString(16).padStart(2, '0')).join('');
}
export async function hashGoalSource(chart: Chart, techniques: string[]): Promise<string> { return digest(sourceText(chart, techniques)); }

async function prepare(task: GoalTask, deps: GoalExecutionDependencies, signal: AbortSignal) {
  check(deps, signal);
  let runtime: ScheduledRuntime;
  try { runtime = await deps.loadRuntime(signal); }
  catch (error) {
    check(deps, signal);
    if (error instanceof ScheduledExecutionError) throw new GoalExecutionError(error.message.replaceAll('定时任务', '目标任务'));
    throw new GoalExecutionError('无法读取模型配置，请检查登录和网络。');
  }
  check(deps, signal);
  if (isLegacyCustomModelIdentity(task.mode, task.modelIdentity)) throw new GoalExecutionError(LEGACY_TASK_MODEL_MESSAGE);
  if (runtime.owner !== task.owner || runtime.mode !== task.mode || runtime.identity !== task.modelIdentity)
    throw new GoalExecutionError('模型配置已变化，请新建目标任务。');
  let source = '';
  if (task.sourceKey) {
    let chart: Chart;
    try { chart = await deps.readSource(task.sourceKey); }
    catch { check(deps, signal); throw new GoalExecutionError('已选档案无法读取，请检查档案。'); }
    check(deps, signal);
    source = sourceText(chart, task.techniqueKeys || []);
    const currentHash = await digest(source);
    check(deps, signal);
    if (currentHash !== task.sourceHash) throw new GoalExecutionError('已选档案已变化，请新建目标任务。');
  }
  return { runtime, source };
}

function historyText(task: GoalTask): string {
  const rows = task.rounds.slice(-3);
  if (!rows.length) return '';
  const history = rows.map((round, index) => [
    `第 ${task.rounds.length - rows.length + index + 1} 轮`,
    round.instruction ? `用户补充：${round.instruction}` : '',
    `回答：${round.answer.slice(0, 4000)}${round.answer.length > 4000 ? '\n（本轮回答已截断）' : ''}`,
    round.verdict ? `模型自检：${round.verdict.status}；${round.verdict.reason}${round.verdict.nextStep ? `；下一步：${round.verdict.nextStep}` : ''}` : '',
  ].filter(Boolean).join('\n')).join('\n\n');
  return `${task.rounds.length > rows.length ? '（更早轮次未附带）\n' : ''}${history}`;
}
const systemPrompt = '这是用户主动启动的多轮分析任务。你没有工具，不能访问网页、修改档案或执行外部操作；不得声称已经执行这些操作。仅使用用户提供的内容，缺少事实或需要外部行动时明确说明。';

async function sendTask(task: GoalTask, deps: GoalExecutionDependencies, signal: AbortSignal, question: string, source: string, runtime: ScheduledRuntime) {
  check(deps, signal);
  const text = await deps.send({ mode: runtime.mode, customConfig: runtime.mode === 'custom' ? runtime.custom : undefined,
    task: 'final', routeOverride: runtime.route, sampling: runtime.sampling, signal, onChunk: () => {},
    acquireAccessToken: async requestSignal => {
      check(deps, signal); if (requestSignal?.aborted) throw new DOMException('任务已中断', 'AbortError');
      const token = await deps.acquireAccessToken(requestSignal); check(deps, signal); return token;
    },
    messages: [{ role: 'system', content: systemPrompt },
      { role: 'user', content: [source, question].filter(Boolean).join('\n\n') }],
  });
  check(deps, signal);
  return text;
}

export async function executeGoalWork(task: GoalTask, deps: GoalExecutionDependencies, signal: AbortSignal): Promise<string> {
  const { runtime, source } = await prepare(task, deps, signal);
  const question = [`目标：${task.goal}`, task.criteria ? `完成判据：${task.criteria}` : '',
    historyText(task), task.activeSteer ? `用户补充：${task.activeSteer}` : '',
    task.rounds.length ? '根据上面的结果继续推进；无法推进时说明缺少的信息或操作。' : '请先完成当前能做的分析；无法完成时说明缺少的信息或操作。',
  ].filter(Boolean).join('\n\n');
  return sendTask(task, deps, signal, question, source, runtime);
}

export function parseGoalVerdict(text: string): GoalVerdict {
  try {
    const match = String(text || '').match(/\{[\s\S]*\}/);
    if (!match) throw Error('missing');
    const value: unknown = JSON.parse(match[0]);
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('invalid');
    const row = value as Record<string, unknown>;
    if (!['done', 'continue', 'blocked'].includes(String(row.status)) || typeof row.reason !== 'string' || !row.reason.trim()
      || (row.nextStep !== undefined && typeof row.nextStep !== 'string')) throw Error('invalid');
    return { status: row.status as GoalVerdict['status'], reason: row.reason.trim().slice(0, 1000),
      ...(typeof row.nextStep === 'string' && row.nextStep.trim() ? { nextStep: row.nextStep.trim().slice(0, 1000) } : {}) };
  } catch { throw new GoalExecutionError('模型自检格式无效，已保留回答；可手动继续重试。'); }
}

export async function executeGoalJudge(task: GoalTask, deps: GoalExecutionDependencies, signal: AbortSignal): Promise<GoalVerdict> {
  const answer = task.rounds.at(-1)?.answer;
  if (!answer) throw new GoalExecutionError('没有待自检的回答。');
  const { runtime, source } = await prepare(task, deps, signal);
  const question = [`请自检以下目标和回答。没有工具，也无法验证或执行外部操作；涉及这些操作且没有证据时必须标记 blocked。`,
    `目标：${task.goal}`, task.criteria ? `完成判据：${task.criteria}` : '',
    `最近回答：${answer.slice(0, 12000)}${answer.length > 12000 ? '\n（回答已截断）' : ''}`,
    '只输出 JSON 对象：{"status":"done"|"continue"|"blocked","reason":"原因","nextStep":"下一步（可选）"}。done 表示根据现有证据认为完成，continue 表示可以继续分析，blocked 表示缺信息或需要外部操作。',
  ].filter(Boolean).join('\n\n');
  const text = await sendTask(task, deps, signal, question, source, runtime);
  return parseGoalVerdict(text);
}

export function currentGoalDependencies(owner: string, generation: number): GoalExecutionDependencies {
  const isCurrent = () => isSessionCurrent(generation) && scheduledOwner(getSession()) === owner;
  return { isCurrent, loadRuntime: signal => loadCurrentScheduledRuntime(owner, generation, signal), readSource: loadScheduledSource,
    acquireAccessToken: currentChatAccessToken, send: streamAiText };
}
