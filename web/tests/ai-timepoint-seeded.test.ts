import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildQuickMountSource } from '../src/ai/quickMount';
import { buildSingleTechniqueContext, sourceSignature } from '../src/ai/pairContext';
import { createCaseTechniqueCache, hasCaseTechniqueCalculation, prepareCaseTechniqueResults, TIMEPOINT_BATCH_TECHNIQUES } from '../src/ai/caseTechniqueComputation';
import { writeGlobalSettings } from '../src/shell/globalSettings';
import { referenceTimeSeed } from '../src/ai/timepointSeeded';

const { calculate } = vi.hoisted(() => ({ calculate: vi.fn() }));
vi.mock('../src/platform/tauriBridge', async original => ({ ...await original<typeof import('../src/platform/tauriBridge')>(), calculateChartNative: calculate }));
const source = buildQuickMountSource('event', { date: '2001-02-03', time: '04:05:06', zone: '+08:00',
  latitude: 39.9, longitude: 116.4, cityName: '合成地点', name: '合成起课', gender: 'male' }, 'seeded-test');
const jj = { dateStr: '2001-02-03', timeStr: '04:05:06', seed: 102030405,
  jingjue: { seed: 102030405, key: '132', gua: { name: '寅', text: '山有玄木' }, remainders: [1, 3, 2] },
  snapshot: '[起课]\n起课时间：2001-02-03 04:05:06\n起筮种子：102030405\n卦键：132\n\n[卦辞]\n干卦：寅\n\n[三分]\n余数：1、3、2' };
const tx = { dateStr: '2001-02-03', timeStr: '04:05:06', seed: 102030405,
  taixuan: { gua: { name: '瞢', text: '陰征南' }, guaNumber: 3222, digits: [3, 2, 2, 2],
    allLines: Array.from({ length: 9 }, (_, i) => ({ name: `第${i + 1}赞`, content: `赞辞${i + 1}` })) },
  snapshot: '[起盘]\n起筮种子：102030405\n\n[玄首]\n筮得：3222\n首：瞢\n\n[方州部家]\n筮数：3、2、2、2\n\n[表]\n赞辞' };

beforeEach(() => {
  localStorage.clear(); vi.resetAllMocks();
  calculate.mockImplementation(async ({ kind }: any) => ({ result: kind === 'jingjue' ? jj : tx }));
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init: RequestInit) => {
    const response = await calculate(JSON.parse(String(init.body || '{}')));
    return { ok: true, json: async () => response };
  }));
});
afterEach(() => { localStorage.clear(); vi.unstubAllGlobals(); });

