import { chooseSelectElementValue, chooseSelectValue } from './helpers/select';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { AstroPlanetaryAgesOriginalPanel as DerivedPlanetaryAgesPanel } from '../src/direction/AstroClassicalDerivedOriginalPanels';
import { AstroPersianOriginalPanel } from '../src/direction/AstroPersianOriginalPanel';
import { AstroPlanetaryAgesOriginalPanel } from '../src/direction/AstroPlanetaryAgesOriginalPanel';
import { buildPersianHits, originalPersianDirection } from '../src/direction/persianSymbolicOriginal';
import { buildPlanetaryAges } from '../src/ai/original/predictive/planetaryAgesSnapshot';
import { sourceSignature } from '../src/ai/sourceIdentity';
import { __resetTechniqueSnapshots, loadTechniqueSnapshot, resolveTechniqueSnapshotForChart } from '../src/ai/techniqueSnapshots';
import { AstroDisplayStyleSection } from '../src/renderers/astroSettings/AstroDisplayStyleSection';
import { DEFAULT_ASTRO_SETTINGS } from '../src/renderers/astroSettings/astroSettingsConstants';
import { ChartDisplayOptions } from '../src/renderers/astroSettings/ChartDisplayOptions';

const agesObjects = [
  { id: 'Moon', lon: 100.9, sign: 'Cancer', signlon: 10.9 },
  { id: 'Mercury', lon: 25.5, sign: 'Aries', signlon: 25.5 },
  { id: 'Venus', lon: 220.5, sign: 'Scorpio', signlon: 10.5 },
  { id: 'Sun', lon: 15.9, sign: 'Aries', signlon: 15.9 },
  { id: 'Mars', lon: 65, sign: 'Gemini', signlon: 5 },
  { id: 'Jupiter', lon: 180, sign: 'Libra', signlon: 0 },
  { id: 'Saturn', lon: 280, sign: 'Capricorn', signlon: 10 },
];
const agesHouses = Array.from({ length: 12 }, (_, i) => ({ id: `House${i + 1}`, lon: (90 + i * 30) % 360 }));
const agesChart = { params: { birth: '2000-01-01 12:00:00' }, result: { chart: { isDiurnal: true, objects: agesObjects, houses: agesHouses } } };

