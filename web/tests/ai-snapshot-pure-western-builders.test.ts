import { readFileSync } from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import results from './fixtures/module-results.json';
import fixtures from './fixtures/ai-minor-fixtures.json';
import minorOracle from './fixtures/ai-minor-oracle.json';
import balbillusV313Oracle from './fixtures/ai-balbillus-v313-oracle.json';
import triplicityV312Oracle from './fixtures/ai-triplicity-v312-oracle.json';
import lunationV313Oracle from './fixtures/ai-lunation-v313-oracle.json';
import extrareturnsV313Oracle from './fixtures/ai-extrareturns-v313-oracle.json';
import persianV313Oracle from './fixtures/ai-persian-v313-oracle.json';
import year129V313 from './fixtures/ai-yearsystem129-v313-oracle.json';
import { agepointV313, distributionsV313 } from './fixtures/v313-fixtures';
import primaryFixtures from './fixtures/ai-primary-fixtures.json';
import primaryOracle from './fixtures/ai-primary-oracle.json';
import {
  buildAstroSnapshotContent, buildHouseCuspLines, buildInfoSection, buildMethodNoteLines,
  buildPredictiveBirthLines, buildStarAndLotPositionLines, NOT_PORTED_ORIGINAL_SEGMENTS,
} from '../src/ai/original/astro/astroAiSnapshot';
import { appendPlanetHouseInfoById, getPlanetHouseInfo } from '../src/ai/original/astro/planetHouseInfo';
import { buildProfectionSummaryLines } from '../src/ai/original/astro/profectionSummary';
import {
  astroChartObjectOf, astroSnapshotFieldsOf, buildAstroSnapshotTextForChart, hasRealAstroResult, saveAstroSnapshotForChart,
} from '../src/ai/original/astro/astroSnapshotPersist';
import { coerceDerivedChartObj, saveDerivedAstroSnapshot } from '../src/ai/original/astro/derivedAstroSnapshot';
import { buildMinorSnapshotText, minorChartObjectOf, planetaryArcResultOf, saveMinorSnapshot, type MinorSnapshotKey } from '../src/ai/original/astro/minorSnapshotPersist';
import { buildPlanetaryAgesSnapshotText } from '../src/ai/original/predictive/planetaryAgesSnapshot';
import { buildPredictiveSnapshotText } from '../src/ai/original/predictive/predictiveAiSnapshot';
import { buildFirdariaSnapshotText } from '../src/ai/original/predictive/firdariaSnapshot';
import { buildDistributionsSnapshotText } from '../src/ai/original/predictive/distributionsSnapshot';
import { buildAgePointSnapshotText } from '../src/ai/original/predictive/agePointSnapshot';
import { buildYearSystem129SnapshotText } from '../src/ai/original/astro/yearSystem129';
import { buildCurrentMomentLines, buildMethodNoteLines as buildPredMethodNotes, buildPredictiveBirthLines as buildPredBirthLines, PREDICTIVE_METHOD_NOTES } from '../src/ai/original/predictive/predictiveBase';
import { buildPrimaryDirectSnapshotText } from '../src/ai/original/astro/primaryDirectSnapshot';
import { buildPrimaryDirChartSnapshotText } from '../src/ai/original/astro/primaryDirChartSnapshot';
import {
  buildPrimaryDirectSnapshotTextFor, hasRealPrimaryDirectRows, primaryDirectChartObjectOf,
  primaryDirectTuplesFromRows, savePrimaryDirectSnapshotFor,
} from '../src/ai/original/astro/primaryDirectPersist';
import { buildProgSnapshotText, buildVedicProgSnapshotText, MINOR_VARIANT_LABEL } from '../src/ai/original/astro/progSnapshot';
import { buildReturnTimelineSnapshotText } from '../src/ai/original/astro/returnTimelineSnapshot';
import { applyUnavailableEclipsesNote, buildEphemerisSnapshotText, ephemerisLimitsText } from '../src/ai/original/astro/ephemerisSnapshot';
import { buildPrenatalSyzygySnapshotText } from '../src/ai/original/astro/prenatalSyzygySnapshot';
import { __resetTechniqueSnapshots, loadTechniqueSnapshot, resolveTechniqueSnapshotForChart, saveTechniqueSnapshot } from '../src/ai/techniqueSnapshots';
import { sourceSignature } from '../src/ai/sourceIdentity';
import moment from '../src/ai/original/astro/momentShim';
import { v315EphemerisExpected } from './support/westernSnapshotReference';

const sha = (text: string) => createHash('sha256').update(text, 'utf8').digest('hex');
const shaUpper = (text: string) => sha(text).toUpperCase();
const originalTz = process.env.TZ;
const restoreTz = () => { if (originalTz === undefined) delete process.env.TZ; else process.env.TZ = originalTz; };
afterEach(() => { vi.useRealTimers(); restoreTz(); });

