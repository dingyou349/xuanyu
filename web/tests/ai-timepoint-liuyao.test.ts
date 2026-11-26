import { createHash } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildQuickMountSource } from '../src/ai/quickMount';
import { buildTimepointLiuyaoContext, hasCaseTechniqueCalculation, prepareCaseTechniqueResults, TIMEPOINT_BATCH_TECHNIQUES } from '../src/ai/caseTechniqueComputation';
import { writeGlobalSettings } from '../src/shell/globalSettings';
import referenceSixyao from './fixtures/ai-sixyao-reference-v314';
import { buildSavedLiuyaoContext } from '../src/ai/savedLiuyaoContext';
import { liuyaoCastSignature, readLiuyaoCastFields } from '../src/platform/liuyao/castFields';
import { loadDoctrine } from '../src/platform/liuyao/data/liuyaoDoctrineCache.js';
import { resetGuaScriptureCache } from '../src/platform/liuyao/guaScripture';
import { filterTechniqueContent, techniqueContentStore } from '../src/ai/techniqueContentSettings';
import { buildSingleTechniqueContext } from '../src/ai/pairContext';

const source = buildQuickMountSource('event', { date: '2026-11-06', time: '23:05:00', zone: '+08:00',
  latitude: 30, longitude: 116.4, cityName: '合成地点', name: '合成起课', gender: 'female' }, 'time-liuyao');
// v3.15.0 b4c252f0 genuine catalogue recording, identical profile with scriptures.
const currentBodySha256 = '9868d8075571e182392e3cc8904a232443eb4d7dac77032a3e22196517408d76';
const withoutScripture = (content: string) => content.replace(/^\[卦辞与断语\]\n[\s\S]*?(?=\n\[断诀命中\])/m, '[卦辞与断语]\n');
afterEach(() => { localStorage.removeItem('globalSetup'); techniqueContentStore.reset(); resetGuaScriptureCache(); });

