import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';

vi.mock('../src/ai/natalMountValidation', async importOriginal => ({
  ...await importOriginal<typeof import('../src/ai/natalMountValidation')>(),
  validateNatalMount: vi.fn(),
}));

import { createTechniqueComputationCache, prepareSingleTechniqueResults } from '../src/ai/pairComputation';
import { pairComputationSignature } from '../src/ai/pairContext';
import * as native from '../src/direction/astroPredictiveNativeRpc';
import { DIRECTED_FIGURES_SETTINGS_EVENT } from '../src/direction/directedFigureSettings';
import { loadAgePointSettings, saveAgePointSettings } from '../src/direction/agePointOptions';
import { loadDistSettings, saveDistSettings } from '../src/direction/distributionsOptions';
import * as bridge from '../src/platform/tauriBridge';
import { setClassicalChartGlobal } from '../src/renderers/astroClassical/classicalChartGlobals.js';
import { useProgressionDateRevision } from '../src/ai/useProgressionDateRevision';
import { agepointV313, distributionsV313 } from './fixtures/v313-fixtures';
import ephemerisOracle from './fixtures/ai-ephemeris-automatic-v313-oracle.json';
import { v315EphemerisExpected } from './support/westernSnapshotReference';
import extrareturnsOracle from './fixtures/ai-extrareturns-v313-oracle.json';
import minorFixtures from './fixtures/ai-minor-fixtures.json';
import minorOracle from './fixtures/ai-minor-oracle.json';
import balbillusOracle from './fixtures/ai-balbillus-v313-oracle.json';
import triplicityOracle from './fixtures/ai-triplicity-v312-oracle.json';
import lunationOracle from './fixtures/ai-lunation-v313-oracle.json';
import persianOracle from './fixtures/ai-persian-v313-oracle.json';
import predictiveOracle from './fixtures/ai-predictive-oracle.json';
import year129Oracle from './fixtures/ai-yearsystem129-v313-oracle.json';
import decennialsOracle from './fixtures/ai-decennials-v312-oracle.json';
import yizhangjingOracle from './fixtures/yizhangjing-oracle.json';
import { textForYizhangjingReference } from './fixtures/yizhangjing-reference-compat';
import canpingOracle from './fixtures/ai-canping-mount-v313-oracle.json';
import heluoOracle from './fixtures/ai-heluo-mount-v313-oracle.json';
import prenatalOracle from './fixtures/ai-prenatal-automatic-v313-oracle.json';
import returnTimelineOracle from './fixtures/ai-returntimeline-automatic-v313-oracle.json';

const initialTimezone = process.env.TZ;
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  if (initialTimezone === undefined) delete process.env.TZ; else process.env.TZ = initialTimezone;
});
const makeBirthCalc = (params: any, chart: any, checkAstro = true) => vi.fn(async (kind: string, reqParams?: any) => {
  if (checkAstro && kind !== 'astrology') throw Error('应使用本命星盘');
  return { kind, params: reqParams ? { ...reqParams, birth: params.birth } : params, result: { chart, params } };
});

