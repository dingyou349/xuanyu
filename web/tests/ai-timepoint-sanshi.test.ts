import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildQuickMountSource } from '../src/ai/quickMount';
import { buildSingleTechniqueContext, sourceSignature } from '../src/ai/pairContext';
import { createCaseTechniqueCache, hasCaseTechniqueCalculation, prepareCaseTechniqueResults, TIMEPOINT_BATCH_TECHNIQUES } from '../src/ai/caseTechniqueComputation';
import { buildLocalJieqiYearSeed } from '../src/platform/qimen/DunJiaCalc';
import { parseSnapshotSections } from '../src/platform/sanshi/sanshiSnapshotSections.js';
import { buildSanShiZiweiSihuaSnapshotLines } from '../src/platform/sanshi/sanShiZiWeiSihuaSlice.js';
import { calculateZiweiFull } from '../src/platform/ziwei/ziweiCalculation';
import { writeGlobalSettings } from '../src/shell/globalSettings';
import taiyiFixture from './fixtures/taiyi-historical-v312.json';

const { calculate, seed } = vi.hoisted(() => ({ calculate: vi.fn(), seed: vi.fn() }));
vi.mock('../src/platform/tauriBridge', async original => ({ ...await original<typeof import('../src/platform/tauriBridge')>(), calculateChartNative: calculate }));
vi.mock('../src/platform/mundane/nativeRequest', () => ({ fetchPreciseJieqiSeed: seed }));

const source = buildQuickMountSource('event', { date: '2001-02-03', time: '04:05:06', zone: '+08:00',
  latitude: 39.9, longitude: 116.4, cityName: '合成地点', name: '合成起课', gender: 'female' }, 'sanshi-test');
const ziwei = calculateZiweiFull({ date: source.params.date, time: source.params.time, zone: source.params.zone,
  lat: 39.9, lon: 116.4, gender: 'female', timeAlg: 0, after23NewDay: 1, lateZiHourUseNextDay: 1 }).chart;
const astro = { isDiurnal: true, objects: [
  { id: 'Sun', sign: 'Sagittarius', lon: 267, signlon: 27, ra: 265, house: 11, ruleHouses: [6] },
  { id: 'Asc', sign: 'Aquarius', lon: 309, ra: 31, eastPointLon: 309 },
] };
const calendar = { nongli: { birth: '2001-02-03 03:36:54', year: '辛巳', yearJieqi: '庚辰', month: '正月', day: '十一',
  time: '壬寅', monthGanZi: '己丑', dayGanZi: '丁酉', jiedelta: '小寒后第29天' },
  fourColumns: { year: { ganzi: '庚辰' }, month: { ganzi: '己丑' }, day: { ganzi: '丁酉' }, time: { ganzi: '壬寅' } },
  xun: { 旬首: '甲子', 旬空: '戌亥' }, gods: {}, godsYear: { taisui1: {} }, godsMonth: {}, godsGan: {}, godsZi: {} };

beforeEach(() => {
  localStorage.clear(); vi.resetAllMocks();
  calculate.mockImplementation(async ({ kind, params }: any) => kind === 'astrology'
    ? { result: { chart: { ...astro, objects: astro.objects.map(object => object.id === 'Sun'
        ? { ...object, house: Number(params?.hsys ?? 0) === 1 ? 10 : object.house } : object) } } }
    : kind === 'ziwei' ? { result: { chart: ziwei } }
    : kind === 'taiyi' ? { result: { ...taiyiFixture.cases[0].result, dateStr: '2001-02-03', timeStr: '04:05:06',
      clockTime: '2001-02-03 04:05:06', calculationTime: '2001-02-03 04:05:06' } }
    : { result: { liureng: calendar } });
  seed.mockImplementation(async ({ year, zone }: { year: number; zone: string }) => buildLocalJieqiYearSeed(year, zone));
  // Some dynamic imports resolve the real bridge in Vitest; isolate its HTTP path too.
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body || '{}'));
    const kind = body.operation === 'astro.chart' ? 'astrology' : body.kind;
    const response = await calculate({ kind, params: body.params });
    return { ok: true, json: async () => kind === 'astrology'
      ? { response: { ResultCode: 0, Result: response.result } } : response };
  }));
});
afterEach(() => { localStorage.clear(); vi.unstubAllGlobals(); });

