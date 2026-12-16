import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildGuolaoMountSnapshot } from '../src/ai/guolaoMountSnapshot';
import { guolaoYearStarsSection } from '../src/ai/guolaoYearStars';
import { prepareSingleTechniqueResults } from '../src/ai/pairComputation';
import { buildGuolaoMoiraInfoFacts } from '../src/renderers/qizheng/qizhengMoiraTables';
import chartFixture from './fixtures/ai-guolao-full-chart-synthetic.json';
import anchorsOracle from './fixtures/ai-guolao-masters-v3132-oracle.json';
import oracle from './fixtures/ai-guolao-limit-v3132-oracle.json';

type YearStarsCase = {
  id: string; year: string; transitYear: string; month: string; hourPole: string; lifeSign: number;
  coord: string; sun: number; moon: number; params: { time: string }; birthSection: string; godSection: string; transitSection: string;
};
type PatternCase = { id: string; coord: string; positions: Record<string, [number, number]>; date: string; time: string; lifeMode: string; patternSection: string };

const yearStarsOracle: { cases: YearStarsCase[] } = JSON.parse(readFileSync(resolve(process.cwd(), 'tests/fixtures/ai-guolao-yearstars-v3132-oracle.json'), 'utf8'));
const patternsOracle: { cases: PatternCase[] } = JSON.parse(readFileSync(resolve(process.cwd(), 'tests/fixtures/ai-guolao-patterns-v3132-oracle.json'), 'utf8'));

const extractSection = (text: string, name: string) => {
  const start = text.indexOf(`[${name}]`);
  if (start < 0) return '';
  const tail = text.slice(start), end = tail.slice(1).search(/\n\[[^\]]+\]/);
  return (end < 0 ? tail : tail.slice(0, end + 1)).trim();
};
function applyPositions(target: any, positions: Record<string, [number, number]>) {
  for (const [id, [lon, ra]] of Object.entries(positions)) {
    let object = target.chart.objects.find((x: any) => x.id === id);
    if (!object) { object = { id }; target.chart.objects.push(object); }
    Object.assign(object, { lon, ra });
  }
}
const withNow = (iso: string) => { vi.useFakeTimers(); vi.setSystemTime(new Date(iso)); };

afterEach(() => vi.useRealTimers());

describe('果老挂载别名', () => {
  it('从两个有效键选择时都计算同一份本命果老上下文', async () => {
    withNow('1997-07-15T04:00:00Z');
    const source = { id: 'synthetic', kind: 'astrology', params: { date: '1990-07-15', time: '12:00:00', zone: '+08:00', latitude: 39.9, longitude: 116.4, gender: 1, doubingSu28: 2, guolaoLifeMode: 'asc' } };
    const transitChart = structuredClone(chartFixture); transitChart.params.birth = '1997-07-15 12:00:00';
    const calculate = vi.fn(async (_kind: string, input: Record<string, unknown>) => ({ result: input.date === '1997-07-15' ? transitChart : chartFixture }));
    const qizheng = await prepareSingleTechniqueResults(source, ['qizheng'], { calculate });
    const guolao = await prepareSingleTechniqueResults(source, ['guolao'], { calculate });
    expect(qizheng.self.qizheng?.status).toBe('ready'); expect(guolao.self.guolao?.status).toBe('ready');
    expect(guolao.self.guolao?.content).toBe(qizheng.self.qizheng?.content);
    expect(calculate.mock.calls.map(([kind, input]) => [kind, input.date, input.time])).toEqual([
      ['guolao-full', '1990-07-15', '12:00:00'], ['guolao-full', '1997-07-15', '12:00:00'],
      ['guolao-full', '1990-07-15', '12:00:00'], ['guolao-full', '1997-07-15', '12:00:00'],
    ]);
  });
});