describe('ai-automatic-age-distributions-reference', () => {
  beforeEach(() => { process.env.TZ = 'Asia/Shanghai'; localStorage.clear(); vi.useFakeTimers(); });

  it.each(agepointV313.cases)('年龄点 $profile：本命点位、设置及全文与参考端一致', async item => {
    vi.setSystemTime(new Date(item.frozenNow));
    const source = { id: item.profile, params: item.chart.params, settings: { agepoint: item.opts }, result: {} };
    const calculate = vi.fn(async (kind: string) => ({ kind, params: item.chart.params, result: { chart: item.chart.chart, params: item.chart.params } }));
    const invoke = vi.spyOn(native, 'invokeAstroPredictiveNative').mockResolvedValue(item.agepoint);
    const result = await prepareSingleTechniqueResults(source, ['agepoint'], { calculate });
    expect(result.self.agepoint?.status).toBe('ready');
    expect(result.self.agepoint?.content).toBe(item.expected);
    expect(invoke).toHaveBeenCalledWith('astro_predictive_native', expect.objectContaining({ method: 'agepoint', params: expect.objectContaining({ ...item.opts, natalAsc: item.chart.params.natalAsc, natalObjects: item.chart.chart.objects }) }));
  });

  it.each(distributionsV313.cases)('界推运 $profile：发放点、设置及全文与参考端一致', async item => {
    vi.setSystemTime(new Date(item.frozenNow));
    const source = { id: item.profile, params: item.chart.params, settings: { distributions: item.opts }, result: {} };
    const calculate = vi.fn(async (kind: string) => ({ kind, params: item.chart.params, result: { chart: item.chart.chart, params: item.chart.params, lots: item.chart.lots } }));
    const invoke = vi.spyOn(native, 'invokeAstroPredictiveNative').mockResolvedValue(item.result);
    const result = await prepareSingleTechniqueResults(source, ['distributions'], { calculate });
    expect(result.self.distributions?.status).toBe('ready');
    expect(result.self.distributions?.content).toBe(item.expected);
    expect(invoke).toHaveBeenCalledWith('astro_predictive_native', expect.objectContaining({ method: 'term_distributions', params: expect.objectContaining({ ...item.opts, asc: expect.any(Number), objects: expect.any(Array) }) }));
  });

  it('页面默认设置变化后，缓存和当前结果签名都随之失效', async () => {
    const item = agepointV313.cases[0]!;
    vi.setSystemTime(new Date(item.frozenNow));
    const source = { id: item.profile, params: item.chart.params, result: {} };
    const calculate = vi.fn(async (kind: string) => ({ kind, params: item.chart.params, result: { chart: item.chart.chart, params: item.chart.params } }));
    const invoke = vi.spyOn(native, 'invokeAstroPredictiveNative').mockResolvedValue(item.agepoint);
    const cache = createTechniqueComputationCache();
    const first = await prepareSingleTechniqueResults(source, ['agepoint'], { calculate, cache });
    localStorage.setItem('horosa.direction.settings.v1', JSON.stringify({ v: 1, values: { apMethod: 'equal5' } }));
    expect(pairComputationSignature(source, null, ['agepoint'])).not.toBe(first.signature);
    const second = await prepareSingleTechniqueResults(source, ['agepoint'], { calculate, cache });
    expect(second.self.agepoint?.status).toBe('ready');
    expect(invoke).toHaveBeenCalledTimes(2);
    expect(invoke.mock.calls[1]?.[1].params.apMethod).toBe('equal5');
  });

  it.each(['agepoint', 'distributions'] as const)('%s 页面保存后通知 AI 使用新设置', key => {
    const source = { id: 'synthetic', params: { date: '1990-05-18', time: '10:00:00' }, result: {} };
    localStorage.setItem('horosa.direction.settings.v1', JSON.stringify({ v: 1, values: { unrelated: 'kept' } }));
    const before = pairComputationSignature(source, null, [key]);
    const changed = vi.fn();
    window.addEventListener(DIRECTED_FIGURES_SETTINGS_EVENT, changed);
    try {
      if (key === 'agepoint') saveAgePointSettings({ ...loadAgePointSettings(), apMethod: 'equal5' });
      else saveDistSettings({ ...loadDistSettings(), distMethod: 'qisma' });
      expect(changed).toHaveBeenCalledTimes(1);
      expect(pairComputationSignature(source, null, [key])).not.toBe(before);
      expect(JSON.parse(localStorage.getItem('horosa.direction.settings.v1')!).values.unrelated).toBe('kept');
    } finally { window.removeEventListener(DIRECTED_FIGURES_SETTINGS_EVENT, changed); }
  });
});

