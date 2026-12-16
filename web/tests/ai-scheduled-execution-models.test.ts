/** Capability suite; original regression sections are tracked in scripts/test-maintenance/suite-migrations.json. */
import { webcrypto } from "node:crypto";
import { afterEach, expect, it, vi, beforeEach, describe } from "vitest";
import { buildScheduledRuntime, executeScheduledPrompt } from "../src/ai/scheduledTaskExecution";
import { type ScheduledTask, ScheduledTaskStore, TASK_LEASE_MS, type NewScheduledTask } from "../src/ai/scheduledTaskStore";
import { getDefaultCustomConfig } from "../src/aiModelService";
import { IDBFactory } from "fake-indexeddb";
import { ScheduledTaskRunner, type TaskLock } from "../src/ai/scheduledTaskRunner";
import { getSessionGeneration, setSession } from "../src/api";
import { type Session } from "../src/types";
import { executeCurrentScheduledTask, loadCurrentScheduledRuntime } from "../src/ai/scheduledTaskRuntime";
import { archiveRepository } from "../src/archive/repository";
import { computeTongSheFa, DEFAULT_SELECTION } from "../src/platform/tongshefa/compute";
import { registerAiSnapshot } from "../src/ai/snapshotRegistry";
import { sourceSignature } from "../src/ai/sourceIdentity";
import { filterTechniqueContent } from "../src/ai/techniqueContentSettings";
import * as nativeBridge from "../src/platform/tauriBridge";

describe("ai-scheduled-task-execution", () => {
const config = { ...getDefaultCustomConfig(), endpoint: 'https://example.test/v1', model: 'model-a', apiKey: 'secret-a' };
const input = { owner: 'account:A', mode: 'custom' as const, custom: config, apiBase: '/api/v1',
  status: null, route: { model: 'model-b' }, sampling: { temperature: null, topP: null } };
const task = (identity: string): ScheduledTask => ({ id: 'one', owner: 'account:A', title: '测试', prompt: '合成问题',
  schedule: { type: 'once', at: 2000 }, missedPolicy: 'skip', notify: false, mode: 'custom', modelIdentity: identity,
  status: 'running', nextAt: 2000, createdAt: 1000, updatedAt: 2000, runId: 'run' });
afterEach(() => vi.unstubAllGlobals());

it('快照只存摘要；换密钥不改变模型选择，换地址或模型时不再相同', async () => {
  vi.stubGlobal('crypto', webcrypto);
  const saved = await buildScheduledRuntime(input);
  expect(saved.identity).not.toContain('secret-a');
  expect(saved.identity).not.toContain('example.test');
  expect((await buildScheduledRuntime({ ...input, custom: { ...config, apiKey: 'secret-b' } })).identity).toBe(saved.identity);
  const providerA = await buildScheduledRuntime({ ...input, providerId: 'provider-a' });
  const providerB = await buildScheduledRuntime({ ...input, providerId: 'provider-b', custom: { ...config, apiKey: 'secret-b' } });
  expect(providerA.modelLabel).toBe(providerB.modelLabel);
  expect(providerA.identity).not.toBe(providerB.identity);
  expect((await buildScheduledRuntime({ ...input, custom: { ...config, endpoint: 'https://other.test/v1' } })).identity).not.toBe(saved.identity);
  expect((await buildScheduledRuntime({ ...input, route: { model: 'model-c' } })).identity).not.toBe(saved.identity);
  expect((await buildScheduledRuntime({ ...input, route: { ...input.route, thinkingLevel: 'high' } })).identity).not.toBe(saved.identity);
});

it('自定义接口的完整发送配置会影响快照，旧快照不能直接发送', async () => {
  vi.stubGlobal('crypto', webcrypto);
  const saved = await buildScheduledRuntime(input);
  expect(saved.identity).toMatch(/^v2:[a-f0-9]{64}$/);
  const changes = [
    { ...input, custom: { ...config, providerPreset: 'anthropic' as const } },
    { ...input, custom: { ...config, extraHeadersJson: '{"X-Project":"other"}' } },
    { ...input, custom: { ...config, extraBodyJson: '{"seed":42}' } },
    { ...input, custom: { ...config, requestTimeoutMs: 25000 } },
    { ...input, sampling: { ...input.sampling, thinkingLevel: 'high' as const } },
    { ...input, sampling: { ...input.sampling, stopSequences: ['END'] } },
    { ...input, sampling: { ...input.sampling, frequencyPenalty: 0.5 } },
    { ...input, sampling: { ...input.sampling, presencePenalty: 0.5 } },
    { ...input, sampling: { ...input.sampling, jsonOutput: true } },
  ];
  for (const changed of changes) expect((await buildScheduledRuntime(changed)).identity).not.toBe(saved.identity);
  const send = vi.fn().mockResolvedValue('不应发送');
  await expect(executeScheduledPrompt(task('a'.repeat(64)), saved, new AbortController().signal, send))
    .rejects.toThrow('旧版任务');
  expect(send).not.toHaveBeenCalled();
});

it('服务端仅发送温度和 top_p，保持已有服务端任务的快照兼容', async () => {
  vi.stubGlobal('crypto', webcrypto);
  const server = { ...input, mode: 'server' as const, status: { configured: true, model: 'hosted' } as any };
  const expectedBytes = new TextEncoder().encode(JSON.stringify([server.owner, 'server', server.apiBase, 'hosted', null, null]));
  const digest = await webcrypto.subtle.digest('SHA-256', expectedBytes);
  const expected = [...new Uint8Array(digest)].map(value => value.toString(16).padStart(2, '0')).join('');
  expect((await buildScheduledRuntime(server)).identity).toBe(expected);
  expect((await buildScheduledRuntime({ ...server, sampling: { ...server.sampling, thinkingLevel: 'high', jsonOutput: true } })).identity).toBe(expected);
});

it('执行只发送明确的定时问题，不附带命盘、记忆和历史；配置或账号变化时不发送', async () => {
  vi.stubGlobal('crypto', webcrypto);
  const current = await buildScheduledRuntime(input), send = vi.fn().mockResolvedValue('测试回答');
  expect(await executeScheduledPrompt(task(current.identity), current, new AbortController().signal, send)).toBe('测试回答');
  const request = send.mock.calls[0][0];
  expect(request.messages).toHaveLength(2);
  expect(request.messages[1].content).toBe('合成问题');
  expect(request.messages[0].content).toContain('没有附带命盘');
  expect(request.routeOverride).toEqual({ model: 'model-b' });
  send.mockClear();
  await expect(executeScheduledPrompt(task('different'), current, new AbortController().signal, send)).rejects.toThrow('模型配置已变化');
  await expect(executeScheduledPrompt({ ...task(current.identity), owner: 'account:B' }, current, new AbortController().signal, send)).rejects.toThrow('账号已变化');
  expect(send).not.toHaveBeenCalled();
});

it('每日简报向模型提供执行日的计算结果，不包含个人资料', async () => {
  vi.stubGlobal('crypto', webcrypto);
  const current = await buildScheduledRuntime(input), send = vi.fn().mockResolvedValue('测试回答');
  await executeScheduledPrompt({ ...task(current.identity), kind: 'daily-brief', prompt: '' }, current, new AbortController().signal, send);
  const request = send.mock.calls[0][0];
  expect(request.messages[1].content).toContain('已计算的通用天象');
  expect(request.messages[1].content).toContain('没有提供个人命盘');
  expect(request.messages[1].content).toContain('月相');
});
});

