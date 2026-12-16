import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AstroTrueSolarArcTransitPanel } from '../src/direction/AstroTrueSolarArcTransitPanel';

const native = vi.hoisted(() => ({ active: true, invoke: vi.fn() }));
vi.mock('../src/platform/tauriBridge', () => ({
  isTauri: () => native.active,
  invokeUniversalBackendRpc: native.invoke,
  calculateChartNative: vi.fn(),
}));

beforeEach(() => {
  native.active = true;
  native.invoke.mockReset();
});

describe('原版流年法三盘', () => {
  const natalChart = {
    kind: 'astrology',
    name: '本命',
    params: { date: '1990/01/01', time: '12:00:00', zone: '+08:00', lat: '31n14', lon: '121e28', hsys: 10 },
    result: {
      chart: {
        objects: [{ id: 'Moon', lon: 190.2, sign: '天秤', signlon: 10.2 }, { id: 'Asc', lon: 15, sign: '白羊', signlon: 15 }, { id: 'MC', lon: 280, sign: '摩羯', signlon: 10 }],
        houses: [{ id: 'House1', lon: 15 }, { id: 'House2', lon: 45 }],
      },
    },
  };
  const transitPayload = {
    target: { date: '2026-10-01', time: '12:00:00' },
    positions: [{ id: 'Sun', lon: 190.5, sign: '天秤', signlon: 10.5 }],
    aspectsToNatal: [{ a: 'Sun', b: 'Moon', aspect: 0, orb: 0.5 }],
    chart: { objects: [{ id: 'Sun', lon: 190.5, sign: '天秤', signlon: 10.5 }, { id: 'Asc', lon: 20, sign: '白羊', signlon: 20 }], houses: [{ id: 'House1', lon: 20 }, { id: 'House2', lon: 50 }] },
    natal: natalChart.result,
  };
  beforeEach(() => { native.invoke.mockResolvedValue(transitPayload); });

  it('渲染天象盘/原命盘/对比盘三视图，并对对比盘提供内外圈切换', async () => {
    render(<AstroTrueSolarArcTransitPanel chart={natalChart} chartParams={natalChart.params} method="transits" />);
    const transitTab = await screen.findByRole('tab', { name: '天象盘' });
    expect(transitTab.getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('tab', { name: '原命盘' })).toBeTruthy();
    const compareTab = screen.getByRole('tab', { name: '对比盘' });
    expect(screen.getByLabelText('流年天象盘')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: '原命盘' }));
    expect(screen.getByLabelText('流年原命盘')).toBeTruthy();
    fireEvent.click(compareTab);
    expect(screen.getByLabelText('流年对比盘')).toBeTruthy();
    const inverse = screen.getByLabelText('流年对比盘内外圈') as HTMLSelectElement;
    expect(inverse.value).toBe('natal-inner');
    fireEvent.change(inverse, { target: { value: 'transit-inner' } });
    expect(inverse.value).toBe('transit-inner');
    expect(screen.getByLabelText('流年对比盘')).toBeTruthy();
  });

  it('网页环境同样经 RPC 取真实行运并绘制三盘', async () => {
    native.active = false;
    render(<AstroTrueSolarArcTransitPanel chart={natalChart} chartParams={natalChart.params} method="transits" />);
    expect(await screen.findByLabelText('流年天象盘')).toBeTruthy();
    expect(screen.getByRole('tab', { name: '对比盘' })).toBeTruthy();
    expect(native.invoke).toHaveBeenCalledWith('astro_predictive_native', expect.objectContaining({ method: 'transits' }));
  });

  it('请求体带契约要求的 datetime（givenyear 读 params.datetime，缺则后端 InvalidInput）', async () => {
    render(<AstroTrueSolarArcTransitPanel chart={natalChart} chartParams={natalChart.params} method="transits" />);
    await screen.findByLabelText('流年天象盘');
    const [, payload] = native.invoke.mock.calls[0];
    const params = (payload as any).params;
    expect(typeof params.datetime).toBe('string');
    expect(params.datetime).toMatch(/^\d{4}[-/]\d{2}[-/]\d{2} \d{1,2}:\d{2}(:\d{2})?$/);
    expect(typeof params.targetDate).toBe('string');
    expect(params.asporb).toBeDefined();
  });

  it('太阳弧 age 模式同样换算 targetDate（web 契约只认 targetDate，不认 targetAge）', async () => {
    native.invoke.mockResolvedValue({ chart: { objects: [], houses: [] }, aspects: [] });
    render(<AstroTrueSolarArcTransitPanel chart={natalChart} chartParams={natalChart.params} method="solar_arc" />);
    await waitFor(() => expect(native.invoke).toHaveBeenCalled());
    const [, payload] = native.invoke.mock.calls[0];
    const params = (payload as any).params;
    expect(String(params.targetDate)).toMatch(/^\d{4}/);
    expect(params.asporb).toBeDefined();
  });

  it('原生未返回真实行运盘时同样不绘制三盘', async () => {
    native.invoke.mockResolvedValue({ target: { date: '2026-10-01', time: '12:00:00' }, positions: [], aspectsToNatal: [] });
    render(<AstroTrueSolarArcTransitPanel chart={natalChart} chartParams={natalChart.params} method="transits" />);
    await waitFor(() => expect(native.invoke).toHaveBeenCalled());
    expect(screen.queryByLabelText('流年天象盘')).toBeNull();
    expect(screen.queryByRole('tab', { name: '对比盘' })).toBeNull();
  });
});

