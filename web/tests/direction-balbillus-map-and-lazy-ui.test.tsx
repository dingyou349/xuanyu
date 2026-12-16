import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { balbillusV313 as oracle } from './fixtures/v313-fixtures';
import {
  BALBILLUS_YEAR_TYPES, buildBalbillusChildren, buildBalbillusContext,
  buildBalbillusRoots, buildBalbillusSnapshotText,
} from '../src/ai/original/astro/balbillus';
import { AstroBalbillusOriginalPanel } from '../src/direction/AstroBalbillusOriginalPanel';
import { __resetTechniqueSnapshots, loadTechniqueSnapshot } from '../src/ai/techniqueSnapshots';
import { writePlanetHouseInfo } from '../src/renderers/astroSettings/planetHouseInfoStore';
import { chooseOpenValue, chooseSelectValue, openSelect } from './helpers/select';
import { CityPickerModal } from '../src/components/CityPickerModal';
import { AstroDirectBoard } from '../src/direction/AstroDirectBoard';
import { WorkspaceChunk } from '../src/components/WorkspaceChunk';

const mocks = vi.hoisted(() => ({
  load: vi.fn(), reset: vi.fn(), events: {} as Record<string, (event: any) => void>,
  destroy: vi.fn(), marker: vi.fn(), center: vi.fn(), zoom: vi.fn(),
  loads: { michon: 0, declination: 0, givenyear: 0 },
  renders: { givenyear: vi.fn() },
  deferred: { resolve: undefined as (() => void) | undefined },
}));

vi.mock('../src/ai/original/astro/astroAiSnapshot', () => ({
  buildPredictiveBirthHeaderLines: () => [], buildCurrentMomentLines: () => [], buildMethodNoteLines: () => [],
}));
vi.mock('@amap/amap-jsapi-loader', () => ({ default: { load: mocks.load, reset: mocks.reset }, load: mocks.load }));
vi.mock('../src/direction/AstroMichonPanel', () => {
  mocks.loads.michon++;
  return { AstroMichonPanel: () => <div data-testid="michon" /> };
});
vi.mock('../src/direction/AstroDeclinationOriginalPanel', () => {
  mocks.loads.declination++;
  return { AstroDeclinationOriginalPanel: () => <div data-testid="declination" /> };
});
vi.mock('../src/direction/AstroGivenYearOriginalPanel', () => {
  mocks.loads.givenyear++;
  return {
    AstroGivenYearOriginalPanel: ({ chart }: { chart: { name: string } }) => {
      mocks.renders.givenyear();
      return <input aria-label="流年日期草稿" defaultValue={chart.name} />;
    },
  };
});
vi.mock('../src/direction/AstroPrimaryDirectionTable', () => ({ AstroPrimaryDirectionTable: () => <div>主限事件表</div> }));
vi.mock('../src/direction/AstroSolarArcOriginalPanel', async () => {
  await new Promise<void>(resolve => { mocks.deferred.resolve = resolve; });
  return { AstroSolarArcOriginalPanel: () => <div>太阳弧盘面</div> };
});

afterEach(() => {
  localStorage.clear();
  __resetTechniqueSnapshots();
});

