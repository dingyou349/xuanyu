import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createCaseTechniqueCache, hasCaseTechniqueCalculation, prepareCaseTechniqueResults, TIMEPOINT_BATCH_TECHNIQUES } from '../src/ai/caseTechniqueComputation';
import { buildSingleTechniqueContext, sourceSignature } from '../src/ai/pairContext';
import { buildQuickMountSource } from '../src/ai/quickMount';
import { referenceTimeSeed } from '../src/ai/timepointSeeded';
import { huangjiCaseSnapshotText } from '../src/platform/huangjiCase';
import { buildLocalJieqiYearSeed } from '../src/platform/qimen/DunJiaCalc';
import { parseSnapshotSections } from '../src/platform/sanshi/sanshiSnapshotSections.js';
import { buildSanShiZiweiSihuaSnapshotLines } from '../src/platform/sanshi/sanShiZiWeiSihuaSlice.js';
import { calculateZiweiFull } from '../src/platform/ziwei/ziweiCalculation';
import { writeGlobalSettings } from '../src/shell/globalSettings';
import huangjiOracle from './fixtures/ai-huangji-mount-v3132-oracle.json';
import taiyiFixture from './fixtures/taiyi-historical-v312.json';

const { calculate, seed } = vi.hoisted(() => ({ calculate: vi.fn(), seed: vi.fn() }));
vi.mock('../src/platform/tauriBridge', async original => ({ ...await original<typeof import('../src/platform/tauriBridge')>(), calculateChartNative: calculate }));
vi.mock('../src/platform/mundane/nativeRequest', () => ({ fetchPreciseJieqiSeed: seed }));

const makeSource = (id: string, overrides: Record<string, unknown> = {}) => buildQuickMountSource('event', {
  date: '2001-02-03', time: '04:05:06', zone: '+08:00', latitude: 39.9, longitude: 116.4, cityName: '合成地点', name: '合成起课', gender: 'male', ...overrides,
}, id);
const stubFetchToCalculate = (mapRequest?: (body: any) => Promise<unknown>) => {
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body || '{}'));
    return { ok: true, json: async () => (mapRequest ? await mapRequest(body) : await calculate(body)) };
  }));
};
async function expectAborted(source: ReturnType<typeof makeSource>, techniques: string[]) {
  const controller = new AbortController(); controller.abort();
  await expect(prepareCaseTechniqueResults(source, techniques, { signal: controller.signal })).rejects.toThrow(/取消/);
}
async function expectSavedMissingNoFallback(saved: any, key: string, staleContent: string) {
  const computed = await prepareCaseTechniqueResults(saved, [key]);
  expect(computed.self[key]).toMatchObject({ status: 'missing' });
  const snapshots = [{ module: key, version: 1 as const, content: 'other', createdAt: '', meta: { sourceSignature: 'other' } },
    { module: key, version: 1 as const, content: staleContent, createdAt: '', meta: { sourceSignature: sourceSignature(saved) } }];
  expect(buildSingleTechniqueContext(saved, [key], { computed, snapshots }).fullText).not.toContain(staleContent);
  return computed;
}
async function expectBadPayloadsMissing(source: ReturnType<typeof makeSource>, key: string, payloads: unknown[]) {
  for (const bad of payloads) {
    calculate.mockResolvedValue({ result: bad });
    expect((await prepareCaseTechniqueResults(source, [key])).self[key].status).toBe('missing');
  }
}
async function expectBoundaryCase(source: ReturnType<typeof makeSource>, resultKey: string, reqKind: string, after23: boolean, lateZi: boolean, options: Record<string, unknown>, extraNote?: string) {
  writeGlobalSettings({ dayBoundary: after23 ? 'after23' : 'after24', lateZiHourMode: lateZi ? 'nextDay' : 'today' });
  const value = (await prepareCaseTechniqueResults(source, [resultKey])).self[resultKey];
  expect(value.status, value.content).toBe('ready');
  if (extraNote) { expect(value.sourceNote).toContain(`${after23 ? '23' : '24'} 时换日`); expect(value.sourceNote).toContain(`晚子时${extraNote}`); }
  else expect(value.sourceNote).toContain(`${after23 ? '23' : '24'} 时换日、晚子时${lateZi ? '次日' : '当日'}干`);
  expect(calculate).toHaveBeenLastCalledWith(expect.objectContaining({ kind: reqKind, params: expect.objectContaining({ options }) }));
}
const cleanupBridge = () => { localStorage.clear(); vi.unstubAllGlobals(); };

