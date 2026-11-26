import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildQuickMountSource } from '../src/ai/quickMount';
import { buildSingleTechniqueContext, sourceSignature } from '../src/ai/pairContext';
import { createCaseTechniqueCache, hasCaseTechniqueCalculation, prepareCaseTechniqueResults, TIMEPOINT_BATCH_TECHNIQUES } from '../src/ai/caseTechniqueComputation';
import { writeGlobalSettings } from '../src/shell/globalSettings';
import { huangjiCaseSnapshotText } from '../src/platform/huangjiCase';
import huangjiOracle from './fixtures/ai-huangji-mount-v3132-oracle.json';

const { calculate } = vi.hoisted(() => ({ calculate: vi.fn() }));
vi.mock('../src/platform/tauriBridge', async original => ({ ...await original<typeof import('../src/platform/tauriBridge')>(), calculateChartNative: calculate }));
const source = buildQuickMountSource('event', { date: '2001-02-03', time: '04:05:06', zone: '+08:00',
  latitude: 39.9, longitude: 116.4, cityName: '合成地点', name: '合成起课', gender: 'male' }, 'huangji-test');
const sections = [
  { title: '起盘', rows: ['起卦时间', '农历', '节气', '旺', '相', '年柱', '月柱', '日柱', '时柱', '分柱'].map((label, i) => ({ label, value: i === 0 ? '2001-02-03 04:05' : '测试值' })) },
  { title: '元会运世', rows: ['会', '运', '世'].map(label => ({ label, value: '1' })) },
  { title: '天道卦', rows: ['正卦', '运卦', '世卦', '旬卦'].map(label => ({ label, value: '乾' })) },
  { title: '人事卦', rows: ['年卦', '月卦', '日卦', '时卦', '分卦'].map(label => ({ label, value: '坤' })) },
  { title: '历史年表', rows: [{ label: '年代', value: '1949起，9999年' }] },
];
const result = { dateStr: '2001-02-03', timeStr: '04:05:06', historyYear: 2001, sections,
  classics: { selectedKey: 'huangji_jingshi_shu', meta: [{ key: 'huangji_jingshi_shu', title: '皇極經世書', author: '邵雍', description: '原典' }],
    sections: [{ title: '提要', content: '原文测试' }, { title: '卷一', content: '卷一原文' }] },
  xinyi: { result: { test: '不应出现在默认快照中' } } };

beforeEach(() => { localStorage.clear(); vi.resetAllMocks(); calculate.mockResolvedValue({ result }); });
afterEach(() => { localStorage.clear(); vi.unstubAllGlobals(); });

