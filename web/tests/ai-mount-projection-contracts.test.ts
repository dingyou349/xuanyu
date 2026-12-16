/** Capability suite; original regression sections are tracked in scripts/test-maintenance/suite-migrations.json. */
import { describe, expect, it, vi } from "vitest";
import { astroSnapshotFieldsOf, buildAstroSnapshotTextForChart, astroChartObjectOf } from "../src/ai/original/astro/astroSnapshotPersist";
import { buildAstroSnapshotContent } from "../src/ai/original/astro/astroAiSnapshot";
import pcFixture from "../../pc-contract/fixtures/complete-natal.json";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import path from "node:path";
import { buildGermanySnapshotText } from "../src/ai/original/astro/germanySnapshot";
import fixtures from "./fixtures/ai-primary-fixtures.json";
import { buildPrimaryDirectSnapshotText } from "../src/ai/original/astro/primaryDirectSnapshot";
import { buildPrimaryDirChartSnapshotText } from "../src/ai/original/astro/primaryDirChartSnapshot";
import moment from "../src/ai/original/astro/momentShim";
import { buildRelativeSnapshotText } from "../src/ai/original/misc/relativeSnapshot";
import { buildSingleTechniqueContext, pairComputationSignature, sourceSignature } from "../src/ai/pairContext";
import { loadTechniqueSnapshot, removeTechniqueSnapshot, resolveTechniqueSnapshotForChart, saveTechniqueSnapshot } from "../src/ai/techniqueSnapshots";
import { filterTechniqueContent, techniqueContentStore } from "../src/ai/techniqueContentSettings";
import { referenceGermanyMountSnapshot } from "./helpers/referenceGermanyMountSnapshot";

it.each([
  ['tongshefa', 'tongshefa', '【爻位】', '爻位'],
  ['liuyao', 'sixyao', '[判语库·参考诀表]', '判语库·参考诀表'],
  ['geomancy', 'geomancy', '[图形释义]', '图形释义'],
  ['qimenzeri', 'qimenzeri', '[八宫克应]', '八宫克应'],
  ['babylon', 'babylon', '[数理星历]', '数理星历'],
])('%s preserves the full snapshot and projects its default-off section %s', (key, setting, heading, title) => {
  const text = `问事：合成盘\n\n${heading}\n可选内容\n\n[盘面]\n当前结果`;
  techniqueContentStore.reset();
  try {
    expect(filterTechniqueContent(key, text)).toBe('问事：合成盘\n\n[盘面]\n当前结果');
    techniqueContentStore.save({ [`${setting}:${title}`]: true });
    expect(filterTechniqueContent(key, text)).toBe(text);
  } finally {
    techniqueContentStore.reset();
  }
});

describe("ai-astro-mount-fields-reference", () => {
const actual = pcFixture.result.primary.response.Result;

describe('本命自动挂载字段完整性', () => {
  it('默认省略世界范式盘，启用后挂载与已保存快照同时恢复该段', () => {
    const source = { kind: 'astrology', name: '合成盘', params: actual.params, result: actual };
    const text = '[古典·气候带]\n第 5 气候带\n\n[古典·世界范式盘]\n七政范式位\n\n[寿命格局]\n本命数据';
    const computed = {
      signature: pairComputationSignature(source, null, ['astrochart']),
      self: { astrochart: { status: 'ready' as const, content: text } },
      partner: {},
      relationships: [],
    };
    const mounted = () => buildSingleTechniqueContext(source, ['astrochart'], { computed }).layers[0]?.content;
    const saved = () => resolveTechniqueSnapshotForChart('astro', source)?.content;
    techniqueContentStore.reset();
    saveTechniqueSnapshot('astro', text, { sourceSignature: sourceSignature(source) });
    try {
      const defaultText = '[古典·气候带]\n第 5 气候带\n\n[寿命格局]\n本命数据';
      expect(mounted()).toBe(defaultText);
      expect(saved()).toBe(defaultText);
      expect(loadTechniqueSnapshot('astro')?.content).toBe(text);

      techniqueContentStore.save({ 'astrochart:古典·世界范式盘': true });
      expect(mounted()).toBe(text);
      expect(saved()).toBe(text);
    } finally {
      techniqueContentStore.reset();
      removeTechniqueSnapshot('astro');
    }
  });

  it('原版盘结果中的 PlanetSign 可能性正文不能被挂载桥丢弃', () => {
    const chart = { params: actual.params, result: actual };
    const reference = buildAstroSnapshotContent(actual, astroSnapshotFieldsOf(chart), { classicalDerived: true });
    const mounted = buildAstroSnapshotTextForChart(chart);
    expect(reference).toContain('[可能性]');
    expect(reference).toContain('火星落在水瓶座');
    expect(mounted).toContain('[可能性]');
    expect(mounted).toContain('火星落在水瓶座');
  });

  it('开启扩展参与对象后，宫头、点位和中点相位沿用实际返回值', () => {
    const extraAspects = {
      cusps: [{ planet: 'Sun', asp: 0, target: 'House1', orb: 1.2 }],
      lots: [{ planet: 'Moon', asp: 90, target: 'Pars Fortuna', orb: 0.4 }],
      midpoints: [{ planet: 'Venus', asp: 180, target: 'Sun/Moon', orb: 0.5 }],
    };
    const chart = { params: actual.params, result: { ...actual, extraAspects } };
    const mounted = buildAstroSnapshotTextForChart(chart);
    expect(mounted).toContain('宫头相位(≤3°)');
    expect(mounted).toContain('点位相位(点为受体·≤3°)');
    expect(mounted).toContain('中点接触(日月四轴·硬相≤1.5°)');
    expect(mounted).toContain('1.2˚');
  });
});
});