describe('果老限法与大限参考对齐', () => {
  function sample(item: typeof oracle.cases[number]) {
    const result: any = structuredClone(chartFixture), date = item.date.replaceAll('/', '-');
    result.params.birth = `${date} ${item.time}`; result.params.guolaoLifeMode = item.lifeMode; result.chart.displayCoord = item.coord;
    applyPositions(result, item.positions as unknown as Record<string, [number, number]>);
    Object.assign(result.chart.objects.find((o: { id: string }) => o.id === 'Sun'), item.sun);
    return { result, params: {
      date, time: item.time, zone: '+08:00', latitude: 39.9, longitude: 116.4, hsys: 0, zodiacal: 0, doubingSu28: 2,
      guolaoLifeMode: item.lifeMode, guolaoBodyMode: item.bodyMode, guolaoNodeMode: 'north_ketu',
      guolaoMinorLimitType: item.minorLimitType, guolaoLimitChildBase: item.limitChildBase, guolaoTongxianBase: item.tongxianBase,
    } };
  }
  function panelFacts(item: typeof oracle.cases[number], index: number) {
    const { result, params } = sample(item);
    return buildGuolaoMoiraInfoFacts({
      rootValue: result, value: { anchors: { life: anchorsOracle.cases[index + 3].anchors.life } }, params, fields: params,
      display: { minorLimitType: item.minorLimitType, limitChildBase: item.limitChildBase, tongxianBase: item.tongxianBase, limitYearBoundary: 'gregorian' },
      transitParams: { date: '2026/09/15', time: '12:00:00' }, transitValue: { nongli: { bazi: { month: { text: item.transitMonthPole } } } },
    });
  }
  const firstLimitRows = (table: string) => table.split('\n').flatMap(line => {
    const m = /^\| 第(\d+)限 \| ([^|]+) \| (\d+)-(\d+)岁 \| (\d+)-(\d+)年 \| 约([\d.]+)年 \|$/.exec(line);
    return m ? [{ index: +m[1], palace: m[2].trim(), fromAge: +m[3], toAge: +m[4], fromYear: +m[5], toYear: +m[6], years: +m[7] }] : [];
  }).slice(0, 12);

  describe('右栏限法 · 参考端事实层', () => {
    it('按出生年分数和真实命度排十二大限，并按当前岁定位', () => {
      for (const [index, item] of oracle.cases.entries()) {
        if (item.minorLimitType) continue;
        const facts = panelFacts(item, index);
        expect(facts.runLaw?.rows, item.id).toEqual(firstLimitRows(item.table));
        expect(facts.runLaw?.curIdx, item.id).toBe(firstLimitRows(item.table).findIndex(row => item.age >= row.fromAge && item.age <= row.toAge));
      }
    });

    it('所选四种行运法、太阳坐标和月柱与参考端一致', () => {
      for (const [index, item] of oracle.cases.entries()) {
        const facts = panelFacts(item, index);
        const actualItems = (facts.limits?.items ?? []).filter((it) => !it.missing).map((it) => `${it.label}：${it.value}`).join('；');
        expect(actualItems, item.id).toBe(item.calc.split('\n')[1]); expect(facts.age, item.id).toBe(item.age);
        if (item.minorLimitType === 'dongwei') {
          expect(facts.runLaw?.startAge, item.id).toBe(Number(item.calc.match(/洞微大限（起限 ([\d.]+) 岁）/)?.[1]));
          const degree = item.calc.match(/本年飞星吊度 ≈ ([\d.]+)°/);
          expect(facts.runLaw?.curDiaodu?.deg ?? null, item.id).toBe(degree ? Number(degree[1]) : null);
        } else if (item.minorLimitType === 'tong') {
          expect(facts.runLaw?.baseName, item.id).toBe(item.calc.match(/基数([^）]+)）/)?.[1]);
          expect(facts.runLaw?.exitAge, item.id).toBe(Number(item.calc.match(/出童限\(约\)：([\d.]+) 岁/)?.[1]));
        } else if (item.minorLimitType === 'minor' || item.minorLimitType === 'month') {
          const match = item.calc.match(/(?:小限|月限)\(\d+岁\)：([^（]+)（([^）]+)）/);
          expect([facts.runLaw?.palaceName, facts.runLaw?.palaceZi], item.id).toEqual([match?.[1], match?.[2]]);
          if (item.minorLimitType === 'month') expect(facts.runLaw?.bMonth, item.id).toBe(Number(item.calc.match(/生月(\d+)/)?.[1]));
        }
      }
    });

    it('立春、冬至和时区按参考端确定大限年号，但虚岁仍按公历年份', () => {
      for (const [index, item] of oracle.boundaryCases.entries()) {
        const result: any = structuredClone(chartFixture);
        applyPositions(result, item.positions as unknown as Record<string, [number, number]>);
        result.chart.displayCoord = item.coord; if (item.explicit) result.chart.nongli.jieqi = { [item.mode]: item.explicit };
        const facts = buildGuolaoMoiraInfoFacts({ rootValue: result, value: { anchors: { life: anchorsOracle.cases[index + 3].anchors.life } },
          params: { date: item.date, time: item.time, zone: item.zone, guolaoLifeMode: item.lifeMode },
          display: { limitYearBoundary: item.mode, limitChildBase: item.limitChildBase }, transitParams: { date: '2026/09/15', time: '12:00:00' } });
        expect(facts.runLaw?.rows, item.id).toEqual(firstLimitRows(item.table)); expect(facts.age, item.id).toBe(37);
      }
    });

    it('参考事实层先按 Java 命度四舍至四位，静盘大限则保留原精度', () => {
      const { result, params } = sample(oracle.cases[0]);
      result.guolaoSource = 'full-astrology'; result.chart.lifeLongitude = 91.49996;
      Object.assign(params, { date: '1990-01-01', time: '00:00:00' });
      expect(buildGuolaoMoiraInfoFacts({ rootValue: result, params, transitParams: { date: '2026/09/15', time: '12:00:00' } }).runLaw?.rows?.[0].toAge).toBe(10);
      expect(firstLimitRows(oracle.precisionCase.table)[0].toAge).toBe(9);
    });

    it('关闭流年盘时按指定时区本地计算节气月柱，不使用农历月代替', () => {
      const { result, params } = sample(oracle.cases[4]);
      const facts = buildGuolaoMoiraInfoFacts({ rootValue: result, value: { anchors: { life: anchorsOracle.cases[7].anchors.life } }, params,
        display: { minorLimitType: 'month' }, transitParams: { date: '2026/09/15', time: '12:00:00', zone: '+08:00', lunarMonthNum: 2 } });
      expect(facts.limits?.items.find((it) => it.label === '月限')?.value).toBe('申');
    });

    it('流年时区交节、跨年时本地月柱与参考事实层一致', () => {
      for (const item of oracle.clockCases) {
        const { result, params } = sample(oracle.cases[4]);
        result.params.zone = item.zone; params.zone = item.zone;
        if (item.monthGanzi) result.chart.nongli.bazi.month.ganzi = item.monthGanzi;
        const facts = buildGuolaoMoiraInfoFacts({ rootValue: result, value: { anchors: { life: anchorsOracle.cases[7].anchors.life } }, params,
          display: { minorLimitType: 'month', limitChildBase: oracle.cases[4].limitChildBase }, transitParams: { date: item.localDate, time: item.localTime, zone: item.zone } });
        expect((facts.limits?.items ?? []).filter((it) => !it.missing).map((it) => `${it.label}：${it.value}`).join('；'), item.id).toBe(item.calc.split('\n')[1]);
      }
    });

    it('生年干支取真实年柱，缺命度、时刻、有效月柱或未来出生不虚构限法', () => {
      const { result, params } = sample(oracle.cases[4]); result.chart.nongli.bazi.year.ganzi = '己巳';
      const input = { rootValue: result, value: { anchors: { life: anchorsOracle.cases[7].anchors.life } }, params, display: { minorLimitType: 'month' }, transitParams: { date: '2026/09/15', time: '12:00:00' } };
      expect(buildGuolaoMoiraInfoFacts(input).birthYearText).toBe('己巳');
      result.chart.nongli.bazi.month = {};
      expect(buildGuolaoMoiraInfoFacts(input).runLaw).toBeNull();
      expect(buildGuolaoMoiraInfoFacts({ ...input, display: {}, value: {}, rootValue: { chart: {} } }).runLaw).toBeNull();
      expect(buildGuolaoMoiraInfoFacts({ ...input, display: {}, params: { ...params, time: '' } }).runLaw).toBeNull();
      expect(buildGuolaoMoiraInfoFacts({ ...input, params: { ...params, date: '2027-01-01' } }).limits).toBeNull();
      expect(buildGuolaoMoiraInfoFacts({ ...input, params: { ...params, ad: -1 } }).runLaw).toBeNull();
    });
  });

  describe('果老大限与限法实算 · 参考端正文', () => {
    it('以 Java 命度与参考端真实事实层逐字对齐，多年龄、仪制及五种行运法', () => {
      withNow(oracle.now);
      for (const item of oracle.cases) {
        const { result, params } = sample(item), text = buildGuolaoMountSnapshot(result, params);
        expect(extractSection(text, '大限'), item.id).toBe(`[大限]\n${item.table}`);
        expect(extractSection(text, '限法实算'), item.id).toBe(`[限法实算]\n基准时刻：2026-09-15 12:00:00（+08:00，本盘时区当前时刻）\n${item.calc}`);
      }
    });

    it('缺真实生月柱时不推造月限', () => {
      withNow(oracle.now);
      const { result, params } = sample(oracle.cases[4]); result.chart.nongli.bazi.month = {};
      const text = extractSection(buildGuolaoMountSnapshot(result, params), '限法实算');
      expect(text).toContain('月限：未取数（缺有效本命月柱）'); expect(text).not.toMatch(/月限\(\d+岁\)：/);
    });

    it('行运法月柱正文无效时明确标记该项未取数', () => {
      withNow(oracle.now);
      const { result, params } = sample(oracle.cases[4]); result.chart.nongli.bazi.month.ganzi = '无效';
      const text = extractSection(buildGuolaoMountSnapshot(result, params), '限法实算');
      expect(text).toContain('所选行运法：未取数（缺有效本命月柱）'); expect(text).not.toMatch(/月限\(\d+岁\)：/);
    });

    it('立春和冬至年界、半小时时区、盘内显式节气按参考端确定起讫年', () => {
      withNow(oracle.now);
      for (const item of oracle.boundaryCases) {
        const result: any = structuredClone(chartFixture), date = item.date.replaceAll('/', '-');
        result.params.birth = `${date} ${item.time}`; result.params.zone = item.zone; result.params.guolaoLifeMode = item.lifeMode; result.chart.displayCoord = item.coord;
        applyPositions(result, item.positions as unknown as Record<string, [number, number]>);
        if (item.explicit) result.chart.nongli.jieqi = { [item.mode]: item.explicit };
        const params = { date, time: item.time, zone: item.zone, latitude: 39.9, longitude: 116.4, hsys: 0, zodiacal: 0, doubingSu28: 2,
          guolaoLifeMode: item.lifeMode, guolaoBodyMode: item.bodyMode, guolaoNodeMode: 'north_ketu', guolaoLimitYearBoundary: item.mode, guolaoLimitChildBase: item.limitChildBase };
        expect(extractSection(buildGuolaoMountSnapshot(result, params), '大限'), item.id).toBe(`[大限]\n${item.table}`);
      }
    });

    it('本盘时区跨年、交节前后与生月字段读取均对齐参考事实层', () => {
      vi.useFakeTimers();
      for (const item of oracle.clockCases) {
        vi.setSystemTime(new Date(item.now));
        const { result, params } = sample(oracle.cases[4]);
        result.params.zone = item.zone; params.zone = item.zone;
        if (item.monthGanzi) result.chart.nongli.bazi.month.ganzi = item.monthGanzi;
        expect(extractSection(buildGuolaoMountSnapshot(result, params), '限法实算'), item.id)
          .toBe(`[限法实算]\n基准时刻：${item.localDate} ${item.localTime}（${item.zone}，本盘时区当前时刻）\n${item.calc}`);
      }
    });

    it('保留静态大限原始精度，同时按 Java 四位命度计算限法', () => {
      withNow(oracle.now);
      const { result, params } = sample(oracle.cases[0]);
      Object.assign(params, { date: '1990-01-01', time: '00:00:00', guolaoLifeMode: 'asc', guolaoMinorLimitType: '', guolaoLimitChildBase: 9 });
      result.params.birth = `${params.date} ${params.time}`; result.params.guolaoLifeMode = 'asc'; result.chart.displayCoord = 'ecliptic';
      result.chart.objects.find((o: { id: string }) => o.id === 'Asc').lon = 91.49996;
      const text = buildGuolaoMountSnapshot(result, params);
      expect(extractSection(text, '大限')).toBe(`[大限]\n${oracle.precisionCase.table}`);
      expect(extractSection(text, '限法实算')).toBe(`[限法实算]\n基准时刻：2026-09-15 12:00:00（+08:00，本盘时区当前时刻）\n${oracle.precisionCase.calc}`);
    });

    it('出生尚未发生时不计算虚岁限法', () => {
      withNow(oracle.now);
      const { result, params } = sample(oracle.cases[0]);
      params.date = '2027-07-15'; result.params.birth = `${params.date} ${params.time}`;
      expect(extractSection(buildGuolaoMountSnapshot(result, params), '限法实算')).toContain('未取数');
    });

    it('未验证的公元前历史纪年不会被误写成公元后的大限', () => {
      const { result, params } = sample(oracle.cases[0]); (params as typeof params & { ad: number }).ad = -1;
      expect(extractSection(buildGuolaoMountSnapshot(result, params), '大限')).toContain('未取数');
      expect(extractSection(buildGuolaoMountSnapshot(result, params), '限法实算')).toContain('未取数');
    });
  });
});