describe('ai-automatic-ephemeris-reference', () => {
  beforeEach(() => { process.env.TZ = 'Asia/Shanghai'; vi.useFakeTimers(); vi.setSystemTime(new Date(ephemerisOracle.frozenNow)); setClassicalChartGlobal('eclipseTimeMode', 'max'); });
  afterEach(() => { setClassicalChartGlobal('eclipseTimeMode', 'max'); });
  const example = (zone = '+08:00') => ({
    source: { id: 'synthetic-ephemeris', params: { ...ephemerisOracle.chartObj.params, zone }, settings: { ephemeris: { startDate: '2000-01-01', includeTransits: false } }, result: {} },
    calculate: makeBirthCalc(ephemerisOracle.chartObj.params, { ...ephemerisOracle.chartObj.chart, objects: [{ id: 'Sun', lon: 22 }] }),
    invoke: vi.spyOn(bridge, 'invokeUniversalBackendRpc').mockResolvedValue({ Result: ephemerisOracle.ephemerisResult, ResultCode: 0 }),
  });

  it('请求本盘时区今日起 90 天的五类事件，并与参考正文一致', async () => {
    const { source, calculate, invoke } = example();
    const result = await prepareSingleTechniqueResults(source, ['ephemeris'], { calculate });
    expect(result.self.ephemeris?.status).toBe('ready');
    expect(result.self.ephemeris?.content).toBe(v315EphemerisExpected(ephemerisOracle.expected));
    expect(invoke).toHaveBeenCalledWith('astroextra/ephemeris', expect.objectContaining({ date: '1990/04/12', zone: '+08:00', startDate: '2026-10-19', endDate: '2027-01-17', includeTransits: true }));
    expect(invoke.mock.calls[0][1]).not.toHaveProperty('eclipseTimeMode');
    expect(result.self.ephemeris?.content).toContain('食相：\n| 时间 | 类型 |');
    expect(result.self.ephemeris?.content).toContain('截断说明：');
  });
  it('本盘跨日以及食时刻设置变化时不复用旧缓存', async () => {
    vi.setSystemTime(new Date('2026-01-01T04:59:59Z'));
    const { source, calculate, invoke } = example('-05:00');
    const cache = createTechniqueComputationCache();
    const first = await prepareSingleTechniqueResults(source, ['ephemeris'], { calculate, cache });
    vi.setSystemTime(new Date('2026-01-01T05:00:01Z'));
    const second = await prepareSingleTechniqueResults(source, ['ephemeris'], { calculate, cache });
    setClassicalChartGlobal('eclipseTimeMode', 'syzygy');
    const third = await prepareSingleTechniqueResults(source, ['ephemeris'], { calculate, cache });
    expect([first.self.ephemeris?.status, second.self.ephemeris?.status, third.self.ephemeris?.status]).toEqual(['ready', 'ready', 'ready']);
    expect(invoke.mock.calls.map(call => (call[1] as { startDate?: string }).startDate)).toEqual(['2025-12-31', '2026-01-01', '2026-01-01']);
    expect(invoke.mock.calls[2][1]).toMatchObject({ eclipseTimeMode: 'syzygy' });
  });
  it('缺少食相数组或服务器失败时不将未查询当成没有食相', async () => {
    const { source, calculate, invoke } = example();
    const incomplete: any = { ...ephemerisOracle.ephemerisResult };
    delete incomplete.eclipses;
    invoke.mockResolvedValueOnce({ ResultCode: 0, Result: incomplete });
    expect((await prepareSingleTechniqueResults(source, ['ephemeris'], { calculate })).self.ephemeris?.status).toBe('missing');
    invoke.mockResolvedValueOnce({ ResultCode: 1, Result: ephemerisOracle.ephemerisResult });
    expect((await prepareSingleTechniqueResults(source, ['ephemeris'], { calculate })).self.ephemeris?.status).toBe('missing');
  });
});

describe('ai-automatic-extrareturns-reference', () => {
  const fixture: any = extrareturnsOracle.edge;
  beforeEach(() => { process.env.TZ = 'Asia/Shanghai'; vi.useFakeTimers(); vi.setSystemTime(new Date(extrareturnsOracle.frozenNow)); });
  const example = () => ({
    source: { id: 'synthetic-extra-returns', params: fixture.chart.params, result: {} },
    calculate: makeBirthCalc(fixture.chart.params, fixture.chart.chart),
    invoke: vi.spyOn(native, 'invokeAstroPredictiveNative').mockImplementation(async (_ep, p) => fixture.results[String(p.params.body)]),
  });

  it('三体各取五回并保留真交点、逆行三过和未找到的回次', async () => {
    const { source, calculate, invoke } = example();
    const result = await prepareSingleTechniqueResults(source, ['extrareturns'], { calculate });
    expect(result.self.extrareturns?.status).toBe('ready');
    expect(result.self.extrareturns?.content).toBe(fixture.expected);
    expect(invoke.mock.calls.map(call => call[1].params.body)).toEqual(['Saturn', 'Jupiter', 'Node']);
    for (const call of invoke.mock.calls) expect(call[1]).toMatchObject({ method: 'planetreturn', params: { count: 5, westNodeType: 'true', zone: '+08:00' } });
  });
  it('任一体的真实返照结果缺失时不把不完整结果标为就绪', async () => {
    const { source, calculate, invoke } = example();
    invoke.mockImplementation(async (_ep, p) => p.params.body === 'Node' ? null : fixture.results[String(p.params.body)]);
    expect((await prepareSingleTechniqueResults(source, ['extrareturns'], { calculate })).self.extrareturns?.status).toBe('missing');
  });
});