describe('ai-snapshot-astro', () => {
  const recordedRelocation: any = (results as any).relocation, recordedHarmonic: any = (results as any).harmonic;
  const natalChart = (rec: any) => ({ kind: 'astrology', name: rec?.chart?.params?.birth ? `录制盘 ${rec.chart.params.birth}` : '录制盘', params: rec.chart.params, result: { chart: rec.chart.chart, params: rec.chart.params } });
  beforeEach(() => { __resetTechniqueSnapshots(); localStorage.clear(); });

  it('段落顺序与原版一致（[起盘信息]/[宫位宫头]/[星与虚点]/[信息]/[相位]/[行星]/[主宰星链]…）', () => {
    const chart = natalChart(recordedRelocation);
    const text = buildAstroSnapshotContent(astroChartObjectOf(chart), astroSnapshotFieldsOf(chart), { classicalDerived: true });
    const heads = text.split('\n').map(l => l.trim()).filter(l => /^\[.+\]$/.test(l));
    expect(heads.slice(0, 7)).toEqual(['[起盘信息]', '[宫位宫头]', '[星与虚点]', '[信息]', '[相位]', '[行星]', '[12分度]']);
    for (const h of ['[主宰星链]', '[分宫制宫神星表]', '[古典]', '[寿命格局]', '[埃及历]']) expect(heads).toContain(h);
    expect([...NOT_PORTED_ORIGINAL_SEGMENTS]).toEqual([]);
  });
  it('关键字段来自真实录制值：经纬/时区/日生盘/宫制/行星黄经', () => {
    const text = buildAstroSnapshotTextForChart(natalChart(recordedRelocation));
    for (const s of ['经度：121e28， 纬度：31n14', '时区：+08:00 ，日生盘', '说明：行星名后括号中的 nR 为宫主宫位标记', '| 宫位 | 宫头 |', '| 点位 | 位置 | 逆行 |', '智神星 (1th; -) | 1˚牡羊29分；位于 木 界', '| --- | --- | --- |']) expect(text).toContain(s);
    expect(text).not.toMatch(/示例|占位|待补|TODO|undefined|NaN/);
  });
  it('buildAstroSnapshotContent 的 5 个对外函数按原版同名可调用，且只吃真实 chartObj', () => {
    const chart = natalChart(recordedRelocation), chartObj = astroChartObjectOf(chart), fields = astroSnapshotFieldsOf(chart);
    expect(buildHouseCuspLines(chartObj)[0]).toBe('| 宫位 | 宫头 |');
    expect(buildStarAndLotPositionLines(chartObj)[0]).toBe('| 点位 | 位置 | 逆行 |');
    const info = buildInfoSection(chartObj, fields);
    expect(info.length).toBeGreaterThan(3); expect(info.join('\n')).toContain('经度：121e28');
    const birthLines = buildPredictiveBirthLines(chartObj);
    expect(birthLines.length).toBeGreaterThan(0); expect(birthLines.join('\n')).toMatch(/1990-01-01|出生/);
    expect(buildMethodNoteLines('__unknown__')).toEqual([]);
  });
  it('真实结果 → 写入 \'astro\' 键，内容与 builder 输出一致（meta.tab=astro）', () => {
    const chart = natalChart(recordedRelocation);
    expect(hasRealAstroResult(chart)).toBe(true);
    const record = saveAstroSnapshotForChart(chart);
    expect(record).toBeTruthy(); expect(record?.module).toBe('astro'); expect(record?.meta?.tab).toBe('astro');
    const again = loadTechniqueSnapshot('astro');
    expect(again?.content).toBe(buildAstroSnapshotTextForChart(chart)); expect(again?.content.length).toBeGreaterThan(1000);
  });
  it('空壳盘/缺结果 → 不写，也不覆盖已有旧快照', () => {
    const chart = natalChart(recordedRelocation); saveAstroSnapshotForChart(chart);
    const old = loadTechniqueSnapshot('astro'); expect(old).toBeTruthy();
    expect(saveAstroSnapshotForChart({ kind: 'astrology', params: {}, result: {} } as any)).toBeNull();
    expect(buildAstroSnapshotTextForChart({ params: {}, result: { chart: { objects: [] } } } as any)).toBe('');
    expect(loadTechniqueSnapshot('astro')?.content).toBe(old?.content);
  });
  it('coerceDerivedChartObj 兼容 {chart:{…},params} 与裸 chart 两种既有形状', () => {
    const wrapped = { chart: { objects: [], houses: [] }, params: { hsys: 0 } }, bare = { objects: [{ id: 'Sun', lon: 1 }], houses: [] };
    expect(coerceDerivedChartObj(wrapped)).toBe(wrapped);
    expect((coerceDerivedChartObj(bare) as any).chart).toBe(bare);
    expect(coerceDerivedChartObj(null)).toBeNull(); expect(coerceDerivedChartObj({})).toBeNull();
  });
  it('真实录制 harmonic 结果 → 写入 \'harmonic\' 键，正文含该派生盘真实星体', () => {
    expect(coerceDerivedChartObj(recordedHarmonic.chart)).toBeTruthy();
    saveDerivedAstroSnapshot('harmonic', recordedHarmonic.chart, recordedHarmonic.chart.params, null);
    const record = loadTechniqueSnapshot('harmonic');
    expect(record?.content).toContain('[起盘信息]'); expect(record?.content).toContain('[星与虚点]');
    expect(record?.content.length).toBeGreaterThan(500); expect(record?.meta?.tab).toBe('harmonic');
  });
  it('使用实际请求的平面口径标注留驻和容许度', () => {
    saveDerivedAstroSnapshot('harmonic', recordedHarmonic.chart, { ...recordedHarmonic.chart.params, stationMarking: 'relSpeed', orbSystem: 'wholeSignMoiety' }, null);
    const content = loadTechniqueSnapshot('harmonic')?.content || '';
    expect(content).toContain('留驻判定=日速<3%均速'); expect(content).toContain('容许度体系=整星座内半距和');
  });
  it('无真实结果 → 不写任何键', () => {
    saveDerivedAstroSnapshot('draconic', null, null, null);
    saveDerivedAstroSnapshot('relocation', { chart: null }, {}, null);
    expect(loadTechniqueSnapshot('draconic')).toBeNull(); expect(loadTechniqueSnapshot('relocation')).toBeNull();
  });
  it('planetHouseInfo：按 id 取宫位信息并追加到标签（原版同名导出）', () => {
    const chart = natalChart(recordedRelocation), obj = recordedRelocation.chart.chart.objects[0];
    expect(getPlanetHouseInfo(obj)).toBeTruthy();
    const appended = appendPlanetHouseInfoById(obj.id, chart, obj.id, { showHouse: 1, showRuler: 1 });
    expect(typeof appended).toBe('string'); expect(appended.length).toBeGreaterThan(0);
  });
  it('profectionSummary：buildProfectionSummaryLines 用真实盘算出年/月/日小限文本', () => {
    const lines = buildProfectionSummaryLines(astroChartObjectOf(natalChart(recordedRelocation)), { date: '1990-01-01', time: '12:00:00', datetime: '2026-10-18 12:00', dirZone: '+08:00' }, 'y', 'asc');
    expect(lines.length).toBeGreaterThan(2); expect(lines[0]).toContain('小限'); expect(lines.join('\n')).toContain('小限主星');
  });
});

