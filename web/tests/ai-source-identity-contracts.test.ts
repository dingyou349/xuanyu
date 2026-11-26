/** Capability suite; original regression sections are tracked in scripts/test-maintenance/suite-migrations.json. */
import { describe, expect, it, afterEach, vi } from "vitest";
import { prepareSingleTechniqueResults, sourceParams } from "../src/ai/pairComputation";
import pcFixture from "../../pc-contract/fixtures/complete-natal.json";
import moduleResults from "./fixtures/module-results.json";
import indiaNatal from "./fixtures/ai-india-natal-synthetic.json";
import * as native from "../src/direction/astroPredictiveNativeRpc";
import * as bridge from "../src/platform/tauriBridge";
import oracle from "./fixtures/ai-pure-predictive-automatic-v3132-oracle.json";
import { extractChartTechniqueContext } from "../src/aiTechniqueContext";
import { sourceSignature } from "../src/ai/sourceIdentity";
import { __resetAiSnapshots, collectAiSnapshots, registerAiSnapshot } from "../src/ai/snapshotRegistry";
import { __resetTechniqueSnapshots, saveTechniqueSnapshot, resolveTechniqueSnapshotForChart, setDirectionSnapshotSource } from "../src/ai/techniqueSnapshots";

describe("ai-natal-mount-source-validation", () => {
const astroSource = {
  id: 'synthetic-natal',
  params: { date: '2000-01-01', time: '12:34:56', zone: '+08:00', latitude: 26 + 4 / 60, longitude: 119 + 19 / 60 },
};
const indiaSource = {
  id: 'synthetic-india',
  params: { date: '1990-01-01', time: '12:00:00', zone: '+08:00', latitude: 39.9, longitude: 116.4 },
};
const astro = pcFixture.result.primary.response.Result;
// Full synthetic core positions and houses, with the existing compact
// formatter fixture for optional Jyotish sections.
const india = { ...moduleResults.india, ...indiaNatal };
const calculate = (result: unknown) => async () => ({ result });

describe('本命挂载结果来源', () => {
  it('正常星盘及印度盘来自所选出生资料', async () => {
    const west = await prepareSingleTechniqueResults(astroSource, ['astrochart'], { calculate: calculate(astro) });
    const vedic = await prepareSingleTechniqueResults(indiaSource, ['indiachart'], { calculate: calculate(india) });
    expect(west.self.astrochart?.status, west.self.astrochart?.content).toBe('ready');
    expect(vedic.self.indiachart?.status, vedic.self.indiachart?.content).toBe('ready');
  });

  it.each([
    ['astrochart', astroSource, astro],
    ['indiachart', indiaSource, india],
  ])('%s 不得把另一时刻、地点或不完整盘面作为当前命盘', async (key, source, result) => {
    const original = structuredClone(result) as any;
    const wrongTime = structuredClone(original);
    wrongTime.params.birth = '2001-01-01 12:00:00';
    const wrongPlace = structuredClone(original);
    wrongPlace.params.lat = '10n00';
    const wrongChartPlace = structuredClone(original);
    wrongChartPlace.chart.geo.lat = 10;
    const noSun = structuredClone(original);
    noSun.chart.objects = noSun.chart.objects.filter((item: any) => item.id !== 'Sun');
    const noHouses = structuredClone(original);
    noHouses.chart.houses = [];
    for (const changed of [wrongTime, wrongPlace, wrongChartPlace, noSun, noHouses]) {
      const actual = await prepareSingleTechniqueResults(source, [key], { calculate: calculate(changed) });
      expect(actual.self[key]?.status).toBe('missing');
    }
  });

  it('印度盘不能把忽略宫制、岁差或交点选项的回包当作当前结果', async () => {
    const source = { ...indiaSource, settings: { india: { chartnum: 9, indiaHsys: 7, indiaAyanamsa: 'raman', indiaNodeType: 'true' } } };
    const matching = structuredClone(india) as any;
    Object.assign(matching.params, { chartnum: 9, hsys: 7, ayanamsa: 'raman', nodeType: 'true' });
    const good = await prepareSingleTechniqueResults(source, ['indiachart'], { calculate: calculate(matching) });
    expect(good.self.indiachart?.status, good.self.indiachart?.content).toBe('ready');
    for (const [field, value] of [['chartnum', 1], ['hsys', 0], ['ayanamsa', 'lahiri'], ['nodeType', 'mean']] as const) {
      const wrong = structuredClone(matching);
      wrong.params[field] = value;
      const actual = await prepareSingleTechniqueResults(source, ['indiachart'], { calculate: calculate(wrong) });
      expect(actual.self.indiachart?.status, field).toBe('missing');
    }
  });

  it('恒星黄道本命盘不得挂载另一岁差制的回包', async () => {
    const source = { ...astroSource, settings: { astrology: { zodiacal: 1, siderealAyanamsa: 'raman' } } };
    const matching = structuredClone(astro) as any;
    Object.assign(matching.params, { zodiacal: 'Sidereal', siderealAyanamsa: 'raman' });
    const good = await prepareSingleTechniqueResults(source, ['astrochart'], { calculate: calculate(matching) });
    expect(good.self.astrochart?.status, good.self.astrochart?.content).toBe('ready');
    matching.params.siderealAyanamsa = 'lahiri';
    const wrong = await prepareSingleTechniqueResults(source, ['astrochart'], { calculate: calculate(matching) });
    expect(wrong.self.astrochart?.status).toBe('missing');
  });

  it('印度盘使用所选流派的默认宫制和岁差，并让印度交点选项优先于西盘设置', async () => {
    const source = { ...indiaSource, params: { ...indiaSource.params, hsys: 1, nodeType: 'mean' },
      settings: { india: { indiaSchool: 'kp', indiaNodeType: 'true' } } };
    let received: any;
    const matching = structuredClone(india) as any;
    Object.assign(matching.params, { hsys: 3, ayanamsa: 'krishnamurti', nodeType: 'true' });
    const actual = await prepareSingleTechniqueResults(source, ['indiachart'], { calculate: async (_kind, params) => {
      received = params;
      return { result: matching };
    } });
    expect(received).toMatchObject({ hsys: 3, indiaHsys: 3, indiaAyanamsa: 'krishnamurti', nodeType: 'true', zodiacal: 1 });
    expect(actual.self.indiachart?.status, actual.self.indiachart?.content).toBe('ready');
    expect(actual.self.indiachart?.content).toContain('Krishnamurti');
  });
});
});