describe('Balbillus 3.13 原版源码对照', () => {
  const pick = (n: any) => ({
    key: n.key, planet: n.planet, level: n.level, startDays: n.startDays,
    durDays: n.durDays, startDate: n.startDate, durYears: n.durYears, isLeaf: n.isLeaf,
  });
  beforeEach(() => { localStorage.clear(); __resetTechniqueSnapshots(); });

  it('逐项覆盖六种年制、两种距离、三种铺法、七个起始星和三个日期边界', () => {
    expect(BALBILLUS_YEAR_TYPES).toEqual(oracle.yearTypes);
    for (const expected of oracle.cases) {
      const chart = oracle.charts.find(c => c.name === expected.chart)!;
      const ctx = buildBalbillusContext(chart, expected.opts);
      const roots = buildBalbillusRoots(ctx);
      const children = roots.slice(0, 3).map((n: any) => buildBalbillusChildren(ctx, n));
      const grandchildren = children[0]?.[0] ? buildBalbillusChildren(ctx, children[0][0]) : [];
      const id = JSON.stringify({ chart: expected.chart, ...expected.opts });
      expect(ctx.order, id).toEqual(expected.order);
      expect(roots.map(pick), id).toEqual(expected.roots);
      expect(children.map((nodes: any[]) => nodes.map(pick)), id).toEqual(expected.children);
      expect(grandchildren.map(pick), id).toEqual(expected.grandchildren);
      if ('snapshot' in expected) expect(buildBalbillusSnapshotText(chart, expected.opts), id).toBe(expected.snapshot);
    }
  });

  it('页面切换铺法会更新子限和快照，四项设置可重新打开', () => {
    const chart = oracle.charts[0];
    const view = render(<AstroBalbillusOriginalPanel chart={chart} />);
    openSelect('巴尔比卢斯年制');
    expect(screen.getAllByRole('option').map(o => o.getAttribute('data-value'))).toEqual(['solar', 'sidereal', 'hellenistic', 'abumashar', 'mashaallah', 'bija']);
    chooseOpenValue('solar');
    openSelect('巴尔比卢斯子限铺法');
    expect(screen.getAllByRole('option').map(o => o.getAttribute('data-value'))).toEqual(['once', 'cycle', 'fill']);
    chooseOpenValue('once');
    const openFirst = () => {
      const root = screen.getByRole('tree').querySelector('[data-balbillus-level="1"]') as HTMLElement;
      fireEvent.click(within(root).getByRole('button', { name: /展开 第1层 第1段/ }));
      return root;
    };
    let root = openFirst();
    expect(root.querySelectorAll('[data-balbillus-level="2"]')).toHaveLength(7);
    chooseSelectValue('巴尔比卢斯子限铺法', 'cycle');
    root = openFirst();
    expect(root.querySelectorAll('[data-balbillus-level="2"]')).toHaveLength(13);
    expect(loadTechniqueSnapshot('balbillus')?.content).toContain('子限=循环');
    chooseSelectValue('巴尔比卢斯子限铺法', 'fill');
    root = openFirst();
    const nodes = root.querySelectorAll('[data-balbillus-level="2"]');
    expect(nodes).toHaveLength(7);
    expect(nodes[6].textContent).toContain('8.95 年');
    chooseSelectValue('巴尔比卢斯年制', 'bija');
    chooseSelectValue('巴尔比卢斯擢升距算法', 'forward');
    chooseSelectValue('巴尔比卢斯起运星', 'Moon');
    expect(JSON.parse(localStorage.getItem('horosa.direction.settings.v1')!).values).toMatchObject({
      balbillusYearType: 'bija', balbillusMode: 'forward', balbillusStartPlanet: 'Moon', balbillusSubRule: 'fill',
    });
    expect(loadTechniqueSnapshot('balbillus')?.content).toContain('Bija 修正年');
    view.unmount(); render(<AstroBalbillusOriginalPanel chart={chart} />);
    expect(screen.getByRole('combobox', { name: '巴尔比卢斯年制' })).toHaveAttribute('data-value', 'bija');
    expect(screen.getByRole('combobox', { name: '巴尔比卢斯子限铺法' })).toHaveAttribute('data-value', 'fill');
  });

  it('全局行星宫位开关在主限与展开的子限中实时生效', () => {
    const source = oracle.charts[0];
    const chart = { ...source, chart: { ...source.chart, objects: source.chart.objects.map(o => o.id === 'Sun' ? { ...o, house: 'House1', ruleHouses: ['House10'] } : o) } };
    render(<AstroBalbillusOriginalPanel chart={chart} />);
    const root = screen.getByRole('tree').querySelector('[data-balbillus-level="1"]') as HTMLElement;
    fireEvent.click(within(root).getByRole('button', { name: /展开 第1层 第1段/ }));
    expect(root.textContent).not.toContain('1th; 10R');
    act(() => writePlanetHouseInfo(true));
    expect(root.textContent?.match(/1th; 10R/g)).toHaveLength(2);
    act(() => writePlanetHouseInfo(false));
    expect(root.textContent).not.toContain('1th; 10R');
  });
});