describe("ai-scheduled-task-runner", () => {
function lock(): TaskLock {
  let held = false;
  return async (_owner, work) => {
    if (held) return false;
    held = true;
    try { await work(); return true; } finally { held = false; }
  };
}
const owner = 'account:A', due = 2_000_000;
async function create(store: ScheduledTaskStore) {
  await store.create({ id: 'job', owner, title: '合成测试', prompt: '只含测试问题', schedule: { type: 'once', at: due },
    missedPolicy: 'catch-up', notify: false, mode: 'server', modelIdentity: 'snapshot' }, due - 60_000);
  await store.setEnabled(owner, true, due - 1);
}

it('多个窗口只发起一次模型请求并保存结果', async () => {
  const indexedDB = new IDBFactory(), store1 = new ScheduledTaskStore(indexedDB, 'runner'), store2 = new ScheduledTaskStore(indexedDB, 'runner');
  await create(store1);
  const sharedLock = lock(); let calls = 0, finish!: (text: string) => void, started!: () => void;
  const startedPromise = new Promise<void>(resolve => { started = resolve; });
  const execute = () => { calls++; started(); return new Promise<string>(resolve => { finish = resolve; }); };
  const first = new ScheduledTaskRunner({ store: store1, owner, withLock: sharedLock, execute, now: () => due, newRunId: () => 'first' });
  const second = new ScheduledTaskRunner({ store: store2, owner, withLock: sharedLock, execute, now: () => due, newRunId: () => 'second' });
  const pending = first.tick(); await startedPromise;
  expect(await second.tick()).toBe(false);
  finish('合成回答'); await pending;
  expect(calls).toBe(1);
  expect((await store1.list(owner))[0]).toMatchObject({ status: 'done', result: { text: '合成回答' } });
});

it('用户取消后终止请求并忽略未响应取消的迟到结果', async () => {
  const store = new ScheduledTaskStore(new IDBFactory(), 'runner'); await create(store);
  let finish!: (text: string) => void, started!: () => void, signal!: AbortSignal;
  const startedPromise = new Promise<void>(resolve => { started = resolve; });
  const runner = new ScheduledTaskRunner({ store, owner, withLock: lock(), now: () => due, newRunId: () => 'run', heartbeatMs: 10,
    execute: (_task, value) => { signal = value; started(); return new Promise(resolve => { finish = resolve; }); } });
  const pending = runner.tick(); await startedPromise;
  await store.cancel(owner, 'job', due + 1);
  await pending;
  expect(signal.aborted).toBe(true);
  finish('迟到回答');
  expect((await store.list(owner))[0].status).toBe('cancelled');
  expect(JSON.stringify(await store.list(owner))).not.toContain('迟到回答');
});

it('没有安全锁时不发送；停止应用把运行中的任务标记为中断', async () => {
  const store = new ScheduledTaskStore(new IDBFactory(), 'runner'); await create(store);
  let calls = 0;
  const denied = new ScheduledTaskRunner({ store, owner, withLock: async () => false, now: () => due, execute: async () => { calls++; return '不应发送'; } });
  expect(await denied.tick()).toBe(false); expect(calls).toBe(0);
  let started!: () => void;
  const startedPromise = new Promise<void>(resolve => { started = resolve; });
  const runner = new ScheduledTaskRunner({ store, owner, withLock: lock(), now: () => due, newRunId: () => 'run',
    execute: () => { started(); return new Promise(() => {}); } });
  const pending = runner.tick(); await startedPromise;
  runner.stop(); await pending;
  expect((await store.list(owner))[0].status).toBe('interrupted');
});

it('只有成功写入的结果才触发完成回调', async () => {
  const store = new ScheduledTaskStore(new IDBFactory(), 'runner'); await create(store);
  const onFinished = vi.fn();
  const runner = new ScheduledTaskRunner({ store, owner, withLock: lock(), now: () => due, newRunId: () => 'run',
    execute: async () => '已完成', onFinished });
  await runner.tick();
  expect(onFinished).toHaveBeenCalledOnce();
  expect(onFinished).toHaveBeenCalledWith(expect.objectContaining({ id: 'job' }), true);
});

it('会话切换导致执行器中止时保留为中断，不发完成通知', async () => {
  const store = new ScheduledTaskStore(new IDBFactory(), 'runner'); await create(store);
  const onFinished = vi.fn();
  const runner = new ScheduledTaskRunner({ store, owner, withLock: lock(), now: () => due, newRunId: () => 'run', onFinished,
    execute: async () => { throw new DOMException('会话已变化', 'AbortError'); } });
  await runner.tick();
  expect((await store.list(owner))[0].status).toBe('interrupted');
  expect(onFinished).not.toHaveBeenCalled();
});

it('立即运行会唤醒已启动的执行器，无需等待下一分钟', async () => {
  const store = new ScheduledTaskStore(new IDBFactory(), 'runner'), now = 2_000_000;
  await store.create({ id: 'future', owner, title: '即时测试', prompt: '测试', schedule: { type: 'once', at: now + 300_000 },
    missedPolicy: 'skip', notify: false, mode: 'server', modelIdentity: 'snapshot' }, now);
  await store.setEnabled(owner, true, now);
  const execute = vi.fn(async () => '完成');
  const runner = new ScheduledTaskRunner({ store, owner, withLock: lock(), now: () => now, execute });
  runner.start();
  expect(await store.requestRunNow(owner, 'future', now)).toBe(true);
  await vi.waitFor(async () => expect((await store.list(owner))[0].result?.text).toBe('完成'));
  expect(execute).toHaveBeenCalledOnce();
  runner.stop();
});

it('中断任务重试会唤醒执行器，无需等待下一分钟', async () => {
  const store = new ScheduledTaskStore(new IDBFactory(), 'retry'), now = 2_000_000;
  await store.create({ id: 'retry', owner, title: '中断测试', prompt: '测试', schedule: { type: 'once', at: now + 300_000 },
    missedPolicy: 'skip', notify: false, mode: 'server', modelIdentity: 'snapshot' }, now);
  await store.setEnabled(owner, true, now);
  await store.requestRunNow(owner, 'retry', now);
  await store.claimDue(owner, now, 'old');
  await store.interrupt(owner, 'retry', 'old', now);
  const execute = vi.fn(async () => '重试完成');
  const runner = new ScheduledTaskRunner({ store, owner, withLock: lock(), now: () => now, execute });
  runner.start();
  await vi.waitFor(async () => expect(await store.isEnabled(owner)).toBe(true));
  await store.resume(owner, 'retry', true, now);
  await vi.waitFor(async () => expect((await store.list(owner))[0].result?.text).toBe('重试完成'));
  expect(execute).toHaveBeenCalledOnce();
  runner.stop();
});
});

