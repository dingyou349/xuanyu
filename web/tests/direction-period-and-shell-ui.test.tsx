import React, { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { balbillusV313, year129V313 } from './fixtures/v313-fixtures';
import { chooseSelectValue } from './helpers/select';
import { setTimedYear, setTimedPart, selectProfectionGrain } from './helpers/timedPredictive';
import { BALBILLUS_SUB_RULES } from '../src/ai/original/astro/balbillus';
import { YS129_SECT_START_LABEL, YS129_SUB_RULES } from '../src/ai/original/astro/yearSystem129';
import { __resetTechniqueSnapshots, loadTechniqueSnapshot, setDirectionSnapshotSource } from '../src/ai/techniqueSnapshots';
import { PdMobileFilterDrawer } from '../src/direction/components/PdModals';
import { AstroBalbillusOriginalPanel } from '../src/direction/AstroBalbillusOriginalPanel';
import { AstroDecennialsOriginalPanel } from '../src/direction/AstroDecennialsOriginalPanel';
import { AstroKeypointsOriginalPanel } from '../src/direction/AstroKeypointsOriginalPanel';
import { AstroLunationPhasePanel } from '../src/direction/AstroLunationPhasePanel';
import { AstroPlanetaryAgesOriginalPanel } from '../src/direction/AstroPlanetaryAgesOriginalPanel';
import { AstroTriplicityOriginalPanel } from '../src/direction/AstroTriplicityOriginalPanel';
import { AstroYearSystem129OriginalPanel } from '../src/direction/AstroYearSystem129OriginalPanel';
import { AstroWheel } from '../src/renderers/astro/AstroWheel';
import { AstroReturnComparisonWheel, referenceDoubleWheelGeometry } from '../src/direction/AstroReturnComparisonWheel';
import {
  originalPlanetaryAges, originalKeypoints, originalProfection, originalDerivedHouses,
  originalKlimata, originalEminence, originalThemaMundi, originalHellenisticLots,
} from '../src/direction/astroClassicalDerivedOriginal';
import {
  AstroProfectionOriginalPanel, AstroDerivedHousesOriginalPanel, AstroKlimataOriginalPanel,
  AstroEminenceOriginalPanel, AstroThemaMundiOriginalPanel, AstroHellenisticLotsOriginalPanel,
} from '../src/direction/AstroClassicalDerivedOriginalPanels';

const stubMobile = () => vi.stubGlobal('matchMedia', (query: string) => ({
  media: query, matches: query === '(max-width: 767px)',
  addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn(), dispatchEvent: vi.fn(),
}));
const refreshModule = (module: string) => {
  const detail: { module: string; snapshotText?: string } = { module };
  act(() => window.dispatchEvent(new CustomEvent('xuanyu:refresh-module-snapshot', { detail })));
  return detail.snapshotText || '';
};

beforeEach(() => { localStorage.clear(); __resetTechniqueSnapshots(); });
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); __resetTechniqueSnapshots(); });

describe('时主长选项移动端说明', () => {
  it('Balbillus 长子限选项在窄屏能显示完整当前内容，并随选择更新', () => {
    render(<AstroBalbillusOriginalPanel chart={balbillusV313.charts[0]} />);
    expect(screen.getByText(BALBILLUS_SUB_RULES.once, { selector: '.balbillus-choice-description' })).toBeTruthy();
    chooseSelectValue('巴尔比卢斯子限铺法', 'fill');
    expect(screen.getByText(BALBILLUS_SUB_RULES.fill, { selector: '.balbillus-choice-description' })).toBeTruthy();
  });

  it('129 年系统的长起点和子限选项在窄屏能显示完整当前内容', () => {
    render(<AstroYearSystem129OriginalPanel chart={year129V313.charts[0]} />);
    chooseSelectValue('129年系统起始星', 'sect');
    expect(screen.getByText(YS129_SECT_START_LABEL, { selector: '.balbillus-choice-description' })).toBeTruthy();
    expect(screen.getByText(YS129_SUB_RULES.days, { selector: '.balbillus-choice-description' })).toBeTruthy();
    chooseSelectValue('129年系统子限铺法', 'proportional');
    expect(screen.getByText(YS129_SUB_RULES.proportional, { selector: '.balbillus-choice-description' })).toBeTruthy();
  });
});

