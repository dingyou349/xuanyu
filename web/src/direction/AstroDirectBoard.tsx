import { useMediaQuery } from "@/hooks/useMediaQuery";
import { RESPONSIVE_QUERIES } from "@/design/breakpoints";
import { Icon } from "@/design/icons";
import { revealWorkbenchItem } from "../components/workbench/revealWorkbenchTab";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Input as ShadcnInput } from "@/components/ui/input";
import { parseCivilInputDate } from "../platform/calendar/civilCalendar";
import { useState, useMemo, useEffect, useRef } from 'react';
import {createPortal} from 'react-dom';
import {useDesktopLayout} from '../shell/useDesktopLayout';
import {
  DIRECTION_TECHNIQUES,
  TECHNIQUE_CATEGORIES,
} from './directionConstants';
import type {GivenYearSession} from './AstroGivenYearOriginalPanel';
import type {ProfectionSession} from './AstroProfectionOriginalPanel';
import type {TimedPredictiveSession} from './timedPredictiveSession';
import type {PersianPanelSession} from './AstroPersianOriginalPanel';
import type {EphemerisViewState} from './AstroEphemerisOriginalPanel';
import type {PlanetaryArcSession} from './AstroPlanetaryArcNativePanel';
import type {ReturnPanelSession} from './AstroSolarLunarReturnOriginalPanel';
import {ASTRO_FULL_HOUSE_SYSTEMS,ASTRO_SIDEREAL_AYANAMSA_OPTIONS} from '../renderers/astroSettings/astroOriginalSettingsOptions';
import {ayanamsaParamOf,canonicalAyanamsa,validateSiderealAyanamsa} from '../renderers/astroSettings/astroCustomAyanamsa';
import {zodiacalCode} from '../renderers/astroOriginalRadixParams';
import {useCompactViewport} from '../pages/home/useCompactViewport';
import {primaryNatalKey} from './primaryEventSelection';
import type { Chart } from "../types";
import { XQDrawer, XQSelect } from '../components/xq-ui';
import { Dialog, DialogOverlay, DialogPopup, DialogPortal, DialogTitle } from '../components/ui/dialog';
import { Drawer, DrawerContent, DrawerTitle } from '../components/ui/drawer';
import { Tabs, TabsContent } from '../components/ui/tabs';
import { TechniqueTabList } from '../components/workbench/TechniqueTabList';
import { WorkbenchLayout } from '../components/workbench/WorkbenchLayout';
import { useBodyScrollLock } from '../components/xq-ui/useBodyScrollLock';
import { ChartDisplayOptions } from '../renderers/astroSettings/ChartDisplayOptions';
import {useReturnSettingsSession} from '../renderers/astroSettings/returnSettingsSession';
import {useRetainedTechniqueSource} from './useRetainedTechniqueSource';
import type {DirectionRadixController} from './useDirectionRadix';
import {directionCoordinateDegrees} from './directionRadixParams';
import {sourceSignature} from '../ai/sourceIdentity';
import {TransitOrbProvider} from './transitOrbFollow';
import {WorkspaceChunk, type WorkspaceChunkStatus} from '../components/WorkspaceChunk';
import {TechniqueSkeleton} from '../components/workbench/TechniqueSkeleton';

import {
  preloadDirectionTechnique,
  AstroPrimaryDirectionTable, AstroGivenYearOriginalPanel, AstroSolarArcOriginalPanel,
  AstroLunationPhasePanel, AstroDecennialsOriginalPanel, AstroPrenatalSyzygyOriginalPanel,
  AstroExtraReturnsOriginalPanel, AstroTriplicityOriginalPanel, AstroBalbillusOriginalPanel,
  AstroYearSystem129OriginalPanel, AstroDeclinationOriginalPanel, AstroMichonPanel,
  AstroTimeLordsPanel, AstroDirectedFiguresPanel, AstroAgePointOriginalPanel,
  AstroPlanetaryAgesOriginalPanel, AstroKeypointsOriginalPanel, AstroProfectionOriginalPanel,
  AstroPersianOriginalPanel, AstroSiderealProgressionPanel, AstroUnifiedProgressionPanel,
  DesktopProgressionPanel, AstroReturnTimelineOriginalPanel, AstroEphemerisOriginalPanel,
  AstroMobileEphemerisPanel, AstroTermDistributionsPanel, AstroPlanetaryArcNativePanel,
  AstroSolarLunarReturnOriginalPanel, SecondaryProgressionPanel, ReturnTimelinePanel,
  PrimaryDirChartPanel, PrimaryDirSpherePanel, WesternTimeLordsPanel,
  AstroZodiacalReleaseOriginalPanel,
} from './directionPanelWorkspaces';
const EMPTY_NATAL_PARAMS: Record<string, any> = {};

interface Props {
  radix: DirectionRadixController;
  currentTab: string;
  visible?: boolean;
  onNavigateBack?: () => void;
  onSwitchProfile?: () => void;
  onActiveTechniqueChange: (tab: string) => void;
  onTechniqueStatusChange?: (status: WorkspaceChunkStatus) => void;
}

function zodiacalEditorValue(value:unknown):string {
  return String(zodiacalCode(value) ?? value ?? 0);
}
function ayanamsaEditorValue(params:any):string {
  return canonicalAyanamsa(ayanamsaParamOf(params) ?? 'lahiri');
}

