import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTechniqueComputationCache, prepareSingleTechniqueResults } from '../src/ai/pairComputation';
import { pairComputationSignature } from '../src/ai/pairContext';
import { sanitizeCalculateBody } from '../src/platform/calculateContractParams';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { resolve } from 'node:path';

const invoke = vi.hoisted(() => vi.fn());
vi.mock('@tauri-apps/api/core', () => ({ invoke }));
const oracle: { cases: any[] } = JSON.parse(readFileSync(resolve(process.cwd(), '../rust/horosa-contract/tests/data/ai-qizhengkin-mount-v313.json'), 'utf8'));

describe('七政分野命盘自动挂载', () => {
  beforeEach(() => { localStorage.clear(); invoke.mockReset(); });
  afterEach(() => { delete (window as any).__TAURI_INTERNALS__; vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers(); });
  it.each(oracle.cases)('$params.gender 的挂载正文与参考端一致', async item => {
    const source = { id: 'synthetic', params: item.params, settings: { qizhengkin: { qizhengKinCurrentYear: 2026, ...item.options } } };
    const calculate = vi.fn(async (_kind: string, _params: Record<string, unknown>) => ({ result: { ...item.pan, snapshot: item.snapshot } }));
    const result = await prepareSingleTechniqueResults(source, ['qizhengkin'], {
      calculate,
    });
    expect(result.self.qizhengkin?.status).toBe('ready');
    expect(result.self.qizhengkin?.content).toBe(item.snapshot);
    const params: any = calculate.mock.calls[0]?.[1];
    for (const [key, value] of Object.entries(item.options)) {
      expect(params[key]).toEqual(key === 'after23NewDay' || key === 'lateZiHourUseNextDay' ? Boolean(value) : value);
    }
  });

  it.each(['cityName', 'place', 'pos', 'location'])('起盘地点沿用来源的 %s，同时保留其余参考正文', async key => {
    const item = oracle.cases[0];
    const source = { id: 'synthetic', params: { ...item.params, [key]: '合成地点' },
      settings: { qizhengkin: { qizhengKinCurrentYear: 2026, ...item.options } } };
    const result = await prepareSingleTechniqueResults(source, ['qizhengkin'], {
      calculate: async () => ({ result: { ...item.pan, snapshot: item.snapshot } }),
    });
    expect(result.self.qizhengkin?.status).toBe('ready');
    expect(result.self.qizhengkin?.content).toBe(item.snapshot.replace('地点：星阙地点', '地点：合成地点'));
    expect(item.pan.sections[0].rows.find((row: any) => row.label === '地点').value).toBe('星阙地点');
  });

  it.each(['female', 'male'])('HTTP 请求保留 %s 命主的显式性别', gender => {
    const params = { date: '1988-05-20', time: '23:30:00', zone: '+08:00', latitude: 31.2, longitude: 121.5, gender };
    const body: any = sanitizeCalculateBody({ kind: 'qizhengkin', name: 'AI 对照', params });
    expect(body.params.options).toMatchObject({ qizhengkinSex: gender });
  });

  it('Tauri 自动挂载通过严格契约传递女性、选项和双日界', async () => {
    const item = oracle.cases.find(row => row.options.qizhengKinCurrentYear === 2004)!;
    (window as any).__TAURI_INTERNALS__ = {};
    invoke.mockImplementation(async (_command, body) => ({ ...body, result: { ...item.pan, snapshot: item.snapshot } }));
    const result = await prepareSingleTechniqueResults({ id: 'synthetic', params: item.params,
      settings: { qizhengkin: item.options } }, ['qizhengkin']);
    expect(result.self.qizhengkin?.status, result.self.qizhengkin?.content).toBe('ready');
    expect(result.self.qizhengkin?.content).toBe(item.snapshot);
    const [command, body] = invoke.mock.calls[0];
    expect(command).toBe('calculate_contract_chart');
    expect(body.params).not.toHaveProperty('lat');
    expect(body.params.options).toMatchObject({ ...item.options, qizhengkinSex: 'female',
      after23NewDay: false, lateZiHourUseNextDay: true });
  });

  it('网页自动挂载通过 HTTP 传递女性、选项和双日界', async () => {
    const item = oracle.cases.find(row => row.options.qizhengKinCurrentYear === 2004)!;
    const fetch = vi.fn(async () => new Response(JSON.stringify({ result: { ...item.pan, snapshot: item.snapshot } }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }));
    vi.stubGlobal('fetch', fetch);
    const result = await prepareSingleTechniqueResults({ id: 'synthetic', params: item.params,
      settings: { qizhengkin: item.options } }, ['qizhengkin']);
    expect(result.self.qizhengkin?.status, result.self.qizhengkin?.content).toBe('ready');
    expect(result.self.qizhengkin?.content).toBe(item.snapshot);
    const request = JSON.parse((fetch.mock.calls[0] as any)[1].body);
    expect(request.params).not.toHaveProperty('lat');
    expect(request.params.options).toMatchObject({ ...item.options, qizhengkinSex: 'female',
      after23NewDay: false, lateZiHourUseNextDay: true });
  });

  it('清空自定流时时间后不再提交存档中的旧值', async () => {
    const item = oracle.cases.find(row => row.options.qizhengKinCurrentYear === 2004 && row.options.qizhengKinTransitMode === 'same')!;
    const fetch = vi.fn(async () => new Response(JSON.stringify({ result: { ...item.pan, snapshot: item.snapshot } }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }));
    vi.stubGlobal('fetch', fetch);
    const source = { id: 'synthetic', params: { ...item.params, options: {
      qizhengKinTransitDate: '2005-12-11', qizhengKinTransitTime: '07:45:00',
    } }, settings: { qizhengkin: { ...item.options, qizhengKinTransitMode: 'custom',
      qizhengKinTransitDate: '', qizhengKinTransitTime: '' } } };
    const result = await prepareSingleTechniqueResults(source, ['qizhengkin']);
    expect(result.self.qizhengkin?.status, result.self.qizhengkin?.content).toBe('ready');
    const request = JSON.parse((fetch.mock.calls[0] as any)[1].body);
    expect(request.params.options).not.toHaveProperty('qizhengKinTransitDate');
    expect(request.params.options).not.toHaveProperty('qizhengKinTransitTime');
  });

  it.each([[7, 8], [45, 60]])('择日天数从 %s 改为 %s 后不能挂载旧结果', async (originalDays, requestedDays) => {
    const item = oracle.cases.find(row => row.options.qizhengKinElectionalDays === originalDays)!;
    const result = await prepareSingleTechniqueResults({ id: 'synthetic', params: item.params,
      settings: { qizhengkin: { ...item.options, qizhengKinElectionalDays: requestedDays } } }, ['qizhengkin'], {
      calculate: async () => ({ result: { ...item.pan, snapshot: item.snapshot } }),
    });
    expect(result.self.qizhengkin?.status).toBe('missing');
  });

  it('儒略闰日与公元前的参考结果可通过民用历日期校验', async () => {
    const legacy = JSON.parse(gunzipSync(readFileSync(resolve(process.cwd(), '../rust/horosa-contract/tests/data/v312-kinastro-civil.json.gz'))).toString());
    const cases = legacy.cases.filter((item: any) => item.request.kind === 'qizhengkin');
    for (const item of cases) {
      const result = await prepareSingleTechniqueResults({ id: item.id, params: item.request.params,
        settings: { qizhengkin: { qizhengKinCurrentYear: 2026 } } }, ['qizhengkin'], {
        calculate: async () => ({ result: item.result }),
      });
      expect(result.self.qizhengkin?.status, `${item.id}: ${result.self.qizhengkin?.content}`).toBe('ready');
      expect(result.self.qizhengkin?.content).toBe(item.result.snapshot);
    }
  });

  it('全局双日界改变时不能复用之前的结果', async () => {
    const first = oracle.cases.find(item => item.options.after23NewDay === 1 && item.options.lateZiHourUseNextDay === 1)!;
    const second = oracle.cases.find(item => item.options.after23NewDay === 0 && item.options.lateZiHourUseNextDay === 0)!;
    const source = { id: 'synthetic', params: first.params, settings: { qizhengkin: { qizhengKinCurrentYear: 2026 } } };
    const cache = createTechniqueComputationCache();
    const calculate = vi.fn(async (_kind, params) => {
      const item = params.after23NewDay ? first : second;
      return { result: { ...item.pan, snapshot: item.snapshot } };
    });
    const before = await prepareSingleTechniqueResults(source, ['qizhengkin'], { calculate, cache });
    expect(before.self.qizhengkin?.content).toBe(first.snapshot);
    localStorage.setItem('globalSetup', JSON.stringify({ dayBoundary: 'after24', lateZiHourMode: 'today' }));
    expect(pairComputationSignature(source, null, ['qizhengkin'])).not.toBe(before.signature);
    const after = await prepareSingleTechniqueResults(source, ['qizhengkin'], { calculate, cache });
    expect(after.self.qizhengkin?.content).toBe(second.snapshot);
    expect(calculate).toHaveBeenCalledTimes(2);
  });

  it('当前流时跨分钟时重新计算而不复用旧缓存', async () => {
    const item = oracle.cases.find(row => row.options.qizhengKinTransitMode === 'now')!;
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-10T04:00:00Z'));
    const source = { id: 'synthetic', params: item.params, settings: { qizhengkin: item.options } };
    const cache = createTechniqueComputationCache();
    const calculate = vi.fn(async () => ({ result: { ...item.pan, snapshot: item.snapshot } }));
    const before = await prepareSingleTechniqueResults(source, ['qizhengkin'], { calculate, cache });
    expect(before.self.qizhengkin?.status).toBe('ready');
    vi.advanceTimersByTime(60_000);
    expect(pairComputationSignature(source, null, ['qizhengkin'])).not.toBe(before.signature);
    const after = await prepareSingleTechniqueResults(source, ['qizhengkin'], { calculate, cache });
    expect(after.self.qizhengkin?.status).toBe('ready');
    expect(calculate).toHaveBeenCalledTimes(2);
  });
});