describe('ai-snapshot-minor', () => {
  const goldenChartObj: any = (fixtures as any).cases.balbillus.chartObj;
  const CHART = { kind: 'astrology', name: '夜生盘（原版 oracle 用例）', params: { ...goldenChartObj.params }, result: { chart: goldenChartObj.chart } };
  const expectedMap = (minorOracle as any).expected as Record<string, string>, expectedSha = (minorOracle as any).expectedSha256 as Record<string, string>;
  const recorded: any = (results as any).relocation;
  const SPARSE = { kind: 'astrology', name: '录制稀疏盘', params: recorded.chart.params, result: { chart: recorded.chart.chart } };
  const KEYS: MinorSnapshotKey[] = ['balbillus', 'triplicityrulers', 'keypoints', 'lunationphase', 'persiandirected', 'planetaryarc', 'jaynesprog', 'extrareturns'];
  const EXTRAS: Partial<Record<MinorSnapshotKey, any>> = { planetaryarc: (fixtures as any).cases.planetaryarc.result, jaynesprog: (fixtures as any).cases.jaynesprog.result, extrareturns: (fixtures as any).cases.extrareturns.results };
  const OPTS: Record<string, Record<string, any>> = { balbillus: {}, triplicityrulers: {}, keypoints: {}, lunationphase: {}, persiandirected: { rateKey: 'persian', direction: 'direct' }, planetaryarc: (fixtures as any).cases.planetaryarc.opts, jaynesprog: (fixtures as any).cases.jaynesprog.opts, extrareturns: {} };
  const EXPECTATIONS: Record<MinorSnapshotKey, { header: string; must: RegExp[] }> = {
    balbillus: { header: '[Balbillus]', must: [/巴尔比卢斯|Balbillus|行星/] },
    triplicityrulers: { header: '[三分主星推运]', must: [/三分/, /\| 阶段 \| 主星 \|/, /夜生盘|昼生盘/] },
    keypoints: { header: '[数字相位推运]', must: [/相位|度数|年/] },
    lunationphase: { header: '[月相推运]', must: [/月相|朔望|期/] },
    persiandirected: { header: '[波斯向运（Persian Directed）]', must: [/波斯|向运|迫星|应星/] },
    planetaryarc: { header: '[行星弧（Planetary Arc）]', must: [/行星弧/, /\| 向运星 \| 相位 \| 本命星 \| 误差 \|/] },
    jaynesprog: { header: '[赤纬推运（Declination）]', must: [/赤纬推运/, /目标日期：/] },
    extrareturns: { header: '[多重回归]', must: [/土星返照|木星返照|月交返照/] },
  };
  beforeEach(() => { process.env.TZ = 'Asia/Shanghai'; __resetTechniqueSnapshots(); localStorage.clear(); vi.useFakeTimers(); vi.setSystemTime(new Date((fixtures as any).frozenNow)); });

  it('行星弧页面快照使用参考端页面的说明文字', () => {
    expect(buildMinorSnapshotText('planetaryarc', CHART, { ...OPTS.planetaryarc, panelSnapshot: true }, EXTRAS.planetaryarc)).toContain('行星弧：以所选天体的二次推运移动量为弧推进全盘。');
  });
  it('行星弧快照保留本命和时段盘的虚点，不把本命宫头伪装为时段盘宫头', () => {
    const lot = { id: 'Pars Spirit', sign: 'Aries', signlon: 12, house: 'House1' }, natal = { ...CHART, result: { ...CHART.result, lots: [lot] } };
    const native = { chart: { objects: CHART.result.chart.objects, aspects: [] }, natalChart: { chart: { houses: CHART.result.chart.houses } }, lots: [{ ...lot, signlon: 20 }] };
    const result = planetaryArcResultOf(native), text = buildMinorSnapshotText('planetaryarc', natal, { panelSnapshot: true }, result);
    const [natalSection, arcSection] = text.split('[时段盘配置]');
    expect(natalSection).toContain('灵点'); expect(arcSection).toContain('灵点');
    expect(arcSection.split('[相位]')[0]).not.toContain('宫位宫头'); expect(result?.lots).toEqual(native.lots);
  });
  it('有星体 → 适配出原版 chartObj；无 objects/空 → null（不许造盘）', () => {
    const chartObj = minorChartObjectOf(CHART) as any;
    expect(chartObj.chart.objects.length).toBeGreaterThanOrEqual(8);
    expect(minorChartObjectOf(SPARSE)).toBeTruthy();
    expect(minorChartObjectOf({ params: {}, result: { chart: { objects: [] } } })).toBeNull();
    expect(minorChartObjectOf(null)).toBeNull();
  });
  it.each(KEYS)('%s', key => {
    const { header, must } = EXPECTATIONS[key], text = buildMinorSnapshotText(key, CHART, OPTS[key], EXTRAS[key]);
    expect(text.length).toBeGreaterThan(100); expect(text).toContain(header);
    for (const pattern of must) expect(text).toMatch(pattern);
    expect(text).not.toMatch(/undefined|NaN|示例|占位/);
  });
  it('persiandirected 的三种速率与两个方向都能出正文（原版 RATE 表逐字生效）', () => {
    for (const rateKey of ['persian', 'prophected', 'naibod']) {
      const text = buildMinorSnapshotText('persiandirected', CHART, { rateKey, direction: 'direct' });
      expect(text).toContain('[波斯向运（Persian Directed）]'); expect(text.length).toBeGreaterThan(100);
    }
  });
  it('oracle 落盘完整（5 键都有非空期望值）', () => {
    for (const key of KEYS) { expect(typeof expectedMap[key]).toBe('string'); expect(expectedMap[key].length).toBeGreaterThan(100); expect(expectedSha[key]).toMatch(/^[0-9a-f]{64}$/); }
  });
  it.each(KEYS)('%s：本仓移植版输出 === 原版输出（含 sha256）', key => {
    const fixtureChartObj: any = (fixtures as any).cases[key].chartObj, ours = buildMinorSnapshotText(key, { params: { ...fixtureChartObj.params }, result: { chart: fixtureChartObj.chart } }, OPTS[key], EXTRAS[key]);
    const updated = key === 'balbillus' ? balbillusV313Oracle : key === 'triplicityrulers' ? triplicityV312Oracle : key === 'lunationphase' ? lunationV313Oracle : key === 'extrareturns' ? extrareturnsV313Oracle : key === 'persiandirected' ? persianV313Oracle : null;
    expect(ours).toBe(updated?.expected ?? expectedMap[key]); expect(sha(ours)).toBe(updated?.expectedSha256 ?? expectedSha[key]);
  });
  it('多重回归真交点及未找到回次与 3.13 原版一致', () => {
    const { chart, results, expected } = extrareturnsV313Oracle.edge;
    expect(buildMinorSnapshotText('extrareturns', { params: chart.params, result: { chart: chart.chart } }, {}, results)).toBe(expected);
  });
  it.each(KEYS)('%s：真实盘 → 写入同名键；空盘不写不覆盖', key => {
    const saved = saveMinorSnapshot(key, CHART, OPTS[key], EXTRAS[key]);
    expect(saved?.module).toBe(key); expect(saved?.meta?.tab).toBe(key);
    const stored = loadTechniqueSnapshot(key), before = stored?.content;
    expect(before).toBe(buildMinorSnapshotText(key, CHART, OPTS[key], EXTRAS[key]).trim());
    expect(saveMinorSnapshot(key, { params: {}, result: { chart: { objects: [] } } }, OPTS[key], EXTRAS[key])).toBeNull();
    expect(loadTechniqueSnapshot(key)?.content).toBe(before);
  });
  it.each(KEYS)('%s：快照按本命来源绑定，换盘后不可供 AI 使用', key => {
    const saved = saveMinorSnapshot(key, CHART, OPTS[key], EXTRAS[key]);
    expect(saved?.meta?.sourceSignature).toBe(sourceSignature(CHART));
    expect(resolveTechniqueSnapshotForChart(key, CHART)?.content).toContain(EXPECTATIONS[key].header);
    const changed = structuredClone(CHART); changed.params = { ...changed.params, lon: '121e16' };
    expect(resolveTechniqueSnapshotForChart(key, changed)).toBeNull();
  });
  it('本仓录制稀疏盘（3 个对象）：能算的照实算，算不出的按原版守卫返空且不写', () => {
    for (const key of KEYS) {
      const text = buildMinorSnapshotText(key, SPARSE, OPTS[key]);
      if (text) { expect(text).toContain(EXPECTATIONS[key].header); expect(text).not.toMatch(/undefined|NaN|示例|占位/); }
      else { expect(saveMinorSnapshot(key, SPARSE, OPTS[key])).toBeNull(); expect(loadTechniqueSnapshot(key)).toBeFalsy(); }
    }
    expect(buildMinorSnapshotText('triplicityrulers', SPARSE, OPTS.triplicityrulers)).toBe('');
    expect(buildMinorSnapshotText('keypoints', SPARSE, OPTS.keypoints)).toBe('');
    expect(buildMinorSnapshotText('lunationphase', SPARSE, OPTS.lunationphase)).toBe('');
  });
});

