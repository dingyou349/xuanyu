import { useEffect, useState, type DependencyList } from 'react';
import { CLASSICAL_GLOBALS_EVENT, CLASSICAL_GLOBALS_STORAGE_KEY } from '../renderers/astroClassical/classicalChartGlobals.js';
import { URANIAN_DISPLAY_EVENT } from './original/astro/UranianDialStyle';
import { GEPHEM_DISPLAY_EVENT, GEPHEM_STORE_KEY } from '../platform/germany/graphicEphemeris';
import { germanyUsesExternalPartner } from './germanyMountComputation';
import { ARCHIVE_CHANGED_EVENT, ARCHIVE_REVISION_KEY, refreshArchiveRevision } from '../archive/archiveRevision';
import { usesDefaultPlanetaryArcMoment, usesDefaultTimedMoment } from './progressionSettings';
import { GLOBAL_SETTINGS_EVENT, GLOBAL_SETUP_STORAGE_KEY } from '../shell/globalSettings';
import { usesKinastroDayBoundary } from './kinastroComputation';
import { subscribeYanqin } from '../platform/yanqin/yanqinStore.js';
import { subscribeSuzhanAscRaMode } from '../platform/suzhan/ascRaMode';
import { CETIAN_SETTINGS_EVENT, CETIAN_SETTINGS_KEY } from './cetianMountSnapshot';
import { qizhengkinUsesNow } from './qizhengkinMountSnapshot';
import { usesBaziMountDayBoundary } from './baziMountSettings';
import { PD_CUSTOM_TERMS_EVENT, PD_CUSTOM_TERMS_STORAGE } from '../direction/pdOriginalCustomTerms';
import { DRACONIC_HOUSE_SETTINGS_EVENT, DRACONIC_HOUSE_SETTINGS_KEY } from '../direction/draconicHouseSettings';
import { EGYPT_SCHOOL_STORAGE_KEY } from '../renderers/astroEgypt/egyptianSchools.js';
import { ZIWEI_BRIGHTNESS_CUSTOM_STORAGE_KEY, ZIWEI_CUSTOM_SETTINGS_EVENT,
  ZIWEI_SIHUA_CUSTOM_STORAGE_KEY } from '../platform/zeri/ziweiCustomSettings';
import { QIZHENG_DISPLAY_EVENT, QIZHENG_DISPLAY_KEY } from '../renderers/qizheng/qizhengDisplayStore';
import { subscribeAuxiliaryLabSettings } from '../renderers/auxiliary/labCalculationSettings';
import { withDerivedMountDependencies } from './derivedMountKeys';
import {eastAsiaSettingsStore,zhufangSettingsStore,subscribeArtsFlowYear} from '../platform/eastasia/settings';
import {nextArtsClockBoundary} from '../platform/eastasia/artsClock';
import {artsSourceParams} from '../renderers/arts/artsFingerprint';
import {indiaTableSettingsStore} from '../platform/india/indiaTableSettings';
import {mundaneCycleSettingsStore,subscribeMundaneCycleYears} from '../platform/mundane/mundaneCycleSettings';
import {babylonPageSettingsStore} from '../platform/babylon/babylonPageSettings';
import { CHART_DETAIL_SETTINGS_EVENT, CHART_DETAIL_SETTINGS_KEY } from '../renderers/deck/astroChartDetailSettings';
import { TECHNIQUE_PROVIDER_EVENT, TECHNIQUE_PROVIDER_KEY } from '../techniques/settings';
import { ashtakootaPreferenceForSources, subscribeAshtakootaSide } from '../platform/relative/ashtakoota';

const dayMs = 24 * 60 * 60 * 1000;
function nextMidnight(zone: unknown, now: number): number | null {
  const match = /^([+-])(\d{2}):(\d{2})$/.exec(String(zone || ''));
  if (!match) return null;
  const hours = Number(match[2]), minutes = Number(match[3]);
  if (hours > 14 || minutes > 59 || (hours === 14 && minutes !== 0)) return null;
  const offset = (hours * 60 + minutes) * (match[1] === '+' ? 1 : -1) * 60_000;
  const localTime = now + offset;
  return (Math.floor(localTime / dayMs) + 1) * dayMs - localTime + 50;
}

function nextLocalMidnightMs(now = Date.now()): number {
  const tomorrow = new Date(now);
  tomorrow.setHours(24, 0, 0, 50);
  return Math.max(50, tomorrow.getTime() - now);
}

