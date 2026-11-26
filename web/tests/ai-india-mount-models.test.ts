/** Capability suite; original regression sections are tracked in scripts/test-maintenance/suite-migrations.json. */
import { describe, expect, it, vi, afterEach } from "vitest";
import { appendIndiaExtraVargas, planIndiaExtraVargas } from "../src/ai/indiaExtraVargaMount";
import oracle from "./fixtures/ai-india-mount-v3132-oracle.json";
import version from './fixtures/ai-india-germany-v315-snapshot-delta.json';
import { indiaMountClockFingerprint, indiaMountOptions } from "../src/ai/indiaMountSettings";
import { validateNatalMount } from "../src/ai/natalMountValidation";
import { sourceSignature } from "../src/ai/sourceIdentity";
import { buildIndiaSnapshotTextGuarded, indiaMountSourceNote } from "../src/ai/original/eastern";
import { buildJyotishSnapshotLines } from "../src/ai/original/eastern/indiaSnapshot";
import { buildAstroSnapshotContent } from "../src/ai/original/astro/astroAiSnapshot";
import { indiaReferenceSnapshotFields } from "../src/ai/indiaTablesMount";

describe('印度 AI 行运判读', () => {
  it('只标实际遮蔽者，交点只列 SAV，保留零分和大运联动', () => {
    const unblockedBad = { planet: 'Sun', planetLabel: '太阳', house: 2, good: false, effective: false, vedhaBy: null, av: { savBindu: 30, bavBindu: 0 } };
    const blockedGood = { planet: 'Mars', planetLabel: '火星', house: 6, good: true, effective: false, vedhaBy: 'Saturn' };
    const nodes = [{ planet: 'North Node', planetLabel: '罗睺', house: 8, good: false, effective: false, av: { savBindu: 28, bavBindu: null } },
      { planet: 'South Node', planetLabel: '计都', house: 2, good: false, effective: false, av: { savBindu: 0 } }];
    const lines = buildJyotishSnapshotLines({ jyotish: { gochara: {
      available: true, fromMoon: [unblockedBad, blockedGood, ...nodes], fromLagna: [unblockedBad], fromSun: [unblockedBad, blockedGood],
      dashaLink: { mahaLord: { label: '太阳' }, transitFromMoon: unblockedBad,
        antarLord: { label: '火星' }, antarTransitFromMoon: { ...blockedGood, vedhaBy: 'North Node' } },
    } } }) as Record<string, string[]>;
    const moon = lines['行运 Gochara（从月·八分点）'];
    expect(moon.find(line => line.includes('太阳'))).toContain('| 凶 | SAV30/BAV0 |');
    expect(moon.find(line => line.includes('火星'))).toContain('吉(被土星Vedha遮)');
    expect(moon.find(line => line.includes('罗睺'))).toContain('| 凶 | SAV28 |');
    expect(moon.find(line => line.includes('计都'))).toContain('| 凶 | SAV0 |');
    expect(lines['行运 Gochara（从命）'].join('\n')).not.toContain('Vedha');
    expect(lines['行运 Gochara（从日）'].join('\n')).toContain('吉位(被土星Vedha遮)');
    expect(lines['过运×大运联动'].join('\n')).toContain('大运主：太阳（从月第2宫·凶位）');
    expect(lines['过运×大运联动'].join('\n')).toContain('中运主：火星（从月第6宫·吉位·被罗睺Vedha遮）');
  });
});

