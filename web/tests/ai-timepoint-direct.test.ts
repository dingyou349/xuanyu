import { createHash } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildTimepointLiuyaoContext, createCaseTechniqueCache, hasCaseTechniqueCalculation, prepareCaseTechniqueResults, TIMEPOINT_BATCH_TECHNIQUES } from '../src/ai/caseTechniqueComputation';
import { buildSingleTechniqueContext, sourceSignature } from '../src/ai/pairContext';
import { buildQuickMountSource } from '../src/ai/quickMount';
import { buildSavedLiuyaoContext } from '../src/ai/savedLiuyaoContext';
import { filterTechniqueContent, techniqueContentStore } from '../src/ai/techniqueContentSettings';
import { buildTongshuSnapshotText } from '../src/ai/original/misc/tongshuSnapshot';
import { buildHuangliSnapshotByDate } from '../src/platform/calendar/huangliSnapshot.js';
import { loadTongshuSettings, saveTongshuSettings, TONGSHU_SETTINGS_EVENT, TONGSHU_STORAGE_KEY } from '../src/platform/calendar/tongshuSettings';
import { liuyaoCastSignature, readLiuyaoCastFields } from '../src/platform/liuyao/castFields';
import { loadDoctrine } from '../src/platform/liuyao/data/liuyaoDoctrineCache.js';
import { resetGuaScriptureCache } from '../src/platform/liuyao/guaScripture';
import { smallDivinationSourceKey } from '../src/platform/smallDivinationCase';
import { writeGlobalSettings } from '../src/shell/globalSettings';
import referenceSixyao from './fixtures/ai-sixyao-reference-v314';

const makeEvent = (id: string, params: Record<string, unknown> = {}) => buildQuickMountSource('event', {
  date: '2026-11-06', time: '23:05:00', zone: '+08:00', latitude: 30, longitude: 116.4, cityName: '合成地点', name: '合成起课', gender: 'female', ...params,
}, id);
const calendarSource = makeEvent('time-calendar'), liuyaoSource = makeEvent('time-liuyao'), otherSource = makeEvent('time-other');
const currentLiuyaoBodySha256 = '9868d8075571e182392e3cc8904a232443eb4d7dac77032a3e22196517408d76';
const withoutScripture = (content: string) => content.replace(/^\[卦辞与断语\]\n[\s\S]*?(?=\n\[断诀命中\])/m, '[卦辞与断语]\n');

function buildManualFrozenOptions() {
  const options: Record<string, unknown> = { castMode: 'manual', lines: '0,1,0,0,0,1', moving: '4', timeAlg: 0, after23NewDay: 1, lateZiHourUseNextDay: 1, liuyaoSettings: {} };
  options.liuyaoFrozenCast = JSON.stringify({ version: 1, signature: liuyaoCastSignature(readLiuyaoCastFields(key => options[key])), lines: [0, 1, 0, 0, 0, 1], moving: [4] });
  return options;
}
async function expectMissingParams(base: ReturnType<typeof makeEvent>, keys: string[], list: Array<Record<string, unknown>>) {
  for (const params of list) {
    const result = await prepareCaseTechniqueResults({ ...base, params }, keys);
    for (const key of keys) expect(result.self[key].status).toBe('missing');
  }
}

afterEach(() => { localStorage.removeItem(TONGSHU_STORAGE_KEY); localStorage.removeItem('globalSetup'); techniqueContentStore.reset(); resetGuaScriptureCache(); });