describe('AI 按事盘时间挂载皇极经世', () => {
  const source = makeSource('huangji-test');
  const sections = [
    { title: '起盘', rows: ['起卦时间', '农历', '节气', '旺', '相', '年柱', '月柱', '日柱', '时柱', '分柱'].map((label, i) => ({ label, value: i === 0 ? '2001-02-03 04:05' : '测试值' })) },
    { title: '元会运世', rows: ['会', '运', '世'].map(label => ({ label, value: '1' })) },
    { title: '天道卦', rows: ['正卦', '运卦', '世卦', '旬卦'].map(label => ({ label, value: '乾' })) },
    { title: '人事卦', rows: ['年卦', '月卦', '日卦', '时卦', '分卦'].map(label => ({ label, value: '坤' })) },
    { title: '历史年表', rows: [{ label: '年代', value: '1949起，9999年' }] },
  ];
  const result = {
    dateStr: '2001-02-03', timeStr: '04:05:06', historyYear: 2001, sections, xinyi: { result: { test: '不应出现在默认快照中' } },
    classics: { selectedKey: 'huangji_jingshi_shu', meta: [{ key: 'huangji_jingshi_shu', title: '皇極經世書', author: '邵雍', description: '原典' }],
      sections: [{ title: '提要', content: '原文测试' }, { title: '卷一', content: '卷一原文' }] },
  };
  beforeEach(() => { localStorage.clear(); vi.resetAllMocks(); calculate.mockResolvedValue({ result }); });
  afterEach(cleanupBridge);

  it('按参考端默认盘和首篇典籍建立快照，不借用其他事盘设置或默认心易', async () => {
    const input = { ...source, kind: 'qimen', params: { ...source.params, options: { historyYear: 1949, classicKey: 'other' } } };
    expect(hasCaseTechniqueCalculation(input, ['huangji'])).toBe(true); expect(TIMEPOINT_BATCH_TECHNIQUES).toContain('huangji');
    const computed = await prepareCaseTechniqueResults(input, ['huangji']);
    expect(computed.self.huangji.status, computed.self.huangji.content).toBe('ready');
    expect(computed.self.huangji.content).toContain('[元会运世]'); expect(computed.self.huangji.content).toContain('[经典原文]');
    expect(computed.self.huangji.content).toContain('原文测试'); expect(computed.self.huangji.content).not.toContain('[心易发微]');
    expect(calculate).toHaveBeenCalledWith(expect.objectContaining({ kind: 'wangji', params: expect.objectContaining({ date: '2001-02-03', time: '04:05:06', zone: '+08:00',
      options: { historyYear: 2001, classicKey: 'huangji_jingshi_shu', after23NewDay: true, lateZiHourUseNextDay: true } }) }));
  });

  it.each([[true, true], [true, false], [false, true], [false, false]])('按全局日界 %s 和晚子时 %s 重新起盘',
    async (after23, lateZi) => expectBoundaryCase(source, 'huangji', 'wangji', after23, lateZi, { historyYear: 2001, classicKey: 'huangji_jingshi_shu', after23NewDay: after23, lateZiHourUseNextDay: lateZi }));

  it('拒绝不同时间、错误年份和缺失盘面或典籍的结果', async () => expectBadPayloadsMissing(source, 'huangji', [
    { ...result, dateStr: '2001-02-04' }, { ...result, timeStr: '04:06:06' }, { ...result, historyYear: 1949 },
    { ...result, sections: sections.slice(1) }, { ...result, classics: { ...result.classics, selectedKey: 'other' } }, { ...result, classics: { ...result.classics, sections: [] } },
  ]));

  it('盘内起卦时间与请求不一致时不把错年结果交给 AI', async () => {
    const january = { ...source, params: { ...source.params, date: '1990-01-01' } };
    const wrongCast = sections.map(s => s.title === '起盘' ? { ...s, rows: s.rows.map(r => r.label === '起卦时间' ? { ...r, value: '1989-01-01 04:05' } : r) } : s);
    calculate.mockResolvedValue({ result: { ...result, dateStr: '1990-01-01', historyYear: 1990, sections: wrongCast } });
    const computed = await prepareCaseTechniqueResults(january, ['huangji']);
    expect(computed.self.huangji.status).toBe('missing'); expect(computed.self.huangji.content).toContain('盘内起卦时间与所选时间不一致');
  });

  it('参考核心农历年界显示前一年时，保留真实输入并附上说明', async () => {
    const item = huangjiOracle.cases.find(entry => entry.id === 'lunar_year_boundary')!;
    calculate.mockResolvedValue({ result: structuredClone(item.pan) });
    const value = (await prepareCaseTechniqueResults({ ...source, params: { ...source.params, date: item.date, time: item.time } }, ['huangji'])).self.huangji;
    expect(value.status).toBe('ready'); expect(value.sourceNote).toContain('出生输入：1990-01-01 12:00:00');
    expect(value.sourceNote).toContain('农历跨年'); expect(value.content).toContain(item.expected);
  });

  it('缺少原盘的已存皇极档案不回退到只有时间签名的旧正文', async () => {
    await expectSavedMissingNoFallback({ ...source, kind: 'wangji', aiSource: { namespace: 'local', id: 'saved' } }, 'huangji', '已存皇极原盘');
    expect(calculate).not.toHaveBeenCalled();
  });

  it('日界变化不会替代已存皇极盘与典籍正文', async () => {
    const state = { classicSectionIndex: 0, classicView: 'section' as const, tab: 'overview' as const };
    const saved = { ...source, kind: 'wangji', result, aiSource: { namespace: 'local', id: 'saved' } };
    const frozen = { ...saved, result: { ...result, huangjiWorkspace: { schema: 'huangji-case-v1', params: saved.params, state, snapshotText: huangjiCaseSnapshotText(saved, state) } } };
    const before = (await prepareCaseTechniqueResults(frozen, ['huangji'])).self.huangji;
    writeGlobalSettings({ dayBoundary: 'after24', lateZiHourMode: 'today' });
    const after = (await prepareCaseTechniqueResults(frozen, ['huangji'])).self.huangji;
    expect(before.status, before.content).toBe('ready'); expect(before.content).toContain('原文测试');
    expect(after).toEqual(before); expect(calculate).not.toHaveBeenCalled();
  });

  it('日界变化时丢弃缓存，取消的任务不发布', async () => {
    const cache = createCaseTechniqueCache();
    expect((await prepareCaseTechniqueResults(source, ['huangji'], { cache })).self.huangji.status).toBe('ready');
    writeGlobalSettings({ dayBoundary: 'after24', lateZiHourMode: 'today' });
    const updated = (await prepareCaseTechniqueResults(source, ['huangji'], { cache })).self.huangji;
    expect(updated.status).toBe('ready'); expect(updated.sourceNote).toContain('24 时换日、晚子时当日干');
    expect(calculate).toHaveBeenCalledTimes(2);
    await expectAborted(source, ['huangji']);
  });
});

