/** Capability suite; original regression sections are tracked in scripts/test-maintenance/suite-migrations.json. */
import { expect, it, vi, afterEach, describe } from "vitest";
import { saveGoalConversation } from "../src/ai/goalConversation";
import { type GoalTask, GoalTaskStore, GOAL_LEASE_MS, type NewGoalTask } from "../src/ai/goalTaskStore";
import { IDBFactory } from "fake-indexeddb";
import { saveScheduledConversation } from "../src/ai/scheduledConversation";
import { type ScheduledTask } from "../src/ai/scheduledTaskStore";
import { webcrypto } from "node:crypto";
import { buildScheduledSourceContext, loadScheduledSource, scheduledSourceOptions } from "../src/ai/scheduledSource";
import { buildScheduledRuntime, executeScheduledPrompt } from "../src/ai/scheduledTaskExecution";
import { scheduledQuestion } from "../src/ai/scheduledSky";
import { getDefaultCustomConfig } from "../src/aiModelService";
import { zeriReminderResult, zeriRemindersDue } from "../src/ai/scheduledZeri";

describe("ai-goal-conversation", () => {
const task: GoalTask = { id: 'goal-1', owner: 'anonymous', goal: '整理资料', criteria: '三条要点',
  mode: 'custom', modelIdentity: 'hash', maxTurns: 3, maxCalls: 6, maxMinutes: 10,
  status: 'done', calls: 4, elapsedMs: 120, createdAt: 100, updatedAt: 300,
  rounds: [{ answer: '第一轮', at: 200, verdict: { status: 'continue', reason: '需继续' } },
    { instruction: '补充条件', answer: '第二轮', at: 250, verdict: { status: 'done', reason: '模型认为已完成' } }] };

it('把目标、补充和每轮回答保存为对话，并明确标记模型自检', () => {
  const save = vi.fn(() => true), result = saveGoalConversation(task, [], save);
  expect(save).toHaveBeenCalledOnce();
  expect(result.session.messages.map(message => message.content).join('\n')).toContain('补充条件');
  expect(result.session.messages.map(message => message.content).join('\n')).toContain('模型自检');
  expect(result.session.messages.map(message => message.content).join('\n')).toContain('第二轮');
});

it('相同结果重复保存时保留对话的后续修改；没有结果或写入失败时不报告成功', () => {
  const first = saveGoalConversation(task, [], () => true).session;
  const edited = { ...first, title: '用户修改过的标题' }, save = vi.fn(() => true);
  expect(saveGoalConversation(task, [edited], save).session.title).toBe('用户修改过的标题');
  expect(save).not.toHaveBeenCalled();
  expect(() => saveGoalConversation({ ...task, rounds: [] }, [], save)).toThrow('没有可保存');
  expect(() => saveGoalConversation(task, [], () => false)).toThrow('保存失败');
});
});

