import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { prepareSingleTechniqueResults } from '../src/ai/pairComputation';
import oracle from './fixtures/ai-shaozi-tieban-mount-v313-oracle.json';

const invoke = vi.hoisted(() => vi.fn());
vi.mock('@tauri-apps/api/core', () => ({ invoke }));

const cases: any[] = oracle.cases;
describe('铁板 AI 挂载的桌面契约路由', () => {
  beforeEach(() => { localStorage.clear(); invoke.mockReset(); });
  afterEach(() => { delete (window as any).__TAURI_INTERNALS__; });

  it.each(['kunji', 'suanpan'])('%s 保留出生资料、性别和选项并挂载参考全文', async method => {
    const item = cases.find(row => row.kind === 'tieban' && row.options.method === method && row.params.gender === 'female');
    expect(item).toBeDefined();
    (window as any).__TAURI_INTERNALS__ = {};
    invoke.mockImplementation(async (command, body) => {
      if (command !== 'calculate_contract_chart') throw Error('普通建盘不支持铁板');
      return { ...body, result: { ...item.pan, snapshot: item.snapshot } };
    });
    const source = { id: 'synthetic', params: item.params, settings: { tieban: item.options } };
    const result = await prepareSingleTechniqueResults(source, ['tieban']);
    const [command, body] = invoke.mock.calls[0];
    expect(command).toBe('calculate_contract_chart');
    expect(body.params).toMatchObject({ date: item.params.date, time: item.params.time,
      zone: item.params.zone, latitude: item.params.latitude, longitude: item.params.longitude, gender: 'female',
      options: { ...item.options, after23NewDay: Boolean(item.options.after23NewDay),
        lateZiHourUseNextDay: Boolean(item.options.lateZiHourUseNextDay), tiebanSex: 'female' } });
    expect(body.params).not.toHaveProperty('lat');
    expect(result.self.tieban?.status, result.self.tieban?.content).toBe('ready');
    expect(result.self.tieban?.content).toBe(item.mountedSnapshot);
  });
});