describe("ai-scheduled-task-session", () => {
function selectCustomModel() {
  localStorage.setItem('xuanyu.ai.mode', 'custom');
  localStorage.setItem('xuanyu.ai.custom_config', JSON.stringify({ ...getDefaultCustomConfig(), endpoint: 'https://example.test/v1', model: 'test' }));
}

const account = (id: string): Session => ({ accessToken: id, refreshToken: `refresh-${id}`, expiresIn: 900,
  user: { id, email: `${id}@example.test`, displayName: id, role: 'USER', status: 'ACTIVE' } });
beforeEach(() => { localStorage.clear(); sessionStorage.clear(); vi.stubGlobal('crypto', webcrypto); localStorage.setItem('xuanyu.ai.mode', 'server'); });
afterEach(() => { setSession(null); vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

it('未保存模型模式时，登录账号的任务使用与对话相同的服务端默认模式', async () => {
  localStorage.removeItem('xuanyu.ai.mode');
  setSession(account('A')); const generation = getSessionGeneration();
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ configured: true, model: 'test' })));
  const runtime = await loadCurrentScheduledRuntime('account:A', generation);
  expect(runtime).toMatchObject({ mode: 'server', modelLabel: 'test' });
});

it('模型状态读取期间切换账号，旧任务不会向新账号发出', async () => {
  setSession(account('A')); const generation = getSessionGeneration();
  let respond!: (response: Response) => void;
  vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(resolve => { respond = resolve; })));
  const loading = loadCurrentScheduledRuntime('account:A', generation);
  await vi.waitFor(() => expect(respond).toBeDefined());
  setSession(account('B')); respond(Response.json({ configured: true, model: 'test' }));
  await expect(loading).rejects.toThrow();
});