describe('AI 按起课时间挂载三式合一', () => {
  it('同一时地计算三盘，按参考端的段名组合完整六壬、奇门与太乙', async () => {
    expect(hasCaseTechniqueCalculation(source, ['sanshiunited'])).toBe(true);
    expect(TIMEPOINT_BATCH_TECHNIQUES).toContain('sanshiunited');
    const result = await prepareCaseTechniqueResults(source, ['sanshiunited']);
    const value = result.self.sanshiunited;
    expect(value.status, value.content).toBe('ready');
    expect(value.content).toContain('[大六壬]');
    expect(value.content).toContain('[十二盘式]');
    expect(value.content).toContain('[奇门遁甲]');
    expect(value.content).toContain('[奇门九宫方盘]');
    expect(value.content).toContain('[太乙]');
    expect(value.content).toContain('2001-02-03');
    expect(value.content).toContain('十二长生五行：土');
    expect(value.content).not.toMatch(/\bundefined\b|\bNaN\b/);
    expect(calculate.mock.calls.every(([request]) => request.params.date === '2001-02-03' && request.params.time === '04:05:06')).toBe(true);
    const sections = parseSnapshotSections(value.content);
    expect(Object.keys(sections).filter(name => /^(正|东|西).+宫$/.test(name))).toEqual([
      '正北坎宫', '东北艮宫', '正东震宫', '东南巽宫', '正南离宫', '西南坤宫', '正西兑宫', '西北乾宫',
    ]);
    expect(sections['正北坎宫']).toEqual(expect.arrayContaining([
      expect.stringContaining('遁甲：天盘干：'), '人事宫位：第 1 宫', expect.stringMatching(/^六壬：天盘：[子丑寅卯辰巳午未申酉戌亥]；神将：.+/),
    ]));
    expect(sections['东北艮宫']).toContain('星盘：太阳 (10th; 6R)27°00');
    expect(calculate).toHaveBeenCalledWith(expect.objectContaining({ kind: 'astrology',
      params: expect.objectContaining({ hsys: 1, date: '2001-02-03', time: '04:05:06' }) }));
    expect(sections['紫微四化']).toEqual(buildSanShiZiweiSihuaSnapshotLines(ziwei, 0, 0));
    expect(sections['紫微四化']).toContain('四化随当前紫微流派（通用·飞星）取表；按起课时间排盘。');
    expect(calculate).toHaveBeenCalledWith(expect.objectContaining({ kind: 'ziwei', contractZiwei: true,
      params: { date: '2001-02-03', time: '04:05:06', zone: '+08:00', latitude: 39.9, longitude: 116.4,
        gender: 'female', options: { timeAlg: 0, after23NewDay: true, lateZiHourUseNextDay: true } } }));
  });

  it('赤道外圈的上升取法改变第一宫位置，快照只在该宫写明取法', async () => {
    for (const [ascRaMode, firstPalace, label] of [
      ['classic', '正北坎宫', '经典'],
      ['improved', '正西兑宫', '改进'],
    ]) {
      const selected = { ...source, params: { ...source.params, options: { outerCoord: 'equatorial', ascRaMode } } };
      const value = (await prepareCaseTechniqueResults(selected, ['sanshiunited'])).self.sanshiunited;
      expect(value.status, value.content).toBe('ready');
      const sections = parseSnapshotSections(value.content);
      expect(sections[firstPalace]).toEqual(expect.arrayContaining(['人事宫位：第 1 宫',
        expect.stringContaining('上升取法：' + label)]));
      expect(value.content.match(/上升取法：/g)).toHaveLength(1);
    }
  });

  it('紫微接口不可用时保留已有三盘和逐宫，不补造四化', async () => {
    const original = calculate.getMockImplementation()!;
    calculate.mockImplementation(request => request.kind === 'ziwei'
      ? Promise.reject(new Error('offline')) : original(request));
    const value = (await prepareCaseTechniqueResults(source, ['sanshiunited'])).self.sanshiunited;
    expect(value.status, value.content).toBe('ready');
    expect(value.content).toContain('[正北坎宫]');
    expect(value.content).not.toContain('[紫微四化]');
  });

  it('已存三式缺失完整冻结结果时拒绝仅有时间签名的旧正文', async () => {
    const saved = { ...source, kind: 'sanshi', aiSource: { namespace: 'local', id: 'saved' }, result: { frozen: true } };
    const result = await prepareCaseTechniqueResults(saved, ['sanshiunited']);
    expect(result.self.sanshiunited).toMatchObject({ status: 'missing' });
    const snapshots = [
      { module: 'sanshiunited', version: 1 as const, content: '其他来源', createdAt: '', meta: { sourceSignature: 'other' } },
      { module: 'sanshiunited', version: 1 as const, content: '原来保存的三式', createdAt: '', meta: { sourceSignature: sourceSignature(saved) } },
    ];
    expect(buildSingleTechniqueContext(saved, ['sanshiunited'], { computed: result, snapshots }).fullText).not.toContain('原来保存的三式');
    expect(calculate).not.toHaveBeenCalled();
  });

  it('三盘有一项不完整时不发布看似完整的三式', async () => {
    calculate.mockImplementation(async ({ kind }: any) => kind === 'taiyi' ? { result: {} }
      : kind === 'astrology' ? { result: { chart: { isDiurnal: true, objects: [{ id: 'Sun', sign: 'Sagittarius', lon: 267 }] } } }
      : { result: { liureng: calendar } });
    const result = await prepareCaseTechniqueResults(source, ['sanshiunited']);
    expect(result.self.sanshiunited.status).toBe('missing');
    expect(result.self.sanshiunited.content).toContain('太乙');
    expect(result.self.sanshiunited.content).not.toContain('[大六壬]');
  });

  it('非默认日界不冒充默认盘；取消不发布迟到结果', async () => {
    const cache = createCaseTechniqueCache();
    expect((await prepareCaseTechniqueResults(source, ['sanshiunited'], { cache })).self.sanshiunited.status).toBe('ready');
    writeGlobalSettings({ dayBoundary: 'after24', lateZiHourMode: 'today' });
    expect((await prepareCaseTechniqueResults(source, ['sanshiunited'], { cache })).self.sanshiunited.status).toBe('missing');
    const controller = new AbortController(); controller.abort();
    await expect(prepareCaseTechniqueResults(source, ['sanshiunited'], { signal: controller.signal })).rejects.toThrow(/取消/);
  });

  it('切换来源或取消时，不把旧请求结果发布或写入缓存', async () => {
    let release!: () => void;
    const blocked = new Promise<void>(resolve => { release = resolve; });
    const original = calculate.getMockImplementation()!;
    calculate.mockImplementation(async (...args: any[]) => { await blocked; return original(...args); });
    const cache = createCaseTechniqueCache(), controller = new AbortController(), onProgress = vi.fn();
    const pending = prepareCaseTechniqueResults(source, ['sanshiunited'], { cache, signal: controller.signal, onProgress });
    await vi.waitFor(() => expect(calculate).toHaveBeenCalled());
    controller.abort();
    release();
    await expect(pending).rejects.toThrow(/取消/);
    expect(onProgress).not.toHaveBeenCalled();
    expect(cache.entries.has('sanshiunited')).toBe(false);
  });
});
