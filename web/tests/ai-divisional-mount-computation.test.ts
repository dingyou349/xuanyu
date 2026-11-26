import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { computeDivisionalMount, divisionalSettingsFingerprint } from '../src/ai/divisionalMountComputation';
import { __resetClassicalGlobalsCacheForTest } from '../src/renderers/astroClassical/classicalChartGlobals';

const cases: any[] = JSON.parse(readFileSync(path.resolve(process.cwd(), 'tests/fixtures/ai-divisional-mount-v313-oracle.json'), 'utf8')).cases;
afterEach(() => { localStorage.clear(); __resetClassicalGlobalsCacheForTest(); });
function setup(item: any) {
  const source = { params: { ...item.params }, settings: {} };
  const chart = structuredClone(item.chart);
  const positions = ['Sun','Moon','Mercury','Venus','Mars','Jupiter','Saturn','Uranus','Neptune','Pluto','Pars Fortuna','Asc','MC'].map(id =>
    ({ id, lon: chart.chart.objects.find((row: any) => row.id === id).lon }));
  const invoke = vi.fn(async (_endpoint?: string, _payload?: any): Promise<any> => ({ chart, positions }));
  const calculate = vi.fn(async (_request?: any): Promise<any> => ({ result: { params: { ...item.chart.params, birth: item.params.date.replace(/\//g, '-') + ' ' + item.params.time.slice(0, 5) + ':00' }, chart: { nongli: structuredClone(item.chart.chart.nongli) } } }));
  return { source, invoke, calculate };
}
describe('十三/十二分盘的独立挂载', () => {
  it.each(cases)('$id 用对应真实派生盘构造参考全文', async item => {
    const { source, invoke, calculate } = setup(item);
    expect(await computeDivisionalMount(source, source.params, item.method === 'chart13' ? 'hellenastro' : 'dwadasamsa', { invoke, calculate })).toBe(item.expected);
    expect(invoke).toHaveBeenCalledWith('astro_predictive_native', expect.objectContaining({ method: item.method,
      params: expect.objectContaining({ strongRecption: item.params.strongRecption, lat: item.params.lat, lon: item.params.lon, doubingSu28: 0 }) }));
    expect(calculate.mock.calls[0]![0].params.time).toBe(item.params.time.slice(0, 5) + ':00');
  });
  it('拒绝缺宫位、错来源和本命伪装成派生盘', async () => {
    const item = cases[0];
    for (const mutate of [
      (result: any) => result.chart.chart.houses.pop(),
      (result: any) => { result.chart.params.birth = '2001-01-01 12:34:56'; },
      (result: any) => { result.chart.params.lon = '120e00'; },
      (result: any) => { delete result.positions; },
      (result: any) => { delete result.chart.declParallel; },
      (result: any) => { result.chart.chart.houses[0].lon = null; },
      (result: any) => { result.chart.chart.houses[0].lon += 30; },
      (result: any) => { delete result.chart.chart.isDiurnal; },
      (result: any) => { result.chart.chart.objects.find((row: any) => row.id === 'Sun').lon = null; result.positions.find((row: any) => row.id === 'Sun').lon = null; },
      (result: any) => { result.chart.chart.objects.find((row: any) => row.id === 'Sun').sign = 'Libra'; },
      (result: any) => { result.chart.chart.objects.push({ ...result.chart.chart.objects.find((row: any) => row.id === 'Sun') }); },
      (result: any) => { result.positions = result.positions.filter((row: any) => row.id !== 'Neptune'); },
      (result: any) => { delete result.chart.aspects.normalAsp; },
      (result: any) => { delete result.chart.receptions.normal; },
      (result: any) => { delete result.chart.surround; },
    ]) {
      const { source, invoke, calculate } = setup(item);
      const value = await invoke(); mutate(value);
      invoke.mockResolvedValue(value);
      expect(await computeDivisionalMount(source, source.params, 'hellenastro', { invoke, calculate }).then(() => false, () => true)).toBe(true);
    }
  });
  it('不把缺省的回包宫制或黄道误认成零值', async () => {
    for (const key of ['hsys', 'zodiacal']) {
      const { source, invoke, calculate } = setup(cases.find(item => item.id === 'leap-day-india-chart12'));
      const result = await invoke(); delete result.chart.params[key]; invoke.mockResolvedValue(result);
      await expect(computeDivisionalMount(source, source.params, 'dwadasamsa', { invoke, calculate })).rejects.toThrow();
    }
  });
  it('缺少农历、不支持的接纳值或自定义界表时明确失败', async () => {
    const item = cases[0], { source, invoke, calculate } = setup(item);
    calculate.mockResolvedValueOnce({ result: { params: {}, chart: {} } });
    await expect(computeDivisionalMount(source, source.params, 'hellenastro', { invoke, calculate })).rejects.toThrow();
    await expect(computeDivisionalMount(source, { ...source.params, strongRecption: 3 }, 'hellenastro', { invoke, calculate })).rejects.toThrow();
    await expect(computeDivisionalMount(source, { ...source.params, termsVariant: 4 }, 'hellenastro', { invoke, calculate })).rejects.toThrow();
    await expect(computeDivisionalMount(source, { ...source.params, termsVariant: 4, customTermsDay: Array.from({ length: 12 }, () => []) }, 'hellenastro', { invoke, calculate })).rejects.toThrow();
  });
  it('自定义界表使用有效的本机表；表变更使缓存指纹失效', async () => {
    const { source, invoke, calculate } = setup(cases[0]);
    const row = ['Sun', 'Moon', 'Mercury', 'Venus', 'Mars'].map(star => [star, 6]);
    const table = { day: Array.from({ length: 12 }, () => row), night: null };
    const first = divisionalSettingsFingerprint(['hellenastro']);
    localStorage.setItem('horosa.astro.customTerms.v1', JSON.stringify(table));
    expect(divisionalSettingsFingerprint(['hellenastro'])).not.toEqual(first);
    await computeDivisionalMount(source, { ...source.params, termsVariant: 4 }, 'hellenastro', { invoke, calculate });
    expect(invoke).toHaveBeenCalledWith('astro_predictive_native', expect.objectContaining({ params: expect.objectContaining({ termsVariant: 4, customTermsDay: table.day }) }));
  });
  it('农历回包也必须来自同一个出生时间、地点与黄道设置', async () => {
    for (const mutate of [
      (value: any) => { value.result.params.birth = '2000-01-01 12:35:00'; },
      (value: any) => { value.result.params.zone = '+09:00'; },
      (value: any) => { value.result.params.lat = '27n04'; },
      (value: any) => { value.result.params.zodiacal = 'Sidereal'; },
      (value: any) => { delete value.result.chart.nongli.birth; },
    ]) {
      const { source, invoke, calculate } = setup(cases[0]);
      const natal = await calculate(); mutate(natal); calculate.mockResolvedValue(natal);
      await expect(computeDivisionalMount(source, source.params, 'dwadasamsa', { invoke, calculate })).rejects.toThrow();
    }
  });
  it('使用来源对应的宫制与黄道，兼容已存后端古典参数别名', async () => {
    const { source, invoke, calculate } = setup(cases[0]);
    const params = { ...source.params, hsys: 3, zodiacal: 1, siderealAyanamsa: 'lahiri', starOrb: 1.5 };
    const result = await invoke();
    Object.assign(result.chart.params, { hsys: 3, zodiacal: 'Sidereal', siderealAyanamsa: 'lahiri' });
    invoke.mockResolvedValue(result);
    const natal = await calculate();
    Object.assign(natal.result.params, { hsys: 3, zodiacal: 'Sidereal', siderealAyanamsa: 'lahiri' });
    calculate.mockResolvedValue(natal);
    await computeDivisionalMount(source, params, 'hellenastro', { invoke, calculate });
    expect(invoke).toHaveBeenLastCalledWith('astro_predictive_native', expect.objectContaining({
      params: expect.objectContaining({ hsys: 3, zodiacal: 1, siderealAyanamsa: 'lahiri', starOrb: 1.5 }),
    }));
  });
  it('十进制坐标按参考端的度分口径转换，不因超过半分而提前进位', async () => {
    const { source, invoke, calculate } = setup(cases[0]);
    const params = { ...source.params, lat: 39.91, lon: 116.41 };
    const result = await invoke();
    Object.assign(result.chart.params, { lat: '39n54', lon: '116e24' });
    invoke.mockResolvedValue(result);
    const natal = await calculate();
    Object.assign(natal.result.params, { lat: '39n54', lon: '116e24' });
    calculate.mockResolvedValue(natal);
    await expect(computeDivisionalMount(source, params, 'hellenastro', { invoke, calculate })).resolves.toContain('经度：116e24， 纬度：39n54');
    expect(invoke).toHaveBeenLastCalledWith('astro_predictive_native', expect.objectContaining({ params: expect.objectContaining({ lat: '39n54', lon: '116e24' }) }));
  });
  it('整分十进制坐标沿用档案原值，采用参考行星时默认口径', async () => {
    const { source, invoke, calculate } = setup(cases[0]);
    const params = { ...source.params, lat: 30, lon: 120 };
    const archived = { ...source, params };
    Object.assign((await invoke()).chart.params, { lat: '30n00', lon: '120e00' });
    const natal = await calculate();
    Object.assign(natal.result.params, { lat: '30n00', lon: '120e00' });
    calculate.mockResolvedValue(natal);

    await expect(computeDivisionalMount(archived, params, 'hellenastro', { invoke, calculate })).resolves.toContain('经度：120， 纬度：30');
    expect(invoke).toHaveBeenLastCalledWith('astro_predictive_native', expect.objectContaining({
      params: expect.objectContaining({ lat: '30n00', lon: '120e00', doubingSu28: 0 }),
    }));
  });
  it.each(['hellenastro', 'dwadasamsa'] as const)('%s 按档案中的明确十进制经纬值计算', async key => {
    const { source, invoke, calculate } = setup(cases.find(item => item.method === (key === 'hellenastro' ? 'chart13' : 'chart12')));
    const coordinates = { lat: '39.913777', lon: '116.413311' };
    const archived = { ...source, params: { ...source.params, ...coordinates } };
    const params = { ...source.params, lat: Number(coordinates.lat), lon: Number(coordinates.lon) };
    Object.assign((await invoke()).chart.params, coordinates);
    const natal = await calculate();
    Object.assign(natal.result.params, coordinates);
    calculate.mockResolvedValue(natal);

    await expect(computeDivisionalMount(archived, params, key, { invoke, calculate })).resolves.toContain('经度：116.413311， 纬度：39.913777');
    expect(invoke.mock.calls.at(-1)![1].params).toMatchObject(coordinates);
    expect(calculate.mock.calls.at(-1)![0]).toMatchObject({ params: coordinates, preserveCoordinates: true });
  });
  it('公元前年份兼容正数加 ad=-1，与回包的负号年份一致', async () => {
    const { source, invoke, calculate } = setup(cases[0]);
    const params = { ...source.params, date: '0300/04/09', time: '12:34:56', ad: -1 };
    const result = await invoke();
    result.chart.params.birth = '-0300-04-09 12:34:56'; result.chart.params.ad = -1;
    invoke.mockResolvedValue(result);
    const natal = await calculate();
    natal.result.params.birth = '-0300-04-09 12:34:00'; natal.result.params.ad = -1;
    natal.result.chart.nongli.birth = '-0300-04-09 12:28:00';
    calculate.mockResolvedValue(natal);
    await expect(computeDivisionalMount(source, params, 'dwadasamsa', { invoke, calculate })).resolves.toContain('[宫位宫头]');
  });
  it('缺省日界从全局取值；全局快照配置变化会改变缓存指纹', async () => {
    const { source, invoke, calculate } = setup(cases[0]);
    delete source.params.after23NewDay; delete source.params.lateZiHourUseNextDay;
    const first = divisionalSettingsFingerprint(['hellenastro']);
    localStorage.setItem('globalSetup', JSON.stringify({ dayBoundary: 'after24', lateZiHourMode: 'today', showOnlyRulExaltReception: 1 }));
    localStorage.setItem('horosa.lifespan.method', 'dorotheus');
    const changed = divisionalSettingsFingerprint(['hellenastro']);
    expect(changed).not.toEqual(first);
    expect(divisionalSettingsFingerprint(['natal'])).toBeNull();
    await computeDivisionalMount(source, source.params, 'hellenastro', { invoke, calculate });
    expect(invoke).toHaveBeenCalledWith('astro_predictive_native', expect.objectContaining({ params: expect.objectContaining({ after23NewDay: 0, lateZiHourUseNextDay: 0 }) }));
  });
  it('取消后不发请求，计算中取消后不返回迟到结果', async () => {
    const { source, invoke, calculate } = setup(cases[0]);
    const stopped = new AbortController(); stopped.abort();
    await expect(computeDivisionalMount(source, source.params, 'hellenastro', { invoke, calculate, signal: stopped.signal })).rejects.toThrow('取消');
    expect(invoke).not.toHaveBeenCalled(); expect(calculate).not.toHaveBeenCalled();
    const pending = new AbortController();
    const task = computeDivisionalMount(source, source.params, 'hellenastro', { invoke, calculate, signal: pending.signal });
    pending.abort();
    await expect(task).rejects.toThrow('取消');
  });
});
