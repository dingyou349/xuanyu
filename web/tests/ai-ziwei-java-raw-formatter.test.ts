import { describe, expect, it } from 'vitest';
import { prepareSingleTechniqueResults } from '../src/ai/pairComputation';
import raw from './fixtures/ai-ziwei-java-raw-v313.json';
import compact from './fixtures/ai-ziwei-java-compat-v313.json';
import textOracle from './fixtures/ai-ziwei-mount-v313-oracle.json';

// Both fixtures come from the installed Starque reference, not this project's
// calculator. Keep the complete raw Java Result as formatter input so a local
// engine/formatter mismatch cannot be hidden by using one as the other's oracle.
describe('紫微完整 Java 原盘的离线挂载正文', () => {
  it.each([
    ['baseline', 'ordinary'],
    ['zhongzhou', 'zhongzhou'],
    ['quanshu', 'quanshu'],
    ['beixiang', 'beixiang'],
    ['custom-sihua', 'custom'],
  ])('%s 与星阙原版逐字正文一致', async (textId, rawId) => {
    const reference: any = textOracle.cases.find(item => item.id === textId);
    const captured: any = raw.cases.find(item => item.id === rawId);
    expect(reference).toBeDefined();
    expect(captured.response.ResultCode).toBe(0);
    const calculate = async (kind: string, payload: any) => {
      expect(kind).toBe('ziwei-contract');
      expect(payload.params.date).toBe(captured.request.date);
      expect(payload.params.time).toBe(captured.request.time);
      expect(payload.params.options.timeAlg).toBe(captured.request.timeAlg);
      expect(payload.params.options.after23NewDay).toBe(captured.request.after23NewDay === 1);
      expect(payload.params.options.lateZiHourUseNextDay).toBe(captured.request.lateZiHourUseNextDay === 1);
      if (captured.request.sihua) {
        expect(JSON.parse(payload.params.options.sihua)).toEqual(captured.request.sihua);
      } else {
        expect(payload.params.options.sihua).toBeUndefined();
      }
      return { result: structuredClone(captured.response.Result) };
    };
    const source = { id: `java-${textId}`, params: reference.params, settings: { ziwei: reference.options } };
    const mounted = (await prepareSingleTechniqueResults(source, ['ziwei'], { calculate })).self.ziwei!;
    expect(mounted.status).toBe('ready');
    expect(mounted.content).toBe(reference.expected);
  });

  it.each(compact.cases)('$id 的原始响应与冻结的契约摘要一致', (summary: any) => {
    const captured: any = raw.cases.find(item => item.id === summary.id);
    expect(captured.request).toEqual(summary.request);
    expect(captured.response.ResultCode).toBe(0);
    const { chart, patterns } = captured.response.Result;
    const expected = summary.expected;
    for (const key of ['lifeHouseIndex', 'bodyHouseIndex', 'ziweiIndex', 'wuxingJu'])
      expect(chart[key], key).toEqual(expected[key]);
    for (const key of ['year', 'month', 'day', 'time'])
      expect(chart.bazi.bazi[key].ganzi, key).toBe(expected.pillars[key]);
    expect(patterns.map((p: any) => ({ name: p.name, broken: p.broken }))).toEqual(expected.patterns);
    expect(chart.houses).toHaveLength(12);
    const starGroups = ['starsMain', 'starsAssist', 'starsEvil', 'starsOthersGood', 'starsOthersBad', 'starsSmall'];
    chart.houses.forEach((house: any, index: number) => {
      const stars = starGroups.flatMap(key => house[key]);
      const yearSihua = stars.filter((star: any) => star.sihua).map((star: any) => ({ name: star.name, sihua: star.sihua }));
      const reverseSihua = stars.filter((star: any) => star.sihuaGan).map((star: any) => ({ name: star.name, sihuaGan: star.sihuaGan }));
      expect(yearSihua).toEqual(expected.houses[index].yearSihua);
      expect(reverseSihua).toEqual(expected.houses[index].reverseSihua);
    });
  });

  it.each([
    ['zi_chu', 'late-next', '丙子 戊子'],
    ['midnight_split', 'late-split', '乙亥 戊子'],
    ['zi_zheng', 'late-today', '乙亥 丙子'],
    ['dual', 'late-today', '乙亥 丙子'],
  ])('晚子时 %s 使用对应原盘并按选定日界重排', async (mode, rawId, dayAndHour) => {
    const reference: any = textOracle.cases.find(item => item.id === `late-${mode}`);
    const captured: any = raw.cases.find(item => item.id === rawId);
    const calculate = async (kind: string, payload: any) => {
      expect(kind).toBe('ziwei-contract');
      expect(payload.params.date).toBe(captured.request.date);
      expect(payload.params.time).toBe(captured.request.time);
      expect(payload.params.options.after23NewDay).toBe(captured.request.after23NewDay === 1);
      expect(payload.params.options.lateZiHourUseNextDay).toBe(captured.request.lateZiHourUseNextDay === 1);
      return { result: structuredClone(captured.response.Result) };
    };
    const source = { id: `java-late-${mode}`, params: reference.params, settings: { ziwei: reference.options } };
    const mounted = (await prepareSingleTechniqueResults(source, ['ziwei'], { calculate })).self.ziwei!;
    expect(mounted.status).toBe('ready');
    expect(mounted.content).toContain(`四柱：戊辰 丁巳 ${dayAndHour}`);
    const dayOnly = mounted.content.replace(/^【当日盘】\n/, '').split('\n\n【次日盘】')[0]!;
    // The reference leaves the Java birth-day pillars in the locally re-placed
    // chart. Compare the rest verbatim and separately assert the selected rule.
    const comparable = (text: string) => text.split('\n').filter(line =>
      !line.startsWith('四柱：') && !line.startsWith('安星农历：') && !line.startsWith('农历：'))
      .join('\n');
    expect(comparable(dayOnly)).toBe(comparable(reference.expected));
    if (mode === 'dual') expect(mounted.content).toContain('【次日盘】');
  });
});