describe('ai-snapshot-predictive', () => {
  const oracle: any = JSON.parse(readFileSync(path.resolve(process.cwd(), 'tests/fixtures/ai-predictive-oracle.json'), 'utf8'));
  const FROZEN_NOW = oracle.meta.frozenNow as string;
  const ALL_KEYS = ['yearsystem129', 'planetaryages', 'firdaria', 'distributions', 'agepoint', 'profection', 'solararc', 'solarreturn', 'lunarreturn', 'givenyear'];
  const buildForKey = (key: string): string => {
    const f = oracle.cases[key].fixture;
    if (key === 'yearsystem129') return buildYearSystem129SnapshotText(year129V313.chart, year129V313.opts);
    if (key === 'planetaryages') return buildPlanetaryAgesSnapshotText(f.chartObj);
    if (key === 'firdaria') return buildFirdariaSnapshotText(f.chartObj);
    if (key === 'distributions') return buildDistributionsSnapshotText(distributionsV313.cases[0].chart, distributionsV313.cases[0].result, distributionsV313.cases[0].opts);
    if (key === 'agepoint') return buildAgePointSnapshotText(agepointV313.cases[0].chart, agepointV313.cases[0].agepoint, agepointV313.cases[0].opts);
    return buildPredictiveSnapshotText(f.predictive.natalChartObj, f.predictive.params, f.predictive.result, f.predictive.methodKey || key);
  };
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date(FROZEN_NOW)); __resetTechniqueSnapshots(); });

  it('oracle 元信息完整（记录来源文件 + sha256 + 抽取行区间 + 归一化声明）', () => {
    expect(oracle.meta.generatedBy).toContain('gen-predictive-oracle.mjs'); expect(oracle.meta.referenceRoot).toContain('astrostudyui'); expect(oracle.meta.frozenNow).toBe(FROZEN_NOW);
    const files = oracle.meta.sources.map((s: any) => s.file);
    for (const f of ['utils/astroAiSnapshot.js', 'components/astro/AstroYearSystem129.js', 'utils/planetaryAges.js', 'utils/predictiveAiSnapshot.js']) expect(files).toContain(f);
    for (const s of oracle.meta.sources) { expect(s.sha256, `${s.file} 必须记录原版 sha256`).toMatch(/^[0-9A-F]{64}$/); if (s.ranges) expect(s.ranges.length).toBeGreaterThan(0); else expect(s.bodyRange).toBeTruthy(); }
    expect(oracle.meta.normalizations.join('\n')).toMatch(/moment/); expect(Object.keys(oracle.cases).sort()).toEqual([...ALL_KEYS].sort());
  });
  it.each(ALL_KEYS)('%s：本仓移植输出 = 原版 builder 输出（逐字节）', key => {
    const expected = key === 'yearsystem129' ? year129V313.expected : key === 'agepoint' ? agepointV313.cases[0].expected : key === 'distributions' ? distributionsV313.cases[0].expected : oracle.cases[key].expected as string;
    expect(expected.length, `${key} 期望文本不能为空`).toBeGreaterThan(0);
    const actual = buildForKey(key); expect(actual).toBe(expected);
    if (!['yearsystem129', 'agepoint', 'distributions'].includes(key)) { expect(shaUpper(expected)).toBe(oracle.cases[key].expectedSha256); expect(shaUpper(actual)).toBe(oracle.cases[key].expectedSha256); }
  });
  it('yearsystem129：真实字段逐项落在快照里（主限/子限/日期/当前时点/方法说明）', () => {
    const text = buildYearSystem129SnapshotText(year129V313.chart, year129V313.opts);
    expect(text.startsWith('[起盘信息]')).toBe(true);
    for (const s of ['出生时间：2000-02-29 12:00:00', '[129年系统表格]', '| 日(19.00年,起 2000-02-29) | 日 | 2000-02-29 | 2.80 |', '当前主限：水（起 2026-10-10，时长 20.00 年）', '[当前时点]', '导出时刻：2026-10-18 12:00', '[方法说明]', PREDICTIVE_METHOD_NOTES.yearsystem129[0]]) expect(text).toContain(s);
  });
  it('planetaryages：七阶表 + 行星年四档 + 当前主政（全部来自真实盘面字段）', () => {
    const text = buildPlanetaryAgesSnapshotText(oracle.cases.planetaryages.fixture.chartObj);
    for (const s of ['[行星年龄（Ages of Man）]', '当前年龄：约 36 岁', '| 22-41岁 | 日 | 牡羊 22° | ● |', '◆ 行星年四档（小年/中年/大年/极大年）', '土：小年 30 · 中年 43.5 · 大年 57 · 极大年 465', '月：小年 25 · 中年 66.5 · 大年 108 · 极大年 520', '当前主政：日（22-41岁）']) expect(text).toContain(s);
  });
  it('yearsystem129：缺少盘面返回空串', () => { expect(buildYearSystem129SnapshotText({ predictives: { yearsystem129: [] } }, {})).toBe(''); expect(buildYearSystem129SnapshotText(null, {})).toBe(''); });
  it('planetaryages：没有盘面对象就返回空串；无 birth 时不推定年龄（不出「当前年龄」行）', () => {
    expect(buildPlanetaryAgesSnapshotText(null)).toBe('');
    const noBirth = buildPlanetaryAgesSnapshotText({ params: {}, chart: {} });
    expect(noBirth).toContain('[行星年龄（Ages of Man）]'); expect(noBirth).not.toContain('当前年龄：约'); expect(noBirth).toContain('| 0-4岁 | 月 | - |  |');
  });
  it('saveTechniqueSnapshot：空文本不覆盖旧值（原版 latest-wins + 空不覆盖语义）', () => {
    expect(saveTechniqueSnapshot('yearsystem129', '')).toBeNull(); expect(loadTechniqueSnapshot('yearsystem129')).toBeNull();
    const saved = saveTechniqueSnapshot('yearsystem129', buildYearSystem129SnapshotText(year129V313.chart, year129V313.opts), { tab: 'yearsystem129' });
    expect(saved?.module).toBe('yearsystem129'); expect(saved?.meta).toEqual({ tab: 'yearsystem129' });
    expect(saveTechniqueSnapshot('yearsystem129', '   ')).toBeNull(); expect(loadTechniqueSnapshot('yearsystem129')?.content).toContain('[129年系统表格]');
  });
  it('共享 helper 自身的空/缺省行为（与原文 typeof 守卫同义）', () => {
    expect(buildPredBirthLines({})).toEqual([]); expect(buildPredMethodNotes('no-such-key')).toEqual([]);
    expect(buildCurrentMomentLines({ params: {} }, []).slice(0, 2)).toEqual(['[当前时点]', expect.stringContaining('导出时刻：2026-10-18 12:00')]);
  });
});

