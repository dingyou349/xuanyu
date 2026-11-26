import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildQuickMountSource } from '../src/ai/quickMount';
import { buildSingleTechniqueContext, sourceSignature } from '../src/ai/pairContext';
import { createCaseTechniqueCache, hasCaseTechniqueCalculation, prepareCaseTechniqueResults, TIMEPOINT_BATCH_TECHNIQUES } from '../src/ai/caseTechniqueComputation';
import { writeGlobalSettings } from '../src/shell/globalSettings';

const { calculate } = vi.hoisted(() => ({ calculate: vi.fn() }));
vi.mock('../src/platform/tauriBridge', async original => ({ ...await original<typeof import('../src/platform/tauriBridge')>(), calculateChartNative: calculate }));
const source = buildQuickMountSource('event', { date: '2001-02-03', time: '04:05:06', zone: '+08:00',
  latitude: 39.9, longitude: 116.4, cityName: '合成地点', name: '合成起课', gender: 'male' }, 'shenyishu-test');
const result = { dateStr: '2001-02-03', timeStr: '04:05:06', hour: 4, hourSource: 'auto', season: '冬', seasonSource: 'auto',
  shenyishu: { total: 267, pillars: ['庚辰', '己丑', '丁酉', '壬寅'].map(ganzhi => ({ ganzhi })) },
  snapshot: '[起盘]\n起盘时间：2001-02-03 04:05:06\n\n[干支与五行]\n丁酉\n\n[神卦]\n总数：267\n\n[吉凶]\n吉凶参半' };

beforeEach(() => {
  localStorage.clear(); vi.resetAllMocks(); calculate.mockResolvedValue({ result });
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init: RequestInit) => {
    const response = await calculate(JSON.parse(String(init.body || '{}')));
    return { ok: true, json: async () => response };
  }));
});
afterEach(() => { localStorage.clear(); vi.unstubAllGlobals(); });

