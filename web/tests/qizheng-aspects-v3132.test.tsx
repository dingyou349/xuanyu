import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import * as bridge from '../src/platform/tauriBridge';
import { guolaoFullFixture } from './fixtures/qizheng-full-v3132-fixture';
import { collectMountedAiSnapshots, __resetAiSnapshots } from '../src/ai/snapshotRegistry';
import { loadTechniqueSnapshot, __resetTechniqueSnapshots } from '../src/ai/techniqueSnapshots';
import { sourceSignature } from '../src/ai/sourceIdentity';
import { QiZhengMoiraWheel } from '../src/renderers/qizheng/QiZhengMoiraWheel';
import { QiZhengMoiraPanel } from '../src/renderers/qizheng/QiZhengMoiraPanel';
import { QiZhengStudio } from '../src/renderers/qizheng/QiZhengStudio';
import { QiZhengSettingsSidebar } from '../src/renderers/qizheng/QiZhengSettingsSidebar';
import { computeMoiraAspectPairs, moiraCoordinateNotice, moiraDisplayPosition } from '../src/renderers/qizheng/qizhengAspects';
import oracle from './fixtures/qizheng-aspects-v3132-oracle.json';
import { MOIRA_PLANET_DEFS } from '../src/renderers/qizheng/qizhengConstants';
import { QIZHENG_DISPLAY_KEY, readQizhengDisplay } from '../src/renderers/qizheng/qizhengDisplayStore';

const params = {date: '1990-01-01', time: '12:00:00', zone: '+08:00', latitude: 30, longitude: 120, doubingSu28: 0};
const snapshotSourceSignature = sourceSignature({params});
const chart = {
  displayCoord: 'equatorial',
  objects: [
    {id: 'Sun', lon: 0, ra: 0, lonspeed: 1, raspeed: 2},
    {id: 'Moon', lon: 60, ra: 89, lonspeed: 13, raspeed: -2},
    {id: 'Mercury', lon: 135, ra: 135, lonspeed: 0.5, raspeed: 0.5},
  ],
};
const root = {qizheng: {chart}};

afterEach(() => { cleanup(); vi.restoreAllMocks(); __resetAiSnapshots(); __resetTechniqueSnapshots(); localStorage.removeItem(QIZHENG_DISPLAY_KEY); });

