import { describe, expect, it, vi } from 'vitest';
import { applyGuolaoNodeMode } from '../src/renderers/qizheng/qizhengFullChart';
import { buildGuolaoMountSnapshot, buildGuolaoReferenceMount } from '../src/ai/guolaoMountSnapshot';
import { prepareSingleTechniqueResults } from '../src/ai/pairComputation';
import oracle from './fixtures/ai-guolao-mount-v313-oracle.json';
import calculatedChart from './fixtures/ai-guolao-full-chart-synthetic.json';
import weakSolidOracle from './fixtures/ai-guolao-weak-solid-v3132-oracle.json';
import mastersOracle from './fixtures/ai-guolao-masters-v3132-oracle.json';

// The oracle was captured by running the reference V2 snapshot builder with
// a synthetic full chart and explicit settings. The local node identities
// are adapted to its displayed input before the builder applies its mode.
const params = {
  date: '1990-07-15', time: '12:00:00', zone: '+08:00', lat: '39n54', lon: '116e24',
  latitude: 39.9, longitude: 116.4, hsys: 0, zodiacal: 0, doubingSu28: 2,
  guolaoLifeMode: 'asc', guolaoNodeMode: 'north_ketu', guolaoBodyMode: 'taiyin',
  trueSolarTime: 'true', guolaoNodeType: 'mean', guolaoLilithType: 'mean',
  planetaryHourMethod: 'sunrise', after23NewDay: 1, lateZiHourUseNextDay: 1,
};
const pillarKeys = ['year', 'month', 'day', 'time'] as const;
type MutablePillar = { ganzi: string; stem?: { cell: string }; branch?: { cell: string } };
type MutableBazi = Partial<Record<(typeof pillarKeys)[number], MutablePillar>>;
type MutableInput = Omit<typeof oracle.result, 'chart' | 'params'> & {
  params: typeof oracle.result.params & { hsys: number };
  chart: Omit<typeof oracle.result.chart, 'nongli'> & { nongli: { bazi?: MutableBazi } };
  nongli?: { bazi: MutableBazi };
};
const input = (): MutableInput => applyGuolaoNodeMode({
  ...structuredClone(oracle.result),
  params: { ...oracle.result.params, hsys: 0 },
}, 'north_ketu');
function section(text: string, name: string): string {
  const from = text.indexOf(`[${name}]`);
  if (from < 0) return '';
  const rest = text.slice(from);
  const end = rest.slice(1).search(/\n\[[^\]]+\]/);
  return (end < 0 ? rest : rest.slice(0, end + 1)).trim();
}

