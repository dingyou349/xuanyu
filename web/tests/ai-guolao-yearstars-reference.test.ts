import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { buildGuolaoMountSnapshot } from '../src/ai/guolaoMountSnapshot';
import { guolaoYearStarsSection } from '../src/ai/guolaoYearStars';
import { prepareSingleTechniqueResults } from '../src/ai/pairComputation';
import chartFixture from './fixtures/ai-guolao-full-chart-synthetic.json';

type YearStarsCase = {
  id: string; year: string; transitYear: string; month: string; hourPole: string; lifeSign: number;
  coord: string; sun: number; moon: number; params: { time: string };
  birthSection: string; godSection: string; transitSection: string;
};
type PatternCase = {
  id: string; coord: string; positions: Record<string, [number, number]>;
  date: string; time: string; lifeMode: string; patternSection: string;
};
// Parse large frozen corpora at runtime instead of asking TypeScript to infer
// literal types for every generated result in both JSON files.
const oracle: { cases: YearStarsCase[] } = JSON.parse(readFileSync(resolve(process.cwd(), 'tests/fixtures/ai-guolao-yearstars-v3132-oracle.json'), 'utf8'));
const patternsOracle: { cases: PatternCase[] } = JSON.parse(readFileSync(resolve(process.cwd(), 'tests/fixtures/ai-guolao-patterns-v3132-oracle.json'), 'utf8'));

const params = { date: '1990-07-15', time: '12:00:00', zone: '+08:00', lat: '39n54', lon: '116e24',
  hsys: 0, zodiacal: 0, doubingSu28: 2, guolaoLifeMode: 'asc', guolaoNodeMode: 'north_ketu', guolaoBodyMode: 'taiyin' };

function section(text: string, title: string) {
  const match = text.match(new RegExp(`\\[${title}\\]\\n([\\s\\S]*?)(?=\\n\\[[^\\]]+\\]|$)`));
  return match?.[1].trim() || '';
}

function makeChart(item: typeof oracle.cases[number]) {
  const chart: any = structuredClone(chartFixture);
  chart.params.birth = `1990-07-15 ${item.params.time}`;
  chart.chart.displayCoord = item.coord;
  chart.chart.nongli.bazi.year = { text: item.year };
  chart.chart.nongli.bazi.month = { text: item.month };
  chart.chart.nongli.bazi.time = { text: item.hourPole };
  const asc = chart.chart.objects.find((object: any) => object.id === 'Asc');
  asc.lon = item.lifeSign * 30 + 2;
  asc.ra = item.lifeSign * 30 + 4;
  for (const [id, degree, shift] of [['Sun', item.sun, 35], ['Moon', item.moon, 42]] as const) {
    const planet = chart.chart.objects.find((object: any) => object.id === id);
    planet.lon = degree;
    planet.ra = (degree + shift) % 360;
  }
  return chart;
}

afterEach(() => vi.useRealTimers());

describe('果老本命化曜 · 原版 Java 规则与参考端快照', () => {
  it('涵盖六十年柱、十二月支、十二命宫以及黄赤仪，输出逐字与原版一致', () => {
    for (const item of oracle.cases) {
      const text = buildGuolaoMountSnapshot(makeChart(item), { ...params, time: item.params.time });
      expect(section(text, '本命化曜'), item.id).toBe(item.birthSection);
    }
  });

  it('缺有效年柱或月柱时不将无法确定的化曜冒充完整结果', () => {
    const chart = makeChart(oracle.cases[0]);
    delete chart.chart.nongli.bazi.month;
    expect(section(buildGuolaoMountSnapshot(chart, params), '本命化曜')).toContain('未取数');
    chart.chart.nongli.bazi.month = { text: '甲子' };
    chart.chart.nongli.bazi.year = { text: '甲丑' };
    expect(section(buildGuolaoMountSnapshot(chart, params), '本命化曜')).toContain('未取数');
  });
});