describe('ai-snapshot-primary', () => {
  const fixtureCases = (primaryFixtures as any).cases, expected = (primaryOracle as any).expected as Record<string, string>, expectedSha256 = (primaryOracle as any).expectedSha256 as Record<string, string>;
  const rows = [{ degree: 12.345, promittorId: 'Sun', significatorId: 'MC', date: '2026-10-19 00:00:00' }, { degree: 23.5, promittorId: 'Moon', significatorId: 'Asc', date: '2027-04-02 06:30:00' }];
  beforeEach(() => { __resetTechniqueSnapshots(); localStorage.clear(); vi.useFakeTimers(); vi.setSystemTime(new Date((primaryOracle as any).frozenNow)); });

  it('同一 chartObj → 本仓移植版输出 === 原版输出（含 sha256）', () => {
    const ours = buildPrimaryDirectSnapshotText(fixtureCases.primarydirect.chartObj), pointOpts = '忽略应星黄纬：关\n忽略迫星黄纬：关\n月亮视差：关\n真位置：关\n';
    for (const s of ['日期年长：实际天数', '传统逆向：开', '相位点黄纬：在黄道上', pointOpts]) expect(ours).toContain(s);
    const v312 = ours.replace('日期年长：实际天数\n', '').replace('相位侧：两侧都出\n', '').replace('传统逆向：开\n', '').replace('相位点黄纬：在黄道上\n', '').replace(pointOpts, '');
    expect(v312).toBe(expected.primarydirect); expect(sha(v312)).toBe(expectedSha256.primarydirect);
  });
  it('快照确实包含原版三段骨架与真实行（不是空壳通过）', () => {
    const text = expected.primarydirect;
    for (const s of ['[出生时间]', '[星盘信息]', '[主限法设置]', '[主限法表格]', '推运方法：', '度数换算：']) expect(text).toContain(s);
    expect(text).toMatch(/\| Arc \| 迫星 \| 应星 \| 日期\(UTC\) \|/); expect(text).toMatch(/\| 1[23]度\d+分 \|/);
    expect(text).not.toMatch(/PD_[A-Za-z]/); expect(text).not.toMatch(/T_[A-Za-z]/); expect(text).not.toMatch(/FS_[A-Za-z]/);
  });
  it('元组还原形状 = [arc, promittor, significator, ·, dateUTC]（第 4 位 builder 不读）', () => {
    expect(primaryDirectTuplesFromRows(rows)).toEqual([[12.345, 'Sun', 'MC', '', '2026-10-19 00:00:00'], [23.5, 'Moon', 'Asc', '', '2027-04-02 06:30:00']]);
    expect(hasRealPrimaryDirectRows(rows)).toBe(true); expect(hasRealPrimaryDirectRows([])).toBe(false);
    expect(primaryDirectTuplesFromRows([{ degree: null, promittorId: 'Sun', significatorId: 'MC' }, { degree: 1, promittorId: '', significatorId: '' }])).toEqual([]);
  });
  it('实际命盘包装对象使用 result.chart 的星位生成主限结果上下文', () => {
    const natal = { params: { date: '1990/01/01' }, result: { chart: { objects: [{ id: 'Sun', lon: 280 }] } } };
    expect(primaryDirectChartObjectOf({ rows, chart: natal, params: natal.params })?.chart).toEqual(natal.result.chart);
  });
  it('落库：真实行 → 写入 \'primarydirect\' 键且含表格行；空行不写不覆盖', () => {
    const input = { rows, chart: fixtureCases.primarydirect.chartObj.chart, params: { ...fixtureCases.primarydirect.chartObj.params } };
    const text = buildPrimaryDirectSnapshotTextFor(input);
    expect(text).toContain('[主限法表格]'); expect(text).toContain('| 12度20分 | Sun | MC | 2026-10-19 00:00:00 |'); expect(text).toContain('| 23度30分 | Moon | Asc | 2027-04-02 06:30:00 |');
    const record = savePrimaryDirectSnapshotFor(input);
    expect(record?.module).toBe('primarydirect'); expect(record?.meta?.tab).toBe('primarydirect'); expect(record?.meta?.rows).toBe(2);
    expect(record?.meta?.sourceSignature).toBe(sourceSignature(input.chart));
    expect(resolveTechniqueSnapshotForChart('primarydirect', input.chart)).not.toBeNull();
    expect(resolveTechniqueSnapshotForChart('primarydirect', { ...input.chart, params: { ...(input.chart.params || {}), lon: '121e16' } })).toBeNull();
    const before = loadTechniqueSnapshot('primarydirect')?.content; expect(before).toBe(text);
    expect(savePrimaryDirectSnapshotFor({ rows: [], chart: input.chart, params: input.params })).toBeNull();
    expect(loadTechniqueSnapshot('primarydirect')?.content).toBe(before);
  });
  it('同一 chartObj/currentDt/currentArc/dirChart → 本仓移植版输出 === 原版输出', () => {
    const c = fixtureCases.primarydirchart, ours = buildPrimaryDirChartSnapshotText(c.chartObj, moment(c.currentDtText, 'YYYY-MM-DD HH:mm:ss'), c.currentArc, c.dirChart);
    for (const s of ['日期年长：实际天数', '弧算法（主限法表用）：Ptolemy（半弧）', '盘面宫制（外圈宫头）：Alcabitius']) expect(ours).toContain(s);
    const v312 = ours.replace('日期年长：实际天数\n', '').replace('弧算法（主限法表用）：Ptolemy（半弧）\n盘面宫制（外圈宫头）：Alcabitius', '推运方法：Alchabitius');
    expect(v312).toBe(expected.primarydirchart); expect(sha(v312)).toBe(expectedSha256.primarydirchart);
  });
  it('3.13 格式显示独立的弧算法、宫制与几何口径', () => {
    const c = fixtureCases.primarydirchart, chartObj = { ...c.chartObj, params: { ...c.chartObj.params, pdtype: 0, pdProjection: 'placidus', pdGeometry: 'classic', pdFrame: 'koch', pdYearDays: 1, pdTimeKey: 'TrueSolarArc', pdSolarArcRegressive: 1 } };
    const text = buildPrimaryDirChartSnapshotText(chartObj, moment(c.currentDtText, 'YYYY-MM-DD HH:mm:ss'), c.currentArc, c.dirChart);
    expect(text).toContain('弧算法（主限法表用）：Placidus（半弧严密）（经典）\n盘面宫制（外圈宫头）：Koch');
    expect(text).toContain('日期年长：365 / 366'); expect(text).toContain('逆向弧用出生前太阳：开');
  });
  it('快照含内圈本命与外圈主限盘两段真实星位；缺 dirChart 时按原版语义写「无」而不是造位', () => {
    const c = fixtureCases.primarydirchart;
    for (const s of ['[本命盘配置]', '[主限法盘配置]', '宫位宫头']) expect(expected.primarydirchart).toContain(s);
    const withoutDir = buildPrimaryDirChartSnapshotText(c.chartObj, moment(c.currentDtText, 'YYYY-MM-DD HH:mm:ss'), c.currentArc, null);
    expect(withoutDir).toContain('[主限法盘配置]'); expect(withoutDir).toContain('无'); expect(withoutDir).not.toContain('[本命盘配置]\n无');
  });
});

