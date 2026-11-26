import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { computeRelativeMount } from '../src/ai/relativeMountComputation';
import ashtakootaScores from './fixtures/ashtakoota-v314.json';

const cases: any[] = JSON.parse(readFileSync('tests/fixtures/ai-relative-mount-v313-oracle.json', 'utf8')).cases;
const byId = (id: string) => cases.find(item => item.id === id);
const stripHeader = (text: string) => text.slice(text.indexOf('\n[') + 1);
function setup(sidereal = false) {
  const suffix = sidereal ? 'sidereal' : 'default';
  const comp = byId(`compare-${suffix}`), composite = byId('composite-default');
  const influence = byId(`influence-${suffix}`), score = byId(`score-${suffix}`);
  const { inner, outer, relative: _relative, ...settings } = comp.params;
  // Test each reference case independently; composite should use the same settings as the pair.
  const combined = sidereal ? null : composite;
  const a = { ...inner, ...settings, name: '合成甲' }, b = { ...outer, name: '合成乙', hsys: 24, zodiacal: 0 };
  const native = vi.fn(async (method: string) => structuredClone(method === 'relative_compare' ? comp.snapshot.result : score.snapshot.result));
  const pc = vi.fn(async (operation: string, params: any) => {
    if (operation === 'astro.relative.chart') return structuredClone(params.date === inner.date ? comp.snapshot.result.inner : comp.snapshot.result.outer);
    return structuredClone(params.relative === 1 ? combined!.snapshot.result : influence.snapshot.result);
  });
  // This endpoint fixture supplies a scored response for formatter replay;
  // the birth-to-score calculation is verified separately over real HTTP.
  const ashtakoota = vi.fn(async (_params: any) => ({ ResultCode: 0, Result: structuredClone(ashtakootaScores.cases[0]!.expected) }));
  return { a, b, native, pc, ashtakoota, comp, composite, influence, score };
}