describe('ai-automatic-planetaryarc-reference', () => {
  const fixture: any = minorFixtures.cases.planetaryarc;
  beforeEach(() => { process.env.TZ = 'Asia/Shanghai'; vi.useFakeTimers(); vi.setSystemTime(new Date(minorFixtures.frozenNow)); localStorage.clear(); setClassicalChartGlobal('transitOrb', 1); });
  afterEach(() => { setClassicalChartGlobal('transitOrb', 1); });
  const example = (settings: Record<string, unknown> = {}) => ({
    source: { id: 'synthetic-planetaryarc', params: fixture.chartObj.params, settings: { planetaryarc: settings }, result: {} },
    calculate: makeBirthCalc(fixture.chartObj.params, fixture.chartObj.chart),
    invoke: vi.spyOn(native, 'invokeAstroPredictiveNative').mockResolvedValue(fixture.result),
  });

  it('本命与各项设置传入计算，全文与参考端金标一致', async () => {
    const { source, calculate, invoke } = example({ targetDatetime: fixture.opts.datetime, arcSource: fixture.opts.arcSource, asporb: fixture.opts.asporb, nodeRetrograde: fixture.opts.nodeRetrograde });
    const result = await prepareSingleTechniqueResults(source, ['planetaryarc'], { calculate });
    expect(result.self.planetaryarc?.status).toBe('ready');
    expect(result.self.planetaryarc?.content).toBe(minorOracle.expected.planetaryarc);
    expect(calculate).toHaveBeenCalledTimes(1);
    expect(invoke).toHaveBeenCalledWith('astro_predictive_native', expect.objectContaining({ method: 'planetary_arc', params: expect.objectContaining({ datetime: fixture.opts.datetime, targetDate: '2026-10-19', targetTime: '12:00:00', dirZone: '+08:00', arcSource: 'Moon', asporb: 1, nodeRetrograde: false }) }));
  });
  it('按本命时区的明天此刻计算，跨分钟后不复用旧结果', async () => {
    const { source, calculate, invoke } = example();
    source.params = { ...source.params, zone: '-08:00' };
    vi.setSystemTime(new Date('2026-01-01T00:30:59Z'));
    const cache = createTechniqueComputationCache();
    const first = await prepareSingleTechniqueResults(source, ['planetaryarc'], { calculate, cache });
    expect(invoke.mock.calls[0][1].params).toMatchObject({ datetime: '2026-01-01 16:30:59', targetTime: '16:30:59', dirZone: '-08:00' });
    vi.setSystemTime(new Date('2026-01-01T00:31:00Z'));
    expect(pairComputationSignature(source, null, ['planetaryarc'])).not.toBe(first.signature);
    await prepareSingleTechniqueResults(source, ['planetaryarc'], { calculate, cache });
    expect(invoke).toHaveBeenCalledTimes(2);
    expect(invoke.mock.calls[1][1].params.datetime).toBe('2026-01-01 16:31:00');
  });
  it('按参考端区间扫描逐个计算，并保留起止时段标记', async () => {
    const { source, calculate, invoke } = example({ targetDatetime: '2024-01-31 08:30', datetimeEnd: '2024-05-05 08:30', scanStep: 'm', arcSource: 'Mars', asporb: 2, nodeRetrograde: true });
    const result = await prepareSingleTechniqueResults(source, ['planetaryarc'], { calculate });
    expect(result.self.planetaryarc?.status).toBe('ready');
    expect(invoke.mock.calls.map(call => call[1].params.datetime)).toEqual(['2024-01-31 08:30', '2024-03-01 08:30', '2024-04-01 08:30', '2024-05-01 08:30']);
    expect(invoke.mock.calls[0][1].params).toMatchObject({ arcSource: 'Mars', asporb: 2, nodeRetrograde: true });
    expect(result.self.planetaryarc?.content).toContain('—— 时段 1/4 · 2024-01-31 08:30 ——');
    expect(result.self.planetaryarc?.content).toContain('—— 时段 4/4 · 2024-05-01 08:30 ——');
  });
  it('未取得真实行星弧位置时显示缺失', async () => {
    const { source, calculate, invoke } = example({ targetDatetime: '2026-10-19 12:00' });
    invoke.mockResolvedValue({ chart: { objects: [], aspects: [] } });
    expect((await prepareSingleTechniqueResults(source, ['planetaryarc'], { calculate })).self.planetaryarc?.status).toBe('missing');
  });
  it('全局容许度改变后重新计算，显式值仍优先', async () => {
    const { source, calculate, invoke } = example({ targetDatetime: '2026-10-19 12:00' });
    const cache = createTechniqueComputationCache();
    const first = await prepareSingleTechniqueResults(source, ['planetaryarc'], { calculate, cache });
    expect(invoke.mock.calls[0][1].params.asporb).toBe(1);
    setClassicalChartGlobal('transitOrb', 3);
    expect(pairComputationSignature(source, null, ['planetaryarc'])).not.toBe(first.signature);
    await prepareSingleTechniqueResults(source, ['planetaryarc'], { calculate, cache });
    expect(invoke.mock.calls[1][1].params.asporb).toBe(3);
    source.settings.planetaryarc.asporb = 2;
    await prepareSingleTechniqueResults(source, ['planetaryarc'], { calculate, cache });
    expect(invoke.mock.calls[2][1].params.asporb).toBe(2);
  });
  it('未指定时刻时跨分钟刷新，容许度变更也触发更新', () => {
    vi.setSystemTime(new Date('2026-01-01T00:30:59Z'));
    const { source } = example();
    const { result, unmount } = renderHook(() => useProgressionDateRevision(source, null, ['planetaryarc']));
    expect(result.current).toBe(0);
    act(() => { vi.advanceTimersByTime(1100); }); expect(result.current).toBe(1);
    act(() => { setClassicalChartGlobal('transitOrb', 3); }); expect(result.current).toBe(2);
    unmount();
  });
  it('区间超过 30 段时标注截断并停止请求', async () => {
    const { source, calculate, invoke } = example({ targetDatetime: '2026-01-01 12:00', datetimeEnd: '2026-03-01 12:00', scanStep: 'd' });
    const result = await prepareSingleTechniqueResults(source, ['planetaryarc'], { calculate });
    expect(result.self.planetaryarc?.status).toBe('ready');
    expect(invoke).toHaveBeenCalledTimes(30);
    expect(result.self.planetaryarc?.content).toContain('—— 时段 30/30 · 2026-01-30 12:00 ——');
    expect(result.self.planetaryarc?.content).toContain('区间扫描已达单次上限 30 段');
  });
  it.each(['2026-01-02 11:59', '2026-01-02 12:59'])('扫描至 %s 只有一个时点时保留原始秒值', async datetimeEnd => {
    const { source, calculate, invoke } = example({ targetDatetime: '2026-01-02 12:00:35', datetimeEnd, scanStep: 'd' });
    const result = await prepareSingleTechniqueResults(source, ['planetaryarc'], { calculate });
    expect(result.self.planetaryarc?.status).toBe('ready');
    expect(invoke).toHaveBeenCalledTimes(1);
    expect(invoke.mock.calls[0][1].params.datetime).toBe('2026-01-02 12:00:35');
  });
});