describe("ai-goal-task-store", () => {
const owner = 'account:A';
const draft = (id = 'goal'): NewGoalTask => ({ id, owner, goal: '整理给定材料', criteria: '列出要点',
  mode: 'custom', modelIdentity: 'model-snapshot', maxTurns: 3, maxCalls: 6, maxMinutes: 10 });

function stores() {
  const factory = new IDBFactory();
  return [new GoalTaskStore(factory, 'goals'), new GoalTaskStore(factory, 'goals')] as const;
}

it('旧模型快照的排队目标先中断，确认当前模型后保留预算并由用户继续', async () => {
  const [one, two] = stores(), oldIdentity = 'a'.repeat(64), currentIdentity = `v2:${'b'.repeat(64)}`;
  await one.create({ ...draft(), modelIdentity: oldIdentity }, 1000);
  expect(await one.claimNext(owner, 1001, 'old-run')).toBeNull();
  expect((await one.list(owner))[0]).toMatchObject({ status: 'interrupted', calls: 0, modelIdentity: oldIdentity });
  expect(await two.confirmLegacyModel('account:B', 'goal', oldIdentity, currentIdentity, 1002)).toBe(false);
  expect(await two.confirmLegacyModel(owner, 'goal', 'c'.repeat(64), currentIdentity, 1002)).toBe(false);
  expect(await two.confirmLegacyModel(owner, 'goal', oldIdentity, currentIdentity, 1002)).toBe(true);
  expect((await one.list(owner))[0]).toMatchObject({ status: 'interrupted', calls: 0, modelIdentity: currentIdentity });
  expect(await one.resume(owner, 'goal', '', 1003)).toBe(true);
  expect(await one.claimNext(owner, 1004, 'new-run')).toMatchObject({ id: 'goal', modelIdentity: currentIdentity });
  expect(await two.confirmLegacyModel(owner, 'goal', oldIdentity, currentIdentity, 1005)).toBe(false);
});

it('排队中的旧目标确认后转为暂停，不能因确认而自动运行', async () => {
  const [store] = stores(), previous = 'a'.repeat(64), current = `v2:${'b'.repeat(64)}`;
  await store.create({ ...draft(), modelIdentity: previous }, 1000);
  expect(await store.confirmLegacyModel(owner, 'goal', previous, current, 1001)).toBe(true);
  expect((await store.list(owner))[0]).toMatchObject({ status: 'paused', modelIdentity: current, calls: 0 });
  expect(await store.claimNext(owner, 1002, 'run')).toBeNull();
});

it('并行上限按账号保存，跨标签原子领取且降低上限后等待已有任务结束', async () => {
  const [a, b] = stores();
  expect(await a.getParallelLimit(owner)).toBe(1);
  await a.setParallelLimit(owner, 2);
  expect(await b.getParallelLimit(owner)).toBe(2);
  expect(await b.getParallelLimit('account:B')).toBe(1);
  await expect(a.setParallelLimit(owner, 4)).rejects.toThrow();
  for (const [index, id] of ['first', 'second', 'third'].entries()) await a.create(draft(id), 1000 + index);
  const claims = await Promise.all([a.claimNext(owner, 1010, 'a'), b.claimNext(owner, 1010, 'b'), a.claimNext(owner, 1010, 'c')]);
  expect(claims.filter(Boolean).map(task => task!.id).sort()).toEqual(['first', 'second']);
  await b.setParallelLimit(owner, 1);
  await a.cancel(owner, 'first', 1011);
  expect(await b.claimNext(owner, 1012, 'd')).toBeNull();
  await b.cancel(owner, 'second', 1013);
  expect(await a.claimNext(owner, 1014, 'e')).toMatchObject({ id: 'third' });
});

it('显式设置不限时所有排队任务都可以领取，其他账号仍使用默认上限', async () => {
  const [a, b] = stores();
  await a.setParallelLimit(owner, 0);
  for (const [index, id] of ['one', 'two', 'three', 'four', 'five'].entries()) await a.create(draft(id), 1000 + index);
  const claimed = await Promise.all(['a', 'b', 'c', 'd', 'e'].map(id => b.claimNext(owner, 1010, id)));
  expect(claimed.filter(Boolean)).toHaveLength(5);
  expect(await b.getParallelLimit(owner)).toBe(0);
  expect(await b.getParallelLimit('account:B')).toBe(1);
});

it('同一账号跨标签原子领取一次，其他账号看不到任务', async () => {
  const [a, b] = stores();
  await a.create(draft(), 1000);
  const claimed = await Promise.all([a.claimNext(owner, 1001, 'run-a'), b.claimNext(owner, 1001, 'run-b')]);
  expect(claimed.filter(Boolean)).toHaveLength(1);
  expect((await a.list(owner))[0].status).toBe('running');
  expect(await b.list('account:B')).toEqual([]);
});

it('取消使迟到答案和自检结果失效', async () => {
  const [store] = stores();
  await store.create(draft(), 1000);
  await store.claimNext(owner, 1001, 'run');
  expect(await store.reserveCall(owner, 'goal', 'run', 1002)).not.toBeNull();
  expect(await store.cancel('account:B', 'goal', 1003)).toBe(false);
  expect(await store.cancel(owner, 'goal', 1003)).toBe(true);
  expect(await store.appendAnswer(owner, 'goal', 'run', '迟到回答', 1004)).toBeNull();
  expect(await store.recordVerdict(owner, 'goal', 'run', { status: 'done', reason: '迟到判断' }, 1005)).toBeNull();
  expect((await store.list(owner))[0]).toMatchObject({ status: 'cancelled', rounds: [], calls: 1 });
});

it('租约过期后标记中断，不自动重复请求；用户可显式继续', async () => {
  const [store] = stores();
  await store.create(draft(), 1000);
  await store.claimNext(owner, 1001, 'old');
  expect(await store.claimNext(owner, 1002 + GOAL_LEASE_MS, 'other')).toBeNull();
  expect((await store.list(owner))[0].status).toBe('interrupted');
  expect(await store.claimNext(owner, 2000 + GOAL_LEASE_MS, 'other')).toBeNull();
  expect(await store.resume(owner, 'goal', '补充条件', 2001 + GOAL_LEASE_MS)).toBe(true);
  expect(await store.claimNext(owner, 2002 + GOAL_LEASE_MS, 'new')).toMatchObject({ pendingSteer: '补充条件' });
  expect(await store.appendAnswer(owner, 'goal', 'old', '旧结果', 2003 + GOAL_LEASE_MS)).toBeNull();
});

it('调用数在发请求之前占用，预算耗尽时保留已完成回答', async () => {
  const [store] = stores();
  await store.create({ ...draft(), maxCalls: 1 }, 1000);
  await store.claimNext(owner, 1001, 'run');
  expect(await store.reserveCall(owner, 'goal', 'run', 1002)).toMatchObject({ calls: 1 });
  await store.appendAnswer(owner, 'goal', 'run', '已有回答', 1003);
  expect(await store.reserveCall(owner, 'goal', 'run', 1004)).toBeNull();
  expect((await store.list(owner))[0]).toMatchObject({ status: 'budget', calls: 1, rounds: [{ answer: '已有回答' }] });
});

it('中断前已发送的补充不会被丢弃，继续时与新补充一起进入请求', async () => {
  const [store] = stores();
  await store.create(draft(), 1000); await store.claimNext(owner, 1001, 'old');
  expect(await store.queueSteer(owner, 'goal', '第一次补充', 1002)).toBe(true);
  expect(await store.reserveCall(owner, 'goal', 'old', 1003, 'work')).toMatchObject({ activeSteer: '第一次补充' });
  await store.interrupt(owner, 'goal', 'old', '模拟中断', 1004);
  expect(await store.resume(owner, 'goal', '新的补充', 1005)).toBe(true);
  await store.claimNext(owner, 1006, 'new');
  expect(await store.reserveCall(owner, 'goal', 'new', 1007, 'work')).toMatchObject({ activeSteer: '第一次补充\n新的补充' });
  await store.appendAnswer(owner, 'goal', 'new', '回答', 1008);
  expect((await store.list(owner))[0].rounds[0].instruction).toBe('第一次补充\n新的补充');
});

it('达到预算后可显式提高上限继续，保留尚未执行的补充', async () => {
  const [store] = stores();
  await store.create({ ...draft(), maxTurns: 1, maxCalls: 2 }, 1000);
  await store.claimNext(owner, 1001, 'run');
  await store.reserveCall(owner, 'goal', 'run', 1002, 'work');
  await store.appendAnswer(owner, 'goal', 'run', '第一轮', 1003);
  await store.reserveCall(owner, 'goal', 'run', 1004, 'judge');
  await store.queueSteer(owner, 'goal', '下一轮补充', 1005);
  await store.recordVerdict(owner, 'goal', 'run', { status: 'done', reason: '当前回答完成' }, 1006);
  expect((await store.list(owner))[0]).toMatchObject({ status: 'budget', pendingSteer: '下一轮补充' });
  expect(await store.extendBudgetAndResume('account:B', 'goal', { maxTurns: 2, maxCalls: 4, maxMinutes: 10 }, '', 1007)).toBe(false);
  expect(await store.extendBudgetAndResume(owner, 'goal', { maxTurns: 1, maxCalls: 2, maxMinutes: 10 }, '', 1007)).toBe(false);
  expect(await store.extendBudgetAndResume(owner, 'goal', { maxTurns: 2, maxCalls: 4, maxMinutes: 10 }, '', 1007)).toBe(true);
  await store.claimNext(owner, 1008, 'next');
  expect(await store.reserveCall(owner, 'goal', 'next', 1009, 'work')).toMatchObject({ activeSteer: '下一轮补充' });
});
});

