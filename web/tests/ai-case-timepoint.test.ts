import { beforeEach, describe, expect, it, vi } from 'vitest';
import { buildQuickMountSource } from '../src/ai/quickMount';
import { buildSingleTechniqueContext, pairComputationSignature } from '../src/ai/pairContext';
import taiyiFixture from './fixtures/taiyi-historical-v312.json';
import { buildTimepointQimenContext, buildTimepointTaiyiContext, prepareCaseTechniqueResults } from '../src/ai/caseTechniqueComputation';

const { calculate, seed, liureng } = vi.hoisted(() => ({ calculate: vi.fn(), seed: vi.fn(), liureng: vi.fn() }));
vi.mock('../src/platform/tauriBridge', async original => ({ ...await original<typeof import('../src/platform/tauriBridge')>(), calculateChartNative: calculate }));
vi.mock('../src/platform/mundane/nativeRequest', () => ({ fetchPreciseJieqiSeed: seed }));
vi.mock('../src/ai/savedLiurengContext', () => ({ buildSavedLiurengContext: liureng }));

const draft = { date: '2001-02-03', time: '04:05:06', zone: '+05:30', latitude: 39.9, longitude: 116.4,
  cityName: '合成地点', name: '合成起课', gender: 'female' as const };
const source = buildQuickMountSource('event', draft, 'synthetic');
const calendar = { nongli: { birth: '2001-02-03 03:36:54', year: '辛巳', yearJieqi: '庚辰', month: '正月', day: '十一',
  time: '壬寅', monthGanZi: '己丑', dayGanZi: '丁酉', jiedelta: '小寒后第29天' },
  fourColumns: { year: { ganzi: '庚辰' }, month: { ganzi: '己丑' }, day: { ganzi: '丁酉' }, time: { ganzi: '壬寅' } } };

beforeEach(() => {
  localStorage.clear();
  vi.resetAllMocks();
  calculate.mockResolvedValue({ result: { liureng: calendar } });
  liureng.mockResolvedValue({ status: 'ready', content: '真实六壬同课' });
});