describe('AI 按起课日期挂载黄历和通书', () => {
  it('使用日期、时辰和通书页的设置生成真实快照', async () => {
    const settings = { ...loadTongshuSettings(), school: 'qimen' };
    saveTongshuSettings(settings, '2000-01-01');
    expect(hasCaseTechniqueCalculation(calendarSource, ['huangli', 'tongshu'])).toBe(true);
    expect(TIMEPOINT_BATCH_TECHNIQUES).toEqual(expect.arrayContaining(['huangli', 'tongshu']));
    const result = await prepareCaseTechniqueResults(calendarSource, ['huangli', 'tongshu']);
    expect(result.self.huangli.status, result.self.huangli.content).toBe('ready');
    expect(result.self.huangli.content).toContain(buildHuangliSnapshotByDate(2026, 11, 6, 23));
    expect(result.self.tongshu.status, result.self.tongshu.content).toBe('ready');
    expect(result.self.tongshu.content).toContain(buildTongshuSnapshotText(settings, '2026-11-06'));
    expect(result.self.tongshu.content).not.toContain('2000-01-01');
  });

  it('设置变更会通知当前页并使已缓存的通书重新计算，日期变化本身不通知', async () => {
    const listener = vi.fn(); window.addEventListener(TONGSHU_SETTINGS_EVENT, listener);
    try {
      const cache = createCaseTechniqueCache(), first = await prepareCaseTechniqueResults(calendarSource, ['tongshu'], { cache });
      expect(first.self.tongshu.content).toContain('董公');
      saveTongshuSettings(loadTongshuSettings(), '2026-11-07'); expect(listener).not.toHaveBeenCalled();
      saveTongshuSettings({ ...loadTongshuSettings(), school: 'qimen' }, '2026-11-07'); expect(listener).toHaveBeenCalledTimes(1);
      const next = await prepareCaseTechniqueResults(calendarSource, ['tongshu'], { cache });
      expect(next.self.tongshu.content).toContain('奇门'); expect(next.self.tongshu.content).not.toBe(first.self.tongshu.content);
    } finally { window.removeEventListener(TONGSHU_SETTINGS_EVENT, listener); }
  });

  it('损坏的持久设置回落到可计算的默认流派', async () => {
    localStorage.setItem(TONGSHU_STORAGE_KEY, JSON.stringify({ school: '__proto__', event: '', liexiuUse: null }));
    expect(loadTongshuSettings()).toMatchObject({ school: 'donggong', event: '嫁娶' });
    const result = await prepareCaseTechniqueResults(calendarSource, ['tongshu']);
    expect(result.self.tongshu.status, result.self.tongshu.content).toBe('ready');
    expect(result.self.tongshu.content).toContain('流派：董公');
  });

  it('已存本技法优先同源快照，不能用另一个来源或临时默认设置替换', async () => {
    for (const key of ['huangli', 'tongshu']) {
      const saved = { ...calendarSource, kind: key, aiSource: { namespace: 'local', id: key }, result: { frozen: 'saved' } };
      const computed = await prepareCaseTechniqueResults(saved, [key]);
      expect(computed.self[key]).toMatchObject({ status: 'missing', reason: 'unsupported' });
      const snapshots = [{ module: key, version: 1 as const, content: '另一个来源的旧日课', createdAt: '', meta: { sourceSignature: 'other' } },
        { module: key, version: 1 as const, content: '本来源已存日课', createdAt: '', meta: { sourceSignature: sourceSignature(saved) } }];
      const context = buildSingleTechniqueContext(saved, [key], { computed, snapshots });
      expect(context.fullText).toContain('本来源已存日课'); expect(context.fullText).not.toContain('另一个来源的旧日课');
    }
  });

  it('无效日期、时地、超出可校验范围及取消时不返回盘面', async () => {
    await expectMissingParams(calendarSource, ['huangli', 'tongshu'], [
      { ...calendarSource.params, date: '2026-02-30' }, { ...calendarSource.params, date: '1500-02-28' },
      { ...calendarSource.params, zone: '+99:00' }, { ...calendarSource.params, time: '25:00:00' },
    ]);
    const controller = new AbortController(); controller.abort();
    await expect(prepareCaseTechniqueResults(calendarSource, ['huangli', 'tongshu'], { signal: controller.signal })).rejects.toThrow(/取消/);
  });
});