describe('波斯象征向运与应期原版计算', () => {
  const sample = {
    params: { date: '2000-01-01', time: '12:00:00' },
    result: {
      chart: {
        objects: [{ id: 'Sun', lon: 359.6 }, { id: 'Moon', lon: 4.5 }, { id: 'Mercury', lon: 65 }, { id: 'North Node', lon: 90 }, { id: 'South Node', lon: 270 }],
        angles: [{ id: 'Asc', lon: 18 }, { id: 'MC', lon: 292 }],
      },
    },
  };
  const args = { age: 1, rate: 'persian' as const, direction: 'direct' as const, orb: 1, nodeRetrograde: false };

  describe('波斯象征向运·Windows original symbolicdir.py 9–94', () => {
    it('原版三个年弧以及顺逆方向：只移动对象不移动宫头四轴', () => {
      const direct = originalPersianDirection(sample, args)!;
      expect(direct.arc).toBe(1);
      expect(direct.objects.find(x => x.id === 'Sun')?.lon).toBeCloseTo(.6);
      expect(direct.axes.find((x: any) => x.id === 'Asc')?.lon).toBe(18);
      expect(originalPersianDirection(sample, { ...args, direction: 'converse' })!.arc).toBe(-1);
      expect(originalPersianDirection(sample, { ...args, direction: 'converse' })!.objects.find(x => x.id === 'Sun')?.lon).toBeCloseTo(358.6);
      expect(originalPersianDirection(sample, { ...args, rate: 'prophected' })!.arc).toBe(30);
      expect(originalPersianDirection(sample, { ...args, rate: 'naibod' })!.arc).toBeCloseTo(.9856473, 9);
    });
    it('修复原版0度跨越合相、135与225补角，交点单独逆移', () => {
      expect((originalPersianDirection(sample, args)!.aspects.find(x => x.directId === 'Sun')?.objects || []).some(x => x.natalId === 'Sun' && x.aspect === 0)).toBe(false);
      expect(originalPersianDirection(sample, { ...args, age: .7 })!.aspects.find(x => x.directId === 'Sun')?.objects.some(x => x.natalId === 'Sun' && x.aspect === 0)).toBe(true);
      const reverse = originalPersianDirection(sample, { ...args, nodeRetrograde: true })!;
      expect(reverse.objects.find(x => x.id === 'North Node')?.lon).toBe(89);
      expect(reverse.objects.find(x => x.id === 'South Node')?.lon).toBe(269);
    });
    it('移动端源输入无真实本命盘则拒绝伪造返回', () => {
      expect(originalPersianDirection({}, args)).toBeNull();
      render(<AstroPersianOriginalPanel chart={sample} />);
      expect(screen.getByLabelText('波斯向运完整象征方向')).toBeTruthy();
      fireEvent.change(screen.getByLabelText('波斯向运目标年龄'), { target: { value: '1' } });
      chooseSelectValue('波斯向运年弧口径', 'naibod');
      chooseSelectValue('波斯向运方向', 'converse');
      expect(screen.getByRole('status').textContent).toContain('不能从固定大中小年限表模拟');
      expect(screen.queryByText(/0.985647°/)).toBeNull();
    });
  });

  describe('波斯向运应期年表 · 原版 AstroPersianDirected.js buildPersianHits', () => {
    it('独立公元前纪元与负年份输入生成同一应期日期', () => {
      const bce = { ...sample, params: { date: '0300/04/09', time: '12:00:00', ad: -1 } };
      const signed = { ...sample, params: { date: '-0300/04/09', time: '12:00:00', ad: 1 } };
      const plus = { ...sample, params: { birth: '+0300-04-09 12:00:00', ad: -1 } };
      const options = { rateKey: 'persian' as const, maxYears: 90, direction: 'direct' as const };
      const bceHit = buildPersianHits(bce, options).find(h => h.promittor === 'Sun' && h.significator === 'Moon' && h.aspect === 0);
      const signedHit = buildPersianHits(signed, options).find(h => h.promittor === 'Sun' && h.significator === 'Moon' && h.aspect === 0);
      expect(bceHit?.date).toBe(signedHit?.date);
      expect(buildPersianHits(plus, options).find(h => h.promittor === 'Sun' && h.significator === 'Moon' && h.aspect === 0)?.date).toBe(signedHit?.date);
      expect(bceHit?.date).toMatch(/^-/);
    });
    it('七政以 0/60/90/120/180 触及本命星体，年龄为 (targetLon-p)/rate 且按上限截断', () => {
      const hits = buildPersianHits(sample, { rateKey: 'persian', maxYears: 200, direction: 'direct' });
      expect(hits.filter(h => h.promittor === 'Sun' && h.significator === 'Moon').map(h => h.age)).toEqual([4.9, 64.9, 94.9, 124.9, 184.9]);
      expect(hits.every(h => h.age <= 200)).toBe(true);
      expect(hits.every(h => [0, 60, 90, 120, 180].includes(h.aspect))).toBe(true);
      expect(hits.map(h => h.age)).toEqual([...hits.map(h => h.age)].sort((a, b) => a - b));
      expect(hits.find(h => h.promittor === 'Sun' && h.significator === 'Moon' && h.age === 4.9)!.date).toMatch(/^2004-\d{2}-\d{2}$/);
    });
    it('速率>1°/年时按 arc+360k 逐周取应期（Prophected 多周）', () => {
      const sunMoon = buildPersianHits(sample, { rateKey: 'prophected', maxYears: 200, direction: 'direct' })
        .filter(h => h.promittor === 'Sun' && h.significator === 'Moon' && h.aspect === 0).map(h => h.age);
      expect(sunMoon.length).toBeGreaterThan(5);
      expect(sunMoon[0]).toBeCloseTo(0.16, 2);
      expect(sunMoon[1] - sunMoon[0]).toBeCloseTo(12, 1);
    });
    it('方向反向与上限都会改变应期集合；无真实星体则返回空表', () => {
      const direct = buildPersianHits(sample, { rateKey: 'persian', maxYears: 90, direction: 'direct' });
      const converse = buildPersianHits(sample, { rateKey: 'persian', maxYears: 90, direction: 'converse' });
      expect(converse.map(h => h.age)).not.toEqual(direct.map(h => h.age));
      expect(buildPersianHits({}, { rateKey: 'persian', maxYears: 90, direction: 'direct' })).toEqual([]);
      expect(buildPersianHits(sample, { rateKey: 'persian', maxYears: 50, direction: 'direct' }).every(h => h.age <= 50)).toBe(true);
    });
  });
});

const initAgesTimers = (iso?: [number, number, number, number, number]) => {
  localStorage.clear();
  __resetTechniqueSnapshots();
  vi.useFakeTimers();
  if (iso) vi.setSystemTime(new Date(...iso));
};