describe('AI 按起课时间挂载有种子的式法', () => {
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
    expect(computed.self.jingjue.status, computed.self.jingjue.content).toBe('ready');
    expect(computed.self.jingjue.content).toContain('干卦：寅');
    expect(computed.self.taixuan.status, computed.self.taixuan.content).toBe('ready');
    expect(computed.self.taixuan.content).toContain('[太玄经全文]');
    expect(computed.self.taixuan.content).toContain('◆ 第9赞：赞辞9');
    expect(calculate).toHaveBeenCalledTimes(2);
    expect(calculate.mock.calls.every(([request]) => request.params.options.seed === 102030405)).toBe(true);
    expect(calculate).toHaveBeenCalledWith(expect.objectContaining({ kind: 'jingjue', params: expect.objectContaining({ options: { seed: 102030405 } }) }));
    expect(calculate).toHaveBeenCalledWith(expect.objectContaining({ kind: 'taixuan', params: expect.objectContaining({
      options: { seed: 102030405, after23NewDay: true, lateZiHourUseNextDay: true },
    }) }));
  });

  it.each([[true, true], [true, false], [false, true], [false, false]])(
    '太玄传递日界 %s 和晚子时 %s，荆诀仍只用分钟种子', async (after23, lateZi) => {
      writeGlobalSettings({ dayBoundary: after23 ? 'after23' : 'after24', lateZiHourMode: lateZi ? 'nextDay' : 'today' });
      const computed = await prepareCaseTechniqueResults(source, ['jingjue', 'taixuan']);
      expect(computed.self.taixuan.status, computed.self.taixuan.content).toBe('ready');
      expect(computed.self.taixuan.sourceNote).toContain(`${after23 ? '23' : '24'} 时换日、晚子时${lateZi ? '次日' : '当日'}干`);
      expect(calculate).toHaveBeenCalledWith(expect.objectContaining({ kind: 'taixuan', params: expect.objectContaining({
        options: { seed: 102030405, after23NewDay: after23, lateZiHourUseNextDay: lateZi },
      }) }));
      expect(calculate).toHaveBeenCalledWith(expect.objectContaining({ kind: 'jingjue', params: expect.objectContaining({ options: { seed: 102030405 } }) }));
    });

  it('返回时间、种子或盘面不匹配时不展示为当前盘', async () => {
    for (const bad of [{ ...jj, seed: 7 }, { ...jj, dateStr: '2001-02-04' },
      { ...jj, jingjue: { ...jj.jingjue, key: '432' } }, { ...jj, snapshot: '[起课]\nundefined' }]) {
      calculate.mockResolvedValue({ result: bad });
      expect((await prepareCaseTechniqueResults(source, ['jingjue'])).self.jingjue.status).toBe('missing');
    }
    calculate.mockResolvedValue({ result: { ...tx, taixuan: { ...tx.taixuan, allLines: [] } } });
    expect((await prepareCaseTechniqueResults(source, ['taixuan'])).self.taixuan.status).toBe('missing');
  });

  it('缺少冻结结果的保存随机卦不重起，也不退回页面缓存', async () => {
    for (const key of ['jingjue', 'taixuan']) {
      const saved = { ...source, kind: key, aiSource: { namespace: 'local', id: 'saved' } };
      const computed = await prepareCaseTechniqueResults(saved, [key]);
      expect(computed.self[key]).toMatchObject({ status: 'missing' });
      expect(computed.self[key]?.reason).not.toBe('unsupported');
      const snapshots = [{ module: key, version: 1 as const, content: '已存原盘', createdAt: '', meta: { sourceSignature: sourceSignature(saved) } }];
      expect(buildSingleTechniqueContext(saved, [key], { computed, snapshots }).fullText).not.toContain('已存原盘');
    }
    expect(calculate).not.toHaveBeenCalled();
  });

  it('太玄日界变化清除缓存，荆诀不受日界影响；已取消任务不发布', async () => {
    const cache = createCaseTechniqueCache();
    expect((await prepareCaseTechniqueResults(source, ['jingjue', 'taixuan'], { cache })).self.taixuan.status).toBe('ready');
    writeGlobalSettings({ dayBoundary: 'after24', lateZiHourMode: 'today' });
    const next = await prepareCaseTechniqueResults(source, ['jingjue', 'taixuan'], { cache });
    expect(next.self.taixuan.status).toBe('ready');
    expect(next.self.jingjue.status).toBe('ready');
    expect(calculate).toHaveBeenCalledTimes(3);
    const controller = new AbortController(); controller.abort();
    await expect(prepareCaseTechniqueResults(source, ['jingjue'], { signal: controller.signal })).rejects.toThrow(/取消/);
  });

  it('日界变化不会替代已保存的荆诀和太玄种子盘', async () => {
    for (const [key, frozen] of [['jingjue', jj], ['taixuan', tx]] as const) {
      const saved = { ...source, kind: key, result: frozen, params: { ...source.params, options: { seed: frozen.seed } },
        aiSource: { namespace: 'local', id: 'saved' } };
      const before = (await prepareCaseTechniqueResults(saved, [key])).self[key];
      writeGlobalSettings({ dayBoundary: 'after24', lateZiHourMode: 'today' });
      const after = (await prepareCaseTechniqueResults(saved, [key])).self[key];
      expect(before.status, before.content).toBe('ready');
      expect(after).toEqual(before);
      writeGlobalSettings({ dayBoundary: 'after23', lateZiHourMode: 'nextDay' });
    }
    expect(calculate).not.toHaveBeenCalled();
  });
});