describe('ai-automatic-predictive-reference', () => {
  const expected: Record<string, string> = {
    balbillus: balbillusOracle.expected, triplicityrulers: triplicityOracle.expected,
    keypoints: (minorOracle.expected as Record<string, string>).keypoints,
    lunationphase: lunationOracle.expected, persiandirected: persianOracle.expected,
  };
  beforeEach(() => { process.env.TZ = 'Asia/Shanghai'; vi.useFakeTimers(); vi.setSystemTime(new Date(minorFixtures.frozenNow)); });
  const example = (key: keyof typeof minorFixtures.cases, settings: Record<string, unknown> = {}) => {
    const chartObj = minorFixtures.cases[key].chartObj;
    return {
      source: { id: 'synthetic', name: '合成案例', kind: 'astrology', params: { ...chartObj.params }, settings: { [key]: settings }, result: {} },
      calculate: async (kind: string) => { if (kind !== 'astrology') throw new Error(`意外的计算类型：${kind}`); return { kind, params: chartObj.params, result: { chart: chartObj.chart } }; },
    };
  };

  it.each([{}, { annualMethod: 'liunian' }])('一掌经：采用原盘四柱及所选流派 %j，正文与参考端一致', async opts => {
    const anchor = yizhangjingOracle.cases.find((item: any) => item.params.date === '1985-06-20' && item.params.time === '09:30:00' && item.params.lon === 120 && item.params.timeAlg === 1 && item.params.gender === 1 && JSON.stringify(item.opts) === JSON.stringify(opts));
    expect(anchor).toBeTruthy();
    const source = { id: 'yzj', params: { ...anchor!.params, zone: '+08:00', lat: 30 }, settings: { yizhangjing: opts }, result: {} };
    const calculate = vi.fn();
    const result = await prepareSingleTechniqueResults(source, ['yizhangjing'], { calculate });
    expect(result.self.yizhangjing?.status).toBe('ready');
    expect(textForYizhangjingReference(result.self.yizhangjing!.content)).toBe(anchor!.expect.snapshotText);
    expect(calculate).not.toHaveBeenCalled();
  });
  it.each(canpingOracle.cases)('参评数：按原盘与已选大运法产出完整本命、大运及流年', async item => {
    const calculate = vi.fn();
    const result = await prepareSingleTechniqueResults({ id: item.params.date, params: item.params, settings: { canping: item.opts }, result: {} }, ['canping'], { calculate });
    expect(result.self.canping?.status).toBe('ready');
    expect(result.self.canping?.content).toBe(item.expected);
    expect(calculate).not.toHaveBeenCalled();
  });
  it.each(heluoOracle.cases)('河洛：使用真实节气和所选法门生成完整卦象与岁运', async item => {
    const calculate = vi.fn();
    const result = await prepareSingleTechniqueResults({ id: item.params.date, params: item.params, settings: { heluo: item.opts }, result: {} }, ['heluo'], { calculate });
    expect(result.self.heluo?.status).toBe('ready');
    expect(result.self.heluo?.content).toBe(item.expected);
    expect(calculate).not.toHaveBeenCalled();
  });
  it.each(['balbillus', 'triplicityrulers', 'keypoints', 'lunationphase', 'persiandirected'] as const)('%s 使用参考端快照正文', async key => {
    const { source, calculate } = example(key);
    const result = await prepareSingleTechniqueResults(source, [key], { calculate });
    expect(result.self[key]?.status).toBe('ready');
    expect(result.self[key]?.content).toBe(expected[key]);
  });
  it('三分主星使用此技法保存的阶段划分和寿命', async () => {
    const { source, calculate } = example('triplicityrulers', { division: 'halves', lifespan: 96 });
    const result = await prepareSingleTechniqueResults(source, ['triplicityrulers'], { calculate });
    expect(result.self.triplicityrulers?.status).toBe('ready');
    expect(result.self.triplicityrulers?.content).toContain('主三分主星（上半生）');
    expect(result.self.triplicityrulers?.content).toContain('0–48岁');
    expect(result.self.triplicityrulers?.content).toContain('48–96岁');
  });
  it('缺少太阳和月亮时不把月相推运标为已就绪', async () => {
    const { source } = example('lunationphase');
    const calculate = async () => ({ params: source.params, result: { chart: { objects: [{ id: 'Asc', lon: 10 }] } } });
    expect((await prepareSingleTechniqueResults(source, ['lunationphase'], { calculate })).self.lunationphase?.status).toBe('missing');
  });
  it('行星年龄自动挂载与参考端的七阶及行星年表一致', async () => {
    vi.setSystemTime(new Date(predictiveOracle.meta.frozenNow));
    const reference = predictiveOracle.cases.planetaryages;
    const chartObj = reference.fixture.chartObj;
    const result = await prepareSingleTechniqueResults({ id: 'ages', params: chartObj.params, result: {} }, ['planetaryages'], { calculate: async (kind: string) => { if (kind !== 'astrology') throw new Error('需要本命盘'); return { kind, params: chartObj.params, result: { chart: chartObj.chart } }; } });
    expect(result.self.planetaryages?.status).toBe('ready');
    expect(result.self.planetaryages?.content).toBe(reference.expected);
  });
  it('129 年系统自动挂载使用此技法保存的四项设置', async () => {
    vi.setSystemTime(new Date(year129Oracle.frozenNow));
    const chartObj = year129Oracle.chart;
    const source = { id: '129', params: { ...chartObj.params, startPlanet: 'Moon' }, result: {}, settings: { yearsystem129: { ys129StartPlanet: 'sect', ys129Order: 'chaldean', ys129YearType: 'hellenistic', ys129SubRule: 'proportional' } } };
    const result = await prepareSingleTechniqueResults(source, ['yearsystem129'], { calculate: async (kind: string) => { if (kind !== 'astrology') throw new Error('需要本命盘'); return { kind, params: chartObj.params, result: { chart: chartObj.chart } }; } });
    expect(result.self.yearsystem129?.status).toBe('ready');
    expect(result.self.yearsystem129?.content).toBe(year129Oracle.expected);
  });
  it('十年大运自动挂载使用此技法保存的顺序和历法', async () => {
    vi.setSystemTime(new Date(decennialsOracle.frozenNow));
    const reference = decennialsOracle.cases['dec-l1-all-night-chaldean-hephaistio-365'];
    const chartObj = reference.chartObj;
    const result = await prepareSingleTechniqueResults({ id: 'decennials', params: chartObj.params, result: {}, settings: { decennials: reference.opts } }, ['decennials'], { calculate: async (kind: string) => { if (kind !== 'astrology') throw new Error('需要本命盘'); return { kind, params: chartObj.params, result: { chart: chartObj.chart } }; } });
    expect(result.self.decennials?.status).toBe('ready');
    expect(result.self.decennials?.content).toBe(reference.expected);
  });
});