describe('返照地图选点', () => {
  beforeEach(() => {
    localStorage.clear(); mocks.load.mockReset(); mocks.reset.mockReset(); mocks.destroy.mockReset();
    mocks.marker.mockReset(); mocks.center.mockReset(); mocks.zoom.mockReset(); mocks.events = {};
    class Map { on(name: string, fn: (e: any) => void) { mocks.events[name] = fn; } add() {} setCenter(v: any) { mocks.center(v); } setZoom(v: any) { mocks.zoom(v); } destroy() { mocks.destroy(); } }
    class Marker { setPosition(v: any) { mocks.marker(v); } }
    class AutoComplete { on(name: string, fn: (e: any) => void) { mocks.events[`auto:${name}`] = fn; } }
    mocks.load.mockResolvedValue({ Map, Marker, AutoComplete, plugin: (_names: any, callback: () => void) => callback() });
  });

  it('同意前不加载第三方地图，点击地图仅暂存，确认时返回参考 GPS 转换', async () => {
    const confirm = vi.fn();
    const { rerender } = render(<CityPickerModal staged isOpen initialLatitude={30} initialLongitude={120} onConfirm={confirm} onCancel={() => {}} />);
    expect(mocks.load).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: '同意并加载地图' }));
    await waitFor(() => expect(mocks.events.click).toBeTypeOf('function'));
    expect(localStorage.getItem('horosa.map.consent.v1')).toBe('1');
    act(() => mocks.events.click({ lnglat: { lat: 31.23, lng: 121.47 } }));
    expect(confirm).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: '确定' }));
    expect(confirm).toHaveBeenCalledWith(expect.objectContaining({ latitude: expect.closeTo(31.231919872760773, 7), longitude: expect.closeTo(121.4654508757591, 7) }));
    rerender(<CityPickerModal staged isOpen={false} initialLatitude={30} initialLongitude={120} onConfirm={confirm} onCancel={() => {}} />);
    expect(mocks.destroy).toHaveBeenCalledTimes(1);
  });

  it('地图地址搜索选择后暂存，取消不会回填', async () => {
    localStorage.setItem('horosa.map.consent.v1', '1');
    const confirm = vi.fn(), cancel = vi.fn();
    render(<CityPickerModal staged isOpen initialLatitude={30} initialLongitude={120} onConfirm={confirm} onCancel={cancel} />);
    await waitFor(() => expect(mocks.events['auto:select']).toBeTypeOf('function'));
    act(() => mocks.events['auto:select']({ poi: { name: '陆家嘴', location: { lat: 31.23, lng: 121.47 } } }));
    expect(screen.getByText(/121°27′56″E/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '取消' }));
    expect(cancel).toHaveBeenCalledTimes(1); expect(confirm).not.toHaveBeenCalled();
  });

  it('关闭地图时清理 SDK 添加到 body 的搜索候选列表', async () => {
    localStorage.setItem('horosa.map.consent.v1', '1');
    const output = document.createElement('div'); output.className = 'amap-sug-result'; document.body.appendChild(output);
    class AutoComplete { output = output; on() {} closeResult() { this.output.style.visibility = 'hidden'; } clearEvents() {} }
    mocks.load.mockResolvedValueOnce({ ...await mocks.load(), AutoComplete });
    const { unmount } = render(<CityPickerModal staged isOpen initialLatitude={30} initialLongitude={120} onConfirm={() => {}} onCancel={() => {}} />);
    await waitFor(() => expect(mocks.events.click).toBeTypeOf('function'));
    unmount();
    expect(document.body.contains(output)).toBe(false);
  });

  it('地图加载期间选择城市后，地图初始中心采用最新坐标', async () => {
    localStorage.setItem('horosa.map.consent.v1', '1');
    let resolveLoad!: (value: any) => void; let center: number[] | undefined;
    class Map { constructor(_el: any, options: any) { center = options.center; } on() {} add() {} setCenter() {} destroy() {} }
    class Marker { setPosition() {} }
    mocks.load.mockReturnValueOnce(new Promise(resolve => { resolveLoad = resolve; }));
    render(<CityPickerModal staged isOpen initialLatitude={30} initialLongitude={120} onConfirm={() => {}} onCancel={() => {}} />);
    await waitFor(() => expect(resolveLoad).toBeTypeOf('function'));
    fireEvent.change(screen.getByLabelText('搜索城市地区'), { target: { value: '东京' } });
    await waitFor(() => expect(within(screen.getByRole('listbox')).getAllByRole('option')[0].textContent).toContain('东京'));
    fireEvent.click(within(screen.getByRole('listbox')).getAllByRole('option')[0]);
    await act(async () => resolveLoad({ Map, Marker, plugin: () => {} }));
    await waitFor(() => expect(center).toBeDefined());
    expect(center![0]).toBeGreaterThan(139); expect(center![1]).toBeGreaterThan(35);
  });

  it('首次地图请求失败后重置加载器并可重试，城市选择仍可用', async () => {
    localStorage.setItem('horosa.map.consent.v1', '1');
    const api = await mocks.load(); let failed = true;
    mocks.load.mockImplementation(() => failed ? Promise.reject(new Event('error')) : Promise.resolve(api));
    mocks.reset.mockImplementation(() => { failed = false; });
    render(<CityPickerModal staged isOpen initialLatitude={30} initialLongitude={120} onConfirm={() => {}} onCancel={() => {}} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('地图加载失败');
    expect(mocks.reset).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('option', { name: /北京/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '重试' }));
    await waitFor(() => expect(mocks.events.click).toBeTypeOf('function'));
    expect(screen.queryByRole('alert')).toBeNull(); expect(mocks.load).toHaveBeenCalledTimes(3);
  });
});

