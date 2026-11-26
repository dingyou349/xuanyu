import { afterEach, describe, expect, it } from 'vitest';
import { smallDivinationSourceKey } from '../src/platform/smallDivinationCase';
import { buildQuickMountSource } from '../src/ai/quickMount';
import { buildSingleTechniqueContext, sourceSignature } from '../src/ai/pairContext';
import { hasCaseTechniqueCalculation, prepareCaseTechniqueResults, TIMEPOINT_BATCH_TECHNIQUES } from '../src/ai/caseTechniqueComputation';

const source = buildQuickMountSource('event', { date: '2026-11-06', time: '23:05:00', zone: '+08:00',
  latitude: 30, longitude: 116.4, cityName: '合成地点', name: '合成起课', gender: 'female' }, 'time-other');
afterEach(() => localStorage.removeItem('globalSetup'));

describe('AI 按事盘时间挂载小六壬、小成图和飞宫', () => {
  it('按参考端的农历月、日、时支起小六壬，并用年支序和时支序起小成图', async () => {
    expect(hasCaseTechniqueCalculation(source, ['xiaoliuren', 'xiaochengtu'])).toBe(true);
    expect(TIMEPOINT_BATCH_TECHNIQUES).toEqual(expect.arrayContaining(['xiaoliuren', 'xiaochengtu']));
    const result = await prepareCaseTechniqueResults(source, ['xiaoliuren', 'xiaochengtu']);
    expect(result.self.xiaoliuren.status, result.self.xiaoliuren.content).toBe('ready');
    expect(result.self.xiaoliuren.content).toContain('三数:9、28、1');
    expect(result.self.xiaoliuren.content).toContain('第一传 速喜');
    expect(result.self.xiaoliuren.content).toContain('第二传 空亡');
    expect(result.self.xiaoliuren.content).toContain('第三传 空亡');
    expect(result.self.xiaochengtu.status, result.self.xiaochengtu.content).toBe('ready');
    expect(result.self.xiaochengtu.content).toContain('上卦:44 配数');
    expect(result.self.xiaochengtu.content).toContain('下卦:45 配数');
    expect(result.self.xiaochengtu.content).toContain('本卦:泽水困');
    expect(result.self.xiaochengtu.content).toContain('无动爻');
  });

  it('按占时时支与日干支生成飞宫，流年用飞宫默认顺行', async () => {
    expect(hasCaseTechniqueCalculation(source, ['feigong'])).toBe(true);
    expect(TIMEPOINT_BATCH_TECHNIQUES).toContain('feigong');
    const result = await prepareCaseTechniqueResults(source, ['feigong']);
    expect(result.self.feigong.status, result.self.feigong.content).toBe('ready');
    expect(result.self.feigong.content).toContain('起支:子');
    expect(result.self.feigong.content).toContain('主(日干乙)');
    expect(result.self.feigong.content).toContain('客(日支酉)');
    expect(result.self.feigong.content).toContain('男顺');
    expect(result.self.feigong.content).not.toContain('女逆');
    expect(result.self.feigong.sourceNote).toContain('流年默认男顺');
    expect(result.self.feigong.content).toContain('[应期]');
    const context = buildSingleTechniqueContext(source, ['feigong'], { computed: result });
    expect(context.layers[0].status).toBe('ready');
    const unknown = await prepareCaseTechniqueResults({ ...source, params: { ...source.params, gender: undefined } }, ['feigong']);
    expect(unknown.self.feigong).toEqual(result.self.feigong);
  });

  it('遵循所选时算法，真太阳时跨时辰时重算而不读取其他技法的农历', async () => {
    const chart = { ...source, kind: 'taiyi', aiSource: { namespace: 'local', id: 'case' },
      params: { ...source.params, date: '2026-02-17', time: '11:00:00', longitude: 120,
        nongli: { monthInt: 12, dayInt: 30 }, options: { timeAlg: 1 } } };
    const direct = await prepareCaseTechniqueResults(chart, ['xiaoliuren', 'xiaochengtu', 'feigong']);
    expect(direct.self.xiaoliuren.content).toContain('三数:1、1、7');
    expect(direct.self.xiaochengtu.content).toContain('上卦:9 配数');
    expect(direct.self.xiaochengtu.content).toContain('下卦:16 配数');
    expect(direct.self.feigong.content).toContain('起支:午');
    const solar = await prepareCaseTechniqueResults({ ...chart, params: { ...chart.params, options: { timeAlg: 0 } } }, ['xiaoliuren', 'feigong']);
    expect(solar.self.xiaoliuren.content).toContain('三数:1、1、6');
    expect(solar.self.feigong.content).toContain('起支:巳');
  });

  it('已存本技法结果不按时间替换，损坏的工作台不能用页面旧快照掩盖', async () => {
    for (const key of ['xiaoliuren', 'xiaochengtu', 'feigong']) {
      const saved = { ...source, kind: key, aiSource: { namespace: 'local', id: key }, result: { frozen: 'saved' } };
      const computed = await prepareCaseTechniqueResults(saved, [key]);
      expect(computed.self[key]).toMatchObject({ status: 'missing', content: '未提供：保存工作台缺失或与盘面不一致' });
      expect(computed.self[key]).not.toHaveProperty('reason', 'unsupported');
      const snapshots = [
        { module: key, version: 1 as const, content: '另一个来源的旧卦', createdAt: '', meta: { sourceSignature: 'other' } },
        { module: key, version: 1 as const, content: '本来源页面旧卦', createdAt: '', meta: { sourceSignature: sourceSignature(saved), smallDivinationSourceKey: smallDivinationSourceKey(saved) } },
      ];
      const context = buildSingleTechniqueContext(saved, [key], { computed, snapshots });
      expect(context.layers[0].status).toBe('missing');
      expect(context.fullText).toContain('保存工作台缺失或与盘面不一致');
      expect(context.fullText).not.toContain('本来源页面旧卦');
      expect(context.fullText).not.toContain('另一个来源的旧卦');
      expect(buildSingleTechniqueContext(saved, [key], { computed, snapshots: [] }).layers[0].status).toBe('missing');
    }
  });

  it('无效日期、地点、时间口径和不可靠的历史日期不会产生盘面', async () => {
    for (const params of [
      { ...source.params, date: '2026-02-30' },
      { ...source.params, zone: '+99:00' },
      { ...source.params, options: { timeAlg: 7 } },
      { ...source.params, options: { timeAlg: false } },
      { ...source.params, options: { after23NewDay: 'maybe' } },
      { ...source.params, date: '1500-02-28' },
    ]) {
      const result = await prepareCaseTechniqueResults({ ...source, params }, ['xiaoliuren', 'xiaochengtu', 'feigong']);
      expect(result.self.xiaoliuren.status).toBe('missing');
      expect(result.self.xiaochengtu.status).toBe('missing');
      expect(result.self.feigong.status).toBe('missing');
    }
  });

  it('取消后不发布结果', async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(prepareCaseTechniqueResults(source, ['xiaoliuren', 'xiaochengtu', 'feigong'], { signal: controller.signal })).rejects.toThrow(/取消/);
  });
});