describe('时主工作台移动端抽屉', () => {
  const objects = [['Sun', 15], ['Moon', 100], ['Saturn', 280], ['Jupiter', 180], ['Mars', 65], ['Venus', 220], ['Mercury', 25]].map(([id, lon]) => ({ id, lon }));
  const chart = { params: { birth: '2000-01-01 12:00:00' }, result: { chart: { isDiurnal: true, objects } } };
  beforeEach(stubMobile);

  it.each([
    { name: '129年系统', tree: '129 年系统运期', select: '129年系统起始星', attr: 'data-year129-level', Panel: AstroYearSystem129OriginalPanel },
    { name: 'Balbillus', tree: 'Balbillus 运期', select: '巴尔比卢斯起运星', attr: 'data-balbillus-level', Panel: AstroBalbillusOriginalPanel },
  ])('$name 手机首屏可展开运期，参数改动更新结果并保留', ({ name, tree, select, attr, Panel }) => {
    render(<Panel chart={chart} />);
    let period = screen.getByRole('tree', { name: tree });
    expect(period).toBeVisible();
    expect(screen.queryByRole('combobox', { name: select })).toBeNull();
    let first = period.querySelector(`[${attr}="1"]`) as HTMLElement;
    fireEvent.click(within(first).getByRole('button', { name: /展开 第1/ }));
    expect(first.querySelector(`[${attr}="2"]`)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: `${name}参数` }));
    const settings = screen.getByRole('dialog', { name: `${name}参数` });
    chooseSelectValue(select, 'Moon');
    fireEvent.click(within(settings).getByRole('button', { name: '关闭' }));
    period = screen.getByRole('tree', { name: tree });
    first = period.querySelector(`[${attr}="1"]`) as HTMLElement;
    expect(first.textContent).toContain('月');
    expect(first.querySelector(`[${attr}="2"]`)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: `${name}参数` }));
    expect(screen.getByRole('combobox', { name: select })).toHaveAttribute('data-value', 'Moon');
  });

  it.each([
    { name: '129年系统', Panel: AstroYearSystem129OriginalPanel },
    { name: 'Balbillus', Panel: AstroBalbillusOriginalPanel },
  ])('$name 缺少盘时在首屏说明', ({ name, Panel }) => {
    render(<Panel chart={{}} />);
    expect(screen.getByRole('status')).toHaveTextContent('缺少真实本命行星位置');
    expect(screen.getByRole('button', { name: `${name}参数` })).toBeVisible();
  });
});

