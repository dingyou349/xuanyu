import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildQuickMountSource } from '../src/ai/quickMount';
import { buildSingleTechniqueContext, sourceSignature } from '../src/ai/pairContext';
import { createCaseTechniqueCache, hasCaseTechniqueCalculation, prepareCaseTechniqueResults, TIMEPOINT_BATCH_TECHNIQUES } from '../src/ai/caseTechniqueComputation';
import { writeGlobalSettings } from '../src/shell/globalSettings';

const { calculate } = vi.hoisted(() => ({ calculate: vi.fn() }));
vi.mock('../src/platform/tauriBridge', async original => ({ ...await original<typeof import('../src/platform/tauriBridge')>(), calculateChartNative: calculate }));
const source = buildQuickMountSource('event', { date: '2001-02-03', time: '04:05:06', zone: '+08:00',
  latitude: 39.9, longitude: 116.4, cityName: '合成地点', name: '合成起课', gender: 'male' }, 'wuzhao-test');
const positions = ['兆', '木乡', '火乡', '土乡', '金乡', '水乡'].map((label, i) => ({ label, number: [4, 2, 1, 2, 3, 5][i], element: ['金', '火', '水', '火', '木', '土'][i] }));
const result = { dateStr: '2001-02-03', timeStr: '04:05:06', mode: 'ganzhi', number: 0, positions,
  ganzhi: { year: '庚辰', month: '己丑', day: '丁酉', hour: '壬寅', minute: '辛卯' },
  snapshot: '[起盘]\n起盘时间：2001-02-03 04:05:06\n起盘方式：干支起盘\n报数：0\n\n[揲筮]\n上柱：壬寅\n下柱：辛卯\n\n' + positions.map(p => `[${p.label}]\n数字：${p.number}\n五行：${p.element}`).join('\n\n') + '\n\n[断辞]\n断语' };

beforeEach(() => {
  localStorage.clear(); vi.resetAllMocks(); calculate.mockResolvedValue({ result });
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init: RequestInit) => {
    const response = await calculate(JSON.parse(String(init.body || '{}')));
    return { ok: true, json: async () => response };
  }));
});
afterEach(() => { localStorage.clear(); vi.unstubAllGlobals(); });