describe('AI 按事盘时间起六爻', () => {
  it('与 v3.15 实际录制的时间卦正文一致，并保留 v3.14 其余原文', async () => {
    const event = makeEvent('sixyao-reference', { date: '2020-06-01', time: '12:00:00', longitude: 120, cityName: '', name: '六爻对照', gender: 'male' });
    const outcome = await buildTimepointLiuyaoContext(event);
    expect(outcome.status, outcome.content).toBe('ready');
    expect(createHash('sha256').update(referenceSixyao.content).digest('hex')).toBe(referenceSixyao.bodySha256);
    expect(outcome.content).toContain('[判语库·参考诀表]');
    const filtered = filterTechniqueContent('liuyao', outcome.content);
    expect(createHash('sha256').update(filtered).digest('hex')).toBe(currentLiuyaoBodySha256);
    expect(withoutScripture(filtered)).toBe(referenceSixyao.content);
    const computed = await prepareCaseTechniqueResults(event, ['liuyao']);
    const mounted = () => buildSingleTechniqueContext(event, ['liuyao'], { computed, snapshots: [] }).layers[0].content;
    expect(mounted()).toBe(filtered);
    techniqueContentStore.save({ 'sixyao:判语库·参考诀表': true });
    expect(mounted()).toContain('父母持世：');
  });

  it('已存手动卦使用冻结六爻和相同历法生成参考格式', async () => {
    await loadDoctrine();
    const options = buildManualFrozenOptions(), params = { date: '2020-06-01', time: '12:00:00', zone: '+08:00', latitude: 30, longitude: 120, gender: 'male', options };
    const outcome = buildSavedLiuyaoContext({ params });
    expect(outcome.status, outcome.content).toBe('ready');
    expect(filterTechniqueContent('liuyao', outcome.content)).toBe(referenceSixyao.content);
    const limited = buildSavedLiuyaoContext({ params: { ...params, options: { ...options, liuyaoSettings: { sixGods: false, relatedCards: ['hu'] } } } });
    expect(limited.status, limited.content).toBe('ready');
    expect(limited.content).toContain('互卦逐爻（初→上）：');
    expect(limited.content).not.toContain('伏神卦(本宫首卦)逐爻'); expect(limited.content).not.toContain('之卦(变卦)逐爻');
    expect(limited.content).toMatch(/\| 第1爻 \| — \|/);
    const selectedLon = buildSavedLiuyaoContext({ params: { ...params, options: { ...options, lon: 116.4 } } });
    expect(selectedLon.status, selectedLon.content).toBe('ready'); expect(selectedLon.content).toContain('经纬度：116e24 30n00');
  });

  it('即时挂载和已存冻结卦都输出参考 v3.15 的本、互、之卦经文', async () => {
    const event = makeEvent('sixyao-scriptures', { date: '2020-06-01', time: '12:00:00', longitude: 120, cityName: '', name: '六爻对照', gender: 'male' });
    const fetchAsset = vi.spyOn(globalThis, 'fetch');
    try {
      const keyed = (content: string) => content.split('[卦辞与断语]')[1]?.split('[判语库·参考诀表]')[0];
      const scriptures = keyed((await prepareCaseTechniqueResults(event, ['liuyao'])).self.liuyao.content);
      expect(scriptures).toContain('本卦：第4卦 蒙 山水蒙，艮上坎下');
      expect(scriptures).toContain('互卦：第24卦 复 地雷复 坤上震下');
      expect(scriptures).toContain('之卦：第64卦 未济 火水未济 离上坎下');
      expect(scriptures?.match(/^第\d爻辞：.*；象曰：/gm)).toHaveLength(18);
      const archived = await prepareCaseTechniqueResults({ ...event, kind: 'liuyao', aiSource: { namespace: 'archive', id: 'saved-sixyao' }, params: { ...event.params, date: '2020-06-03', options: buildManualFrozenOptions() } }, ['liuyao']);
      expect(archived.self.liuyao.sourceNote).toContain('按保存的冻结卦象恢复');
      expect(keyed(archived.self.liuyao.content)).toBe(scriptures);
      expect(fetchAsset).toHaveBeenCalledTimes(3);
    } finally { fetchAsset.mockRestore(); }
  });

  it('复用参考时间卦与农历金标，按当前时地生成可供挂载的真实盘', async () => {
    expect(hasCaseTechniqueCalculation(liuyaoSource, ['liuyao'])).toBe(true); expect(TIMEPOINT_BATCH_TECHNIQUES).toContain('liuyao');
    const result = await prepareCaseTechniqueResults(liuyaoSource, ['liuyao']);
    expect(result.self.liuyao.status, result.self.liuyao.content).toBe('ready');
    expect(result.self.liuyao.sourceNote).toContain('即时起课');
    expect(result.self.liuyao.content).toContain('干支：年丙午 月戊戌 日乙酉 时丙子');
    expect(result.self.liuyao.content).toContain('本卦：雷风恒');
    expect(result.self.liuyao.content).toMatch(/^第3爻：(?:阴|阳)爻（动）/m);
  });

  it('使用案例时间算法与日界，不继承其他技法的起卦方式或旧农历', async () => {
    const outcome = await buildTimepointLiuyaoContext({ ...liuyaoSource, kind: 'qimen', aiSource: { namespace: 'archive', id: 'other' },
      params: { ...liuyaoSource.params, nongli: { year: '无效旧值' }, options: { timeAlg: 3, after23NewDay: 0, lateZiHourUseNextDay: 0, castMode: 'manual', lines: '1,1,1,1,1,1' } } });
    expect(outcome.status, outcome.content).toBe('ready');
    expect(outcome.sourceNote).toContain('按事盘时间补算'); expect(outcome.sourceNote).toContain('六爻时间起卦');
    expect(outcome.content).toContain('干支：年丙午 月戊戌 日甲申 时乙亥'); expect(outcome.content).not.toContain('无效旧值');
  });

  it('半小时区的真太阳时跨日与参考样例一致，两种时区写法等价', async () => {
    const chart = { ...liuyaoSource, params: { ...liuyaoSource.params, date: '1990-05-18', time: '00:05:00', zone: '+05:30', longitude: 73.5, options: { timeAlg: 0, after23NewDay: 1, lateZiHourUseNextDay: 1 } } };
    const colon = await buildTimepointLiuyaoContext(chart);
    expect(colon.status, colon.content).toBe('ready');
    expect(colon.content).toContain('干支：年庚午 月辛巳 日癸未 时壬子'); expect(colon.content).toContain('本卦：泽火革');
    expect(await buildTimepointLiuyaoContext({ ...chart, params: { ...chart.params, zone: '+0530' } })).toEqual(colon);
  });

  it('未指定日界时使用全局设置，明确指定时不受全局设置覆盖', async () => {
    const chart = { ...liuyaoSource, params: { ...liuyaoSource.params, longitude: 120, options: { timeAlg: 1 } } };
    writeGlobalSettings({ dayBoundary: 'after24', lateZiHourMode: 'today' });
    const global = await buildTimepointLiuyaoContext(chart);
    expect(global.status, global.content).toBe('ready'); expect(global.content).toContain('干支：年丙午 月戊戌 日甲申 时甲子');
    expect((await buildTimepointLiuyaoContext({ ...chart, params: { ...chart.params, options: { timeAlg: 1, after23NewDay: 1, lateZiHourUseNextDay: 1 } } })).content)
      .toContain('干支：年丙午 月戊戌 日乙酉 时丙子');
  });

  it('无效时间、口径和当前历法无法可靠处理的历史日期如实标记缺失', async () => {
    for (const params of [
      { ...liuyaoSource.params, date: '2026-02-30' }, { ...liuyaoSource.params, zone: '+99:00' },
      { ...liuyaoSource.params, options: { timeAlg: 7 } }, { ...liuyaoSource.params, options: { timeAlg: false } },
      { ...liuyaoSource.params, options: { after23NewDay: 'maybe' } }, { ...liuyaoSource.params, date: '-0044-03-15' },
      { ...liuyaoSource.params, date: '0099-03-15' }, { ...liuyaoSource.params, date: '1500-02-29' },
    ]) expect((await buildTimepointLiuyaoContext({ ...liuyaoSource, params })).status).toBe('missing');
  });

  it('取消后不发布计算结果', async () => {
    const controller = new AbortController(); controller.abort();
    await expect(prepareCaseTechniqueResults(liuyaoSource, ['liuyao'], { signal: controller.signal })).rejects.toThrow(/取消/);
  });
});

