import { beforeEach, describe, expect, it, vi } from 'vitest';
import oracle from './fixtures/ai-babylon-mount-v313-oracle.json';
import * as Babylon from '../src/platform/babylon';
import { invokeUniversalBackendRpc } from '../src/platform/tauriBridge';
import { __resetClassicalGlobalsCacheForTest, setClassicalChartGlobal } from '../src/renderers/astroClassical/classicalChartGlobals';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {clearBabylonSkyCache} from '../src/platform/babylon/babylonSkyStore';
import {buildBabylonSkySection} from '../src/platform/babylon/babylonSkyText';
const skyFixture=JSON.parse(readFileSync(resolve(process.cwd(),'../rust/horosa-western/test-data/babylon-tables-v314.json'),'utf8')).cases[0].result;

vi.mock('../src/platform/tauriBridge', () => ({
  invokeUniversalBackendRpc: vi.fn(), calculateChartNative: vi.fn(), isTauri: vi.fn(), invokeRustBackend: vi.fn(),
}));

const api = Babylon as any;
const cases: any[] = oracle.cases;
beforeEach(() => {
  vi.resetAllMocks();
  localStorage.clear();
  __resetClassicalGlobalsCacheForTest();
  clearBabylonSkyCache();
});

function useReferenceEphemeris(item: any) {
  vi.mocked(invokeUniversalBackendRpc).mockImplementation(async (endpoint: string, input: any) => {
    if(endpoint==='astroextra/babylontables')return {ResultCode:0,Result:structuredClone(skyFixture)} as any;
    expect(endpoint).toBe('astroextra/ephemeris');
    const row = item.requests.slice(1).find((entry: any) => JSON.stringify(entry.input) === JSON.stringify(input));
    if (!row) throw Error(`unexpected ephemeris request ${JSON.stringify(input)}`);
    return { ResultCode: 0, Result: structuredClone(row.result) } as any;
  });
}

describe('巴比伦命盘自动挂载', () => {
  it.each(cases)('$id 毕宿锚实际盘及历象完整正文与参考端一致', async item => {
    expect(typeof api.babylonMountParams).toBe('function');
    expect(typeof api.buildBabylonMountSnapshot).toBe('function');
    useReferenceEphemeris(item);
    const params = { ...item.birth, ...item.settings };
    const { cid, ...referenceRequest } = item.requests[0].input;
    expect(api.babylonMountParams(params)).toEqual(referenceRequest);
    const text = await api.buildBabylonMountSnapshot(structuredClone(item.requests[0].result), params);
    expect(text).toBe(`${item.expected}\n${buildBabylonSkySection(skyFixture).join('\n')}`);
    expect(vi.mocked(invokeUniversalBackendRpc).mock.calls).toHaveLength(item.requests.length);
  });

  it('拒绝错盘、错误黄道口径和缺失七曜', async () => {
    expect(typeof api.buildBabylonMountSnapshot).toBe('function');
    const item = cases[0];
    const params = { ...item.birth, ...item.settings };
    const chart = item.requests[0].result;
    const broken = [
      { ...chart, params: { ...chart.params, birth: '1989-12-30 12:00:00' } },
      { ...chart, params: { ...chart.params, zone: '+09:00' } },
      { ...chart, params: { ...chart.params, lat: '25n04' } },
      { ...chart, params: { ...chart.params, hsys: null } },
      { ...chart, chart: { ...chart.chart, zodiacal: 'Tropical' } },
      { ...chart, chart: { ...chart.chart, siderealAyanamsa: 'lahiri' }, params: { ...chart.params, siderealAyanamsa: 'lahiri' } },
      { ...chart, params: { ...chart.params, siderealAyanamsa: 'lahiri' } },
      { ...chart, chart: { ...chart.chart, objects: chart.chart.objects.filter((row: any) => row.id !== 'Moon') } },
      { ...chart, chart: { ...chart.chart, objects: chart.chart.objects.map((row: any) => row.id === 'Sun' ? { ...row, lon: null } : row) } },
    ];
    for (const bad of broken) await expect(api.buildBabylonMountSnapshot(bad, params)).rejects.toThrow();
    expect(invokeUniversalBackendRpc).not.toHaveBeenCalled();
  });

  it('历象或新增天象未取到时拒绝就绪；公元前不要求旧历象但仍须取得真实天象', async () => {
    expect(typeof api.buildBabylonMountSnapshot).toBe('function');
    const item = cases[0];
    vi.mocked(invokeUniversalBackendRpc).mockRejectedValue(Error('service unavailable'));
    await expect(api.buildBabylonMountSnapshot(item.requests[0].result, item.birth)).rejects.toThrow(/历象/);
    const bce = cases.find(row => row.id === 'bce');
    await expect(api.buildBabylonMountSnapshot(bce.requests[0].result, { ...bce.birth, ...bce.settings })).rejects.toThrow();
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({ResultCode:0,Result:skyFixture} as any);
    expect(await api.buildBabylonMountSnapshot(bce.requests[0].result, { ...bce.birth, ...bce.settings })).toBe(`${bce.expected}\n${buildBabylonSkySection(skyFixture).join('\n')}`);
  });

  it('历象结构无效或逐日升落失败时拒绝不完整正文', async () => {
    const item = cases[0];
    const params = { ...item.birth, ...item.settings };
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({ ResultCode: 0, Result: {} } as any);
    await expect(api.buildBabylonMountSnapshot(item.requests[0].result, params)).rejects.toThrow(/历象/);
    vi.mocked(invokeUniversalBackendRpc).mockReset();
    vi.mocked(invokeUniversalBackendRpc).mockImplementation(async (_endpoint: string, input: any) => {
      if (input.date === item.requests[1].input.date) return { ResultCode: 0, Result: item.requests[1].result } as any;
      throw Error('daily rise/set unavailable');
    });
    await expect(api.buildBabylonMountSnapshot(item.requests[0].result, params)).rejects.toThrow(/升落/);
  });

  it('古典口径改变时请求与缓存指纹同步改变', () => {
    expect(typeof api.babylonSettingsFingerprint).toBe('function');
    const params = cases[0].birth;
    const before = api.babylonSettingsFingerprint(params);
    setClassicalChartGlobal('topocentricMoon', 1);
    expect(api.babylonMountParams(params).topocentricMoon).toBe(1);
    expect(api.babylonSettingsFingerprint(params)).not.toBe(before);
  });

  it('全局月亮视差在排盘后改变时不把旧盘作为新口径使用', async () => {
    const item = cases[0];
    setClassicalChartGlobal('topocentricMoon', 1);
    await expect(api.buildBabylonMountSnapshot(item.requests[0].result, item.birth)).rejects.toThrow(/视差/);
    expect(invokeUniversalBackendRpc).not.toHaveBeenCalled();
  });
});