describe('星运懒加载与快速切换防竞态', () => {
  const chart = { kind: 'astrology', name: '第一份本命', params: {}, result: {} };
  const radix = { status: 'ready', chart, params: {}, profileKey: 'fixture', requestId: 1 } as any;
  const panel = (currentTab: string, source = radix) => <WorkspaceChunk label="星运工作台">
    <AstroDirectBoard radix={source} currentTab={currentTab} onActiveTechniqueChange={() => {}} />
  </WorkspaceChunk>;

  it('loads the chosen direction panel on first visit', async () => {
    expect(mocks.loads).toMatchObject({ michon: 0, declination: 0 });
    const { rerender } = render(panel('michon'));
    expect(await screen.findByTestId('michon')).toBeInTheDocument();
    expect(mocks.loads).toMatchObject({ michon: 1, declination: 0 });
    rerender(panel('jaynesprog'));
    expect(await screen.findByTestId('declination')).toBeInTheDocument();
    expect(mocks.loads).toMatchObject({ michon: 1, declination: 1 });
  });

  it('prepares a technique on pointer press without mounting or calculating it', async () => {
    const { rerender } = render(panel('primarydirect'));
    await screen.findByText('主限事件表');
    fireEvent.pointerDown(screen.getByRole('tab', { name: '流年法' }));
    await waitFor(() => expect(mocks.loads.givenyear).toBe(1));
    expect(mocks.renders.givenyear).not.toHaveBeenCalled();
    expect(screen.getByText('主限事件表')).toBeVisible();
    rerender(panel('givenyear'));
    expect(screen.getByRole('textbox', { name: '流年日期草稿' })).toBeVisible();
  });

  it('a delayed import cannot replace the technique selected during a rapid switch', async () => {
    const { rerender } = render(panel('primarydirect'));
    await screen.findByText('主限事件表');
    fireEvent.pointerDown(screen.getByRole('tab', { name: '太阳弧' }));
    rerender(panel('solararc'));
    await waitFor(() => expect(mocks.deferred.resolve).toBeDefined());
    rerender(panel('primarydirect'));
    expect(screen.getByText('主限事件表')).toBeVisible();
    await act(async () => { mocks.deferred.resolve?.(); });
    expect(screen.getByRole('tab', { name: '主限法' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.queryByText('太阳弧盘面')).toBeNull();
    rerender(panel('solararc'));
    expect(await screen.findByText('太阳弧盘面')).toBeVisible();
  });
});