describe('ai-automatic-prenatal-reference', () => {
  beforeEach(() => { process.env.TZ = 'Asia/Shanghai'; vi.useFakeTimers(); vi.setSystemTime(new Date(prenatalOracle.frozenNow)); });
  const example = (extra: Record<string, any> = {}) => ({
    source: { id: 'synthetic-prenatal', params: { ...prenatalOracle.chartObj.params, ...extra }, result: {} },
    calculate: makeBirthCalc(prenatalOracle.chartObj.params, { ...prenatalOracle.chartObj.chart, objects: [{ id: 'Sun', lon: 22 }] }),
    invoke: vi.spyOn(native, 'invokeAstroPredictiveNative').mockResolvedValue(prenatalOracle.syzygy),
    derived: vi.spyOn(bridge, 'calculateChartNative').mockResolvedValue({ result: prenatalOracle.syzygyChart }),
  });

  it('以真实朔望时刻、出生地重新排盘，完整正文与参考一致', async () => {
    const { source, calculate, invoke, derived } = example();
    const result = await prepareSingleTechniqueResults(source, ['prenatalsyzygy'], { calculate });
    expect(result.self.prenatalsyzygy?.status).toBe('ready');
    expect(result.self.prenatalsyzygy?.content).toBe(prenatalOracle.expected);
    expect(invoke.mock.calls[0][1]).toMatchObject({ method: 'prenatal_syzygy', params: { date: '1990/04/12', time: '08:30:00', zone: '+08:00', lat: 39.9, lon: 116.4 } });
    expect(derived.mock.calls[0][0]).toMatchObject({ kind: 'astrology', fullAstrology: true, chartDefaults: 'derived', params: { date: '1990/03/27', time: '05:12:00', zone: '+08:00', lat: 39.9, lon: 116.4, hsys: 1 } });
  });
  it('保留恒星黄道和古典参数给朔望盘，且不携带本命寿度模式', async () => {
    const { source, calculate, derived } = example({ zodiacal: 1, siderealAyanamsa: 'lahiri', westNodeType: 'true', triplicity: 'Ptolemy', guolaoLifeMode: 'sun' });
    const result = await prepareSingleTechniqueResults(source, ['prenatalsyzygy'], { calculate });
    expect(result.self.prenatalsyzygy?.status).toBe('ready');
    const params = derived.mock.calls[0][0].params;
    expect(params).toMatchObject({ zodiacal: 1, siderealAyanamsa: 'lahiri', westNodeType: 'true', triplicity: 'Ptolemy' });
    expect(params).not.toHaveProperty('guolaoLifeMode');
  });
  it('朔望时间无效或重排缺少真实星体时标为缺失', async () => {
    const { source, calculate, invoke, derived } = example();
    invoke.mockResolvedValueOnce({ ...prenatalOracle.syzygy, datetime: 'not-a-date' });
    expect((await prepareSingleTechniqueResults(source, ['prenatalsyzygy'], { calculate })).self.prenatalsyzygy?.status).toBe('missing');
    expect(derived).not.toHaveBeenCalled();
    derived.mockResolvedValueOnce({ result: { chart: { objects: [] } } });
    expect((await prepareSingleTechniqueResults(source, ['prenatalsyzygy'], { calculate })).self.prenatalsyzygy?.status).toBe('missing');
  });
});