describe('AI 事盘即时技法', () => {
  it('奇门使用实际时地向服务取真太阳时四柱并用本地节气生成完整九宫快照', async () => {
    const result = await buildTimepointQimenContext(source);
    expect(result.status, result.content).toBe('ready');
    expect(result.content).toContain('2001-02-03');
    expect(result.content).toContain('[九宫方盘]');
    expect(result.content.match(/^吉格 .*$/m)?.[0]).toBe('吉格 5 例：鬼假(坎1宫)、门宫和义(巽4宫)、三奇贵人升殿(离9宫) 等5例');
    expect(result.content).not.toMatch(/\bundefined\b|\bNaN\b/);
    expect(calculate).toHaveBeenCalledWith(expect.objectContaining({ kind: 'liureng-gods', params: expect.objectContaining({
      date: draft.date, time: draft.time, zone: draft.zone, longitude: draft.longitude,
      options: expect.objectContaining({ timeAlg: 0 }),
    }) }));
    expect(seed).not.toHaveBeenCalled();
  });

  it('缺四柱、节气或无效时地时明确缺失，不用近似或上次结果冒充', async () => {
    calculate.mockResolvedValueOnce({ result: {} });
    expect((await buildTimepointQimenContext(source)).status).toBe('missing');
    seed.mockResolvedValue(null);
    const outsideLocalCalendar = buildQuickMountSource('event', { ...draft, date: '10001-02-03' }, 'calendar-fallback');
    expect((await buildTimepointQimenContext(outsideLocalCalendar)).status).toBe('missing');
    expect(seed.mock.calls.map(([arg]) => [arg.year, arg.zone])).toEqual([[10000, '+05:30'], [10001, '+05:30'], [10002, '+05:30']]);
    const invalid = { ...source, params: { ...source.params, date: '2001-02-30' } };
    expect((await buildTimepointQimenContext(invalid)).status).toBe('missing');
  });

  it('立春交节附近保留历法大寒、以置闰立春定局并输出已选叠盘', async () => {
    const event = buildQuickMountSource('event', { ...draft, date: '2024-02-04', time: '16:26:00', zone: '+08:00',
      latitude: 30, longitude: 120, gender: 'male' }, 'lichun');
    event.settings = { qimen: { showJiGan: true, showTianQin: true, showJianChu: true } };
    calculate.mockResolvedValue({ result: { liureng: {
      nongli: { birth: '2024-02-04 16:12:09', year: '癸卯', yearJieqi: '癸卯', month: '腊月', day: '廿五',
        time: '庚申', monthGanZi: '乙丑', dayGanZi: '戊戌', jiedelta: '小寒后第30天', jieqi: '立春' },
      fourColumns: { year: { ganzi: '癸卯' }, month: { ganzi: '乙丑' }, day: { ganzi: '戊戌' }, time: { ganzi: '庚申' } },
    } } });
    seed.mockRejectedValue(Error('Swiss 精确节气服务不可用'));

    const result = await buildTimepointQimenContext(event);
    expect(result.status, result.content).toBe('ready');
    expect(result.content).toContain('节气：立春上元\n历法节气：大寒（置闰超神，定局取立春）\n局数：阳遁八局上元');
    expect(result.content).toContain('寄干：中五宫丁');
    expect(result.content).toContain('天禽：随寄宫之星落震宫');
    expect(result.content).toContain('十二建星：日值成（吉）、时值开（吉）');
    expect(seed).not.toHaveBeenCalled();
  });

  it('奇门直接时间与日界选项同步给四柱和排盘，真太阳时按同一地点另取', async () => {
    const direct = { ...source, settings: { qimen: { timeAlg: 1, after23NewDay: 0, lateZiHourUseNextDay: 0, showJiGan: false } } };
    calculate.mockResolvedValueOnce({ result: { liureng: {
      ...calendar, nongli: { ...calendar.nongli, birth: draft.date + ' ' + draft.time },
    } } });

    const result = await buildTimepointQimenContext(direct);
    expect(result.status, result.content).toBe('ready');
    expect(result.content).toContain('真太阳时：' + calendar.nongli.birth + '\n计算基准：直接时间');
    expect(result.content).toContain('换日：24点算第二天\n时间算法：直接时间');
    expect(result.content).not.toContain('寄干：中五宫');
    expect(result.sourceNote).toContain('直接时间');
    expect(calculate.mock.calls.map(([request]) => request.params.options)).toEqual([
      { timeAlg: 1, after23NewDay: false, lateZiHourUseNextDay: false },
      { timeAlg: 0, after23NewDay: false, lateZiHourUseNextDay: false },
    ]);
  });

  it('六壬和奇门分别发布，等待其中一项不阻塞另一项；未实现技法保留快照回退', async () => {
    let release!: (value: any) => void;
    liureng.mockReturnValue(new Promise(resolve => { release = resolve; }));
    const updates: any[] = [];
    const keys = ['liureng', 'qimen', 'tarot'];
    const pending = prepareCaseTechniqueResults(source, keys, { onProgress: value => updates.push(value) });
    await vi.waitFor(() => expect(updates.some(value => value.self.qimen?.status === 'ready')).toBe(true));
    expect(updates.at(-1).self.liureng).toBeUndefined();
    release({ status: 'ready', content: '真实六壬同课' });
    const result = await pending;
    expect(result.signature).toBe(pairComputationSignature(source, null, keys));
    expect(result.self.liureng.content).toBe('真实六壬同课');
    expect(result.self.qimen.status).toBe('ready');
    expect(result.self.tarot).toBeUndefined();
  });

  it('取消后不会发布迟到结果', async () => {
    let release!: (value: any) => void;
    liureng.mockReturnValue(new Promise(resolve => { release = resolve; }));
    const controller = new AbortController();
    const onProgress = vi.fn();
    const pending = prepareCaseTechniqueResults(source, ['liureng'], { signal: controller.signal, onProgress });
    controller.abort(); release({ status: 'ready', content: '旧盘' });
    await expect(pending).rejects.toThrow(/取消/);
    expect(onProgress).not.toHaveBeenCalled();
  });

  it('即时太乙按所选时地与默认时计口径向服务取盘，未完成或不匹配时不展示旧盘', async () => {
    const result = { ...taiyiFixture.cases[0].result, dateStr: draft.date, timeStr: draft.time,
      realSunTime: calendar.nongli.birth, lunarText: '庚辰年正月十一', jiedelta: '立春前一天', sex: '女', zhao: '坤造' };
    calculate.mockResolvedValue({ result });
    const context = await buildTimepointTaiyiContext(source);
    expect(context.status, context.content).toBe('ready');
    expect(context.sourceNote).toContain('默认时计');
    const contextForSend = buildSingleTechniqueContext(source, ['taiyi'], {
      computed: { signature: pairComputationSignature(source, null, ['taiyi']), self: { taiyi: context }, partner: {}, relationships: [] },
    });
    expect(contextForSend.layers[0]?.sourceNote).toBe(context.sourceNote);
    const sendLayers = contextForSend.budgetSource?.layers;
    expect(sendLayers?.find(layer => layer.key === 'taiyi')?.content).toBe(context.content.trim());
    expect(sendLayers?.find(layer => layer.key === 'source:taiyi')?.content).toBe(context.sourceNote);
    expect(contextForSend.fullText).toContain(`【来源说明 · 太乙神数十六宫】\n${context.sourceNote}`);
    expect(context.content).toContain('[太乙盘]');
    expect(context.content).toContain('真太阳时：2001-02-03 03:36:54\n农历：庚辰年正月十一\n立春前一天');
    expect(context.content).toContain('起盘方式：时计太乙\n古法公式：太乙统宗\n古法出处：《太乙統宗寶鑑》');
    expect(context.content).toContain('命法：女');
    expect(calculate).toHaveBeenCalledWith(expect.objectContaining({ kind: 'taiyi', params: expect.objectContaining({
      date: draft.date, time: draft.time, zone: draft.zone, longitude: draft.longitude,
      options: { style: 3, tn: 0, includeDisplayMetadata: true },
    }) }));
    calculate.mockResolvedValueOnce({ result: { ...result, clockTime: '2001-02-04 04:05:06' } });
    expect((await buildTimepointTaiyiContext(source)).status).toBe('missing');
    calculate.mockResolvedValueOnce({ result: {} });
    expect((await buildTimepointTaiyiContext(source)).status).toBe('missing');
  });
});
