import { useEffect, useState } from 'react';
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
import {artsSourceParams} from '../platform/eastasia/artsFingerprint';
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

/** Re-evaluate default target moments when their chart-local clock advances. */
export function useProgressionDateRevision(self: any, partner: any, keys: string[]): number {
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const changed = () => setRevision(value => value + 1);
    const storage = (event: StorageEvent) => { if (!event.key || event.key === TECHNIQUE_PROVIDER_KEY) changed(); };
    window.addEventListener(TECHNIQUE_PROVIDER_EVENT, changed);
    window.addEventListener('storage', storage);
    return () => { window.removeEventListener(TECHNIQUE_PROVIDER_EVENT, changed); window.removeEventListener('storage', storage); };
  }, []);
  const activeRelative = Boolean(self && partner && keys.includes('relative'));
  useEffect(() => {
    if (!activeRelative) return;
    let previous = ashtakootaPreferenceForSources(self, partner);
    return subscribeAshtakootaSide(() => {
      const next = ashtakootaPreferenceForSources(self, partner);
      if (next === previous) return;
      previous = next;
      setRevision(value => value + 1);
    });
  }, [activeRelative, self, partner]);
  const activeMundane=keys.includes('mundane'),activeBabylonSettings=keys.includes('babylon');
  useEffect(()=>{
    const changed=()=>setRevision(n=>n+1),cleanup:(()=>void)[]=[];
    if(activeMundane)cleanup.push(mundaneCycleSettingsStore.subscribe(changed),subscribeMundaneCycleYears(changed));
    if(activeBabylonSettings)cleanup.push(babylonPageSettingsStore.subscribe(changed));
    return()=>cleanup.forEach(fn=>fn());
  },[activeMundane,activeBabylonSettings]);
  const activeArts=keys.includes('dongya')||keys.includes('zhufang');
  const artsClock=keys.includes('dongya'),artsSources=JSON.stringify([self?.params,partner?.params]);
  useEffect(()=>{
    if(!activeArts)return;
    const changed=()=>setRevision(value=>value+1);
    const cleanup=[eastAsiaSettingsStore.subscribe(changed),zhufangSettingsStore.subscribe(changed),subscribeArtsFlowYear(changed),subscribeAuxiliaryLabSettings(changed)];
    let timer:ReturnType<typeof setTimeout>;
    const schedule=()=>{
      clearTimeout(timer);if(!artsClock)return;
      const now=Date.now(),sources=[self,partner].filter(Boolean);
      const next=Math.min(...sources.map(source=>nextArtsClockBoundary(artsSourceParams(source),now)));
      timer=setTimeout(()=>{changed();schedule();},Math.max(5,Math.min(dayMs,next-now)));
    };
    const wake=()=>{changed();schedule();};schedule();window.addEventListener('focus',wake);document.addEventListener('visibilitychange',wake);
    return()=>{cleanup.forEach(fn=>fn());clearTimeout(timer);window.removeEventListener('focus',wake);document.removeEventListener('visibilitychange',wake);};
  },[activeArts,artsClock,artsSources]);
  const activeAuxiliaryLab = withDerivedMountDependencies(keys).some(key => key === 'transformchart' || key === 'zodiacsystems');
  useEffect(() => {
    if (activeAuxiliaryLab) return subscribeAuxiliaryLabSettings(() => setRevision(value => value + 1));
  }, [activeAuxiliaryLab]);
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
  useEffect(() => {
    if (!activeGuolao) return;
    const changed = () => setRevision(value => value + 1);
    let later: number | undefined;
    const storage = (event: StorageEvent) => {
      if (event.key === QIZHENG_DISPLAY_KEY || event.key === null) changed();
      if (event.key === CLASSICAL_GLOBALS_STORAGE_KEY || event.key === null) {
        // The classical store checks external writes at most once per second.
        window.clearTimeout(later);
        later = window.setTimeout(changed, 1100);
      }
    };
    window.addEventListener(QIZHENG_DISPLAY_EVENT, changed);
    window.addEventListener(CLASSICAL_GLOBALS_EVENT, changed);
    window.addEventListener('storage', storage);
    return () => {
      window.removeEventListener(QIZHENG_DISPLAY_EVENT, changed);
      window.removeEventListener(CLASSICAL_GLOBALS_EVENT, changed);
      window.removeEventListener('storage', storage);
      window.clearTimeout(later);
    };
  }, [activeGuolao]);
  useEffect(() => {
    if (!activeZiwei) return;
    const changed = () => setRevision(value => value + 1);
    const storage = (event: StorageEvent) => {
      if (event.key === null || event.key === ZIWEI_SIHUA_CUSTOM_STORAGE_KEY || event.key === ZIWEI_BRIGHTNESS_CUSTOM_STORAGE_KEY) changed();
    };
    const wake = () => { if (document.visibilityState === 'visible') changed(); };
    window.addEventListener(ZIWEI_CUSTOM_SETTINGS_EVENT, changed);
    window.addEventListener('storage', storage);
    window.addEventListener('focus', wake);
    return () => {
      window.removeEventListener(ZIWEI_CUSTOM_SETTINGS_EVENT, changed);
      window.removeEventListener('storage', storage);
      window.removeEventListener('focus', wake);
    };
  }, [activeZiwei]);
  useEffect(() => {
    if (!activeIndia) return;
    const changed = () => setRevision(value => value + 1);
    const unsubscribe=indiaTableSettingsStore.subscribe(changed);
    const wake = () => { if (document.visibilityState === 'visible') changed(); };
    const now = Date.now();
    const timer = window.setTimeout(changed, 60_000 - now % 60_000 + 50);
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('focus', wake);
    return () => {
      unsubscribe();
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', wake);
      window.removeEventListener('focus', wake);
    };
  }, [activeIndia, revision]);
  useEffect(() => {
    if (!activeAstro) return;
    const changed = () => setRevision(value => value + 1);
    const storage = (event: StorageEvent) => {
      if (event.key === EGYPT_SCHOOL_STORAGE_KEY || event.key === CHART_DETAIL_SETTINGS_KEY || event.key === null) changed();
      if (event.key === CLASSICAL_GLOBALS_STORAGE_KEY || event.key === null) {
        // The classical store throttles detection of cross-tab writes.
        window.clearTimeout(later);
        later = window.setTimeout(changed, 1100);
      }
    };
    const wake = () => { if (document.visibilityState === 'visible') changed(); };
    let later: number | undefined;
    window.addEventListener(CLASSICAL_GLOBALS_EVENT, changed);
    window.addEventListener(CHART_DETAIL_SETTINGS_EVENT, changed);
    window.addEventListener('horosa:egypt-school-changed', changed);
    window.addEventListener('storage', storage);
    document.addEventListener('visibilitychange', wake);
    return () => {
      window.clearTimeout(later);
      window.removeEventListener(CLASSICAL_GLOBALS_EVENT, changed);
      window.removeEventListener(CHART_DETAIL_SETTINGS_EVENT, changed);
      window.removeEventListener('horosa:egypt-school-changed', changed);
      window.removeEventListener('storage', storage);
      document.removeEventListener('visibilitychange', wake);
    };
  }, [activeAstro]);
  useEffect(() => {
    if (!activeDraconic) return;
    const changed = () => setRevision(value => value + 1);
    const storage = (event: StorageEvent) => { if (event.key === DRACONIC_HOUSE_SETTINGS_KEY || event.key === null) changed(); };
    window.addEventListener(DRACONIC_HOUSE_SETTINGS_EVENT, changed);
    window.addEventListener('storage', storage);
    return () => { window.removeEventListener(DRACONIC_HOUSE_SETTINGS_EVENT, changed); window.removeEventListener('storage', storage); };
  }, [activeDraconic]);
  useEffect(() => {
    if (!activePrimary && !activeDivisional) return;
    const changed = () => setRevision(value => value + 1);
    const storage = (event: StorageEvent) => { if (event.key === PD_CUSTOM_TERMS_STORAGE || event.key === null) changed(); };
    const wake = () => { if (document.visibilityState === 'visible') changed(); };
    window.addEventListener(PD_CUSTOM_TERMS_EVENT, changed);
    window.addEventListener('storage', storage);
    document.addEventListener('visibilitychange', wake);
    return () => {
      window.removeEventListener(PD_CUSTOM_TERMS_EVENT, changed);
      window.removeEventListener('storage', storage);
      document.removeEventListener('visibilitychange', wake);
    };
  }, [activePrimary, activeDivisional]);
  useEffect(() => {
    if (!activeCetian) return;
    const changed = () => setRevision(value => value + 1);
    const storage = (event: StorageEvent) => { if (event.key === CETIAN_SETTINGS_KEY || event.key === null) changed(); };
    const wake = () => { if (document.visibilityState === 'visible') changed(); };
    // Defaults use the local calendar year; wake daily to invalidate it at New Year.
    const tomorrow = new Date(); tomorrow.setHours(24, 0, 0, 50);
    const timer = window.setTimeout(changed, Math.max(50, tomorrow.getTime() - Date.now()));
    window.addEventListener(CETIAN_SETTINGS_EVENT, changed);
    window.addEventListener('storage', storage);
    document.addEventListener('visibilitychange', wake);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener(CETIAN_SETTINGS_EVENT, changed);
      window.removeEventListener('storage', storage);
      document.removeEventListener('visibilitychange', wake);
    };
  }, [activeCetian, revision]);
  useEffect(() => {
    if (!activeXianqin) return;
    return subscribeYanqin(() => setRevision(value => value + 1));
  }, [activeXianqin]);
  useEffect(() => {
    if (!activeSuzhan) return;
    return subscribeSuzhanAscRaMode(() => setRevision(value => value + 1));
  }, [activeSuzhan]);
  useEffect(() => {
    if (!activeQizhengkin && !activeGuolao) return;
    const now = Date.now();
    const tomorrow = new Date(now); tomorrow.setHours(24, 0, 0, 50);
    const delay = activeGuolao || [self, partner].some(qizhengkinUsesNow)
      ? 60_000 - now % 60_000 + 50 : tomorrow.getTime() - now;
    const changed = () => setRevision(value => value + 1);
    const wake = () => { if (document.visibilityState === 'visible') changed(); };
    const timer = window.setTimeout(changed, Math.max(50, delay));
    document.addEventListener('visibilitychange', wake);
    return () => { window.clearTimeout(timer); document.removeEventListener('visibilitychange', wake); };
  }, [activeQizhengkin, activeGuolao, self, partner, revision]);
  useEffect(() => {
    if (!activeKinastro && !activeAstro && !activeGuolao) return;
    const changed = () => setRevision(value => value + 1);
    const storage = (event: StorageEvent) => { if (event.key === GLOBAL_SETUP_STORAGE_KEY || event.key === null || (activeDivisional && event.key === 'horosa.lifespan.method')) changed(); };
    window.addEventListener(GLOBAL_SETTINGS_EVENT, changed);
    window.addEventListener('storage', storage);
    return () => { window.removeEventListener(GLOBAL_SETTINGS_EVENT, changed); window.removeEventListener('storage', storage); };
  }, [activeKinastro, activeDivisional, activeAstro, activeGuolao]);
  useEffect(() => {
    if (!activeDate && !activeArc && !activeTimed && !activeBabylon && !activeGermany && !activeDivisional && !activePrimaryTable) return;
    const delays = (activeDate ? [self, partner].filter(Boolean) : []).map(source => nextMidnight(source?.params?.zone, Date.now()))
      .filter((value): value is number => value !== null);
    if (activeArc && [self, partner].some(usesDefaultPlanetaryArcMoment)) delays.push(60_000 - Date.now() % 60_000 + 50);
    if (activeTimed && timedKeys.split(',').some(key => [self, partner].some(source => usesDefaultTimedMoment(source, key))))
      delays.push(60_000 - Date.now() % 60_000 + 50);
    if (activePrimaryTable) delays.push(60_000 - Date.now() % 60_000 + 50);
    const timer = delays.length ? window.setTimeout(() => setRevision(value => value + 1), Math.min(...delays)) : null;
    const wake = () => { if (document.visibilityState === 'visible') setRevision(value => value + 1); };
    const changed = () => setRevision(value => value + 1);
    document.addEventListener('visibilitychange', wake);
    if (activeArc || activeEphemeris || activeTimed || activeReturn || activeBabylon || activeGermany || activeDivisional) window.addEventListener(CLASSICAL_GLOBALS_EVENT, changed);
    return () => {
      if (timer !== null) window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', wake);
      if (activeArc || activeEphemeris || activeTimed || activeReturn || activeBabylon || activeGermany || activeDivisional) window.removeEventListener(CLASSICAL_GLOBALS_EVENT, changed);
    };
  }, [activeDate, activeArc, activeEphemeris, activeTimed, activeReturn, activeBabylon, activeGermany, activeDivisional, activePrimaryTable, timedKeys, self, partner, revision]);
  useEffect(() => {
    if (!activeBabylon && !activeGermany && !activeDivisional) return;
    const changed = () => setRevision(value => value + 1);
    let later: number | undefined;
    const storage = (event: StorageEvent) => {
      if (activeGermany && (event.key === 'horosa.uranian.dial.v1' || event.key === GEPHEM_STORE_KEY || event.key === 'horosa.astro.customTerms.v1' || event.key === null)) changed();
      if (activeGermany && (event.key === ARCHIVE_REVISION_KEY || event.key === null) && [self, partner].some(germanyUsesExternalPartner)) changed();
      if (event.key === CLASSICAL_GLOBALS_STORAGE_KEY || event.key === null) {
        // The classical store throttles its raw-storage self-heal for one second.
        // Wake again after that window so a cross-tab edit cannot retain old values.
        window.clearTimeout(later);
        later = window.setTimeout(changed, 1100);
      }
    };
    const archiveChanged = () => { if ([self, partner].some(germanyUsesExternalPartner)) changed(); };
    const wakeArchive = () => { if ([self, partner].some(germanyUsesExternalPartner)) { refreshArchiveRevision(); changed(); } };
    if (activeGermany) {
      window.addEventListener(URANIAN_DISPLAY_EVENT, changed);
      window.addEventListener(GEPHEM_DISPLAY_EVENT, changed);
      window.addEventListener(ARCHIVE_CHANGED_EVENT, archiveChanged);
      window.addEventListener('focus', wakeArchive);
    }
    window.addEventListener('storage', storage);
    return () => {
      if (activeGermany) {
        window.removeEventListener(URANIAN_DISPLAY_EVENT, changed);
        window.removeEventListener(GEPHEM_DISPLAY_EVENT, changed);
        window.removeEventListener(ARCHIVE_CHANGED_EVENT, archiveChanged);
        window.removeEventListener('focus', wakeArchive);
      }
      window.removeEventListener('storage', storage);
      window.clearTimeout(later);
    };
  }, [activeBabylon, activeGermany, activeDivisional, self, partner]);
  return revision;
}