describe('果老神煞 · 原版 Moira 规则与十二长生', () => {
  it('逐字符合 Java 原版神煞表及参考快照，覆盖年柱、月时、昼夜与仪制', () => {
    for (const item of oracle.cases) {
      const text = buildGuolaoMountSnapshot(makeChart(item), { ...params, time: item.params.time });
      expect(section(text, '神煞'), item.id).toBe(item.godSection);
    }
  });

  it('月柱或时柱缺失时提示未取数，避免把不完整规则结果当完整神煞', () => {
    const chart = makeChart(oracle.cases[0]);
    delete chart.chart.nongli.bazi.time;
    expect(section(buildGuolaoMountSnapshot(chart, params), '神煞')).toContain('未取数');
  });
});

describe('果老流年流曜', () => {
  it('流年化曜与宫位逐字符合原版 Java 及快照，覆盖六十年柱与十二命宫', () => {
    for (const item of oracle.cases)
      expect(guolaoYearStarsSection(item.transitYear, '', item.lifeSign * 30 + 2, false), item.id).toBe(item.transitSection);
  });

  it('自动挂载正文使用本盘时区当前流年，保留独立的本命化曜', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('1997-07-15T04:00:00Z'));
    const item = oracle.cases[0];
    const natal = makeChart(item);
    const transit = makeChart(item);
    transit.params.birth = '1997-07-15 12:00:00';
    transit.chart.nongli.bazi.year = { text: item.transitYear };
    const calculate = vi.fn(async (_kind: string, input: Record<string, any>) =>
      ({ result: input.date === '1997-07-15' ? transit : natal }));
    const source = { id: 'year-star-test', kind: 'astrology', params: { ...params, latitude: 39.9, longitude: 116.4, gender: 1 } };
    const before = structuredClone(natal);
    const result = await prepareSingleTechniqueResults(source, ['qizheng'], { calculate });
    expect(calculate).toHaveBeenCalledTimes(2);
    expect(calculate).toHaveBeenCalledWith('guolao-full', expect.objectContaining({ date: '1997-07-15', time: '12:00:00', zone: '+08:00' }), undefined);
    expect(result.self.qizheng?.status).toBe('ready');
    const content = result.self.qizheng?.content || '';
    expect(section(content, '流年流曜')).toBe(item.transitSection);
    expect(result.self.qizheng?.sourceNote).toContain('基准时刻：1997-07-15 12:00:00（+08:00，本盘时区当前时刻）');
    expect(section(content, '本命化曜')).toBe(item.birthSection);
    expect(result.self.qizheng?.sourceNote).not.toContain('[流年流曜]');
    expect(natal).toEqual(before);
  });

  it.each([
    [undefined, '12:00:00'],
    ['8:29:05', '08:29:05'],
  ])('同盘指定流年日按本盘时区采用时刻 %s', async (guolaoTransitTime, expectedTime) => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-07-15T04:00:00Z'));
    const item = oracle.cases[0];
    const natal = makeChart(item);
    const transit = makeChart(item);
    transit.params.birth = `1997-07-15 ${expectedTime}`;
    transit.chart.nongli.bazi.year = { text: item.transitYear };
    const calculate = vi.fn(async (_kind: string, input: Record<string, any>) =>
      ({ result: input.date === '1997-07-15' ? transit : natal }));
    const source = { id: 'year-star-selected', kind: 'astrology',
      params: { ...params, latitude: 39.9, longitude: 116.4, gender: 1 },
      settings: { qizhengkin: { guolaoTransitDate: '1997/07/15', guolaoTransitTime } },
    };
    const result = await prepareSingleTechniqueResults(source, ['qizheng'], { calculate });
    expect(calculate.mock.calls[0]?.[1].date).toBe(params.date);
    expect(calculate.mock.calls[1]?.[1]).toMatchObject({ date: '1997-07-15', time: expectedTime, zone: '+08:00' });
    const content = result.self.qizheng?.content || '';
    expect(section(content, '流年流曜')).toBe(item.transitSection);
    expect(result.self.qizheng?.sourceNote).toContain(`基准时刻：1997-07-15 ${expectedTime}（+08:00，本盘时区指定时刻）`);
    expect(section(content, '本命化曜')).toBe(item.birthSection);
  });

  it('流年盘不可用时以同一时刻的历法年柱排流曜', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('1997-07-15T04:00:00Z'));
    const natal = makeChart(oracle.cases[0]);
    const source = { id: 'year-star-test', kind: 'astrology', params: { ...params, latitude: 39.9, longitude: 116.4, gender: 1 } };
    for (const behavior of ['wrong-chart', 'failed']) {
      const calculate = vi.fn(async (_kind: string, input: Record<string, any>) => {
        if (input.date !== params.date && behavior === 'failed') throw Error('transit failed');
        return { result: natal };
      });
      const result = await prepareSingleTechniqueResults(source, ['qizheng'], { calculate });
      expect(result.self.qizheng?.status).toBe('ready');
      expect(section(result.self.qizheng?.content || '', '流年流曜'), behavior).toContain(oracle.cases[0].transitSection);
      expect(result.self.qizheng?.sourceNote, behavior).not.toContain('[流年流曜]');
    }
  });
});