describe('果老化曜、神煞与格局参考对齐', () => {
  const params = { date: '1990-07-15', time: '12:00:00', zone: '+08:00', lat: '39n54', lon: '116e24', hsys: 0, zodiacal: 0, doubingSu28: 2, guolaoLifeMode: 'asc', guolaoNodeMode: 'north_ketu', guolaoBodyMode: 'taiyin' };
  const bodySection = (text: string, title: string) => text.match(new RegExp(`\\[${title}\\]\\n([\\s\\S]*?)(?=\\n\\[[^\\]]+\\]|$)`))?.[1].trim() || '';
  function makeYearStarsChart(item: YearStarsCase) {
    const chart: any = structuredClone(chartFixture);
    chart.params.birth = `1990-07-15 ${item.params.time}`; chart.chart.displayCoord = item.coord;
    chart.chart.nongli.bazi.year = { text: item.year }; chart.chart.nongli.bazi.month = { text: item.month }; chart.chart.nongli.bazi.time = { text: item.hourPole };
    const asc = chart.chart.objects.find((o: any) => o.id === 'Asc'); asc.lon = item.lifeSign * 30 + 2; asc.ra = item.lifeSign * 30 + 4;
    for (const [id, degree, shift] of [['Sun', item.sun, 35], ['Moon', item.moon, 42]] as const) {
      const p = chart.chart.objects.find((o: any) => o.id === id); p.lon = degree; p.ra = (degree + shift) % 360;
    }
    return chart;
  }

  describe('果老本命化曜 · 原版 Java 规则与参考端快照', () => {
    it('涵盖六十年柱、十二月支、十二命宫以及黄赤仪，输出逐字与原版一致', () => {
      for (const item of yearStarsOracle.cases) expect(bodySection(buildGuolaoMountSnapshot(makeYearStarsChart(item), { ...params, time: item.params.time }), '本命化曜'), item.id).toBe(item.birthSection);
    });
    it('缺有效年柱或月柱时不将无法确定的化曜冒充完整结果', () => {
      const chart = makeYearStarsChart(yearStarsOracle.cases[0]); delete chart.chart.nongli.bazi.month;
      expect(bodySection(buildGuolaoMountSnapshot(chart, params), '本命化曜')).toContain('未取数');
      chart.chart.nongli.bazi.month = { text: '甲子' }; chart.chart.nongli.bazi.year = { text: '甲丑' };
      expect(bodySection(buildGuolaoMountSnapshot(chart, params), '本命化曜')).toContain('未取数');
    });
  });

  describe('果老神煞 · 原版 Moira 规则与十二长生', () => {
    it('逐字符合 Java 原版神煞表及参考快照，覆盖年柱、月时、昼夜与仪制', () => {
      for (const item of yearStarsOracle.cases) expect(bodySection(buildGuolaoMountSnapshot(makeYearStarsChart(item), { ...params, time: item.params.time }), '神煞'), item.id).toBe(item.godSection);
    });
    it('月柱或时柱缺失时提示未取数，避免把不完整规则结果当完整神煞', () => {
      const chart = makeYearStarsChart(yearStarsOracle.cases[0]); delete chart.chart.nongli.bazi.time;
      expect(bodySection(buildGuolaoMountSnapshot(chart, params), '神煞')).toContain('未取数');
    });
  });

  describe('果老流年流曜', () => {
    it('流年化曜与宫位逐字符合原版 Java 及快照，覆盖六十年柱与十二命宫', () => {
      for (const item of yearStarsOracle.cases) expect(guolaoYearStarsSection(item.transitYear, '', item.lifeSign * 30 + 2, false), item.id).toBe(item.transitSection);
    });

    it('自动挂载正文使用本盘时区当前流年，保留独立的本命化曜', async () => {
      withNow('1997-07-15T04:00:00Z');
      const item = yearStarsOracle.cases[0], natal = makeYearStarsChart(item), transit = makeYearStarsChart(item);
      transit.params.birth = '1997-07-15 12:00:00'; transit.chart.nongli.bazi.year = { text: item.transitYear };
      const calculate = vi.fn(async (_kind: string, input: Record<string, any>) => ({ result: input.date === '1997-07-15' ? transit : natal }));
      const source = { id: 'year-star-test', kind: 'astrology', params: { ...params, latitude: 39.9, longitude: 116.4, gender: 1 } }, before = structuredClone(natal);
      const result = await prepareSingleTechniqueResults(source, ['qizheng'], { calculate });
      expect(calculate).toHaveBeenCalledTimes(2);
      expect(calculate).toHaveBeenCalledWith('guolao-full', expect.objectContaining({ date: '1997-07-15', time: '12:00:00', zone: '+08:00' }), undefined);
      expect(result.self.qizheng?.status).toBe('ready');
      const content = result.self.qizheng?.content || '';
      expect(bodySection(content, '流年流曜')).toBe(item.transitSection);
      expect(result.self.qizheng?.sourceNote).toContain('基准时刻：1997-07-15 12:00:00（+08:00，本盘时区当前时刻）');
      expect(bodySection(content, '本命化曜')).toBe(item.birthSection);
      expect(result.self.qizheng?.sourceNote).not.toContain('[流年流曜]'); expect(natal).toEqual(before);
    });

    it.each([[undefined, '12:00:00'], ['8:29:05', '08:29:05']])('同盘指定流年日按本盘时区采用时刻 %s', async (guolaoTransitTime, expectedTime) => {
      withNow('2026-07-15T04:00:00Z');
      const item = yearStarsOracle.cases[0], natal = makeYearStarsChart(item), transit = makeYearStarsChart(item);
      transit.params.birth = `1997-07-15 ${expectedTime}`; transit.chart.nongli.bazi.year = { text: item.transitYear };
      const calculate = vi.fn(async (_kind: string, input: Record<string, any>) => ({ result: input.date === '1997-07-15' ? transit : natal }));
      const result = await prepareSingleTechniqueResults({ id: 'year-star-selected', kind: 'astrology', params: { ...params, latitude: 39.9, longitude: 116.4, gender: 1 }, settings: { qizhengkin: { guolaoTransitDate: '1997/07/15', guolaoTransitTime } } }, ['qizheng'], { calculate });
      expect(calculate.mock.calls[0]?.[1].date).toBe(params.date);
      expect(calculate.mock.calls[1]?.[1]).toMatchObject({ date: '1997-07-15', time: expectedTime, zone: '+08:00' });
      const content = result.self.qizheng?.content || '';
      expect(bodySection(content, '流年流曜')).toBe(item.transitSection);
      expect(result.self.qizheng?.sourceNote).toContain(`基准时刻：1997-07-15 ${expectedTime}（+08:00，本盘时区指定时刻）`);
      expect(bodySection(content, '本命化曜')).toBe(item.birthSection);
    });

    it('流年盘不可用时以同一时刻的历法年柱排流曜', async () => {
      withNow('1997-07-15T04:00:00Z');
      const natal = makeYearStarsChart(yearStarsOracle.cases[0]);
      const source = { id: 'year-star-test', kind: 'astrology', params: { ...params, latitude: 39.9, longitude: 116.4, gender: 1 } };
      for (const behavior of ['wrong-chart', 'failed']) {
        const calculate = vi.fn(async (_kind: string, input: Record<string, any>) => { if (input.date !== params.date && behavior === 'failed') throw Error('transit failed'); return { result: natal }; });
        const result = await prepareSingleTechniqueResults(source, ['qizheng'], { calculate });
        expect(result.self.qizheng?.status).toBe('ready');
        expect(bodySection(result.self.qizheng?.content || '', '流年流曜'), behavior).toContain(yearStarsOracle.cases[0].transitSection);
        expect(result.self.qizheng?.sourceNote, behavior).not.toContain('[流年流曜]');
      }
    });
  });

  describe('果老政余格局 · 参考无头快照规则', () => {
    const limitation = '说明：仅覆盖参考端无头快照使用的 12 条规则；完整 Moira 规则层未取数。';
    function patternChart(item: PatternCase) {
      const result: any = structuredClone(chartFixture);
      result.params.birth = `${item.date} ${item.time}`; result.params.guolaoLifeMode = item.lifeMode; result.chart.displayCoord = item.coord;
      applyPositions(result, item.positions);
      return result;
    }
    it('在昼夜、四季、仪制和多组星位中逐字符合参考端快照', () => {
      for (const item of patternsOracle.cases) expect(bodySection(buildGuolaoMountSnapshot(patternChart(item), { ...params, date: item.date, time: item.time, guolaoLifeMode: item.lifeMode, guolaoNodeMode: 'north_rahu' }), '政余格局'), item.id).toBe(`${item.patternSection}\n${limitation}`);
    });
    it('星曜或宫位神煞缺失时不把未判定误写成无格局', () => {
      const item = patternsOracle.cases[0], chart = patternChart(item);
      chart.chart.objects = chart.chart.objects.filter((x: any) => x.id !== 'Venus');
      expect(bodySection(buildGuolaoMountSnapshot(chart, { ...params, date: item.date, time: item.time, guolaoNodeMode: 'north_rahu' }), '政余格局')).toMatch(/^未取数（缺少格局判定/);
    });
    it('盘内无神煞时按参考端读取根节点的神煞', () => {
      const item = patternsOracle.cases[0], chart = patternChart(item), options = { ...params, date: item.date, time: item.time, guolaoNodeMode: 'north_rahu' };
      const expected = bodySection(buildGuolaoMountSnapshot(chart, options), '政余格局');
      chart.nongli = { bazi: { guolaoGods: structuredClone(chart.chart.nongli.bazi.guolaoGods) } }; delete chart.chart.nongli.bazi.guolaoGods;
      expect(bodySection(buildGuolaoMountSnapshot(chart, options), '政余格局')).toBe(expected);
    });
    it('神煞分宫字段不完整时提示未取数，避免漏判贵人或岁驾', () => {
      const item = patternsOracle.cases[0], chart = patternChart(item); delete chart.chart.nongli.bazi.guolaoGods.ziGods['子'].taisuiGods;
      expect(bodySection(buildGuolaoMountSnapshot(chart, { ...params, date: item.date, time: item.time, guolaoNodeMode: 'north_rahu' }), '政余格局')).toMatch(/^未取数（缺少格局判定/);
    });
    it('同名星曜重复时与参考端一样使用第一条', () => {
      const item = patternsOracle.cases[0], chart = patternChart(item); chart.chart.objects.push({ id: 'North Node', lon: 100, ra: 100 });
      expect(bodySection(buildGuolaoMountSnapshot(chart, { ...params, date: item.date, time: item.time, guolaoNodeMode: 'north_rahu' }), '政余格局')).toBe(`${item.patternSection}\n${limitation}`);
    });
  });
});