describe('3.13.2 七政相位单源', () => {
  it.each(oracle.cases)('与上游 3.13.2 的合成盘相位逐项一致', ({chart: sourceChart, opts, pairs}) => {
    const sourceIds: Record<string, string> = {Ketu: 'South Node', Rahu: 'North Node', PurpleClouds: 'Purple Clouds', DarkMoon: 'Dark Moon'};
    const actual = computeMoiraAspectPairs(sourceChart, {}, {}, {
      aspects: opts.aspectSet, aspectOrbs: opts.aspectOrbs, hiddenPlanets: opts.hiddenPlanets,
    }).map(pair => ({a: sourceIds[pair.a.id] || pair.a.id, b: sourceIds[pair.b.id] || pair.b.id,
      aspect: pair.aspect.key, target: pair.target, orb: pair.orb, state: pair.state}));
    expect(actual).toEqual(pairs);
  });

  it('兼容上游西占盘的罗计、紫炁、月孛原始标识', () => {
    const sourceChart = {displayCoord: 'equatorial', objects: [
      {id: 'Sun', ra: 0}, {id: 'South Node', ra: 90}, {id: 'North Node', ra: 180},
      {id: 'Purple Clouds', ra: 120}, {id: 'Dark Moon', ra: 60},
    ]};
    const rows = computeMoiraAspectPairs(sourceChart, {}, params, {aspects: ['刑']});
    expect(rows.map(row => [row.a.label, row.b.label])).toEqual([['日', '计'], ['计', '罗']]);
    const view = render(<QiZhengMoiraWheel chart={sourceChart} rootValue={{}} params={params} display={{showAspects: true, aspects: ['刑']}} />);
    expect(view.container.querySelectorAll('.moira-aspect-layer line')).toHaveLength(2);
    expect(view.container.querySelectorAll('.moira-aspect-layer circle')).toHaveLength(5);
  });

  it('赤仪盘缺少赤经时，在相位表和快照中说明黄经回退', () => {
    const contract = {
      snapshot: '[起盘]\n真实时间',
      qizheng: {
        chart: {displayCoord: 'equatorial'},
        planets: [{id: 'Sun', lon: 0}, {id: 'Moon', lon: 90}],
        houses: [], dasha: {periods: []},
      },
    };
    render(<QiZhengMoiraPanel rootValue={contract} value={contract} params={params} snapshotSourceSignature={snapshotSourceSignature} display={{aspects: ['刑']}} />);
    fireEvent.click(screen.getByText('相位'));
    expect(screen.getByText(/缺少赤经.*黄经回退/)).toBeTruthy();
    expect(loadTechniqueSnapshot('qizhengkin')?.content).toMatch(/缺少赤经.*黄经回退/);
    expect(collectMountedAiSnapshots().find(item => item.id === 'qizhengkin.chart')?.text).toMatch(/缺少赤经.*黄经回退/);
  });

  it('仅对显示中的缺失坐标提示回退，真实零度与完整坐标不触发', () => {
    expect(moiraCoordinateNotice(chart, root, params)).toBe('');
    const mixed = {displayCoord: 'equatorial', objects: [{id: 'Sun', ra: 0}, {id: 'Moon', lon: 90}]};
    expect(moiraCoordinateNotice(mixed, {}, params)).toMatch(/太阴缺少赤经.*黄经回退/);
    expect(moiraCoordinateNotice(mixed, {}, params, {hiddenPlanets: ['月']})).toBe('');
    expect(moiraCoordinateNotice({...mixed, displayCoord: 'ecliptic'}, {}, params)).toMatch(/太阳缺少黄经.*赤经回退/);
  });

  it('缺少黄经时赤经与赤经速度配套，旧盘按郑式与显示坐标取口径', () => {
    const onlyRa = {ra: 80, raspeed: 2, lonspeed: 7};
    expect(moiraDisplayPosition(onlyRa, {displayCoord: 'ecliptic'}, params)).toEqual({degree: 80, speed: 2});
    const both = {ra: 80, lon: 40, raspeed: 2, lonspeed: 7};
    expect(moiraDisplayPosition(both, {params: {doubingSu28: 2}}, {})).toEqual({degree: 80, speed: 2});
    expect(moiraDisplayPosition(both, {params: {doubingSu28: 4}}, {})).toEqual({degree: 40, speed: 7});
    expect(moiraDisplayPosition(both, {params: {guolaoZhengSidereal: 1}}, {})).toEqual({degree: 40, speed: 7});
  });
  it('赤仪取赤经与赤经日速：盘面、相位页和 AI 快照随勾选与隐藏同步', () => {
    const display = {showAspects: true, aspects: ['刑'], hiddenPlanets: ['水']};
    const view = render(<>
      <QiZhengMoiraWheel rootValue={root} chart={chart} params={params} display={display} />
      <QiZhengMoiraPanel rootValue={root} value={root} params={params} display={display} />
    </>);
    fireEvent.click(screen.getByText('相位'));
    expect(view.container.querySelectorAll('.moira-aspect-layer line')).toHaveLength(1);
    const row = screen.getByText('太阳').closest('tr')!;
    expect(within(row).getByText('太阴')).toBeTruthy();
    expect(within(row).getByText('刑 90°')).toBeTruthy();
    expect(within(row).getByText('离相')).toBeTruthy();
    expect(within(row).getByText('1°')).toBeTruthy();
    const snapshot = collectMountedAiSnapshots().find((item) => item.id === 'qizheng.chart')?.text || '';
    expect(snapshot).toContain('太阳 刑 90° 太阴（离相，误差 1°）');
    expect(snapshot).not.toContain('太阳 半合 太阴');

    view.rerender(<>
      <QiZhengMoiraWheel rootValue={root} chart={chart} params={params} display={{...display, hiddenPlanets: ['月', '水']}} />
      <QiZhengMoiraPanel rootValue={root} value={root} params={params} display={{...display, hiddenPlanets: ['月', '水']}} />
    </>);
    expect(view.container.querySelectorAll('.moira-aspect-layer line')).toHaveLength(0);
    expect(collectMountedAiSnapshots().find((item) => item.id === 'qizheng.chart')?.text).not.toContain('太阳 刑 90° 太阴');
  });

  it('备用本命盘的星曜、盘面连线和持久化快照随筛选一致变化', () => {
    const sourceChart = {displayCoord: 'equatorial', objects: [], planets: []};
    const fallback = {chart: sourceChart, planets: [
      {id: 'Sun', name: '太阳', ra: 0, raspeed: 1},
      {id: 'Moon', name: '太阴', ra: 89, raspeed: -2},
    ]};
    const display = {showAspects: true, aspects: ['刑']};
    const view = render(<>
      <QiZhengMoiraWheel rootValue={fallback} chart={sourceChart} params={params} display={display} />
      <QiZhengMoiraPanel rootValue={fallback} value={fallback} params={params} snapshotSourceSignature={snapshotSourceSignature} display={display} />
    </>);
    fireEvent.click(screen.getByText('相位'));
    expect(view.container.querySelectorAll('.moira-aspect-layer circle')).toHaveLength(2);
    expect(view.container.querySelectorAll('.moira-aspect-layer line')).toHaveLength(1);
    expect(screen.getByText('刑 90°')).toBeTruthy();
    expect(loadTechniqueSnapshot('qizhengkin')?.content).toContain('太阳 刑 90° 太阴');
    view.rerender(<>
      <QiZhengMoiraWheel rootValue={fallback} chart={sourceChart} params={params} display={{...display, hiddenPlanets: ['月']}} />
      <QiZhengMoiraPanel rootValue={fallback} value={fallback} params={params} snapshotSourceSignature={snapshotSourceSignature} display={{...display, hiddenPlanets: ['月']}} />
    </>);
    expect(view.container.querySelectorAll('.moira-aspect-layer line')).toHaveLength(0);
    expect(loadTechniqueSnapshot('qizhengkin')?.content).not.toContain('太阳 刑 90° 太阴');
    expect(loadTechniqueSnapshot('qizhengkin')?.content).toContain('无可显示的相位');
  });

  it('契约持久化快照保留其他段，并随选项替换旧相位段', () => {
    const contract = {snapshot: '[起盘]\n真实时间\n\n[相位]\n旧相位\n\n[年限]\n真实年限',
      qizheng: {chart, planets: chart.objects, houses: [], dasha: {periods: []}}};
    const view = render(<QiZhengMoiraPanel rootValue={contract} value={contract} params={params} snapshotSourceSignature={snapshotSourceSignature}
      display={{aspects: ['刑'], hiddenPlanets: ['水']}} />);
    const first = loadTechniqueSnapshot('qizhengkin')?.content || '';
    expect(first).toContain('[起盘]\n真实时间');
    expect(first).toContain('[年限]\n真实年限');
    expect(first).not.toContain('旧相位');
    expect(first).toContain('太阳 刑 90° 太阴（离相，误差 1°）');
    expect(collectMountedAiSnapshots().find((item) => item.id === 'qizhengkin.chart')?.text).toBe(first);
    view.rerender(<QiZhengMoiraPanel rootValue={contract} value={contract} params={params} snapshotSourceSignature={snapshotSourceSignature}
      display={{aspects: ['刑'], hiddenPlanets: ['月', '水']}} />);
    const updated = loadTechniqueSnapshot('qizhengkin')?.content || '';
    expect(updated).not.toContain('太阳 刑 90° 太阴');
    expect(updated).toContain('[年限]\n真实年限');
  });

  it('非契约盘的 AI 快照包含全部已选相位而不截断', () => {
    const objects = MOIRA_PLANET_DEFS.slice(0, 10).map(def => ({id: def.id, lon: 0, lonspeed: 1}));
    const many = {chart: {displayCoord: 'ecliptic', objects}};
    render(<QiZhengMoiraPanel rootValue={many} value={many} params={params} display={{aspects: ['會']}} />);
    const snapshot = collectMountedAiSnapshots().find((item) => item.id === 'qizheng.chart')?.text || '';
    expect((snapshot.match(/· 相位：/g) || [])).toHaveLength(45);
  });

  it('损坏或异常的显示偏好安全回退并保留有效零值', () => {
    localStorage.setItem(QIZHENG_DISPLAY_KEY, '{');
    expect(readQizhengDisplay().aspects).toEqual(['會', '衝', '刑', '合', '半合']);
    localStorage.setItem(QIZHENG_DISPLAY_KEY, JSON.stringify({
      aspects: ['刑', '无效'], aspectOrbs: {'刑': 0, '合': -1, '會': 31, '无效': 1},
      hiddenPlanets: ['月', '不存在', '月'], showAspects: 'true', dignity: false,
    }));
    expect(readQizhengDisplay()).toMatchObject({aspects: ['刑'], aspectOrbs: {'刑': 0},
      hiddenPlanets: ['月'], showAspects: false, dignity: false});
  });

  it('重新进入七政后保留相位容许度和隐藏星曜，快照沿用相同设置', async () => {
    const full = guolaoFullFixture([
      {id: 'Sun', name: '太阳', lon: 0, ra: 0, lonspeed: 1, raspeed: 1},
      {id: 'Moon', name: '太阴', lon: 89, ra: 89, lonspeed: 12, raspeed: -2},
    ]);
    vi.spyOn(bridge, 'calculateChartNative').mockResolvedValue({result: full} as any);
    const element = <QiZhengStudio chart={{params, result: root}} result={root} />;
    const first = render(element);
    await waitFor(() => expect(loadTechniqueSnapshot('guolao')?.content).toContain('太阳 刑 90° 太阴'));
    expect(loadTechniqueSnapshot('qizhengkin')).toBeNull();
    fireEvent.click(screen.getByRole('button', {name: /神煞与容许度筛选/}));
    fireEvent.change(screen.getByRole('spinbutton', {name: '刑相位容许度'}), {target: {value: '0'}});
    fireEvent.click(screen.getByRole('button', {name: '完成'}));
    fireEvent.click(screen.getByTitle('隐藏太阴'));
    first.unmount();
    render(element);
    expect(screen.getByTitle('显示太阴')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', {name: /神煞与容许度筛选/}));
    expect(screen.getByRole('spinbutton', {name: '刑相位容许度'})).toHaveValue(0);
    await waitFor(() => {
      expect(loadTechniqueSnapshot('guolao')?.content).toContain('太阳');
      expect(loadTechniqueSnapshot('guolao')?.content).not.toContain('太阳 刑 90° 太阴');
    });
  });

  it('盘面显示分组同步相位和星曜已选数，关闭相位线保留所选类型', () => {
    function Settings() {
      const [display, setDisplay] = React.useState({});
      return <QiZhengSettingsSidebar fields={{}} display={display}
        onFieldsChange={() => {}} onDisplayChange={patch => setDisplay(previous => ({ ...previous, ...patch }))} />;
    }
    render(<Settings />);
    const display = within(screen.getByRole('region', { name: '盘面显示' }));
    const aspects = within(display.getByRole('group', { name: '相位类型' }));
    const stars = within(display.getByRole('group', { name: '星曜显隐' }));
    expect(aspects.getByText('5 / 7')).toBeVisible();
    expect(stars.getByText('16 / 16')).toBeVisible();

    fireEvent.click(aspects.getByRole('button', { name: '半刑' }));
    const showAspects = aspects.getByRole('switch', { name: '显示相位' });
    fireEvent.click(showAspects);
    expect(showAspects).not.toBeChecked();
    expect(aspects.getByRole('button', { name: '半刑', pressed: true })).toBeVisible();
    expect(aspects.getByText('6 / 7')).toBeVisible();

    fireEvent.click(stars.getByTitle('隐藏太阴'));
    expect(stars.getByTitle('显示太阴')).toHaveAttribute('aria-pressed', 'false');
    expect(stars.getByText('15 / 16')).toBeVisible();
    expect(within(display.getByRole('group', { name: '标注与环层' })).getAllByRole('switch')).toHaveLength(4);
  });

  it('筛选窗口可调整每种容许度，清空恢复默认；择日式禁用但保留庙旺设置', () => {
    function Settings({style}: {style: string}) {
      const [display, setDisplay] = React.useState<any>({dignity: true});
      return <QiZhengSettingsSidebar fields={{chartStyle: style}} display={display}
        onFieldsChange={() => {}} onDisplayChange={(patch) => setDisplay((prev: any) => ({...prev, ...patch}))} />;
    }
    const view = render(<Settings style="pick" />);
    const dignity = screen.getByRole('switch', {name: '庙旺标注'});
    expect(dignity).toHaveAttribute('aria-disabled', 'true');
    expect(dignity).toBeChecked();
    fireEvent.click(screen.getByRole('button', {name: /神煞与容许度筛选/}));
    const orb = screen.getByRole('spinbutton', {name: '刑相位容许度'});
    expect(orb).toHaveValue(3);
    fireEvent.change(orb, {target: {value: '0'}});
    expect(orb).toHaveValue(0);
    fireEvent.change(orb, {target: {value: ''}});
    expect(orb).toHaveValue(3);
    fireEvent.click(screen.getByRole('button', {name: '完成'}));
    view.rerender(<Settings style="moira" />);
    expect(screen.getByRole('switch', {name: '庙旺标注'})).not.toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByRole('switch', {name: '庙旺标注'})).toBeChecked();
  });

  it('黄仪取黄经，支持副角与零容许度；速度缺失时不虚构入离相', () => {
    const ecliptic = { ...chart, displayCoord: 'ecliptic', objects: [
      {id: 'Sun', lon: 0, ra: 10},
      {id: 'Mercury', lon: 135, ra: 160},
    ]};
    const eclipticRoot = {qizheng: {chart: ecliptic}};
    const display = {showAspects: true, aspects: ['半刑'], aspectOrbs: {'半刑': 0}};
    const view = render(<>
      <QiZhengMoiraWheel rootValue={eclipticRoot} chart={ecliptic} params={params} display={display} />
      <QiZhengMoiraPanel rootValue={eclipticRoot} value={eclipticRoot} params={params} display={display} />
    </>);
    fireEvent.click(screen.getByText('相位'));
    expect(view.container.querySelectorAll('.moira-aspect-layer line')).toHaveLength(1);
    const row = screen.getByText('太阳').closest('tr')!;
    expect(within(row).getByText('水星')).toBeTruthy();
    expect(within(row).getByText('半刑 135°')).toBeTruthy();
    expect(within(row).getByText('—')).toBeTruthy();
    expect(within(row).getByText('0°')).toBeTruthy();
  });
});
