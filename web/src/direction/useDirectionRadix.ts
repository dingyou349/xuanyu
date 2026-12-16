import {useCallback, useEffect, useLayoutEffect, useRef, useState} from 'react';
import type {Chart} from '../types';
import type {UserProfile} from '../profile/profileManager';
import {directionProfileKey} from '../profile/profileIdentity';
import {calculateChartNative} from '../platform/tauriBridge';
import {parseCivilInputDate} from '../platform/calendar/civilCalendar';
import {buildVerifiedAstroRadix} from '../renderers/astro/astroOriginalRadixParams';
import {
  clearDirectionSnapshotSourceBridge as clearDirectionSnapshotSource,
  setDirectionSnapshotSourceBridge as setDirectionSnapshotSource,
} from '../ai/techniqueSnapshotScope';
import {buildRadixParamsFromProfile, initialClassicalParams} from './directionRadixParams';
import {clearDirectionCalculationCacheSource, setDirectionCalculationCacheSource} from './directionCalculationCache';
import {asOptionalRecord, asRecord, extractRawChart, type DirectionChartData, type UnknownRecord} from './directionTypes';

type Params = UnknownRecord;
type Status = 'idle' | 'loading' | 'ready' | 'error';

export interface DirectionRadixController {
  profileKey: string;
  requestId: number;
  status: Status;
  chart: Chart | null;
  params: Params;
  error: string;
  recalculate: (params: Params, name?: string) => Promise<boolean>;
}

type State = Omit<DirectionRadixController, 'recalculate'> & {name: string; sessionId: number};

export {directionProfileKey} from '../profile/profileIdentity';

function verifiedSeed(chart: Chart | null | undefined, profile: UserProfile): chart is Chart {
  if (!chart || chart.kind !== 'astrology') return false;
  const value = asRecord(chart);
  const raw = extractRawChart(chart);
  if (!Array.isArray(raw?.objects) || !raw.objects.length) return false;
  const source = asOptionalRecord(value.sourceCoordinates);
  const comparison = source?.lat != null && source?.lon != null
    ? {...value, params: {...asRecord(value.params), lat: source.lat, lon: source.lon}}
    : value;
  if (!buildVerifiedAstroRadix(comparison, {date: profile.date, ad: (parseCivilInputDate(profile.date)?.year ?? 1) < 0 ? -1 : 1, time: profile.time, zone: profile.zone,
    lat: profile.latitude, lon: profile.longitude}).hasBirth) return false;
  const resultParams = asOptionalRecord(asRecord(value.result).params);
  if (source) {
    const lat = resultParams?.lat ?? resultParams?.latitude;
    const lon = resultParams?.lon ?? resultParams?.longitude;
    if (lat == null || lon == null || String(lat).trim() === '' || String(lon).trim() === '' ||
        !buildVerifiedAstroRadix(value, {lat, lon}).hasBirth) return false;
  }
  const params = asOptionalRecord(value.params) || resultParams || {};
  const gender = String(params.gender ?? asRecord(params.options).gender ?? resultParams?.gender ?? '').toLowerCase();
  return profile.gender === 'male' ? ['male', '1', 'true', '男', '乾造'].includes(gender)
    : ['female', '0', 'false', '女', '坤造'].includes(gender);
}

const sessionNonce = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
let generation = 0;
function nextCalculationId(): string {
  return `${sessionNonce}-${++generation}`;
}