describe('AI 按事盘时间挂载皇极经世', () => {
  it('按参考端默认盘和首篇典籍建立快照，不借用其他事盘设置或默认心易', async () => {
    const input = { ...source, kind: 'qimen', params: { ...source.params, options: { historyYear: 1949, classicKey: 'other' } } };
    expect(hasCaseTechniqueCalculation(input, ['huangji'])).toBe(true);
    expect(TIMEPOINT_BATCH_TECHNIQUES).toContain('huangji');
    const computed = await prepareCaseTechniqueResults(input, ['huangji']);
    expect(computed.self.huangji.status, computed.self.huangji.content).toBe('ready');
    expect(computed.self.huangji.content).toContain('[元会运世]');
    expect(computed.self.huangji.content).toContain('[经典原文]');
    expect(computed.self.huangji.content).toContain('原文测试');
    expect(computed.self.huangji.content).not.toContain('[心易发微]');
    expect(calculate).toHaveBeenCalledWith(expect.objectContaining({ kind: 'wangji', params: expect.objectContaining({
      date: '2001-02-03', time: '04:05:06', zone: '+08:00',
      options: { historyYear: 2001, classicKey: 'huangji_jingshi_shu', after23NewDay: true, lateZiHourUseNextDay: true },
    }) }));
  });

  it.each([[true, true], [true, false], [false, true], [false, false]])(
    '按全局日界 %s 和晚子时 %s 重新起盘', async (after23, lateZi) => {
      writeGlobalSettings({ dayBoundary: after23 ? 'after23' : 'after24', lateZiHourMode: lateZi ? 'nextDay' : 'today' });
      const value = (await prepareCaseTechniqueResults(source, ['huangji'])).self.huangji;
      expect(value.status, value.content).toBe('ready');
    expect(value.sourceNote).toContain(`${after23 ? '23' : '24'} 时换日、晚子时${lateZi ? '次日' : '当日'}干`);
      expect(calculate).toHaveBeenLastCalledWith(expect.objectContaining({ kind: 'wangji', params: expect.objectContaining({
        options: { historyYear: 2001, classicKey: 'huangji_jingshi_shu', after23NewDay: after23, lateZiHourUseNextDay: lateZi },
      }) }));
    });

  it('拒绝不同时间、错误年份和缺失盘面或典籍的结果', async () => {
    for (const bad of [{ ...result, dateStr: '2001-02-04' }, { ...result, timeStr: '04:06:06' },
      { ...result, historyYear: 1949 }, { ...result, sections: sections.slice(1) },
      { ...result, classics: { ...result.classics, selectedKey: 'other' } },
      { ...result, classics: { ...result.classics, sections: [] } }]) {
      calculate.mockResolvedValue({ result: bad });
      expect((await prepareCaseTechniqueResults(source, ['huangji'])).self.huangji.status).toBe('missing');
    }
  });

  it('盘内起卦时间与请求不一致时不把错年结果交给 AI', async () => {
    const january = { ...source, params: { ...source.params, date: '1990-01-01' } };
    const wrongCast = sections.map(section => section.title === '起盘'
      ? { ...section, rows: section.rows.map(row => row.label === '起卦时间' ? { ...row, value: '1989-01-01 04:05' } : row) }
      : section);
    calculate.mockResolvedValue({ result: { ...result, dateStr: '1990-01-01', historyYear: 1990, sections: wrongCast } });
    const computed = await prepareCaseTechniqueResults(january, ['huangji']);
    expect(computed.self.huangji.status).toBe('missing');
    expect(computed.self.huangji.content).toContain('盘内起卦时间与所选时间不一致');
  });

  it('参考核心农历年界显示前一年时，保留真实输入并附上说明', async () => {
    const item = huangjiOracle.cases.find(entry => entry.id === 'lunar_year_boundary')!;
    const january = { ...source, params: { ...source.params, date: item.date, time: item.time } };
    calculate.mockResolvedValue({ result: structuredClone(item.pan) });
    const result = (await prepareCaseTechniqueResults(january, ['huangji'])).self.huangji;
    expect(result.status).toBe('ready');
    expect(result.sourceNote).toContain('出生输入：1990-01-01 12:00:00');
    expect(result.sourceNote).toContain('农历跨年');
    expect(result.content).toContain(item.expected);
  });

  it('缺少原盘的已存皇极档案不回退到只有时间签名的旧正文', async () => {
    const saved = { ...source, kind: 'wangji', aiSource: { namespace: 'local', id: 'saved' } };
    const computed = await prepareCaseTechniqueResults(saved, ['huangji']);
    expect(computed.self.huangji).toMatchObject({ status: 'missing' });
    const snapshots = [{ module: 'huangji', version: 1 as const, content: '已存皇极原盘', createdAt: '', meta: { sourceSignature: sourceSignature(saved) } }];
    expect(buildSingleTechniqueContext(saved, ['huangji'], { computed, snapshots }).fullText).not.toContain('已存皇极原盘');
    expect(calculate).not.toHaveBeenCalled();
  });

  it('日界变化不会替代已存皇极盘与典籍正文', async () => {
    const state = { classicSectionIndex: 0, classicView: 'section' as const, tab: 'overview' as const };
    const saved = { ...source, kind: 'wangji', result, aiSource: { namespace: 'local', id: 'saved' } };
    const snapshotText = huangjiCaseSnapshotText(saved, state);
    const frozen = { ...saved, result: { ...result, huangjiWorkspace: { schema: 'huangji-case-v1', params: saved.params, state, snapshotText } } };
    const before = (await prepareCaseTechniqueResults(frozen, ['huangji'])).self.huangji;
    writeGlobalSettings({ dayBoundary: 'after24', lateZiHourMode: 'today' });
    const after = (await prepareCaseTechniqueResults(frozen, ['huangji'])).self.huangji;
    expect(before.status, before.content).toBe('ready');
    expect(before.content).toContain('原文测试');
    expect(after).toEqual(before);
    expect(calculate).not.toHaveBeenCalled();
  });
  it('日界变化时丢弃缓存，取消的任务不发布', async () => {
    const cache = createCaseTechniqueCache();
    expect((await prepareCaseTechniqueResults(source, ['huangji'], { cache })).self.huangji.status).toBe('ready');
    writeGlobalSettings({ dayBoundary: 'after24', lateZiHourMode: 'today' });
    const updated = (await prepareCaseTechniqueResults(source, ['huangji'], { cache })).self.huangji;
    expect(updated.status).toBe('ready');
    expect(updated.sourceNote).toContain('24 时换日、晚子时当日干');
    expect(calculate).toHaveBeenCalledTimes(2);
    const controller = new AbortController(); controller.abort();
    await expect(prepareCaseTechniqueResults(source, ['huangji'], { signal: controller.signal })).rejects.toThrow(/取消/);
  });
});