describe("ai-predictive-natal-source-validation", () => {
afterEach(() => vi.restoreAllMocks());

// A complete real core response is reused only to prove that a response from
// a different source is rejected before any derived calculation is requested.
const natal = oracle.cases[0]!;
const keys = ['planetaryages', 'yearsystem129', 'decennials', 'zodialrelease', 'zodiacalrelease',
  'agepoint', 'distributions', 'prog', 'vedicprog', 'jaynesprog', 'planetaryarc', 'extrareturns',
  'returntimeline', 'prenatalsyzygy', 'ephemeris', 'profection', 'solararc', 'solarreturn', 'lunarreturn', 'givenyear'];

describe('星运自动挂载核对本命回包身份', () => {
  it.each(keys)('%s 在出生日期不同时拒绝旧盘并停止后续请求', async key => {
    const source = { ...natal.source, params: { ...natal.source.params, date: '1990-01-01' } };
    const calculate = vi.fn(async () => ({ params: source.params, result: structuredClone(natal.chart) }));
    const rpc = vi.spyOn(native, 'invokeAstroPredictiveNative');
    const backend = vi.spyOn(bridge, 'invokeUniversalBackendRpc');
    const chart = vi.spyOn(bridge, 'calculateChartNative');
    const result = await prepareSingleTechniqueResults(source, [key], { calculate });
    expect(result.self[key]?.status).toBe('missing');
    expect(result.self[key]?.content).toContain('本命盘来源');
    expect(rpc).not.toHaveBeenCalled();
    expect(backend).not.toHaveBeenCalled();
    expect(chart).not.toHaveBeenCalled();
  });

  it.each([
    ['时刻', { time: '12:34:55' }], ['时区', { zone: '+07:00' }],
    ['经度', { longitude: 118 }], ['纬度', { latitude: 25 }],
    ['宫制', { hsys: 0 }], ['黄道', { zodiacal: 1 }],
  ])('本命%s不同也不能使用回包', async (_name, patch) => {
    const source = { ...natal.source, params: { ...natal.source.params, ...patch } };
    const calculate = vi.fn(async () => ({ params: source.params, result: structuredClone(natal.chart) }));
    const result = await prepareSingleTechniqueResults(source, ['planetaryages'], { calculate });
    expect(result.self.planetaryages?.status).toBe('missing');
  });

  it('缺少真实宫位或行星的本命回包不能作为完整星运上下文', async () => {
    const result = structuredClone(natal.chart);
    result.chart.houses = [];
    const calculate = vi.fn(async () => ({ params: natal.source.params, result }));
    const mounted = await prepareSingleTechniqueResults(natal.source, ['planetaryages'], { calculate });
    expect(mounted.self.planetaryages?.status).toBe('missing');
    expect(mounted.self.planetaryages?.content).toContain('缺少完整星体或十二宫');
  });
});
});