describe("ai-scheduled-conversation", () => {
const task = { id: 'job-a', title: '测试任务', prompt: '定时问题', result: { ok: true, text: '模型回答', at: 2000 } } as ScheduledTask;
it('将实际问题和结果保存为对话；重复保存不会覆盖用户后续编辑', () => {
  const save = vi.fn(() => true);
  const first = saveScheduledConversation(task, [], save);
  expect(first.saved).toBe(true);
  expect(first.session.messages.map(message => [message.role, message.content])).toEqual([['user', '定时问题'], ['assistant', '模型回答']]);
  const edited = { ...first.session, title: '用户改过的标题' };
  const second = saveScheduledConversation(task, [edited], save);
  expect(second.existing).toBe(true);
  expect(second.session.title).toBe('用户改过的标题');
  expect(save).toHaveBeenCalledOnce();
});

it('不能把失败、跳过或未保存的结果当作有效对话', () => {
  const save = vi.fn(() => false);
  expect(() => saveScheduledConversation({ ...task, result: { ok: false, text: '失败', at: 1 } }, [], save)).toThrow();
  expect(() => saveScheduledConversation({ ...task, result: { ok: true, skipped: true, text: '跳过', at: 1 } }, [], save)).toThrow();
  expect(() => saveScheduledConversation(task, [], save)).toThrow('保存失败');
});

it('保存简报时保留真实发送的天象数据', () => {
  const saved = saveScheduledConversation({ ...task, kind: 'daily-brief', prompt: '', result: { ...task.result!, question: '真实天象与问题' } }, [], () => true);
  expect(saved.session.messages[0].content).toBe('真实天象与问题');
});
});