function useRevisionSubscription(
  active: boolean,
  onBump: () => void,
  opts: {
    events?: readonly string[];
    storageKeys?: readonly string[];
    throttleClassical?: boolean;
    visibility?: boolean;
    focusWake?: boolean;
    delayMs?: number | null;
    subscribe?: (changed: () => void) => Array<() => void>;
  },
  deps: DependencyList,
) {
  useEffect(() => {
    if (!active) return;
    let later: number | undefined;
    const wake = () => { if (document.visibilityState === 'visible') onBump(); };
    const storage = (event: StorageEvent) => {
      if (opts.storageKeys?.some(key => event.key === key || event.key === null)) onBump();
      if (opts.throttleClassical && (event.key === CLASSICAL_GLOBALS_STORAGE_KEY || event.key === null)) {
        // The classical store throttles detection of cross-tab writes.
        window.clearTimeout(later);
        later = window.setTimeout(onBump, 1100);
      }
    };
    const unsubs = opts.subscribe ? opts.subscribe(onBump) : [];
    for (const ev of opts.events ?? []) window.addEventListener(ev, onBump);
    if (opts.storageKeys?.length || opts.throttleClassical) window.addEventListener('storage', storage);
    if (opts.visibility) document.addEventListener('visibilitychange', wake);
    if (opts.focusWake) window.addEventListener('focus', wake);
    const timer = opts.delayMs != null ? window.setTimeout(onBump, opts.delayMs) : undefined;
    return () => {
      for (const fn of unsubs) fn();
      for (const ev of opts.events ?? []) window.removeEventListener(ev, onBump);
      if (opts.storageKeys?.length || opts.throttleClassical) window.removeEventListener('storage', storage);
      if (opts.visibility) document.removeEventListener('visibilitychange', wake);
      if (opts.focusWake) window.removeEventListener('focus', wake);
      if (timer !== undefined) window.clearTimeout(timer);
      window.clearTimeout(later);
    };
  }, deps);
}

const asSourceRec = (value: Record<string, unknown> | object | null | undefined): Record<string, unknown> | null =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null;