/** The workbench and its AI destination share one native, latest-request radix. */
export function useDirectionRadix({enabled, profile, initialChart, initialProfileKey}: {
  enabled: boolean;
  profile: UserProfile;
  initialChart?: Chart | null;
  /** Identity captured when the parent was actually calculated. */
  initialProfileKey?: string | null;
}): DirectionRadixController {
  const key = directionProfileKey(profile);
  // Leaving the direction/AI scope ends that calculation session. Track the
  // transition during render so re-entry never exposes an earlier chart.
  const sessionId = useRef(0);
  const previousEnabled = useRef(enabled);
  const parentAtExit = useRef<Chart | null | undefined>(initialChart);
  if (previousEnabled.current && !enabled) {
    sessionId.current++;
    parentAtExit.current = initialChart;
  }
  previousEnabled.current = enabled;
  const profileRef = useRef(profile);
  const keyRef = useRef(key);
  const enabledRef = useRef(enabled);
  const initialChartRef = useRef(initialChart);
  const initialProfileKeyRef = useRef(initialProfileKey);
  profileRef.current = profile;
  keyRef.current = key;
  enabledRef.current = enabled;
  initialChartRef.current = initialChart;
  initialProfileKeyRef.current = initialProfileKey;
  const [state, setState] = useState<State>(() => ({
    profileKey: key, requestId: 0, status: 'idle', chart: null, sessionId: sessionId.current,
    params: buildRadixParamsFromProfile(profile, initialClassicalParams()), error: '', name: profile.name,
  }));
  const stateRef = useRef(state);
  const nextRequest = useRef(0);
  const entered = useRef(false);
  const alive = useRef(true);

  const publish = useCallback((next: State) => {
    stateRef.current = next;
    setState(next);
  }, []);

  const begin = useCallback(async (params: Params, name: string): Promise<boolean> => {
    const profileKey = keyRef.current;
    const scope = sessionId.current;
    const requestId = ++nextRequest.current;
    // Invalidate all direction consumers before a new native result can arrive.
    setDirectionCalculationCacheSource(null);
    setDirectionSnapshotSource(null);
    publish({profileKey, requestId, status: 'loading', chart: null, params, error: '', name, sessionId: scope});
    const ownsRequest = () => alive.current && enabledRef.current && sessionId.current === scope &&
      keyRef.current === profileKey && nextRequest.current === requestId;
    try {
      const full = await calculateChartNative<DirectionChartData>({kind: 'astrology', name, params, fullAstrology: true});
      if (!ownsRequest()) return false;
      const raw = extractRawChart(full);
      if (!Array.isArray(raw?.objects) || raw.objects.length === 0) {
        throw new Error('原生本命重排没有返回真实星体与星盘');
      }
      // The generation identifies this calculation without changing its math.
      const calculationId = nextCalculationId();
      const chart = {...full, calculationId} as unknown as Chart;
      if (enabledRef.current) {
        setDirectionCalculationCacheSource(calculationId);
        setDirectionSnapshotSource(chart);
      }
      publish({profileKey, requestId, status: 'ready', chart, params: asRecord(chart.params) as Params, error: '', name, sessionId: scope});
      return true;
    } catch (error) {
      if (!ownsRequest()) return false;
      publish({profileKey, requestId, status: 'error', chart: null, params,
        error: error instanceof Error ? error.message : String(error), name, sessionId: scope});
      return false;
    }
  }, [publish]);

  const recalculate = useCallback((params: Params, name?: string) => {
    const current = stateRef.current;
    const fallback = current.profileKey === keyRef.current ? current.name : profileRef.current.name;
    return begin(params, name || fallback);
  }, [begin]);

  // The prior source must be inactive as soon as a new profile/session commits,
  // before passive effects or child calculations can observe the old result.
  useLayoutEffect(() => {
    clearDirectionCalculationCacheSource();
    return clearDirectionCalculationCacheSource;
  }, [enabled, key]);

  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; clearDirectionCalculationCacheSource(); clearDirectionSnapshotSource(); };
  }, []);

  useEffect(() => {
    if (!enabled) {
      clearDirectionCalculationCacheSource();
      clearDirectionSnapshotSource();
      return;
    }
    const current = stateRef.current;
    const sameSession = current.sessionId === sessionId.current;
    if (sameSession && current.profileKey === key && current.status !== 'idle') {
      setDirectionCalculationCacheSource(current.status === 'ready' ? current.chart?.calculationId || null : null);
      setDirectionSnapshotSource(current.status === 'ready' ? current.chart : null);
      return;
    }
    const p = profileRef.current;
    const sameProfile = entered.current && current.profileKey === key;
    const maySeed = !entered.current || (!sameSession && sameProfile && initialChartRef.current !== parentAtExit.current);
    const seed = maySeed && initialProfileKeyRef.current === key && verifiedSeed(initialChartRef.current, p)
      ? initialChartRef.current : null;
    // Re-entry recomputes the latest manual input unless a newer verified
    // parent was calculated while the direction workspace was closed.
    const params = seed ? seed.params as unknown as Params
      : (!sameSession && sameProfile ? current.params : buildRadixParamsFromProfile(p, initialClassicalParams()));
    const name = seed?.name || (!sameSession && sameProfile ? current.name : p.name);
    entered.current = true;
    void begin(params, name);
  }, [enabled, key, begin]);

  // A changed profile must never expose the previous result for one render
  // while the effect that starts its calculation is still pending.
  if (state.profileKey !== key || state.sessionId !== sessionId.current) {
    const params = state.profileKey === key ? state.params : buildRadixParamsFromProfile(profile, initialClassicalParams());
    return {profileKey: key, requestId: state.requestId, status: enabled ? 'loading' : 'idle',
      chart: null, params, error: '', recalculate};
  }
  return {...state, recalculate};
}