describe("ai-scheduled-source", () => {
const chart: any = { id: 'alpha', name: '示例甲', kind: 'astrology', params: { date: '2000-01-01' },
  result: { objects: { Sun: { sign: 'Aries', signLon: 1 } }, aspects: [{ name1: 'Sun', name2: 'Moon', aspect: 'opposition' }], privateOther: '同一盘原始字段' } };
const runtimeInput = { owner: 'account:A', mode: 'custom' as const,
  custom: { ...getDefaultCustomConfig(), endpoint: 'https://example.test/v1', model: 'test' }, apiBase: '/api/v1', status: null,
  route: {}, sampling: { temperature: null, topP: null } };
afterEach(() => vi.unstubAllGlobals());

it('候选只包含有本机或云端标识的命盘与事盘，加载时读取选定的完整档案', async () => {
  const options = scheduledSourceOptions([
    { id: 'alpha', name: '示例甲', recordType: 'chart', chart },
    { id: 'case', name: '示例事盘', recordType: 'case', chart },
    { id: 'legacy', name: '无完整结果', recordType: 'chart' },
  ] as any, [{ id: 'cloud-1', name: '云端示例', recordType: 'chart' }] as any);
  expect(options.map(item => item.key)).toEqual(['local:alpha', 'local:case', 'cloud:cloud-1']);
  const local = vi.fn(async (id: string) => id === 'alpha' ? { id, name: '示例甲', recordType: 'chart', chart, settings: {} } : undefined);
  const cloud = vi.fn(async () => chart);
  expect((await loadScheduledSource('local:alpha', { local, cloud })).name).toBe('示例甲');
  expect(local).toHaveBeenCalledWith('alpha');
  expect(cloud).not.toHaveBeenCalled();
  await expect(loadScheduledSource('local:missing', { local, cloud })).rejects.toThrow('档案');
  await expect(loadScheduledSource('invalid', { local, cloud })).rejects.toThrow();
});

it('云端档案必须与指定的编号一致，缺少或错配编号时不采用', async () => {
  const local = vi.fn().mockResolvedValue(undefined);
  const cloud = vi.fn().mockResolvedValueOnce({ ...chart, id: undefined }).mockResolvedValueOnce({ ...chart, id: 'other' })
    .mockResolvedValueOnce({ ...chart, id: 'one' });
  await expect(loadScheduledSource('cloud:one', { local, cloud })).rejects.toThrow('档案');
  await expect(loadScheduledSource('cloud:one', { local, cloud })).rejects.toThrow('档案');
  await expect(loadScheduledSource('cloud:one', { local, cloud })).resolves.toMatchObject({ id: 'one' });
});

it('选定技法只使用所选盘的真实结果；未指定技法时发送有上限的原始盘面', () => {
  const selected = buildScheduledSourceContext(chart, ['natal']);
  expect(selected).toContain('示例甲');
  expect(selected).toContain('太阳');
  expect(selected).not.toContain('同一盘原始字段');
  expect(selected).not.toContain('相位格局');
  const base = buildScheduledSourceContext(chart, []);
  expect(base).toContain('同一盘原始字段');
  expect(() => buildScheduledSourceContext(chart, ['unknown'])).toThrow('技法');
  expect(() => buildScheduledSourceContext({ ...chart, result: null }, [])).toThrow('结果');
  expect(buildScheduledSourceContext({ ...chart, result: { long: 'x'.repeat(12000) } }, []).length).toBeLessThanOrEqual(8000);
});

it('选了档案才携带盘面，缺少已选档案时拒绝发送；通用简报仍明确没有个人盘', async () => {
  vi.stubGlobal('crypto', webcrypto);
  const runtime = await buildScheduledRuntime(runtimeInput), send = vi.fn().mockResolvedValue('回答');
  const task = { id: 'a', owner: 'account:A', title: '测试', prompt: '', kind: 'daily-brief', sourceKey: 'local:alpha',
    techniqueKeys: ['natal'], mode: 'custom', modelIdentity: runtime.identity } as ScheduledTask;
  const question = `${scheduledQuestion('daily-brief', '', new Date(2026, 10, 8), true)}\n\n${buildScheduledSourceContext(chart, ['natal'])}`;
  await expect(executeScheduledPrompt(task, runtime, new AbortController().signal, send, undefined, question)).rejects.toThrow('档案');
  await executeScheduledPrompt(task, runtime, new AbortController().signal, send, undefined, question, true);
  expect(send).toHaveBeenCalledOnce();
  expect(send.mock.calls[0][0].messages[1].content).toContain('示例甲');
  expect(send.mock.calls[0][0].messages[0].content).not.toContain('没有附带命盘');
  expect(question).not.toContain('没有提供个人命盘');
  expect(scheduledQuestion('daily-brief', '', new Date(2026, 10, 8))).toContain('没有提供个人命盘');
});
});