describe('果老自动挂载 · 参考端正文', () => {
  it('参考格式的宫宿、星曜动态与相位匹配独立采集的原版正文', () => {
    const raw = { ...structuredClone(oracle.result), params: { ...oracle.result.params, hsys: 0 } };
    const reference = buildGuolaoReferenceMount(raw, params);
    for (const title of ['七政四余宫位与二十八宿星曜', '星曜庙旺与星点动态（殿垣庙旺乐喜怒 · 顺逆留伏迟速）', '相位']) {
      expect(section(reference.content, title), title).toBe(section(oracle.full, title));
    }
    expect(section(reference.content, '流年流曜')).toContain('未取数');
    expect(reference.sourceNote).not.toContain('[流年流曜]');
    const coordinates = buildGuolaoReferenceMount(raw, { ...params, referenceLon: 116.4, referenceLat: 39.9 });
    expect(section(coordinates.content, '起盘信息')).toContain('经纬度：116.4 39.9');
  });

  it('附注使用排盘实际四柱来源的 text 字段而非依赖单一 ganzi 形状', () => {
    const chart: any = structuredClone(calculatedChart);
    const values = ['甲子', '乙丑', '丙寅', '丁卯'];
    for (const [index, key] of pillarKeys.entries()) chart.chart.nongli.bazi[key] = { text: values[index] };
    const reference = buildGuolaoReferenceMount(chart, params);
    expect(reference.content).not.toContain('四柱：');
    expect(reference.sourceNote).toContain(`四柱：${values.join(' ')}`);
  });
  it.each(['north_ketu', 'north_rahu'])('参考正文与实际盘分别保留 %s 的交点归属和流年', mode => {
    const raw = structuredClone(calculatedChart);
    const actualParams = { ...params, guolaoNodeMode: mode };
    const civil = { date: '2026-11-15', time: '08:00:10' };
    const transit = structuredClone(raw);
    transit.params.birth = `${civil.date} ${civil.time}`;
    transit.chart.nongli.bazi.year.ganzi = '丙午';
    transit.chart.nongli.bazi.year.stem.cell = '丙';
    transit.chart.nongli.bazi.year.branch.cell = '午';
    const actual = buildGuolaoMountSnapshot(raw, actualParams, { result: transit, civil });
    const reference = buildGuolaoReferenceMount(raw, actualParams, { result: transit, civil });
    const opposite = buildGuolaoMountSnapshot(raw, { ...actualParams,
      guolaoNodeMode: mode === 'north_ketu' ? 'north_rahu' : 'north_ketu' }, { result: transit, civil });
    const heading = '星曜庙旺与星点动态（殿垣庙旺乐喜怒 · 顺逆留伏迟速）';
    expect(section(reference.content, heading)).toBe(section(opposite, heading));
    const actualNodes = section(actual, heading).split('\n').filter(line => /^\| (计|罗) \|/.test(line));
    expect(actualNodes).toHaveLength(2);
    for (const line of actualNodes) expect(reference.sourceNote).toContain(line);
    expect(reference.content).not.toContain('[星曜位置]');
    expect(reference.content).not.toContain('[覆盖说明]');
    const basis = '基准时刻：2026-11-15 08:00:10（+08:00，本盘时区当前时刻）';
    expect(section(reference.content, '流年流曜')).toBe(section(actual, '流年流曜').replace(basis + '\n', ''));
    expect(section(reference.content, '限法实算')).toBe(section(actual, '限法实算').replace(basis + '\n', ''));
    expect(section(reference.content, '流年流曜')).toContain('流年干支：丙午');
    expect(reference.sourceNote).toContain(section(actual, '星曜位置'));
    expect(reference.sourceNote).toContain(basis);
    expect(reference.sourceNote).not.toContain('[流年流曜]');
    expect(section(reference.content, '本命化曜')).toContain('本命年柱：庚午');
  });
  it('命身宿主与三主化曜逐字符合 Java 和参考前端，覆盖仪制与派别设置', () => {
    for (const item of mastersOracle.cases) {
      const result: any = structuredClone(calculatedChart);
      result.params.birth = `1990-07-15 ${item.params.time}`;
      result.params.guolaoLifeMode = item.params.guolaoLifeMode;
      result.chart.displayCoord = item.coord;
      result.chart.nongli.bazi.year.ganzi = item.yearPole;
      for (const [id, coords] of Object.entries(item.positions)) {
        const object = result.chart.objects.find((entry: any) => entry.id === id);
        [object.lon, object.ra] = coords;
      }
      const text = buildGuolaoMountSnapshot(result, { ...params, time: item.params.time,
        guolaoLifeMode: item.params.guolaoLifeMode, guolaoBodyMode: item.params.guolaoBodyMode,
        lifeMasterMode: item.masterMode });
      for (const line of item.anchorLines) expect(text, item.id).toContain(line);
      expect(section(text, '三主与化曜'), item.id).toBe(`[三主与化曜]\n${item.masterSection}`);
    }
  });
  it('三主按参考事实层优先读取年柱 ganzi；年柱无效时明确缺失', () => {
    const chart = input();
    chart.chart.nongli.bazi!.year = { ganzi: '甲子', stem: { cell: '庚' }, branch: { cell: '午' } };
    let text = section(buildGuolaoMountSnapshot(chart, params), '三主与化曜');
    expect(text).toContain('生年化曜(A诀)：火');
    chart.chart.nongli.bazi!.year = { ganzi: '甲丑' };
    text = section(buildGuolaoMountSnapshot(chart, params), '三主与化曜');
    expect(text).toContain('命宫配干与生年化曜：未取数');
    expect(text).not.toContain('生年化曜(A诀)：');
  });
  it('按合成盘和参考端同口径输出宫宿、动态、大限和相位', () => {
    const actual = buildGuolaoMountSnapshot(input(), params);
    // input() 已将合成 fixture 的罗计身份预换位；宫宿表需使用原始物理南北交点。
    const raw = applyGuolaoNodeMode(input(), 'north_ketu');
    expect(section(buildGuolaoMountSnapshot(raw, params), '七政四余宫位与二十八宿星曜'))
      .toBe(section(oracle.full, '七政四余宫位与二十八宿星曜'));
    for (const name of [
      '星曜庙旺与星点动态（殿垣庙旺乐喜怒 · 顺逆留伏迟速）',
      // 神煞已切换到参考端优先使用的 Moira 规则和十二长生；
      // 由 ai-guolao-yearstars-reference 的 Java 源金标覆盖。
      '大限',
    ]) expect(section(actual, name), name).toBe(section(oracle.full, name));
    // 参考夹具中北交称罗；用相同物理交点身份比较相位而非复用预换位的输入。
    expect(section(buildGuolaoMountSnapshot(raw, { ...params, guolaoNodeMode: 'north_rahu' }), '相位'))
      .toBe(section(oracle.full, '相位'));
    expect(actual).toContain('宿度制：回归今宿；身宫法：太阴落宫(果老)');
    expect(actual).toContain('命主取法：宫主；行运法：古度限度法');
    expect(actual).toContain('时间基准：钟表时');
  });

  it('赤仪快照在宿度之后如实说明上升取法，缺东点时标明回落', () => {
    const result: any = structuredClone(calculatedChart);
    result.chart.displayCoord = 'equatorial';
    const asc = result.chart.objects.find((object: any) => object.id === 'Asc');
    delete asc.eastPointLon;
    const info = (mode: string) => section(buildGuolaoMountSnapshot(result, { ...params, guolaoAscRaMode: mode }), '起盘信息');
    const marker = '宿度制：回归今宿；身宫法：太阴落宫(果老)\n';
    const after = '\n命主取法：宫主；行运法：古度限度法';
    expect(info('improved')).toContain(`${marker}上升取法：改进(上升点真赤经,与行星、宫头同一坐标)${after}`);
    expect(info('classic')).toContain(`${marker}上升取法：经典(东点黄经,旧版口径);本盘未带东点黄经,实际按真赤经${after}`);
    asc.eastPointLon = 42;
    expect(info('classic')).toContain(`${marker}上升取法：经典(东点黄经,旧版口径)${after}`);
    result.chart.displayCoord = 'ecliptic';
    expect(info('classic')).not.toContain('上升取法：');
  });

  it('按 Java 原生规则与参考快照逐字生成十二宫虚实，覆盖六十甲子和十二命宫', () => {
    for (const item of weakSolidOracle.cases) {
      const result = input();
      const bazi = result.chart.nongli.bazi!;
      for (const [index, key] of pillarKeys.entries()) bazi[key]!.ganzi = item.pillars[index];
      const asc = result.chart.objects.find((object: { id: string }) => object.id === 'Asc')!;
      // 测试星盘的仪制使用黄经；赤经故意保持另一宫，确保按仪制选择命宫。
      asc.lon = item.lifeSign * 30 + 1;
      asc.ra = ((item.lifeSign + 5) % 12) * 30 + 1;
      result.chart.displayCoord = 'ecliptic';
      expect(section(buildGuolaoMountSnapshot(result, params), '虚实'), item.id).toBe(`[虚实]\n${item.section}`);
    }
  });

  it('四柱不完整或干支无效时明确标示虚实未取数', () => {
    const incomplete = input();
    delete incomplete.chart.nongli.bazi!.day;
    expect(section(buildGuolaoMountSnapshot(incomplete, params), '虚实')).toContain('未取数');
    const invalid = input();
    invalid.chart.nongli.bazi!.day!.ganzi = '甲丑';
    expect(section(buildGuolaoMountSnapshot(invalid, params), '虚实')).toContain('未取数');
  });

  it('按所选命度和赤仪赤经确定虚实的命宫', () => {
    const item = weakSolidOracle.cases[17];
    const result = input();
    for (const [index, key] of pillarKeys.entries()) result.chart.nongli.bazi![key]!.ganzi = item.pillars[index];
    const asc = result.chart.objects.find((object: { id: string }) => object.id === 'Asc')!;
    asc.lon = ((item.lifeSign + 5) % 12) * 30 + 1;
    const life = { ...asc, id: 'LifeMasterDeg74', ra: item.lifeSign * 30 + 1 };
    result.chart.objects.push(life);
    result.chart.displayCoord = 'equatorial';
    result.params.guolaoLifeMode = 'yumao';
    expect(section(buildGuolaoMountSnapshot(result, { ...params, guolaoLifeMode: 'yumao' }), '虚实'))
      .toBe(`[虚实]\n${item.section}`);
  });

  it('遵循盘内四柱优先与根节点兜底，并按真实干支单元格取值', () => {
    const item = weakSolidOracle.cases[22];
    const result = input();
    const bazi = result.chart.nongli.bazi!;
    for (const [index, key] of pillarKeys.entries()) {
      bazi[key] = { ganzi: '甲子', stem: { cell: item.pillars[index][0] }, branch: { cell: item.pillars[index][1] } };
    }
    const asc = result.chart.objects.find((object: { id: string }) => object.id === 'Asc')!;
    asc.lon = item.lifeSign * 30 + 1;
    result.chart.displayCoord = 'ecliptic';
    expect(section(buildGuolaoMountSnapshot(result, params), '虚实')).toBe(`[虚实]\n${item.section}`);
    result.nongli = { bazi };
    delete result.chart.nongli.bazi;
    expect(section(buildGuolaoMountSnapshot(result, params), '虚实')).toBe(`[虚实]\n${item.section}`);
    result.chart.nongli.bazi = { year: bazi.year };
    expect(section(buildGuolaoMountSnapshot(result, params), '虚实')).toContain('未取数');
  });

  it('同一来源的实际计算结果可经自动挂载接线生成上下文', async () => {
    const source = { id: 'synthetic-guolao', kind: 'astrology', params: {
      date: params.date, time: params.time, zone: params.zone, latitude: params.latitude,
      longitude: params.longitude, gender: 1, doubingSu28: 2, guolaoLifeMode: 'asc',
    } };
    const calculate = vi.fn(async () => ({ result: calculatedChart }));
    const result = await prepareSingleTechniqueResults(source, ['qizheng'], { calculate });
    expect(calculate).toHaveBeenCalledWith('guolao-full', expect.objectContaining({
      hsys: 0, doubingSu28: 2, guolaoLifeMode: 'asc',
    }), undefined);
    expect(result.self.qizheng?.status).toBe('ready');
    expect(result.self.qizheng?.content).toContain('[七政四余宫位与二十八宿星曜]');
    expect(result.self.qizheng?.content).toContain('[虚实]\n| 宫位 | 虚实 | 虚柱 | 实柱 |');
    expect(result.self.qizheng?.content).not.toContain('[覆盖说明]');
    expect(result.self.qizheng?.sourceNote).toContain('[星曜位置]');
  });

  it('宫位和宿界不完整或计算选项不相同时拒绝挂载', () => {
    const incomplete = input();
    incomplete.chart.houses.pop();
    expect(() => buildGuolaoMountSnapshot(incomplete, params)).toThrow(/十二宫/);
    const withoutStars = input();
    withoutStars.chart.fixedStarSu28.pop();
    expect(() => buildGuolaoMountSnapshot(withoutStars, params)).toThrow(/二十八宿/);
    const wrongMode = input();
    wrongMode.params.doubingSu28 = 0;
    expect(() => buildGuolaoMountSnapshot(wrongMode, params)).toThrow(/计算设置/);
    const wrongHouseSystem = input();
    wrongHouseSystem.params.hsys = 1;
    expect(() => buildGuolaoMountSnapshot(wrongHouseSystem, params)).toThrow(/计算设置/);
  });

  it('改罗计取法后星曜正文与相位使用同一换位结果', () => {
    const ketu = buildGuolaoMountSnapshot(input(), params);
    const rahu = buildGuolaoMountSnapshot(input(), { ...params, guolaoNodeMode: 'north_rahu' });
    expect(ketu).toContain('罗计：北计南罗');
    expect(rahu).toContain('罗计：北罗南计');
    expect(section(ketu, '七政四余宫位与二十八宿星曜')).toBe(section(rahu, '七政四余宫位与二十八宿星曜'));
    expect(section(ketu, '星曜庙旺与星点动态（殿垣庙旺乐喜怒 · 顺逆留伏迟速）'))
      .not.toBe(section(rahu, '星曜庙旺与星点动态（殿垣庙旺乐喜怒 · 顺逆留伏迟速）'));
    expect(section(ketu, '相位')).not.toBe(section(rahu, '相位'));
  });

  it('不同罗计口径只改变罗计归属，不颠倒宫宿表中的真实南北交点', () => {
    const raw = structuredClone(calculatedChart);
    const ketu = buildGuolaoMountSnapshot(raw, { ...params, guolaoNodeMode: 'north_ketu' });
    const rahu = buildGuolaoMountSnapshot(raw, { ...params, guolaoNodeMode: 'north_rahu' });
    for (const text of [ketu, rahu]) {
      const houses = section(text, '七政四余宫位与二十八宿星曜');
      expect(houses).toMatch(/\| 牛 \|[^|]*北交/);
      expect(houses).toMatch(/\| 鬼 \|[^|]*南交/);
    }
    const dignity = (text: string) => section(text, '星曜庙旺与星点动态（殿垣庙旺乐喜怒 · 顺逆留伏迟速）');
    expect(dignity(ketu)).toContain('| 计 | 子 |');
    expect(dignity(ketu)).toContain('| 罗 | 午 |');
    expect(dignity(rahu)).toContain('| 罗 | 子 |');
    expect(dignity(rahu)).toContain('| 计 | 午 |');
  });

  it('两种罗计口径下相位表的南北交名称始终对应真实交点', () => {
    const raw = structuredClone(calculatedChart);
    for (const [id, degree] of [['Sun', 0], ['North Node', 120], ['South Node', 300]] as const) {
      const point = raw.chart.objects.find(item => item.id === id)!;
      point.lon = degree;
      point.ra = degree;
    }
    for (const guolaoNodeMode of ['north_ketu', 'north_rahu']) {
      const aspects = section(buildGuolaoMountSnapshot(raw, { ...params, guolaoNodeMode }), '相位');
      expect(aspects, guolaoNodeMode).toMatch(/\| 日 \| 合 120° \| 北交 \|/);
      expect(aspects, guolaoNodeMode).toMatch(/\| 日 \| 半合 60° \| 南交 \|/);
    }
  });
});
