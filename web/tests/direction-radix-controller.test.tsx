import { act, renderHook, waitFor } from '@testing-library/react';
import { useLayoutEffect } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { directionProfileKey, useDirectionRadix } from '../src/direction/useDirectionRadix';
import { sourceSignature } from '../src/ai/sourceIdentity';
import { DEFAULT_PROFILES, type UserProfile } from '../src/profile/profileManager';
import { __resetTechniqueSnapshots, saveTechniqueSnapshot, resolveTechniqueSnapshotForChart } from '../src/ai/techniqueSnapshots';
import { clearDirectionCalculationCacheSource, loadDirectionCalculation, setDirectionCalculationCacheSource } from '../src/direction/directionCalculationCache';

const native = vi.hoisted(() => ({ calculate: vi.fn() }));
vi.mock('../src/platform/tauriBridge', async (original) => ({
  ...(await original<typeof import('../src/platform/tauriBridge')>()),
  calculateChartNative: native.calculate,
}));

type Request = { payload: any; resolve: (chart: any) => void; reject: (error: Error) => void };
let requests: Request[];
const profile = DEFAULT_PROFILES[0];
function result(payload: any): {kind:string; name:string; params:any; coreVersion:string; calculatedAt:string;
  sourceCoordinates?: {lat:string | number; lon:string | number};
  result:{params?: {lat?:number; lon?:number}; chart:{objects:{id:string; lon:number}[]}}} {
  return { kind: 'astrology', name: payload.name, params: payload.params, coreVersion: 'native-test',
    calculatedAt: '2026-11-02T00:00:00Z', result: { chart: { objects: [{ id: 'Sun', lon: 10 }] } } };
}
async function finish(index: number, response = result(requests[index].payload)) {
  await act(async () => { requests[index].resolve(response); await Promise.resolve(); });
}
function useHarness(initial: {enabled: boolean; profile: UserProfile; initialChart?: any; initialProfileKey?: string | null}) {
  return renderHook((props) => useDirectionRadix(props), { initialProps: initial });
}
beforeEach(() => {
  localStorage.clear();
  __resetTechniqueSnapshots();
  requests = [];
  native.calculate.mockReset();
  native.calculate.mockImplementation((payload) => new Promise((resolve, reject) => requests.push({payload, resolve, reject})));
});
afterEach(() => { __resetTechniqueSnapshots(); clearDirectionCalculationCacheSource(); vi.restoreAllMocks(); });

it('recomputes a verified parent seed natively without exposing its old positions', async () => {
  const seed = result({name: '自定义本命', params: {date: profile.date, time: profile.time, zone: profile.zone,
    latitude: profile.latitude, longitude: profile.longitude, gender: profile.gender, hsys: 3, zodiacal: 0}});
  const {result: state} = useHarness({enabled: true, profile, initialChart: seed, initialProfileKey: directionProfileKey(profile)});
  await waitFor(() => expect(requests).toHaveLength(1));
  expect(requests[0].payload).toMatchObject({kind: 'astrology', name: '自定义本命', fullAstrology: true, params: {hsys: 3}});
  expect(state.current.chart).toBeNull();
  expect(state.current.status).toBe('loading');
  await finish(0);
  expect(state.current.status).toBe('ready');
  expect(state.current.chart).not.toBe(seed);
  expect(state.current.chart?.name).toBe('自定义本命');
});

it('publishes calculated coordinate parameters with the native chart', async () => {
  const {result: state} = useHarness({enabled:true, profile});
  await waitFor(() => expect(requests).toHaveLength(1));
  const response=result(requests[0].payload);
  response.params={...response.params,lat:'31n14',latitude:31+14/60};
  await finish(0,response);
  expect(state.current.params).toEqual(response.params);
});

