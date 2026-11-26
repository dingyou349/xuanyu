import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildQuickMountSource } from '../src/ai/quickMount';
import { buildSingleTechniqueContext, sourceSignature } from '../src/ai/pairContext';
import { createCaseTechniqueCache, hasCaseTechniqueCalculation, prepareCaseTechniqueResults, TIMEPOINT_BATCH_TECHNIQUES } from '../src/ai/caseTechniqueComputation';
import { loadTongshuSettings, saveTongshuSettings, TONGSHU_SETTINGS_EVENT, TONGSHU_STORAGE_KEY } from '../src/platform/calendar/tongshuSettings';
import { buildHuangliSnapshotByDate } from '../src/platform/calendar/huangliSnapshot.js';
import { buildTongshuSnapshotText } from '../src/ai/original/misc/tongshuSnapshot';

const source = buildQuickMountSource('event', { date: '2026-11-06', time: '23:05:00', zone: '+08:00',
  latitude: 30, longitude: 116.4, cityName: '合成地点', name: '合成起课', gender: 'female' }, 'time-calendar');
afterEach(() => localStorage.removeItem(TONGSHU_STORAGE_KEY));

describe('AI 按起课日期挂载黄历和通书', () => {
  it('使用日期、时辰和通书页的设置生成真实快照', async () => {
    const settings = { ...loadTongshuSettings(), school: 'qimen' };
    saveTongshuSettings(settings, '2000-01-01');
    expect(hasCaseTechniqueCalculation(source, ['huangli', 'tongshu'])).toBe(true);
    expect(TIMEPOINT_BATCH_TECHNIQUES).toEqual(expect.arrayContaining(['huangli', 'tongshu']));
    const result = await prepareCaseTechniqueResults(source, ['huangli', 'tongshu']);
    expect(result.self.huangli.status, result.self.huangli.content).toBe('ready');
    expect(result.self.huangli.content).toContain(buildHuangliSnapshotByDate(2026, 11, 6, 23));
    expect(result.self.tongshu.status, result.self.tongshu.content).toBe('ready');
    expect(result.self.tongshu.content).toContain(buildTongshuSnapshotText(settings, '2026-11-06'));
    expect(result.self.tongshu.content).not.toContain('2000-01-01');
  });

  it('设置变更会通知当前页并使已缓存的通书重新计算，日期变化本身不通知', async () => {
    const listener = vi.fn();
    window.addEventListener(TONGSHU_SETTINGS_EVENT, listener);
    try {
      const cache = createCaseTechniqueCache();
      const first = await prepareCaseTechniqueResults(source, ['tongshu'], { cache });
      expect(first.self.tongshu.content).toContain('董公');
      saveTongshuSettings(loadTongshuSettings(), '2026-11-07');
      expect(listener).not.toHaveBeenCalled();
      saveTongshuSettings({ ...loadTongshuSettings(), school: 'qimen' }, '2026-11-07');
      expect(listener).toHaveBeenCalledTimes(1);
      const next = await prepareCaseTechniqueResults(source, ['tongshu'], { cache });
      expect(next.self.tongshu.content).toContain('奇门');
      expect(next.self.tongshu.content).not.toBe(first.self.tongshu.content);
    } finally { window.removeEventListener(TONGSHU_SETTINGS_EVENT, listener); }
  });

  it('损坏的持久设置回落到可计算的默认流派', async () => {
    localStorage.setItem(TONGSHU_STORAGE_KEY, JSON.stringify({ school: '__proto__', event: '', liexiuUse: null }));
    expect(loadTongshuSettings()).toMatchObject({ school: 'donggong', event: '嫁娶' });
    const result = await prepareCaseTechniqueResults(source, ['tongshu']);
    expect(result.self.tongshu.status, result.self.tongshu.content).toBe('ready');
    expect(result.self.tongshu.content).toContain('流派：董公');
  });

  it('已存本技法优先同源快照，不能用另一个来源或临时默认设置替换', async () => {
    for (const key of ['huangli', 'tongshu']) {
      const saved = { ...source, kind: key, aiSource: { namespace: 'local', id: key }, result: { frozen: 'saved' } };
      const computed = await prepareCaseTechniqueResults(saved, [key]);
      expect(computed.self[key]).toMatchObject({ status: 'missing', reason: 'unsupported' });
      const snapshots = [
        { module: key, version: 1 as const, content: '另一个来源的旧日课', createdAt: '', meta: { sourceSignature: 'other' } },
        { module: key, version: 1 as const, content: '本来源已存日课', createdAt: '', meta: { sourceSignature: sourceSignature(saved) } },
      ];
      const context = buildSingleTechniqueContext(saved, [key], { computed, snapshots });
      expect(context.fullText).toContain('本来源已存日课');
      expect(context.fullText).not.toContain('另一个来源的旧日课');
    }
  });

  it('无效日期、时地、超出可校验范围及取消时不返回盘面', async () => {
    for (const params of [
      { ...source.params, date: '2026-02-30' }, { ...source.params, date: '1500-02-28' },
      { ...source.params, zone: '+99:00' }, { ...source.params, time: '25:00:00' },
    ]) {
      const result = await prepareCaseTechniqueResults({ ...source, params }, ['huangli', 'tongshu']);
      expect(result.self.huangli.status).toBe('missing');
      expect(result.self.tongshu.status).toBe('missing');
    }
    const controller = new AbortController(); controller.abort();
    await expect(prepareCaseTechniqueResults(source, ['huangli', 'tongshu'], { signal: controller.signal })).rejects.toThrow(/取消/);
  });
});