describe('AI 即时金口诀', () => {
  const source = makeSource('synthetic', { zone: '+05:30', gender: 'female' });
  const calendar = {
    nongli: { birth: '2001-02-03 04:05:06', year: '辛巳', yearJieqi: '庚辰', month: '正月', day: '十一', time: '壬寅', monthGanZi: '己丑', dayGanZi: '丁酉', jiedelta: '小寒后第29天' },
    fourColumns: { year: { ganzi: '庚辰' }, month: { ganzi: '己丑' }, day: { ganzi: '丁酉' }, time: { ganzi: '壬寅' } },
  };
  beforeEach(() => { vi.resetAllMocks(); calculate.mockImplementation(async req => req.kind === 'liureng-gods' ? { result: { liureng: calendar } } : { result: { chart: { isDiurnal: false } } }); });

  it('按同一时地的直接时间和真实昼夜起课，自动取时支及日干五行', async () => {
    const { buildTimepointJinkouContext } = await import('../src/ai/caseTechniqueComputation');
    const value = await buildTimepointJinkouContext(source);
    expect(value.status, value.content).toBe('ready'); expect(value.sourceNote).toContain('默认金口诀');
    expect(value.content).toContain('日期：2001-02-03 04:05:06'); expect(value.content).toContain('地分：寅');
    expect(value.content).toContain('十二长生五行：火'); expect(value.content).toContain('夜占（真实地平·日出日落）');
    expect(value.content).toContain('[金口诀四位]'); expect(value.content).not.toMatch(/\bundefined\b|\bNaN\b/);
    expect(calculate).toHaveBeenCalledWith(expect.objectContaining({ kind: 'liureng-gods', params: expect.objectContaining({ date: '2001-02-03', time: '04:05:06', zone: '+05:30', latitude: 39.9, longitude: 116.4, options: expect.objectContaining({ timeAlg: 1 }) }) }));
    expect(calculate).toHaveBeenCalledWith(expect.objectContaining({ kind: 'astrology', params: expect.objectContaining({ date: '2001-02-03', time: '04:05:06', zone: '+05:30', latitude: 39.9, longitude: 116.4 }) }));
  });

  it('四柱、真实昼夜或时地缺失时显示缺失，不用上一次结果或估计值', async () => {
    const { buildTimepointJinkouContext } = await import('../src/ai/caseTechniqueComputation');
    calculate.mockImplementationOnce(async () => ({ result: {} }));
    expect((await buildTimepointJinkouContext(source)).status).toBe('missing');
    calculate.mockImplementation(async req => req.kind === 'liureng-gods' ? { result: { liureng: calendar } } : { result: { chart: {} } });
    expect((await buildTimepointJinkouContext(source)).status).toBe('missing');
    expect((await buildTimepointJinkouContext({ ...source, params: { ...source.params, date: '2001-02-30' } })).status).toBe('missing');
  });

  it('作为即时或其他事盘的独立技法发布，不将默认重算当成已存金口诀盘', async () => {
    const other = { ...source, kind: 'taiyi', aiSource: { namespace: 'local', id: 'other' } }, progress = vi.fn();
    expect(hasCaseTechniqueCalculation(other, ['jinkou'])).toBe(true);
    const result = await prepareCaseTechniqueResults(other, ['jinkou'], { onProgress: progress });
    expect(result.self.jinkou.status, result.self.jinkou.content).toBe('ready');
    expect(result.self.jinkou.sourceNote).toContain('按事盘时间补算'); expect(progress).toHaveBeenCalledTimes(1);
    const saved = { ...other, kind: 'jinkou' };
    expect(hasCaseTechniqueCalculation(saved, ['jinkou'])).toBe(true);
    expect((await prepareCaseTechniqueResults(saved, ['jinkou'])).self.jinkou.status).toBe('missing');
  });

  it('取消后丢弃迟到数据，不发布给当前来源', async () => {
    let release!: (value: unknown) => void;
    calculate.mockImplementation(req => req.kind === 'liureng-gods' ? new Promise(resolve => { release = resolve; }) : Promise.resolve({ result: { chart: { isDiurnal: false } } }));
    const controller = new AbortController(), onProgress = vi.fn();
    const pending = prepareCaseTechniqueResults(source, ['jinkou'], { signal: controller.signal, onProgress });
    await vi.waitFor(() => expect(release).toBeTypeOf('function'));
    controller.abort(); release({ result: { liureng: calendar } });
    await expect(pending).rejects.toThrow(/取消/); expect(onProgress).not.toHaveBeenCalled();
  });
});