describe('手机主限参数抽屉', () => {
  function Fixture({ onApply = () => {} }: { onApply?: () => void }) {
    const [open, setOpen] = useState(false);
    const noop = () => {};
    return <>
      <button onClick={() => setOpen(true)}>打开参数</button>
      <PdMobileFilterDrawer isOpen={open} onClose={() => setOpen(false)}
        pdPreset="default" handlePresetChange={noop} pdProjection="ptolemy" setPdProjection={noop}
        pdGeometry="improved" setPdGeometry={noop} pdParallel={false} pdFrame="alcabitius" setPdFrame={noop}
        pdFramework="aspect" setPdFramework={noop} pdTimeKey="Ptolemy" setPdTimeKey={noop}
        pdTimeKeyCustom={null} setPdTimeKeyCustom={noop} pdType={0} setPdType={noop}
        pdDirect={true} setPdDirect={noop} pdConverse={true} setPdConverse={noop}
        pdYears={100} setPdYears={noop} checkPresetSync={noop} setDirty={noop} loading={false}
        onOpenExtension={noop} onOpenColumns={noop} onApply={onApply} />
    </>;
  }

  it('打开后收纳焦点和页面滚动，Escape 关闭并将焦点交还入口', async () => {
    const apply = vi.fn();
    render(<Fixture onApply={apply} />);
    const trigger = screen.getByRole('button', { name: '打开参数' });
    trigger.focus();
    fireEvent.click(trigger);
    const dialog = screen.getByRole('dialog', { name: '主限法运算参数配置' });
    await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    for (const name of ['手机主限流派预设', '手机主限弧算法', '手机主限盘面宫制']) expect(screen.getByRole('combobox', { name })).toBeTruthy();
    expect(document.body.style.overflow).toBe('hidden');
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(trigger));
    expect(document.body.style.overflow).not.toBe('hidden');
    expect(apply).not.toHaveBeenCalled();
  });

  it('确认后只计算一次并关闭抽屉', async () => {
    const apply = vi.fn();
    render(<Fixture onApply={apply} />);
    fireEvent.click(screen.getByRole('button', { name: '打开参数' }));
    fireEvent.click(screen.getByRole('button', { name: '确定并计算' }));
    expect(apply).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
});

describe('时主刷新来源门禁', () => {
  const objects = [['Sun', 15], ['Moon', 100], ['Mercury', 25], ['Venus', 220], ['Mars', 65], ['Jupiter', 180], ['Saturn', 290], ['Asc', 90]].map(([id, lon]) => ({ id, lon }));
  const chart = {
    kind: 'astrology', calculationId: 'current',
    params: { birth: '2000-01-01 12:00:00', date: '2000/01/01', time: '12:00:00', zone: '+08:00', lat: '39n54', lon: '116e24' },
    result: { chart: { isDiurnal: true, objects } },
  };
  beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-10-29T08:15:00Z')); });

  it.each([
    ['balbillus', AstroBalbillusOriginalPanel],
    ['decennials', AstroDecennialsOriginalPanel],
    ['keypoints', AstroKeypointsOriginalPanel],
    ['lunationphase', AstroLunationPhasePanel],
    ['planetaryages', AstroPlanetaryAgesOriginalPanel],
    ['triplicityrulers', AstroTriplicityOriginalPanel],
    ['yearsystem129', AstroYearSystem129OriginalPanel],
  ] as const)('%s refresh returns text only for the accepted source', async (module, Panel) => {
    setDirectionSnapshotSource(chart);
    render(<Panel chart={chart} />);
    await waitFor(() => expect(loadTechniqueSnapshot(module)?.content).toBeTruthy());
    const accepted = refreshModule(module);
    expect(accepted.trim()).toBe(loadTechniqueSnapshot(module)?.content);
    expect(accepted).not.toBe('');
    act(() => setDirectionSnapshotSource({ ...chart, calculationId: 'new' }));
    expect(refreshModule(module)).toBe('');
    expect(loadTechniqueSnapshot(module)?.invalidated).toBe(true);
    act(() => setDirectionSnapshotSource(null));
    expect(refreshModule(module)).toBe('');
  });
});

describe('星盘内外刻度线宽缩放', () => {
  it('内外刻度在画布缩小时保持一像素线宽', () => {
    const chart = {
      result: {
        chart: {
          objects: [{ id: 'Asc', lon: 0, sign: 'Aries', signlon: 0 }, { id: 'Desc', lon: 180, sign: 'Libra', signlon: 0 }, { id: 'MC', lon: 270, sign: 'Capricorn', signlon: 0 }, { id: 'IC', lon: 90, sign: 'Cancer', signlon: 0 }, { id: 'Sun', lon: 42, sign: 'Taurus', signlon: 12 }],
          houses: Array.from({ length: 12 }, (_, i) => ({ id: `House${i + 1}`, lon: i * 30 })),
        },
      },
    };
    let width = 800, resize = () => {};
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(() => ({ width, height: width } as DOMRect));
    vi.stubGlobal('ResizeObserver', class { constructor(callback: () => void) { resize = callback; } observe() {} disconnect() {} });
    const view = render(<AstroWheel chartData={chart} settings={{ showPlanets: true, outerDegreeTicks: true, innerDegreeTicks: true, referenceAspects: { enabled: [], includeOuter: false } }} />);
    const svg = view.container.querySelector('svg.pc-astro-svg')!;
    for (const band of ['outer', 'inner']) expect(svg.querySelectorAll(`[data-degree-tick="${band}"]`)).toHaveLength(360);
    width = 600; act(() => resize());
    for (const band of ['outer', 'inner']) expect(Number(svg.querySelector(`[data-degree-tick="${band}"]`)!.getAttribute('stroke-width')) * width / 800).toBeCloseTo(1);
  });
});

describe('双盘阅读空间', () => {
  const houses = Array.from({ length: 12 }, (_, i) => ({ id: `House${i + 1}`, lon: i * 30 }));
  const radius = (element: Element) => Math.hypot(Number(element.getAttribute('x')) - 240, Number(element.getAttribute('y')) - 240);

  it('密集标签避让保持相位线端点朝向真实经度', () => {
    const data = { result: { chart: { objects: [{ id: 'Sun', lon: 20 }, { id: 'Moon', lon: 21 }], houses }, aspects: { normalAsp: { Sun: { Exact: [{ id: 'Moon', asp: 0 }] } } } } };
    render(<AstroReturnComparisonWheel natal={data} returned={data} referenceLayout showPointDegrees showNatalAspects />);
    const svg = screen.getByRole('img'), line = svg.querySelector('[data-inner-aspect] line')!;
    expect(Number(svg.querySelector('[data-chart="返照"][data-body="Sun"]')!.getAttribute('data-display-angle'))).not.toBe(20);
    const angle = (180 - 20) * Math.PI / 180, r = referenceDoubleWheelGeometry(856, true).houseInner;
    expect(Number(line.getAttribute('x1'))).toBeCloseTo(240 + Math.cos(angle) * r, 5);
    expect(Number(line.getAttribute('y1'))).toBeCloseTo(240 + Math.sin(angle) * r, 5);
  });

  it.each([504, 692, 856])('%i 像素盘的度分和运动标记留在星体带内', size => {
    vi.spyOn(SVGSVGElement.prototype, 'getBoundingClientRect').mockReturnValue({ width: size, height: size } as DOMRect);
    const data = { chart: { objects: [{ id: 'Sun', lon: 20, lonspeed: -1 }, { id: 'Moon', lon: 21, stationState: 'S' }], houses } };
    render(<AstroReturnComparisonWheel natal={data} returned={data} referenceLayout showPointDegrees chartFlags={[1, 256, 1024]} />);
    const geometry = referenceDoubleWheelGeometry(size, true, true);
    for (const point of screen.getByRole('img').querySelectorAll('[data-chart="返照"]')) {
      for (const label of point.querySelectorAll('[data-point-glyph],[data-point-position] text,[data-point-motion]')) {
        expect(radius(label)).toBeGreaterThan(geometry.houseOuter + 3 * geometry.scale);
      }
    }
  });

  it('密集标签绕圈避让后仍有间距，落点保留真实黄经', () => {
    const ids = ['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Pluto', 'North Node', 'South Node', 'Chiron', 'Asc', 'MC',
      'Desc', 'IC', 'Syzygy', 'Pars Fortuna', 'Dark Moon', 'Purple Clouds', 'Pholus', 'Ceres', 'Pallas', 'Juno', 'Vesta', 'Intp_Apog', 'Intp_Perg', 'MoonSun', 'SaturnMars', 'JupiterVenus'];
    render(<AstroReturnComparisonWheel natal={{ chart: { objects: ids.map((id, i) => ({ id, lon: 20 + i * .01 })), houses } }} returned={{ chart: { objects: ids.map((id, i) => ({ id, lon: 20 + i * .01 })), houses } }} referenceLayout showDerivedPoints showPointDegrees />);
    const points = Array.from(screen.getByRole('img').querySelectorAll('[data-chart="返照"]'));
    expect(points).toHaveLength(ids.length);
    const angles = points.map(p => Number(p.getAttribute('data-display-angle'))).sort((a, b) => a - b);
    expect(Math.min(...angles.map((angle, i) => (angles[(i + 1) % angles.length] - angle + 360) % 360))).toBeGreaterThan(10);
    for (const [i, point] of points.entries()) {
      expect(point.getAttribute('data-longitude')).toBe((20 + i * .01).toFixed(6));
      expect(point.querySelector('[data-point-anchor]')).toBeTruthy();
    }
  });
});

describe('古典派生与古法宫位算法及面板', () => {
  const objects = [['Sun', 15], ['Moon', 100], ['Saturn', 280], ['Jupiter', 180], ['Mars', 65], ['Venus', 220], ['Mercury', 25]]
    .map(([id, lon], i) => ({ id, lon, sign: ['Aries', 'Cancer', 'Capricorn', 'Libra', 'Gemini', 'Scorpio', 'Aries'][i], house: String(i + 1) }));
  const houses = Array.from({ length: 12 }, (_, i) => ({
    id: `House${i + 1}`, lon: (90 + i * 30) % 360,
    sign: ['Cancer', 'Leo', 'Virgo', 'Libra', 'Scorpio', 'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces', 'Aries', 'Taurus', 'Gemini'][i],
  }));
  const chart = {
    params: { birth: '2000-01-01 12:00:00', date: '2000/01/01', time: '12:00:00', zone: '+08:00', lat: '31n14', lon: '121e28', hsys: 0 },
    result: { chart: { isDiurnal: true, objects, houses, angles: [{ id: 'Asc', lon: 90 }, { id: 'MC', lon: 270 }] } },
  };

  describe('Ages of Man 人生七阶段', () => {
    it('真实年龄与本命星号对照，而不是静态假出生年', () => {
      const r = originalPlanetaryAges(chart, new Date('2026-06-01T12:00:00Z'))!;
      expect(r.curAge).toBeGreaterThan(26);
      expect(r.curAge).toBeLessThan(27);
      expect(r.bands.map(x => x.planet)).toEqual(['Moon', 'Mercury', 'Venus', 'Sun', 'Mars', 'Jupiter', 'Saturn']);
      expect(r.bands.find(x => x.active)?.planet).toBe('Sun');
      expect(r.bands[0].sign).toBe('Cancer');
      expect(originalPlanetaryAges({})).toBeNull();
    });
  });

  describe('Keypoints120 数字相位七星倍数系统', () => {
    it('120年身命双起点、位置数与七星小年各自不混同', () => {
      const soul = originalKeypoints(chart, { mode: 'soul', maxAge: 120 })!;
      expect(soul.positions).toHaveLength(7);
      expect(soul.releaseSignIdx).toBe(3);
      expect(soul.positions.find(x => x.planet === 'Sun')?.k).toBe(10);
      expect(soul.positions.find(x => x.planet === 'Moon')?.k).toBe(1);
      const age10 = soul.rows.find(x => x.age === 10)!;
      expect(age10.posActive.map(x => x.planet)).toContain('Sun');
      expect(age10.posActive.map(x => x.planet)).toContain('Moon');
      expect(age10.tableActive.map(x => x.planet)).toContain('Venus');
      expect(soul.rows.at(-1)?.age).toBe(120);
      const body = originalKeypoints(chart, { mode: 'body', maxAge: 30 })!;
      expect(body.releaseSignIdx).toBe(3);
      expect(body.rows.at(-1)!.age).toBeLessThanOrEqual(30);
      expect(originalKeypoints({})).toBeNull();
    });
    it('两套释放点可在真实页面切换并显示完整周期', () => {
      render(<AstroKeypointsOriginalPanel chart={chart} />);
      expect(screen.getByLabelText('120年数字相位关键点')).toBeTruthy();
      fireEvent.change(screen.getByLabelText('数字相位释放点'), { target: { value: 'body' } });
      expect(screen.getAllByTestId('keypoints-row').at(-1)?.textContent).toContain('120');
      expect(screen.getAllByRole('row').length).toBeGreaterThan(3);
    });
  });

  describe('Profection 多起点与年/月/日真实前端派生', () => {
    it('年度轮宫与月限加一、日限2.5天一座逐项原版', () => {
      const y = originalProfection(chart, '2026-01-01', 'y', 'asc')!;
      expect(y.ageYears).toBe(26); expect(y.startSignIdx).toBe(3); expect(y.yearSignIdx).toBe(5); expect(y.yearHouse).toBe(3);
      expect(y.sign).toBe('Virgo'); expect(y.rulerId).toBe('Mercury');
      const m = originalProfection(chart, '2026-02-04', 'm', 'asc')!;
      expect(m.signIdx).not.toBe(m.yearSignIdx);
      const d = originalProfection(chart, '2026-02-06', 'd', 'asc')!;
      expect(d.house).toBeGreaterThanOrEqual(1); expect(d.house).toBeLessThanOrEqual(12);
      expect(originalProfection(chart, '2026-01-01', 'y', 'moon')!.startSignIdx).toBe(3);
      expect(originalProfection(chart, '2026-01-01', 'y', 'fortune')).toBeNull();
      expect(originalProfection({}, '2026-01-01')).toBeNull();
    });
    it('粒度与起点能真实重算，不虚构福点', () => {
      render(<AstroProfectionOriginalPanel chart={chart} />);
      setTimedYear('小限', 2026); setTimedPart('小限', '月份', '2'); setTimedPart('小限', '日期', '6');
      fireEvent.click(screen.getByRole('button', { name: '确定' }));
      selectProfectionGrain('d');
      expect(screen.getByText(/当前日小限/)).toBeTruthy();
      chooseSelectValue('小限起算点', 'fortune');
      expect(screen.getByText(/缺少所选起点黄经/)).toBeTruthy();
    });
    it('七阶段面板不使用默认生日', () => {
      render(<AstroPlanetaryAgesOriginalPanel chart={chart} />);
      expect(screen.getAllByRole('row')).toHaveLength(8);
    });
  });

  describe('Derived Houses 派生宫转宫算法与面板', () => {
    it('严格以所选宫位为第1宫重派十二宫，整宫制判定与落星完全吻合', () => {
      const d1 = originalDerivedHouses(chart, 1)!;
      expect(d1).not.toBeNull(); expect(d1.isWhole).toBe(true); expect(d1.rows).toHaveLength(12);
      expect(d1.rows[0].topic).toBe('命宫·自我'); expect(d1.rows[0].origin).toBe(1);
      const d4 = originalDerivedHouses(chart, 4)!;
      expect(d4.base).toBe(4); expect(d4.rows[0].origin).toBe(4); expect(d4.rows[0].topic).toBe('命宫·自我'); expect(d4.rows[3].origin).toBe(7);
      expect(originalDerivedHouses({})).toBeNull();
      expect(originalDerivedHouses({ result: { chart: { objects: [] } } })).toBeNull();
    });
    it('派生宫面板支持预设快速切换与整宫标注', () => {
      render(<AstroDerivedHousesOriginalPanel chart={chart} />);
      expect(screen.getByLabelText('派生宫转宫')).toBeTruthy();
      expect(screen.getByText(/父母 \(田4\)/)).toBeTruthy();
      fireEvent.click(screen.getByText(/父母 \(田4\)/));
      expect(screen.getByText('4')).toBeTruthy();
      expect(screen.getByText(/以原第/)).toBeTruthy();
    });
    it('派生宫面板在无数据时Fail-Closed', () => {
      render(<AstroDerivedHousesOriginalPanel chart={{}} />);
      expect(screen.getByRole('status')).toHaveTextContent('缺少真实本命盘宫位或星体数据');
    });
  });

  describe('Klimata 七气候带与斜升时间算法与面板', () => {
    it('精确解析出生纬度归入气候带，并按闭式计算十二星座上升时度', () => {
      const k = originalKlimata(chart)!;
      expect(k).not.toBeNull(); expect(k.latDeg).toBeCloseTo(31.233, 2); expect(k.bands).toHaveLength(7);
      expect(k.currentBandIndex).toBe(2); expect(k.currentBand?.cityCn).toBe('亚历山大(下埃及)'); expect(k.currentBand?.longestDay).toBe(14);
      expect(k.obliqueAscensions).toHaveLength(12);
      expect(k.obliqueAscensions.reduce((acc, r) => acc + r.ascDeg, 0)).toBeCloseTo(360, 4);
      expect(k.obliqueAscensions[0].siderealHour).toBeCloseTo(k.obliqueAscensions[0].ascDeg / 15, 4);
      expect(originalKlimata({})).toBeNull();
    });
    it('气候带面板呈现七带与上升时度表格', () => {
      render(<AstroKlimataOriginalPanel chart={chart} />);
      expect(screen.getByLabelText('七气候带与斜升时间')).toBeTruthy();
      expect(screen.getAllByText(/亚历山大\(下埃及\)/).length).toBeGreaterThanOrEqual(1);
      expect(screen.getByText(/最长白昼：14 小时/)).toBeTruthy();
    });
    it('气候带面板在无纬度时给出明确提示', () => {
      render(<AstroKlimataOriginalPanel chart={{ params: {} }} />);
      expect(screen.getByRole('status')).toHaveTextContent('缺少真实出生地理纬度');
    });
  });

  describe('Eminence 希腊显赫格局计分算法与面板', () => {
    it('严格计算两光位置、福点主星、护卫、盘主五项指标总分', () => {
      const em = originalEminence(chart)!;
      expect(em).not.toBeNull(); expect(em.ok).toBe(true); expect(em.isDay).toBe(true); expect(em.rows).toHaveLength(5);
      expect(typeof em.total).toBe('number'); expect(em.total).toBeGreaterThanOrEqual(0); expect(em.total).toBeLessThanOrEqual(10);
      expect(['显赫', '显著', '平凡', '暗晦']).toContain(em.level);
      expect(originalEminence({})).toBeNull();
    });
    it('显赫面板正确展示总分等级与主宰分析', () => {
      render(<AstroEminenceOriginalPanel chart={chart} />);
      expect(screen.getByLabelText('显赫格局计分')).toBeTruthy();
      expect(screen.getByText(/昼生盘 \(区间光体：太阳 ☉\)/)).toBeTruthy();
      expect(screen.getAllByRole('row').length).toBeGreaterThan(5);
    });
    it('显赫面板缺少星体时提示数据不足', () => {
      render(<AstroEminenceOriginalPanel chart={{}} />);
      expect(screen.getByRole('status')).toHaveTextContent('缺少真实本命盘太阳、月亮或主要星体');
    });
  });

  describe('Thema Mundi 世界范式盘算法与面板', () => {
    it('正确输出巨蟹15度上升与七政各居本垣15度范式位', () => {
      const tm = originalThemaMundi();
      expect(tm.ascendant.sign).toBe('Cancer'); expect(tm.ascendant.deg).toBe(15); expect(tm.positions).toHaveLength(7); expect(tm.bullets).toHaveLength(3);
      const sun = tm.positions.find((p: any) => p.planetEn === 'Sun')!;
      expect(sun.deg).toBe(15); expect(sun.lon).toBe(135);
      const moon = tm.positions.find((p: any) => p.planetEn === 'Moon')!;
      expect(moon.deg).toBe(15); expect(moon.lon).toBe(105);
    });
    it('世界范式盘面板正常渲染七政与第一性原理', () => {
      render(<AstroThemaMundiOriginalPanel />);
      expect(screen.getByLabelText('世界范式盘')).toBeTruthy();
      expect(screen.getByText(/庙位由来/)).toBeTruthy();
      expect(screen.getByText(/相位语义/)).toBeTruthy();
      expect(screen.getByText(/坏宫由来/)).toBeTruthy();
    });
  });

  describe('Hellenistic & Arabic Lots 希腊虚点与阿拉伯点', () => {
    it('严格按古典保卢斯昼夜反转公式求取11大虚点坐标', () => {
      const lots = originalHellenisticLots(chart)!;
      expect(lots).not.toBeNull(); expect(lots.isDiurnal).toBe(true); expect(lots.ascLon).toBe(90); expect(lots.lots.length).toBeGreaterThanOrEqual(9);
      const fortune = lots.lots.find((l: any) => l.id === 'Pars Fortuna')!;
      expect(fortune.lon).toBeCloseTo(175, 2); expect(fortune.sign).toBe('Virgo'); expect(fortune.signlon).toBeCloseTo(25, 2);
      const spirit = lots.lots.find((l: any) => l.id === 'Pars Spirit')!;
      expect(spirit.lon).toBeCloseTo(5, 2); expect(spirit.sign).toBe('Aries');
      expect(originalHellenisticLots({})).toBeNull();
      expect(originalHellenisticLots({ result: { chart: { objects: [] } } })).toBeNull();
    });
    it('希腊虚点面板在Direction与Classical中均正常呈现整宫与界主', () => {
      render(<AstroHellenisticLotsOriginalPanel chart={chart} />);
      expect(screen.getByLabelText('希腊虚点与阿拉伯点')).toBeTruthy();
      expect(screen.getByText('幸运福点')).toBeTruthy();
      expect(screen.getByText('精神点')).toBeTruthy();
      expect(screen.getByText('爱欲点')).toBeTruthy();
    });
    it('虚点面板在缺少真实黄经时严格Fail-Closed', () => {
      render(<AstroHellenisticLotsOriginalPanel chart={{}} />);
      expect(screen.getByRole('status')).toHaveTextContent('缺少真实本命盘上升点或日月经度');
    });
  });
});