describe('AI 按事盘时间挂载小六壬、小成图和飞宫', () => {
  it('按参考端的农历月、日、时支起小六壬，并用年支序和时支序起小成图', async () => {
    expect(hasCaseTechniqueCalculation(otherSource, ['xiaoliuren', 'xiaochengtu'])).toBe(true);
    expect(TIMEPOINT_BATCH_TECHNIQUES).toEqual(expect.arrayContaining(['xiaoliuren', 'xiaochengtu']));
    const result = await prepareCaseTechniqueResults(otherSource, ['xiaoliuren', 'xiaochengtu']);
    expect(result.self.xiaoliuren.status, result.self.xiaoliuren.content).toBe('ready');
    for (const t of ['三数:9、28、1', '第一传 速喜', '第二传 空亡', '第三传 空亡']) expect(result.self.xiaoliuren.content).toContain(t);
    expect(result.self.xiaochengtu.status, result.self.xiaochengtu.content).toBe('ready');
    for (const t of ['上卦:44 配数', '下卦:45 配数', '本卦:泽水困', '无动爻']) expect(result.self.xiaochengtu.content).toContain(t);
  });

  it('按占时时支与日干支生成飞宫，流年用飞宫默认顺行', async () => {
    expect(hasCaseTechniqueCalculation(otherSource, ['feigong'])).toBe(true); expect(TIMEPOINT_BATCH_TECHNIQUES).toContain('feigong');
    const result = await prepareCaseTechniqueResults(otherSource, ['feigong']);
    expect(result.self.feigong.status, result.self.feigong.content).toBe('ready');
    for (const t of ['起支:子', '主(日干乙)', '客(日支酉)', '男顺', '[应期]']) expect(result.self.feigong.content).toContain(t);
    expect(result.self.feigong.content).not.toContain('女逆'); expect(result.self.feigong.sourceNote).toContain('流年默认男顺');
    expect(buildSingleTechniqueContext(otherSource, ['feigong'], { computed: result }).layers[0].status).toBe('ready');
    expect((await prepareCaseTechniqueResults({ ...otherSource, params: { ...otherSource.params, gender: undefined } }, ['feigong'])).self.feigong).toEqual(result.self.feigong);
  });

  it('遵循所选时算法，真太阳时跨时辰时重算而不读取其他技法的农历', async () => {
    const chart = { ...otherSource, kind: 'taiyi', aiSource: { namespace: 'local', id: 'case' },
      params: { ...otherSource.params, date: '2026-02-17', time: '11:00:00', longitude: 120, nongli: { monthInt: 12, dayInt: 30 }, options: { timeAlg: 1 } } };
    const direct = await prepareCaseTechniqueResults(chart, ['xiaoliuren', 'xiaochengtu', 'feigong']);
    expect(direct.self.xiaoliuren.content).toContain('三数:1、1、7'); expect(direct.self.xiaochengtu.content).toContain('上卦:9 配数');
    expect(direct.self.xiaochengtu.content).toContain('下卦:16 配数'); expect(direct.self.feigong.content).toContain('起支:午');
    const solar = await prepareCaseTechniqueResults({ ...chart, params: { ...chart.params, options: { timeAlg: 0 } } }, ['xiaoliuren', 'feigong']);
    expect(solar.self.xiaoliuren.content).toContain('三数:1、1、6'); expect(solar.self.feigong.content).toContain('起支:巳');
  });

  it('已存本技法结果不按时间替换，损坏的工作台不能用页面旧快照掩盖', async () => {
    for (const key of ['xiaoliuren', 'xiaochengtu', 'feigong']) {
      const saved = { ...otherSource, kind: key, aiSource: { namespace: 'local', id: key }, result: { frozen: 'saved' } };
      const computed = await prepareCaseTechniqueResults(saved, [key]);
      expect(computed.self[key]).toMatchObject({ status: 'missing', content: '未提供：保存工作台缺失或与盘面不一致' });
      expect(computed.self[key]).not.toHaveProperty('reason', 'unsupported');
      const snapshots = [{ module: key, version: 1 as const, content: '另一个来源的旧卦', createdAt: '', meta: { sourceSignature: 'other' } },
        { module: key, version: 1 as const, content: '本来源页面旧卦', createdAt: '', meta: { sourceSignature: sourceSignature(saved), smallDivinationSourceKey: smallDivinationSourceKey(saved) } }];
      const context = buildSingleTechniqueContext(saved, [key], { computed, snapshots });
      expect(context.layers[0].status).toBe('missing'); expect(context.fullText).toContain('保存工作台缺失或与盘面不一致');
      expect(context.fullText).not.toContain('本来源页面旧卦'); expect(context.fullText).not.toContain('另一个来源的旧卦');
      expect(buildSingleTechniqueContext(saved, [key], { computed, snapshots: [] }).layers[0].status).toBe('missing');
    }
  });

  it('无效日期、地点、时间口径和不可靠的历史日期不会产生盘面', async () => expectMissingParams(otherSource, ['xiaoliuren', 'xiaochengtu', 'feigong'], [
    { ...otherSource.params, date: '2026-02-30' }, { ...otherSource.params, zone: '+99:00' },
    { ...otherSource.params, options: { timeAlg: 7 } }, { ...otherSource.params, options: { timeAlg: false } },
    { ...otherSource.params, options: { after23NewDay: 'maybe' } }, { ...otherSource.params, date: '1500-02-28' },
  ]));

  it('取消后不发布结果', async () => {
    const controller = new AbortController(); controller.abort();
    await expect(prepareCaseTechniqueResults(otherSource, ['xiaoliuren', 'xiaochengtu', 'feigong'], { signal: controller.signal })).rejects.toThrow(/取消/);
  });
});