describe('AI 按起课时间挂载三式合一', () => {
  const source = makeSource('sanshi-test', { gender: 'female' });
  const ziwei = calculateZiweiFull({ date: source.params.date, time: source.params.time, zone: source.params.zone, lat: 39.9, lon: 116.4, gender: 'female', timeAlg: 0, after23NewDay: 1, lateZiHourUseNextDay: 1 }).chart;
  const astro = { isDiurnal: true, objects: [{ id: 'Sun', sign: 'Sagittarius', lon: 267, signlon: 27, ra: 265, house: 11, ruleHouses: [6] }, { id: 'Asc', sign: 'Aquarius', lon: 309, ra: 31, eastPointLon: 309 }] };
  const calendar = {
    nongli: { birth: '2001-02-03 03:36:54', year: '辛巳', yearJieqi: '庚辰', month: '正月', day: '十一', time: '壬寅', monthGanZi: '己丑', dayGanZi: '丁酉', jiedelta: '小寒后第29天' },
    fourColumns: { year: { ganzi: '庚辰' }, month: { ganzi: '己丑' }, day: { ganzi: '丁酉' }, time: { ganzi: '壬寅' } },
    xun: { 旬首: '甲子', 旬空: '戌亥' }, gods: {}, godsYear: { taisui1: {} }, godsMonth: {}, godsGan: {}, godsZi: {},
  };
  beforeEach(() => {
    localStorage.clear(); vi.resetAllMocks();
    calculate.mockImplementation(async ({ kind, params }: any) => kind === 'astrology'
      ? { result: { chart: { ...astro, objects: astro.objects.map(o => o.id === 'Sun' ? { ...o, house: Number(params?.hsys ?? 0) === 1 ? 10 : o.house } : o) } } }
      : kind === 'ziwei' ? { result: { chart: ziwei } }
        : kind === 'taiyi' ? { result: { ...taiyiFixture.cases[0].result, dateStr: '2001-02-03', timeStr: '04:05:06', clockTime: '2001-02-03 04:05:06', calculationTime: '2001-02-03 04:05:06' } }
          : { result: { liureng: calendar } });
    seed.mockImplementation(async ({ year, zone }: { year: number; zone: string }) => buildLocalJieqiYearSeed(year, zone));
    stubFetchToCalculate(async body => {
      const kind = body.operation === 'astro.chart' ? 'astrology' : body.kind;
      const response = await calculate({ kind, params: body.params });
      return kind === 'astrology' ? { response: { ResultCode: 0, Result: response.result } } : response;
    });
  });
  afterEach(cleanupBridge);

  it('同一时地计算三盘，按参考端的段名组合完整六壬、奇门与太乙', async () => {
    expect(hasCaseTechniqueCalculation(source, ['sanshiunited'])).toBe(true); expect(TIMEPOINT_BATCH_TECHNIQUES).toContain('sanshiunited');
    const value = (await prepareCaseTechniqueResults(source, ['sanshiunited'])).self.sanshiunited;
    expect(value.status, value.content).toBe('ready');
    for (const marker of ['[大六壬]', '[十二盘式]', '[奇门遁甲]', '[奇门九宫方盘]', '[太乙]', '2001-02-03', '十二长生五行：土']) expect(value.content).toContain(marker);
    expect(value.content).not.toMatch(/\bundefined\b|\bNaN\b/);
    expect(calculate.mock.calls.every(([req]) => req.params.date === '2001-02-03' && req.params.time === '04:05:06')).toBe(true);
    const sections = parseSnapshotSections(value.content);
    expect(Object.keys(sections).filter(name => /^(正|东|西).+宫$/.test(name))).toEqual(['正北坎宫', '东北艮宫', '正东震宫', '东南巽宫', '正南离宫', '西南坤宫', '正西兑宫', '西北乾宫']);
    expect(sections['正北坎宫']).toEqual(expect.arrayContaining([expect.stringContaining('遁甲：天盘干：'), '人事宫位：第 1 宫', expect.stringMatching(/^六壬：天盘：[子丑寅卯辰巳午未申酉戌亥]；神将：.+/)]));
    expect(sections['东北艮宫']).toContain('星盘：太阳 (10th; 6R)27°00');
    expect(calculate).toHaveBeenCalledWith(expect.objectContaining({ kind: 'astrology', params: expect.objectContaining({ hsys: 1, date: '2001-02-03', time: '04:05:06' }) }));
    expect(sections['紫微四化']).toEqual(buildSanShiZiweiSihuaSnapshotLines(ziwei, 0, 0));
    expect(sections['紫微四化']).toContain('四化随当前紫微流派（通用·飞星）取表；按起课时间排盘。');
    expect(calculate).toHaveBeenCalledWith(expect.objectContaining({ kind: 'ziwei', contractZiwei: true,
      params: { date: '2001-02-03', time: '04:05:06', zone: '+08:00', latitude: 39.9, longitude: 116.4, gender: 'female', options: { timeAlg: 0, after23NewDay: true, lateZiHourUseNextDay: true } } }));
  });

  it('赤道外圈的上升取法改变第一宫位置，快照只在该宫写明取法', async () => {
    for (const [ascRaMode, firstPalace, label] of [['classic', '正北坎宫', '经典'], ['improved', '正西兑宫', '改进']]) {
      const value = (await prepareCaseTechniqueResults({ ...source, params: { ...source.params, options: { outerCoord: 'equatorial', ascRaMode } } }, ['sanshiunited'])).self.sanshiunited;
      expect(value.status, value.content).toBe('ready');
      expect(parseSnapshotSections(value.content)[firstPalace]).toEqual(expect.arrayContaining(['人事宫位：第 1 宫', expect.stringContaining('上升取法：' + label)]));
      expect(value.content.match(/上升取法：/g)).toHaveLength(1);
    }
  });

  it('紫微接口不可用时保留已有三盘和逐宫，不补造四化', async () => {
    const original = calculate.getMockImplementation()!;
    calculate.mockImplementation(req => req.kind === 'ziwei' ? Promise.reject(new Error('offline')) : original(req));
    const value = (await prepareCaseTechniqueResults(source, ['sanshiunited'])).self.sanshiunited;
    expect(value.status, value.content).toBe('ready'); expect(value.content).toContain('[正北坎宫]'); expect(value.content).not.toContain('[紫微四化]');
  });

  it('已存三式缺失完整冻结结果时拒绝仅有时间签名的旧正文', async () => {
    await expectSavedMissingNoFallback({ ...source, kind: 'sanshi', aiSource: { namespace: 'local', id: 'saved' }, result: { frozen: true } }, 'sanshiunited', '原来保存的三式');
    expect(calculate).not.toHaveBeenCalled();
  });

  it('三盘有一项不完整时不发布看似完整的三式', async () => {
    calculate.mockImplementation(async ({ kind }: any) => kind === 'taiyi' ? { result: {} }
      : kind === 'astrology' ? { result: { chart: { isDiurnal: true, objects: [{ id: 'Sun', sign: 'Sagittarius', lon: 267 }] } } } : { result: { liureng: calendar } });
    const result = await prepareCaseTechniqueResults(source, ['sanshiunited']);
    expect(result.self.sanshiunited.status).toBe('missing'); expect(result.self.sanshiunited.content).toContain('太乙'); expect(result.self.sanshiunited.content).not.toContain('[大六壬]');
  });

  it('非默认日界不冒充默认盘；取消不发布迟到结果', async () => {
    const cache = createCaseTechniqueCache();
    expect((await prepareCaseTechniqueResults(source, ['sanshiunited'], { cache })).self.sanshiunited.status).toBe('ready');
    writeGlobalSettings({ dayBoundary: 'after24', lateZiHourMode: 'today' });
    expect((await prepareCaseTechniqueResults(source, ['sanshiunited'], { cache })).self.sanshiunited.status).toBe('missing');
    await expectAborted(source, ['sanshiunited']);
  });

  it('切换来源或取消时，不把旧请求结果发布或写入缓存', async () => {
    let release!: () => void; const blocked = new Promise<void>(resolve => { release = resolve; }); const original = calculate.getMockImplementation()!;
    calculate.mockImplementation(async (...args: any[]) => { await blocked; return original(...args); });
    const cache = createCaseTechniqueCache(), controller = new AbortController(), onProgress = vi.fn();
    const pending = prepareCaseTechniqueResults(source, ['sanshiunited'], { cache, signal: controller.signal, onProgress });
    await vi.waitFor(() => expect(calculate).toHaveBeenCalled());
    controller.abort(); release();
    await expect(pending).rejects.toThrow(/取消/); expect(onProgress).not.toHaveBeenCalled(); expect(cache.entries.has('sanshiunited')).toBe(false);
  });
});

