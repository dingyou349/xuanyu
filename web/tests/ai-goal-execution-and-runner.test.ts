import { webcrypto } from 'node:crypto';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { executeGoalJudge, executeGoalWork, hashGoalSource, parseGoalVerdict, type GoalExecutionDependencies } from '../src/ai/goalTaskExecution';
import { GoalTaskRunner, type GoalLock } from '../src/ai/goalTaskRunner';
import { GoalTaskStore, type GoalTask } from '../src/ai/goalTaskStore';
import type { ScheduledRuntime } from '../src/ai/scheduledTaskExecution';

const owner = 'account:A';

describe('AI 目标任务执行保护', () => {
  const runtime = {
    owner, mode: 'custom', identity: 'snapshot', modelLabel: 'test',
    custom: { endpoint: 'https://example.invalid/v1', model: 'test', apiKey: 'secret' },
    route: {}, sampling: { temperature: null, topP: null }, apiBase: '', status: null,
  } as ScheduledRuntime;
  const chart = { id: 'one', name: '合成盘', kind: 'astrology', params: { date: '2000-01-01' }, result: { summary: '合成事实' } } as any;
  const draft = (sourceHash?: string): GoalTask => ({
    id: 'goal', owner, goal: '整理给定资料', criteria: '列出要点', mode: 'custom', modelIdentity: 'snapshot', maxTurns: 3, maxCalls: 6, maxMinutes: 10,
    ...(sourceHash ? { sourceKey: 'local:one', techniqueKeys: [], sourceHash } : {}), status: 'running', rounds: [], calls: 1, elapsedMs: 0, createdAt: 1, updatedAt: 2, runId: 'run',
  });
  const deps = (): GoalExecutionDependencies => ({
    isCurrent: () => true, loadRuntime: async () => runtime, readSource: async () => chart,
    acquireAccessToken: async () => 'token', send: vi.fn(async () => '合成回答') as any,
  });
  beforeEach(() => vi.stubGlobal('crypto', webcrypto));
  afterEach(() => vi.unstubAllGlobals());

  it('只发送选定盘面和有界的任务历史，并明确没有执行工具', async () => {
    const hash = await hashGoalSource(chart, []), task = draft(hash), env = deps();
    task.rounds = [{ answer: '第一轮结果', at: 3, verdict: { status: 'continue', reason: '需补充', nextStep: '列要点' } }];
    task.activeSteer = '补充说明';
    await executeGoalWork(task, env, new AbortController().signal);
    const options = vi.mocked(env.send).mock.calls[0][0], content = options.messages.map(i => i.content).join('\n');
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
    expect(parseGoalVerdict('```json\n{"status":"continue","reason":"需补充","nextStep":"继续"}\n```')).toEqual({ status: 'continue', reason: '需补充', nextStep: '继续' });
    expect(() => parseGoalVerdict('{"status":"done"}')).toThrow();
    const task = draft(); task.rounds = [{ answer: '待核对的回答', at: 3 }];
    const env = deps(); env.send = vi.fn(async () => '没有 JSON') as any;
    await expect(executeGoalJudge(task, env, new AbortController().signal)).rejects.toThrow('自检');
  });
});