describe("ai-qizheng-snapshot-source-isolation", () => {
const first = { kind: 'astrology', name: '合成甲', params: { date: '1990-05-18', time: '16:30:00' }, result: {} };
const second = { kind: 'astrology', name: '合成乙', params: { date: '1991-05-18', time: '16:30:00' }, result: {} };

afterEach(() => { __resetAiSnapshots(); __resetTechniqueSnapshots(); });

describe.each([
  { key: 'qizheng', module: 'guolao', id: 'qizheng.chart', title: '果老' },
  { key: 'qizhengkin', module: 'qizhengkin', id: 'qizhengkin.chart', title: '坚七政' },
])('$title 快照来源隔离', ({ key, module, id, title }) => {
  it('按命盘查看时不采用没有来源的旧快照', () => {
    saveTechniqueSnapshot(module, '来源不明的持久化结果');
    registerAiSnapshot(id, () => ({ id, title, text: '来源不明的页面结果' }));
    expect(collectAiSnapshots(second).map(item => item.text)).not.toContain('来源不明的持久化结果');
    expect(collectAiSnapshots(second).map(item => item.text)).not.toContain('来源不明的页面结果');
    const context = extractChartTechniqueContext(second, [key]);
    expect(context.fullText).not.toContain('来源不明的持久化结果');
    expect(context.fullText).not.toContain('来源不明的页面结果');
  });

  it('只向同一来源提供有标记的持久化和页面结果', () => {
    const signature = sourceSignature(first);
    saveTechniqueSnapshot(module, '甲盘持久化结果', { sourceSignature: signature });
    registerAiSnapshot(id, () => ({ id, title, text: '甲盘页面结果', sourceSignature: signature }));
    expect(collectAiSnapshots(first).map(item => item.text)).toEqual(expect.arrayContaining(['甲盘持久化结果', '甲盘页面结果']));
    expect(collectAiSnapshots(second).map(item => item.text)).not.toContain('甲盘持久化结果');
    expect(collectAiSnapshots(second).map(item => item.text)).not.toContain('甲盘页面结果');
    expect(extractChartTechniqueContext(first, [key]).fullText).toContain('甲盘页面结果');
    expect(extractChartTechniqueContext(second, [key]).fullText).not.toContain('甲盘页面结果');
  });
});
});

