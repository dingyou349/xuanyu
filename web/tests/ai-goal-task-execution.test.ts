import { webcrypto } from 'node:crypto';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { executeGoalJudge, executeGoalWork, hashGoalSource, parseGoalVerdict, type GoalExecutionDependencies } from '../src/ai/goalTaskExecution';
import type { GoalTask } from '../src/ai/goalTaskStore';
import type { ScheduledRuntime } from '../src/ai/scheduledTaskExecution';

const runtime = { owner: 'account:A', mode: 'custom', identity: 'snapshot', modelLabel: 'test',
  custom: { endpoint: 'https://example.invalid/v1', model: 'test', apiKey: 'secret' },
  route: {}, sampling: { temperature: null, topP: null }, apiBase: '', status: null } as ScheduledRuntime;
const chart = { id: 'one', name: '合成盘', kind: 'astrology', params: { date: '2000-01-01' }, result: { summary: '合成事实' } } as any;
beforeEach(() => vi.stubGlobal('crypto', webcrypto));
afterEach(() => vi.unstubAllGlobals());
const draft = (sourceHash?: string): GoalTask => ({ id: 'goal', owner: 'account:A', goal: '整理给定资料', criteria: '列出要点',
  mode: 'custom', modelIdentity: 'snapshot', maxTurns: 3, maxCalls: 6, maxMinutes: 10,
  ...(sourceHash ? { sourceKey: 'local:one', techniqueKeys: [], sourceHash } : {}),
  status: 'running', rounds: [], calls: 1, elapsedMs: 0, createdAt: 1, updatedAt: 2, runId: 'run' });
function deps(): GoalExecutionDependencies {
  return { isCurrent: () => true, loadRuntime: async () => runtime, readSource: async () => chart,
    acquireAccessToken: async () => 'token', send: vi.fn(async () => '合成回答') as any };
}

it('只发送选定盘面和有界的任务历史，并明确没有执行工具', async () => {
  const hash = await hashGoalSource(chart, []), task = draft(hash), env = deps();
  task.rounds = [{ answer: '第一轮结果', at: 3, verdict: { status: 'continue', reason: '需补充', nextStep: '列要点' } }];
  task.activeSteer = '补充说明';
  await executeGoalWork(task, env, new AbortController().signal);
  const options = vi.mocked(env.send).mock.calls[0][0];
  const content = options.messages.map(item => item.content).join('\n');
  expect(content).toContain('合成事实'); expect(content).toContain('第一轮结果'); expect(content).toContain('补充说明');
  expect(content).toContain('没有工具'); expect(content).not.toContain('其他账号');
  expect(options.routeOverride).toEqual({});
});

it('盘面或模型配置变化时不会发送请求', async () => {
  const hash = await hashGoalSource(chart, []), env = deps();
  env.readSource = async () => ({ ...chart, result: { summary: '更新后的事实' } });
  await expect(executeGoalWork(draft(hash), env, new AbortController().signal)).rejects.toThrow('档案已变化');
  expect(env.send).not.toHaveBeenCalled();
  env.loadRuntime = async () => ({ ...runtime, identity: 'different' });
  await expect(executeGoalWork(draft(), env, new AbortController().signal)).rejects.toThrow('模型配置已变化');
  expect(env.send).not.toHaveBeenCalled();
});

it('旧版目标即使绕过队列，也不会向模型发送请求', async () => {
  const env = deps(), task = { ...draft(), modelIdentity: 'a'.repeat(64) };
  env.loadRuntime = async () => ({ ...runtime, identity: `v2:${'b'.repeat(64)}` });
  await expect(executeGoalWork(task, env, new AbortController().signal)).rejects.toThrow('旧版任务');
  expect(env.send).not.toHaveBeenCalled();
});

it('账号在异步读取期间变化时不会发送请求', async () => {
  const env = deps(); let current = true;
  env.isCurrent = () => current;
  env.loadRuntime = async () => { current = false; return runtime; };
  await expect(executeGoalWork(draft(), env, new AbortController().signal)).rejects.toMatchObject({ name: 'AbortError' });
  expect(env.send).not.toHaveBeenCalled();
});

it('只接受完整的自检格式；无效判断不会变成完成', async () => {
  expect(parseGoalVerdict('```json\n{"status":"continue","reason":"需补充","nextStep":"继续"}\n```'))
    .toEqual({ status: 'continue', reason: '需补充', nextStep: '继续' });
  expect(() => parseGoalVerdict('{"status":"done"}')).toThrow();
  const task = draft(); task.rounds = [{ answer: '待核对的回答', at: 3 }];
  const env = deps(); env.send = vi.fn(async () => '没有 JSON') as any;
  await expect(executeGoalJudge(task, env, new AbortController().signal)).rejects.toThrow('自检');
});