it('verifies precise profile coordinates against the preserved source before reusing a seed', async () => {
  const precise={...profile,latitude:31.2345,longitude:121.4567};
  const seed=result({name:'自定义本命',params:{date:precise.date,time:precise.time,zone:precise.zone,
    lat:'31n14',lon:'121e27',latitude:31+14/60,longitude:121+27/60,gender:precise.gender,hsys:3}});
  seed.sourceCoordinates={lat:precise.latitude,lon:precise.longitude};
  seed.result.params={lat:31+14/60,lon:121+27/60};
  const {unmount}=useHarness({enabled:true,profile:precise,initialChart:seed,initialProfileKey:directionProfileKey(precise)});
  await waitFor(()=>expect(requests).toHaveLength(1));
  expect(requests[0].payload.params.hsys).toBe(3);
  unmount();
  const changed={...precise,latitude:31.2346};
  useHarness({enabled:true,profile:changed,initialChart:seed,initialProfileKey:directionProfileKey(changed)});
  await waitFor(()=>expect(requests).toHaveLength(2));
  expect(requests[1].payload.params.hsys).not.toBe(3);
});

it('rejects a mismatching seed and handles same-birth different profile IDs as fresh requests', async () => {
  const wrong = result({name: '旧命盘', params: {date: '1980-01-01', time: profile.time, zone: profile.zone,
    latitude: profile.latitude, longitude: profile.longitude, gender: profile.gender, hsys: 3}});
  const {result: state, rerender} = useHarness({enabled: true, profile, initialChart: wrong, initialProfileKey: directionProfileKey(profile)});
  await waitFor(() => expect(requests).toHaveLength(1));
  expect(requests[0].payload.name).toBe(profile.name);
  await finish(0);
  const next = {...profile, id: 'same-birth', name: '同生辰好友'};
  rerender({enabled: true, profile: next, initialChart: wrong, initialProfileKey: directionProfileKey(profile)});
  expect(state.current.chart).toBeNull();
  await waitFor(() => expect(requests).toHaveLength(2));
  expect(requests[1].payload.name).toBe(next.name);
  expect(requests[1].payload.params.hsys).not.toBe(3);
  await finish(1);
  expect(state.current.chart?.name).toBe(next.name);
});

it('keeps only the latest profile response when requests finish out of order', async () => {
  const {result: state, rerender} = useHarness({enabled: true, profile});
  await waitFor(() => expect(requests).toHaveLength(1));
  const b = DEFAULT_PROFILES[1], c = DEFAULT_PROFILES[2];
  rerender({enabled: true, profile: b});
  await waitFor(() => expect(requests).toHaveLength(2));
  rerender({enabled: true, profile: c});
  await waitFor(() => expect(requests).toHaveLength(3));
  expect(state.current.chart).toBeNull();
  await finish(2);
  await finish(1);
  await finish(0);
  expect(state.current.chart?.name).toBe(c.name);
});

it('clears the current chart immediately and gives same-parameter recalculations distinct snapshot identities', async () => {
  const {result: state} = useHarness({enabled: true, profile});
  await waitFor(() => expect(requests).toHaveLength(1));
  await finish(0);
  const old = state.current.chart!;
  const oldSignature = sourceSignature(old);
  act(() => { saveTechniqueSnapshot('zodialrelease', '旧判读', {sourceSignature: oldSignature}); });
  expect(resolveTechniqueSnapshotForChart('zodialrelease', old)?.content).toBe('旧判读');
  let completed!: Promise<boolean>;
  act(() => { completed = state.current.recalculate(state.current.params); });
  expect(state.current.chart).toBeNull();
  expect(state.current.status).toBe('loading');
  expect(resolveTechniqueSnapshotForChart('zodialrelease', old)).toBeNull();
  await finish(1);
  expect(await completed).toBe(true);
  const fresh = state.current.chart!;
  expect(sourceSignature(fresh)).not.toBe(oldSignature);
  expect(resolveTechniqueSnapshotForChart('zodialrelease', fresh)).toBeNull();
  act(() => { saveTechniqueSnapshot('zodialrelease', '迟到的旧判读', {sourceSignature: oldSignature}); });
  expect(resolveTechniqueSnapshotForChart('zodialrelease', fresh)).toBeNull();
});