// Saved charts may keep the date unsigned and put the era in `ad`. The
// editor shows the historical year so reopening and saving cannot change it.
function radixEditorDate(params:Record<string,any>):string {
  const birthDate=String(params.birth || '').trim().split(/[ T]/)[0];
  const date=String(params.date || birthDate || '').trim().replace(/\//g,'-');
  return date && !date.startsWith('-') && Number(params.ad ?? params.options?.ad) < 0 ? `-${date.replace(/^\+/, '')}` : date;
}

// HTML date controls use the proleptic Gregorian calendar and cannot express
// BCE or Julian leap days. Keep the calendar picker for modern valid dates.
function radixNativeDateSupported(date:string):boolean {
  const civil=parseCivilInputDate(date);
  return /^\d{4,6}-\d{2}-\d{2}$/.test(date) && !!civil && (
    civil.year > 1582 || (civil.year === 1582 && (civil.month > 10 || (civil.month === 10 && civil.day >= 15)))
  );
}

export function AstroDirectBoard(props: Props) {
  return <TransitOrbProvider><AstroDirectBoardContent {...props}/></TransitOrbProvider>;
}

function AstroDirectBoardContent({ radix, currentTab: selectedTab, visible = true, onNavigateBack, onSwitchProfile, onActiveTechniqueChange, onTechniqueStatusChange }: Props) {
  const compactViewport = useCompactViewport();
  const compactTechniqueRail = useCompactViewport(RESPONSIVE_QUERIES.progressionCompact);
  const techniquePickerOnly = useCompactViewport(RESPONSIVE_QUERIES.techniqueTabs);
  const desktopShell = useDesktopLayout();
  const [toolsHost, setToolsHost] = useState<HTMLElement|null>(null);
  useEffect(() => {
    setToolsHost(visible ? document.querySelector<HTMLElement>('.xy-direction-tools-slot') : null);
  }, [desktopShell, visible]);
  const desktopProgression = useMediaQuery(RESPONSIVE_QUERIES.progressionDesktop,false,{widthFallback:true});
  const currentTab = DIRECTION_TECHNIQUES.some(technique => technique.key === selectedTab) ? selectedTab : 'primarydirect';
  const currentTechniqueName = DIRECTION_TECHNIQUES.find(technique => technique.key === currentTab)?.name;
  const phonePanel = techniquePickerOnly ? { role: 'region', 'aria-label': currentTechniqueName } as const : {};
  const ephemerisViewRef = useRef<EphemerisViewState|null>(null);
  // The reference keeps each return form's view, orb and location when the
  // natal chart is recalculated, while rebuilding the target date and result.
  const returnSessionsRef = useRef<Partial<Record<'solar'|'lunar',ReturnPanelSession>>>({});
  const givenYearSessionRef = useRef<GivenYearSession|undefined>(undefined);
  const persianSessionRef = useRef<PersianPanelSession|undefined>(undefined);
  const planetaryArcSessionRef = useRef<PlanetaryArcSession|undefined>(undefined);
  const profectionSessionRef = useRef<ProfectionSession|undefined>(undefined);
  const solarArcSessionRef = useRef<TimedPredictiveSession|undefined>(undefined);
  const [techniqueDrawerOpen, setTechniqueDrawerOpen] = useState<boolean>(false);
  const techniqueDrawerTrigger = useRef<HTMLButtonElement>(null);
  const techniqueDrawerScroller = useRef<HTMLDivElement>(null);
  const selectedTechniqueButton = useRef<HTMLButtonElement>(null);
  const [toolsDrawerOpen, setToolsDrawerOpen] = useState<boolean>(false);
  const [displayDrawerOpen, setDisplayDrawerOpen] = useState<boolean>(false);
  useEffect(() => {
    if (!visible) { setTechniqueDrawerOpen(false); setToolsDrawerOpen(false); setDisplayDrawerOpen(false); }
  }, [visible]);
  useEffect(() => {
    if (!techniqueDrawerOpen) return;
    const frame = requestAnimationFrame(() => {
      const item = selectedTechniqueButton.current;
      const scroller = techniqueDrawerScroller.current;
      if (item && scroller) revealWorkbenchItem(item, scroller, true);
    });
    return () => cancelAnimationFrame(frame);
  }, [currentTab, techniqueDrawerOpen]);
  // A single controller owns the latest native calculation. While it is
  // loading or failed, no chart is supplied to the predictive panels.
  const effectiveChart = radix.status === 'ready' ? radix.chart : null;
  const autoLoading = radix.status === 'idle' || radix.status === 'loading';
  const autoFailed = radix.status === 'error';
  // Native responses contain technique-specific options beyond the general Chart Params type.
  const nativeNatalParams = (effectiveChart?.params || EMPTY_NATAL_PARAMS) as unknown as Record<string, any>;
  const source = effectiveChart ? nativeNatalParams : radix.params;
  const houseValue = (h: any): string => {
    const n = Number(h);
    if (h !== '' && Number.isInteger(n) && n >= 0 && n < ASTRO_FULL_HOUSE_SYSTEMS.length) return String(n);
    const name = String(h || '').toLowerCase().replace(/[^a-z]/g, '');
    const idx = ASTRO_FULL_HOUSE_SYSTEMS.findIndex(it => it.label.toLowerCase().replace(/[^a-z]/g, '').startsWith(name) && !!name);
    return String(idx < 0 ? 1 : idx);
  };
  const originalBirth = String(source.birth || '').trim().split(/[ T]/);
  const [radixDate, setRadixDate] = useState(radixEditorDate(source));
  const [manualRadixDate, setManualRadixDate] = useState(!radixNativeDateSupported(radixEditorDate(source)));
  const [radixTime, setRadixTime] = useState(String(source.time || originalBirth[1] || ''));
  const [radixZone, setRadixZone] = useState(String(source.zone || ''));
  const [radixLat, setRadixLat] = useState(String(source.lat ?? source.latitude ?? ''));
  const [radixLon, setRadixLon] = useState(String(source.lon ?? source.longitude ?? ''));
  const [radixHsys, setRadixHsys] = useState(houseValue(source.hsys ?? source.options?.hsys ?? 1));
  const [radixZodiacal, setRadixZodiacal] = useState(zodiacalEditorValue(source.zodiacal ?? source.options?.zodiacal));
  const [radixAyanamsa, setRadixAyanamsa] = useState(ayanamsaEditorValue(source));
  const [radixAyanT0, setRadixAyanT0] = useState(String(source.userAyanT0 ?? source.options?.userAyanT0 ?? ''));
  const [radixAyanDeg, setRadixAyanDeg] = useState(String(source.userAyanDeg ?? source.options?.userAyanDeg ?? ''));
  const [editRadixOpen, setEditRadixOpen] = useState(false);
  const radixDialogRef = useRef<HTMLDivElement>(null);
  useBodyScrollLock(editRadixOpen);
  const rebuildingRadix = autoLoading;
  const [radixError, setRadixError] = useState('');

  const openRadixEditor = () => {
    const p = source;
    const b = String(p.birth || '').trim().split(/[ T]/);
    const date=radixEditorDate(p);
    setRadixDate(date);
    setManualRadixDate(!radixNativeDateSupported(date));
    setRadixTime(String(p.time || b[1] || ''));
    setRadixZone(String(p.zone || ''));
    setRadixLat(String(p.lat ?? p.latitude ?? ''));
    setRadixLon(String(p.lon ?? p.longitude ?? ''));
    setRadixHsys(houseValue(p.hsys ?? p.options?.hsys ?? 1));
    setRadixZodiacal(zodiacalEditorValue(p.zodiacal ?? p.options?.zodiacal));
    setRadixAyanamsa(ayanamsaEditorValue(p));
    setRadixAyanT0(String(p.userAyanT0 ?? p.options?.userAyanT0 ?? ''));
    setRadixAyanDeg(String(p.userAyanDeg ?? p.options?.userAyanDeg ?? ''));
    setRadixError('');
    setEditRadixOpen(true);
  };
  const saveRadix = async () => {
    if (rebuildingRadix || autoLoading) return;
    setRadixError('');
    const zoneMatch = /^([+-])(\d{2}):(\d{2})$/.exec(radixZone.trim());
    const latitude = directionCoordinateDegrees(radixLat, true);
    const longitude = directionCoordinateDegrees(radixLon, false);
    const parsedRadixDate=parseCivilInputDate(radixDate);
    if (!parsedRadixDate || !/^\d{2}:\d{2}(?::\d{2})?$/.test(radixTime)
      || !zoneMatch || Number(zoneMatch[2]) > 14 || Number(zoneMatch[3]) > 59
      || (Number(zoneMatch[2]) === 14 && Number(zoneMatch[3]) !== 0)
      || latitude === null || longitude === null) {
      setRadixError('请输入完整有效的出生日期、时间、±HH:MM 时区及经纬度；不以默认值代替。');
      return;
    }
    let userAyan: ReturnType<typeof validateSiderealAyanamsa>;
    try {
      userAyan = validateSiderealAyanamsa(radixZodiacal, radixAyanamsa,
        radixAyanT0, radixAyanDeg);
    } catch (error) {
      setRadixError(error instanceof Error ? error.message : String(error));
      return;
    }
    const base = source;
    // The reference DateTime formats the signed year as a number and pads
    // only month/day; the resulting birth string is displayed on its wheels.
    const normalizedDate = `${parsedRadixDate.year}/${String(parsedRadixDate.month).padStart(2,'0')}/${String(parsedRadixDate.day).padStart(2,'0')}`;
    const updated = {
      ...(base.options || {}), ...base, ...returnSession.edited,
      date: normalizedDate, ad: parsedRadixDate.year < 0 ? -1 : 1, time: radixTime,
      zone: radixZone, lat: radixLat, latitude,
      lon: radixLon, longitude, hsys: Number(radixHsys),
      zodiacal: Number(radixZodiacal), siderealAyanamsa: radixAyanamsa,
      ...(userAyan || {}),
      birth: `${normalizedDate.replaceAll('/', '-')} ${radixTime}`
    };
    const { options: oldOptions, ...flattened } = updated;
    const input = { ...updated, options: { ...(oldOptions || {}), ...flattened } };
    if (await radix.recalculate(input)) setEditRadixOpen(false);
  };

  // A different profile closes the previous editor. A pending manual request
  // for the same profile keeps its draft visible so a failure can be retried.
  useEffect(() => {
    setRadixError('');
    setEditRadixOpen(false);
  }, [radix.profileKey]);

  // A draft never changes calculations. All 28 tabs receive the same real
  // native chart and its exact provenance-preserving input parameters.
  const queryParams = useMemo(() => {
    const params = {...(nativeNatalParams.options || {}), ...nativeNatalParams};
    const code = zodiacalCode(params.zodiacal);
    return code === null ? params : {...params, zodiacal:code};
  }, [nativeNatalParams]);

  // A saved chart may carry its own return settings. A setting changed during
  // this workbench session overrides that chart's saved value, just as the
  // reference's current chart fields do, without changing the natal geometry.
  const returnSession = useReturnSettingsSession(effectiveChart,queryParams);
  const {solarReturnVariant:returnVariant,returnLatitudeMode:returnLatitude} = returnSession;
  const returnParams = useMemo(()=>({...queryParams,solarReturnVariant:returnVariant,returnLatitudeMode:returnLatitude}),[queryParams,returnVariant,returnLatitude]);

  // Most predictive tabs reset when their authoritative natal changes.
  // Planetary arc instead keeps its form, as in the reference, and invalidates
  // the old result inside the panel before requesting the new chart.
  const natalPaneKey = useMemo(() => {
    const result = effectiveChart?.result as {chart?:{objects?:Array<{id:string;lon?:number}>}} | undefined;
    return JSON.stringify([primaryNatalKey(queryParams),
      effectiveChart ? sourceSignature(effectiveChart) : null,
      effectiveChart?.id ?? effectiveChart?.name ?? '',
      result?.chart?.objects?.find(o => o.id === 'Sun')?.lon ?? null]);
  }, [effectiveChart, queryParams]);
  const hoverTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(hoverTimer.current), [currentTab, visible, desktopProgression, compactViewport]);
  const prepareTechnique = (tab: string, phase: 'hover' | 'press' | 'leave') => {
    window.clearTimeout(hoverTimer.current);
    if (phase === 'leave' || !visible || tab === currentTab) return;
    const load = () => { void preloadDirectionTechnique(tab, desktopProgression, compactViewport).catch(() => {}); };
    if (phase === 'hover') hoverTimer.current = window.setTimeout(load, 90);
    else load();
  };

  const hasRadix = Boolean(effectiveChart);
  useEffect(() => {
    if (!visible || !hasRadix || !window.requestIdleCallback) return;
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    if (connection?.saveData) return;
    // Warm a small set one at a time. Importing a panel never starts a calculation.
    const common = ['givenyear', 'primarydirect', 'progressions', 'vedicprog', 'solarreturn'];
    let cancelled = false;
    let idle: number | undefined;
    const warm = (index: number) => {
      const tab = common[index];
      if (!tab || cancelled || document.visibilityState === 'hidden') return;
      idle = window.requestIdleCallback(() => {
        if (cancelled || document.visibilityState === 'hidden') return;
        void preloadDirectionTechnique(tab, desktopProgression, compactViewport)
          .catch(() => {}).then(() => warm(index + 1));
      });
    };
    const timer = window.setTimeout(() => warm(0), 400);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      if (idle !== undefined) window.cancelIdleCallback(idle);
    };
  }, [hasRadix, visible, desktopProgression, compactViewport]);
  // Keep visited panels mounted with their natal props frozen until they reopen.
  const planetaryArcSource = useRetainedTechniqueSource(currentTab==='planetaryarc',effectiveChart,queryParams);
  const persianSource = useRetainedTechniqueSource(currentTab==='persiandirected',effectiveChart,queryParams);
  const zodiacalReleaseSource = useRetainedTechniqueSource(currentTab==='zodialrelease',effectiveChart,queryParams);
  const lunationSource = useRetainedTechniqueSource(currentTab==='lunationphase',effectiveChart,queryParams);
  const retainedTab = currentTab==='planetaryarc'||currentTab==='persiandirected'||currentTab==='zodialrelease'||currentTab==='lunationphase';
  return (
    <Tabs unstyled className="horosa-direction-super-board" value={currentTab}
      orientation={compactTechniqueRail ? 'horizontal' : 'vertical'}
      onValueChange={value => { if (typeof value === 'string') onActiveTechniqueChange(value); }}>
      <XQDrawer open={visible && toolsDrawerOpen} onClose={()=>setToolsDrawerOpen(false)} title="星运工具" aria-label="星运工具" width="min(360px, 100vw)">
        <div className="direction-tools-list">
          <ShadcnButton unstyled type="button" onClick={()=>{setToolsDrawerOpen(false);setDisplayDrawerOpen(true);}}>显示与样式</ShadcnButton>
          <ShadcnButton unstyled type="button" disabled={autoLoading} onClick={()=>{setToolsDrawerOpen(false);openRadixEditor();}}>设定本命基准</ShadcnButton>
          {autoLoading && <p role="status">正在计算本命盘，请稍候</p>}
          {autoFailed && !effectiveChart && <p role="alert">自动排盘失败，请检查本命基准后重试。</p>}
          {onSwitchProfile&&<ShadcnButton unstyled type="button" onClick={()=>{
            setToolsDrawerOpen(false);onSwitchProfile();
          }}>切换当前档案</ShadcnButton>}
          {onNavigateBack&&<ShadcnButton unstyled type="button" onClick={()=>{setToolsDrawerOpen(false);onNavigateBack();}}>返回本命盘</ShadcnButton>}
        </div>
      </XQDrawer>

      <XQDrawer open={visible && displayDrawerOpen} onClose={()=>setDisplayDrawerOpen(false)} title="星盘设置" aria-label="星盘设置" width="min(480px, 100vw)">
        <ChartDisplayOptions returnValues={returnParams}/>
      </XQDrawer>

      {/* ── 移动端窄屏顶部技法滑轨 + 全部技法抽屉按钮 ── */}
      <div className="mobile-direction-ribbon-bar">
        {compactTechniqueRail && !techniquePickerOnly && <TechniqueTabList value={currentTab} label="推运技法列表"
          className="mobile-ribbon-scroll" tabClassName="ribbon-tab-chip" activeClassName="active"
          onPrepare={prepareTechnique} density="compact" items={DIRECTION_TECHNIQUES.map(t => ({
            value: t.key, label: <span className="chip-name">{t.name}</span>, title: t.desc,
          }))} />}
        <ShadcnButton unstyled
          ref={techniqueDrawerTrigger}
          type="button"
          className="all-techniques-btn"
          data-picker-only={techniquePickerOnly ? "" : undefined}
          aria-haspopup="dialog"
          aria-expanded={techniqueDrawerOpen}
          onClick={() => setTechniqueDrawerOpen(true)}
          title={`展开全部${DIRECTION_TECHNIQUES.length}项推运技法`}
        >
          {techniquePickerOnly ? <>
            <span className="direction-current-technique"><small>推运技法</small><strong>{currentTechniqueName}</strong></span>
            <Icon name="down" size={14} />
          </> : <>全部技法 ({DIRECTION_TECHNIQUES.length}) ▾</>}
        </ShadcnButton>
        <ShadcnButton unstyled type="button" className="direction-tools-trigger" aria-label="星运工具（移动）" onClick={()=>setToolsDrawerOpen(true)}>工具</ShadcnButton>
      </div>

      {/* Desktop keeps the technique rail to the right of the results. */}
      <WorkbenchLayout className="direction-workspace-layout">
        {!compactTechniqueRail && <aside className="desktop-direction-tabs-sidebar" aria-label="星运技法导航">
          {toolsHost ? createPortal(<ShadcnButton unstyled type="button" className="direction-tools-trigger" aria-label="星运工具（桌面）" onClick={()=>setToolsDrawerOpen(true)}>工具</ShadcnButton>,toolsHost)
            : <ShadcnButton unstyled type="button" className="direction-tools-trigger" aria-label="星运工具（桌面）" onClick={()=>setToolsDrawerOpen(true)}>工具</ShadcnButton>}
            <TechniqueTabList value={currentTab} label="推运技法列表"
              className="tabs-list-vertical" tabClassName="sidebar-tab-item" activeClassName="active"
              onPrepare={prepareTechnique} density="compact" items={DIRECTION_TECHNIQUES.map(t => ({
                value: t.key, label: <span className="tab-name">{t.name}</span>, title: t.desc,
              }))} />
          <ShadcnButton unstyled type="button" className="direction-rail-more" aria-label="更多星运技法" aria-haspopup="dialog" aria-expanded={techniqueDrawerOpen} onClick={()=>setTechniqueDrawerOpen(true)}>···</ShadcnButton>
          <div className="sidebar-footer-indicator" title="本地天文推运引擎已连接">
            <span className="status-dot-green"></span>
          </div>
        </aside>}

        {/* Keep navigation usable while the selected panel is loading. */}
        <WorkspaceChunk label="星运技法" skeleton={{ directionTab: currentTab }} loadingVariant="technique" resetOn={[currentTab, radix.profileKey, radix.requestId, radix.status]} onStatusChange={onTechniqueStatusChange}>
        {/* 右侧主显示台 */}
        <TabsContent unstyled render={<main />} keepMounted key={natalPaneKey} {...phonePanel}
          value={retainedTab ? 'inactive-direction-stage' : currentTab} className="direction-stage-main" hidden={retainedTab}>
          {!effectiveChart ? (
            !retainedTab&&(autoFailed ? <p role="alert">本命盘计算失败，无法初始化推运。</p> : <TechniqueSkeleton label="本命盘" action="计算" layout="wheel" />)
          ) : <>
          {/* 1. 主照法 / 主限法 (Primary Directions) */}
          {currentTab === 'primarydirect' && (
            <AstroPrimaryDirectionTable chartParams={queryParams} chart={effectiveChart} />
          )}

          {/* 2. 赤纬推运 (Declination Progressions) */}
          {currentTab === 'jaynesprog' && (
            <AstroDeclinationOriginalPanel chartParams={queryParams} chart={effectiveChart} />
          )}

          {/* 3. 恒星推运 (Sidereal Progressions) */}
          {currentTab === 'vedicprog' && (
            desktopProgression
              ? <AstroUnifiedProgressionPanel mode="sidereal" chartParams={queryParams} chart={effectiveChart} />
              : <AstroSiderealProgressionPanel chartParams={queryParams} chart={effectiveChart} />
          )}

          {/* 4. 次限推运 (Secondary Progressions) */}
          {currentTab === 'progressions' && (
            desktopProgression
              ? <DesktopProgressionPanel chartParams={queryParams} chart={effectiveChart} />
              : <SecondaryProgressionPanel chartParams={queryParams} chart={effectiveChart} initialTargetMode="date" snapshotModule="prog" />
          )}

          {/* 5. 界运法 (Distributions) */}
          {currentTab === 'distributions' && (
            <AstroTermDistributionsPanel chartParams={queryParams} chart={effectiveChart} />
          )}

          {/* 6. 年龄推进点 (Huber Age Point) */}
          {currentTab === 'agepoint' && (
            <AstroAgePointOriginalPanel chartParams={queryParams} chart={effectiveChart} />
          )}

          {/* 7. 精密星历 (Ephemeris) */}
          {currentTab === 'ephemeris' && (
            desktopProgression
              ? <AstroEphemerisOriginalPanel chartParams={queryParams} chart={effectiveChart} savedView={ephemerisViewRef.current} onViewChange={view=>{ephemerisViewRef.current=view;}} />
              : <AstroMobileEphemerisPanel chartParams={queryParams} derivedChartParams={nativeNatalParams} chart={effectiveChart} savedView={ephemerisViewRef.current} onViewChange={view=>{ephemerisViewRef.current=view;}} />
          )}

          {/* 8. 回归轴：参考端日月返照年表，附加行星返照在手机端单独查看。 */}
          {currentTab === 'returntimeline' && (
            <AstroReturnTimelineOriginalPanel chartParams={queryParams} chart={effectiveChart}
              supplement={compactViewport ? <ReturnTimelinePanel chartParams={queryParams} chart={effectiveChart} /> : undefined} />
          )}

          {/* 9. 太阳法盘 (Primary Direction Dual Wheel) */}
          {currentTab === 'primarydirchart' && (
            <PrimaryDirChartPanel chartParams={queryParams} chart={effectiveChart} />
          )}

          {/* 10. 主限大球 (Primary Direction Sphere 3D) */}
          {currentTab === 'primarydirsphere' && (
            <PrimaryDirSpherePanel chartParams={queryParams} chart={effectiveChart} />
          )}

          {/* 13. 小限法 (Annual Profections) */}
          {currentTab === 'profection' && effectiveChart && (
            <AstroProfectionOriginalPanel chart={effectiveChart} chartParams={queryParams} savedSession={profectionSessionRef.current} onSessionChange={session=>{profectionSessionRef.current=session;}} />
          )}

          {/* 14. 太阳弧 (Solar Arc Direction) */}
          {currentTab === 'solararc' && effectiveChart && (
            <AstroSolarArcOriginalPanel chart={effectiveChart} chartParams={queryParams} savedSession={solarArcSessionRef.current} onSessionChange={session=>{solarArcSessionRef.current=session;}} />
          )}

          {/* 15. 太阳返照 (Solar Return) */}
          {currentTab === 'solarreturn' && effectiveChart && (
            <AstroSolarLunarReturnOriginalPanel type="solar" chart={effectiveChart} chartParams={returnParams}
              savedSession={returnSessionsRef.current.solar}
              onSessionChange={session=>{returnSessionsRef.current.solar=session;}} />
          )}

          {/* 16. 月亮返照 (Lunar Return) */}
          {currentTab === 'lunarreturn' && effectiveChart && (
            <AstroSolarLunarReturnOriginalPanel type="lunar" chart={effectiveChart} chartParams={returnParams}
              savedSession={returnSessionsRef.current.lunar}
              onSessionChange={session=>{returnSessionsRef.current.lunar=session;}} />
          )}

          {/* 17. 流年法 (Transits) */}
          {currentTab === 'givenyear' && effectiveChart && (
            <AstroGivenYearOriginalPanel chart={effectiveChart} chartParams={queryParams}
              savedSession={givenYearSessionRef.current}
              onSessionChange={session=>{givenYearSessionRef.current=session;}} />
          )}

          {/* 18. 达法人星限 (Firdaria) */}
          {currentTab === 'firdaria' && (
            <WesternTimeLordsPanel key={'firdaria'} chart={(effectiveChart||{}) as Chart} initialMethod="firdaria" autoCalculate />
          )}

          {/* 19. 十年大运 (Valens Decennials) */}
          {currentTab === 'decennials' && (
            <AstroDecennialsOriginalPanel chart={effectiveChart} chartParams={queryParams} />
          )}

          {/* 21. 人生七阶行星年龄 (Planetary Ages of Man) */}
          {currentTab === 'planetaryages' && (
            <AstroPlanetaryAgesOriginalPanel chart={effectiveChart} />
          )}

          {/* 22. 129年古典系统 (129-Year Classical System) */}
          {currentTab === 'yearsystem129' && (
            <AstroYearSystem129OriginalPanel chart={effectiveChart} />
          )}

          {/* 23. 巴尔比卢斯技法 (Balbillus Technique) */}
          {currentTab === 'balbillus' && (
            <AstroBalbillusOriginalPanel chart={effectiveChart} />
          )}

          {/* 24. 三分主星人生三部曲 (Triplicity Rulers) */}
          {currentTab === 'triplicityrulers' && (
            <AstroTriplicityOriginalPanel chart={effectiveChart} tripSystem={queryParams.triplicity} />
          )}

          {/* 25. 数字相位与谐波点 (Harmonic Key Points) */}
          {currentTab === 'keypoints' && (
            <AstroKeypointsOriginalPanel chart={effectiveChart} />
          )}
          {currentTab==='prenatalsyzygy'&&<AstroPrenatalSyzygyOriginalPanel chart={effectiveChart} chartParams={queryParams}/>}
          {currentTab==='extrareturns'&&<AstroExtraReturnsOriginalPanel chart={effectiveChart} chartParams={queryParams}/>}
          {currentTab==='michon'&&<AstroMichonPanel chart={effectiveChart} chartParams={queryParams}/>}
          {currentTab==='timelords'&&<AstroTimeLordsPanel chart={effectiveChart} chartParams={queryParams}/>}
          {(currentTab==='neroman'||currentTab==='bezzafigure'||currentTab==='jayprofection')&&<AstroDirectedFiguresPanel key={currentTab} method={currentTab} chart={effectiveChart} chartParams={queryParams}/>}
          </>}
        </TabsContent>
        {/* The arc remains mounted after its first visit, including during an
            in-flight calculation; hidden tabs do not receive new natal props. */}
        <TabsContent unstyled render={<main />} keepMounted {...phonePanel} value="planetaryarc" className="direction-stage-main" hidden={currentTab!=='planetaryarc'}>
          {currentTab==='planetaryarc'&&!effectiveChart&&(autoFailed ? <p role="alert">本命盘计算失败，无法初始化推运。</p> : <TechniqueSkeleton label="本命盘" action="计算" layout="wheel" />)}
          {planetaryArcSource.source&&<AstroPlanetaryArcNativePanel
            chartParams={planetaryArcSource.source.chartParams} chart={planetaryArcSource.source.chart}
            visible={planetaryArcSource.sourceValid}
            active={visible && currentTab==='planetaryarc'}
            savedSession={planetaryArcSessionRef.current} onSessionChange={session=>{planetaryArcSessionRef.current=session;}} />}
        </TabsContent>
        <TabsContent unstyled render={<main />} keepMounted {...phonePanel} value="persiandirected" className="direction-stage-main" hidden={currentTab!=='persiandirected'}>
          {currentTab==='persiandirected'&&!effectiveChart&&(autoFailed ? <p role="alert">本命盘计算失败，无法初始化推运。</p> : <TechniqueSkeleton label="本命盘" action="计算" layout="wheel" />)}
          {persianSource.source&&<AstroPersianOriginalPanel
            chart={persianSource.source.chart} chartParams={persianSource.source.chartParams}
            visible={persianSource.sourceValid}
            active={visible && currentTab==='persiandirected'}
            savedSession={persianSessionRef.current} onSessionChange={session=>{persianSessionRef.current=session;}} />}
        </TabsContent>
        <TabsContent unstyled render={<main />} keepMounted {...phonePanel} value="zodialrelease" className="direction-stage-main" hidden={currentTab!=='zodialrelease'}>
          {currentTab==='zodialrelease'&&!effectiveChart&&(autoFailed ? <p role="alert">本命盘计算失败，无法初始化推运。</p> : <TechniqueSkeleton label="本命盘" action="计算" layout="wheel" />)}
          {zodiacalReleaseSource.source&&<AstroZodiacalReleaseOriginalPanel
            chart={zodiacalReleaseSource.source.chart} chartParams={zodiacalReleaseSource.source.chartParams}
            sourceValid={zodiacalReleaseSource.sourceValid} active={visible && currentTab==='zodialrelease'} />}
        </TabsContent>
        <TabsContent unstyled render={<main />} keepMounted {...phonePanel} value="lunationphase" className="direction-stage-main" hidden={currentTab!=='lunationphase'}>
          {currentTab==='lunationphase'&&!effectiveChart&&(autoFailed ? <p role="alert">本命盘计算失败，无法初始化推运。</p> : <TechniqueSkeleton label="本命盘" action="计算" layout="wheel" />)}
          {lunationSource.sourceValid&&lunationSource.source&&<AstroLunationPhasePanel
            chart={lunationSource.source.chart} active={visible && currentTab==='lunationphase'} />}
        </TabsContent>
        </WorkspaceChunk>
      </WorkbenchLayout>

      {/* ── 移动端星运技法半屏抽屉 (Bottom Sheet) ── */}
      <Drawer open={techniqueDrawerOpen} onOpenChange={setTechniqueDrawerOpen}>
          <DrawerContent className="mobile-drawer-sheet direction-techniques-drawer" overlayClassName="direction-techniques-overlay"
            finalFocus={() => visible ? techniqueDrawerTrigger.current : false}>
            <div className="drawer-header">
              <DrawerTitle render={<h3 />}>全部星运推运技法 ({DIRECTION_TECHNIQUES.length})</DrawerTitle>
              <ShadcnButton unstyled
                type="button"
                className="drawer-close"
                aria-label="关闭全部技法"
                onClick={() => setTechniqueDrawerOpen(false)}
              >
                ✕
              </ShadcnButton>
            </div>
            <div ref={techniqueDrawerScroller} className="drawer-body tech-categories-scroll">
              {TECHNIQUE_CATEGORIES.map((cat) => {
                const techs = DIRECTION_TECHNIQUES.filter(
                  (t) => t.category === cat.key
                );
                return (
                  <div key={cat.key} className="drawer-category-group">
                    <h4 className="category-header">{cat.label}</h4>
                    <div className="category-grid">
                      {techs.map((t) => (
                        <ShadcnButton unstyled
                          key={t.key}
                          ref={currentTab === t.key ? selectedTechniqueButton : undefined}
                          type="button"
                          className={`tech-grid-card ${currentTab === t.key ? 'active' : ''}`}
                          aria-current={currentTab === t.key ? 'page' : undefined}
                          onPointerEnter={event => { if (event.pointerType === 'mouse') prepareTechnique(t.key, 'hover'); }}
                          onPointerLeave={() => prepareTechnique(t.key, 'leave')}
                          onPointerDown={() => prepareTechnique(t.key, 'press')}
                          onClick={() => {
                            onActiveTechniqueChange(t.key);
                            setTechniqueDrawerOpen(false);
                          }}
                        >
                          <span className="tech-card-icon">{t.icon}</span>
                          <div className="tech-card-info">
                            <strong>{t.name}</strong>
                            <small>{t.desc}</small>
                          </div>
                        </ShadcnButton>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </DrawerContent>
      </Drawer>

      {/* ── 设定本命基准盘弹窗 ── */}
      {editRadixOpen && (
        <Dialog open onOpenChange={(open) => {if(!open&&!rebuildingRadix)setEditRadixOpen(false)}}>
          <DialogPortal>
          <div className="pd-modal-backdrop mobile-pd-dialog-backdrop radix-modal-backdrop">
          <DialogOverlay unstyled className="mobile-pd-dialog-overlay" />
          <DialogPopup ref={radixDialogRef} className="pd-modal-dialog small radix-modal-dialog"
            aria-label="设定星运本命基准盘" aria-modal="true"
            finalFocus={()=>document.querySelector<HTMLElement>(compactViewport?'[aria-label="星运工具（移动）"]':'[aria-label="星运工具（桌面）"]')}>
            <div className="modal-header">
              <DialogTitle unstyled render={<h4 />}>设定星运本命基准盘</DialogTitle>
              <ShadcnButton unstyled
                type="button"
                className="close-btn"
                aria-label="关闭本命基准编辑器"
                disabled={rebuildingRadix}
                onClick={() => setEditRadixOpen(false)}
              >
                ✕
              </ShadcnButton>
            </div>
            <div className="modal-body-list">
              <div className="orb-input-group">
                <span>出生日期</span>
                <ShadcnInput unstyled
                  aria-label="星运出生日期"
                  type={manualRadixDate ? 'text' : 'date'}
                  placeholder={manualRadixDate ? 'YYYY-MM-DD，公元前加负号' : undefined}
                  value={radixDate}
                  onChange={(e) => {
                    const date=e.target.value;
                    setRadixDate(date);
                    if (!manualRadixDate && date && !radixNativeDateSupported(date)) setManualRadixDate(true);
                  }}
                  className="pd-text-input"
                />
                <ShadcnButton unstyled type="button" className="pd-btn"
                  disabled={manualRadixDate && !radixNativeDateSupported(radixDate)}
                  onClick={()=>setManualRadixDate(!manualRadixDate)}>
                  {manualRadixDate ? '使用日期选择器' : '输入历史日期'}
                </ShadcnButton>
                {manualRadixDate&&<small>公元前年份前加负号；1582 年以前按儒略历。</small>}
              </div>
              <div className="orb-input-group">
                <span>出生时间</span>
                <ShadcnInput unstyled
                  type="time"
                  step="1"
                  value={radixTime}
                  onChange={(e) => setRadixTime(e.target.value)}
                  className="pd-text-input"
                />
              </div>
              <div className="orb-input-group">
                <span>时区偏移 (UTC)</span>
                <ShadcnInput unstyled
                  type="text"
                  value={radixZone}
                  onChange={(e) => setRadixZone(e.target.value)}
                  className="pd-text-input"
                />
              </div>
              <div className="orb-input-group">
                <span>经度 / 纬度</span>
                <div className="radix-coordinate-pair">
                  <ShadcnInput unstyled
                    type="text"
                    placeholder="经度：116.4 或 116e24"
                    value={radixLon}
                    onChange={(e) => setRadixLon(e.target.value)}
                    className="pd-number-input"
                  />
                  <ShadcnInput unstyled
                    type="text"
                    placeholder="纬度：39.9 或 39n54"
                    value={radixLat}
                    onChange={(e) => setRadixLat(e.target.value)}
                    className="pd-number-input"
                  />
                </div>
              </div>
              <div className="orb-input-group">
                <span>分宫制</span>
                <XQSelect ariaLabel="星运分宫制" selectClassName="radix-select"
                  value={radixHsys} onChange={setRadixHsys} portalContainer={radixDialogRef}
                  options={ASTRO_FULL_HOUSE_SYSTEMS.map(h=>({value:String(h.value),label:h.label}))}/>
              </div>
              <div className="orb-input-group">
                <span>黄道坐标</span>
                <XQSelect ariaLabel="星运黄道模式" selectClassName="radix-select" value={radixZodiacal}
                  onChange={setRadixZodiacal} portalContainer={radixDialogRef}
                  options={[{value:'0',label:'回归黄道'},{value:'1',label:'恒星黄道'}]}/>
              </div>
              {radixZodiacal==="1"&&<div className="orb-input-group">
                <span>岁差制</span>
                <XQSelect ariaLabel="星运岁差制" selectClassName="radix-select" value={radixAyanamsa}
                  onChange={setRadixAyanamsa} portalContainer={radixDialogRef}
                  options={ASTRO_SIDEREAL_AYANAMSA_OPTIONS}/>
              </div>}
              {radixZodiacal==='1'&&radixAyanamsa==='user'&&<div
                className="orb-input-group" role="group" aria-label="星运自定义岁差参数">
                <label>参考历元 JD
                  <ShadcnInput unstyled aria-label="星运自定义岁差参考历元JD" type="number" step="any"
                    value={radixAyanT0} onChange={e=>setRadixAyanT0(e.target.value)}/>
                </label>
                <label>基准岁差角（度）
                  <ShadcnInput unstyled aria-label="星运自定义岁差基准角度" type="number" step="any"
                    value={radixAyanDeg} onChange={e=>setRadixAyanDeg(e.target.value)}/>
                </label>
              </div>}
            </div>
            {(radixError||(autoFailed&&radix.error))&&<p role="alert" style={{color:'var(--color-danger)'}}>{radixError||radix.error}</p>}
                        <div className="modal-footer">
              <ShadcnButton unstyled
                type="button"
                className="pd-calc-btn dirty"
                onClick={saveRadix}
                disabled={rebuildingRadix}
              >
                {rebuildingRadix?'正在原生重排…':'重排并保存基准盘'}
              </ShadcnButton>
            </div>
          </DialogPopup>
          </div>
          </DialogPortal>
        </Dialog>
      )}
    </Tabs>
  );
}



