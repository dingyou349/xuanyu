import { afterEach, describe, expect, it, vi } from 'vitest';
import { calcZiwei } from '../src/platform/zeri/ZiweiCalc.js';
import * as mount from '../src/ai/ziweiMountSnapshot';
import { calculateChartNative } from '../src/platform/tauriBridge';

const invoke = vi.hoisted(() => vi.fn());
vi.mock('@tauri-apps/api/core', () => ({ invoke }));
const base = { date: '1988-05-20', time: '23:30:00', zone: '+08:00', lat: 31.2, lon: 121.5,
  latitude: 31.2, longitude: 121.5, gender: 0, timeAlg: 1, after23NewDay: 1, lateZiHourUseNextDay: 1 };
const javaResult = () => {
  const chart = calcZiwei(base, { ...base, lateZi: 'global', yearBoundary: 'lunar_1_1', includeBazi: true });
  return { chart: { ...chart, birth: `${base.date} ${base.time}`, referenceMarker: true },
    patterns: [{ name: '参考 Java 格局', broken: false }] };
};

afterEach(() => {
  delete window.__TAURI_INTERNALS__;
  delete window.__TAURI__;
  vi.unstubAllGlobals();
  invoke.mockReset();
  localStorage.clear();
});

describe('紫微自动挂载的 Java 兼容路径', () => {
  it('默认盘保留 Java 安星和格局，同时传递日界选项', async () => {
    const compute = (mount as any).calculateZiweiMountChart;
    expect(typeof compute).toBe('function');
    let submitted: any;
    const response = javaResult();
    const output = await compute(base, undefined, async (payload: any) => { submitted = payload; return { result: response }; });
    expect(output.result.chart.referenceMarker).toBe(true);
    expect(output.result.patterns).toEqual([{ name: '参考 Java 格局', broken: false }]);
    expect(submitted.params.options).toEqual({ timeAlg: 1, after23NewDay: true, lateZiHourUseNextDay: true });
    expect(submitted.contractZiwei).toBe(true);
  });

  it('自定义传本重排使用同一日界，并替换不匹配的 Java 格局', async () => {
    const compute = (mount as any).calculateZiweiMountChart;
    const output = await compute({ ...base, lateZi: 'midnight_split' }, undefined,
      async () => ({ result: javaResult() }));
    expect(output.result.chart.bazi.bazi.day.ganzi).toBe('乙亥');
    expect(output.result.chart.bazi.bazi.time.ganzi).toBe('戊子');
    expect(output.result.patterns.some((p: any) => p.name === '参考 Java 格局')).toBe(false);
  });

  it('非默认和自定义四化必须把完整有效表送到 Java 引擎', async () => {
    const compute = (mount as any).calculateZiweiMountChart;
    for (const settings of [{ sihuaSchool: 'quanshu' },
      { sihuaSchool: 'custom', sihuaCustomTable: { 戊: ['贪狼', '太阴', '右弼', '巨门'] } }]) {
      let submitted: any;
      await compute({ ...base, ...settings }, undefined, async (payload: any) => { submitted = payload; return { result: javaResult() }; });
      const table = JSON.parse(submitted.params.options.sihua);
      expect(Object.keys(table)).toHaveLength(10);
      expect(table.戊).toEqual(settings.sihuaSchool === 'custom' ? ['贪狼', '太阴', '右弼', '巨门'] : ['贪狼', '太阴', '右弼', '天机']);
    }
    await expect(compute({ ...base, sihuaSchool: 'custom', sihuaCustomTable: { 戊: ['巨门'] } }, undefined,
      async () => ({ result: javaResult() }))).rejects.toThrow(/四化/);
  });

  it('后端错误与不完整结果均明示，不能回退到另一张盘', async () => {
    const compute = (mount as any).calculateZiweiMountChart;
    await expect(compute(base, undefined, async () => { throw Error('服务离线'); })).rejects.toThrow('服务离线');
    await expect(compute(base, undefined, async () => ({ result: { chart: { houses: [] }, patterns: [] } })))
      .rejects.toThrow(/十二宫/);
    const incomplete = javaResult();
    delete incomplete.chart.bazi;
    await expect(compute(base, undefined, async () => ({ result: incomplete }))).rejects.toThrow(/四柱/);
    const wrongBirth = javaResult();
    wrongBirth.chart.birth = '2000-01-01 00:00:00';
    await expect(compute(base, undefined, async () => ({ result: wrongBirth }))).rejects.toThrow(/生辰/);
    await expect(compute({ ...base, tianmaBasis: '不存在' }, undefined, async () => ({ result: javaResult() })))
      .rejects.toThrow(/天马|tianmaBasis/);
  });

  it('HTTP 与 Tauri 通过同一契约及选项', async () => {
    const body = { kind: 'ziwei', name: '测试', contractZiwei: true, params: { ...base, gender: 'female',
      options: { timeAlg: 1, after23NewDay: false, lateZiHourUseNextDay: true, sihua: '{"表":"示例"}' } } };
    let sent: any;
    vi.stubGlobal('fetch', vi.fn(async (_url, init) => { sent = JSON.parse(init.body); return { ok: true, json: async () => ({ result: javaResult() }) }; }));
    await calculateChartNative(body as any);
    expect(sent.params.options).toEqual(body.params.options);
    window.__TAURI_INTERNALS__ = {};
    invoke.mockResolvedValue({ result: javaResult() });
    await calculateChartNative(body as any);
    expect(invoke.mock.calls[0][0]).toBe('calculate_contract_chart');
    expect(invoke.mock.calls[0][1].params.options).toEqual(body.params.options);
  });
});
