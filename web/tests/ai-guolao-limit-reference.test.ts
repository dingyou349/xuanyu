import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildGuolaoMountSnapshot } from '../src/ai/guolaoMountSnapshot';
import chartFixture from './fixtures/ai-guolao-full-chart-synthetic.json';
import oracle from './fixtures/ai-guolao-limit-v3132-oracle.json';
import anchorsOracle from './fixtures/ai-guolao-masters-v3132-oracle.json';
import { buildGuolaoMoiraInfoFacts } from '../src/renderers/qizheng/qizhengMoiraTables';

const section = (text: string, name: string) => {
  const start = text.indexOf(`[${name}]`);
  if (start < 0) return '';
  const tail = text.slice(start), end = tail.slice(1).search(/\n\[[^\]]+\]/);
  return (end < 0 ? tail : tail.slice(0, end + 1)).trim();
};
function sample(item: typeof oracle.cases[number]) {
  // Synthetic fixture deliberately overwrites actual chart coordinates and options.
  const result: any = structuredClone(chartFixture);
  const date = item.date.replaceAll('/', '-');
  result.params.birth = `${date} ${item.time}`;
  result.params.guolaoLifeMode = item.lifeMode;
  result.chart.displayCoord = item.coord;
  for (const [id, [lon, ra]] of Object.entries(item.positions)) {
    Object.assign(result.chart.objects.find((o: { id: string }) => o.id === id), { lon, ra });
  }
  Object.assign(result.chart.objects.find((o: { id: string }) => o.id === 'Sun'), item.sun);
  return { result, params: { date, time:item.time, zone:'+08:00', latitude:39.9, longitude:116.4,
    hsys:0, zodiacal:0, doubingSu28:2, guolaoLifeMode:item.lifeMode, guolaoBodyMode:item.bodyMode,
    guolaoNodeMode:'north_ketu', guolaoMinorLimitType:item.minorLimitType,
    guolaoLimitChildBase:item.limitChildBase, guolaoTongxianBase:item.tongxianBase } };
}

afterEach(() => vi.useRealTimers());

function panelFacts(item: typeof oracle.cases[number], index: number) {
  const { result, params } = sample(item);
  const anchors = { life: anchorsOracle.cases[index + 3].anchors.life };
  const display = { minorLimitType: item.minorLimitType, limitChildBase: item.limitChildBase,
    tongxianBase: item.tongxianBase, limitYearBoundary: 'gregorian' };
  const transitValue = { nongli: { bazi: { month: { text: item.transitMonthPole } } } };
  return buildGuolaoMoiraInfoFacts({ rootValue: result, value: { anchors }, params,
    fields: params, display, transitParams: { date: '2026/09/15', time: '12:00:00' }, transitValue });
}

function firstLimitRows(table: string) {
  return table.split('\n').flatMap(line => {
    const m = /^\| 第(\d+)限 \| ([^|]+) \| (\d+)-(\d+)岁 \| (\d+)-(\d+)年 \| 约([\d.]+)年 \|$/.exec(line);
    return m ? [{ index: +m[1], palace: m[2].trim(), fromAge: +m[3], toAge: +m[4],
      fromYear: +m[5], toYear: +m[6], years: +m[7] }] : [];
  }).slice(0, 12);
}