describe('星运真实太阳弧和流年（金标新形状）', () => {
  const GOLDEN_IDS = ['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn',
    'Uranus', 'Neptune', 'Pluto', 'Chiron', 'North Node', 'South Node', 'Syzygy',
    'Pars Fortuna', 'Dark Moon', 'Purple Clouds', 'Pholus', 'Ceres', 'Pallas',
    'Juno', 'Vesta', 'Intp_Apog', 'Intp_Perg', 'MoonSun', 'SaturnMars',
    'JupiterVenus', 'Asc', 'Desc', 'MC', 'IC'];
  const GOLDEN_ARC = 37.388185635132686;
  const MOON_DIR_LON = 6.1768149161846395;
  const MOON_NATAL_LON = 328.7886292810519;
  const houses = Array.from({ length: 12 }, (_, i) => ({ id: `House${i + 1}`, lon: i * 30 + 10 }));
  const chart = { params: { date: '1990/01/01', time: '12:00:00', zone: '+08:00', lat: '39n54', lon: '116e24' }, result: { chart: { objects: [{ id: 'Sun', lon: 280, sign: 'Capricorn', signlon: 10 }] } } };
  const params = { date: '1990/01/01', time: '12:00:00', zone: '+08:00' };
  const goldenPoints = (rot: number) => GOLDEN_IDS.map((id, i) => ({ id, lon: ((i * 10.4 + rot) % 360 + 360) % 360, sign: 'Aries', signlon: ((i * 10.4 + rot) % 360 + 360) % 30 }));
  const solarArcPayload = (over: Record<string, any> = {}) => ({
    date: '2026-10-02 12:00:00',
    chart: { objects: [{ id: 'Sun', lon: (280 + GOLDEN_ARC) % 360, sign: 'Aquarius', signlon: (280 + GOLDEN_ARC) % 30 }, { id: 'Moon', lon: MOON_DIR_LON, sign: 'Aries', signlon: MOON_DIR_LON }], aspects: [{ directId: 'Moon', objects: [{ natalId: 'Sun', aspect: 60, delta: 0.42 }] }] },
    natalChart: { chart: { hsys: 'Whole Sign', isDiurnal: true, houses, objects: [{ id: 'Sun', lon: 280, sign: 'Capricorn', signlon: 10 }, { id: 'Moon', lon: MOON_NATAL_LON, sign: 'Pisces', signlon: MOON_NATAL_LON - 300 }] } },
    lots: [{ id: 'Pars Spirit', lon: 12.345678, house: 'House11' }],
    ...over,
  });
  beforeEach(() => { native.invoke.mockResolvedValue(solarArcPayload()); });

  it('太阳弧由 chart.objects 与本命同 id 点的黄经差中位数算出，并真实联动年龄与本命基准', async () => {
    render(<AstroTrueSolarArcTransitPanel chart={chart} chartParams={params} method="solar_arc" />);
    expect(await screen.findByText(/真实次限太阳弧/)).toBeTruthy();
    expect(screen.getByText(/真实次限太阳弧/).textContent).toContain('37.38819');
    expect(screen.getAllByText(/37.38819°/).length).toBeGreaterThan(0);
    expect(screen.getByText(/由 2 个同 id 点黄经差取中位数/)).toBeTruthy();
    expect(screen.getByText(/极差 0.000000°/)).toBeTruthy();
    expect(screen.getByText(/2026-10-02 12:00:00/)).toBeTruthy();
    expect(screen.getByRole('table', { name: '瑞士星历真实太阳弧或流年结果' })).toBeTruthy();
    fireEvent.change(screen.getByLabelText('太阳弧目标年龄'), { target: { value: '45' } });
    await waitFor(() => expect(native.invoke).toHaveBeenCalledWith('astro_predictive_native', {
      method: 'solar_arc', params: expect.objectContaining({ targetAge: 45, zone: '+08:00', date: '1990/01/01' }),
    }));
  });

  it('31 项星体、12 宫双圈，弧角随回包黄经变化（非硬编码）', async () => {
    native.invoke.mockResolvedValue(solarArcPayload({ chart: { objects: goldenPoints(GOLDEN_ARC), aspects: [] }, natalChart: { chart: { objects: goldenPoints(0), houses } } }));
    render(<AstroTrueSolarArcTransitPanel chart={chart} chartParams={params} method="solar_arc" />);
    expect(await screen.findByRole('img', { name: /内圈太阳弧，外圈本命/ })).toBeTruthy();
    expect(screen.getAllByRole('row').length).toBeGreaterThan(31);
    expect(screen.getByText('日月中点')).toBeTruthy();
    expect(screen.getByText('下降')).toBeTruthy();
    expect(screen.getByText(/真实次限太阳弧/).textContent).toContain('37.38819');
    expect(screen.getByText(/内圈宫头 = 本命 houses 按同一太阳弧角/)).toBeTruthy();
    native.invoke.mockResolvedValue(solarArcPayload({ chart: { objects: goldenPoints(GOLDEN_ARC + 10), aspects: [] }, natalChart: { chart: { objects: goldenPoints(0), houses } } }));
    fireEvent.change(screen.getByLabelText('太阳弧目标定位方式'), { target: { value: 'date' } });
    fireEvent.change(screen.getByLabelText('太阳弧目标日期'), { target: { value: '2026-10-15' } });
    fireEvent.change(screen.getByLabelText('太阳弧目标时间'), { target: { value: '15:20:30' } });
    fireEvent.change(screen.getByLabelText('太阳弧目标时区'), { target: { value: '+11:00' } });
    fireEvent.click(screen.getByLabelText('太阳弧交点逆向旋转'));
    await waitFor(() => expect(screen.getByText(/真实次限太阳弧/).textContent).toContain('47.38819'));
    expect(screen.getAllByText(/47.38819°/).length).toBeGreaterThan(0);
    await waitFor(() => expect(native.invoke).toHaveBeenCalledWith('astro_predictive_native', {
      method: 'solar_arc', params: expect.objectContaining({ targetDate: '2026-10-15', targetTime: '15:20:30', dirZone: '+11:00', nodeRetrograde: true, zone: '+08:00' }),
    }));
  });

  it('33 个阿拉伯点用回包 lots 真实黄经；回包无本命黄经时不显示该列也不填 0', async () => {
    const allLots = Array.from({ length: 33 }, (_, i) => ({ id: i === 0 ? 'Pars Spirit' : `Pars Lot ${i}`, lon: (i * 9.5 + 25.123456) % 360, house: 'House1' }));
    native.invoke.mockResolvedValue(solarArcPayload({ chart: { objects: goldenPoints(25), aspects: [] }, natalChart: { chart: { objects: goldenPoints(0), houses } }, lots: allLots }));
    render(<AstroTrueSolarArcTransitPanel chart={chart} chartParams={params} method="solar_arc" />);
    const svg = await screen.findByRole('img', { name: /内圈太阳弧，外圈本命/ });
    expect(svg.querySelectorAll('[data-body]')).toHaveLength(62);
    expect(svg.querySelector('[data-chart="太阳弧"][data-body="MoonSun"]')?.getAttribute('data-longitude')).toBe(((24 * 10.4 + 25) % 360).toFixed(6));
    fireEvent.click(screen.getByRole('checkbox', { name: '太阳弧双圈显示全部中点和虚点' }));
    expect(svg.querySelectorAll('[data-body]')).toHaveLength(36);
    expect(svg.querySelector('[data-body="MoonSun"]')).toBeNull();
    fireEvent.click(screen.getByRole('checkbox', { name: '显示太阳弧全部阿拉伯点' }));
    const table = screen.getByRole('table', { name: '太阳弧阿拉伯点旋转对照表' });
    expect(table.querySelectorAll('tbody tr')).toHaveLength(33);
    expect(screen.getByText('Pars Spirit')).toBeTruthy();
    expect(screen.getByText('25.123456°')).toBeTruthy();
    expect(screen.getByText(/直接旋转本命点，不重新套公式/)).toBeTruthy();
    expect(screen.queryByText('本命黄经')).toBeNull();
    expect(screen.getByText(/故「本命黄经」列不显示（不填 0）/)).toBeTruthy();
  });

  it('同 id 点对不上且无 arc 时弧角显示「—」并给出说明，不填猜测值', async () => {
    native.invoke.mockResolvedValue(solarArcPayload({
      chart: { objects: [{ id: 'Sun', lon: 12, sign: 'Aries', signlon: 12 }], aspects: [] },
      natalChart: { chart: { objects: [{ id: 'Moon', lon: 200, sign: 'Libra', signlon: 20 }], houses } },
    }));
    render(<AstroTrueSolarArcTransitPanel chart={chart} chartParams={params} method="solar_arc" />);
    expect(await screen.findByText(/真实次限太阳弧：/)).toBeTruthy();
    expect(screen.getByText(/太阳弧角显示「—」，不填猜测值/)).toBeTruthy();
    expect(screen.queryByText(/内圈宫头 = 本命 houses/)).toBeNull();
  });

  it('流年用 dirChart 画天象盘、缺本命盘时不伪造原命盘/对比盘，改日期即重算', async () => {
    const objects = GOLDEN_IDS.slice(0, 8).map((id, i) => ({ id, lon: (i * 10 + 16) % 360, sign: 'Aries', signlon: (i * 10 + 16) % 30 }));
    native.invoke.mockResolvedValue({
      date: '2026-10-14 12:00:00', pos: { lat: 39.9, lon: 116.4 }, chart: { objects, aspects: [] },
      dirParams: { date: '2026-10-14', time: '12:00:00', zone: '+08:00', lat: 39.9, lon: 116.4, hsys: 0, siderealAyanamsa: '' },
      lots: [{ id: 'Pars Spirit', lon: 30, house: 'House11' }],
      dirChart: { params: { birth: '2026-10-14 12:00:00', lat: 39.9, lon: 116.4, zone: '+08:00', hsys: 0 }, chart: { objects, houses, date: { jdn: 2461328 } } },
    });
    render(<AstroTrueSolarArcTransitPanel chart={chart} chartParams={params} method="transits" />);
    expect(await screen.findByText(/2026-10-14/)).toBeTruthy();
    expect(screen.getByLabelText('流年天象盘')).toBeTruthy();
    expect(screen.queryByRole('tab', { name: '原命盘' })).toBeNull();
    expect(screen.queryByRole('tab', { name: '对比盘' })).toBeNull();
    fireEvent.change(screen.getByLabelText('行运目标日期'), { target: { value: '2027-05-01' } });
    fireEvent.change(screen.getByLabelText('行运目标时间'), { target: { value: '18:15:00' } });
    await waitFor(() => expect(native.invoke).toHaveBeenCalledWith('astro_predictive_native', {
      method: 'transits', params: expect.objectContaining({ targetDate: '2027-05-01', targetTime: '18:15:00' }),
    }));
  });

  it('行运 28 项可浏览、嵌套 aspects 摊平后每星不截断，五相与附加交角真实下发', async () => {
    const ids = GOLDEN_IDS.slice(0, 24).concat(['Asc', 'Desc', 'MC', 'IC']);
    const objects = ids.map((id, i) => ({ id, lon: (i * 10 + 16) % 360, sign: 'Aries', signlon: (i * 10 + 16) % 30 }));
    const eight = Array.from({ length: 9 }, (_, i) => ({ natalId: ids[i], aspect: i % 2 ? 90 : 45, delta: i * 0.04 }));
    native.invoke.mockResolvedValue({ date: '2026-10-14 12:00:00', chart: { objects, aspects: [{ directId: 'Moon', objects: eight }] }, dirChart: { chart: { objects, houses } } });
    render(<AstroTrueSolarArcTransitPanel chart={chart} chartParams={params} method="transits" />);
    const table = await screen.findByRole('table', { name: '瑞士星历真实太阳弧或流年结果' });
    expect(table.querySelectorAll('tbody tr')).toHaveLength(28);
    expect(screen.getByText(/完整行运盘：28 项/)).toBeTruthy();
    expect(native.invoke).toHaveBeenCalledWith('astro_predictive_native', { method: 'transits', params: expect.objectContaining({ aspects: [0, 60, 90, 120, 180], orb: 1.5 }) });
    const moon = table.querySelectorAll('tbody tr')[1];
    expect(moon?.textContent?.match(/° ·/g)?.length).toBe(9);
    fireEvent.click(screen.getByLabelText('行运相位60度'));
    fireEvent.change(screen.getByLabelText('流年行运自定义相位角'), { target: { value: '30,45,135,150' } });
    await waitFor(() => expect(native.invoke).toHaveBeenLastCalledWith('astro_predictive_native', {
      method: 'transits', params: expect.objectContaining({ aspects: [0, 30, 45, 90, 120, 135, 150, 180] }),
    }));
    const before = native.invoke.mock.calls.length;
    fireEvent.change(screen.getByLabelText('流年行运自定义相位角'), { target: { value: '181' } });
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(native.invoke).toHaveBeenCalledTimes(before);
  });

  it('网页环境同样请求真实 RPC，缺出生盘时不显示固定示例', async () => {
    native.active = false;
    const { rerender } = render(<AstroTrueSolarArcTransitPanel chart={chart} chartParams={params} method="solar_arc" />);
    expect(await screen.findByText(/真实次限太阳弧/)).toBeTruthy();
    expect(native.invoke).toHaveBeenCalledWith('astro_predictive_native', expect.objectContaining({ method: 'solar_arc' }));
    rerender(<AstroTrueSolarArcTransitPanel chart={null} chartParams={params} method="transits" />);
    expect(screen.getByText(/缺少真实本命星盘/)).toBeTruthy();
    expect(native.invoke.mock.calls.every((call: any[]) => call[1]?.method !== 'transits')).toBe(true);
    expect(screen.queryByRole('table')).toBeNull();
  });
});