describe('果老政余格局 · 参考无头快照规则', () => {
  const limitation = '说明：仅覆盖参考端无头快照使用的 12 条规则；完整 Moira 规则层未取数。';
  function patternChart(item: typeof patternsOracle.cases[number]) {
    const result: any = structuredClone(chartFixture);
    result.params.birth = `${item.date} ${item.time}`;
    result.params.guolaoLifeMode = item.lifeMode;
    result.chart.displayCoord = item.coord;
    for (const [id, [lon, ra]] of Object.entries(item.positions)) {
      let object = result.chart.objects.find((x: any) => x.id === id);
      if (!object) { object = { id }; result.chart.objects.push(object); }
      Object.assign(object, { lon, ra });
    }
    return result;
  }
  it('在昼夜、四季、仪制和多组星位中逐字符合参考端快照', () => {
    for (const item of patternsOracle.cases) {
      const text = buildGuolaoMountSnapshot(patternChart(item), { ...params, date: item.date, time: item.time,
        guolaoLifeMode: item.lifeMode, guolaoNodeMode: 'north_rahu' });
      expect(section(text, '政余格局'), item.id).toBe(`${item.patternSection}\n${limitation}`);
    }
  });
  it('星曜或宫位神煞缺失时不把未判定误写成无格局', () => {
    const item = patternsOracle.cases[0], chart = patternChart(item);
    chart.chart.objects = chart.chart.objects.filter((x: any) => x.id !== 'Venus');
    const text = buildGuolaoMountSnapshot(chart, { ...params, date: item.date, time: item.time, guolaoNodeMode: 'north_rahu' });
    expect(section(text, '政余格局')).toMatch(/^未取数（缺少格局判定/);
  });
  it('盘内无神煞时按参考端读取根节点的神煞', () => {
    const item = patternsOracle.cases[0], chart = patternChart(item);
    const options = { ...params, date: item.date, time: item.time, guolaoNodeMode: 'north_rahu' };
    const expected = section(buildGuolaoMountSnapshot(chart, options), '政余格局');
    chart.nongli = { bazi: { guolaoGods: structuredClone(chart.chart.nongli.bazi.guolaoGods) } };
    delete chart.chart.nongli.bazi.guolaoGods;
    expect(section(buildGuolaoMountSnapshot(chart, options), '政余格局')).toBe(expected);
  });
  it('神煞分宫字段不完整时提示未取数，避免漏判贵人或岁驾', () => {
    const item = patternsOracle.cases[0], chart = patternChart(item);
    delete chart.chart.nongli.bazi.guolaoGods.ziGods['子'].taisuiGods;
    const text = buildGuolaoMountSnapshot(chart, { ...params, date: item.date, time: item.time, guolaoNodeMode: 'north_rahu' });
    expect(section(text, '政余格局')).toMatch(/^未取数（缺少格局判定/);
  });
  it('同名星曜重复时与参考端一样使用第一条', () => {
    const item = patternsOracle.cases[0], chart = patternChart(item);
    chart.chart.objects.push({ id: 'North Node', lon: 100, ra: 100 });
    const text = buildGuolaoMountSnapshot(chart, { ...params, date: item.date, time: item.time, guolaoNodeMode: 'north_rahu' });
    expect(section(text, '政余格局')).toBe(`${item.patternSection}\n${limitation}`);
  });
});