describe('AI 目标任务调度执行器', () => {
  function lock(): GoalLock {
    let held = false;
    return async (_owner, work) => { if (held) return false; held = true; try { await work(); return true; } finally { held = false; } };
  }
  async function createGoal(store: GoalTaskStore, id = 'goal', createdAt = 1000) {
    await store.create({ id, owner, goal: '整理材料', criteria: '包含三个要点', mode: 'custom', modelIdentity: 'snapshot', maxTurns: 3, maxCalls: 6, maxMinutes: 10 }, createdAt);
  }

  it('两个窗口按并行上限执行，降低上限不取消运行中任务，空位出现后接力', async () => {
    const factory = new IDBFactory(), a = new GoalTaskStore(factory, 'parallel'), b = new GoalTaskStore(factory, 'parallel');
    await a.setParallelLimit(owner, 2);
    await createGoal(a, 'one', 1000); await createGoal(a, 'two', 1001); await createGoal(a, 'three', 1002);
    const held = new Set<string>(), release = new Map<string, (answer: string) => void>();
    const sharedLock: GoalLock = async (k, work, slot) => {
      const id = JSON.stringify([k, slot]); if (held.has(id)) return false; held.add(id);
      try { await work(); return true; } finally { held.delete(id); }
    };
    const work = vi.fn((task: GoalTask) => new Promise<string>(resolve => { release.set(task.id, resolve); }));
    let serial = 0;
    const options = { owner, withLock: sharedLock, work, judge: async () => ({ status: 'done' as const, reason: '完成' }), newRunId: () => `parallel-${++serial}` };
    const first = new GoalTaskRunner({ ...options, store: a }), second = new GoalTaskRunner({ ...options, store: b });
    try {
      first.start(); second.start();
      await vi.waitFor(() => expect(work).toHaveBeenCalledTimes(2));
      expect(new Set(work.mock.calls.map(([t]) => t.id))).toEqual(new Set(['one', 'two']));
      await b.setParallelLimit(owner, 1); release.get('one')!('第一条完成');
      await vi.waitFor(async () => expect((await a.list(owner)).find(t => t.id === 'one')?.status).toBe('done'));
      await new Promise(resolve => setTimeout(resolve, 30));
      expect(work).toHaveBeenCalledTimes(2);
      expect((await a.list(owner)).find(t => t.id === 'two')?.status).toBe('running');
      release.get('two')!('第二条完成');
      await vi.waitFor(() => expect(work).toHaveBeenCalledTimes(3));
      expect(work.mock.calls[2][0].id).toBe('three');
      first.stop(); second.stop();
      await vi.waitFor(async () => expect((await a.list(owner)).find(t => t.id === 'three')?.status).toBe('interrupted'));
    } finally { first.stop(); second.stop(); }
  });

  it('运行中提高上限会启动排队任务，关闭时中断全部并忽略迟到回答', async () => {
    const store = new GoalTaskStore(new IDBFactory(), 'parallel-stop');
    await createGoal(store, 'one', 1000); await createGoal(store, 'two', 1001); await createGoal(store, 'three', 1002);
    const signals = new Map<string, AbortSignal>(), release = new Map<string, (answer: string) => void>();
    let serial = 0;
    const runner = new GoalTaskRunner({
      store, owner, withLock: async (_owner, work) => { await work(); return true; }, newRunId: () => `stop-${++serial}`,
      work: (task, signal) => { signals.set(task.id, signal); return new Promise<string>(resolve => { release.set(task.id, resolve); }); },
      judge: async () => ({ status: 'done', reason: '不应调用' }),
    });
    try {
      runner.start(); await vi.waitFor(() => expect(signals.size).toBe(1));
      await store.setParallelLimit(owner, 3); await vi.waitFor(() => expect(signals.size).toBe(3));
      runner.stop(); expect([...signals.values()].every(s => s.aborted)).toBe(true);
      for (const finish of release.values()) finish('迟到的回答');
      await vi.waitFor(async () => expect((await store.list(owner)).every(t => t.status === 'interrupted')).toBe(true));
      expect((await store.list(owner)).every(t => t.rounds.length === 0)).toBe(true);
    } finally { runner.stop(); }
  });

  it('明确选择不限后，超过三条的排队目标也能并行启动', async () => {
    const store = new GoalTaskStore(new IDBFactory(), 'parallel-unlimited');
    for (const [index, id] of ['one', 'two', 'three', 'four'].entries()) await createGoal(store, id, 1000 + index);
    await store.setParallelLimit(owner, 0);
    const signals: AbortSignal[] = []; let serial = 0;
    const runner = new GoalTaskRunner({
      store, owner, withLock: async (_owner, work) => { await work(); return true; }, newRunId: () => `unlimited-${++serial}`,
      work: (_task, signal) => { signals.push(signal); return new Promise<string>(() => {}); },
      judge: async () => ({ status: 'done', reason: '不应调用' }),
    });
    try {
      runner.start(); await vi.waitFor(() => expect(signals).toHaveLength(4));
      await createGoal(store, 'five', 1004); await vi.waitFor(() => expect(signals).toHaveLength(5));
      runner.stop();
      await vi.waitFor(async () => expect((await store.list(owner)).every(t => t.status === 'interrupted')).toBe(true));
      expect(signals.every(s => s.aborted)).toBe(true);
    } finally { runner.stop(); }
  });

  it('多轮执行并保存每轮回答与模型自检，达到条件后停止', async () => {
    const store = new GoalTaskStore(new IDBFactory(), 'goals'); await createGoal(store);
    const work = vi.fn().mockResolvedValueOnce('第一轮').mockResolvedValueOnce('第二轮');
    const judge = vi.fn().mockResolvedValueOnce({ status: 'continue', reason: '还需补充', nextStep: '再列一个要点' }).mockResolvedValueOnce({ status: 'done', reason: '模型认为条件满足' });
    const runner = new GoalTaskRunner({ store, owner, withLock: lock(), work, judge, now: () => 1001, newRunId: () => 'run' });
    expect(await runner.tick()).toBe(true);
    expect(work).toHaveBeenCalledTimes(2); expect(judge).toHaveBeenCalledTimes(2);
    expect((await store.list(owner))[0]).toMatchObject({ status: 'done', calls: 4, rounds: [{ answer: '第一轮', verdict: { status: 'continue' } }, { answer: '第二轮', verdict: { status: 'done' } }] });
  });

  it('已保存但未自检的回答在恢复后只做自检，不重新生成', async () => {
    const store = new GoalTaskStore(new IDBFactory(), 'goals'); await createGoal(store);
    await store.claimNext(owner, 1001, 'old'); await store.reserveCall(owner, 'goal', 'old', 1002);
    await store.appendAnswer(owner, 'goal', 'old', '已经生成', 1003); await store.interrupt(owner, 'goal', 'old', '请求中断', 1004); await store.resume(owner, 'goal', '', 1005);
    const work = vi.fn(async () => '不应重复生成'), judge = vi.fn(async () => ({ status: 'done' as const, reason: '完成' }));
    await new GoalTaskRunner({ store, owner, withLock: lock(), work, judge, now: () => 1006, newRunId: () => 'new' }).tick();
    expect(work).not.toHaveBeenCalled(); expect(judge).toHaveBeenCalledOnce();
    expect((await store.list(owner))[0]).toMatchObject({ status: 'done', calls: 2, rounds: [{ answer: '已经生成' }] });
  });

  it('取消会中止正在进行的请求，忽略不响应取消的迟到答案', async () => {
    const store = new GoalTaskStore(new IDBFactory(), 'goals'); await createGoal(store);
    let release!: (v: string) => void, started!: () => void, signal!: AbortSignal;
    const ready = new Promise<void>(resolve => { started = resolve; });
    const runner = new GoalTaskRunner({
      store, owner, withLock: lock(), now: () => Date.now(), newRunId: () => 'run', heartbeatMs: 10,
      work: (_t, cur) => { signal = cur; started(); return new Promise(resolve => { release = resolve; }); },
      judge: async () => ({ status: 'done', reason: '不应调用' }),
    });
    const pending = runner.tick(); await ready; await store.cancel(owner, 'goal'); await pending;
    expect(signal.aborted).toBe(true); release('迟到回答');
    expect((await store.list(owner))[0]).toMatchObject({ status: 'cancelled', rounds: [] });
  });

  it('没有跨标签锁时不发送模型请求', async () => {
    const store = new GoalTaskStore(new IDBFactory(), 'goals'); await createGoal(store);
    const work = vi.fn(async () => '不应发送');
    expect(await new GoalTaskRunner({ store, owner, withLock: async () => false, work, judge: async () => ({ status: 'done', reason: '' }) }).tick()).toBe(false);
    expect(work).not.toHaveBeenCalled(); expect((await store.list(owner))[0].status).toBe('queued');
  });

  it('两个窗口只运行一次；关闭执行器会中止请求并保留中断状态', async () => {
    const factory = new IDBFactory(), a = new GoalTaskStore(factory, 'shared'), b = new GoalTaskStore(factory, 'shared');
    await createGoal(a);
    const sharedLock = lock(); let started!: () => void, signal!: AbortSignal;
    const ready = new Promise<void>(resolve => { started = resolve; });
    const work = vi.fn((_t: GoalTask, value: AbortSignal) => { signal = value; started(); return new Promise<string>(() => {}); });
    const first = new GoalTaskRunner({ store: a, owner, withLock: sharedLock, work, now: () => 1001, newRunId: () => 'first', judge: async () => ({ status: 'done', reason: '不应调用' }) });
    const second = new GoalTaskRunner({ store: b, owner, withLock: sharedLock, work, now: () => 1001, newRunId: () => 'second', judge: async () => ({ status: 'done', reason: '不应调用' }) });
    const running = first.tick(); await ready;
    expect(await second.tick()).toBe(false); expect(work).toHaveBeenCalledOnce();
    first.stop(); await running;
    expect(signal.aborted).toBe(true); expect((await a.list(owner))[0]).toMatchObject({ status: 'interrupted', calls: 1, rounds: [] });
  });

  it('空队列不会连续自唤醒', async () => {
    vi.stubGlobal('BroadcastChannel', undefined);
    const store = new GoalTaskStore(new IDBFactory(), 'empty'), withLock = vi.fn<GoalLock>(async (_o, work) => { await work(); return true; });
    const runner = new GoalTaskRunner({ store, owner, withLock, work: async () => '不应调用', judge: async () => ({ status: 'done', reason: '不应调用' }) });
    try {
      runner.start(); await vi.waitFor(() => expect(withLock).toHaveBeenCalledTimes(1));
      await new Promise(resolve => setTimeout(resolve, 20)); expect(withLock).toHaveBeenCalledTimes(1);
    } finally { runner.stop(); vi.unstubAllGlobals(); }
  });

  it('运行中补充只进入下一轮，即使当前自检认为完成也不丢失', async () => {
    const store = new GoalTaskStore(new IDBFactory(), 'running-steer'); await createGoal(store);
    let release!: (answer: string) => void, started!: () => void;
    const ready = new Promise<void>(resolve => { started = resolve; });
    const work = vi.fn().mockImplementationOnce(() => { started(); return new Promise<string>(resolve => { release = resolve; }); }).mockResolvedValueOnce('按补充条件给出的第二轮');
    const runner = new GoalTaskRunner({ store, owner, withLock: lock(), work, judge: vi.fn().mockResolvedValue({ status: 'done', reason: '当前回答已完成' }), now: () => 1001, newRunId: () => 'run' });
    const running = runner.tick(); await ready;
    expect(await store.queueSteer('account:B', 'goal', '不属于此账号', 1002)).toBe(false);
    expect(await store.queueSteer(owner, 'goal', '请补充第二个角度', 1002)).toBe(true);
    release('第一轮已生成'); await running;
    expect(work).toHaveBeenCalledTimes(2);
    expect(work.mock.calls[0][0].activeSteer).toBeUndefined(); expect(work.mock.calls[1][0].activeSteer).toBe('请补充第二个角度');
    const task = (await store.list(owner))[0];
    expect(task.status).toBe('done'); expect(task.rounds[0].instruction).toBeUndefined();
    expect(task.rounds[1].instruction).toBe('请补充第二个角度'); expect(task.pendingSteer).toBeUndefined();
  });
});