describe("ai-scheduled-zeri", () => {
it('只读取未来范围内有有效起始日的十家本机方案，按日期排序并限制数量', () => {
  const data: Record<string, string> = {
    'horosa.zeri.schemes.v1': JSON.stringify({ schemes: [
      { name: '未来', config: { cfg: { startDate: '2026-11-10' } } },
      { name: '过去', config: { cfg: { startDate: '2026-11-07' } } },
      { name: '无日期', config: {} },
    ] }),
    'horosa.zeri.qimen.schemes.v1': JSON.stringify({ schemes: [{ name: '今天', config: { cfg: { startDate: '2026-11-08' } } }] }),
  };
  const rows = zeriRemindersDue(new Date(2026, 10, 8, 12), 7, key => data[key] ?? null);
  expect(rows.map(item => [item.family, item.name, item.startDate])).toEqual([['奇门', '今天', '2026-11-08'], ['天星', '未来', '2026-11-10']]);
});

it('存储损坏时抛错而不误报没有到期方案', () => {
  expect(() => zeriRemindersDue(new Date(2026, 10, 8), 7, key => key.includes('qimen') ? '{broken' : null)).toThrow();
});

it('超过展示上限时保留真实总数，并排除无效日期', () => {
  const schemes = Array.from({ length: 21 }, (_, index) => ({ name: `方案 ${index + 1}`, config: { cfg: { startDate: '2026-11-30' } } }));
  schemes.push({ name: '无效日期', config: { cfg: { startDate: '2026-11-31' } } });
  const read = (key: string) => key === 'horosa.zeri.schemes.v1' ? JSON.stringify({ schemes }) : null;
  const now = new Date(2026, 10, 25, 12);
  expect(zeriRemindersDue(now, 7, read)).toHaveLength(20);
  const text = zeriReminderResult(now, 7, read);
  expect(text).toContain('21 个');
  expect(text).toContain('仅显示前 20');
  expect(text).not.toContain('无效日期');
});
});