describe('AI 按起课时间挂载神易数', () => {
  it('使用当前事盘时地与自动小时、季令，展示真实服务快照', async () => {
    const input = { ...source, kind: 'qimen', params: { ...source.params, options: { hourSource: 'manual', manualHour: 17, seasonSource: 'manual', manualSeason: '夏' } } };
    expect(hasCaseTechniqueCalculation(input, ['shenyishu'])).toBe(true);
    expect(TIMEPOINT_BATCH_TECHNIQUES).toContain('shenyishu');
    const computed = await prepareCaseTechniqueResults(input, ['shenyishu']);
    expect(computed.self.shenyishu.status, computed.self.shenyishu.content).toBe('ready');
    expect(computed.self.shenyishu.content).toContain('[干支与五行]');
    expect(computed.self.shenyishu.content).toContain('总数：267');
    expect(calculate).toHaveBeenCalledWith(expect.objectContaining({ kind: 'shenyishu', params: expect.objectContaining({
      date: '2001-02-03', time: '04:05:06', zone: '+08:00', latitude: 39.9, longitude: 116.4,
      options: { after23NewDay: true, lateZiHourUseNextDay: true },
    }) }));
    expect(calculate.mock.calls.every(([request]) => !request.params.options?.manualHour)).toBe(true);
  });

  it('使用神易数挂载设置的手动小时和季令，并保留实际起课时间', async () => {
    const input = { ...source, settings: { shenyishu: { hourSource: 'manual', manualHour: 0, seasonSource: 'manual', manualSeason: '夏' } } };
    const manual = { ...result, hour: 0, hourSource: 'manual', season: '夏', seasonSource: 'manual',
      snapshot: result.snapshot.replace('04:05:06', '04:05:06\n计时：手动小时\n入式小时：0时\n季令：夏（手动）') };
    calculate.mockResolvedValueOnce({ result: manual });
    const value = (await prepareCaseTechniqueResults(input, ['shenyishu'])).self.shenyishu;
    expect(value.status, value.content).toBe('ready');
    expect(value.content).toBe(manual.snapshot);
    expect(value.sourceNote).toContain('手动小时 0 时、手动季令 夏');
    expect(calculate).toHaveBeenCalledWith(expect.objectContaining({ kind: 'shenyishu', params: expect.objectContaining({
      date: '2001-02-03', time: '04:05:06', options: { hourSource: 'manual', manualHour: 0, seasonSource: 'manual', manualSeason: '夏',
        after23NewDay: true, lateZiHourUseNextDay: true },
    }) }));
    expect((await prepareCaseTechniqueResults(input, ['shenyishu'])).self.shenyishu.status).toBe('missing');
  });

  it('更换挂载小时会重算，且无效手动小时不请求计算服务', async () => {
    const cache = createCaseTechniqueCache();
    const withHour = (manualHour: string | number) => ({ ...source, settings: { shenyishu: { hourSource: 'manual', manualHour } } });
    calculate.mockResolvedValueOnce({ result: { ...result, hourSource: 'manual', hour: 4 } });
    expect((await prepareCaseTechniqueResults(withHour('4'), ['shenyishu'], { cache })).self.shenyishu.status).toBe('ready');
    calculate.mockResolvedValueOnce({ result: { ...result, hourSource: 'manual', hour: 12 } });
    expect((await prepareCaseTechniqueResults(withHour(12), ['shenyishu'], { cache })).self.shenyishu.status).toBe('ready');
    expect(calculate).toHaveBeenLastCalledWith(expect.objectContaining({ params: expect.objectContaining({ options: expect.objectContaining({ manualHour: 12 }) }) }));
    const invalid = (await prepareCaseTechniqueResults(withHour(24), ['shenyishu'], { cache })).self.shenyishu;
    expect(invalid.status).toBe('missing');
    expect(invalid.content).toContain('手动小时须为 0 至 23 的整数');
    expect(calculate).toHaveBeenCalledTimes(2);
  });

  it.each([[true, true], [true, false], [false, true], [false, false]])(
    '按全局日界 %s 和晚子时 %s 重新起盘', async (after23, lateZi) => {
      writeGlobalSettings({ dayBoundary: after23 ? 'after23' : 'after24', lateZiHourMode: lateZi ? 'nextDay' : 'today' });
      const value = (await prepareCaseTechniqueResults(source, ['shenyishu'])).self.shenyishu;
      expect(value.status, value.content).toBe('ready');
      expect(value.sourceNote).toContain(`${after23 ? '23' : '24'} 时换日、晚子时${lateZi ? '次日' : '当日'}干`);
      expect(calculate).toHaveBeenLastCalledWith(expect.objectContaining({ kind: 'shenyishu', params: expect.objectContaining({
        options: { after23NewDay: after23, lateZiHourUseNextDay: lateZi },
      }) }));
    });

  it('不匹配时地、错误小时季令或残缺结果不得当成当前盘', async () => {
    for (const bad of [
      { ...result, dateStr: '2001-02-04' }, { ...result, timeStr: '04:05:07' }, { ...result, hour: 5 },
      { ...result, season: '夏' }, { ...result, hourSource: 'manual' }, { ...result, shenyishu: { total: 267, pillars: [] } },
      { ...result, snapshot: '[起盘]\nundefined' },
    ]) {
      calculate.mockResolvedValue({ result: bad });
      expect((await prepareCaseTechniqueResults(source, ['shenyishu'])).self.shenyishu.status).toBe('missing');
    }
  });

  it('缺少冻结结果的神易数不按自动口径重排，也不退回页面缓存', async () => {
    const saved = { ...source, kind: 'shenyishu', aiSource: { namespace: 'local', id: 'saved' }, result: { snapshot: '原盘' } };
    const computed = await prepareCaseTechniqueResults(saved, ['shenyishu']);
    expect(computed.self.shenyishu).toMatchObject({ status: 'missing' });
    expect(computed.self.shenyishu?.reason).not.toBe('unsupported');
    const snapshots = [
      { module: 'shenyishu', version: 1 as const, content: '别盘', createdAt: '', meta: { sourceSignature: 'other' } },
      { module: 'shenyishu', version: 1 as const, content: '该盘已存快照', createdAt: '', meta: { sourceSignature: sourceSignature(saved) } },
    ];
    expect(buildSingleTechniqueContext(saved, ['shenyishu'], { computed, snapshots }).fullText).not.toContain('该盘已存快照');
    expect(calculate).not.toHaveBeenCalled();
  });

  it('日界切换会使缓存失效；取消时不发布结果', async () => {
    const cache = createCaseTechniqueCache();
    expect((await prepareCaseTechniqueResults(source, ['shenyishu'], { cache })).self.shenyishu.status).toBe('ready');
    writeGlobalSettings({ dayBoundary: 'after24', lateZiHourMode: 'today' });
    const updated = (await prepareCaseTechniqueResults(source, ['shenyishu'], { cache })).self.shenyishu;
    expect(updated.status).toBe('ready');
    expect(updated.sourceNote).toContain('24 时换日、晚子时当日干');
    expect(calculate).toHaveBeenCalledTimes(2);
    const controller = new AbortController(); controller.abort();
    await expect(prepareCaseTechniqueResults(source, ['shenyishu'], { signal: controller.signal })).rejects.toThrow(/取消/);
  });

  it('日界变化不会替代已存神易数盘', async () => {
    const saved = { ...source, kind: 'shenyishu', result, aiSource: { namespace: 'local', id: 'saved' } };
    const before = (await prepareCaseTechniqueResults(saved, ['shenyishu'])).self.shenyishu;
    writeGlobalSettings({ dayBoundary: 'after24', lateZiHourMode: 'today' });
    const after = (await prepareCaseTechniqueResults(saved, ['shenyishu'])).self.shenyishu;
    expect(before.status, before.content).toBe('ready');
    expect(after).toEqual(before);
    expect(calculate).not.toHaveBeenCalled();
  });
});
