import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { computeTransformedMount, transformedMountSettingsFingerprint } from '../src/ai/transformedMountComputation';
import { __resetClassicalGlobalsCacheForTest } from '../src/renderers/astroClassical/classicalChartGlobals';
import { saveDraconicHouseMode } from '../src/direction/draconicHouseSettings';
import { v315DerivedSnapshotExpected } from './support/westernSnapshotReference';

const cases: any[] = JSON.parse(readFileSync(path.resolve(process.cwd(), 'tests/fixtures/ai-transformed-mount-v313-oracle.json'), 'utf8')).cases;
afterEach(() => { localStorage.clear(); __resetClassicalGlobalsCacheForTest(); });
function setup(item: any) {
  const source = { params: { ...item.params }, settings: {} };
  const result = structuredClone(item.result);
  result.chart.params.siderealAyanamsa = item.params.siderealAyanamsa || '';
  if (item.params.westNodeType) result.chart.params.westNodeType = item.params.westNodeType;
  const invoke = vi.fn(async (_endpoint?: string, _payload?: any): Promise<any> => result);
  return { source, invoke };
}
describe('调波盘和龙盘独立挂载', () => {
  it.each(cases)('$id 使用同源真实派生盘与专属表', async item => {
    const { source, invoke } = setup(item);
    const content = await computeTransformedMount(source, source.params, item.method, { invoke });
    expect(content).toBe(v315DerivedSnapshotExpected(item.expected));
    expect(invoke).toHaveBeenCalledWith('astro_predictive_native', expect.objectContaining({ method: item.method,
      params: expect.objectContaining(item.method === 'harmonic' ? { harmonic: item.params.harmonic, orb: 2 } : { draconicHouses: item.params.draconicHouses, orb: 2 }) }));
  });
  it('没有显式阶数时使用参考页 H9', async () => {
    const { source, invoke } = setup(cases[0]); delete source.params.harmonic;
    await expect(computeTransformedMount(source, source.params, 'harmonic', { invoke })).resolves.toContain('调波数：H9');
    expect(invoke).toHaveBeenCalledWith('astro_predictive_native', expect.objectContaining({ params: expect.objectContaining({ harmonic: 9 }) }));
  });
  it.each([0, -1, 361, 1.5, '', '2.5', '1e2', 'abc', true, false, NaN])('无效调波阶数 %s 不能发出或显示结果', async value => {
    const { source, invoke } = setup(cases[0]);
    await expect(computeTransformedMount(source, { ...source.params, harmonic: value }, 'harmonic', { invoke })).rejects.toThrow();
    expect(invoke).not.toHaveBeenCalled();
  });
  it('秒级经纬与已归一化的同源坐标一致时保留秒精度', async () => {
    const item = cases.find(c => c.id === 'h1');
    const { source, invoke } = setup(item);
    const params = { ...source.params, date: '1987-03-15', lat: 39 + 54 / 60 + 21 / 3600, lon: 116 + 24 / 60 + 18 / 3600 };
    await expect(computeTransformedMount(source, params, 'harmonic', { invoke })).resolves.toBe(v315DerivedSnapshotExpected(item.expected));
    expect(invoke).toHaveBeenCalledWith('astro_predictive_native', expect.objectContaining({ params: expect.objectContaining({ lat: '39n54:21', lon: '116e24:18' }) }));
    await expect(computeTransformedMount(source, { ...params, lat: 39 }, 'harmonic', { invoke })).rejects.toThrow('不一致');
  });
  it.each(['harmonic', 'draconic'] as const)('%s 保留与实际计算坐标相等的十进制档案值', async method => {
    const { source, invoke } = setup(cases.find(item => item.method === method));
    const params = { ...source.params, lat: 30, lon: 120 };
    const archived = { ...source, params };
    Object.assign((await invoke()).chart.params, { lat: '30n00', lon: '120e00' });

    await expect(computeTransformedMount(archived, params, method, { invoke })).resolves.toContain('经度：120， 纬度：30');
    expect(invoke).toHaveBeenLastCalledWith('astro_predictive_native', expect.objectContaining({
      params: expect.objectContaining({ lat: '30n00', lon: '120e00' }),
    }));
  });
  it.each(['harmonic', 'draconic'] as const)('%s 按档案中的明确十进制经纬值计算', async method => {
    const { source, invoke } = setup(cases.find(item => item.method === method));
    const coordinates = { lat: '39.913777', lon: '116.413311' };
    const archived = { ...source, params: { ...source.params, ...coordinates } };
    const params = { ...source.params, lat: Number(coordinates.lat), lon: Number(coordinates.lon) };
    Object.assign((await invoke()).chart.params, coordinates);

    await expect(computeTransformedMount(archived, params, method, { invoke })).resolves.toContain('经度：116.413311， 纬度：39.913777');
    expect(invoke.mock.calls.at(-1)![1].params).toMatchObject(coordinates);
  });
  it('龙盘显式口径非法时拒绝，不回落整宫', async () => {
    const item = cases.find(c => c.id === 'dragon-whole-mean');
    const { source, invoke } = setup(item);
    await expect(computeTransformedMount(source, { ...source.params, draconicHouses: 'other' }, 'draconic', { invoke })).rejects.toThrow();
    expect(invoke).not.toHaveBeenCalled();
  });
  it('未存入命盘的龙盘口径跟随当前页面设置，改变设置必须变更缓存指纹', async () => {
    const item = cases.find(c => c.id === 'dragon-shift-true');
    const { source, invoke } = setup(item); delete source.params.draconicHouses;
    const first = transformedMountSettingsFingerprint(['draconic']);
    saveDraconicHouseMode('shift');
    expect(transformedMountSettingsFingerprint(['draconic'])).not.toEqual(first);
    expect(transformedMountSettingsFingerprint(['natal'])).toBeNull();
    const content = await computeTransformedMount(source, source.params, 'draconic', { invoke });
    expect(content).toContain('宫位口径：本命宫头平移(保留分宫制)');
    expect(invoke).toHaveBeenCalledWith('astro_predictive_native', expect.objectContaining({ params: expect.objectContaining({ draconicHouses: 'shift' }) }));
  });
  it('拒绝缺字段、来源不符或并未按所选算法计算的盘', async () => {
    const item = cases.find(c => c.id === 'default-h9');
    for (const mutate of [
      (r: any) => { r.chart.params.birth = '2000-01-02 12:34:56'; },
      (r: any) => { r.chart.params.lon = '120e00'; },
      (r: any) => { delete r.chart.params.zodiacal; },
      (r: any) => { r.chart.chart.houses.pop(); },
      (r: any) => { r.chart.chart.houses[0].lon = null; },
      (r: any) => { delete r.chart.chart.isDiurnal; },
      (r: any) => { r.positions = r.positions.filter((p: any) => p.id !== 'Neptune'); },
      (r: any) => { r.positions[0].natalLon = null; },
      (r: any) => { r.positions[0].lon += 1; r.chart.chart.objects.find((p: any) => p.id === r.positions[0].id).lon += 1; },
      (r: any) => { r.harmonic = 10; },
      (r: any) => { delete r.conjunctions; },
      (r: any) => { delete r.chart.aspects.normalAsp; },
      (r: any) => { delete r.chart.receptions.normal; },
    ]) {
      const { source, invoke } = setup(item), result = await invoke(); mutate(result); invoke.mockResolvedValue(result);
      expect(await computeTransformedMount(source, source.params, 'harmonic', { invoke }).then(() => false, () => true)).toBe(true);
    }
  });
  it('龙盘必须有真实北交点，且结果与宫位口径一致', async () => {
    const item = cases.find(c => c.id === 'dragon-shift-true');
    for (const mutate of [
      (r: any) => { r.nodeLon = null; },
      (r: any) => { r.chart.chart.objects.find((p: any) => p.id === 'North Node').lon = 1; },
      (r: any) => { r.chart.params.draconicHouses = 'whole'; },
      (r: any) => { r.chart.params.westNodeType = 'mean'; },
    ]) {
      const { source, invoke } = setup(item), result = await invoke(); mutate(result); invoke.mockResolvedValue(result);
      expect(await computeTransformedMount(source, source.params, 'draconic', { invoke }).then(() => false, () => true)).toBe(true);
    }
  });
  it('取消后不发请求或返回迟到结果', async () => {
    const { source, invoke } = setup(cases[0]);
    const stopped = new AbortController(); stopped.abort();
    await expect(computeTransformedMount(source, source.params, 'harmonic', { invoke, signal: stopped.signal })).rejects.toThrow('取消');
    expect(invoke).not.toHaveBeenCalled();
    const pending = new AbortController();
    const task = computeTransformedMount(source, source.params, 'harmonic', { invoke, signal: pending.signal });
    pending.abort();
    await expect(task).rejects.toThrow('取消');
  });
});