describe("ai-snapshot-source-isolation", () => {
const first = { name: '合成甲', kind: 'astrology', params: { date: '2000-01-01', longitude: 120 }, result: {} };
const second = { name: '合成乙', kind: 'astrology', params: { date: '2001-02-03', longitude: 121 }, result: {} };

afterEach(() => __resetTechniqueSnapshots());

describe('已标注来源的技法快照', () => {
  it('非推运技法不能把其他命盘的快照附到当前命盘', () => {
    const record = saveTechniqueSnapshot('sixyao', '乙的六爻结果', { sourceSignature: sourceSignature(second) })!;
    expect(resolveTechniqueSnapshotForChart('sixyao', first)).toBeNull();
    for (const options of [{ includeMountedSnapshots: false }, { snapshots: [record], includeMountedSnapshots: false }]) {
      const context = extractChartTechniqueContext(first, ['sixyao'], options);
      expect(context.fullText).not.toContain('乙的六爻结果');
      expect(context.missingTechniques).toContain('周易六爻纳甲');
    }
    expect(resolveTechniqueSnapshotForChart('sixyao', second)?.content).toBe('乙的六爻结果');
  });

  it('无效或缺失来源的六爻快照不能挂到任意命盘', () => {
    saveTechniqueSnapshot('sixyao', '无效来源的结果', { sourceSignature: null });
    expect(resolveTechniqueSnapshotForChart('sixyao', first)).toBeNull();
    saveTechniqueSnapshot('sixyao', '旧版结果');
    expect(resolveTechniqueSnapshotForChart('sixyao', first)).toBeNull();
  });

  it('六爻各旧别名都要求来源，推运的独立屏蔽不会阻止六爻写入', () => {
    for (const alias of ['sixyao', 'guazhan', 'liuyao']) {
      __resetTechniqueSnapshots();
      saveTechniqueSnapshot(alias, '旧别名结果');
      expect(resolveTechniqueSnapshotForChart('sixyao', first)).toBeNull();
    }
    __resetTechniqueSnapshots();
    setDirectionSnapshotSource(null);
    saveTechniqueSnapshot('sixyao', '已确认的结果', { sourceSignature: sourceSignature(first) });
    expect(resolveTechniqueSnapshotForChart('sixyao', first)?.content).toBe('已确认的结果');
  });
});
});

describe("ai-mount-coordinates", () => {
const base = { kind: 'astrology', params: { date: '2000-01-01', time: '12:34:56', zone: '+08:00' } };
describe('挂载来源经纬度', () => {
  it.each([
    [26.0764, 119.3152, 26.0764, 119.3152],
    ['-26.0764', '-119.3152', -26.0764, -119.3152],
    ['26n04', '119e19', 26 + 4 / 60, 119 + 19 / 60],
    ['26S04', '119W19', -(26 + 4 / 60), -(119 + 19 / 60)],
    ['90n00', '180w00', 90, -180],
  ])('兼容数值、小数和度分坐标 %s / %s', (lat, lon, expectedLat, expectedLon) => {
    const params = sourceParams({ ...base, params: { ...base.params, lat, lon } }, 'astrology');
    expect(params.lat).toBeCloseTo(expectedLat, 10);
    expect(params.lon).toBeCloseTo(expectedLon, 10);
  });

  it('保留度分秒的精度，并正确处理南纬和西经', () => {
    const params = sourceParams({ ...base, params: { ...base.params, lat: '26s04:35', lon: '119w18:55' } }, 'astrology');
    expect(params.lat).toBeCloseTo(-(26 + 4 / 60 + 35 / 3600), 10);
    expect(params.lon).toBeCloseTo(-(119 + 18 / 60 + 55 / 3600), 10);
  });

  it.each([
    ['26n60:00', '119e19'], ['26n04:60', '119e19'], ['91n00', '119e19'],
    ['26n04', '180e00:01'], ['26e04', '119e19'],
  ])('拒绝无效度分秒 %s / %s', (lat, lon) => {
    expect(() => sourceParams({ ...base, params: { ...base.params, lat, lon } }, 'astrology')).toThrow(/经纬度/);
  });
});
});