describe('AI 按起课时间挂载有种子的式法', () => {
  const source = makeSource('seeded-test');
  const jj = { dateStr: '2001-02-03', timeStr: '04:05:06', seed: 102030405,
    jingjue: { seed: 102030405, key: '132', gua: { name: '寅', text: '山有玄木' }, remainders: [1, 3, 2] },
    snapshot: '[起课]\n起课时间：2001-02-03 04:05:06\n起筮种子：102030405\n卦键：132\n\n[卦辞]\n干卦：寅\n\n[三分]\n余数：1、3、2' };
  const tx = { dateStr: '2001-02-03', timeStr: '04:05:06', seed: 102030405,
    taixuan: { gua: { name: '瞢', text: '陰征南' }, guaNumber: 3222, digits: [3, 2, 2, 2], allLines: Array.from({ length: 9 }, (_, i) => ({ name: `第${i + 1}赞`, content: `赞辞${i + 1}` })) },
    snapshot: '[起盘]\n起筮种子：102030405\n\n[玄首]\n筮得：3222\n首：瞢\n\n[方州部家]\n筮数：3、2、2、2\n\n[表]\n赞辞' };
  beforeEach(() => { localStorage.clear(); vi.resetAllMocks(); calculate.mockImplementation(async ({ kind }: any) => ({ result: kind === 'jingjue' ? jj : tx })); stubFetchToCalculate(); });
  afterEach(cleanupBridge);

  it('种子与参考端按分钟取值一致，并区分公元前后', () => {
    expect(referenceTimeSeed('2001-02-03', '04:05:06')).toBe(102030405);
    expect(referenceTimeSeed('2001-02-03', '04:05:59')).toBe(102030405);
    expect(referenceTimeSeed('2001-02-03', '04:06:00')).toBe(102030406);
    expect(referenceTimeSeed('-0001-02-03', '04:05:06')).not.toBe(referenceTimeSeed('0001-02-03', '04:05:06'));
  });

  it('荆诀和太玄用当前分钟派生种子，返回相应盘面和太玄九赞', async () => {
    const input = { ...source, kind: 'qimen', params: { ...source.params, options: { seed: 777 } } };
    expect(hasCaseTechniqueCalculation(input, ['jingjue', 'taixuan'])).toBe(true);
    expect(TIMEPOINT_BATCH_TECHNIQUES).toEqual(expect.arrayContaining(['jingjue', 'taixuan']));
    const computed = await prepareCaseTechniqueResults(input, ['jingjue', 'taixuan']);
    expect(computed.self.jingjue.status, computed.self.jingjue.content).toBe('ready'); expect(computed.self.jingjue.content).toContain('干卦：寅');
    expect(computed.self.taixuan.status, computed.self.taixuan.content).toBe('ready'); expect(computed.self.taixuan.content).toContain('[太玄经全文]');
    expect(computed.self.taixuan.content).toContain('◆ 第9赞：赞辞9'); expect(calculate).toHaveBeenCalledTimes(2);
    expect(calculate.mock.calls.every(([r]) => r.params.options.seed === 102030405)).toBe(true);
    expect(calculate).toHaveBeenCalledWith(expect.objectContaining({ kind: 'jingjue', params: expect.objectContaining({ options: { seed: 102030405 } }) }));
    expect(calculate).toHaveBeenCalledWith(expect.objectContaining({ kind: 'taixuan', params: expect.objectContaining({ options: { seed: 102030405, after23NewDay: true, lateZiHourUseNextDay: true } }) }));
  });

  it.each([[true, true], [true, false], [false, true], [false, false]])('太玄传递日界 %s 和晚子时 %s，荆诀仍只用分钟种子', async (after23, lateZi) => {
    await expectBoundaryCase(source, 'taixuan', 'taixuan', after23, lateZi, { seed: 102030405, after23NewDay: after23, lateZiHourUseNextDay: lateZi });
    await prepareCaseTechniqueResults(source, ['jingjue']);
    expect(calculate).toHaveBeenCalledWith(expect.objectContaining({ kind: 'jingjue', params: expect.objectContaining({ options: { seed: 102030405 } }) }));
  });

  it('返回时间、种子或盘面不匹配时不展示为当前盘', async () => {
    await expectBadPayloadsMissing(source, 'jingjue', [{ ...jj, seed: 7 }, { ...jj, dateStr: '2001-02-04' }, { ...jj, jingjue: { ...jj.jingjue, key: '432' } }, { ...jj, snapshot: '[起课]\nundefined' }]);
    await expectBadPayloadsMissing(source, 'taixuan', [{ ...tx, taixuan: { ...tx.taixuan, allLines: [] } }]);
  });

  it('缺少冻结结果的保存随机卦不重起，也不退回页面缓存', async () => {
    for (const key of ['jingjue', 'taixuan']) expect((await expectSavedMissingNoFallback({ ...source, kind: key, aiSource: { namespace: 'local', id: 'saved' } }, key, '已存原盘')).self[key]?.reason).not.toBe('unsupported');
    expect(calculate).not.toHaveBeenCalled();
  });

  it('太玄日界变化清除缓存，荆诀不受日界影响；已取消任务不发布', async () => {
    const cache = createCaseTechniqueCache();
    expect((await prepareCaseTechniqueResults(source, ['jingjue', 'taixuan'], { cache })).self.taixuan.status).toBe('ready');
    writeGlobalSettings({ dayBoundary: 'after24', lateZiHourMode: 'today' });
    const next = await prepareCaseTechniqueResults(source, ['jingjue', 'taixuan'], { cache });
    expect(next.self.taixuan.status).toBe('ready'); expect(next.self.jingjue.status).toBe('ready');
    expect(calculate).toHaveBeenCalledTimes(3); await expectAborted(source, ['jingjue']);
  });

  it('日界变化不会替代已保存的荆诀和太玄种子盘', async () => {
    for (const [key, frozen] of [['jingjue', jj], ['taixuan', tx]] as const) {
      const saved = { ...source, kind: key, result: frozen, params: { ...source.params, options: { seed: frozen.seed } }, aiSource: { namespace: 'local', id: 'saved' } };
      const before = (await prepareCaseTechniqueResults(saved, [key])).self[key];
      writeGlobalSettings({ dayBoundary: 'after24', lateZiHourMode: 'today' });
      const after = (await prepareCaseTechniqueResults(saved, [key])).self[key];
      expect(before.status, before.content).toBe('ready'); expect(after).toEqual(before);
      writeGlobalSettings({ dayBoundary: 'after23', lateZiHourMode: 'nextDay' });
    }
    expect(calculate).not.toHaveBeenCalled();
  });
});

