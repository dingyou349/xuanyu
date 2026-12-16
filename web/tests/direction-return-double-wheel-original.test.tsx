import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { AstroReturnComparisonWheel, referenceDoubleWheelGeometry } from '../src/direction/AstroReturnComparisonWheel';
import { AstroSolarLunarReturnOriginalPanel } from '../src/direction/AstroSolarLunarReturnOriginalPanel';
import { originalChartLots, originalChartPoints, originalReturnCrossAspects } from '../src/direction/astroReturnOriginalData';
import { astroWheelPalette } from '../src/renderers/astro/astroWheelPresentation';
import { writeAstroWheelVisualStyle } from '../src/renderers/astro/astroWheelVisualStore';
import { calculateChartNative, invokeUniversalBackendRpc, isTauri } from '../src/platform/tauriBridge';
import { changeReturnView, queryReturnViewOption, returnViewOption, returnViewOptionsCount, returnViewValue, waitForReturnView } from './helpers/returnV3132';
import { chooseSelectValue } from './helpers/select';

vi.mock('../src/platform/tauriBridge', () => ({
  isTauri: vi.fn(() => true),
  invokeUniversalBackendRpc: vi.fn(),
  calculateChartNative: vi.fn(),
}));
vi.mock('../src/renderers/astro/AstroWheel', () => ({
  AstroWheel: ({ chartData }: any) => (
    <div
      data-testid="single-natal-return-wheel"
      data-date={chartData?.params?.date ?? chartData?.result?.params?.date ?? ''}
    >
      <div data-testid="genuine-astro-wheel" />
      <div data-testid="original-return-wheel">原生返照星盘</div>
    </div>
  ),
}));

beforeEach(() => {
  localStorage.clear();
  writeAstroWheelVisualStyle('classical');
  vi.mocked(isTauri).mockReturnValue(true);
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  localStorage.clear();
});

describe('Windows PerPredict.getAspects / getPars 原版返照数据', () => {
  const natal = {
    params: { date: '1990/02/28', time: '23:31:00', zone: '+08:00', lat: 0, lon: 0 },
    result: {
      chart: { objects: [{ id: 'Sun', lon: 359.8 }, { id: 'Moon', lon: 89.9 }, { id: 'Asc', lon: 1 }], houses: [] },
      lots: [{ id: 'Pars Spirit', lon: 13.005, house: 'House1' }, { id: 'Pars Victory', lon: 126.002, house: 'House5' }],
    },
  };
  const sideOf = (sunLon: number, lots: any[], date: string) => ({
    date, pos: { lat: 0, lon: 0 }, lots, dirParams: { date: date.slice(0, 10), time: date.slice(11), zone: '+08:00' },
    chart: { objects: [{ id: 'Sun', lon: sunLon }], aspects: sunLon === 0.2 ? [{ directId: 'Sun', objects: [{ natalId: 'Moon', aspect: 90, delta: 0.3 }] }] : [] },
    dirChart: { params: {}, chart: { objects: [{ id: 'Sun', lon: sunLon }], houses: [] }, lots, aspects: {} },
  });
  const result = sideOf(0.2, [{ id: 'Pars Spirit', lon: 78.123456, house: 'House3' }, { id: 'Pars Victory', lon: 142.246813, house: 'House6' }], '2026-10-14 13:00:00');
  const lotsTable = () => screen.getByRole('table', { name: '返照本命真实阿拉伯点经度表' });
  const aspTable = () => screen.getByRole('table', { name: '真实返照本命相位' });
  beforeEach(() => { vi.mocked(invokeUniversalBackendRpc).mockResolvedValue(result); });

  it('0°/360° 跨界合相按最短分离角判定；容许度严格小于而非小于等于', () => {
    expect(originalReturnCrossAspects([{ id: 'Sun', lon: 359.8 }], [{ id: 'Sun', lon: 0.2 }], 0.5)).toEqual([{ a: 'Sun', b: 'Sun', degree: 0, label: '☌ 合', error: expect.closeTo(0.4, 7) }]);
    expect(originalReturnCrossAspects([{ id: 'Sun', lon: 359.5 }], [{ id: 'Sun', lon: 0.5 }], 1)).toHaveLength(0);
  });

  it('五大相位采用原版 0、60、90、120、180 顺序；同对星体只输出首个成立相位', () => {
    for (const degree of [0, 60, 90, 120, 180]) {
      const r = originalReturnCrossAspects([{ id: 'Sun', lon: 0 }], [{ id: 'Moon', lon: degree + 0.125 }], 1);
      expect(r).toHaveLength(1); expect(r[0].degree).toBe(degree); expect(r[0].error).toBeCloseTo(0.125, 8);
    }
    expect(originalReturnCrossAspects([{ id: 'Sun', lon: 0 }], [{ id: 'Moon', lon: 61 }], 1)).toHaveLength(0);
  });

  it('0 容许度切换原版各星平均ORB，角度点自身 ORB=0，不凭空放宽', () => {
    expect(originalReturnCrossAspects([{ id: 'Mars', lon: 10 }], [{ id: 'Sun', lon: 0 }], 0)[0]?.degree).toBe(0);
    expect(originalReturnCrossAspects([{ id: 'Mars', lon: 11.5 }], [{ id: 'Sun', lon: 0 }], 0)).toHaveLength(0);
    expect(originalReturnCrossAspects([{ id: 'MC', lon: 10 }], [{ id: 'Asc', lon: 10 }], 0)).toHaveLength(0);
  });

  it('原版不截断前80条，保留通过验证的全部独立交角', () => {
    const bodies = Array.from({ length: 10 }, () => ({ id: 'Sun', lon: 0 }));
    expect(originalReturnCrossAspects(bodies, bodies, 1)).toHaveLength(100);
  });

  it('星体与额外阿拉伯点分开：漏经度、NaN、字符串零不制造错误星体', () => {
    const x = {
      result: {
        chart: { objects: [{ id: 'Sun', lon: 0 }, { id: 'Moon', lon: '0' }, { id: 'Mars', lon: null }, { id: 'Venus', lon: NaN }, { id: 'Asc', lon: 45 }, { id: 'Pars Spirit', lon: 90 }] },
        lots: [{ id: 'Pars Spirit', lon: 25.501, house: 'House2' }, { id: 'Pars Life', lon: 101.25, house: 'House4' }, { id: 'Pars Death', lon: null }, { id: 'Mars', lon: 20 }],
      },
    };
    expect(originalChartPoints(x).map(i => i.id)).toEqual(['Sun', 'Asc']);
    expect(originalChartLots(x).map(i => i.id)).toEqual(['Pars Spirit', 'Pars Life']);
  });

  it('真实返回盘的阿拉伯点黄经、落宫和来源能按本命与返照分开显示', async () => {
    render(<AstroSolarLunarReturnOriginalPanel type="solar" chart={natal} />);
    await waitForReturnView('返照盘');
    expect(screen.queryByRole('table', { name: '返照本命真实阿拉伯点经度表' })).toBeNull();
    fireEvent.click(screen.getByRole('checkbox', { name: '显示返照阿拉伯点' }));
    const rows = lotsTable();
    expect(rows.querySelectorAll('tbody tr')).toHaveLength(4);
    for (const s of ['78.123456°', '13.005000°', 'House3', '原命盘', '返照盘']) expect(rows.textContent).toContain(s);
    expect(aspTable()).toBeTruthy();
  });

  it('月返照有第二次原生结果时展示三份独立阿拉伯点，不能拷贝第一盘替代', async () => {
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({ ...result, lots: [{ id: 'Pars Spirit', lon: 78.123456, house: 'House9' }], secLuneReturn: sideOf(0, [{ id: 'Pars Spirit', lon: 333.333333, house: 'House9' }], '2026-10-28 10:10:00') });
    render(<AstroSolarLunarReturnOriginalPanel type="lunar" chart={natal} />);
    await waitFor(() => expect(returnViewOptionsCount()).toBe(5));
    fireEvent.click(screen.getByRole('checkbox', { name: '显示返照阿拉伯点' }));
    const text = lotsTable().textContent;
    for (const s of ['333.333333°', '78.123456°', '第二返照盘']) expect(text).toContain(s);
  });

  it('切换第二返照页签时星体表使用第二盘，相位列表保留参考端的首次月返照', async () => {
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({ ...result, secLuneReturn: sideOf(195, [], '2026-10-28 10:10:00') });
    render(<AstroSolarLunarReturnOriginalPanel type="lunar" chart={natal} />);
    await waitFor(() => expect(returnViewOptionsCount()).toBe(5));
    const table = screen.getByRole('table', { name: '原生返照星体黄经表' });
    expect(table.textContent).toContain('0.20000°'); expect(aspTable().querySelectorAll('tbody tr')).toHaveLength(1);
    changeReturnView('第二返照对比盘');
    expect(table.textContent).toContain('195.00000°'); expect(aspTable().querySelectorAll('tbody tr')).toHaveLength(1);
    changeReturnView('返照盘');
    expect(table.textContent).toContain('0.20000°');
  });
});