it('获取服务端令牌期间切换账号，不会返回新账号令牌给旧任务', async () => {
  setSession(account('A')); const generation = getSessionGeneration();
  let respondMe!: (response: Response) => void;
  vi.stubGlobal('fetch', vi.fn((url: string) => url.endsWith('/ai/status')
    ? Promise.resolve(Response.json({ configured: true, model: 'test' }))
    : new Promise<Response>(resolve => { respondMe = resolve; })));
  const runtime = await loadCurrentScheduledRuntime('account:A', generation);
  const task = { owner: 'account:A', mode: 'server', modelIdentity: runtime.identity, prompt: '测试问题' } as ScheduledTask;
  const send = vi.fn(async options => { await options.acquireAccessToken?.(options.signal); return '不应发送'; });
  const execution = executeCurrentScheduledTask(task, generation, new AbortController().signal, send);
  await vi.waitFor(() => expect(respondMe).toBeDefined());
  setSession(account('B')); respondMe(Response.json(account('A').user));
  await expect(execution).rejects.toThrow();
  expect(send).toHaveBeenCalledTimes(1);
});

it('定时任务读取明确选中的完整档案并保存实际发送内容；档案缺失时不调用模型', async () => {
  selectCustomModel();
  setSession(account('A')); const generation = getSessionGeneration();
  const runtime = await loadCurrentScheduledRuntime('account:A', generation);
  const record: any = { id: 'one', name: '合成命盘', recordType: 'chart', settings: {},
    chart: { kind: 'astrology', params: { date: '2000-01-01' }, result: { objects: { Sun: { sign: 'Aries', signLon: 1 } } } } };
  const get = vi.spyOn(archiveRepository, 'getLocal').mockResolvedValue(record);
  const task = { owner: 'account:A', mode: 'custom', modelIdentity: runtime.identity, kind: 'custom-prompt', prompt: '测试问题',
    sourceKey: 'local:one', techniqueKeys: ['natal'] } as ScheduledTask;
  const send = vi.fn().mockResolvedValue('合成回答');
  const result = await executeCurrentScheduledTask(task, generation, new AbortController().signal, send);
  expect(get).toHaveBeenCalledWith('one');
  expect(send.mock.calls[0][0].messages[1].content).toContain('合成命盘');
  expect(send.mock.calls[0][0].messages[1].content).toContain('太阳');
  expect(result).toEqual({ text: '合成回答', question: send.mock.calls[0][0].messages[1].content });
  send.mockClear(); get.mockResolvedValue(undefined);
  await expect(executeCurrentScheduledTask(task, generation, new AbortController().signal, send)).rejects.toThrow('档案');
  expect(send).not.toHaveBeenCalled();
});