describe('AI 按事盘时间起六爻', () => {
  it('与 v3.15 实际录制的时间卦正文一致，并保留 v3.14 其余原文', async () => {
    const event = buildQuickMountSource('event', { date: '2020-06-01', time: '12:00:00', zone: '+08:00',
      latitude: 30, longitude: 120, cityName: '', name: '六爻对照', gender: 'male' }, 'sixyao-reference');
    const outcome = await buildTimepointLiuyaoContext(event);
    expect(outcome.status, outcome.content).toBe('ready');
    expect(createHash('sha256').update(referenceSixyao.content).digest('hex')).toBe(referenceSixyao.bodySha256);
    expect(outcome.content).toContain('[判语库·参考诀表]');
    const filtered = filterTechniqueContent('liuyao', outcome.content);
    expect(createHash('sha256').update(filtered).digest('hex')).toBe(currentBodySha256);
    expect(withoutScripture(filtered)).toBe(referenceSixyao.content);
    const computed = await prepareCaseTechniqueResults(event, ['liuyao']);
    const mounted = () => buildSingleTechniqueContext(event, ['liuyao'], { computed, snapshots: [] }).layers[0].content;
    expect(mounted()).toBe(filtered);
    techniqueContentStore.save({ 'sixyao:判语库·参考诀表': true });
    expect(mounted()).toContain('父母持世：');
  });

  it('已存手动卦使用冻结六爻和相同历法生成参考格式', async () => {
    await loadDoctrine();
    const options: Record<string, unknown> = { castMode: 'manual', lines: '0,1,0,0,0,1', moving: '4',
      timeAlg: 0, after23NewDay: 1, lateZiHourUseNextDay: 1, liuyaoSettings: {} };
    options.liuyaoFrozenCast = JSON.stringify({ version: 1,
      signature: liuyaoCastSignature(readLiuyaoCastFields(key => options[key])),
      lines: [0, 1, 0, 0, 0, 1], moving: [4] });
    const params = { date: '2020-06-01', time: '12:00:00', zone: '+08:00', latitude: 30, longitude: 120, gender: 'male', options };
    const outcome = buildSavedLiuyaoContext({ params });
    expect(outcome.status, outcome.content).toBe('ready');
    expect(filterTechniqueContent('liuyao', outcome.content)).toBe(referenceSixyao.content);

    const limited = buildSavedLiuyaoContext({ params: { ...params, options: { ...options,
      liuyaoSettings: { sixGods: false, relatedCards: ['hu'] } } } });
    expect(limited.status, limited.content).toBe('ready');
    expect(limited.content).toContain('互卦逐爻（初→上）：');
    expect(limited.content).not.toContain('伏神卦(本宫首卦)逐爻');
    expect(limited.content).not.toContain('之卦(变卦)逐爻');
    expect(limited.content).toMatch(/\| 第1爻 \| — \|/);
    const selectedLongitude = buildSavedLiuyaoContext({ params: { ...params, options: { ...options, lon: 116.4 } } });
    expect(selectedLongitude.status, selectedLongitude.content).toBe('ready');
    expect(selectedLongitude.content).toContain('经纬度：116e24 30n00');
  });

  it('即时挂载和已存冻结卦都输出参考 v3.15 的本、互、之卦经文', async () => {
    const event = buildQuickMountSource('event', { date: '2020-06-01', time: '12:00:00', zone: '+08:00',
      latitude: 30, longitude: 120, cityName: '', name: '六爻对照', gender: 'male' }, 'sixyao-scriptures');
    const fetchAsset = vi.spyOn(globalThis, 'fetch');
    try {
      const keyed = (content: string) => content.split('[卦辞与断语]')[1]?.split('[判语库·参考诀表]')[0];
      const current = await prepareCaseTechniqueResults(event, ['liuyao']);
      const scriptures = keyed(current.self.liuyao.content);
      expect(scriptures).toContain('本卦：第4卦 蒙 山水蒙，艮上坎下');
      expect(scriptures).toContain('互卦：第24卦 复 地雷复 坤上震下');
      expect(scriptures).toContain('之卦：第64卦 未济 火水未济 离上坎下');
      expect(scriptures?.match(/^第\d爻辞：.*；象曰：/gm)).toHaveLength(18);
      const options: Record<string, unknown> = { castMode: 'manual', lines: '0,1,0,0,0,1', moving: '4',
        timeAlg: 0, after23NewDay: 1, lateZiHourUseNextDay: 1, liuyaoSettings: {} };
      options.liuyaoFrozenCast = JSON.stringify({ version: 1,
        signature: liuyaoCastSignature(readLiuyaoCastFields(key => options[key])),
        lines: [0, 1, 0, 0, 0, 1], moving: [4] });
      const saved = { ...event, kind: 'liuyao', aiSource: { namespace: 'archive', id: 'saved-sixyao' },
        params: { ...event.params, date: '2020-06-03', options } };
      const archived = await prepareCaseTechniqueResults(saved, ['liuyao']);
      expect(archived.self.liuyao.sourceNote).toContain('按保存的冻结卦象恢复');
      expect(keyed(archived.self.liuyao.content)).toBe(scriptures);
      expect(fetchAsset).toHaveBeenCalledTimes(3);
    } finally {
      fetchAsset.mockRestore();
    }
  });

  it('复用参考时间卦与农历金标，按当前时地生成可供挂载的真实盘', async () => {
    expect(hasCaseTechniqueCalculation(source, ['liuyao'])).toBe(true);
    expect(TIMEPOINT_BATCH_TECHNIQUES).toContain('liuyao');
    const result = await prepareCaseTechniqueResults(source, ['liuyao']);
    expect(result.self.liuyao.status, result.self.liuyao.content).toBe('ready');
    // 参考 3.13.2 农历：丙午年、九月二十八、丙子时；时间起卦为雷风恒，三爻动。
    expect(result.self.liuyao.sourceNote).toContain('即时起课');
    expect(result.self.liuyao.content).toContain('干支：年丙午 月戊戌 日乙酉 时丙子');
    expect(result.self.liuyao.content).toContain('本卦：雷风恒');
    expect(result.self.liuyao.content).toMatch(/^第3爻：(?:阴|阳)爻（动）/m);
  });

  it('使用案例时间算法与日界，不继承其他技法的起卦方式或旧农历', async () => {
    const chart = { ...source, kind: 'qimen', aiSource: { namespace: 'archive', id: 'other' },
      params: { ...source.params, nongli: { year: '无效旧值' }, options: { timeAlg: 3, after23NewDay: 0,
        lateZiHourUseNextDay: 0, castMode: 'manual', lines: '1,1,1,1,1,1' } } };
    const outcome = await buildTimepointLiuyaoContext(chart);
    expect(outcome.status, outcome.content).toBe('ready');
    expect(outcome.sourceNote).toContain('按事盘时间补算');
    expect(outcome.sourceNote).toContain('六爻时间起卦');
    expect(outcome.content).toContain('干支：年丙午 月戊戌 日甲申 时乙亥');
    expect(outcome.content).not.toContain('无效旧值');
  });

  it('半小时区的真太阳时跨日与参考样例一致，两种时区写法等价', async () => {
    const chart = { ...source, params: { ...source.params, date: '1990-05-18', time: '00:05:00',
      zone: '+05:30', longitude: 73.5, options: { timeAlg: 0, after23NewDay: 1, lateZiHourUseNextDay: 1 } } };
    const colon = await buildTimepointLiuyaoContext(chart);
    const compact = await buildTimepointLiuyaoContext({ ...chart, params: { ...chart.params, zone: '+0530' } });
    expect(colon.status, colon.content).toBe('ready');
    expect(colon.content).toContain('干支：年庚午 月辛巳 日癸未 时壬子');
    expect(colon.content).toContain('本卦：泽火革');
    expect(compact).toEqual(colon);
  });

  it('未指定日界时使用全局设置，明确指定时不受全局设置覆盖', async () => {
    const chart = { ...source, params: { ...source.params, longitude: 120, options: { timeAlg: 1 } } };
    writeGlobalSettings({ dayBoundary: 'after24', lateZiHourMode: 'today' });
    const global = await buildTimepointLiuyaoContext(chart);
    expect(global.status, global.content).toBe('ready');
    expect(global.content).toContain('干支：年丙午 月戊戌 日甲申 时甲子');
    const explicit = await buildTimepointLiuyaoContext({ ...chart, params: { ...chart.params,
      options: { timeAlg: 1, after23NewDay: 1, lateZiHourUseNextDay: 1 } } });
    expect(explicit.content).toContain('干支：年丙午 月戊戌 日乙酉 时丙子');
  });

  it('无效时间、口径和当前历法无法可靠处理的历史日期如实标记缺失', async () => {
    for (const params of [
      { ...source.params, date: '2026-02-30' },
      { ...source.params, zone: '+99:00' },
      { ...source.params, options: { timeAlg: 7 } },
      { ...source.params, options: { timeAlg: false } },
      { ...source.params, options: { after23NewDay: 'maybe' } },
      { ...source.params, date: '-0044-03-15' },
      { ...source.params, date: '0099-03-15' },
      { ...source.params, date: '1500-02-29' },
    ]) expect((await buildTimepointLiuyaoContext({ ...source, params })).status).toBe('missing');
  });

  it('取消后不发布计算结果', async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(prepareCaseTechniqueResults(source, ['liuyao'], { signal: controller.signal })).rejects.toThrow(/取消/);
  });
});