describe('AI 按起课时间挂载神易数', () => {
  const source = makeSource('shenyishu-test');
  const result = { dateStr: '2001-02-03', timeStr: '04:05:06', hour: 4, hourSource: 'auto', season: '冬', seasonSource: 'auto',
    shenyishu: { total: 267, pillars: ['庚辰', '己丑', '丁酉', '壬寅'].map(ganzhi => ({ ganzhi })) },
    snapshot: '[起盘]\n起盘时间：2001-02-03 04:05:06\n\n[干支与五行]\n丁酉\n\n[神卦]\n总数：267\n\n[吉凶]\n吉凶参半' };
  beforeEach(() => { localStorage.clear(); vi.resetAllMocks(); calculate.mockResolvedValue({ result }); stubFetchToCalculate(); });
  afterEach(cleanupBridge);

  it('使用当前事盘时地与自动小时、季令，展示真实服务快照', async () => {
    const input = { ...source, kind: 'qimen', params: { ...source.params, options: { hourSource: 'manual', manualHour: 17, seasonSource: 'manual', manualSeason: '夏' } } };
    expect(hasCaseTechniqueCalculation(input, ['shenyishu'])).toBe(true); expect(TIMEPOINT_BATCH_TECHNIQUES).toContain('shenyishu');
    const computed = await prepareCaseTechniqueResults(input, ['shenyishu']);
    expect(computed.self.shenyishu.status, computed.self.shenyishu.content).toBe('ready');
    expect(computed.self.shenyishu.content).toContain('[干支与五行]'); expect(computed.self.shenyishu.content).toContain('总数：267');
    expect(calculate).toHaveBeenCalledWith(expect.objectContaining({ kind: 'shenyishu', params: expect.objectContaining({ date: '2001-02-03', time: '04:05:06', zone: '+08:00', latitude: 39.9, longitude: 116.4, options: { after23NewDay: true, lateZiHourUseNextDay: true } }) }));
    expect(calculate.mock.calls.every(([r]) => !r.params.options?.manualHour)).toBe(true);
  });

  it('使用神易数挂载设置的手动小时和季令，并保留实际起课时间', async () => {
    const input = { ...source, settings: { shenyishu: { hourSource: 'manual', manualHour: 0, seasonSource: 'manual', manualSeason: '夏' } } };
    const manual = { ...result, hour: 0, hourSource: 'manual', season: '夏', seasonSource: 'manual', snapshot: result.snapshot.replace('04:05:06', '04:05:06\n计时：手动小时\n入式小时：0时\n季令：夏（手动）') };
    calculate.mockResolvedValueOnce({ result: manual });
    const value = (await prepareCaseTechniqueResults(input, ['shenyishu'])).self.shenyishu;
    expect(value.status, value.content).toBe('ready'); expect(value.content).toBe(manual.snapshot); expect(value.sourceNote).toContain('手动小时 0 时、手动季令 夏');
    expect(calculate).toHaveBeenCalledWith(expect.objectContaining({ kind: 'shenyishu', params: expect.objectContaining({ date: '2001-02-03', time: '04:05:06', options: { hourSource: 'manual', manualHour: 0, seasonSource: 'manual', manualSeason: '夏', after23NewDay: true, lateZiHourUseNextDay: true } }) }));
    expect((await prepareCaseTechniqueResults(input, ['shenyishu'])).self.shenyishu.status).toBe('missing');
  });

  it('更换挂载小时会重算，且无效手动小时不请求计算服务', async () => {
    const cache = createCaseTechniqueCache(), withHour = (manualHour: string | number) => ({ ...source, settings: { shenyishu: { hourSource: 'manual', manualHour } } });
    calculate.mockResolvedValueOnce({ result: { ...result, hourSource: 'manual', hour: 4 } });
    expect((await prepareCaseTechniqueResults(withHour('4'), ['shenyishu'], { cache })).self.shenyishu.status).toBe('ready');
    calculate.mockResolvedValueOnce({ result: { ...result, hourSource: 'manual', hour: 12 } });
    expect((await prepareCaseTechniqueResults(withHour(12), ['shenyishu'], { cache })).self.shenyishu.status).toBe('ready');
    expect(calculate).toHaveBeenLastCalledWith(expect.objectContaining({ params: expect.objectContaining({ options: expect.objectContaining({ manualHour: 12 }) }) }));
    const invalid = (await prepareCaseTechniqueResults(withHour(24), ['shenyishu'], { cache })).self.shenyishu;
    expect(invalid.status).toBe('missing'); expect(invalid.content).toContain('手动小时须为 0 至 23 的整数'); expect(calculate).toHaveBeenCalledTimes(2);
  });

  it.each([[true, true], [true, false], [false, true], [false, false]])('按全局日界 %s 和晚子时 %s 重新起盘',
    async (after23, lateZi) => expectBoundaryCase(source, 'shenyishu', 'shenyishu', after23, lateZi, { after23NewDay: after23, lateZiHourUseNextDay: lateZi }));

  it('不匹配时地、错误小时季令或残缺结果不得当成当前盘', async () => expectBadPayloadsMissing(source, 'shenyishu', [
    { ...result, dateStr: '2001-02-04' }, { ...result, timeStr: '04:05:07' }, { ...result, hour: 5 }, { ...result, season: '夏' },
    { ...result, hourSource: 'manual' }, { ...result, shenyishu: { total: 267, pillars: [] } }, { ...result, snapshot: '[起盘]\nundefined' },
  ]));

  it('缺少冻结结果的神易数不按自动口径重排，也不退回页面缓存', async () => {
    const computed = await expectSavedMissingNoFallback({ ...source, kind: 'shenyishu', aiSource: { namespace: 'local', id: 'saved' }, result: { snapshot: '原盘' } }, 'shenyishu', '该盘已存快照');
    expect(computed.self.shenyishu?.reason).not.toBe('unsupported'); expect(calculate).not.toHaveBeenCalled();
  });

  it('日界切换会使缓存失效；取消时不发布结果', async () => {
    const cache = createCaseTechniqueCache();
    expect((await prepareCaseTechniqueResults(source, ['shenyishu'], { cache })).self.shenyishu.status).toBe('ready');
    writeGlobalSettings({ dayBoundary: 'after24', lateZiHourMode: 'today' });
    const updated = (await prepareCaseTechniqueResults(source, ['shenyishu'], { cache })).self.shenyishu;
    expect(updated.status).toBe('ready'); expect(updated.sourceNote).toContain('24 时换日、晚子时当日干');
    expect(calculate).toHaveBeenCalledTimes(2); await expectAborted(source, ['shenyishu']);
  });

  it('日界变化不会替代已存神易数盘', async () => {
    const saved = { ...source, kind: 'shenyishu', result, aiSource: { namespace: 'local', id: 'saved' } };
    const before = (await prepareCaseTechniqueResults(saved, ['shenyishu'])).self.shenyishu;
    writeGlobalSettings({ dayBoundary: 'after24', lateZiHourMode: 'today' });
    const after = (await prepareCaseTechniqueResults(saved, ['shenyishu'])).self.shenyishu;
    expect(before.status, before.content).toBe('ready'); expect(after).toEqual(before); expect(calculate).not.toHaveBeenCalled();
  });
});