it('定时运行从选定命盘计算所选技法，在盘面预算内发送各段并排除页面快照', async () => {
  selectCustomModel();
  setSession(account('A')); const generation = getSessionGeneration();
  const runtime = await loadCurrentScheduledRuntime('account:A', generation);
  const chart = { kind: 'astrology', params: { date: '2000-01-01', time: '12:00:00', zone: '+08:00', latitude: 39.9, longitude: 116.4 },
    result: { unrelated: '未选盘面字段' } };
  const record = { id: 'one', name: '合成命盘', recordType: 'chart', settings: {}, chart };
  const get = vi.spyOn(archiveRepository, 'getLocal').mockResolvedValue(record as any);
  const snapshot = vi.fn(() => ({ id: 'relative.running', title: '页面正在挂载的合盘', text: '其他盘的资料',
    sourceSignature: sourceSignature({ ...chart, settings: record.settings }) }));
  const unregister = registerAiSnapshot('relative.running', snapshot);
  const task = { owner: 'account:A', mode: 'custom', modelIdentity: runtime.identity, kind: 'custom-prompt', prompt: '测试问题',
    sourceKey: 'local:one', techniqueKeys: ['bazi', 'yizhangjing', 'relative'] } as ScheduledTask;
  const send = vi.fn().mockResolvedValue('合成回答');
  try {
    await executeCurrentScheduledTask(task, generation, new AbortController().signal, send);
    const question = send.mock.calls[0]![0].messages[1].content;
    expect(question).toContain('[四柱与三元]');
    expect(question).toContain('【命宫与人事十二宫】');
    expect(question).toContain('【合盘】');
    expect(question).toContain('请勿推测');
    expect(question).not.toContain('未选盘面字段');
    expect(question).not.toContain('其他盘的资料');
    expect(question.length).toBeLessThanOrEqual(task.prompt.length + 2 + 8000);
    expect(snapshot).not.toHaveBeenCalled();
    expect(get.mock.calls).toEqual([['one']]);
  } finally { unregister(); }
});

it('定时运行读取选定事盘自身的已存手动结果', async () => {
  selectCustomModel();
  setSession(account('A')); const generation = getSessionGeneration();
  const runtime = await loadCurrentScheduledRuntime('account:A', generation);
  const cast = computeTongSheFa(DEFAULT_SELECTION);
  if (!cast.ok) throw Error('测试事盘生成失败');
  vi.spyOn(archiveRepository, 'getLocal').mockResolvedValue({ id: 'case', name: '合成事盘', recordType: 'case', settings: {},
    chart: { kind: 'tongshefa', aiSource: { namespace: 'quick', id: 'prior-view' },
      params: { date: '2000-01-01', time: '12:00:00', zone: '+08:00', latitude: 39.9, longitude: 116.4, options: DEFAULT_SELECTION }, result: { selection: DEFAULT_SELECTION, snapshot: cast.snapshot } } } as any);
  const task = { owner: 'account:A', mode: 'custom', modelIdentity: runtime.identity, kind: 'custom-prompt', prompt: '测试问题',
    sourceKey: 'local:case', techniqueKeys: ['tongshefa'] } as ScheduledTask;
  const send = vi.fn().mockResolvedValue('合成回答');
  await executeCurrentScheduledTask(task, generation, new AbortController().signal, send);
  expect(send.mock.calls[0]![0].messages[1].content).toContain(filterTechniqueContent('tongshefa', cast.snapshot).trim());
});

it.each(['取消任务', '切换账号'])('计算定时任务技法时%s，迟到结果不会发送', async operation => {
  selectCustomModel();
  setSession(account('A')); const generation = getSessionGeneration();
  const runtime = await loadCurrentScheduledRuntime('account:A', generation);
  let completeCalculation!: (value: unknown) => void;
  const calculate = vi.spyOn(nativeBridge, 'calculateChartNative').mockImplementation(() => new Promise(resolve => { completeCalculation = resolve; }));
  vi.spyOn(archiveRepository, 'getLocal').mockResolvedValue({ id: 'case', name: '合成事盘', recordType: 'case', settings: {},
    chart: { kind: 'tongshefa', params: { date: '2000-01-01', time: '12:00:00', zone: '+08:00', latitude: 39.9, longitude: 116.4 },
      result: { saved: true } } } as any);
  const task = { owner: 'account:A', mode: 'custom', modelIdentity: runtime.identity, kind: 'custom-prompt', prompt: '测试问题',
    sourceKey: 'local:case', techniqueKeys: ['taiyi'] } as ScheduledTask;
  const send = vi.fn().mockResolvedValue('不应发送');
  const controller = new AbortController();
  const result = executeCurrentScheduledTask(task, generation, controller.signal, send);
  const stopped = expect(result).rejects.toMatchObject({ name: 'AbortError' });
  await vi.waitFor(() => expect(calculate).toHaveBeenCalledOnce());
  if (operation === '取消任务') controller.abort();
  else setSession(account('B'));
  completeCalculation({ result: {} });
  await stopped;
  expect(send).not.toHaveBeenCalled();
});

