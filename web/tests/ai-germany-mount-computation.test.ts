import { readFileSync } from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { computeGermanyMount, germanySettingsFingerprint, germanyUsesExternalPartner, setGermanyMountTimeOptions } from '../src/ai/germanyMountComputation';
import { invokeUniversalBackendRpc } from '../src/platform/tauriBridge';
import { __resetClassicalGlobalsCacheForTest, setClassicalChartGlobal } from '../src/renderers/astroClassical/classicalChartGlobals';
import { saveUranianDisplay } from '../src/ai/original/astro/UranianDialStyle';
import { buildHamburgLines } from '../src/ai/original/astro/germanySnapshot';
import { referenceGermanyMountSnapshot } from './helpers/referenceGermanyMountSnapshot';

vi.mock('../src/platform/tauriBridge', async load => ({ ...await load<typeof import('../src/platform/tauriBridge')>(), invokeUniversalBackendRpc: vi.fn() }));

const cases: any[] = JSON.parse(readFileSync(path.resolve(process.cwd(), 'tests/fixtures/ai-germany-mount-v313-oracle.json'), 'utf8')).cases;
const degrees = (value: string) => {
  const m = /^(\d+)([nsew])(\d+)(?::(\d+(?:\.\d+)?))?$/.exec(value)!;
  return (Number(m[1]) + Number(m[3]) / 60 + Number(m[4] || 0) / 3600) * (/[sw]/.test(m[2]) ? -1 : 1);
};
function setup(item: any) {
  if (item.stored) localStorage.setItem('horosa.uranian.dial.v1', JSON.stringify(item.stored));
  const params = { ...item.params, date: item.params.date.replace(/\//g, '-'), lat: degrees(item.params.lat), lon: degrees(item.params.lon), gender: 1 };
  const source = { id: item.id, params: { ...params, lat: item.params.lat, lon: item.params.lon }, settings: { germany: { ...item.options } } };
  const midpoint = structuredClone(item.midpoint);
  // Local backend map order is nondeterministic; the reference emits a stable target order.
  midpoint.aspects = Object.fromEntries(Object.entries(midpoint.aspects).reverse());
  const calculate = vi.fn(async (request: any) => request.kind === 'astrology'
    ? { params: item.params, result: structuredClone(item.chart) }
    : { params: item.params, result: midpoint });
  return { params, source, calculate };
}

beforeEach(() => { localStorage.clear(); __resetClassicalGlobalsCacheForTest(); vi.mocked(invokeUniversalBackendRpc).mockReset(); });

describe('量化盘按当前命盘无头重算', () => {
  it.each(cases.filter((item: any) => !item.partner))('$id 的完整正文与参考一致', async (item: any) => {
    const { source, params, calculate } = setup(item);
    const actual = await computeGermanyMount(source, params, { calculate });
    expect(actual).toBe(referenceGermanyMountSnapshot(item.id, item.expected));
    expect(calculate).toHaveBeenCalledWith(expect.objectContaining({ kind: 'astrology', fullAstrology: true, chartDefaults: 'derived' }));
    expect(calculate).toHaveBeenCalledWith(expect.objectContaining({ kind: 'germany', fullGermany: true,
      params: expect.objectContaining({ school: item.disp.school, frames: item.disp.showHouseFrames !== false,
        declination: item.disp.showDeclination !== false }) }));
  });


  it('按挂载时刻另外起行运盘，沿用本命位置、时区、流派与所选盘基', async () => {
    const item = cases.find(row => row.id === 'cosmo');
    const { source, params, calculate } = setup(item);
    const before = germanySettingsFingerprint(source, ['germany']);
    Object.assign(source.settings.germany, { transitAt: '2026-11-20T10:00', dialBase: 45 });
    expect(germanySettingsFingerprint(source, ['germany'])).not.toBe(before);
    const point = item.chart.chart.objects.find((row: { id: string }) => row.id === 'Sun');
    const natalCalculate = calculate.getMockImplementation()!;
    calculate.mockImplementation(async request => {
      if (request.params.date !== '2026/11/20') return natalCalculate(request);
      if (request.kind === 'germany') return { params: request.params, result: { tnp: [] } };
      return { params: request.params, result: {
        params: { ...item.chart.params, birth: '2026-11-20 10:00:00' },
        chart: { objects: [{ id: 'Mars', lon: point.lon }] },
      } };
    });
    const text = await computeGermanyMount(source, params, { calculate });
    expect(text).toContain('[行运接触]');
    expect(text).toContain('盘基 45°');
    expect(text).toContain('行运 火星 → 本命 太阳(差 0.00°)');
    expect(calculate.mock.calls.filter(([request]) => request.params.date === '2026/11/20').map(([request]) => request)).toEqual([
      expect.objectContaining({ kind: 'astrology', params: expect.objectContaining({
        time: '10:00:00', zone: item.params.zone, lat: item.params.lat, lon: item.params.lon,
      }) }),
      expect.objectContaining({ kind: 'germany', params: expect.objectContaining({
        time: '10:00:00', zone: item.params.zone, school: 'cosmo',
      }) }),
    ]);
  });

  it('图形星历共用逐日取数和折叠设置，超长区间截到起点后第 366 天', async () => {
    const item = cases.find(row => row.id === 'cosmo');
    const { source, params, calculate } = setup(item);
    const rpc = vi.mocked(invokeUniversalBackendRpc);
    const before = await computeGermanyMount(source, params, { calculate });
    expect(rpc).not.toHaveBeenCalled();
    localStorage.setItem('horosa.uranian.gephem.v1', JSON.stringify({ base: 22.5, includeMoon: true }));
    Object.assign(source.settings.germany, { ephemStart: '2026-01-01', ephemEnd: '2028/01/01', dialBase: 11.25 });
    const sun = item.chart.chart.objects.find((row: { id: string }) => row.id === 'Sun').lon;
    rpc.mockResolvedValue({ ResultCode: 0, Result: { dailyPositions: [
      { date: '2026/01/01', positions: { Saturn: { lon: sun + 1 } } },
      { date: '2026/01/02', positions: { Saturn: { lon: sun - 1 } } },
    ] } });
    const text = await computeGermanyMount(source, params, { calculate });
    expect(text.split('\n\n[图形星历]')[0]).toBe(before);
    expect(text).toContain('2026-01-01 至 2027-01-02(超过 366 天,已截到起点后 366 天);盘基 22.5°;行运 月亮 太阳');
    expect(text).toContain('  2026-01-02 行运 土星 0° 本命 太阳(逆行)');
    expect(rpc).toHaveBeenCalledWith('astroextra/ephemeris', expect.objectContaining({
      date: item.params.date, time: item.params.time, zone: item.params.zone, lat: item.params.lat, lon: item.params.lon,
      startDate: '2026/01/01', endDate: '2027/01/02', startTime: '00:00:00', endTime: '00:00:00',
      includeTransits: false, planets: ['Moon', 'Sun', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Pluto'],
    }));
    const fingerprint = germanySettingsFingerprint(source, ['germany']);
    localStorage.setItem('horosa.uranian.gephem.v1', JSON.stringify({ base: 45, includeMoon: true }));
    expect(germanySettingsFingerprint(source, ['germany'])).not.toBe(fingerprint);
    delete source.settings.germany.dialBase;
    expect(await computeGermanyMount(source, params, { calculate })).toContain(';盘基 90°;');
  });

  it('仅完整合法的图形星历区间取数，临时区间不进入档案任务', async () => {
    const item = cases.find(row => row.id === 'cosmo');
    const { source, params, calculate } = setup(item);
    source.id = 'germany-graphic-archive-isolation';
    const rpc = vi.mocked(invokeUniversalBackendRpc);
    const expected = referenceGermanyMountSnapshot(item.id, item.expected);
    for (const [ephemStart, ephemEnd] of [['2026-01-01', ''], ['2026-01-02', '2026-01-01'], ['1582-10-10', '1582-10-15']]) {
      setGermanyMountTimeOptions(source, { ephemStart, ephemEnd });
      await expect(computeGermanyMount(source, params, { calculate })).resolves.toBe(expected);
    }
    setGermanyMountTimeOptions(source, { ephemStart: '2026-01-01', ephemEnd: '2026-01-02' });
    await expect(computeGermanyMount(source, params, { calculate, archiveOnly: true })).resolves.toBe(expected);
    expect(rpc).not.toHaveBeenCalled();
    rpc.mockResolvedValueOnce({ ResultCode: 0, Result: { dailyPositions: [] } });
    await expect(computeGermanyMount(source, params, { calculate })).resolves.toBe(expected);
    expect(rpc).toHaveBeenCalledTimes(1);
  });

  it('太阳弧差值优先列到期且去除重复行与恒对冲的南北交', () => {
    const points = [
      { id: 'Sun', lon: 10 }, { id: 'Moon', lon: 40 },
      { id: 'North Node', lon: 0 }, { id: 'South Node', lon: 180 },
    ];
    const lines = buildHamburgLines({ school: 'classic', showDiffList: true, diffTargetAge: 30, saKey: 'oneDeg', dialBase: 45 }, points, {}, 1, null);
    const from = lines.findIndex((line: string) => line.startsWith('差值表'));
    expect(lines[from]).toContain('1°/年·45°盘');
    expect(lines[from + 1]).toBe('  太阳∠月亮 弧30.00° → 30.0岁 ★到期');
    expect(lines.join('\n')).not.toContain('北交∠南交');
    const directions = lines.slice(from + 1).filter((line: string) => line.includes('→'));
    expect(new Set(directions).size).toBe(directions.length);
  });

  it('选中命盘库叠盘对象时，组合盘和戴维森完整正文与参考一致', async () => {
    const item = cases.find((row: any) => row.id === 'composite-davison');
    const { source, params } = setup(item);
    const partner = { recordType: 'chart', name: item.partner.name, chart: { kind: 'astrology', params: item.partner } };
    const loadPartner = vi.fn(async (id: string) => id === 'partner' ? partner : undefined);
    const calculate = vi.fn(async (request: any) => {
      const isPartner = request.params.date === item.partner.date;
      if (request.kind === 'astrology') return { result: structuredClone(isPartner ? item.partnerChart : item.chart) };
      const result = structuredClone(isPartner ? item.partnerMidpoint : item.midpoint);
      result.aspects = Object.fromEntries(Object.entries(result.aspects).reverse());
      return { result };
    });
    const actual = await computeGermanyMount(source, params, { calculate, loadPartner } as any);
    expect(actual).toBe(referenceGermanyMountSnapshot(item.id, item.expected));
    expect(actual).toContain('[组合盘]');
    expect(actual).toContain('[戴维森盘]');
    expect(loadPartner).toHaveBeenCalledWith('partner');
    expect(calculate).toHaveBeenCalledWith(expect.objectContaining({ kind: 'germany',
      params: expect.objectContaining({ davison: expect.objectContaining({ date: item.partner.date, lat: item.partner.lat, lon: item.partner.lon }) }) }));
  });

  it('开启关系盘但叠盘档案缺失时明确失败', async () => {
    const item = cases.find((row: any) => row.id === 'composite-davison');
    const { source, params, calculate } = setup(item);
    await expect(computeGermanyMount(source, params, { calculate, loadPartner: async () => undefined } as any)).rejects.toThrow(/叠盘/);
  });

  it('仅挂载所选档案时不读取其他命盘与当前校时事件', async () => {
    const { source, params, calculate } = setup(cases[0]);
    saveUranianDisplay({ showComposite: true, showDavison: true, synastryPeople: ['lib:other'],
      rectifyEvents: [{ date: '2020-05-04', type: 'other', label: '待校时的其他事件' }] });
    const loadPartner = vi.fn().mockRejectedValue(new Error('不应读取其他档案'));
    const text = await computeGermanyMount(source, params, { calculate, loadPartner, archiveOnly: true });
    expect(text).toContain('[中点]');
    expect(text).not.toMatch(/\[组合盘\]|\[戴维森盘\]|待校时的其他事件/);
    expect(loadPartner).not.toHaveBeenCalled();
    expect(calculate).toHaveBeenCalledTimes(2);
  });

  it('拒绝其他出生时刻的本命盘', async () => {
    const { source, params, calculate } = setup(cases[0]);
    calculate.mockImplementation(async (request: any) => request.kind === 'astrology'
    ? { params: cases[0].params, result: { ...structuredClone(cases[0].chart), params: { ...cases[0].chart.params, birth: '2001-01-01 12:34:56' } } }
      : { params: cases[0].params, result: structuredClone(cases[0].midpoint) });
    await expect(computeGermanyMount(source, params, { calculate })).rejects.toThrow(/时间/);
  });

  it('兼容旧命盘岁差字段，并校验返回口径', async () => {
    const { source, params, calculate } = setup(cases[0]);
    source.params.zodiacal = 1;
    source.params.siderealAyanamsa = '';
    source.params.ayanamsa = 'raman';
    calculate.mockImplementation(async (request: any) => request.kind === 'astrology'
      ? { params: cases[0].params, result: { ...structuredClone(cases[0].chart),
        params: { ...cases[0].chart.params, zodiacal: 1, siderealAyanamsa: 'raman' } } }
      : { params: cases[0].params, result: structuredClone(cases[0].midpoint) });
    await computeGermanyMount(source, params, { calculate });
    expect(calculate.mock.calls[0]![0].params.siderealAyanamsa).toBe('raman');
  });

  it('保留档案中明确记载的经纬秒并核对返回坐标', async () => {
    const item = cases.find((row: any) => row.id === 'coordinate-seconds');
    const { source, params, calculate } = setup(item);
    const actual = await computeGermanyMount(source, params, { calculate });
    expect(actual).toBe(referenceGermanyMountSnapshot(item.id, item.expected));
    expect(calculate.mock.calls[0]![0].params).toMatchObject({ lat: '26n04:35', lon: '119e18:55' });
  });

  it('返回坐标相差一秒时拒绝使用该盘', async () => {
    const item = cases.find((row: any) => row.id === 'coordinate-seconds');
    const { source, params, calculate } = setup(item);
    calculate.mockImplementation(async (request: any) => request.kind === 'astrology'
      ? { params: item.params, result: { ...structuredClone(item.chart), params: { ...item.chart.params, lat: '26n04:36' } } }
      : { params: item.params, result: structuredClone(item.midpoint) });
    await expect(computeGermanyMount(source, params, { calculate })).rejects.toThrow(/经纬度/);
  });

  it('拒绝超出经纬度边界及分秒溢出，同时接受精确边界', async () => {
    const item = cases[0];
    for (const [lat, lon, valid] of [
      ['90n00:00', '180e00:00', true], ['90s00:00', '180w00:00', true],
      ['90n00:01', '180e00:00', false], ['90s00:00', '180w00:01', false],
      ['26n60:00', '119e00:00', false], ['26n04:60', '119e00:00', false],
    ] as const) {
      const { source, params, calculate } = setup(item);
      source.params.lat = lat; source.params.lon = lon;
      params.lat = degrees(lat); params.lon = degrees(lon);
      calculate.mockImplementation(async (request: any) => request.kind === 'astrology'
        ? { params: item.params, result: { ...structuredClone(item.chart),
          params: { ...item.chart.params, lat, lon } } }
        : { params: item.params, result: structuredClone(item.midpoint) });
      if (valid) await expect(computeGermanyMount(source, params, { calculate })).resolves.toContain('[中点]');
      else await expect(computeGermanyMount(source, params, { calculate })).rejects.toThrow(/经纬度/);
    }
  });

  it('数值经纬度按参考先取整秒再输出整分，不能推断为显式秒', async () => {
    const item = cases[0];
    const { source, params, calculate } = setup(item);
    source.params.lat = 26 + 4 / 60 + 35 / 3600; source.params.lon = 119 + 18 / 60 + 55 / 3600;
    params.lat = source.params.lat; params.lon = source.params.lon;
    calculate.mockImplementation(async (request: any) => request.kind === 'astrology'
      ? { params: item.params, result: { ...structuredClone(item.chart), params: { ...item.chart.params, lat: '26n04', lon: '119e18' } } }
      : { params: item.params, result: structuredClone(item.midpoint) });
    await expect(computeGermanyMount(source, params, { calculate })).resolves.toContain('经纬度：119e18 26n04');
    expect(calculate.mock.calls[0]![0].params).toMatchObject({ lat: '26n04', lon: '119e18' });
  });

  it('十进制档案坐标与已回显的整分坐标一致时保留原字段', async () => {
    const { source, params, calculate } = setup(cases.find(item => item.id === 'cosmo'));
    source.params.lat = 30;
    source.params.lon = 120;

    await expect(computeGermanyMount(source, params, { calculate })).resolves.toContain('经纬度：120 30');
    expect(calculate.mock.calls[0]![0].params).toMatchObject({ lat: '30n00', lon: '120e00' });
  });

  it('本命及中点采用档案中的明确十进制经纬值', async () => {
    const item = cases[0];
    const { source, params, calculate } = setup(item);
    const coordinates = { lat: '39.913777', lon: '116.413311' };
    Object.assign(source.params, coordinates);
    Object.assign(params, { lat: Number(coordinates.lat), lon: Number(coordinates.lon) });
    const chart = { ...item.chart, params: { ...item.chart.params, ...coordinates } };
    calculate.mockImplementation(async request => ({ params: item.params, result: request.kind === 'astrology' ? chart : item.midpoint }));

    await expect(computeGermanyMount(source, params, { calculate })).resolves.toContain('经纬度：116.413311 39.913777');
    expect(calculate.mock.calls.map(([request]) => request)).toEqual([
      expect.objectContaining({ kind: 'astrology', params: expect.objectContaining(coordinates), preserveCoordinates: true }),
      expect.objectContaining({ kind: 'germany', params: expect.objectContaining(coordinates), preserveCoordinates: true }),
    ]);
  });

  it.each([
    [39.91, 116.41, '39n54', '116e24'],
    [-26 - 4 / 60 - 59.6 / 3600, -119 - 59 / 60 - 59.6 / 3600, '26s05', '120w00'],
  ])('数值坐标 %s/%s 采用参考罗盘口径', async (lat, lon, expectedLat, expectedLon) => {
    const item = cases[0];
    const { source, params, calculate } = setup(item);
    source.params.lat = params.lat = lat; source.params.lon = params.lon = lon;
    calculate.mockImplementation(async (request: any) => request.kind === 'astrology'
      ? { params: item.params, result: { ...structuredClone(item.chart), params: { ...item.chart.params, lat: expectedLat, lon: expectedLon } } }
      : { params: item.params, result: structuredClone(item.midpoint) });
    await computeGermanyMount(source, params, { calculate });
    expect(calculate.mock.calls[0]![0].params).toMatchObject({ lat: expectedLat, lon: expectedLon });
  });

  it('所选坐标中点缺失时不输出貌似完整的快照', async () => {
    const item = cases.find((row: any) => row.id === 'right-ascension');
    const { source, params, calculate } = setup(item);
    calculate.mockImplementation(async (request: any) => {
      if (request.kind === 'astrology') return { params: item.params, result: structuredClone(item.chart) };
      const result = structuredClone(item.midpoint); delete result.coordMidpoints;
      return { params: item.params, result };
    });
    await expect(computeGermanyMount(source, params, { calculate })).rejects.toThrow(/坐标/);
  });

  it('本盘未指定时继承全局古典请求口径，显式随盘值优先', async () => {
    const { source, params, calculate } = setup(cases[0]);
    setClassicalChartGlobal('westNodeType', 'true');
    await computeGermanyMount(source, params, { calculate });
    expect(calculate.mock.calls[0]![0].params.westNodeType).toBe('true');
    calculate.mockClear();
    source.settings.germany.westNodeType = 'mean';
    await computeGermanyMount(source, params, { calculate });
    expect(calculate.mock.calls[0]![0].params).not.toHaveProperty('westNodeType');
  });

  it('量化显示及有效全局古典设置变化时更新指纹，并尊重随盘覆盖', () => {
    const { source } = setup(cases[0]);
    expect(germanySettingsFingerprint(source, ['bazi'])).toBeNull();
    const initial = germanySettingsFingerprint(source, ['germany']);
    saveUranianDisplay({ formula: 'Sun+Moon-Mars' });
    const afterFormula = germanySettingsFingerprint(source, ['germany']);
    expect(afterFormula).not.toBe(initial);
    setClassicalChartGlobal('westNodeType', 'true');
    expect(germanySettingsFingerprint(source, ['germany'])).not.toBe(afterFormula);
    source.settings.germany.westNodeType = 'mean';
    const overridden = germanySettingsFingerprint(source, ['germany']);
    setClassicalChartGlobal('westNodeType', 'mean');
    expect(germanySettingsFingerprint(source, ['germany'])).toBe(overridden);
  });

  it('跨标签页或备份恢复直写显示仓后重新读取而非沿用旧缓存', () => {
    const { source } = setup(cases[0]);
    const initial = germanySettingsFingerprint(source, ['germany']);
    const key = 'horosa.uranian.dial.v1';
    localStorage.setItem(key, JSON.stringify({ mpCoord: 'ra' }));
    window.dispatchEvent(new StorageEvent('storage', { key, newValue: localStorage.getItem(key) }));
    expect(germanySettingsFingerprint(source, ['germany'])).not.toBe(initial);
  });

  it('随盘未存自定义界表时使用全局表并让更换表失效，随盘表优先', async () => {
    const { source, params, calculate } = setup(cases[0]);
    const row = [['saturn', 6], ['jupiter', 6], ['mars', 6], ['venus', 6], ['mercury', 6]];
    const day = Array.from({ length: 12 }, () => structuredClone(row));
    localStorage.setItem('horosa.astro.customTerms.v1', JSON.stringify({ day, night: null }));
    setClassicalChartGlobal('termsVariant', 4);
    const initial = germanySettingsFingerprint(source, ['germany']);
    await computeGermanyMount(source, params, { calculate });
    expect(calculate.mock.calls[0]![0].params).toMatchObject({ termsVariant: 4, customTermsDay: day });
    const changed = structuredClone(day); changed[0][0][1] = 7; changed[0][1][1] = 5;
    localStorage.setItem('horosa.astro.customTerms.v1', JSON.stringify({ day: changed, night: null }));
    expect(germanySettingsFingerprint(source, ['germany'])).not.toBe(initial);
    source.settings.germany.customTermsDay = day;
    const saved = germanySettingsFingerprint(source, ['germany']);
    localStorage.setItem('horosa.astro.customTerms.v1', JSON.stringify({ day, night: null }));
    expect(germanySettingsFingerprint(source, ['germany'])).toBe(saved);
  });

  it('组合盘或戴维森读取可变档案，标记为不能使用仅随盘缓存', () => {
    const { source } = setup(cases[0]);
    expect(germanyUsesExternalPartner(source)).toBe(false);
    saveUranianDisplay({ showComposite: true, synastryPeople: ['lib:partner'] });
    expect(germanyUsesExternalPartner(source)).toBe(true);
    saveUranianDisplay({ showComposite: false, showDavison: true });
    expect(germanyUsesExternalPartner(source)).toBe(true);
  });
});