it('does not fall back to an old chart when native calculation fails or returns no objects, and permits retry', async () => {
  const {result: state} = useHarness({enabled: true, profile});
  await waitFor(() => expect(requests).toHaveLength(1));
  await finish(0, {...result(requests[0].payload), result: {chart: {objects: []}}});
  expect(state.current.status).toBe('error');
  expect(state.current.chart).toBeNull();
  expect(state.current.error).toBeTruthy();
  let completed!: Promise<boolean>;
  act(() => { completed = state.current.recalculate(state.current.params); });
  await act(async () => { requests[1].reject(new Error('offline')); await Promise.resolve(); });
  expect(await completed).toBe(false);
  expect(state.current.status).toBe('error');
  expect(state.current.chart).toBeNull();
  act(() => { completed = state.current.recalculate(state.current.params); });
  await finish(2);
  expect(await completed).toBe(true);
  expect(state.current.status).toBe('ready');
});

it('recalculates on a new direction session and retains its latest manual parameters', async () => {
  const {result: state, rerender} = useHarness({enabled: true, profile});
  await waitFor(() => expect(requests).toHaveLength(1));
  await finish(0);
  let pending!: Promise<boolean>;
  act(() => { pending = state.current.recalculate({...state.current.params, hsys: 3}); });
  await finish(1);
  await pending;
  const old = state.current.chart!;
  rerender({enabled: false, profile});
  rerender({enabled: true, profile});
  expect(state.current.chart).toBeNull();
  await waitFor(() => expect(requests).toHaveLength(3));
  expect(requests[2].payload.params.hsys).toBe(3);
  await finish(2);
  expect(sourceSignature(state.current.chart)).not.toBe(sourceSignature(old));
});

it('blocks a previous session response and recomputes an updated verified parent seed', async () => {
  const seed = result({name:'更新本命', params:{date:profile.date, time:profile.time, zone:profile.zone,
    latitude:profile.latitude, longitude:profile.longitude, gender:profile.gender, hsys:7, zodiacal:0}});
  const {result: state, rerender} = useHarness({enabled: true, profile, initialChart: null});
  await waitFor(() => expect(requests).toHaveLength(1));
  rerender({enabled:false, profile, initialChart:null});
  rerender({enabled:false, profile, initialChart:seed, initialProfileKey:directionProfileKey(profile)});
  rerender({enabled:true, profile, initialChart:seed, initialProfileKey:directionProfileKey(profile)});
  await waitFor(() => expect(requests).toHaveLength(2));
  expect(requests[1].payload).toMatchObject({name:'更新本命', params:{hsys:7}, fullAstrology:true});
  await finish(0);
  expect(state.current.chart).toBeNull();
  await finish(1);
  expect(state.current.chart?.name).toBe('更新本命');
});

it('does not seed a different profile from a same-birth parent left by the previous session', async () => {
  const seed = result({name:'旧档案', params:{date:profile.date, time:profile.time, zone:profile.zone,
    latitude:profile.latitude, longitude:profile.longitude, gender:profile.gender, hsys:7, zodiacal:0}});
  const {rerender} = useHarness({enabled:true, profile, initialChart:seed, initialProfileKey:directionProfileKey(profile)});
  await waitFor(() => expect(requests).toHaveLength(1));
  await finish(0);
  rerender({enabled:false, profile, initialChart:seed, initialProfileKey:directionProfileKey(profile)});
  const other = {...profile, id:'same-birth-other', name:'新档案'};
  rerender({enabled:true, profile:other, initialChart:seed, initialProfileKey:directionProfileKey(profile)});
  await waitFor(() => expect(requests).toHaveLength(2));
  expect(requests[1].payload.name).toBe('新档案');
  expect(requests[1].payload.params.hsys).not.toBe(7);
});

it('rejects a same-birth parent when its recorded profile is different or unknown on first entry', async () => {
  const seed = result({name:'另一档案的自定义标题', params:{date:profile.date, time:profile.time, zone:profile.zone,
    latitude:profile.latitude, longitude:profile.longitude, gender:profile.gender, hsys:7, zodiacal:0}});
  const other = {...profile, id:'same-birth-other', name:'另一档案'};
  const first = useHarness({enabled:true, profile, initialChart:seed, initialProfileKey:directionProfileKey(other)});
  await waitFor(() => expect(requests).toHaveLength(1));
  expect(requests[0].payload.name).toBe(profile.name);
  expect(requests[0].payload.params.hsys).not.toBe(7);
  first.unmount();
  const second = useHarness({enabled:true, profile, initialChart:seed, initialProfileKey:null});
  await waitFor(() => expect(requests).toHaveLength(2));
  expect(requests[1].payload.name).toBe(profile.name);
  expect(requests[1].payload.params.hsys).not.toBe(7);
  second.unmount();
});