describe('行星年龄出生时刻边界', () => {
  beforeEach(() => initAgesTimers());
  afterEach(() => vi.useRealTimers());
  const activePlanet = () => within(screen.getByLabelText('人生七阶段')).getAllByRole('listitem').find(item => item.classList.contains('is-active'))?.getAttribute('data-age-planet');
  it.each([[4, 'Moon', 'Mercury'], [14, 'Mercury', 'Venus'], [22, 'Venus', 'Sun'], [41, 'Sun', 'Mars'], [56, 'Mars', 'Jupiter'], [68, 'Jupiter', 'Saturn']])(
    '满 %i 岁后切换年数档更新界面，显式刷新才更新快照',
    (age, previous, next) => {
      vi.setSystemTime(new Date(2000 + age, 0, 1, 11, 59, 59));
      render(<AstroPlanetaryAgesOriginalPanel chart={agesChart} />);
      expect(screen.getByText(`当前年龄：约 ${age - 1} 岁`)).toBeTruthy();
      expect(activePlanet()).toBe(previous);
      const originalSnapshot = loadTechniqueSnapshot('planetaryages')?.content;
      expect(originalSnapshot).toContain(`当前年龄：约 ${age - 1} 岁`);
      vi.setSystemTime(new Date(2000 + age, 0, 1, 12));
      fireEvent.click(screen.getByRole('radio', { name: '中年' }));
      expect(screen.getByRole('radio', { name: '中年' }).getAttribute('aria-checked')).toBe('true');
      expect(screen.getByText(`当前年龄：约 ${age} 岁`)).toBeTruthy();
      expect(activePlanet()).toBe(next);
      expect(loadTechniqueSnapshot('planetaryages')?.content).toBe(originalSnapshot);
      const detail: { module: string; snapshotText?: string } = { module: 'planetaryages' };
      window.dispatchEvent(new CustomEvent('xuanyu:refresh-module-snapshot', { detail }));
      expect(detail.snapshotText).toContain(`当前年龄：约 ${age} 岁`);
      expect(loadTechniqueSnapshot('planetaryages')?.content).toBe(detail.snapshotText?.trim());
    },
  );
});