describe("ai-india-extra-varga", () => {
const params = { ...oracle.params, date: '1990-01-01', lat: 39.9, lon: 116.4,
  indiaNodeType: 'mean', chartnum: 1, indiaExtraVargas: [9, 7], dashaVariants: { rasiAntarSplit: 'equal' } };
const fields: Record<string, any> = Object.fromEntries(Object.entries(oracle.params).map(([key, value]) => [key, { value }]));
fields.date = { value: { format: (fmt: string) => fmt === 'YYYY/MM/DD' ? oracle.params.date : oracle.params.date.replace(/\//g, '-') } };
fields.time = { value: { format: () => oracle.params.time } };

describe('印度自动挂载附加分盘', () => {
  it('选盘按星阙值域、去重、上限后剔除主盘', () => {
    expect(planIndiaExtraVargas(1, '9，7,9 1 5 10 12 16')).toEqual([9, 7, 10, 12]);
    expect(planIndiaExtraVargas(9, [9, 7, 10, 12, 16])).toEqual([7, 10, 12]);
    expect(planIndiaExtraVargas(1, [0, -3, NaN, 'x', null])).toEqual([]);
    expect(planIndiaExtraVargas(1, {})).toEqual([]);
  });

  it('缺省或只选主盘时不计算，原主盘正文逐字保留', async () => {
    const calculate = vi.fn();
    expect(await appendIndiaExtraVargas('原正文', { ...params, indiaExtraVargas: [] }, fields, calculate)).toBe('原正文');
    expect(await appendIndiaExtraVargas('原正文', { ...params, chartnum: 9, indiaExtraVargas: [9] }, fields, calculate)).toBe('原正文');
    expect(calculate).not.toHaveBeenCalled();
  });

  it('逐张独立计算并按选中顺序输出星阙简表与标题', async () => {
    const requests: Record<string, any>[] = [];
    const calculate = vi.fn(async (input: Record<string, any>) => {
      requests.push(input);
      return { result: oracle.results[String(input.chartnum) as '9' | '7'] };
    });
    const text = await appendIndiaExtraVargas('主盘正文', params, fields, calculate);
    expect(text).toBe(`主盘正文\n\n${oracle.expected.extra}`);
    expect(requests.map(item => item.chartnum)).toEqual([9, 7]);
    for (const request of requests) {
      expect(request).toMatchObject({ date: params.date, time: params.time, zone: params.zone, lat: params.lat, lon: params.lon,
        indiaHsys: params.indiaHsys, indiaAyanamsa: params.indiaAyanamsa, indiaNodeType: params.indiaNodeType,
        dashaVariants: params.dashaVariants });
    }
  });

  it('附加结果时刻、口径或完整性不匹配时拒绝当作当前分盘', async () => {
    for (const [path, value] of [
      ['chartnum', 7], ['birth', '1992-01-01 12:00:00'], ['ayanamsa', 'raman'], ['nodeType', 'true'],
    ] as const) {
      const result = structuredClone(oracle.results['9']);
      (result.params as any)[path] = value;
      await expect(appendIndiaExtraVargas('主盘', { ...params, indiaExtraVargas: [9] }, fields, async () => ({ result }))).rejects.toThrow();
    }
    const incomplete = structuredClone(oracle.results['9']);
    incomplete.chart.houses = [];
    await expect(appendIndiaExtraVargas('主盘', { ...params, indiaExtraVargas: [9] }, fields, async () => ({ result: incomplete }))).rejects.toThrow();
  });

  it('取消后不继续计算或返回部分附加盘', async () => {
    const controller = new AbortController();
    const calculate = vi.fn(async () => { controller.abort(); return { result: oracle.results['9'] }; });
    await expect(appendIndiaExtraVargas('主盘', params, fields, calculate, controller.signal)).rejects.toThrow('取消');
    expect(calculate).toHaveBeenCalledTimes(1);
  });
});
});

describe("ai-india-mount-settings", () => {
const backendOptions = [
  'transitDate', 'tajakaYear', 'dashaSystem', 'dashaSeed', 'sthiraStart', 'dashaYearLength', 'annualChartType',
  'dashaVariants', 'varshaLat', 'varshaLon', 'vargaVariant', 'karakaScheme', 'yuddhaCriterion', 'tripataki',
  'prashnaTime', 'prashnaNumber', 'prashnaMatter', 'prashnaSchools', 'prashnaCuspMode', 'prashnaPrimaryHouse',
];
const project = (object: Record<string, any>) => Object.fromEntries(backendOptions.filter(key => Object.hasOwn(object, key)).map(key => [key, object[key]]));
const optionVectors: Array<{
  id: string;
  values: Record<string, unknown>;
  overrides?: Record<string, unknown>;
  expected: Record<string, unknown>;
}> = oracle.optionVectors;

describe('印度挂载参数与星阙无头起盘一致', () => {
  it.each(optionVectors)('$id：映射、缺省和显式值优先级', (vector) => {
    const { transitDate: _date, tajakaYear: _year, ...base } = oracle.params;
    const input = { ...base, ...vector.values, ...(vector.overrides || {}) };
    const actual = indiaMountOptions(input, new Date(oracle.clock));
    expect(project(actual)).toEqual(project(vector.expected));
  });

  it('未指定行运日和年盘年份时取命盘时区的当日及当年', () => {
    const now = new Date('2026-12-31T20:00:00Z');
    expect(indiaMountOptions({ zone: '+08:00' }, now)).toMatchObject({ transitDate: '2027/01/01', tajakaYear: 2027 });
    expect(indiaMountOptions({ zone: '-05:00' }, now)).toMatchObject({ transitDate: '2026/12/31', tajakaYear: 2026 });
    expect(indiaMountOptions({ zone: '+08:00', indiaTransitDate: '2000/01/02', indiaTajakaYear: 2001 }, now))
      .toMatchObject({ transitDate: '2000/01/02', tajakaYear: 2001 });
  });

  it('挂载分盘显式 indiaChartnum 高于通用盘号，真实 D9 回包可校验而 D1 被拒绝', () => {
    const input = { ...oracle.params, date: '1990-01-01', lat: 39.9, lon: 116.4, indiaNodeType: 'mean',
      chartnum: 1, indiaChartnum: 9, indiaExtraVargas: [9, 7] };
    const params = indiaMountOptions(input, new Date(oracle.clock));
    expect(params.chartnum).toBe(9);
    expect(params.indiaExtraVargas).toEqual([9, 7]);
    expect(() => validateNatalMount(oracle.results['9'], params, 'india')).not.toThrow();
    expect(() => validateNatalMount(oracle.results['1'], params, 'india')).toThrow('分盘');
    expect(indiaMountOptions({ zone: '+08:00', indiaChartnum: 0 }, new Date(oracle.clock)).chartnum).toBe(1);
  });

  it('仅供前端展示的大运体系仍保留给正文格式器', () => {
    const params = indiaMountOptions({ zone: '+08:00', dashaSystem: 'akkg', dashaVariants: { rasiAntarSplit: 'equal' } }, new Date(oracle.clock));
    expect(params.dashaSystem).toBeUndefined();
    expect(params.indiaDashaSystem).toBe('akkg');
    expect(params.indiaDashaVariants).toEqual({ rasiAntarSplit: 'equal' });
  });

  it('不让源盘嵌套 options 在后端重新展开时复活已省略的默认值', () => {
    const params = indiaMountOptions({ zone: '+08:00', indiaDashaSystem: 'akkg', indiaDashaSeed: 'moon',
      options: { dashaSystem: 'yogini', dashaSeed: 'lagna', dashaYearLength: 360, otherSetting: 3 } }, new Date(oracle.clock));
    expect(params.dashaSystem).toBeUndefined();
    expect(params.dashaSeed).toBeUndefined();
    expect(params.options).toEqual({ otherSetting: 3 });
  });

  it('源盘设置变更及时间推进都能使缓存身份变化', () => {
    const source = { params: { date: '1990-01-01' }, settings: { india: { indiaChartnum: 1, indiaExtraVargas: [9] } } };
    const changed = { ...source, settings: { india: { indiaChartnum: 1, indiaExtraVargas: [7] } } };
    expect(sourceSignature(source)).not.toBe(sourceSignature(changed));
    for (const key of ['indiachart', 'vedic', 'nakshatra', 'dasha']) {
      expect(indiaMountClockFingerprint([key], 59_999)).toBe(0);
      expect(indiaMountClockFingerprint([key], 60_000)).toBe(1);
    }
    expect(indiaMountClockFingerprint(['astrochart'], 60_000)).toBeNull();
  });
});
});

describe("ai-india-reference-mount", () => {
const params = oracle.params;
const fields: Record<string, any> = Object.fromEntries(Object.entries(params).map(([key, value]) => [key, { value }]));
fields.date = { value: { format: (fmt: string) => fmt === 'YYYY/MM/DD' ? params.date : params.date.replace(/\//g, '-') } };
fields.time = { value: { format: () => params.time } };

function section(text: string, title: string): string {
  const lines = text.split('\n');
  const begin = lines.indexOf(`[${title}]`);
  if (begin < 0) return '';
  let end = begin + 1;
  while (end < lines.length && !/^\[.+\]$/.test(lines[end]!)) end++;
  return lines.slice(begin, end).join('\n').trim();
}

afterEach(() => vi.useRealTimers());

describe('印度自动挂载：星阙真实回包和正文金标', () => {
  const chart = oracle.results['1'];

  it('参考正文重复通用口径，附注单独标明实际印度盘设置', () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date(oracle.clock));
    const body = buildIndiaSnapshotTextGuarded(chart, fields, 1, true);
    for (const title of ['星盘信息', '信息']) {
      let expected = section(oracle.expected.main, title);
      if (title === '星盘信息') expected = expected
        .replace('\n| 点位 | 位置 | 逆行 |', '\n\n| 点位 | 位置 | 逆行 |')
        .replace('\n经度：', '\n\n经度：');
      expect(section(body, title)).toBe(expected);
    }
    expect(section(body, '起盘信息')).toBe(section(oracle.expected.main, '起盘信息'));
    expect(indiaMountSourceNote(fields)).toContain('恒星黄道·Lahiri / Chitrapaksha，整宫制 Whole Sign');
    expect(indiaMountSourceNote(fields)).toContain('西占');
    expect(section(buildIndiaSnapshotTextGuarded(chart, fields, 1), '信息'))
      .toContain('恒星黄道·Lahiri / Chitrapaksha，整宫制 Whole Sign');
  });

  it('通用栏和印度口径独立跟随各自的字段设置', () => {
    const alternate = { ...fields, hsys: { value: 1 }, zodiacal: { value: 0 },
      indiaAyanamsa: { value: 'raman' }, indiaHsys: { value: 1 } };
    const body = buildIndiaSnapshotTextGuarded(chart, alternate, 1, true);
    expect(section(body, '信息')).toBe(section(buildAstroSnapshotContent(chart, alternate), '信息'));
    expect(indiaMountSourceNote(alternate)).not.toBe(indiaMountSourceNote(fields));
    expect(section(body, '起盘信息')).toContain(indiaMountSourceNote(alternate).split('：')[1]!.split('。')[0]);
  });

  it('参考通用栏读取源档黄道与宫制，不读取印度重算强制值', () => {
    const indiaParams = { ...params, hsys: 0, zodiacal: 1 };
    for (const [source, expected] of [
      [{ params: {} }, '回归黄道，Alcabitus'],
      [{ params: { hsys: 0, zodiacal: 1 } }, '恒星黄道，整宫制'],
      [{ params: { hsys: 1, zodiacal: 0 }, settings: { india: { hsys: 0, zodiacal: 1 } } }, '恒星黄道，整宫制'],
    ] as const) {
      const actualFields = indiaReferenceSnapshotFields(indiaParams, source);
      const body = buildIndiaSnapshotTextGuarded(chart, actualFields, 1, true);
      for (const title of ['星盘信息', '信息']) expect(section(body, title)).toContain(expected);
      expect(indiaMountSourceNote(actualFields)).toContain('恒星黄道·Lahiri / Chitrapaksha，整宫制 Whole Sign');
    }
  });

  it.each(['起盘信息', '星盘信息', '信息', '相位', '行星', '希腊点', '可能性', '大运Dasha'])('主盘 %s 与星阙逐字一致', (title) => {
    vi.useFakeTimers(); vi.setSystemTime(new Date(oracle.clock));
    const actual = buildIndiaSnapshotTextGuarded(chart, fields, 1);
    // The reference repeats a generic western label in these two sections.
    // Our existing correction reports the actual India settings instead.
    let reference = section(oracle.expected.main, title).replace(
      '恒星黄道，整宫制', '恒星黄道·Lahiri / Chitrapaksha，整宫制 Whole Sign');
    // The 3.14 reference keeps the house table, point table and prose apart;
    // the recorded 3.13.2 response predates those two separators.
    if (title === '星盘信息') reference = reference
      .replace('\n| 点位 | 位置 | 逆行 |', '\n\n| 点位 | 位置 | 逆行 |')
      .replace('\n经度：', '\n\n经度：');
    expect(section(actual, title)).toBe(reference);
  });

  it('真实回包中所有印度专属章节与星阙逐字一致', () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date(oracle.clock));
    const actual = buildIndiaSnapshotTextGuarded(chart, fields, 1);
    const titles = Array.from(oracle.expected.main.matchAll(/^\[(.+)\]$/gm), (match) => match[1]!).slice(8);
    const updated: Record<string, string> = version.india;
    expect(titles).toEqual(expect.arrayContaining(Object.keys(updated)));
    for (const title of titles) {
      expect(section(actual, title), title).toBe(updated[title] ?? section(oracle.expected.main, title));
    }
  });

  it('回包声明子模块计算失败时保留原版未能计算说明', () => {
    const partial = structuredClone(chart);
    (partial.jyotish as any).partialErrors = ['kp.deep', 'muhurta.panchaka', 'dasha.yogini', 'unlisted'];
    const actual = buildIndiaSnapshotTextGuarded(partial, fields, 1);
    expect(section(actual, '未能计算')).toBe('[未能计算]\n以下各段本次未能计算(不是没有,而是没算出来):KP 深化(六级细分 / 宫头次主星 / 当令星 / 意义者)、Panchaka 五忌、大运·yogini、unlisted');
  });

  it.each([
    ['比例切分', undefined, oracle.expected.mainChara],
    ['等分切分', { rasiAntarSplit: 'equal' }, oracle.expected.mainCharaEqual],
  ])('Chara 中运完整表与星阙一致：%s', (_name, variants, expected) => {
    vi.useFakeTimers(); vi.setSystemTime(new Date(oracle.clock));
    const chartFields = { ...fields, indiaDashaSystem: { value: 'chara' },
      ...(variants ? { indiaDashaVariants: { value: variants } } : {}) };
    const actual = buildIndiaSnapshotTextGuarded(chart, chartFields, 1);
    expect(section(actual, '大运Dasha')).toBe(section(expected, '大运Dasha'));
  });
});
});