describe('AI 按起课时间挂载五兆', () => {
  const source = makeSource('wuzhao-test');
  const positions = ['兆', '木乡', '火乡', '土乡', '金乡', '水乡'].map((label, i) => ({ label, number: [4, 2, 1, 2, 3, 5][i], element: ['金', '火', '水', '火', '木', '土'][i] }));
  const result = { dateStr: '2001-02-03', timeStr: '04:05:06', mode: 'ganzhi', number: 0, positions,
    ganzhi: { year: '庚辰', month: '己丑', day: '丁酉', hour: '壬寅', minute: '辛卯' },
    snapshot: '[起盘]\n起盘时间：2001-02-03 04:05:06\n起盘方式：干支起盘\n报数：0\n\n[揲筮]\n上柱：壬寅\n下柱：辛卯\n\n' + positions.map(p => `[${p.label}]\n数字：${p.number}\n五行：${p.element}`).join('\n\n') + '\n\n[断辞]\n断语' };
  beforeEach(() => { localStorage.clear(); vi.resetAllMocks(); calculate.mockResolvedValue({ result }); stubFetchToCalculate(); });
  afterEach(cleanupBridge);

  it('使用默认干支起例与同课时间生成六位，忽略其他事盘选项', async () => {
    const input = { ...source, kind: 'qimen', params: { ...source.params, options: { mode: 'day', number: 8 } } };
    expect(hasCaseTechniqueCalculation(input, ['wuzhao'])).toBe(true); expect(TIMEPOINT_BATCH_TECHNIQUES).toContain('wuzhao');
    const computed = await prepareCaseTechniqueResults(input, ['wuzhao']);
    expect(computed.self.wuzhao.status, computed.self.wuzhao.content).toBe('ready');
    expect(computed.self.wuzhao.content).toContain('起盘方式：干支起盘'); expect(computed.self.wuzhao.content).toContain('[水乡]');
    expect(calculate).toHaveBeenCalledWith(expect.objectContaining({ kind: 'wuzhao', params: expect.objectContaining({ date: '2001-02-03', time: '04:05:06', zone: '+08:00', options: { number: 0, after23NewDay: true, lateZiHourUseNextDay: true } }) }));
  });

  it.each([[true, true, '次日干'], [true, false, '随日柱'], [false, true, '次日干'], [false, false, '随日柱']])(
    '独立传递日界 %s 和晚子时 %s，并说明五兆口径',
    async (after23, lateZi, hourLabel) => expectBoundaryCase(source, 'wuzhao', 'wuzhao', after23, lateZi, { number: 0, after23NewDay: after23, lateZiHourUseNextDay: lateZi }, hourLabel));

  it('拒绝不同时间、随机起例、错位或缺损结果', async () => expectBadPayloadsMissing(source, 'wuzhao', [
    { ...result, dateStr: '2001-02-04' }, { ...result, mode: 'day' }, { ...result, number: 8 },
    { ...result, positions: positions.slice(1) }, { ...result, positions: positions.map((p, i) => i ? p : { ...p, number: 7 }) }, { ...result, snapshot: '[起盘]\nundefined' },
  ]));

  it('缺少冻结结果的五兆不重起，也不退回页面缓存', async () => {
    const computed = await expectSavedMissingNoFallback({ ...source, kind: 'wuzhao', aiSource: { namespace: 'local', id: 'saved' } }, 'wuzhao', '已存原兆');
    expect(computed.self.wuzhao?.reason).not.toBe('unsupported'); expect(calculate).not.toHaveBeenCalled();
  });

  it('日界变更使缓存失效，取消的任务不发布', async () => {
    const cache = createCaseTechniqueCache();
    expect((await prepareCaseTechniqueResults(source, ['wuzhao'], { cache })).self.wuzhao.status).toBe('ready');
    writeGlobalSettings({ dayBoundary: 'after24', lateZiHourMode: 'today' });
    const updated = (await prepareCaseTechniqueResults(source, ['wuzhao'], { cache })).self.wuzhao;
    expect(updated.status).toBe('ready'); expect(updated.sourceNote).toContain('24 时换日、晚子时随日柱');
    expect(calculate).toHaveBeenCalledTimes(2); await expectAborted(source, ['wuzhao']);
  });

  it('晚到的旧日界结果不覆盖当前缓存，已存原盘也不重算', async () => {
    const cache = createCaseTechniqueCache(); let release!: (value: unknown) => void;
    calculate.mockReturnValueOnce(new Promise(resolve => { release = resolve; }));
    const previous = prepareCaseTechniqueResults(source, ['wuzhao'], { cache });
    await vi.waitFor(() => expect(calculate).toHaveBeenCalledTimes(1));
    writeGlobalSettings({ dayBoundary: 'after24', lateZiHourMode: 'today' });
    const updated = (await prepareCaseTechniqueResults(source, ['wuzhao'], { cache })).self.wuzhao;
    release({ result });
    expect((await previous).self.wuzhao.sourceNote).toContain('23 时换日、晚子时次日干');
    expect((await prepareCaseTechniqueResults(source, ['wuzhao'], { cache })).self.wuzhao).toEqual(updated);
    expect(updated.sourceNote).toContain('24 时换日、晚子时随日柱');
    const saved = { ...source, kind: 'wuzhao', result, aiSource: { namespace: 'local', id: 'saved' } };
    const before = (await prepareCaseTechniqueResults(saved, ['wuzhao'])).self.wuzhao;
    writeGlobalSettings({ dayBoundary: 'after23', lateZiHourMode: 'nextDay' });
    const after = (await prepareCaseTechniqueResults(saved, ['wuzhao'])).self.wuzhao;
    expect(before.status, before.content).toBe('ready'); expect(after).toEqual(before); expect(calculate).toHaveBeenCalledTimes(2);
  });
});