describe('返照双盘：原版内外圈与五页签使用真实星体', () => {
  const houses = Array.from({ length: 12 }, (_, i) => ({ id: `House${i + 1}`, lon: (40 + i * 30) % 360 }));
  const natal = {
    name: '本命', params: { date: '1990/02/28', time: '23:31:00', zone: '+08:00', lat: 0, lon: 0, hsys: 24, zodiacal: 1, siderealAyanamsa: 'true_citra' },
    result: { chart: { objects: [{ id: 'Sun', lon: 350, house: 'House11' }, { id: 'Moon', lon: 0 }, { id: 'Mercury', lon: 23 }], houses } },
  };
  const returned = {
    result: { chart: { objects: [{ id: 'Sun', lon: 11.234567, house: 'House12' }, { id: 'Moon', lon: 350 }, { id: 'Mars', lon: 112 }], houses: houses.map(h => ({ ...h, lon: (h.lon + 16) % 360 })) } },
  };
  const panelReturn = (o: Record<string, any> = {}) => {
    const date = String(o.date ?? '2026-10-14 13:00:00');
    const [d, t] = date.split(' ');
    const side = (sunLon: number, stamp: string) => ({
      date: stamp, pos: { lat: 0, lon: 0 }, chart: { objects: [{ id: 'Sun', lon: sunLon }], aspects: [] }, lots: [],
      dirChart: { params: {}, chart: { objects: [{ id: 'Sun', lon: sunLon }, { id: 'Moon', lon: 10 }, { id: 'Mars', lon: 112 }], houses }, lots: [], aspects: {} },
    });
    return { ...side(o.sunLon ?? 350, date), dirParams: { date: d, time: t, zone: o.zone ?? '+08:00' }, ...(o.second ? { secLuneReturn: side(o.secondSun ?? 205, '2026-10-29 01:30:00') } : {}) };
  };
  const key = 'horosa.direction.settings.v1';
  const img = () => screen.getByRole('img');
  const posX = (e: Element) => Number(e.getAttribute('x') ?? e.getAttribute('data-glyph-x'));
  const posY = (e: Element) => Number(e.getAttribute('y') ?? e.getAttribute('data-glyph-y'));
  const rad = (e: Element, n = '') => Math.hypot((n ? Number(e.getAttribute(`x${n}`)) : posX(e)) - 240, (n ? Number(e.getAttribute(`y${n}`)) : posY(e)) - 240);
  const dist = (a: Element, b: Element) => Math.hypot(posX(a) - posX(b), posY(a) - posY(b));
  const glyphSize = (e: Element) => Number(e.getAttribute('font-size') ?? e.getAttribute('data-glyph-size'));

  beforeEach(() => {
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue(panelReturn());
    vi.mocked(calculateChartNative).mockResolvedValue(returned);
  });

  it('参考黄道带按显示选项绘制守护星、三分主星及昼夜顺序', () => {
    const day = { chart: { objects: [{ id: 'Sun', lon: 0 }], houses, isDiurnal: true } }, night = { chart: { objects: [{ id: 'Sun', lon: 0 }], houses, isDiurnal: false } };
    const flags = [1, 2, 16, 32, 128, 8192, 256];
    const { rerender } = render(<AstroReturnComparisonWheel natal={day} returned={day} referenceLayout chartFlags={flags} />);
    const aries = () => img().querySelector('[data-reference-zodiac="Aries"]')!;
    const labels = () => Array.from(aries().querySelectorAll('text, g[data-zodiac-sign], g[data-planet-id]')).map(el => el.getAttribute('data-zodiac-sign') || el.getAttribute('data-planet-id') || el.textContent);
    expect(img().querySelectorAll('[data-reference-zodiac]')).toHaveLength(12);
    expect(labels()).toEqual(['Aries']);
    const glyph = aries().querySelector('g[data-zodiac-sign="Aries"]')!;
    expect(glyph.querySelectorAll('path').length).toBeGreaterThan(0);
    expect(glyph.getAttribute('transform')).toMatch(/^rotate\(-65 /);
    rerender(<AstroReturnComparisonWheel natal={day} returned={day} referenceLayout chartFlags={[...flags, 512]} showPointDegrees={false} />);
    expect(labels()).toEqual(['Mars', 'Aries', 'Sun']);
    rerender(<AstroReturnComparisonWheel natal={day} returned={day} referenceLayout chartFlags={[...flags, 8]} />);
    expect(labels()).toEqual(['Aries', '', 'Sun', 'Jupiter', 'Saturn']);
    rerender(<AstroReturnComparisonWheel natal={night} returned={day} returnInside={false} referenceLayout chartFlags={[...flags, 8]} />);
    expect(labels()).toEqual(['Aries', '', 'Jupiter', 'Sun', 'Saturn']);
    rerender(<AstroReturnComparisonWheel natal={day} returned={day} referenceLayout chartFlags={[1, 2, 8, 512]} />);
    expect(labels()).toEqual(['Mars', 'Aries', 'Sun', '', 'Sun', 'Jupiter', 'Saturn']);
    expect(aries().querySelector('g[data-zodiac-sign="Aries"]')?.getAttribute('fill')).toBeTruthy();
  });

  it('参考双盘宫头由三段标记和70像素虚线构成，随显示选项隐藏', () => {
    const { rerender } = render(<AstroReturnComparisonWheel natal={natal} returned={returned} referenceLayout chartFlags={[1, 32]} />);
    const cusp = () => img().querySelector('[data-cusp-label="House1"]')!, pieces = Array.from(cusp().querySelectorAll('text'));
    expect(pieces.map(t => t.textContent)).toEqual(['26º', "0'"]);
    expect(cusp().querySelector('g[data-zodiac-sign="Taurus"]')?.querySelectorAll('path').length).toBeGreaterThan(0);
    const scale = 224 / 383, line = cusp().querySelector('line')!;
    expect(rad(line, '1')).toBeCloseTo(224 + 20 * scale); expect(rad(line, '2')).toBeCloseTo(224 - 50 * scale);
    expect(line.getAttribute('stroke-dasharray')).toBe(`${3 * scale} ${3 * scale}`);
    for (const p of pieces) expect(rad(p)).toBeCloseTo(224 + 20 * scale);
    expect(Number(pieces[0].getAttribute('y'))).toBeGreaterThan(240); expect(Number(pieces[1].getAttribute('y'))).toBeLessThan(240);
    expect(pieces.map(t => t.getAttribute('font-size'))).toEqual(Array(2).fill(String(12 * scale)));
    rerender(<AstroReturnComparisonWheel natal={natal} returned={returned} referenceLayout chartFlags={[1]} />);
    expect(img().querySelectorAll('[data-cusp-label]')).toHaveLength(0);
  });

  it('参考双盘以当前内圈一宫为旋转基准，上升点不同也不改变宫头方向', () => {
    const withAsc = (base: any, lon: number) => ({ ...base, result: { chart: { ...base.result.chart, objects: [...base.result.chart.objects, { id: 'Asc', lon }] } } });
    const n = withAsc(natal, 52), r = withAsc(returned, 70);
    const { rerender } = render(<AstroReturnComparisonWheel natal={n} returned={r} referenceLayout returnInside />);
    const first = () => img().querySelector('[data-house="House1"] line')!;
    expect(Number(first().getAttribute('y1'))).toBeCloseTo(240); expect(Number(first().getAttribute('x1'))).toBeLessThan(240);
    rerender(<AstroReturnComparisonWheel natal={n} returned={r} referenceLayout returnInside={false} />);
    expect(Number(first().getAttribute('y1'))).toBeCloseTo(240); expect(Number(first().getAttribute('x1'))).toBeLessThan(240);
  });

  it('星体文字沿半径留出可读间隔，符号盘仍显示逆行标记', () => {
    const data = { chart: { objects: [{ id: 'Sun', lon: 0, signlon: 0, lonspeed: -1 }], houses } };
    const { rerender } = render(<AstroReturnComparisonWheel natal={data} returned={data} referenceLayout showPointDegrees chartFlags={[1, 8192, 256]} />);
    const group = img().querySelector('[data-chart="返照"][data-body="Sun"]')!;
    expect(rad(group.querySelector('[data-point-glyph]')!) - rad(group.querySelector('[data-point-position] text')!)).toBeCloseTo(25 * 224 / 383, 5);
    rerender(<AstroReturnComparisonWheel natal={data} returned={data} referenceLayout showPointDegrees={false} chartFlags={[1, 256]} />);
    expect(img().querySelector('[data-chart="返照"][data-body="Sun"] [data-point-motion]')).toBeTruthy();
  });

  it('参考双盘按原版显示度分、逆行和留驻文字及颜色', () => {
    const data = { chart: { objects: [{ id: 'Sun', lon: 0, signlon: 2.05, lonspeed: -1 }, { id: 'Moon', lon: 40, stationState: 'S', lonspeed: -1 }, { id: 'Venus', lon: 80, stationState: 'D', lonspeed: 1 }, { id: 'Pars Fortuna', lon: 120 }], houses } };
    render(<AstroReturnComparisonWheel natal={data} returned={data} referenceLayout showPointDegrees chartFlags={[1, 8192]} />);
    const body = (id: string) => img().querySelector(`[data-chart="返照"][data-body="${id}"]`)!;
    const sun = body('Sun'), parts = Array.from(sun.querySelectorAll('[data-point-position] text'));
    expect(parts.map(e => e.textContent)).toEqual(['2º', "3'"]);
    expect(sun.querySelector('[data-point-position] g[data-zodiac-sign="Aries"] path')).toBeTruthy();
    expect(parts[1].getAttribute('fill')).toBeTruthy();
    expect(sun.querySelector('[data-point-motion]')?.getAttribute('fill')).toBe(astroWheelPalette().retroColor);
    expect(body('Moon').querySelector('[data-point-motion]')?.getAttribute('data-motion-id')).toBe('stationary');
    expect(body('Moon').querySelector('[data-point-motion]')?.getAttribute('fill')).toBe('#c9973a');
    expect(body('Venus').querySelector('[data-point-motion]')?.getAttribute('fill')).toBe('#4fae72');
    expect(body('Pars Fortuna').querySelector('[data-point-glyph]')?.getAttribute('fill')).toBe(astroWheelPalette().degText);
    const moon = body('Moon');
    expect(dist(moon.querySelector('[data-point-glyph]')!, moon.querySelector('[data-point-motion]')!)).toBeCloseTo(18 * 224 / 383);
  });

  it('较小的参考盘保留阅读空间与星体文字避让', () => {
    const rect = vi.spyOn(SVGSVGElement.prototype, 'getBoundingClientRect').mockImplementation(() => ({ width: 504, height: 504 } as DOMRect));
    const data = { chart: { objects: [{ id: 'Sun', lon: 0, lonspeed: -1 }, { id: 'Moon', lon: 5 }], houses } };
    try {
      const { rerender } = render(<AstroReturnComparisonWheel natal={data} returned={data} referenceLayout showPointDegrees chartFlags={[1, 8192, 256]} />);
      const body = (id: string) => img().querySelector(`[data-chart="返照"][data-body="${id}"]`)!;
      const sun = body('Sun'), glyph = sun.querySelector('[data-point-glyph]')!, parts = Array.from(sun.querySelectorAll('[data-point-position] text'));
      const geometry = referenceDoubleWheelGeometry(504, true), scale = geometry.scale;
      expect(rad(glyph)).toBeCloseTo(geometry.innerRadius - 20 * scale);
      expect(glyphSize(glyph)).toBeGreaterThan(0);
      expect(parts.map(e => Number(e.getAttribute('font-size')))).toEqual([14, 11].map(n => n * scale));
      expect(sun.querySelector('[data-point-position] g[data-zodiac-sign="Aries"] path')).toBeTruthy();
      expect(rad(glyph) - rad(parts[0])).toBeCloseTo(25 * scale);
      expect(dist(glyph, sun.querySelector('[data-point-motion]')!)).toBeCloseTo(18 * scale);
      const sunAngle = Number(sun.getAttribute('data-display-angle')), moonAngle = Number(body('Moon').getAttribute('data-display-angle'));
      expect((moonAngle - sunAngle + 360) % 360).toBeGreaterThan(5);
      const degreeGlyphSize = glyphSize(glyph);
      rerender(<AstroReturnComparisonWheel natal={data} returned={data} referenceLayout chartFlags={[1, 256]} />);
      const compact = body('Sun');
      expect(glyphSize(compact.querySelector('[data-point-glyph]')!)).toBeGreaterThan(degreeGlyphSize);
      expect(dist(compact.querySelector('[data-point-glyph]')!, compact.querySelector('[data-point-motion]')!)).toBeCloseTo(18 * scale);
    } finally { rect.mockRestore(); }
  });

  it('界限带开关显示参考端的 60 段埃及界并按黄道顺序标记界主', () => {
    const { rerender } = render(<AstroReturnComparisonWheel natal={natal} returned={returned} referenceLayout chartFlags={[1]} />);
    const svg = screen.getByRole('img');
    expect(svg.querySelectorAll('[data-term-sign]')).toHaveLength(0);
    rerender(<AstroReturnComparisonWheel natal={natal} returned={returned} referenceLayout chartFlags={[1, 1024]} />);
    const segments = svg.querySelectorAll('[data-term-sign]');
    expect(segments).toHaveLength(60);
    expect(Array.from(segments).slice(0, 5).map(g => [g.getAttribute('data-term-sign'), g.getAttribute('data-term-owner')])).toEqual([
      ['Aries', 'Jupiter'], ['Aries', 'Venus'], ['Aries', 'Mercury'], ['Aries', 'Mars'], ['Aries', 'Saturn'],
    ]);
    expect(segments[0].querySelector('g[data-planet-id="Jupiter"] path')).toBeTruthy();
    expect(segments[0].getAttribute('data-term-start')).toBe('0');
    expect(segments[0].getAttribute('data-term-end')).toBe('6');
    expect(segments[0].querySelector('path')?.getAttribute('stroke')).toBe(astroWheelPalette().ringStroke);
    expect(segments[0].querySelector('path')?.getAttribute('fill')).toBe('transparent');
  });

  it('双盘标注实际本命与对应返照资料，换圈和第二次月返照保持数据来源', async () => {
    const sample = { ...natal, params: { ...natal.params, name: '版本对照', pos: '杭州', date: '1990/01/01', time: '12:00:00', lat: 30, lon: 120, hsys: 1, zodiacal: 0 }, result: { chart: { ...natal.result.chart, isDiurnal: true } } };
    const response = panelReturn({ second: true });
    response.pos = { lat: 30, lon: 120 }; response.secLuneReturn!.pos = { lat: -0.12, lon: -73.98 };
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue(response);
    render(<AstroSolarLunarReturnOriginalPanel type="lunar" chart={sample} />);
    await waitForReturnView('对比盘');
    changeReturnView('对比盘');
    const rows = (side: string) => Array.from(screen.getByRole('img').querySelectorAll(`[data-reference-chart-info="${side}"] text`)).map(e => e.textContent);
    expect(rows('natal')).toEqual(['版本对照', '杭州', '经度：120e00， 纬度：30n00', '1990-01-01 12:00:00', '时区：+08:00 ，日生盘', '回归黄道，Alcabitus', '外盘']);
    expect(rows('return')).toEqual(['行运经度：120e00， 纬度：30n00', '行运时间：2026-10-14 13:00:00', '内盘']);
    chooseSelectValue('双盘内外圈', 'natal');
    expect(rows('natal')).not.toContain('外盘'); expect(rows('return')).not.toContain('内盘');
    changeReturnView('第二返照对比盘');
    expect(rows('return')).toEqual(['行运经度：73w58， 纬度：0s07', '行运时间：2026-10-29 01:30:00']);
  });

  it('不同画布尺寸保持圈层顺序和足够的内圈文字带宽', () => {
    for (const size of [584, 656, 856, 936, 1029]) {
      const withPlanets = referenceDoubleWheelGeometry(size, true), noPlanets = referenceDoubleWheelGeometry(size, false);
      expect(withPlanets.houseInner).toBeGreaterThan(0);
      expect(withPlanets.houseOuter).toBeGreaterThan(withPlanets.houseInner);
      expect(withPlanets.innerRadius).toBeGreaterThan(withPlanets.houseOuter);
      expect((withPlanets.innerRadius - withPlanets.houseOuter) / withPlanets.scale).toBeGreaterThanOrEqual(90 - 1e-8);
      expect(noPlanets.houseOuter).toBeCloseTo(noPlanets.innerRadius, 5);
      expect(noPlanets.houseInner).toBeGreaterThan(withPlanets.houseInner);
    }
  });

  it('双盘容器尺寸改变后重新计算圈层并在卸载时释放观察器', () => {
    let resize = () => {}; const disconnect = vi.fn(), original = globalThis.ResizeObserver;
    const rect = vi.spyOn(SVGSVGElement.prototype, 'getBoundingClientRect');
    let size = 736; rect.mockImplementation(() => ({ width: size, height: size } as DOMRect));
    vi.stubGlobal('ResizeObserver', class { constructor(callback: () => void) { resize = callback; } observe() {} disconnect() { disconnect(); } });
    try {
      const view = render(<AstroReturnComparisonWheel natal={natal} returned={returned} referenceLayout chartFlags={[1]} />);
      const radius = () => rad(img().querySelector('[data-house="House1"] line')!, '1');
      const vb = () => img().getAttribute('viewBox')!.split(/\s+/).map(Number);
      const checkSize = (px: number) => {
        expect(radius()).toBeCloseTo(referenceDoubleWheelGeometry(px, true).houseInner, 5);
        expect(224 * px / vb()[2]).toBeCloseTo(px / 2 - 45, 5); expect((240 - vb()[1]) * px / vb()[3]).toBeCloseTo(px / 2 - 10, 5);
      };
      checkSize(736);
      size = 936; act(() => resize()); checkSize(936);
      size = 390; act(() => resize()); expect(vb()).toEqual([-18, -18, 516, 516]); expect(radius()).toBeCloseTo(referenceDoubleWheelGeometry(390, true).houseInner, 5);
      view.unmount(); expect(disconnect).toHaveBeenCalled();
    } finally { rect.mockRestore(); vi.stubGlobal('ResizeObserver', original); }
  });

  it('参考双盘在非正方形画布中居中，并将资料锚定在画布顶部', () => {
    const rect = vi.spyOn(SVGSVGElement.prototype, 'getBoundingClientRect').mockReturnValue({ width: 736, height: 924 } as DOMRect);
    try {
      render(<AstroReturnComparisonWheel natal={natal} returned={returned} referenceLayout chartInfo={{ params: natal.params, date: '2026-01-02 12:00:00', position: { lat: 0, lon: 0 } }} />);
      const [x, y, w, h] = img().getAttribute('viewBox')!.split(/\s+/).map(Number);
      expect((240 - x) * 736 / w).toBeCloseTo(368, 5); expect((240 - y) * 924 / h).toBeCloseTo(452, 5); expect(224 * 736 / w).toBeCloseTo(736 / 2 - 45, 5);
      const birth = img().querySelector('[data-reference-chart-info="natal"] text')!, target = img().querySelector('[data-reference-chart-info="return"] text')!;
      expect((Number(birth.getAttribute('x')) - x) * 736 / w).toBeCloseTo(20, 5);
      expect((Number(birth.getAttribute('y')) - y) * 924 / h).toBeCloseTo(20, 5);
      expect((Number(target.getAttribute('x')) - x) * 736 / w).toBeCloseTo(736 - 220, 5);
    } finally { rect.mockRestore(); }
  });

  it('窄屏将双盘资料移出轮盘并保持可读字号', () => {
    const rect = vi.spyOn(SVGSVGElement.prototype, 'getBoundingClientRect').mockReturnValue({ width: 390, height: 390 } as DOMRect);
    try {
      render(<AstroReturnComparisonWheel natal={natal} returned={returned} referenceLayout chartInfo={{ params: natal.params, date: '2026-01-02 12:00:00', position: { lat: 0, lon: 0 } }} />);
      const info = screen.getByLabelText('双盘资料');
      expect(info.tagName).toBe('DETAILS'); expect(info).not.toHaveAttribute('open');
      expect(img().compareDocumentPosition(info) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      fireEvent.click(within(info).getByText('查看双盘资料'));
      expect(info).toHaveAttribute('open'); expect(info.textContent).toContain('行运时间：2026-01-02 12:00:00');
      expect(info.style.fontSize).toBe('14px'); expect(img().querySelector('[data-reference-chart-info]')).toBeNull();
    } finally { rect.mockRestore(); }
  });

  it('宫位带与相位圈保持对齐，隐藏内圈行星后外移', () => {
    const data = { chart: { objects: [{ id: 'Sun', lon: 0 }, { id: 'Moon', lon: 120 }], houses }, aspects: { normalAsp: { Sun: { Exact: [{ id: 'Moon', asp: 120 }] } } } };
    const { rerender } = render(<AstroReturnComparisonWheel natal={data} returned={data} referenceLayout showNatalAspects chartFlags={[1, 2]} />);
    const radii = () => { const l = img().querySelector('[data-house="House1"] line')!; return [rad(l, '1'), rad(l, '2')]; };
    const visibleGeometry = referenceDoubleWheelGeometry(856, true);
    expect(radii()[0]).toBeCloseTo(visibleGeometry.houseInner, 5); expect(radii()[1]).toBeCloseTo(visibleGeometry.houseOuter, 5);
    expect(rad(img().querySelector('[data-inner-aspect] line')!, '1')).toBeCloseTo(radii()[0], 4);
    rerender(<AstroReturnComparisonWheel natal={data} returned={data} referenceLayout showNatalAspects chartFlags={[2]} />);
    const hiddenGeometry = referenceDoubleWheelGeometry(856, false);
    expect(radii()[1]).toBeCloseTo(hiddenGeometry.houseOuter, 5); expect(radii()[0]).toBeCloseTo(hiddenGeometry.houseInner, 5);
    expect(hiddenGeometry.houseInner).toBeGreaterThan(visibleGeometry.houseInner);
  });

  it('参考双盘按真实宫头绘制内外星体带分界和宫位编号', () => {
    const data = { chart: { objects: [{ id: 'Sun', lon: 0 }], houses: houses.map((h, i) => ({ ...h, size: i === 0 ? 20 : 30 })) } };
    const { rerender } = render(<AstroReturnComparisonWheel natal={data} returned={data} referenceLayout chartFlags={[1]} />);
    const geometry = referenceDoubleWheelGeometry(856, true), scale = geometry.scale, sectors = (ring: string) => img().querySelectorAll(`[data-planet-sector="${ring}"]`);
    expect(sectors('outer')).toHaveLength(12); expect(sectors('inner')).toHaveLength(12);
    const ends = (path: Element) => {
      const arcs = path.getAttribute('d')!.split('A'), numbers = (s: string) => (s.match(/[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi) || []).map(Number);
      return [numbers(arcs[0]), numbers(arcs[arcs.length - 1]).slice(-2)].map(([x, y]) => Math.hypot(x - 240, y - 240));
    };
    expect(ends(sectors('outer')[0])[0]).toBeCloseTo(224 - 38 * scale); expect(ends(sectors('outer')[0])[1]).toBeCloseTo(geometry.innerRadius);
    expect(ends(sectors('inner')[0])[0]).toBeCloseTo(geometry.innerRadius); expect(ends(sectors('inner')[0])[1]).toBeCloseTo(geometry.houseOuter);
    const house = img().querySelector('[data-house="House1"] text')!;
    expect(house.getAttribute('font-size')).toBe(String(17 * scale)); expect(house.getAttribute('fill')).toBe(astroWheelPalette().degText);
    const midRadius = (geometry.houseOuter + geometry.houseInner) / 2, midAngle = 170 * Math.PI / 180;
    expect(Number(house.getAttribute('x'))).toBeCloseTo(240 + Math.cos(midAngle) * midRadius);
    expect(Number(house.getAttribute('y'))).toBeCloseTo(240 + Math.sin(midAngle) * midRadius);
    rerender(<AstroReturnComparisonWheel natal={data} returned={data} referenceLayout chartFlags={[1024]} />);
    expect(sectors('outer')).toHaveLength(12); expect(sectors('inner')).toHaveLength(0);
    expect(ends(sectors('outer')[0])[0]).toBeCloseTo(224 - 58 * scale); expect(ends(sectors('outer')[0])[1]).toBeCloseTo(referenceDoubleWheelGeometry(856, false, true).innerRadius);
  });

  it('参考双盘保留后端相位条目的方向并使用原版相位配色', () => {
    const data = { chart: { objects: [{ id: 'Sun', lon: 0 }, { id: 'Moon', lon: 120 }], houses }, aspects: { normalAsp: { Sun: { Exact: [{ id: 'Moon', asp: 120 }] }, Moon: { Separative: [{ id: 'Sun', asp: 120 }] } } } };
    render(<AstroReturnComparisonWheel natal={data} returned={data} returnInside={false} referenceLayout showNatalAspects />);
    const lines = img().querySelectorAll('[data-inner-aspect] line');
    expect(lines).toHaveLength(2); expect(Array.from(lines).map(line => line.getAttribute('stroke'))).toEqual(['#65d08a', '#65d08a']);
    expect(lines[0].getAttribute('x1')).toBe(lines[1].getAttribute('x2')); expect(lines[0].getAttribute('y1')).toBe(lines[1].getAttribute('y2'));
  });

  it('参考布局将宫线限制在宫位带，角线贯穿本命星体带，并保留两圈真实位置', () => {
    const withAxes = { ...natal, result: { chart: { ...natal.result.chart, objects: [...natal.result.chart.objects, ...['Asc', 'Desc', 'MC', 'IC'].map((id, i) => ({ id, lon: houses[[0, 6, 9, 3][i]].lon }))] } } };
    render(<AstroReturnComparisonWheel natal={withAxes} returned={returned} returnInside={false} referenceLayout />);
    const line = img().querySelector('[data-house="House1"] line')!;
    expect(Math.hypot(Number(line.getAttribute('x2')) - Number(line.getAttribute('x1')), Number(line.getAttribute('y2')) - Number(line.getAttribute('y1')))).toBeLessThan(30);
    expect(img().querySelectorAll('[data-angle-line]')).toHaveLength(4); expect(img().querySelectorAll('[data-cusp-label]')).toHaveLength(12);
    expect(img().querySelector('[data-chart="本命"][data-body="Sun"]')?.getAttribute('data-longitude')).toBe('350.000000');
    expect(img().querySelector('[data-chart="返照"][data-body="Sun"]')?.getAttribute('data-longitude')).toBe('11.234567');
  });

  it('参考盘面选项可隐藏本命星体、宫头度数和角线，外圈星体仍保留', () => {
    const { rerender } = render(<AstroReturnComparisonWheel natal={natal} returned={returned} returnInside={false} referenceLayout chartFlags={[1, 32, 128]} />);
    expect(img().querySelectorAll('[data-chart="本命"][data-body]').length).toBeGreaterThan(0);
    expect(img().querySelectorAll('[data-cusp-label]')).toHaveLength(12);
    rerender(<AstroReturnComparisonWheel natal={natal} returned={returned} returnInside={false} referenceLayout chartFlags={[]} />);
    expect(img().querySelectorAll('[data-chart="本命"][data-body]')).toHaveLength(0);
    expect(img().querySelectorAll('[data-chart="返照"][data-body]').length).toBeGreaterThan(0);
    expect(img().querySelectorAll('[data-cusp-label]')).toHaveLength(0); expect(img().querySelectorAll('[data-angle-line]')).toHaveLength(0);
  });

  it('参考布局的度数、星座与分钟沿半径分列，切换颜色选项时使用行星自身颜色', () => {
    const { rerender } = render(<AstroReturnComparisonWheel natal={natal} returned={returned} returnInside={false} referenceLayout referenceGlyphs showPointDegrees chartFlags={[1, 16]} />);
    const group = img().querySelector('[data-chart="本命"][data-body="Sun"]')!, pieces = group.querySelectorAll('[data-point-position] text');
    expect(pieces).toHaveLength(2);
    expect(group.querySelector('[data-point-position] g[data-zodiac-sign]')?.querySelectorAll('path').length).toBeGreaterThan(0);
    expect(new Set(Array.from(pieces).map(x => `${x.getAttribute('x')},${x.getAttribute('y')}`)).size).toBe(2);
    const signColor = group.querySelector('text')?.getAttribute('fill');
    rerender(<AstroReturnComparisonWheel natal={natal} returned={returned} returnInside={false} referenceLayout referenceGlyphs showPointDegrees chartFlags={[1]} />);
    expect(img().querySelector('[data-chart="本命"][data-body="Sun"] text')?.getAttribute('fill')).not.toBe(signColor);
  });

  it('默认内圈返照，外圈本命；双圈标记必须来自各自独立排盘，宫头为真实度数', () => {
    render(<AstroReturnComparisonWheel natal={natal} returned={returned} />);
    const svg = screen.getByRole('img', { name: '返照原命双盘：内圈返照，外圈本命' });
    expect(svg.querySelector('[data-chart="返照"][data-body="Sun"]')?.getAttribute('data-longitude')).toBe('11.234567');
    expect(svg.querySelector('[data-chart="本命"][data-body="Sun"]')?.getAttribute('data-longitude')).toBe('350.000000');
    expect(svg.querySelectorAll('[data-house]')).toHaveLength(12);
    expect(svg.querySelector('[data-house="House1"]')?.getAttribute('data-cusp-longitude')).toBe('56.000000');
    expect(svg.querySelectorAll('[data-body]')).toHaveLength(6);
  });

  it('切换内圈为本命时不互换真实行星经度数据，仅重排其显示位置和真实宫头', () => {
    const view = render(<AstroReturnComparisonWheel natal={natal} returned={returned} returnInside={false} />);
    const svg = screen.getByRole('img', { name: '返照原命双盘：内圈本命，外圈返照' });
    expect(svg.querySelector('[data-chart="本命"][data-body="Sun"]')?.getAttribute('data-longitude')).toBe('350.000000');
    expect(svg.querySelector('[data-house="House1"]')?.getAttribute('data-cusp-longitude')).toBe('40.000000');
    view.rerender(<AstroReturnComparisonWheel natal={natal} returned={returned} returnInside />);
    expect(screen.getByRole('img', { name: '返照原命双盘：内圈返照，外圈本命' })).toBeTruthy();
  });

  it('缺少真实宫头时双盘不能伪造12宫；缺少星体时禁止空壳双盘', () => {
    const { rerender } = render(<AstroReturnComparisonWheel natal={natal} returned={{ result: { chart: { objects: [{ id: 'Sun', lon: 10 }], houses: [] } } }} />);
    expect(screen.getByText(/未提供全部12宫宫头/)).toBeTruthy(); expect(img().querySelectorAll('[data-house]')).toHaveLength(0);
    rerender(<AstroReturnComparisonWheel natal={natal} returned={{ result: { chart: { objects: [], houses } } }} />);
    expect(screen.getByRole('status').textContent).toContain('不能绘制对比双盘'); expect(screen.queryByRole('img')).toBeNull();
  });

  it('双盘以实际内圈一宫宫头居左，密集星体保留真实经度并以引线避让文字', () => {
    const close = { result: { chart: { objects: [{ id: 'Sun', lon: 359.8 }, { id: 'Moon', lon: 0.2 }, { id: 'Mercury', lon: 90 }], houses } } };
    render(<AstroReturnComparisonWheel natal={natal} returned={close} />);
    const firstHouse = img().querySelector('[data-house="House1"] line');
    expect(Number(firstHouse?.getAttribute('x1'))).toBeCloseTo(195, 6); expect(Number(firstHouse?.getAttribute('y1'))).toBeCloseTo(240, 6);
    const sun = img().querySelector('[data-chart="返照"][data-body="Sun"]'), moon = img().querySelector('[data-chart="返照"][data-body="Moon"]');
    expect(sun?.getAttribute('data-longitude')).toBe('359.800000'); expect(moon?.getAttribute('data-longitude')).toBe('0.200000');
    expect(moon?.getAttribute('data-display-angle')).not.toBe('0.200000');
    expect(sun?.querySelector('circle')).toBeTruthy(); expect(moon?.querySelector('line')).toBeTruthy();
  });

  it('两种内圈布局均按参考盘的逆时针黄经方向定位星体', () => {
    const data = { chart: { objects: [{ id: 'Asc', lon: 0 }, { id: 'Sun', lon: 90 }], houses } };
    const { rerender } = render(<AstroReturnComparisonWheel natal={data} returned={data} />);
    for (const ring of ['返照', '本命']) expect(Number(document.querySelector(`[data-chart="${ring}"][data-body="Sun"] circle`)?.getAttribute('cy'))).toBeGreaterThan(240);
    rerender(<AstroReturnComparisonWheel natal={data} returned={data} returnInside={false} />);
    for (const ring of ['返照', '本命']) expect(Number(document.querySelector(`[data-chart="${ring}"][data-body="Sun"] circle`)?.getAttribute('cy'))).toBeGreaterThan(240);
  });

  it('太阳弧完整31项及密集特殊点的标记使用真实黄经，文字避让不越过整圈', () => {
    const ids = ['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Pluto', 'Chiron', 'North Node', 'South Node', 'Syzygy', 'Pars Fortuna', 'Dark Moon', 'Purple Clouds', 'Pholus', 'Ceres', 'Pallas', 'Juno', 'Vesta', 'Intp_Apog', 'Intp_Perg', 'MoonSun', 'SaturnMars', 'JupiterVenus', 'Asc', 'Desc', 'MC', 'IC'];
    const data = { chart: { objects: ids.map((id, i) => ({ id, lon: (20 + i * 0.004) % 360 })), houses } };
    const { rerender } = render(<AstroReturnComparisonWheel natal={data} returned={data} insideLabel="太阳弧" outsideLabel="本命" showDerivedPoints />);
    const svg = screen.getByRole('img'), inner = Array.from(svg.querySelectorAll('[data-chart="太阳弧"][data-body]'));
    expect(inner).toHaveLength(31);
    expect(svg.querySelectorAll('[data-body]')).toHaveLength(62);
    const labels = inner.map(e => Number(e.getAttribute('data-display-angle')));
    expect(new Set(labels)).toHaveProperty('size', 31);
    const sorted = [...labels].sort((a, b) => a - b);
    expect(Math.min(...sorted.map((a, i) => (sorted[(i + 1) % 31] - a + 360) % 360))).toBeGreaterThan(0.5);
    expect(inner.find(e => e.getAttribute('data-body') === 'MoonSun')?.getAttribute('data-longitude')).toBe((20 + 24 * 0.004).toFixed(6));
    rerender(<AstroReturnComparisonWheel natal={data} returned={data} insideLabel="太阳弧" outsideLabel="本命" />);
    expect(screen.getByRole('img').querySelectorAll('[data-body]')).toHaveLength(36);
  });

  it('太阳返照的原版3视图只绘制当前视图，内外圈设置以原版JSON包络保存并保留其他星运字段', async () => {
    localStorage.setItem(key, JSON.stringify({ v: 1, values: { yearBand: 'mean', solarReturnInverse: true, lunarReturnInverse: false } }));
    const view = render(<AstroSolarLunarReturnOriginalPanel type="solar" chart={natal} />);
    await waitFor(() => expect(returnViewOptionsCount()).toBe(3));
    expect(screen.getByRole('combobox', { name: '返照显示' })).toHaveAttribute('data-value', returnViewValue('返照盘'));
    changeReturnView('原命盘');
    expect(screen.getByLabelText('真实原命星盘')).toBeTruthy();
    expect(screen.getAllByTestId('single-natal-return-wheel')).toHaveLength(1);
    changeReturnView('对比盘');
    expect(screen.getByRole('img', { name: '返照原命双盘：内圈返照，外圈本命' })).toBeTruthy();
    chooseSelectValue('双盘内外圈', 'natal');
    expect(screen.getByRole('img', { name: '返照原命双盘：内圈本命，外圈返照' })).toBeTruthy();
    expect(JSON.parse(localStorage.getItem(key)!)).toEqual({ v: 1, values: { yearBand: 'mean', solarReturnInverse: false, lunarReturnInverse: false } });
    view.unmount();
    render(<AstroSolarLunarReturnOriginalPanel type="solar" chart={natal} />);
    await waitForReturnView('对比盘');
    changeReturnView('对比盘');
    expect(screen.getByRole('combobox', { name: '双盘内外圈' }).getAttribute('data-value')).toBe('natal');
  });

  it('独立的月返照内外圈设置不修改已保存的太阳返照选择', async () => {
    localStorage.setItem(key, JSON.stringify({ v: 1, values: { solarReturnInverse: false, lunarReturnInverse: true, minorVariant: 'sidereal' } }));
    render(<AstroSolarLunarReturnOriginalPanel type="lunar" chart={natal} />);
    await waitFor(() => expect(returnViewOptionsCount()).toBe(3));
    changeReturnView('对比盘');
    expect(screen.getByRole('combobox', { name: '双盘内外圈' }).getAttribute('data-value')).toBe('return');
    chooseSelectValue('双盘内外圈', 'natal');
    expect(JSON.parse(localStorage.getItem(key)!)).toEqual({ v: 1, values: { solarReturnInverse: false, lunarReturnInverse: false, minorVariant: 'sidereal' } });
  });

  it('切换月份后第二次返照消失时，页签自动回到第一返照而不显示过期双盘', async () => {
    vi.mocked(invokeUniversalBackendRpc).mockImplementation(async (_method, args: any) => panelReturn({ second: !/\/08\//.test(String(args.params.targetDate)) }));
    render(<AstroSolarLunarReturnOriginalPanel type="lunar" chart={natal} />);
    await waitFor(() => expect(returnViewOptionsCount()).toBe(5));
    changeReturnView('第二返照对比盘');
    fireEvent.click(screen.getByText('更多返照设置'));
    fireEvent.click(screen.getByText('直接输入日期和时间'));
    chooseSelectValue('月亮返照目标月份', '8');
    await waitFor(() => expect(returnViewOptionsCount()).toBe(3));
    expect(screen.getByRole('combobox', { name: '返照显示' })).toHaveAttribute('data-value', returnViewValue('返照盘'));
    expect(queryReturnViewOption('第二返照对比盘')).toBeNull();
  });

  it('月返照只有真实第二次返照数据时才显示5个页签；两次对比盘互不混用', async () => {
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue(panelReturn({ second: true, sunLon: 88, secondSun: 205 }));
    render(<AstroSolarLunarReturnOriginalPanel type="lunar" chart={natal} />);
    await waitFor(() => expect(returnViewOptionsCount()).toBe(5));
    expect(returnViewOption('第二返照对比盘')).toBeTruthy();
    changeReturnView('第二返照对比盘');
    expect(screen.getByRole('img').querySelector('[data-chart="返照"][data-body="Sun"]')?.getAttribute('data-longitude')).toBe('205.000000');
    changeReturnView('对比盘');
    expect(screen.getByRole('img').querySelector('[data-chart="返照"][data-body="Sun"]')?.getAttribute('data-longitude')).toBe('88.000000');
    expect(invokeUniversalBackendRpc).toHaveBeenCalledTimes(1);
  });
});

describe('太阳月亮返照：契约层精确时刻与原生返照盘', () => {
  const natal = {
    kind: 'astrology', name: '本命',
    params: { date: '1990-02-28', time: '23:31:00', zone: '+08:00', lat: 0, lon: 0, hsys: 24, zodiacal: 1, siderealAyanamsa: 'true_citra', pdTimeKey: 'Naibod' },
    result: { chart: { objects: [{ id: 'Sun', lon: 300 }, { id: 'Moon', lon: 180 }, { id: 'Venus', lon: 240 }] } },
  };
  const returnWheel = (sunLon: number) => ({ objects: [{ id: 'Sun', lon: sunLon }, { id: 'Moon', lon: 180 }, { id: 'Venus', lon: 239.5 }, { id: 'Asc', lon: 2.3195924 }], houses: [{ id: 'House1', lon: 0 }, { id: 'House2', lon: 30 }] });
  const contractReturn = (over: Record<string, any> = {}) => {
    const date = String(over.date ?? '2026-02-28 09:22:13'), [d, t] = date.split(' ');
    return {
      date, pos: { lat: 0, lon: 0 },
      chart: { objects: [{ id: 'Sun', lon: 300 }], aspects: [{ directId: 'Sun', objects: [{ natalId: 'Sun', aspect: 0, delta: 0 }] }] },
      dirParams: { date: d, time: t, zone: '+08:00', lat: '0n00', lon: '0e00', hsys: 24 },
      lots: [{ id: 'Pars Fortune', lon: 10 }],
      dirChart: { params: { birth: date }, chart: returnWheel(300), lots: [{ id: 'Pars Fortune', lon: 10 }, { id: 'Pars Spirit', lon: 20 }], aspects: { normalAsp: {}, immediateAsp: {}, signAsp: {} } },
      ...over,
    };
  };
  beforeEach(() => { vi.mocked(invokeUniversalBackendRpc).mockResolvedValue(contractReturn()); });

  it.each(['solar', 'lunar'] as const)('%s 返照传递实算本命的黄道名称', async type => {
    const chart = { ...natal, result: { ...natal.result, params: { zodiacal: 'Sidereal' } } };
    render(<AstroSolarLunarReturnOriginalPanel type={type} chart={chart} />);
    await waitFor(() => expect(invokeUniversalBackendRpc).toHaveBeenLastCalledWith('astro_predictive_native', expect.objectContaining({ params: expect.objectContaining({ returnType: type, zodiacal: 'Sidereal' }) })));
  });

  it('无真实本命经纬度时不向原生后端送出示例日期和固定相位', () => {
    render(<AstroSolarLunarReturnOriginalPanel type="solar" chart={{ ...natal, params: { date: '1990-02-28', time: '23:31:00', zone: '+08:00' } }} />);
    expect(screen.getByRole('status').textContent).toMatch(/真实本命/);
    expect(invokeUniversalBackendRpc).not.toHaveBeenCalled();
    expect(screen.queryByText('2024 年')).toBeNull(); expect(screen.queryByText('名望机运上升')).toBeNull();
  });

  it('原版太阳返照赤经落宫选项必须传到契约层，不能只更改界面标签', async () => {
    render(<AstroSolarLunarReturnOriginalPanel type="solar" chart={natal} />);
    await waitFor(() => expect(invokeUniversalBackendRpc).toHaveBeenCalled());
    fireEvent.click(screen.getByText('更多返照设置')); chooseSelectValue('返照落宫投影', 'withLatitude');
    await waitFor(() => expect(invokeUniversalBackendRpc).toHaveBeenLastCalledWith('astro_predictive_native', expect.objectContaining({ params: expect.objectContaining({ returnLatitudeMode: 'withLatitude' }) })));
  });

  it('返照地点时区可独立于出生地时区，真实坐标支持方位度分秒', async () => {
    vi.mocked(invokeUniversalBackendRpc).mockImplementation(async (_command, args: any) => {
      const date = String(args.params.targetDate).replace(/\//g, '-');
      return contractReturn({ date: `${date} 11:37:32`, dirParams: { date, time: '11:37:32', zone: args.params.returnZone, lat: args.params.lat, lon: args.params.lon } });
    });
    render(<AstroSolarLunarReturnOriginalPanel type="solar" chart={natal} />);
    await waitFor(() => expect(invokeUniversalBackendRpc).toHaveBeenCalled());
    fireEvent.click(screen.getByRole('checkbox', { name: '返照地点不同于本命地' }));
    fireEvent.change(screen.getByLabelText('返照地点纬度'), { target: { value: '31n14' } });
    fireEvent.change(screen.getByLabelText('返照地点经度'), { target: { value: '121e28' } });
    fireEvent.change(screen.getByLabelText('返照地点时区'), { target: { value: '+05:30' } });
    await waitFor(() => expect(invokeUniversalBackendRpc).toHaveBeenLastCalledWith('astro_predictive_native', expect.objectContaining({ params: expect.objectContaining({ returnZone: '+05:30', lat: 0, lon: 0, returnLat: '31n14', returnLon: '121e28' }) })));
    await waitFor(() => expect(screen.getByText(/返照地点时区 UTC\+05:30/)).toBeTruthy());
  });

  it('无效返照时区与地理坐标严禁调用原生求根', async () => {
    render(<AstroSolarLunarReturnOriginalPanel type="lunar" chart={natal} />);
    await waitFor(() => expect(invokeUniversalBackendRpc).toHaveBeenCalled());
    fireEvent.change(screen.getByLabelText('返照地点时区'), { target: { value: '+25:00' } });
    vi.mocked(invokeUniversalBackendRpc).mockClear();
    expect(screen.getByRole('alert').textContent).toContain('时区须为有效'); expect(invokeUniversalBackendRpc).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('返照地点时区'), { target: { value: '+08:00' } });
    fireEvent.click(screen.getByRole('checkbox', { name: '返照地点不同于本命地' }));
    fireEvent.change(screen.getByLabelText('返照地点纬度'), { target: { value: '92n00' } });
    fireEvent.change(screen.getByLabelText('返照地点经度'), { target: { value: '116e24' } });
    vi.mocked(invokeUniversalBackendRpc).mockClear();
    expect(screen.getByText(/请提供有效返照经纬度/)).toBeTruthy(); expect(invokeUniversalBackendRpc).not.toHaveBeenCalled();
  });

  it('同月第二次月返照使用契约层 secLuneReturn 自带 dirChart，不复制第一张盘', async () => {
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue(contractReturn({
      date: '2026-02-02 11:00:00', dirParams: { date: '2026-02-02', time: '11:00:00', zone: '+08:00' },
      dirChart: { params: {}, chart: returnWheel(180), lots: [{ id: 'Pars Fortune', lon: 11 }], aspects: {} },
      secLuneReturn: {
        date: '2026-02-28 19:30:00', pos: { lat: 0, lon: 0 }, dirParams: { date: '2026-02-28', time: '19:30:00', zone: '+08:00' },
        chart: { objects: [{ id: 'Moon', lon: 181 }], aspects: [] }, lots: [{ id: 'Pars Fortune', lon: 12 }],
        dirChart: { params: {}, chart: returnWheel(181), lots: [{ id: 'Pars Fortune', lon: 12 }], aspects: {} },
      },
    }));
    render(<AstroSolarLunarReturnOriginalPanel type="lunar" chart={natal} />);
    await waitFor(() => expect(screen.getByRole('region', { name: '同月第二次月亮返照' })).toBeTruthy());
    const secTable = screen.getByRole('table', { name: '第二次月返照星体黄经表' });
    expect(secTable).toBeTruthy(); expect(secTable.textContent).toContain('181.00000');
    expect(screen.getAllByTestId('original-return-wheel')).toHaveLength(1); expect(returnViewOptionsCount()).toBe(5);
    changeReturnView('第二返照盘'); expect(screen.getAllByTestId('original-return-wheel')).toHaveLength(1);
    changeReturnView('第二返照对比盘'); expect(screen.getByRole('img', { name: '返照原命双盘：内圈返照，外圈本命' })).toBeTruthy();
  });

  it('单月只存在一个月返照时不得复制第一张星盘伪造第二张', async () => {
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue(contractReturn({ date: '2026-02-02 11:00:00' }));
    render(<AstroSolarLunarReturnOriginalPanel type="lunar" chart={natal} />);
    await waitFor(() => expect(screen.getByRole('table', { name: '原生返照星体黄经表' })).toBeTruthy());
    expect(screen.queryByRole('region', { name: '同月第二次月亮返照' })).toBeNull(); expect(returnViewOptionsCount()).toBe(3);
  });

  it('太阳返照调用契约层，保留零坐标、24宫制和恒星岁差，返照盘直接用 dirChart', async () => {
    render(<AstroSolarLunarReturnOriginalPanel type="solar" chart={natal} />);
    await waitFor(() => expect(screen.getByTestId('original-return-wheel')).toBeTruthy());
    expect(invokeUniversalBackendRpc).toHaveBeenCalledWith('astro_predictive_native', expect.objectContaining({
      method: 'solar_lunar_return',
      params: expect.objectContaining({ lat: 0, lon: 0, hsys: 24, zodiacal: 1, siderealAyanamsa: 'true_citra', returnType: 'solar', solarReturnVariant: 'precise' }),
    }));
    expect(screen.getByRole('table', { name: '原生返照星体黄经表' }).textContent).toContain('300.00000');
    expect(screen.getByLabelText('真实返照本命相位')).toBeTruthy();
  });

  it('切换希腊式太阳返照会重新向 Rust 请求而不替换固定日期', async () => {
    render(<AstroSolarLunarReturnOriginalPanel type="solar" chart={natal} />);
    await waitFor(() => expect(invokeUniversalBackendRpc).toHaveBeenCalled());
    fireEvent.click(screen.getByText('更多返照设置')); chooseSelectValue('太阳返照流派', 'hellenistic');
    await waitFor(() => expect(invokeUniversalBackendRpc).toHaveBeenLastCalledWith('astro_predictive_native', expect.objectContaining({ params: expect.objectContaining({ solarReturnVariant: 'hellenistic' }) })));
  });

  it('月亮返照选择月份保留所选日期并携带真实本命', async () => {
    render(<AstroSolarLunarReturnOriginalPanel type="lunar" chart={natal} />);
    fireEvent.click(screen.getByText('更多返照设置')); fireEvent.click(screen.getByText('直接输入日期和时间'));
    chooseSelectValue('月亮返照目标月份', '8');
    await waitFor(() => expect(invokeUniversalBackendRpc).toHaveBeenLastCalledWith('astro_predictive_native', expect.objectContaining({ params: expect.objectContaining({ returnType: 'lunar', targetDate: expect.stringMatching(/\/08\/28$/) }) })));
  });

  it('恒星制所选岁差随请求透传，旧求根残差/Lahiri 注记不再出现', async () => {
    render(<AstroSolarLunarReturnOriginalPanel type="solar" chart={{ ...natal, params: { ...natal.params, siderealAyanamsa: 'fagan_bradley' } }} />);
    await waitFor(() => expect(screen.getByTestId('original-return-wheel')).toBeTruthy());
    expect(invokeUniversalBackendRpc).toHaveBeenCalledWith('astro_predictive_native', expect.objectContaining({ params: expect.objectContaining({ siderealAyanamsa: 'fagan_bradley' }) }));
    expect(screen.queryByRole('note')).toBeNull(); expect(screen.queryByText(/求根黄经残差/)).toBeNull();
  });

  it.each([
    ['时刻缺失', { date: undefined }],
    ['时刻不可解析', { date: 'not-a-date' }],
    ['缺少返照盘', { dirChart: undefined }],
    ['返照盘无星体', { dirChart: { params: {}, chart: { objects: [] }, lots: [] } }],
  ])('契约层回包%s时禁止伪装已验收星盘', async (_label, broken: any) => {
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue(contractReturn(broken));
    render(<AstroSolarLunarReturnOriginalPanel type="solar" chart={natal} />);
    expect((await screen.findByRole('alert')).textContent).toContain('返照计算暂未返回可解析的返照时刻与完整星盘');
    expect(screen.queryByRole('table', { name: '原生返照星体黄经表' })).toBeNull();
  });
});