describe('ai-automatic-returntimeline-reference', () => {
  beforeEach(() => { process.env.TZ = 'Asia/Shanghai'; vi.useFakeTimers(); vi.setSystemTime(new Date(returnTimelineOracle.frozenNow)); });
  const example = (zone = '+08:00') => ({
    source: { id: 'synthetic-returntimeline', params: { ...returnTimelineOracle.chart.params, zone }, settings: { returntimeline: { startYear: 2000, count: 3 } }, result: {} },
    calculate: makeBirthCalc(returnTimelineOracle.chart.params, { ...returnTimelineOracle.chart.chart, objects: [{ id: 'Sun', lon: 22 }] }),
    invoke: vi.spyOn(native, 'invokeAstroPredictiveNative').mockImplementation(async (_ep, p) => {
      const start = Number(p.params.startYear);
      return { rows: returnTimelineOracle.rows.map((row, idx) => ({ ...row, year: start + idx, solarReturn: { datetime: `${start + idx}${row.solarReturn.datetime.slice(4)}` }, lunarReturn: { datetime: `${start + idx}${row.lunarReturn.datetime.slice(4)}` } })) };
    }),
  });

  it('与参考端完整正文一致，并从本盘时区的今年开始计算 12 年', async () => {
    const { source, calculate, invoke } = example();
    const result = await prepareSingleTechniqueResults(source, ['returntimeline'], { calculate });
    expect(result.self.returntimeline?.status).toBe('ready');
    expect(result.self.returntimeline?.content).toBe(returnTimelineOracle.expected);
    expect(invoke).toHaveBeenCalledOnce();
    expect(invoke.mock.calls[0][1]).toMatchObject({ method: 'returns', params: { date: '1990/04/12', zone: '+08:00', startYear: 2026, count: 12, hsys: 1 } });
  });
  it('以本盘时区而非运行设备时区确定跨年默认年份', async () => {
    vi.setSystemTime(new Date('2026-01-01T01:00:00Z'));
    const { source, calculate, invoke } = example('-05:00');
    const result = await prepareSingleTechniqueResults(source, ['returntimeline'], { calculate });
    expect(result.self.returntimeline?.status).toBe('ready');
    expect(invoke.mock.calls[0][1].params.startYear).toBe(2025);
    expect(result.self.returntimeline?.content).toContain('区间：2025 年起 12 年');
  });
  it('真实返回缺年、错序或缺返照时刻时不报告已就绪', async () => {
    const { source, calculate, invoke } = example();
    for (const rows of [returnTimelineOracle.rows.slice(0, 11), returnTimelineOracle.rows.map((r, i) => i === 3 ? { ...r, year: 2099 } : r), returnTimelineOracle.rows.map((r, i) => i === 3 ? { ...r, lunarReturn: {} } : r)]) {
      invoke.mockResolvedValueOnce({ rows });
      expect((await prepareSingleTechniqueResults(source, ['returntimeline'], { calculate })).self.returntimeline?.status).toBe('missing');
    }
  });
  it('跨本盘时区新年不会复用上一年缓存', async () => {
    vi.setSystemTime(new Date('2026-01-01T04:59:59Z'));
    const { source, calculate, invoke } = example('-05:00');
    const cache = createTechniqueComputationCache();
    const first = await prepareSingleTechniqueResults(source, ['returntimeline'], { calculate, cache });
    vi.setSystemTime(new Date('2026-01-01T05:00:01Z'));
    const second = await prepareSingleTechniqueResults(source, ['returntimeline'], { calculate, cache });
    expect(first.self.returntimeline?.status).toBe('ready');
    expect(second.self.returntimeline?.status).toBe('ready');
    expect(invoke.mock.calls.map(call => call[1].params.startYear)).toEqual([2025, 2026]);
  });
});