describe("ai-astrochart-mount-order-v3132", () => {
const natal = JSON.parse(gunzipSync(readFileSync('tests/fixtures/ai-natal-timing-live-v3132-oracle.json.gz')).toString('utf8')).localNatal;
const reference = JSON.parse(gunzipSync(readFileSync('tests/fixtures/ai-astrochart-web-v3132-oracle.json.gz')).toString('utf8')).techniques.content as string;

it('星盘可能性和相对纬照按参考网页顺序展示，回包映射键序变化不改变正文', () => {
  const first = structuredClone(natal);
  const second = structuredClone(natal);
  for (const result of [second]) {
    result.predict.PlanetSign = Object.fromEntries(Object.entries(result.predict.PlanetSign).reverse());
    result.declParallel.contraParallel = Object.fromEntries(Object.entries(result.declParallel.contraParallel).reverse());
  }
  const section = (text: string) => ({
    parallels: text.split('\n').filter(line => /^相对 .* 星体：/.test(line)).join('\n'),
    possibilities: text.split('[可能性]\n')[1]?.split('\n\n[')[0],
  });
  const expected = section(reference);
  const actual = section(buildAstroSnapshotTextForChart({ result: first }));
  const reordered = section(buildAstroSnapshotTextForChart({ result: second }));
  expect(actual).toEqual(expected);
  expect(reordered).toEqual(expected);
});

it('行星可能性遵循参考 Java HashMap 的扩容与碰撞次序，不依赖传输键序', () => {
  // Java 9 HashMap, inserting these IDs in chart.objects order; all 16 IDs
  // exist in the reference planetsign.json. The map grows from 16 to 32.
  const insertion = ['Venus', 'Mercury', 'Sun', 'Purple Clouds', 'Jupiter', 'Chiron', 'Pars Fortuna',
    'South Node', 'Pluto', 'Dark Moon', 'Uranus', 'Neptune', 'Saturn', 'North Node', 'Moon', 'Mars'];
  const javaOrder = ['Saturn', 'Moon', 'Uranus', 'Sun', 'South Node', 'Pluto', 'Dark Moon', 'Purple Clouds',
    'Pars Fortuna', 'Neptune', 'Mars', 'Jupiter', 'Chiron', 'Venus', 'North Node', 'Mercury'];
  const chart = { result: {
    chart: { objects: insertion.map(id => ({ id })) },
    predict: { PlanetSign: Object.fromEntries([...insertion].reverse().map(id => [id, [id]])) },
  } };
  const predict = astroChartObjectOf(chart)?.predict as { PlanetSign?: Record<string, unknown> } | undefined;
  expect(Object.keys(predict?.PlanetSign ?? {})).toEqual(javaOrder);
});

it('反平行星体按参考遍历顺序展示并保留未知返回键', () => {
  const chart = { result: {
    chart: { objects: [{ id: 'Sun' }] },
    declParallel: { contraParallel: { Other: ['Sun'], Mars: ['Sun'], Venus: ['Moon'], Moon: ['Other'] } },
  } };
  const declParallel = astroChartObjectOf(chart)?.declParallel as { contraParallel?: Record<string, unknown> } | undefined;
  expect(Object.keys(declParallel?.contraParallel ?? {})).toEqual(['Moon', 'Venus', 'Mars', 'Other']);
});

it('仅在原始经纬字符串与实际计算坐标严格一致时保留其显示格式', () => {
  const chart = { params: { lat: 39.9, lon: 116.4 }, result: natal };
  const formatted = buildAstroSnapshotTextForChart(chart, {}, { lat: '39n54', lon: '116e24' });
  expect(formatted.match(/经度：116e24， 纬度：39n54/g)).toHaveLength(2);
  const conflict = buildAstroSnapshotTextForChart(chart, {}, { lat: '39n55', lon: '116w24' });
  expect(conflict.match(/经度：116\.4， 纬度：39\.9/g)).toHaveLength(2);
  const invalid = buildAstroSnapshotTextForChart(chart, {}, { lat: '39e54', lon: '116e60' });
  expect(invalid.match(/经度：116\.4， 纬度：39\.9/g)).toHaveLength(2);
  const missing = buildAstroSnapshotTextForChart(chart, {}, {});
  expect(missing.match(/经度：116\.4， 纬度：39\.9/g)).toHaveLength(2);
});
});



