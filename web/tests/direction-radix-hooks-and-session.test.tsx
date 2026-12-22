import React from 'react';
import { act, fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import { useLayoutEffect } from 'react';
import { chooseSelectValue } from './helpers/select';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
import App from '../src/App';
import { directionProfileKey, useDirectionRadix } from '../src/direction/useDirectionRadix';
import { sourceSignature } from '../src/ai/sourceIdentity';
import { DEFAULT_PROFILES, setActiveProfileId, type UserProfile } from '../src/profile/profileManager';
import { __resetTechniqueSnapshots, saveTechniqueSnapshot, resolveTechniqueSnapshotForChart } from '../src/ai/techniqueSnapshots';
import { clearDirectionCalculationCacheSource, loadDirectionCalculation, setDirectionCalculationCacheSource } from '../src/direction/directionCalculationCache';
import { COMPLETE_MODULE_DIRECTORY } from '../src/components/module-form/completeModuleDirectory';
import { useTechniqueCalculation } from '../src/hooks/useTechniqueCalculation';
import fixtures from './fixtures/ai-zr-fixtures.json';

const mocks = vi.hoisted(() => ({ calculate: vi.fn(), publicApi: vi.fn(), build: vi.fn(), aiChart: null as any }));
vi.mock('../src/platform/tauriBridge', async (original) => ({
  ...(await original<typeof import('../src/platform/tauriBridge')>()),
  calculateChartNative: mocks.calculate,
}));
vi.mock('../src/api', async (original) => ({
  ...(await original<typeof import('../src/api')>()),
  publicApi: mocks.publicApi,
}));
vi.mock('../src/ai/original/predictive/zrSnapshot', async (original) => ({
  ...(await original<typeof import('../src/ai/original/predictive/zrSnapshot')>()),
  buildZrL1List: mocks.build,
  nativeZrLevelCaller: () => vi.fn(),
}));
vi.mock('../src/AIPanel', () => ({
  AIPanel: ({ currentChart }: { currentChart: any }) => {
    mocks.aiChart = currentChart;
    return <div data-testid="ai-source" role="region" aria-label="AI 排盘来源">{currentChart?.name}</div>;
  },
}));

afterEach(() => {
  localStorage.clear();
  __resetTechniqueSnapshots();
  clearDirectionCalculationCacheSource();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('星运本命控制与计算缓存', () => {
  type Request = { payload: any; resolve: (chart: any) => void; reject: (error: Error) => void };
  let requests: Request[];
  const profile = DEFAULT_PROFILES[0];
  const result = (payload: any): {
    kind: string; name: string; params: any; coreVersion: string; calculatedAt: string;
    sourceCoordinates?: { lat: string | number; lon: string | number };
    result: { params?: { lat?: number; lon?: number }; chart: { objects: { id: string; lon: number }[] } };
  } => ({
    kind: 'astrology', name: payload.name, params: payload.params, coreVersion: 'native-test',
    calculatedAt: '2026-11-02T00:00:00Z', result: { chart: { objects: [{ id: 'Sun', lon: 10 }] } },
  });
  const finish = async (index: number, response = result(requests[index].payload)) => {
    await act(async () => { requests[index].resolve(response); await Promise.resolve(); });
  };
  const useHarness = (initial: { enabled: boolean; profile: UserProfile; initialChart?: any; initialProfileKey?: string | null }) =>
    renderHook((props) => useDirectionRadix(props), { initialProps: initial });

  beforeEach(() => {
    localStorage.clear(); __resetTechniqueSnapshots(); requests = [];
    mocks.calculate.mockReset().mockImplementation((payload) => new Promise((resolve, reject) => requests.push({ payload, resolve, reject })));
  });

  it('recomputes a verified parent seed natively without exposing its old positions', async () => {
    const seed = result({ name: '自定义本命', params: { date: profile.date, time: profile.time, zone: profile.zone, latitude: profile.latitude, longitude: profile.longitude, gender: profile.gender, hsys: 3, zodiacal: 0 } });
    const { result: state } = useHarness({ enabled: true, profile, initialChart: seed, initialProfileKey: directionProfileKey(profile) });
    await waitFor(() => expect(requests).toHaveLength(1));
    expect(requests[0].payload).toMatchObject({ kind: 'astrology', name: '自定义本命', fullAstrology: true, params: { hsys: 3 } });
    expect(state.current.chart).toBeNull(); expect(state.current.status).toBe('loading');
    await finish(0);
    expect(state.current.status).toBe('ready'); expect(state.current.chart).not.toBe(seed);
    expect(state.current.chart?.name).toBe('自定义本命');
  });

  it('publishes calculated coordinate parameters with the native chart', async () => {
    const { result: state } = useHarness({ enabled: true, profile });
    await waitFor(() => expect(requests).toHaveLength(1));
    const response = result(requests[0].payload);
    response.params = { ...response.params, lat: '31n14', latitude: 31 + 14 / 60 };
    await finish(0, response);
    expect(state.current.params).toEqual(response.params);
  });

  it('verifies precise profile coordinates against the preserved source before reusing a seed', async () => {
    const precise = { ...profile, latitude: 31.2345, longitude: 121.4567 };
    const seed = result({ name: '自定义本命', params: { date: precise.date, time: precise.time, zone: precise.zone, lat: '31n14', lon: '121e27', latitude: 31 + 14 / 60, longitude: 121 + 27 / 60, gender: precise.gender, hsys: 3 } });
    seed.sourceCoordinates = { lat: precise.latitude, lon: precise.longitude };
    seed.result.params = { lat: 31 + 14 / 60, lon: 121 + 27 / 60 };
    const { unmount } = useHarness({ enabled: true, profile: precise, initialChart: seed, initialProfileKey: directionProfileKey(precise) });
    await waitFor(() => expect(requests).toHaveLength(1));
    expect(requests[0].payload.params.hsys).toBe(3);
    unmount();
    const changed = { ...precise, latitude: 31.2346 };
    useHarness({ enabled: true, profile: changed, initialChart: seed, initialProfileKey: directionProfileKey(changed) });
    await waitFor(() => expect(requests).toHaveLength(2));
    expect(requests[1].payload.params.hsys).not.toBe(3);
  });

  it('rejects a mismatching seed and handles same-birth different profile IDs as fresh requests', async () => {
    const wrong = result({ name: '旧命盘', params: { date: '1980-01-01', time: profile.time, zone: profile.zone, latitude: profile.latitude, longitude: profile.longitude, gender: profile.gender, hsys: 3 } });
    const { result: state, rerender } = useHarness({ enabled: true, profile, initialChart: wrong, initialProfileKey: directionProfileKey(profile) });
    await waitFor(() => expect(requests).toHaveLength(1));
    expect(requests[0].payload.name).toBe(profile.name);
    await finish(0);
    const next = { ...profile, id: 'same-birth', name: '同生辰好友' };
    rerender({ enabled: true, profile: next, initialChart: wrong, initialProfileKey: directionProfileKey(profile) });
    expect(state.current.chart).toBeNull();
    await waitFor(() => expect(requests).toHaveLength(2));
    expect(requests[1].payload.name).toBe(next.name);
    expect(requests[1].payload.params.hsys).not.toBe(3);
    await finish(1);
    expect(state.current.chart?.name).toBe(next.name);
  });

  it('keeps only the latest profile response when requests finish out of order', async () => {
    const { result: state, rerender } = useHarness({ enabled: true, profile });
    await waitFor(() => expect(requests).toHaveLength(1));
    const b = DEFAULT_PROFILES[1], c = DEFAULT_PROFILES[2];
    rerender({ enabled: true, profile: b }); await waitFor(() => expect(requests).toHaveLength(2));
    rerender({ enabled: true, profile: c }); await waitFor(() => expect(requests).toHaveLength(3));
    expect(state.current.chart).toBeNull();
    await finish(2); await finish(1); await finish(0);
    expect(state.current.chart?.name).toBe(c.name);
  });

  it('clears the current chart immediately and gives same-parameter recalculations distinct snapshot identities', async () => {
    const { result: state } = useHarness({ enabled: true, profile });
    await waitFor(() => expect(requests).toHaveLength(1));
    await finish(0);
    const old = state.current.chart!, oldSignature = sourceSignature(old);
    act(() => { saveTechniqueSnapshot('zodialrelease', '旧判读', { sourceSignature: oldSignature }); });
    expect(resolveTechniqueSnapshotForChart('zodialrelease', old)?.content).toBe('旧判读');
    let completed!: Promise<boolean>;
    act(() => { completed = state.current.recalculate(state.current.params); });
    expect(state.current.chart).toBeNull(); expect(state.current.status).toBe('loading');
    expect(resolveTechniqueSnapshotForChart('zodialrelease', old)).toBeNull();
    await finish(1); expect(await completed).toBe(true);
    const fresh = state.current.chart!;
    expect(sourceSignature(fresh)).not.toBe(oldSignature);
    expect(resolveTechniqueSnapshotForChart('zodialrelease', fresh)).toBeNull();
    act(() => { saveTechniqueSnapshot('zodialrelease', '迟到的旧判读', { sourceSignature: oldSignature }); });
    expect(resolveTechniqueSnapshotForChart('zodialrelease', fresh)).toBeNull();
  });

  it('does not fall back to an old chart when native calculation fails or returns no objects, and permits retry', async () => {
    const { result: state } = useHarness({ enabled: true, profile });
    await waitFor(() => expect(requests).toHaveLength(1));
    await finish(0, { ...result(requests[0].payload), result: { chart: { objects: [] } } });
    expect(state.current.status).toBe('error'); expect(state.current.chart).toBeNull(); expect(state.current.error).toBeTruthy();
    let completed!: Promise<boolean>;
    act(() => { completed = state.current.recalculate(state.current.params); });
    await act(async () => { requests[1].reject(new Error('offline')); await Promise.resolve(); });
    expect(await completed).toBe(false); expect(state.current.status).toBe('error'); expect(state.current.chart).toBeNull();
    act(() => { completed = state.current.recalculate(state.current.params); });
    await finish(2); expect(await completed).toBe(true); expect(state.current.status).toBe('ready');
  });

  it('recalculates on a new direction session and retains its latest manual parameters', async () => {
    const { result: state, rerender } = useHarness({ enabled: true, profile });
    await waitFor(() => expect(requests).toHaveLength(1)); await finish(0);
    let pending!: Promise<boolean>;
    act(() => { pending = state.current.recalculate({ ...state.current.params, hsys: 3 }); });
    await finish(1); await pending;
    const old = state.current.chart!;
    rerender({ enabled: false, profile }); rerender({ enabled: true, profile });
    expect(state.current.chart).toBeNull();
    await waitFor(() => expect(requests).toHaveLength(3));
    expect(requests[2].payload.params.hsys).toBe(3);
    await finish(2);
    expect(sourceSignature(state.current.chart)).not.toBe(sourceSignature(old));
  });

  it('blocks a previous session response and recomputes an updated verified parent seed', async () => {
    const seed = result({ name: '更新本命', params: { date: profile.date, time: profile.time, zone: profile.zone, latitude: profile.latitude, longitude: profile.longitude, gender: profile.gender, hsys: 7, zodiacal: 0 } });
    const { result: state, rerender } = useHarness({ enabled: true, profile, initialChart: null });
    await waitFor(() => expect(requests).toHaveLength(1));
    rerender({ enabled: false, profile, initialChart: null });
    rerender({ enabled: false, profile, initialChart: seed, initialProfileKey: directionProfileKey(profile) });
    rerender({ enabled: true, profile, initialChart: seed, initialProfileKey: directionProfileKey(profile) });
    await waitFor(() => expect(requests).toHaveLength(2));
    expect(requests[1].payload).toMatchObject({ name: '更新本命', params: { hsys: 7 }, fullAstrology: true });
    await finish(0); expect(state.current.chart).toBeNull();
    await finish(1); expect(state.current.chart?.name).toBe('更新本命');
  });

  it('does not seed a different profile from a same-birth parent left by the previous session', async () => {
    const seed = result({ name: '旧档案', params: { date: profile.date, time: profile.time, zone: profile.zone, latitude: profile.latitude, longitude: profile.longitude, gender: profile.gender, hsys: 7, zodiacal: 0 } });
    const { rerender } = useHarness({ enabled: true, profile, initialChart: seed, initialProfileKey: directionProfileKey(profile) });
    await waitFor(() => expect(requests).toHaveLength(1)); await finish(0);
    rerender({ enabled: false, profile, initialChart: seed, initialProfileKey: directionProfileKey(profile) });
    const other = { ...profile, id: 'same-birth-other', name: '新档案' };
    rerender({ enabled: true, profile: other, initialChart: seed, initialProfileKey: directionProfileKey(profile) });
    await waitFor(() => expect(requests).toHaveLength(2));
    expect(requests[1].payload.name).toBe('新档案'); expect(requests[1].payload.params.hsys).not.toBe(7);
  });

  it('rejects a same-birth parent when its recorded profile is different or unknown on first entry', async () => {
    const seed = result({ name: '另一档案的自定义标题', params: { date: profile.date, time: profile.time, zone: profile.zone, latitude: profile.latitude, longitude: profile.longitude, gender: profile.gender, hsys: 7, zodiacal: 0 } });
    const other = { ...profile, id: 'same-birth-other', name: '另一档案' };
    const first = useHarness({ enabled: true, profile, initialChart: seed, initialProfileKey: directionProfileKey(other) });
    await waitFor(() => expect(requests).toHaveLength(1));
    expect(requests[0].payload.name).toBe(profile.name); expect(requests[0].payload.params.hsys).not.toBe(7);
    first.unmount();
    const second = useHarness({ enabled: true, profile, initialChart: seed, initialProfileKey: null });
    await waitFor(() => expect(requests).toHaveLength(2));
    expect(requests[1].payload.name).toBe(profile.name); expect(requests[1].payload.params.hsys).not.toBe(7);
    second.unmount();
  });

  it('activates reuse only for the successful radix and invalidates it before manual recalculation', async () => {
    const hook = useHarness({ enabled: true, profile });
    await waitFor(() => expect(requests).toHaveLength(1)); await finish(0);
    const oldId = hook.result.current.chart!.calculationId!;
    const calculate = vi.fn(async () => ({ value: calculate.mock.calls.length }));
    const run = (id: string) => loadDirectionCalculation(id, 'progression', { year: 2000 }, calculate);
    expect(await run(oldId)).toEqual({ value: 1 }); expect(await run(oldId)).toEqual({ value: 1 });
    let completed!: Promise<boolean>;
    act(() => { completed = hook.result.current.recalculate(hook.result.current.params); });
    expect(await run(oldId)).toEqual({ value: 2 }); expect(await run(oldId)).toEqual({ value: 3 });
    await finish(1); expect(await completed).toBe(true);
    const newId = hook.result.current.chart!.calculationId!;
    expect(newId).not.toBe(oldId);
    expect(await run(newId)).toEqual({ value: 4 }); expect(await run(newId)).toEqual({ value: 4 });
    hook.unmount();
    expect(await run(newId)).toEqual({ value: 5 }); expect(await run(newId)).toEqual({ value: 6 });
  });

  it('invalidates the old calculation during the commit for a changed profile', async () => {
    const other = DEFAULT_PROFILES[1];
    let oldId = ''; let duringCommit: Promise<number> | undefined;
    const calculate = vi.fn(async () => calculate.mock.calls.length);
    const hook = renderHook((input: { enabled: boolean; profile: UserProfile }) => {
      const state = useDirectionRadix(input);
      useLayoutEffect(() => {
        if (input.profile.id === other.id) duringCommit = loadDirectionCalculation(oldId, 'progression', { year: 2000 }, calculate);
      }, [input.profile]);
      return state;
    }, { initialProps: { enabled: true, profile } });
    await waitFor(() => expect(requests).toHaveLength(1)); await finish(0);
    oldId = hook.result.current.chart!.calculationId!;
    setDirectionCalculationCacheSource(oldId);
    expect(await loadDirectionCalculation(oldId, 'progression', { year: 2000 }, calculate)).toBe(1);
    hook.rerender({ enabled: true, profile: other });
    expect(await duringCommit).toBe(2);
    hook.unmount();
  });

  it('invalidates reuse as the direction workspace is disabled', async () => {
    const hook = useHarness({ enabled: true, profile });
    await waitFor(() => expect(requests).toHaveLength(1)); await finish(0);
    const id = hook.result.current.chart!.calculationId!;
    setDirectionCalculationCacheSource(id);
    const calculate = vi.fn(async () => calculate.mock.calls.length);
    const run = () => loadDirectionCalculation(id, 'progression', {}, calculate);
    expect(await run()).toBe(1);
    hook.rerender({ enabled: false, profile });
    expect(await run()).toBe(2); expect(await run()).toBe(3);
  });

  it.each([[undefined], [{ lat: 31 + 14 / 60 }], [{ lon: 121 + 27 / 60 }], [{ lat: 31 + 15 / 60, lon: 121 + 27 / 60 }]])(
    'rejects provenance-tagged seeds with missing or mismatched calculated coordinates %#', async (calculated) => {
      const precise = { ...profile, latitude: 31.2345, longitude: 121.4567 };
      const seed = result({ name: '自定义本命', params: { date: precise.date, time: precise.time, zone: precise.zone, lat: '31n14', lon: '121e27', gender: precise.gender, hsys: 3 } });
      seed.sourceCoordinates = { lat: precise.latitude, lon: precise.longitude };
      seed.result.params = calculated;
      useHarness({ enabled: true, profile: precise, initialChart: seed, initialProfileKey: directionProfileKey(precise) });
      await waitFor(() => expect(requests).toHaveLength(1));
      expect(requests[0].payload.params.hsys).not.toBe(3);
    },
  );
});

describe('母盘来源档案键值缓存归属', () => {
  beforeEach(() => mocks.publicApi.mockReset());

  it('associates real calculations with the requested profile and never attributes a cross-profile cache hit to the new profile', async () => {
    const first = DEFAULT_PROFILES[0], second = { ...first, id: 'same-birth-other', name: '同生辰好友' };
    const publish = vi.fn(), openResult = vi.fn(), noop = vi.fn();
    const props = { modules: COMPLETE_MODULE_DIRECTORY, chart: null, activeProfile: first, setKind: noop, setMobileView: noop, setShowTimeEdit: noop, setCoordinatesCollapsed: noop, setWorkspaceWide: noop, setNotice: noop, openResult, onResultProfile: publish };
    mocks.publicApi.mockImplementation(async (_path, _method, body = {}) => ({
      kind: body.kind, name: body.name, params: body.params, coreVersion: 'test', calculatedAt: '2026-11-02T00:00:00Z', result: { chart: { objects: [{ id: 'Sun' }] } },
    }));
    const hook = renderHook((input) => useTechniqueCalculation(input), { initialProps: props });
    act(() => hook.result.current.triggerTechnique('astrology'));
    await waitFor(() => expect(openResult).toHaveBeenCalledTimes(1));
    expect(publish.mock.calls[0][1]).toBe(directionProfileKey(first));
    act(() => hook.result.current.triggerTechnique('astrology'));
    expect(publish.mock.calls[1][1]).toBe(directionProfileKey(first));
    hook.rerender({ ...props, activeProfile: second });
    act(() => hook.result.current.triggerTechnique('astrology'));
    expect(mocks.publicApi).toHaveBeenCalledTimes(1);
    expect(publish.mock.calls[2][1]).toBeNull();
  });
});

describe('星运与 AI 会话往返状态保留', () => {
  type Request = { payload: any; resolve: (chart: any) => void };
  let requests: Request[];
  const natal = (payload: any) => ({
    kind: 'astrology', name: payload.name, params: payload.params, coreVersion: 'native-test', calculatedAt: '2026-11-02T00:00:00Z',
    result: { chart: { ...fixtures.chartObj.chart, houses: Array.from({ length: 12 }, (_, i) => ({ id: `House${i + 1}`, lon: i * 30, signlon: 0 })) }, lots: fixtures.chartObj.lots },
  });
  const complete = async (index: number) => {
    await act(async () => { requests[index].resolve(natal(requests[index].payload)); await Promise.resolve(); });
  };
  const row = (level: number) => document.querySelector<HTMLElement>(`[role="treeitem"][aria-level="${level}"]`)!;
  async function openConfiguredRelease() {
    fireEvent.click(await screen.findByTitle('福点精神点释放大运高峰年', {}, { timeout: 20000 }));
    await screen.findByRole('combobox', { name: '黄道星释推运基点' });
    await waitFor(() => expect(row(1)?.querySelector('.zr-toggle')).toBeTruthy());
    chooseSelectValue('黄道星释推运基点', 'Leo');
    await waitFor(() => expect(mocks.build).toHaveBeenLastCalledWith(expect.anything(), expect.objectContaining({ sign: 'Leo', stopLevelIdx: 3 })));
    await waitFor(() => expect(row(1)?.querySelector('.zr-toggle')).toBeTruthy());
    chooseSelectValue('黄道星释 AI 输出范围', 'l4_in_l3');
    for (let level = 1; level <= 2; level++) fireEvent.click(within(row(level)).getByRole('button', { name: new RegExp(`展开 第${level}层`) }));
    fireEvent.click(row(3).querySelector('.zr-node')!);
  }
  async function askAi() {
    const button = await waitFor(() => {
      const topbar = screen.queryByTestId('topbar-actions');
      const action = topbar
        ? within(topbar).getByRole('button', { name: '问 AI' })
        : screen.getByRole('button', { name: '在灵枢中追问当前运限' });
      expect(action).toBeEnabled();
      return action;
    });
    fireEvent.click(button);
  }
  const findVisibleAiSource = () => screen.findByRole('region', { name: 'AI 排盘来源' });

  beforeEach(() => {
    localStorage.clear(); __resetTechniqueSnapshots();
    vi.stubGlobal('indexedDB', new IDBFactory());
    vi.stubGlobal('fetch', async (url: string) => String(url).endsWith('/health') ? Response.json({ coreConfigured: true }) : Response.json([]));
    window.history.replaceState(null, '', "/chart/direction");
    requests = []; mocks.aiChart = null;
    mocks.calculate.mockReset().mockImplementation((payload) => payload.name === '黄道星释整宫盘'
      ? Promise.resolve(natal(payload)) : new Promise((resolve) => requests.push({ payload, resolve })));
    mocks.build.mockReset().mockImplementation(async (_call, opts) => opts.stopLevelIdx === 0 ? fixtures.lists['Leo/0'] : fixtures.lists['Leo/3']);
  });

  it('星释经 AI 往返保留基点、展开与选中状态，隐藏时不占位且不重复取数', async () => {
    render(<App />);
    await waitFor(() => expect(requests).toHaveLength(1)); await complete(0);
    await openConfiguredRelease();
    const panel = screen.getByRole('tabpanel', { name: '黄道星释' });
    expect(row(3)).toHaveAttribute('aria-selected', 'true');
    const buildCount = mocks.build.mock.calls.length;
    const wholeCount = mocks.calculate.mock.calls.filter(([payload]) => payload.name === '黄道星释整宫盘').length;
    await askAi(); expect(await findVisibleAiSource()).toHaveTextContent('我的命盘');
    const calculationId = mocks.aiChart.calculationId;
    expect(panel).toBeInTheDocument(); expect(panel).not.toBeVisible();
    expect(screen.queryByRole('combobox', { name: '黄道星释推运基点' })).toBeNull();
    const hidden = panel.closest<HTMLElement>('[hidden]');
    expect(hidden).toBeTruthy(); expect(getComputedStyle(hidden!).display).toBe('none');
    act(() => window.history.back());
    await waitFor(() => expect(window.location.pathname).toContain("/chart/direction"));
    expect(screen.getByRole('tabpanel', { name: '黄道星释' })).toBe(panel);
    expect(screen.getByRole('combobox', { name: '黄道星释推运基点' })).toHaveTextContent('狮子');
    expect(screen.getByRole('combobox', { name: '黄道星释 AI 输出范围' })).toHaveTextContent('输出某个L3下全部L4');
    expect(row(3)).toHaveAttribute('aria-selected', 'true');
    expect(mocks.build).toHaveBeenCalledTimes(buildCount);
    expect(mocks.calculate.mock.calls.filter(([payload]) => payload.name === '黄道星释整宫盘')).toHaveLength(wholeCount);
    await askAi(); await findVisibleAiSource();
    expect(mocks.aiChart.calculationId).toBe(calculationId);
  });

  it('AI 期间换档使旧星释来源失效，保留基点与输出范围并清空旧运期路径', async () => {
    render(<App />);
    await waitFor(() => expect(requests).toHaveLength(1)); await complete(0);
    await openConfiguredRelease();
    const panel = screen.getByRole('tabpanel', { name: '黄道星释' });
    await askAi(); await findVisibleAiSource();
    const oldChart = mocks.aiChart;
    expect(resolveTechniqueSnapshotForChart('zodialrelease', oldChart)).not.toBeNull();
    act(() => setActiveProfileId('profile-friend'));
    expect(screen.queryByRole('region', { name: 'AI 排盘来源' })).toBeNull();
    expect(resolveTechniqueSnapshotForChart('zodialrelease', oldChart)).toBeNull();
    await waitFor(() => expect(requests).toHaveLength(2)); await complete(1);
    expect(await findVisibleAiSource()).toHaveTextContent('好友-坤造');
    const newChart = mocks.aiChart;
    expect(newChart.calculationId).not.toBe(oldChart.calculationId);
    await waitFor(() => expect(resolveTechniqueSnapshotForChart('zodialrelease', newChart)).not.toBeNull());
    act(() => window.history.back());
    await waitFor(() => expect(window.location.pathname).toContain("/chart/direction"));
    expect(screen.getByRole('tabpanel', { name: '黄道星释' })).toBe(panel);
    expect(screen.getByRole('combobox', { name: '黄道星释推运基点' })).toHaveTextContent('狮子');
    expect(screen.getByRole('combobox', { name: '黄道星释 AI 输出范围' })).toHaveTextContent('输出某个L3下全部L4');
    expect(row(3)).toBeNull(); expect(row(1)).toHaveAttribute('aria-selected', 'false');
    expect(resolveTechniqueSnapshotForChart('zodialrelease', oldChart)).toBeNull();
    expect(requests).toHaveLength(2);
  });

  it('桌面从 AI 返回后星运工具重新接入顶栏并可打开', async () => {
    const previous = Object.getOwnPropertyDescriptor(window, 'matchMedia');
    Object.defineProperty(window, 'matchMedia', { configurable: true, value: (query: string) => ({
      matches: query.includes('min-width: 1024px'), media: query, onchange: null,
      addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false,
    }) });
    const view = render(<App />);
    try {
      await waitFor(() => expect(requests).toHaveLength(1)); await complete(0);
      const tools = await screen.findByRole('button', { name: '星运工具（桌面）' });
      expect(tools.closest('.xy-direction-tools-slot')).toBeTruthy();
      await askAi(); await findVisibleAiSource();
      expect(screen.queryByRole('button', { name: '星运工具（桌面）' })).toBeNull();
      act(() => window.history.back());
      await waitFor(() => expect(window.location.pathname).toContain("/chart/direction"));
      const restored = await screen.findByRole('button', { name: '星运工具（桌面）' });
      expect(restored.closest('.xy-direction-tools-slot')).toBeTruthy();
      fireEvent.click(restored);
      expect(await screen.findByRole('button', { name: '设定本命基准' })).toBeEnabled();
      act(() => window.history.forward());
      expect(await findVisibleAiSource()).toBeVisible();
      await waitFor(() => expect(screen.queryByRole('button', { name: '设定本命基准' })).toBeNull());
    } finally {
      view.unmount();
      if (previous) Object.defineProperty(window, 'matchMedia', previous);
      else Reflect.deleteProperty(window, 'matchMedia');
    }
  });

  it('切回普通命盘时卸载星运会话', async () => {
    render(<App />);
    await waitFor(() => expect(requests).toHaveLength(1)); await complete(0);
    await openConfiguredRelease();
    const panel = screen.getByRole('tabpanel', { name: '黄道星释' });
    await askAi(); await findVisibleAiSource();
    expect(panel).toBeInTheDocument();
    act(() => { window.history.pushState(null, '', "/chart/input/astrochart"); window.dispatchEvent(new PopStateEvent('popstate')); });
    expect(panel).not.toBeInTheDocument();
  });

  it('AI 中换档后提前返回，旧运期在新盘完成前不可见', async () => {
    render(<App />);
    await waitFor(() => expect(requests).toHaveLength(1)); await complete(0);
    await openConfiguredRelease();
    await askAi(); await findVisibleAiSource();
    const oldChart = mocks.aiChart;
    act(() => setActiveProfileId('profile-friend'));
    await waitFor(() => expect(requests).toHaveLength(2));
    act(() => window.history.back());
    await waitFor(() => expect(window.location.pathname).toContain("/chart/direction"));
    expect(screen.queryByRole('tree', { name: '黄道星释运期' })).toBeNull();
    expect(resolveTechniqueSnapshotForChart('zodialrelease', oldChart)).toBeNull();
    expect(within(screen.getByTestId('topbar-actions')).getByRole('button', { name: '问 AI' })).toBeDisabled();
    await complete(1);
    await waitFor(() => expect(screen.getByRole('combobox', { name: '黄道星释推运基点' })).toHaveTextContent('狮子'));
    await screen.findByRole('tree', { name: '黄道星释运期' });
    expect(row(3)).toBeNull(); expect(row(1)).toHaveAttribute('aria-selected', 'false');
    await askAi();
    expect(await findVisibleAiSource()).toHaveTextContent('好友-坤造');
    expect(mocks.aiChart.calculationId).not.toBe(oldChart.calculationId);
    await waitFor(() => expect(resolveTechniqueSnapshotForChart('zodialrelease', mocks.aiChart)).not.toBeNull());
  });

  it('浏览器前进到 AI 时关闭主限表的浮动筛选', async () => {
    render(<App />);
    await waitFor(() => expect(requests).toHaveLength(1)); await complete(0);
    await askAi(); await findVisibleAiSource();
    act(() => window.history.back());
    await waitFor(() => expect(window.location.pathname).toContain("/chart/direction"));
    fireEvent.click(screen.getByRole('button', { name: '迫星筛选' }));
    await waitFor(() => expect(screen.getByRole('dialog', { name: '迫星筛选' })).toBeVisible());
    act(() => window.history.forward());
    await findVisibleAiSource();
    expect(screen.queryByRole('dialog', { name: '迫星筛选' })).toBeNull();
    act(() => window.history.back());
    await waitFor(() => expect(window.location.pathname).toContain("/chart/direction"));
    expect(screen.queryByRole('dialog', { name: '迫星筛选' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '迫星筛选' }));
    await waitFor(() => expect(screen.getByRole('dialog', { name: '迫星筛选' })).toBeVisible());
  });

  it('浏览器前进到 AI 时关闭行星年龄面板的浮动释义', async () => {
    localStorage.setItem('globalSetup', JSON.stringify({ showAstroMeaning: 1 }));
    render(<App />);
    await waitFor(() => expect(requests).toHaveLength(1)); await complete(0);
    fireEvent.click(screen.getByTitle('人生七阶段主宰行星时钟'));
    await askAi(); await findVisibleAiSource();
    act(() => window.history.back());
    await waitFor(() => expect(window.location.pathname).toContain("/chart/direction"));
    fireEvent.focus(within(screen.getByRole('list', { name: '人生七阶段' })).getByRole('button', { name: '太阳释义' }));
    expect(screen.getByRole('tooltip')).toBeVisible();
    act(() => window.history.forward());
    await findVisibleAiSource();
    expect(screen.queryByRole('tooltip')).toBeNull();
    act(() => window.history.back());
    await waitFor(() => expect(window.location.pathname).toContain("/chart/direction"));
    expect(screen.queryByRole('tooltip')).toBeNull();
    fireEvent.focus(within(screen.getByRole('list', { name: '人生七阶段' })).getByRole('button', { name: '太阳释义' }));
    expect(screen.getByRole('tooltip')).toBeVisible();
  });
});