it('activates reuse only for the successful radix and invalidates it before manual recalculation', async () => {
  const hook = useHarness({enabled: true, profile});
  await waitFor(() => expect(requests).toHaveLength(1));
  await finish(0);
  const oldId = hook.result.current.chart!.calculationId!;
  const calculate = vi.fn(async () => ({value: calculate.mock.calls.length}));
  const run = (id: string) => loadDirectionCalculation(id, 'progression', {year: 2000}, calculate);
  expect(await run(oldId)).toEqual({value: 1});
  expect(await run(oldId)).toEqual({value: 1});
  let completed!: Promise<boolean>;
  act(() => { completed = hook.result.current.recalculate(hook.result.current.params); });
  expect(await run(oldId)).toEqual({value: 2});
  expect(await run(oldId)).toEqual({value: 3});
  await finish(1);
  expect(await completed).toBe(true);
  const newId = hook.result.current.chart!.calculationId!;
  expect(newId).not.toBe(oldId);
  expect(await run(newId)).toEqual({value: 4});
  expect(await run(newId)).toEqual({value: 4});
  hook.unmount();
  expect(await run(newId)).toEqual({value: 5});
  expect(await run(newId)).toEqual({value: 6});
});

it('invalidates the old calculation during the commit for a changed profile', async () => {
  const other = DEFAULT_PROFILES[1];
  let oldId = '';
  let duringCommit: Promise<number> | undefined;
  const calculate = vi.fn(async () => calculate.mock.calls.length);
  const hook = renderHook((input: {enabled: boolean; profile: UserProfile}) => {
    const state = useDirectionRadix(input);
    useLayoutEffect(() => {
      if (input.profile.id === other.id) {
        duringCommit = loadDirectionCalculation(oldId, 'progression', {year: 2000}, calculate);
      }
    }, [input.profile]);
    return state;
  }, {initialProps: {enabled: true, profile}});
  await waitFor(() => expect(requests).toHaveLength(1));
  await finish(0);
  oldId = hook.result.current.chart!.calculationId!;
  setDirectionCalculationCacheSource(oldId);
  expect(await loadDirectionCalculation(oldId, 'progression', {year: 2000}, calculate)).toBe(1);
  hook.rerender({enabled: true, profile: other});
  expect(await duringCommit).toBe(2);
  hook.unmount();
});

it('invalidates reuse as the direction workspace is disabled', async () => {
  const hook = useHarness({enabled: true, profile});
  await waitFor(() => expect(requests).toHaveLength(1));
  await finish(0);
  const id = hook.result.current.chart!.calculationId!;
  setDirectionCalculationCacheSource(id);
  const calculate = vi.fn(async () => calculate.mock.calls.length);
  const run = () => loadDirectionCalculation(id, 'progression', {}, calculate);
  expect(await run()).toBe(1);
  hook.rerender({enabled: false, profile});
  expect(await run()).toBe(2);
  expect(await run()).toBe(3);
});

it.each([
  [undefined], [{lat:31+14/60}], [{lon:121+27/60}], [{lat:31+15/60,lon:121+27/60}],
])('rejects provenance-tagged seeds with missing or mismatched calculated coordinates %#', async (calculated) => {
  const precise={...profile,latitude:31.2345,longitude:121.4567};
  const seed=result({name:'自定义本命',params:{date:precise.date,time:precise.time,zone:precise.zone,
    lat:'31n14',lon:'121e27',gender:precise.gender,hsys:3}});
  seed.sourceCoordinates={lat:precise.latitude,lon:precise.longitude};
  seed.result.params=calculated;
  useHarness({enabled:true,profile:precise,initialChart:seed,initialProfileKey:directionProfileKey(precise)});
  await waitFor(()=>expect(requests).toHaveLength(1));
  expect(requests[0].payload.params.hsys).not.toBe(3);
});