describe("ai-germany-mount-reference", () => {
const oracle: { cases: any[] } = JSON.parse(readFileSync(path.resolve(process.cwd(), 'tests/fixtures/ai-germany-mount-v313-oracle.json'), 'utf8'));

describe('量化盘挂载完整正文 · 参考端金标', () => {
  it.each(oracle.cases)('$id', (item: any) => {
    const fields: Record<string, any> = Object.fromEntries(Object.entries(item.params).map(([key, value]) => [key, { value }]));
    fields.date = { value: { format: (fmt: string) => fmt === 'YYYY/MM/DD' ? item.params.date : item.params.date.replace(/\//g, '-') } };
    fields.time = { value: { format: () => item.params.time } };
    const actual = buildGermanySnapshotText(item.params, item.chart, item.midpoint, fields, item.extras || null, item.disp);
    const expected = referenceGermanyMountSnapshot(item.id, item.expected);
    const want = expected.split('\n'), got = String(actual).split('\n');
    const first = want.findIndex((line: string, i: number) => line !== got[i]);
    expect(actual === expected,
      `第 ${first + 1} 行\n参考：${want[first]}\n本地：${got[first]}`).toBe(true);
  });
});
});

describe("ai-primary-year-days-v313", () => {
it('主限表和法盘快照标明实际使用的日期年长',()=>{
 const table=fixtures.cases.primarydirect.chartObj;
 const direct=buildPrimaryDirectSnapshotText({...table,params:{...table.params,pdYearDays:1}});
 const c=fixtures.cases.primarydirchart;
 const chart=buildPrimaryDirChartSnapshotText({...c.chartObj,params:{...c.chartObj.params,pdYearDays:1}},
  moment(c.currentDtText,'YYYY-MM-DD HH:mm:ss'),c.currentArc,c.dirChart);
 expect(direct).toContain('日期年长：365 / 366');
 expect(chart).toContain('日期年长：365 / 366');
});

it('太阳钥匙和逆向弧口径与实际计算参数一致',()=>{
 const table=fixtures.cases.primarydirect.chartObj;
 const params={pdTimeKey:'TrueSolarArcMean',pdSolarArcRegressive:1};
 const direct=buildPrimaryDirectSnapshotText({...table,params:{...table.params,...params}});
 const c=fixtures.cases.primarydirchart;
 const chart=buildPrimaryDirChartSnapshotText({...c.chartObj,params:{...c.chartObj.params,...params}},
  moment(c.currentDtText,'YYYY-MM-DD HH:mm:ss'),c.currentArc,c.dirChart);
 for(const text of [direct,chart]){
  expect(text).toContain('真太阳弧（经典 · 平黄赤交角）');
  expect(text).toContain('逆向弧用出生前太阳：开');
 }
});
});

describe("ai-relative-snapshot-reference", () => {
const referenceCases: any[] = JSON.parse(readFileSync('tests/fixtures/ai-relative-mount-v313-oracle.json', 'utf8')).cases;

describe('合盘参考端真实回包的完整 AI 正文', () => {
  it.each(referenceCases)('$id 逐字匹配参考端', item => {
    const actual = buildRelativeSnapshotText(item.snapshot, buildAstroSnapshotContent);
    let prefix = -1;
    if (actual !== item.expected) {
      prefix = 0;
      while (prefix < actual.length && prefix < item.expected.length && actual[prefix] === item.expected[prefix]) prefix++;
    }
    expect({ length: actual.length, mismatchAt: prefix, actual: prefix < 0 ? '' : actual.slice(prefix, prefix + 180) })
      .toEqual({ length: item.expected.length, mismatchAt: -1, actual: '' });
  });
});

describe('合盘 AI 正文与参考端的宫制回落信息', () => {
  it('组合盘声明所选及实际宫制、保留回落原因，并用实际宫制渲染盘体', () => {
    const content = vi.fn(() => '实际宫制盘体');
    const snapshot = buildRelativeSnapshotText({ currentTab: 'Composite', params: { hsys: 8, zodiacal: 0 },
      result: { chart: {}, params: { hsys: 0 }, compositeHouseNote: '整宫一类宫制按组合上升起第一宫' } }, content);
    expect(snapshot).toContain('宫制：所选 天顶为10宫中点等宫制,本盘实际 整宫制');
    expect(snapshot).toContain('[合成图盘]\n宫制说明：整宫一类宫制按组合上升起第一宫\n实际宫制盘体');
    expect(content).toHaveBeenCalledWith(expect.any(Object), { hsys: 0 }, { headerless: true });
  });

  it('无回落说明时仍用所选宫制，双盘统一口径有明确标注', () => {
    const content = vi.fn(() => '所选宫制盘体');
    const snapshot = buildRelativeSnapshotText({ currentTab: 'Composite', params: { hsys: 3, zodiacal: 0, unifiedByA: true },
      result: { chart: {}, params: { hsys: 0 } } }, content);
    expect(snapshot).toContain('宫制：Placidus');
    expect(snapshot).toContain('口径：两盘统一按星盘A的宫制 / 黄道 / 古典口径起盘(星盘B 的单盘段仍按它自己记录的口径)');
    expect(snapshot).not.toContain('本盘实际');
    expect(content).toHaveBeenCalledWith(expect.any(Object), { hsys: 3 }, { headerless: true });
  });
});
});