it.each([['anonymous', 'true'], ['account:A', 'false']])('云档案读取需要登录且部署已启用（%s，%s）', async (owner, enabled) => {
  vi.stubEnv('VITE_CLOUD_ARCHIVES_ENABLED', enabled);
  selectCustomModel();
  setSession(owner === 'account:A' ? account('A') : null);
  const generation = getSessionGeneration();
  const runtime = await loadCurrentScheduledRuntime(owner, generation);
  const fetch = vi.fn().mockResolvedValue(Response.json(null));
  vi.stubGlobal('fetch', fetch);
  const task = { owner, mode: 'custom', modelIdentity: runtime.identity, kind: 'custom-prompt', prompt: '测试问题',
    sourceKey: 'cloud:one', techniqueKeys: ['bazi'] } as ScheduledTask;
  const send = vi.fn().mockResolvedValue('不应发送');
  await expect(executeCurrentScheduledTask(task, generation, new AbortController().signal, send)).rejects.toThrow('档案');
  expect(fetch).not.toHaveBeenCalled();
  expect(send).not.toHaveBeenCalled();
});

it('读取定时任务档案期间切换账号不会发送旧盘', async () => {
  selectCustomModel();
  setSession(account('A')); const generation = getSessionGeneration();
  const runtime = await loadCurrentScheduledRuntime('account:A', generation);
  let resolveRecord!: (value: any) => void;
  vi.spyOn(archiveRepository, 'getLocal').mockImplementation(() => new Promise(resolve => { resolveRecord = resolve; }));
  const task: ScheduledTask = { id: 'source-switch', owner: 'account:A', title: '测试任务', mode: 'custom', modelIdentity: runtime.identity,
    kind: 'custom-prompt', prompt: '测试问题', sourceKey: 'local:one', techniqueKeys: [], schedule: { type: 'daily', time: '09:00' },
    missedPolicy: 'skip', notify: false, status: 'running', nextAt: 0, createdAt: 0, updatedAt: 0 };
  const send = vi.fn().mockResolvedValue('不应发送');
  const execution = executeCurrentScheduledTask(task, generation, new AbortController().signal, send);
  await vi.waitFor(() => expect(resolveRecord).toBeDefined());
  setSession(account('B'));
  resolveRecord({ id: 'one', name: '合成命盘', settings: {}, recordType: 'chart',
    chart: { kind: 'astrology', params: {}, result: { objects: { Sun: { sign: 'Aries' } } } } });
  await expect(execution).rejects.toThrow();
  expect(send).not.toHaveBeenCalled();
});

it('等待模型回答时切换账号，迟到结果不会作为任务成功返回', async () => {
  selectCustomModel();
  setSession(account('A')); const generation = getSessionGeneration();
  const runtime = await loadCurrentScheduledRuntime('account:A', generation);
  const task = { owner: 'account:A', mode: 'custom', modelIdentity: runtime.identity, kind: 'custom-prompt', prompt: '合成问题' } as ScheduledTask;
  let respond!: (text: string) => void;
  const send = vi.fn(() => new Promise<string>(resolve => { respond = resolve; }));
  const execution = executeCurrentScheduledTask(task, generation, new AbortController().signal, send);
  await vi.waitFor(() => expect(respond).toBeDefined());
  setSession(account('B')); respond('迟到的合成回答');
  await expect(execution).rejects.toMatchObject({ name: 'AbortError' });
});
});