describe('右栏限法 · 参考端事实层', () => {
  it('按出生年分数和真实命度排十二大限，并按当前岁定位', () => {
    for (const [index, item] of oracle.cases.entries()) {
      if (item.minorLimitType) continue;
      const facts = panelFacts(item, index);
      expect(facts.runLaw?.rows, item.id).toEqual(firstLimitRows(item.table));
      const current = firstLimitRows(item.table).findIndex(row => item.age >= row.fromAge && item.age <= row.toAge);
      expect(facts.runLaw?.curIdx, item.id).toBe(current);
    }
  });

  it('所选四种行运法、太阳坐标和月柱与参考端一致', () => {
    for (const [index, item] of oracle.cases.entries()) {
      const facts = panelFacts(item, index);
      const expectedItems = item.calc.split('\n')[1];
      const actualItems = facts.limits.items.filter((it: any) => !it.missing).map((it: any) => `${it.label}：${it.value}`).join('；');
      expect(actualItems, item.id).toBe(expectedItems);
      expect(facts.age, item.id).toBe(item.age);
      if (item.minorLimitType === 'dongwei') {
        const start = item.calc.match(/洞微大限（起限 ([\d.]+) 岁）/);
        const degree = item.calc.match(/本年飞星吊度 ≈ ([\d.]+)°/);
        expect(facts.runLaw?.startAge, item.id).toBe(Number(start?.[1]));
        expect(facts.runLaw?.curDiaodu?.deg ?? null, item.id).toBe(degree ? Number(degree[1]) : null);
      } else if (item.minorLimitType === 'tong') {
        const name = item.calc.match(/基数([^）]+)）/);
        const exit = item.calc.match(/出童限\(约\)：([\d.]+) 岁/);
        expect(facts.runLaw?.baseName, item.id).toBe(name?.[1]);
        expect(facts.runLaw?.exitAge, item.id).toBe(Number(exit?.[1]));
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
      for (const [id, [lon, ra]] of Object.entries(item.positions))
        Object.assign(result.chart.objects.find((o: any) => o.id === id), { lon, ra });
      result.chart.displayCoord = item.coord;
      if (item.explicit) result.chart.nongli.jieqi = { [item.mode]: item.explicit };
      const params = { date: item.date, time: item.time, zone: item.zone, guolaoLifeMode: item.lifeMode };
      const facts = buildGuolaoMoiraInfoFacts({ rootValue: result,
        value: { anchors: { life: anchorsOracle.cases[index + 3].anchors.life } }, params,
        display: { limitYearBoundary: item.mode, limitChildBase: item.limitChildBase },
        transitParams: { date: '2026/09/15', time: '12:00:00' } });
      expect(facts.runLaw?.rows, item.id).toEqual(firstLimitRows(item.table));
      expect(facts.age, item.id).toBe(37);
    }
  });

  it('参考事实层先按 Java 命度四舍至四位，静盘大限则保留原精度', () => {
    const { result, params } = sample(oracle.cases[0]);
    result.guolaoSource = 'full-astrology';
    result.chart.lifeLongitude = 91.49996;
    Object.assign(params, { date: '1990-01-01', time: '00:00:00' });
    const facts = buildGuolaoMoiraInfoFacts({ rootValue: result, params,
      transitParams: { date: '2026/09/15', time: '12:00:00' } });
    expect(facts.runLaw.rows[0].toAge).toBe(10);
    expect(firstLimitRows(oracle.precisionCase.table)[0].toAge).toBe(9);
  });

  it('关闭流年盘时按指定时区本地计算节气月柱，不使用农历月代替', () => {
    const item = oracle.cases[4];
    const { result, params } = sample(item);
    const facts = buildGuolaoMoiraInfoFacts({ rootValue: result,
      value: { anchors: { life: anchorsOracle.cases[7].anchors.life } }, params,
      display: { minorLimitType: 'month' }, transitParams: {
        date: '2026/09/15', time: '12:00:00', zone: '+08:00', lunarMonthNum: 2,
      } });
    expect(facts.limits.items.find((it: any) => it.label === '月限')?.value).toBe('申');
  });

  it('流年时区交节、跨年时本地月柱与参考事实层一致', () => {
    for (const item of oracle.clockCases) {
      const { result, params } = sample(oracle.cases[4]);
      result.params.zone = item.zone;
      params.zone = item.zone;
      if (item.monthGanzi) result.chart.nongli.bazi.month.ganzi = item.monthGanzi;
      const facts = buildGuolaoMoiraInfoFacts({ rootValue: result,
        value: { anchors: { life: anchorsOracle.cases[7].anchors.life } }, params,
        display: { minorLimitType: 'month', limitChildBase: oracle.cases[4].limitChildBase },
        transitParams: { date: item.localDate, time: item.localTime, zone: item.zone } });
      const expected = item.calc.split('\n')[1];
      const actual = facts.limits.items.filter((it: any) => !it.missing)
        .map((it: any) => `${it.label}：${it.value}`).join('；');
      expect(actual, item.id).toBe(expected);
    }
  });

  it('生年干支取真实年柱，缺命度、时刻、有效月柱或未来出生不虚构限法', () => {
    const { result, params } = sample(oracle.cases[4]);
    const life = anchorsOracle.cases[7].anchors.life;
    result.chart.nongli.bazi.year.ganzi = '己巳';
    const input = { rootValue: result, value: { anchors: { life } }, params,
      display: { minorLimitType: 'month' }, transitParams: { date: '2026/09/15', time: '12:00:00' } };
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
    vi.useFakeTimers();
    vi.setSystemTime(new Date(oracle.now));
    for (const item of oracle.cases) {
      const { result, params } = sample(item);
      const text = buildGuolaoMountSnapshot(result, params);
      expect(section(text, '大限'), item.id).toBe(`[大限]\n${item.table}`);
      expect(section(text, '限法实算'), item.id).toBe(`[限法实算]\n基准时刻：2026-09-15 12:00:00（+08:00，本盘时区当前时刻）\n${item.calc}`);
    }
  });

  it('缺真实生月柱时不推造月限', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(oracle.now));
    const { result, params } = sample(oracle.cases[4]);
    result.chart.nongli.bazi.month = {};
    const text = section(buildGuolaoMountSnapshot(result, params), '限法实算');
    expect(text).toContain('月限：未取数（缺有效本命月柱）');
    expect(text).not.toMatch(/月限\(\d+岁\)：/);
  });

  it('行运法月柱正文无效时明确标记该项未取数', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(oracle.now));
    const { result, params } = sample(oracle.cases[4]);
    result.chart.nongli.bazi.month.ganzi = '无效';
    const text = section(buildGuolaoMountSnapshot(result, params), '限法实算');
    expect(text).toContain('所选行运法：未取数（缺有效本命月柱）');
    expect(text).not.toMatch(/月限\(\d+岁\)：/);
  });

  it('立春和冬至年界、半小时时区、盘内显式节气按参考端确定起讫年', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(oracle.now));
    for (const item of oracle.boundaryCases) {
      const result: any = structuredClone(chartFixture);
      const date = item.date.replaceAll('/', '-');
      result.params.birth = `${date} ${item.time}`;
      result.params.zone = item.zone;
      result.params.guolaoLifeMode = item.lifeMode;
      result.chart.displayCoord = item.coord;
      for (const [id, [lon, ra]] of Object.entries(item.positions))
        Object.assign(result.chart.objects.find((o: { id: string }) => o.id === id), { lon, ra });
      if (item.explicit) result.chart.nongli.jieqi = { [item.mode]: item.explicit };
      const params = { date, time:item.time, zone:item.zone, latitude:39.9, longitude:116.4,
        hsys:0, zodiacal:0, doubingSu28:2, guolaoLifeMode:item.lifeMode, guolaoBodyMode:item.bodyMode,
        guolaoNodeMode:'north_ketu', guolaoLimitYearBoundary:item.mode, guolaoLimitChildBase:item.limitChildBase };
      expect(section(buildGuolaoMountSnapshot(result, params), '大限'), item.id).toBe(`[大限]\n${item.table}`);
    }
  });

  it('本盘时区跨年、交节前后与生月字段读取均对齐参考事实层', () => {
    vi.useFakeTimers();
    for (const item of oracle.clockCases) {
      vi.setSystemTime(new Date(item.now));
      const { result, params } = sample(oracle.cases[4]);
      result.params.zone = item.zone;
      params.zone = item.zone;
      if (item.monthGanzi) result.chart.nongli.bazi.month.ganzi = item.monthGanzi;
      expect(section(buildGuolaoMountSnapshot(result, params), '限法实算'), item.id)
        .toBe(`[限法实算]\n基准时刻：${item.localDate} ${item.localTime}（${item.zone}，本盘时区当前时刻）\n${item.calc}`);
    }
  });

  it('保留静态大限原始精度，同时按 Java 四位命度计算限法', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(oracle.now));
    const { result, params } = sample(oracle.cases[0]);
    Object.assign(params, { date:'1990-01-01', time:'00:00:00', guolaoLifeMode:'asc',
      guolaoMinorLimitType:'', guolaoLimitChildBase:9 });
    result.params.birth = `${params.date} ${params.time}`;
    result.params.guolaoLifeMode = 'asc';
    result.chart.displayCoord = 'ecliptic';
    result.chart.objects.find((o: {id: string}) => o.id === 'Asc').lon = 91.49996;
    const text = buildGuolaoMountSnapshot(result, params);
    expect(section(text, '大限')).toBe(`[大限]\n${oracle.precisionCase.table}`);
    expect(section(text, '限法实算')).toBe(`[限法实算]\n基准时刻：2026-09-15 12:00:00（+08:00，本盘时区当前时刻）\n${oracle.precisionCase.calc}`);
  });

  it('出生尚未发生时不计算虚岁限法', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(oracle.now));
    const { result, params } = sample(oracle.cases[0]);
    params.date = '2027-07-15';
    result.params.birth = `${params.date} ${params.time}`;
    expect(section(buildGuolaoMountSnapshot(result, params), '限法实算')).toContain('未取数');
  });

  it('未验证的公元前历史纪年不会被误写成公元后的大限', () => {
    const { result, params } = sample(oracle.cases[0]);
    (params as typeof params & { ad: number }).ad = -1;
    expect(section(buildGuolaoMountSnapshot(result, params), '大限')).toContain('未取数');
    expect(section(buildGuolaoMountSnapshot(result, params), '限法实算')).toContain('未取数');
  });
});