/** Re-evaluate default target moments when their chart-local clock advances. */
export function useProgressionDateRevision(self: Record<string, unknown> | object | null | undefined, partner: Record<string, unknown> | object | null | undefined, keys: string[]): number {
  const selfRec = asSourceRec(self);
  const partnerRec = asSourceRec(partner);
  const activePairSources = [selfRec, partnerRec].filter((source): source is Record<string, unknown> => source !== null);
  const [revision, setRevision] = useState(0);
  const bump = () => setRevision(value => value + 1);
  useRevisionSubscription(true, bump, { events: [TECHNIQUE_PROVIDER_EVENT], storageKeys: [TECHNIQUE_PROVIDER_KEY] }, []);

  const activeRelative = Boolean(self && partner && keys.includes('relative'));
  useEffect(() => {
    if (!activeRelative) return;
    let previous = ashtakootaPreferenceForSources(self, partner);
    return subscribeAshtakootaSide(() => {
      const next = ashtakootaPreferenceForSources(self, partner);
      if (next === previous) return;
      previous = next;
      bump();
    });
  }, [activeRelative, self, partner]);

  const activeMundane = keys.includes('mundane'), activeBabylonSettings = keys.includes('babylon');
  useRevisionSubscription(activeMundane || activeBabylonSettings, bump, {
    subscribe: changed => [
      ...(activeMundane ? [mundaneCycleSettingsStore.subscribe(changed), subscribeMundaneCycleYears(changed)] : []),
      ...(activeBabylonSettings ? [babylonPageSettingsStore.subscribe(changed)] : []),
    ],
  }, [activeMundane, activeBabylonSettings]);

  const activeArts = keys.includes('dongya') || keys.includes('zhufang');
  const artsClock = keys.includes('dongya'), artsSources = JSON.stringify([selfRec?.params, partnerRec?.params]);
  useEffect(() => {
    if (!activeArts) return;
    const cleanup = [eastAsiaSettingsStore.subscribe(bump), zhufangSettingsStore.subscribe(bump), subscribeArtsFlowYear(bump), subscribeAuxiliaryLabSettings(bump)];
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      clearTimeout(timer);
      if (!artsClock) return;
      const now = Date.now();
      const next = Math.min(...activePairSources.map(source => nextArtsClockBoundary(artsSourceParams(source), now)));
      timer = setTimeout(() => { bump(); schedule(); }, Math.max(5, Math.min(dayMs, next - now)));
    };
    const wake = () => { bump(); schedule(); };
    schedule();
    window.addEventListener('focus', wake);
    document.addEventListener('visibilitychange', wake);
    return () => { cleanup.forEach(fn => fn()); clearTimeout(timer); window.removeEventListener('focus', wake); document.removeEventListener('visibilitychange', wake); };
  }, [activeArts, artsClock, artsSources]);

  const activeAuxiliaryLab = withDerivedMountDependencies(keys).some(key => key === 'transformchart' || key === 'zodiacsystems');
  useRevisionSubscription(activeAuxiliaryLab, bump, { subscribe: changed => [subscribeAuxiliaryLabSettings(changed)] }, [activeAuxiliaryLab]);

  const activeDate = keys.includes('prog') || keys.includes('vedicprog') || keys.includes('jaynesprog') || keys.includes('returntimeline') || keys.includes('ephemeris') || keys.includes('solarreturn') || keys.includes('lunarreturn') || keys.includes('givenyear');
  const activeArc = keys.includes('planetaryarc');
  const activeEphemeris = keys.includes('ephemeris');
  const timedKeys = keys.filter(key => key === 'profection' || key === 'solararc').sort().join(',');
  const activeTimed = !!timedKeys;
  const activeReturn = keys.includes('solarreturn') || keys.includes('lunarreturn') || keys.includes('givenyear');
  const activeDivisional = keys.some(key => ['astrochart_like', 'hellenastro', 'dwadasamsa', 'harmonic', 'draconic', 'relocation'].includes(key));
  const activeDraconic = keys.includes('draconic') || keys.includes('astrochart_like');
  const activeKinastro = usesKinastroDayBoundary(keys) || keys.includes('qizhengkin') || keys.includes('huangji') || usesBaziMountDayBoundary(keys) || activeDivisional;
  const activeQizhengkin = keys.includes('qizhengkin');
  const activeGuolao = keys.includes('qizheng') || keys.includes('guolao');
  const activeXianqin = keys.includes('xianqin');
  const activeSuzhan = keys.includes('suzhan');
  const activeCetian = keys.includes('cetian');
  const activeBabylon = keys.includes('babylon');
  const activeGermany = keys.includes('germany');
  const activePrimaryTable = keys.includes('primarydirect');
  const activePrimary = activePrimaryTable || keys.includes('primarydirchart');
  const activeIndia = keys.some(key => ['indiachart', 'vedic', 'nakshatra', 'dasha'].includes(key));
  const activeZiwei = keys.some(key => key === 'ziwei' || key === 'sihua');
  const activeAstro = keys.some(key => ['astrochart', 'natal', 'aspects', 'dignities', 'relocation'].includes(key));

  useRevisionSubscription(activeGuolao, bump, {
    events: [QIZHENG_DISPLAY_EVENT, CLASSICAL_GLOBALS_EVENT], storageKeys: [QIZHENG_DISPLAY_KEY], throttleClassical: true,
  }, [activeGuolao]);
  useRevisionSubscription(activeZiwei, bump, {
    events: [ZIWEI_CUSTOM_SETTINGS_EVENT], storageKeys: [ZIWEI_SIHUA_CUSTOM_STORAGE_KEY, ZIWEI_BRIGHTNESS_CUSTOM_STORAGE_KEY], focusWake: true,
  }, [activeZiwei]);
  useRevisionSubscription(activeIndia, bump, {
    subscribe: changed => [indiaTableSettingsStore.subscribe(changed)],
    delayMs: 60_000 - Date.now() % 60_000 + 50, visibility: true, focusWake: true,
  }, [activeIndia, revision]);
  useRevisionSubscription(activeAstro, bump, {
    events: [CLASSICAL_GLOBALS_EVENT, CHART_DETAIL_SETTINGS_EVENT, 'xuanyu:egypt-school-changed'],
    storageKeys: [EGYPT_SCHOOL_STORAGE_KEY, CHART_DETAIL_SETTINGS_KEY], throttleClassical: true, visibility: true,
  }, [activeAstro]);
  useRevisionSubscription(activeDraconic, bump, {
    events: [DRACONIC_HOUSE_SETTINGS_EVENT], storageKeys: [DRACONIC_HOUSE_SETTINGS_KEY],
  }, [activeDraconic]);
  useRevisionSubscription(activePrimary || activeDivisional, bump, {
    events: [PD_CUSTOM_TERMS_EVENT], storageKeys: [PD_CUSTOM_TERMS_STORAGE], visibility: true,
  }, [activePrimary, activeDivisional]);
  useRevisionSubscription(activeCetian, bump, {
    events: [CETIAN_SETTINGS_EVENT], storageKeys: [CETIAN_SETTINGS_KEY], visibility: true, delayMs: nextLocalMidnightMs(),
  }, [activeCetian, revision]);
  useRevisionSubscription(activeXianqin, bump, { subscribe: changed => [subscribeYanqin(changed)] }, [activeXianqin]);
  useRevisionSubscription(activeSuzhan, bump, { subscribe: changed => [subscribeSuzhanAscRaMode(changed)] }, [activeSuzhan]);

  const now = Date.now();
  const qzDelay = Math.max(50, activeGuolao || [selfRec, partnerRec].some(qizhengkinUsesNow) ? 60_000 - now % 60_000 + 50 : nextLocalMidnightMs(now));
  useRevisionSubscription(activeQizhengkin || activeGuolao, bump, { visibility: true, delayMs: qzDelay }, [activeQizhengkin, activeGuolao, self, partner, revision]);

  useRevisionSubscription(activeKinastro || activeAstro || activeGuolao, bump, {
    events: [GLOBAL_SETTINGS_EVENT],
    storageKeys: activeDivisional ? [GLOBAL_SETUP_STORAGE_KEY, 'horosa.lifespan.method'] : [GLOBAL_SETUP_STORAGE_KEY],
  }, [activeKinastro, activeDivisional, activeAstro, activeGuolao]);

  const timedDelays = (activeDate ? activePairSources : []).map(source => nextMidnight((source.params as Record<string, unknown> | undefined)?.zone, now))
    .filter((value): value is number => value !== null);
  if (activeArc && [selfRec, partnerRec].some(usesDefaultPlanetaryArcMoment)) timedDelays.push(60_000 - now % 60_000 + 50);
  if (activeTimed && timedKeys.split(',').some(key => [selfRec, partnerRec].some(source => usesDefaultTimedMoment(source, key))))
    timedDelays.push(60_000 - now % 60_000 + 50);
  if (activePrimaryTable) timedDelays.push(60_000 - now % 60_000 + 50);
  const listenClassicalTimed = activeArc || activeEphemeris || activeTimed || activeReturn || activeBabylon || activeGermany || activeDivisional;
  useRevisionSubscription(
    activeDate || activeArc || activeTimed || activeBabylon || activeGermany || activeDivisional || activePrimaryTable,
    bump,
    {
      events: listenClassicalTimed ? [CLASSICAL_GLOBALS_EVENT] : [],
      visibility: true,
      delayMs: timedDelays.length ? Math.min(...timedDelays) : null,
    },
    [activeDate, activeArc, activeEphemeris, activeTimed, activeReturn, activeBabylon, activeGermany, activeDivisional, activePrimaryTable, timedKeys, self, partner, revision],
  );

  useEffect(() => {
    if (!activeBabylon && !activeGermany && !activeDivisional) return;
    let later: number | undefined;
    const storage = (event: StorageEvent) => {
      if (activeGermany && (event.key === 'horosa.uranian.dial.v1' || event.key === GEPHEM_STORE_KEY || event.key === 'horosa.astro.customTerms.v1' || event.key === null)) bump();
      if (activeGermany && (event.key === ARCHIVE_REVISION_KEY || event.key === null) && [selfRec, partnerRec].some(germanyUsesExternalPartner)) bump();
      if (event.key === CLASSICAL_GLOBALS_STORAGE_KEY || event.key === null) {
        window.clearTimeout(later);
        later = window.setTimeout(bump, 1100);
      }
    };
    const archiveChanged = () => { if ([selfRec, partnerRec].some(germanyUsesExternalPartner)) bump(); };
    const wakeArchive = () => { if ([selfRec, partnerRec].some(germanyUsesExternalPartner)) { refreshArchiveRevision(); bump(); } };
    if (activeGermany) {
      window.addEventListener(URANIAN_DISPLAY_EVENT, bump);
      window.addEventListener(GEPHEM_DISPLAY_EVENT, bump);
      window.addEventListener(ARCHIVE_CHANGED_EVENT, archiveChanged);
      window.addEventListener('focus', wakeArchive);
    }
    window.addEventListener('storage', storage);
    return () => {
      if (activeGermany) {
        window.removeEventListener(URANIAN_DISPLAY_EVENT, bump);
        window.removeEventListener(GEPHEM_DISPLAY_EVENT, bump);
        window.removeEventListener(ARCHIVE_CHANGED_EVENT, archiveChanged);
        window.removeEventListener('focus', wakeArchive);
      }
      window.removeEventListener('storage', storage);
      window.clearTimeout(later);
    };
  }, [activeBabylon, activeGermany, activeDivisional, self, partner]);
  return revision;
}