describe('AI 按起课时间挂载五兆', () => {
  it('使用默认干支起例与同课时间生成六位，忽略其他事盘选项', async () => {
    const input = { ...source, kind: 'qimen', params: { ...source.params, options: { mode: 'day', number: 8 } } };
    expect(hasCaseTechniqueCalculation(input, ['wuzhao'])).toBe(true);
    expect(TIMEPOINT_BATCH_TECHNIQUES).toContain('wuzhao');
    const computed = await prepareCaseTechniqueResults(input, ['wuzhao']);
    expect(computed.self.wuzhao.status, computed.self.wuzhao.content).toBe('ready');
    expect(computed.self.wuzhao.content).toContain('起盘方式：干支起盘');
    expect(computed.self.wuzhao.content).toContain('[水乡]');
    expect(calculate).toHaveBeenCalledWith(expect.objectContaining({ kind: 'wuzhao', params: expect.objectContaining({
      date: '2001-02-03', time: '04:05:06', zone: '+08:00',
      options: { number: 0, after23NewDay: true, lateZiHourUseNextDay: true },
    }) }));
  });

  it.each([
    [true, true, '次日干'], [true, false, '随日柱'],
    [false, true, '次日干'], [false, false, '随日柱'],
  ])('独立传递日界 %s 和晚子时 %s，并说明五兆口径', async (after23, lateZi, hourLabel) => {
    writeGlobalSettings({ dayBoundary: after23 ? 'after23' : 'after24', lateZiHourMode: lateZi ? 'nextDay' : 'today' });
    const computed = await prepareCaseTechniqueResults(source, ['wuzhao']);
    expect(computed.self.wuzhao.status, computed.self.wuzhao.content).toBe('ready');
    expect(computed.self.wuzhao.sourceNote).toContain(`${after23 ? '23' : '24'} 时换日`);
    expect(computed.self.wuzhao.sourceNote).toContain(`晚子时${hourLabel}`);
    expect(calculate).toHaveBeenLastCalledWith(expect.objectContaining({ kind: 'wuzhao', params: expect.objectContaining({
      options: { number: 0, after23NewDay: after23, lateZiHourUseNextDay: lateZi },
    }) }));
  });

  it('拒绝不同时间、随机起例、错位或缺损结果', async () => {
    for (const bad of [{ ...result, dateStr: '2001-02-04' }, { ...result, mode: 'day' }, { ...result, number: 8 },
      { ...result, positions: positions.slice(1) }, { ...result, positions: positions.map((p, i) => i ? p : { ...p, number: 7 }) },
      { ...result, snapshot: '[起盘]\nundefined' }]) {
      calculate.mockResolvedValue({ result: bad });
      expect((await prepareCaseTechniqueResults(source, ['wuzhao'])).self.wuzhao.status).toBe('missing');
    }
  });

  it('缺少冻结结果的五兆不重起，也不退回页面缓存', async () => {
    const saved = { ...source, kind: 'wuzhao', aiSource: { namespace: 'local', id: 'saved' } };
    const computed = await prepareCaseTechniqueResults(saved, ['wuzhao']);
    expect(computed.self.wuzhao).toMatchObject({ status: 'missing' });
    expect(computed.self.wuzhao?.reason).not.toBe('unsupported');
    const snapshots = [{ module: 'wuzhao', version: 1 as const, content: '已存原兆', createdAt: '', meta: { sourceSignature: sourceSignature(saved) } }];
    expect(buildSingleTechniqueContext(saved, ['wuzhao'], { computed, snapshots }).fullText).not.toContain('已存原兆');
    expect(calculate).not.toHaveBeenCalled();
  });

  it('日界变更使缓存失效，取消的任务不发布', async () => {
    const cache = createCaseTechniqueCache();
    expect((await prepareCaseTechniqueResults(source, ['wuzhao'], { cache })).self.wuzhao.status).toBe('ready');
    writeGlobalSettings({ dayBoundary: 'after24', lateZiHourMode: 'today' });
    const updated = (await prepareCaseTechniqueResults(source, ['wuzhao'], { cache })).self.wuzhao;
    expect(updated.status).toBe('ready');
    expect(updated.sourceNote).toContain('24 时换日、晚子时随日柱');
    expect(calculate).toHaveBeenCalledTimes(2);
    const controller = new AbortController(); controller.abort();
    await expect(prepareCaseTechniqueResults(source, ['wuzhao'], { signal: controller.signal })).rejects.toThrow(/取消/);
  });

  it('晚到的旧日界结果不覆盖当前缓存，已存原盘也不重算', async () => {
    const cache = createCaseTechniqueCache();
    let release!: (value: unknown) => void;
    calculate.mockReturnValueOnce(new Promise(resolve => { release = resolve; }));
    const previous = prepareCaseTechniqueResults(source, ['wuzhao'], { cache });
    await vi.waitFor(() => expect(calculate).toHaveBeenCalledTimes(1));
    writeGlobalSettings({ dayBoundary: 'after24', lateZiHourMode: 'today' });
    const updated = (await prepareCaseTechniqueResults(source, ['wuzhao'], { cache })).self.wuzhao;
    release({ result });
    const old = (await previous).self.wuzhao;
    expect(old.sourceNote).toContain('23 时换日、晚子时次日干');
    expect((await prepareCaseTechniqueResults(source, ['wuzhao'], { cache })).self.wuzhao).toEqual(updated);
    expect(updated.sourceNote).toContain('24 时换日、晚子时随日柱');
    const saved = { ...source, kind: 'wuzhao', result, aiSource: { namespace: 'local', id: 'saved' } };
    const before = (await prepareCaseTechniqueResults(saved, ['wuzhao'])).self.wuzhao;
    writeGlobalSettings({ dayBoundary: 'after23', lateZiHourMode: 'nextDay' });
    const after = (await prepareCaseTechniqueResults(saved, ['wuzhao'])).self.wuzhao;
    expect(before.status, before.content).toBe('ready');
    expect(after).toEqual(before);
    expect(calculate).toHaveBeenCalledTimes(2);
  });
});