describe('双盘关系自动挂载', () => {
  it('合盘保留五项独立关系事实，合并时只写一次起盘信息', async () => {
    const { a, b, native, pc, ashtakoota, comp, composite, influence, score } = setup();
    const result = await computeRelativeMount(a, b, 'relative', { native, pc, ashtakoota });
    expect(result.missing).toEqual([]);
    expect(result.sections.map(section => [section.name, section.status])).toEqual([
      ['比较盘', 'ready'], ['组合盘', 'ready'], ['影响盘', 'ready'], ['关系量化', 'ready'], ['八重合', 'ready'],
    ]);
    expect(result.sections.slice(0, 4).map(section => section.content)).toEqual([comp, composite, influence, score].map(item => item.expected));
    const mounted = result.sections.map(section => section.contextContent ?? section.content);
    expect(mounted.slice(0, 4)).toEqual([comp.expected, ...[composite, influence, score].map(item => stripHeader(item.expected))]);
    expect(mounted[4]).toMatch(/^\[八重合\]\n合计 25\.5 \/ 36/);
    expect(result.content).toBe(mounted.join('\n\n'));
    expect(ashtakoota).toHaveBeenCalledWith({ inner: comp.params.inner, outer: comp.params.outer, siderealAyanamsa: '', maleSide: 'inner' });
    expect(native.mock.calls.map(call => call[0]).sort()).toEqual(['relative_compare', 'relative_score_auto']);
    expect(pc.mock.calls.map(call => call[1].relative).filter(value => value !== undefined).sort()).toEqual([1, 2]);
    expect(pc.mock.calls.filter(call => call[0] === 'astro.relative.chart')).toHaveLength(2);
  });

  it('按参考工具口径保留原始经纬度写法，含嵌套盘面信息', async () => {
    const { a, b, native, pc, ashtakoota } = setup();
    const result = await computeRelativeMount({ ...a, lon: '119e19', lat: '26n04' }, b, 'relative',
      { native, pc, ashtakoota, referenceCoordinates: true, serial: true });
    const comparison = result.sections[0];
    expect(comparison.status).toBe('ready');
    expect(comparison.content).toContain('星盘A经纬度：119e19 26n04');
    expect(comparison.content).toContain('经度：119e19， 纬度：26n04');
  });

  it('自动挂载的比较盘、组成盘和关系量化使用同一容许度设置', async () => {
    const { a, b, native, pc, ashtakoota } = setup();
    const options = { orbs: { Venus: 7 }, orbScale: 0.5 };
    await computeRelativeMount({ ...a, ...options }, b, 'relative', { native, pc, ashtakoota });

    expect(native).toHaveBeenCalledWith('relative_compare', expect.objectContaining(options));
    expect(native).toHaveBeenCalledWith('relative_score_auto', expect.objectContaining(options));
    for (const [, params] of pc.mock.calls) expect(params).toMatchObject(options);
  });

  it('比较盘按 A 的恒星黄道与古典口径计算两盘，保留两方完整正文', async () => {
    const { a, b, native, pc, comp } = setup(true);
    const result = await computeRelativeMount(a, b, 'synastry', { native, pc });
    expect(result.content).toBe(comp.expected);
    expect(result.content).toContain('[比较盘-星盘A]');
    expect(result.content).toContain('[比较盘-星盘B]');
    expect(native).toHaveBeenCalledWith('relative_compare', expect.objectContaining({ hsys: 3, zodiacal: 1,
      siderealAyanamsa: 'lahiri', termsVariant: 1, triplicity: 'Ptolemaic', westNodeType: 'true' }));
    expect(pc.mock.calls.filter(call => call[0] === 'astro.relative.chart').map(call => call[1].hsys)).toEqual([3, 3]);
  });

  it('组合盘独立键只请求组合结果', async () => {
    const { a, b, native, pc, ashtakoota, composite } = setup();
    expect((await computeRelativeMount(a, b, 'composite', { native, pc, ashtakoota })).content).toBe(composite.expected);
    expect(native).not.toHaveBeenCalled();
    expect(ashtakoota).not.toHaveBeenCalled();
    expect(pc).toHaveBeenCalledOnce();
  });

  it('赤纬反平行键乱序时按参考端星体顺序生成相同正文', async () => {
    const { a, b, native, pc, comp } = setup();
    const unordered = vi.fn(async (operation: string, params: any) => {
      const result = await pc(operation, params);
      if (operation === 'astro.relative.chart') result.declParallel.contraParallel = Object.fromEntries(Object.entries(result.declParallel.contraParallel).reverse());
      return result;
    });
    expect((await computeRelativeMount(a, b, 'synastry', { native, pc: unordered })).content).toBe(comp.expected);
  });

  it('单项失败如实标明缺项，其他真实盘面仍可使用', async () => {
    const { a, b, native, pc, ashtakoota } = setup();
    const partial = vi.fn(async (operation: string, params: any) => {
      if (operation === 'astro.relative' && params.relative === 2) throw Error('影响盘服务故障');
      return pc(operation, params);
    });
    const result = await computeRelativeMount(a, b, 'relative', { native, pc: partial, ashtakoota });
    expect(result.missing).toEqual(['影响盘']);
    expect(result.sections.map(section => [section.name, section.status])).toEqual([
      ['比较盘', 'ready'], ['组合盘', 'ready'], ['影响盘', 'missing'], ['关系量化', 'ready'], ['八重合', 'ready'],
    ]);
    expect(result.sections[2]?.content).toContain('影响盘服务故障');
    expect(result.content).toContain('[未提供] 影响盘：影响盘服务故障');
    expect(result.content).toContain('[关系量化]');
    expect(result.content).not.toContain('[影响图盘-星盘A]');
  });

  it('八重合按两盘性别确定男方，拒绝返回错误男方的评分', async () => {
    const { a, b, native, pc, ashtakoota } = setup();
    const birthA = { ...a, gender: 'female' }, birthB = { ...b, gender: 'male' };
    ashtakoota.mockResolvedValueOnce({ ResultCode: 0, Result: ashtakootaScores.cases[1]!.expected });
    const valid = await computeRelativeMount(birthA, birthB, 'relative', { native, pc, ashtakoota });
    expect(ashtakoota).toHaveBeenLastCalledWith(expect.objectContaining({ maleSide: 'outer' }));
    expect(valid.sections.at(-1)?.content).toContain('男方:星盘 B');
    const invalid = await computeRelativeMount(birthA, birthB, 'relative', { native, pc, ashtakoota });
    expect(invalid.missing).toEqual(['八重合']);
    expect(invalid.content).not.toContain('[八重合]');
    expect(invalid.content).toContain('[关系量化]');
  });

  it('损坏或不属于当前对象的盘面不能作为比较盘正文', async () => {
    const { a, b, native, pc } = setup();
    for (const mutate of [
      (chart: any) => { chart.params.birth = '2001-01-01 12:34:56'; },
      (chart: any) => { chart.params.hsys = 9; },
      (chart: any) => { chart.chart.houses.pop(); },
      (chart: any) => { chart.chart.objects.find((row: any) => row.id === 'Sun').lon += 5; },
    ]) {
      const bad = vi.fn(async (operation: string, params: any) => {
        const result = await pc(operation, params);
        if (operation === 'astro.relative.chart' && params.date === a.date) mutate(result);
        return result;
      });
      await expect(computeRelativeMount(a, b, 'synastry', { native, pc: bad })).rejects.toThrow();
    }
  });

  it('无效出生资料和取消不会返回已过时结果', async () => {
    const { a, b, native, pc } = setup();
    await expect(computeRelativeMount({ ...a, date: '1900-02-29' }, b, 'relative', { native, pc })).rejects.toThrow();
    expect(native).not.toHaveBeenCalled(); expect(pc).not.toHaveBeenCalled();
    const stop = new AbortController(); stop.abort();
    await expect(computeRelativeMount(a, b, 'relative', { native, pc, signal: stop.signal })).rejects.toThrow('取消');
  });
});