describe("ai-scheduled-task-store", () => {
const owner = 'account:A';
const interval = 60_000;
const draft = (id: string, at: number, policy: 'skip' | 'catch-up' = 'catch-up'): NewScheduledTask => ({
  id, owner, title: `任务 ${id}`, prompt: '合成提示', schedule: { type: 'once', at },
  missedPolicy: policy, notify: true, mode: 'server', modelIdentity: 'fingerprint',
});
function stores() {
  const indexedDB = new IDBFactory();
  return [new ScheduledTaskStore(indexedDB, 'tasks'), new ScheduledTaskStore(indexedDB, 'tasks')] as const;
}

it('旧模型快照的到期任务先中断，只有本人显式确认后才能重试', async () => {
  const [one, two] = stores(), due = 2_000_000, oldIdentity = 'a'.repeat(64), currentIdentity = `v2:${'b'.repeat(64)}`;
  await one.create({ ...draft('legacy', due), mode: 'custom', modelIdentity: oldIdentity }, due - interval);
  await one.setEnabled(owner, true, due - 1);
  expect(await one.claimDue(owner, due, 'old-run')).toBeNull();
  expect((await one.list(owner))[0]).toMatchObject({ status: 'interrupted', modelIdentity: oldIdentity, nextAt: due });
  expect(await two.confirmLegacyModel('account:B', 'legacy', oldIdentity, currentIdentity, due + 1)).toBe(false);
  expect(await two.confirmLegacyModel(owner, 'legacy', 'c'.repeat(64), currentIdentity, due + 1)).toBe(false);
  expect(await two.confirmLegacyModel(owner, 'legacy', oldIdentity, 'invalid', due + 1)).toBe(false);
  expect(await two.confirmLegacyModel(owner, 'legacy', oldIdentity, currentIdentity, due + 1)).toBe(true);
  expect((await one.list(owner))[0]).toMatchObject({ status: 'interrupted', modelIdentity: currentIdentity, nextAt: due });
  expect(await one.resume(owner, 'legacy', true, due + 2)).toBe(true);
  expect(await one.claimDue(owner, due + 2, 'new-run')).toMatchObject({ id: 'legacy', modelIdentity: currentIdentity });
  expect(await two.confirmLegacyModel(owner, 'legacy', oldIdentity, currentIdentity, due + 3)).toBe(false);
});

it('跨标签确认同一旧定时任务只能成功一次，且不会自动执行', async () => {
  const [one, two] = stores(), due = 2_000_000, oldIdentity = 'a'.repeat(64), identityA = `v2:${'b'.repeat(64)}`, identityB = `v2:${'c'.repeat(64)}`;
  await one.create({ ...draft('legacy', due), mode: 'custom', modelIdentity: oldIdentity }, due - interval);
  await one.setEnabled(owner, true, due - interval);
  const results = await Promise.all([
    one.confirmLegacyModel(owner, 'legacy', oldIdentity, identityA, due - 1),
    two.confirmLegacyModel(owner, 'legacy', oldIdentity, identityB, due - 1),
  ]);
  expect(results.filter(Boolean)).toHaveLength(1);
  expect((await one.list(owner))[0]).toMatchObject({ status: 'paused', nextAt: due });
  expect(await one.claimDue(owner, due, 'run')).toBeNull();
});

it('默认关闭；不同标签的同一任务只有一个能原子抢占', async () => {
  const [one, two] = stores(), due = 2_000_000;
  await one.create(draft('one', due), due - interval);
  expect(await one.isEnabled(owner)).toBe(false);
  expect(await one.claimDue(owner, due, 'ignored')).toBeNull();
  await one.setEnabled(owner, true, due - 1);
  const claimed = await Promise.all([one.claimDue(owner, due, 'runner-1'), two.claimDue(owner, due, 'runner-2')]);
  expect(claimed.filter(Boolean)).toHaveLength(1);
  expect((await one.list(owner))[0]).toMatchObject({ status: 'running' });
  expect(await one.list('account:B')).toEqual([]);
});

it('取消任务后，迟到的结果和其他账号均不能写入', async () => {
  const [store] = stores(), due = 2_000_000;
  await store.create(draft('one', due), due - interval);
  await store.setEnabled(owner, true, due - 1);
  await store.claimDue(owner, due, 'run');
  expect(await store.cancel('account:B', 'one', due + 1)).toBe(false);
  expect(await store.cancel(owner, 'one', due + 1)).toBe(true);
  expect(await store.finish(owner, 'one', 'run', { ok: true, text: '迟到答案' }, due + 2)).toBe(false);
  expect((await store.list(owner))[0]).toMatchObject({ status: 'cancelled' });
  expect(JSON.stringify(await store.list(owner))).not.toContain('迟到答案');
});

it('过期的运行租约标为中断，不会自动重新发起请求', async () => {
  const [store] = stores(), due = 2_000_000;
  await store.create(draft('one', due), due - interval);
  await store.setEnabled(owner, true, due - 1);
  await store.claimDue(owner, due, 'run');
  expect(await store.claimDue(owner, due + 5 * interval, 'another')).toBeNull();
  expect((await store.list(owner))[0].status).toBe('interrupted');
  expect(await store.claimDue(owner, due + 6 * interval, 'another')).toBeNull();
  expect(await store.finish(owner, 'one', 'run', { ok: true, text: '迟到' }, due + 6 * interval)).toBe(false);
});

it('租约到期后，即使没有其他标签页抢占，旧心跳也不能恢复任务', async () => {
  const [store] = stores(), due = 2_000_000;
  await store.create(draft('one', due), due - interval);
  await store.setEnabled(owner, true, due - 1);
  await store.claimDue(owner, due, 'run');
  expect(await store.heartbeat(owner, 'one', 'run', due + TASK_LEASE_MS)).toBe(false);
  expect((await store.list(owner))[0]).toMatchObject({ status: 'interrupted' });
  expect(await store.finish(owner, 'one', 'run', { ok: true, text: '迟到答案' }, due + TASK_LEASE_MS + 1)).toBe(false);
});

it('租约到期后，旧结果不能写入或产生完成通知', async () => {
  const [store] = stores(), due = 2_000_000;
  await store.create(draft('one', due), due - interval);
  await store.setEnabled(owner, true, due - 1);
  await store.claimDue(owner, due, 'run');
  expect(await store.finish(owner, 'one', 'run', { ok: true, text: '迟到答案' }, due + TASK_LEASE_MS)).toBe(false);
  expect((await store.list(owner))[0]).toMatchObject({ status: 'interrupted' });
  expect(await store.listNotices(owner)).toEqual([]);
});

it('关闭自动运行会中断执行中的任务；成功完成的一次性任务保留结果', async () => {
  const [store] = stores(), due = 2_000_000;
  await store.create(draft('one', due), due - interval);
  await store.setEnabled(owner, true, due - 1);
  await store.claimDue(owner, due, 'run');
  await store.setEnabled(owner, false, due + 1);
  expect(await store.heartbeat(owner, 'one', 'run', due + 2)).toBe(false);
  expect((await store.list(owner))[0].status).toBe('interrupted');
  await store.create(draft('two', due + interval), due);
  await store.setEnabled(owner, true, due + 1);
  expect((await store.claimDue(owner, due + interval, 'run-2'))?.id).toBe('two');
  expect(await store.finish(owner, 'two', 'run-2', { ok: true, text: '模型回复' }, due + interval + 1)).toBe(true);
  expect((await store.list(owner)).find(task => task.id === 'two')).toMatchObject({ status: 'done', result: { ok: true, text: '模型回复' } });
});

it('软件关闭期间错过的一次性任务分别跳过或补跑', async () => {
  const [store] = stores(), due = 2_000_000;
  await store.create(draft('skip', due, 'skip'), due - interval);
  await store.create(draft('catch', due + 1, 'catch-up'), due - interval);
  await store.setEnabled(owner, true, due - 3 * interval);
  expect((await store.claimDue(owner, due + 4 * interval, 'run'))?.id).toBe('catch');
  expect((await store.list(owner)).find(task => task.id === 'skip')).toMatchObject({ status: 'done', result: { skipped: true } });
});

it('手动运行需要开启开关，完成后保留未来一次性排期', async () => {
  const [store] = stores(), now = 2_000_000, due = now + 300_000;
  await store.create(draft('one', due), now);
  expect(await store.requestRunNow(owner, 'one', now)).toBe(false);
  await store.setEnabled(owner, true, now);
  expect(await store.requestRunNow(owner, 'one', now)).toBe(true);
  expect((await store.claimDue(owner, now, 'run'))?.id).toBe('one');
  expect(await store.requestRunNow(owner, 'one', now + 1)).toBe(false);
  await store.finish(owner, 'one', 'run', { ok: true, text: '本次输出' }, now + 2);
  expect((await store.list(owner))[0]).toMatchObject({ status: 'scheduled', nextAt: due, result: { text: '本次输出' } });
});

it('两个任务到期且第一个运行超过两分钟时，仍要执行在应用打开期间排队的任务', async () => {
  const [store] = stores(), due = 2_000_000;
  await store.create(draft('first', due - interval), due - 2 * interval);
  await store.create(draft('second', due + interval, 'skip'), due - 2 * interval);
  await store.setEnabled(owner, true, due - 1);
  expect((await store.claimDue(owner, due, 'run-1'))?.id).toBe('first');
  for (let offset = interval; offset <= 4 * interval; offset += interval)
    expect(await store.heartbeat(owner, 'first', 'run-1', due + offset)).toBe(true);
  await store.finish(owner, 'first', 'run-1', { ok: true, text: '完成' }, due + 4 * interval);
  expect((await store.claimDue(owner, due + 4 * interval, 'run-2'))?.id).toBe('second');
});

it('立即运行优先执行指定任务，即使有更早到期的任务排队', async () => {
  const [store] = stores(), now = 2_000_000;
  await store.create(draft('older', now - interval), now - 2 * interval);
  await store.create(draft('chosen', now + 5 * interval, 'skip'), now - 2 * interval);
  await store.setEnabled(owner, true, now - 2 * interval);
  expect(await store.requestRunNow(owner, 'chosen', now)).toBe(true);
  expect((await store.claimDue(owner, now + 3 * interval, 'chosen-run'))?.id).toBe('chosen');
  await store.finish(owner, 'chosen', 'chosen-run', { ok: true, text: '完成' }, now + 3 * interval);
  expect((await store.list(owner)).find(task => task.id === 'chosen')).toMatchObject({ nextAt: now + 5 * interval, status: 'scheduled' });
  expect((await store.claimDue(owner, now + 3 * interval, 'older-run'))?.id).toBe('older');
});
});