describe('ai-snapshot-prog', () => {
  const oracle: any = JSON.parse(readFileSync(path.resolve(process.cwd(), 'tests/fixtures/ai-prog-oracle.json'), 'utf8'));
  const FROZEN_NOW = oracle.meta.frozenNow as string, ALL_KEYS = ['prog', 'vedicprog', 'returntimeline', 'prenatalsyzygy', 'ephemeris'];
  const buildForKey = (key: string): string => {
    const f = oracle.cases[key].fixture;
    if (key === 'prog') return buildProgSnapshotText(f.chartObj, f.opts, 'prog', f.progResult);
    if (key === 'vedicprog') return buildVedicProgSnapshotText(f.chartObj, f.opts, f.progResult);
    if (key === 'returntimeline') return buildReturnTimelineSnapshotText(f.chartObj, f.opts, f.rows);
    if (key === 'ephemeris') return buildEphemerisSnapshotText(f.chartObj, f.opts, f.ephemerisResult);
    return buildPrenatalSyzygySnapshotText(f.chartObj, f.syzygy, f.syzygyChart);
  };
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date(FROZEN_NOW)); __resetTechniqueSnapshots(); });

  it('oracle 元信息完整（来源文件 + sha256 + 抽取行区间 + 取数层替换声明）', () => {
    expect(oracle.meta.generatedBy).toContain('gen-prog-oracle.mjs'); expect(oracle.meta.frozenNow).toBe(FROZEN_NOW);
    const files = oracle.meta.sources.map((s: any) => s.file);
    for (const f of ['components/astro/astroProgSnapshot.js', 'components/astro/AstroReturnTimeline.js', 'components/astro/AstroPrenatalSyzygy.js', 'components/astro/AstroExtraCommon.js']) expect(files).toContain(f);
    for (const s of oracle.meta.sources) { if (s.sha256) expect(s.sha256).toMatch(/^[0-9A-F]{64}$/); expect(s.ranges.length).toBeGreaterThan(0); }
    expect(oracle.meta.normalizations.join('\n')).toMatch(/取数层替换/); expect(Object.keys(oracle.cases).sort()).toEqual([...ALL_KEYS].sort());
  });
  it.each(ALL_KEYS)('%s：本仓移植输出 = 原版格式段输出（逐字节）', key => {
    const expected = oracle.cases[key].expected as string;
    expect(expected.length, `${key} 期望文本不能为空`).toBeGreaterThan(0); expect(shaUpper(expected)).toBe(oracle.cases[key].expectedSha256);
    expect(buildForKey(key)).toBe(key === 'ephemeris' ? v315EphemerisExpected(expected) : expected);
  });
  it('prog：三法小节 + ◆ 子块 + 月长算法档（真实字段逐项落文本）', () => {
    const f = oracle.cases.prog.fixture, text = buildProgSnapshotText(f.chartObj, f.opts, 'prog', f.progResult);
    expect(text.startsWith('[二次推运（回归黄道）]')).toBe(true); expect(text).toMatch(/\| 日(阳)? \|/);
    for (const s of ['目标日期：2026-10-19 12:00:00', '[本命盘配置]', '[时段盘配置 二次推运位置]', '◆ 三次推运 推运位置', '◆ 三次推运 与本命相位', '| 推运点 | 相位 | 本命点 | 误差 |', `月长算法：${MINOR_VARIANT_LABEL.synodic}`, '[方法说明]']) expect(text).toContain(s);
  });
  it('vedicprog：恒星黄道支段头/列名与回归支不同（同一 builder 按 variant 出文）', () => {
    const f = oracle.cases.vedicprog.fixture, text = buildVedicProgSnapshotText(f.chartObj, f.opts, f.progResult);
    expect(text.startsWith('[恒星推运（Vedic Sidereal）]')).toBe(true); expect(text).toContain('恒星推运位置'); expect(text).not.toContain('| 推运位置 |');
  });
  it('returntimeline：区间行 + 五行表（日月返照与两盘上升）', () => {
    const f = oracle.cases.returntimeline.fixture, text = buildReturnTimelineSnapshotText(f.chartObj, f.opts, f.rows);
    for (const s of ['[太阳/月亮返照时间轴]', '区间：2026 年起 3 年', '| 年份 | 太阳返照 | 首个月亮返照 | 太阳返照上升 | 月亮返照上升 |', '2026-04-12 14:22:11', '2027-05-16 17:03:22']) expect(text).toContain(s);
  });
  it('prenatalsyzygy：类型/时刻/出生前/取度发光体/取度 + 朔望盘星体表', () => {
    const f = oracle.cases.prenatalsyzygy.fixture, text = buildPrenatalSyzygySnapshotText(f.chartObj, f.syzygy, f.syzygyChart);
    for (const s of ['[产前朔望]', '类型：望（日月冲）', '时刻：1990-03-27 05:12:00', '出生前：16.14 天', '[产前朔望盘·星体位置]', '| 星体 | 星座 | 座内度 |']) expect(text).toContain(s);
    expect(text).toMatch(/取度发光体：月(亮)?（望→地平之上发光体度）/);
  });
  it('格式段覆盖入座/留逆/朔望弦/食相/行运触发五张表，并写明截断说明', () => {
    const f = oracle.cases.ephemeris.fixture, text = buildEphemerisSnapshotText(f.chartObj, f.opts, f.ephemerisResult);
    for (const s of ['[星历事件（入座 · 留逆 · 朔望弦 · 食相）]', '区间：2026-10-19 至 2027-01-17', '截断说明：区间超过 60 天上限', '每日位置只列前 60 天', '行运触发共 78 条，按时间先后只列前 60 条', '| 时间 | 星体 | 进入 | 位置 |', '| 时间 | 星体 | 方向 | 位置 |', '| 时间 | 月相 | 月亮位置 |', '| 时间 | 类型 | 细分 | 位置 | 食分 |', '| 时间 | 行运 | 相位 | 本命 | 误差 |', '[行运触发本命]', '0.004']) expect(text).toContain(s);
  });
  it('行运触发未勾选时如实写「未纳入」，不伪造空表', () => {
    const f = oracle.cases.ephemeris.fixture, text = buildEphemerisSnapshotText(f.chartObj, { ...f.opts, includeTransits: false }, f.ephemerisResult);
    expect(text).toContain('（未纳入：本次未勾选「行运触发本命」。）'); expect(text).not.toContain('| 时间 | 行运 | 相位 | 本命 | 误差 |');
  });
  it('applyUnavailableEclipsesNote：食相段整段替换为显式「未提供（未查询）」，不留占位空表', () => {
    const f = oracle.cases.ephemeris.fixture, raw = buildEphemerisSnapshotText(f.chartObj, f.opts, f.ephemerisResult);
    expect(raw).toContain('| 时间 | 类型 | 细分 | 位置 | 食分 |');
    const honest = applyUnavailableEclipsesNote(raw);
    expect(honest).toContain('食相：本机后端未提供（未查询），本段不输出占位表。'); expect(honest).not.toContain('| 时间 | 类型 | 细分 | 位置 | 食分 |');
    for (const s of ['入座：', '留与顺逆转向：', '朔望弦：', '[行运触发本命]', '[方法说明]']) expect(honest).toContain(s);
    expect(honest.length).toBeLessThan(raw.length);
  });
  it('ephemerisLimitsText：无 limits 返回空串（截断说明不硬造）', () => {
    expect(ephemerisLimitsText(null)).toBe(''); expect(ephemerisLimitsText({})).toBe(''); expect(ephemerisLimitsText({ limits: {} })).toBe('');
  });
  it('prog/vedicprog：无 methods/positions 返回空串（面板因此不落库、不覆盖旧值）', () => {
    const f = oracle.cases.prog.fixture;
    expect(buildProgSnapshotText(null, f.opts, 'prog', f.progResult)).toBe('');
    expect(buildProgSnapshotText(f.chartObj, f.opts, 'unknown-variant', f.progResult)).toBe('');
    expect(buildProgSnapshotText(f.chartObj, f.opts, 'prog', {})).toBe('');
    expect(buildProgSnapshotText(f.chartObj, f.opts, 'prog', { methods: [{ method: 'secondary', positions: [] }] })).toBe('');
  });
  it('returntimeline / prenatalsyzygy：缺 rows / 缺 syzygy 返回空串', () => {
    const rt = oracle.cases.returntimeline.fixture, eph = oracle.cases.ephemeris.fixture, ps = oracle.cases.prenatalsyzygy.fixture;
    expect(buildReturnTimelineSnapshotText(rt.chartObj, rt.opts, [])).toBe(''); expect(buildReturnTimelineSnapshotText(null, rt.opts, rt.rows)).toBe('');
    expect(buildEphemerisSnapshotText(eph.chartObj, eph.opts, null)).toBe(''); expect(buildEphemerisSnapshotText(null, eph.opts, eph.ephemerisResult)).toBe('');
    expect(buildEphemerisSnapshotText(eph.chartObj, eph.opts, { ingresses: [], stations: [], lunarPhases: [], eclipses: [], transitAspects: [] })).toBe('');
    expect(buildPrenatalSyzygySnapshotText(ps.chartObj, null, ps.syzygyChart)).toBe(''); expect(buildPrenatalSyzygySnapshotText(null, ps.syzygy, ps.syzygyChart)).toBe('');
    expect(buildPrenatalSyzygySnapshotText(ps.chartObj, ps.syzygy, null)).toContain('（产前朔望盘暂缺：未能以朔望时刻排盘。）');
  });
  it('saveTechniqueSnapshot：空文本不覆盖旧值（保留上次真实快照）', () => {
    expect(saveTechniqueSnapshot('prog', '')).toBeNull(); expect(loadTechniqueSnapshot('prog')).toBeNull();
    const f = oracle.cases.prog.fixture, text = buildProgSnapshotText(f.chartObj, f.opts, 'prog', f.progResult);
    expect(saveTechniqueSnapshot('prog', text, { tab: 'prog' })?.module).toBe('prog');
    expect(saveTechniqueSnapshot('prog', '   ')).toBeNull(); expect(loadTechniqueSnapshot('prog')?.content).toContain('[二次推运（回归黄道）]');
  });
});