describe('3.13.2 行星年龄右栏', () => {
  const compactChart = { params: { birth: '2000-01-01 12:00:00' }, result: { chart: { objects: [['Moon', 100], ['Mercury', 25], ['Venus', 220], ['Sun', 15], ['Mars', 65], ['Jupiter', 180], ['Saturn', 280]].map(([id, lon]) => ({ id, lon })) } } };
  beforeEach(() => initAgesTimers([2026, 5, 1, 12, 0]));
  afterEach(() => vi.useRealTimers());

    it('年数选择在七阶段和四档表之前，显示各阶段说明并同步高亮', () => {
      render(<AstroPlanetaryAgesOriginalPanel chart={compactChart} />);
      const workspace = screen.getByLabelText('托勒密七行星人生阶段');
      const side = screen.getByRole('region', { name: '行星年龄设置与阶段' });
      expect(workspace).toHaveAttribute('data-workbench-columns', 'chart-side');
      expect(workspace.children).toHaveLength(2);
      expect(workspace.lastElementChild).toBe(side);
      const options = within(side).getByRole('radiogroup', { name: '行星年数档' });
      const bands = within(side).getByLabelText('人生七阶段');
      const table = within(side).getByRole('table', { name: '行星年四档' });
      expect(options.compareDocumentPosition(bands) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(bands.compareDocumentPosition(table) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      const rows = within(bands).getAllByRole('listitem');
      expect(rows).toHaveLength(7);
      ['婴幼', '童年求学', '少年', '青壮', '中年', '老成', '暮年'].forEach((theme, index) => expect(rows[index].textContent).toContain(theme));
      expect(rows[3].textContent).toContain('日 · 当前');
      fireEvent.click(within(options).getByRole('radio', { name: '大年' }));
      expect(within(table).getAllByRole('cell').filter(cell => cell.getAttribute('data-active') === 'true')).toHaveLength(7);
    });
    it('未提供出生信息时保留说明和选择，但不推定当前年龄', () => {
      render(<AstroPlanetaryAgesOriginalPanel />);
      const side = screen.getByRole('region', { name: '行星年龄设置与阶段' });
      expect(within(side).queryByText(/当前年龄/)).toBeNull();
      expect(within(side).getByText(/婴幼/)).toBeTruthy();
      expect(within(side).getByRole('radio', { name: '小年' }).getAttribute('aria-checked')).toBe('true');
    });
  });

describe('行星年龄：原版七阶段与年数选档', () => {
  beforeEach(() => initAgesTimers([2026, 5, 1, 12, 0]));
  afterEach(() => vi.useRealTimers());

    it('呈现真实本命盘、七阶段落座和当前阶段，而不是内部说明横幅', () => {
      render(<DerivedPlanetaryAgesPanel chart={agesChart} />);
      expect(screen.getByLabelText('行星年龄本命盘').querySelector('svg')).toBeTruthy();
      const bands = within(screen.getByLabelText('人生七阶段')).getAllByRole('listitem');
      expect(bands).toHaveLength(7);
      expect(bands[0].textContent).toContain('0–4 岁');
      expect(bands[0].textContent).toContain('本命 巨蟹 10°');
      expect(bands[3].textContent).toContain('22–41 岁');
      expect(bands[3].textContent).toContain('日 · 当前');
      expect(bands[3].textContent).toContain('本命 牡羊 15°');
      expect(bands[6].textContent).toContain('68+ 岁');
      expect(screen.getByText('当前年龄：约 26 岁')).toBeTruthy();
      expect(screen.queryByText(/没有真实出生数据时不推定年龄/)).toBeNull();
      expect(loadTechniqueSnapshot('planetaryages')?.meta?.sourceSignature).toBe(sourceSignature(agesChart));
      expect(resolveTechniqueSnapshotForChart('planetaryages', agesChart)).not.toBeNull();
      expect(resolveTechniqueSnapshotForChart('planetaryages', { ...agesChart, params: { ...agesChart.params, lon: '121e16' } })).toBeNull();
    });
    it('四档七政数值与顺序一致，切换列并跨重新打开保存其他设置', () => {
      localStorage.setItem('horosa.direction.settings.v1', JSON.stringify({ v: 1, values: { minorVariant: 'sidereal', yearBand: 'mean' } }));
      const view = render(<DerivedPlanetaryAgesPanel chart={agesChart} />);
      const table = screen.getByRole('table', { name: '行星年四档' });
      const rows = within(table).getAllByRole('row');
      expect(rows).toHaveLength(8);
      expect(within(rows[1]).getAllByRole('cell').map(x => x.textContent)).toEqual(['30', '43.5', '57', '465']);
      expect(within(rows[7]).getAllByRole('cell').map(x => x.textContent)).toEqual(['25', '66.5', '108', '520']);
      expect(screen.getByRole('radio', { name: '中年' }).getAttribute('aria-checked')).toBe('true');
      for (const [label, key] of [['小年', 'least'], ['中年', 'mean'], ['大年', 'greater'], ['极大', 'greatest']]) {
        fireEvent.click(screen.getByRole('radio', { name: label }));
        expect(screen.getByRole('radio', { name: label }).getAttribute('aria-checked')).toBe('true');
        expect(within(table).getAllByRole('cell').filter(x => x.getAttribute('data-active') === 'true')).toHaveLength(7);
        expect(JSON.parse(localStorage.getItem('horosa.direction.settings.v1')!).values).toEqual({ minorVariant: 'sidereal', yearBand: key });
      }
      view.unmount(); render(<DerivedPlanetaryAgesPanel chart={agesChart} />);
      expect(screen.getByRole('radio', { name: '极大' }).getAttribute('aria-checked')).toBe('true');
    });
    it('没有出生日期仍显示固定七阶段和四档，但不推定年龄或星体位置', () => {
      render(<DerivedPlanetaryAgesPanel chart={{}} />);
      expect(within(screen.getByLabelText('人生七阶段')).getAllByRole('listitem')).toHaveLength(7);
      expect(screen.getByRole('table', { name: '行星年四档' })).toBeTruthy();
      expect(screen.queryByText(/当前年龄/)).toBeNull();
      expect(screen.queryByText(/本命 牡羊/)).toBeNull();
      expect(screen.getByRole('status').textContent).toContain('本命盘');
    });
    it('无效的年数设置回小年，重新选择后修复存储', () => {
      localStorage.setItem('horosa.direction.settings.v1', '{bad');
      render(<DerivedPlanetaryAgesPanel chart={agesChart} />);
      expect(screen.getByRole('radio', { name: '小年' }).getAttribute('aria-checked')).toBe('true');
      fireEvent.click(screen.getByRole('radio', { name: '大年' }));
      expect(JSON.parse(localStorage.getItem('horosa.direction.settings.v1')!).values.yearBand).toBe('greater');
    });
    it('移动端日期时间分字段的盘、换盘以及快照刷新均使用真实新数据', () => {
      const byParts = { params: { date: '2000/01/01', time: '12:00:00' }, chart: { objects: agesObjects, houses: agesHouses, isDiurnal: true } };
      const view = render(<DerivedPlanetaryAgesPanel chart={byParts} />);
      expect(screen.getByText('当前年龄：约 26 岁')).toBeTruthy();
      expect(screen.getByLabelText('行星年龄本命盘').querySelector('svg')).toBeTruthy();
      const next = { ...byParts, params: { date: '2010/01/01', time: '12:00:00' }, chart: { ...byParts.chart, objects: agesObjects.map(o => o.id === 'Moon' ? { ...o, sign: 'Leo', signlon: 7.8 } : o) } };
      view.rerender(<DerivedPlanetaryAgesPanel chart={next} />);
      expect(screen.getByText('当前年龄：约 16 岁')).toBeTruthy();
      expect(screen.getByText('本命 狮子 7°')).toBeTruthy();
      const detail: { module: string; snapshotText?: string } = { module: 'planetaryages' };
      window.dispatchEvent(new CustomEvent('xuanyu:refresh-module-snapshot', { detail }));
      expect(detail.snapshotText).toContain('当前年龄：约 16 岁');
      expect(detail.snapshotText).toContain('狮子 7°');
    });
    it('释义开关使用共享设置，触发七阶段行星释义', () => {
      render(<><ChartDisplayOptions /><DerivedPlanetaryAgesPanel chart={agesChart} /></>);
      const bands = screen.getByLabelText('人生七阶段');
      expect(within(bands).queryByRole('button', { name: '太阳释义' })).toBeNull();
      fireEvent.click(screen.getByRole('checkbox', { name: '是否显示星 / 宫 / 座 / 相释义' }));
      fireEvent.focus(within(bands).getByRole('button', { name: '太阳释义' }));
      expect(screen.getByRole('tooltip').textContent).toContain('只有我，没有对立');
      fireEvent.click(screen.getByRole('checkbox', { name: '是否显示星 / 宫 / 座 / 相释义' }));
      expect(screen.queryByRole('tooltip')).toBeNull();
    });
    it('本命盘随共享显示选项隐藏和恢复行星度数', () => {
      render(<><ChartDisplayOptions /><DerivedPlanetaryAgesPanel chart={agesChart} /></>);
      const wheel = screen.getByLabelText('行星年龄本命盘');
      expect(wheel.querySelector('[data-natal-planet-degree="Sun"]')).toBeTruthy();
      fireEvent.click(screen.getByRole('checkbox', { name: '行星度数' }));
      expect(wheel.querySelector('[data-natal-planet-degree="Sun"]')).toBeNull();
      fireEvent.click(screen.getByRole('checkbox', { name: '行星度数' }));
      expect(wheel.querySelector('[data-natal-planet-degree="Sun"]')).toBeTruthy();
    });
    it('共享盘面美术选项切换行星年龄盘，并在重开后保留选择', () => {
      const view = render(<><ChartDisplayOptions /><DerivedPlanetaryAgesPanel chart={agesChart} /></>);
      const selector = screen.getByRole('combobox', { name: '盘面美术' });
      expect(selector).toHaveAttribute('data-slot', 'select-trigger');
      expect(selector).toHaveAttribute('data-value', 'classic');
      for (const art of ['hellenistic', 'medieval', 'northIndian', 'southIndian']) {
        chooseSelectValue('盘面美术', art);
        expect(screen.getByLabelText('行星年龄本命盘').querySelector(`[data-art="${art}"]`)).toBeTruthy();
      }
      view.unmount(); render(<><ChartDisplayOptions /><DerivedPlanetaryAgesPanel chart={agesChart} /></>);
      expect(screen.getByRole('combobox', { name: '盘面美术' })).toHaveAttribute('data-value', 'southIndian');
      expect(screen.getByLabelText('行星年龄本命盘').querySelector('[data-art="southIndian"]')).toBeTruthy();
      chooseSelectValue('盘面美术', 'classic');
      expect(screen.getByLabelText('行星年龄本命盘').querySelector('svg.pc-astro-svg')).toBeTruthy();
    });
    it('本命侧栏和星运显示选项共享同一个盘面美术设置', () => {
      const update = vi.fn();
      render(<><AstroDisplayStyleSection settings={DEFAULT_ASTRO_SETTINGS} updateSetting={update} /><ChartDisplayOptions /><DerivedPlanetaryAgesPanel chart={agesChart} /></>);
      const [natal, direction] = screen.getAllByLabelText('盘面美术');
      fireEvent.click(natal);
      const option = within(screen.getByRole('listbox')).getByRole('option', { name: '中世纪盘' });
      fireEvent.pointerDown(option, { pointerType: 'mouse' }); fireEvent.click(option);
      expect(update).toHaveBeenCalledWith('wheelStyle', 'medieval');
      expect(direction).toHaveAttribute('data-value', 'medieval');
      expect(screen.getByLabelText('行星年龄本命盘').querySelector('[data-art="medieval"]')).toBeTruthy();
      chooseSelectElementValue(direction, 'northIndian');
      expect(natal).toHaveTextContent('北印度盘');
      expect(screen.getByLabelText('行星年龄本命盘').querySelector('[data-art="northIndian"]')).toBeTruthy();
    });
    it('方盘的手机位置列表与盘面一样保留角点和完整度数', () => {
      const squareChart = { ...agesChart, result: { ...agesChart.result, chart: { ...agesChart.result.chart, objects: [...agesObjects, { id: 'Asc', lon: 90, sign: 'Cancer', signlon: 0 }, { id: 'MC', lon: 0, sign: 'Aries', signlon: 0 }] }, lots: [{ id: 'Pars Spirit', name: '灵点', lon: 42, sign: 'Taurus', signlon: 12 }] } };
      localStorage.setItem('xuanyu.astro.visibleStars', JSON.stringify(['Sun']));
      localStorage.setItem('xuanyu.astro.visibleLots', JSON.stringify(['Pars Spirit']));
      localStorage.setItem('xuanyu.astro.chartDisplay', JSON.stringify([2, 16, 32, 128, 256]));
      localStorage.setItem('globalSetup', JSON.stringify({ wheelArt: 'southIndian' }));
      render(<DerivedPlanetaryAgesPanel chart={squareChart} />);
      const positions = screen.getByLabelText('手机星体位置');
      fireEvent.click(within(positions).getByText('查看星体位置'));
      const rows = within(positions).getAllByRole('listitem').map(row => row.textContent);
      expect(rows).toHaveLength(4);
      expect(rows.some(row => row?.includes('太阳') && row.includes('15º 54′'))).toBe(true);
      expect(rows.some(row => row?.includes('上升') && row.includes('0º 00′'))).toBe(true);
      expect(rows.some(row => row?.includes('天顶') && row.includes('0º 00′'))).toBe(true);
      expect(rows.some(row => row?.includes('灵点') && row.includes('12º 00′'))).toBe(true);
    });
    it('各年龄边界按实际出生时刻切换，不要求昼夜属性', () => {
      const srcObj = { params: agesChart.params, chart: { objects: agesObjects } };
      for (const [age, previous, next] of [[4, 'Moon', 'Mercury'], [14, 'Mercury', 'Venus'], [22, 'Venus', 'Sun'], [41, 'Sun', 'Mars'], [56, 'Mars', 'Jupiter'], [68, 'Jupiter', 'Saturn']] as const) {
        expect(buildPlanetaryAges(srcObj, new Date(2000 + age, 0, 1, 11, 59, 59)).bands.find(b => b.active)?.planet).toBe(previous);
        expect(buildPlanetaryAges(srcObj, new Date(2000 + age, 0, 1, 12)).bands.find(b => b.active)?.planet).toBe(next);
      }
      expect(buildPlanetaryAges({ params: {}, chart: { objects: agesObjects } }).curAge).toBeNull();
    });
    it('生日后切换年数档时更新当前年龄和主政阶段', () => {
      vi.setSystemTime(new Date(2004, 0, 1, 11, 59, 59));
      render(<DerivedPlanetaryAgesPanel chart={agesChart} />);
      expect(screen.getByText('当前年龄：约 3 岁')).toBeTruthy();
      expect(within(screen.getByLabelText('人生七阶段')).getAllByRole('listitem')[0].textContent).toContain('月 · 当前');
      vi.setSystemTime(new Date(2004, 0, 1, 12));
      fireEvent.click(screen.getByRole('radio', { name: '中年' }));
      expect(screen.getByText('当前年龄：约 4 岁')).toBeTruthy();
      expect(within(screen.getByLabelText('人生七阶段')).getAllByRole('listitem')[1].textContent).toContain('水 · 当前');
  });
});
