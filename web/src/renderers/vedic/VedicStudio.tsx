import { ResultFeedback } from "@/components/shared/ResultFeedback";
import { Button as ShadcnButton } from "@/components/ui/button";
import { TechniqueQuickFunctions } from '../../components/result/TechniqueQuickFunctions';
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import React, { useState, useMemo, useEffect, useLayoutEffect, useRef, useContext, useSyncExternalStore } from 'react';
import { VedicSouthChart } from './VedicSouthChart';
import { VedicNorthChart } from './VedicNorthChart';
import { VedicEastChart } from './VedicEastChart';
import {normalizeIndiaChartStyle,useIndiaChartStyle,writeIndiaChartStyle} from './indiaChartStyleStore';
import { VedicSettingsSidebar } from './VedicSettingsSidebar';
import { VedicDashaDeck, type VedicDeckTabId } from './VedicDashaDeck';
import { VARGA_LIST, SIGN_NAMES, INDIA_AYANAMSA_OPTIONS, INDIA_HOUSE_SYSTEM_OPTIONS, INDIA_SCHOOL_DEFAULTS, normalizeIndiaSchool, normalizeIndiaHouseSystem, normalizeIndiaAyanamsa } from './vedicConstants';
import { buildIndiaSnapshot } from './vedicAiSnapshot';
import { registerAiSnapshot } from '../../ai/snapshotRegistry';
import { saveTechniqueSnapshot,invalidateTechniqueSnapshot } from '../../ai/techniqueSnapshots';
import { sourceSignature } from '../../ai/sourceIdentity';
import { buildIndiaSnapshotTextGuarded } from '../../ai/original/eastern';
import { LiuYaoTimePlace } from '../liuyao/LiuYaoTimePlace';
import { DEFAULT_OBJECTS, DEFAULT_LOTS } from '../astroClassical/astroConst.js';
import { ResponsiveWorkbench } from '../../components/workbench/ResponsiveWorkbench';
import { useCompactViewport } from '../../pages/home/useCompactViewport';
import { usePageMotion } from '../../hooks/usePageMotion';
import { useAstroChartDisplay } from '../../direction/useAstroChartDisplay';
import {TechniqueVisibility} from '../../pages/technique/TechniqueVisibility';
import {useIndiaTableSettings} from './IndiaTableControls';
import {indiaTableSettingsStore} from '../../platform/india/indiaTableSettings';
import {subscribeIndiaTransit,indiaTransitRevision} from '../../platform/india/indiaTransitStore';
import {appendAvailableIndiaTransit,indiaTablesSnapshotMeta,indiaSnapshotFields} from '../../ai/indiaTablesMount';
import {VedicStageCharts} from './VedicStageCharts';
import {createIndiaChartRequestCache,type IndiaChartRequestCache} from '../../platform/india/indiaChartRequests';
import {indiaVargaSetStore,normalizeIndiaVargaSet,saveIndiaVargaSet} from '../../platform/india/indiaVargaSet';
import {useIndiaVargaCharts} from './useIndiaVargaCharts';
import {VedicVargaGrid} from './VedicVargaGrid';

export interface VedicStudioProps {
  chart: any;
  result?: any;
  onRecalculate?: (patch: Record<string, any>) => void;
  showMobileDrawer?: boolean;
  setShowMobileDrawer?: (show: boolean) => void;
  sidebarExtra?: React.ReactNode;
  zeriMode?: boolean;
  loading?: boolean;
  error?: string;
  indiaChartRequests?: IndiaChartRequestCache;
}

function variantObject(raw: unknown): Record<string, any> {
  try {
    const value = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return value && typeof value === 'object' && !Array.isArray(value) ? { ...value } : {};
  } catch { return {}; }
}

function settingsFields(params: Record<string, any>, zeriMode = false): Record<string, any> {
  return {
    ...params,
    date: params.date || (zeriMode ? '' : '2003-11-28'), time: params.time || (zeriMode ? '' : '16:30:25'),
    cityName: params.cityName || (zeriMode ? '' : '黄浦区'),
    longitude: params.longitude ?? params.lon ?? (zeriMode ? '' : 121.25),
    latitude: params.latitude ?? params.lat ?? (zeriMode ? '' : 20.65),
    chartnum: Number(params.chartnum ?? 1), indiaSchool: normalizeIndiaSchool(params.indiaSchool),
    indiaAyanamsa: normalizeIndiaAyanamsa(params.indiaAyanamsa ?? params.siderealMode),
    hsys: normalizeIndiaHouseSystem(params.indiaHsys ?? params.hsys),
    indiaNodeType: params.indiaNodeType || 'mean', indiaLagnaRef: params.indiaLagnaRef || 'asc',
    indiaAspectParadigm: params.indiaAspectParadigm || INDIA_SCHOOL_DEFAULTS[normalizeIndiaSchool(params.indiaSchool)].aspect,
    indiaDirection: params.indiaDirection || 'anticlockwise',
    dashaVariants: variantObject(params.dashaVariants), vargaVariant: variantObject(params.vargaVariant),
    dashaSystem: params.dashaSystem || 'vimshottari', dashaSeed: params.dashaSeed || 'moon',
    dashaYearLength: params.dashaYearLength ?? 365.25,
  };
}

const REQUEST_IDENTITY_FIELDS = [
  'date', 'time', 'zone', 'latitude', 'longitude', 'gender', 'chartnum', 'hsys', 'indiaHsys',
  'indiaAyanamsa', 'indiaNodeType', 'dashaSystem', 'dashaSeed', 'dashaYearLength',
  'indiaSchool', 'karakaScheme', 'yuddhaCriterion',
];

// Keep the frequently consulted charts at the front while retaining every
// native-supported division in the same horizontally scrollable control.
const QUICK_VARGAS = [
  ...[1, 9, 10].flatMap(fractal => VARGA_LIST.filter(varga => varga.fractal === fractal)),
  ...VARGA_LIST.filter(varga => ![1, 9, 10].includes(varga.fractal)),
];

function matchesRequest(params: Record<string, any>, requested: Record<string, any>) {
  const normalized = (key: string, raw: any) => {
    const value = String(raw);
    if (key === 'time' && /^\d{2}:\d{2}$/.test(value)) return `${value}:00`;
    if (key === 'gender') return ['0', 'female', 'Female', '女', '坤造'].includes(value) ? 'female' : 'male';
    return value;
  };
  return REQUEST_IDENTITY_FIELDS.every(key => params[key] == null || requested[key] == null ||
    normalized(key, params[key]) === normalized(key, requested[key]));
}

export const VedicStudio: React.FC<VedicStudioProps> = ({
  chart,
  result,
  onRecalculate,
  showMobileDrawer: propShowMobileDrawer,
  setShowMobileDrawer,
  sidebarExtra,
  zeriMode = false,
  loading = false,
  error = '',
  indiaChartRequests,
}) => {
  const rootValue = result || chart?.result || {};
  const phone = useCompactViewport('(max-width: 767px)');
  const [internalShowMobileDrawer, setInternalShowMobileDrawer] = useState(false);
  const showMobileDrawer = propShowMobileDrawer ?? internalShowMobileDrawer;
  const changeMobileDrawer = setShowMobileDrawer ?? setInternalShowMobileDrawer;
  const [zoomed, setZoomed] = useState(false);
  const display = useAstroChartDisplay();
  const chartObj = rootValue?.india || rootValue?.vedic || rootValue || {};
  const visible=useContext(TechniqueVisibility);
  const tableSettings=useIndiaTableSettings();
  const transitRevision=useSyncExternalStore(subscribeIndiaTransit,indiaTransitRevision,indiaTransitRevision);
  // HTTP/archive records keep technique settings inside options. Native result
  // parameters provide defaults; the saved request retains the birth fields.
  const effectiveParams = useMemo(() => ({
    ...chartObj?.params, ...chart?.params?.options, ...chart?.params,
    chartnum: chartObj?.params?.chartnum ?? chart?.params?.chartnum ?? chart?.params?.options?.chartnum ?? 1,
  }), [chartObj?.params, chart?.params]);
  const pendingRequest = useRef<{ params: Record<string, any>; chartObj: any; displayPatch: Record<string, any> } | null>(null);
  const requestWasLoading = useRef(false);
  const requestedTripataki=useRef('');

  // Settings State
  const [fields, setFields] = useState<Record<string, any>>(() => settingsFields(effectiveParams, zeriMode));

  // The inspector moves into a phone dialog at the breakpoint; selection belongs to the studio.
  const deckSchool = normalizeIndiaSchool(fields.indiaSchool);
  const [activeDeckTab, setActiveDeckTab] = useState<VedicDeckTabId>(() => INDIA_SCHOOL_DEFAULTS[deckSchool].primary);
  useEffect(() => { setActiveDeckTab(INDIA_SCHOOL_DEFAULTS[deckSchool].primary); }, [deckSchool]);

  // Selected Varga (D1..D60)
  const [currentVarga, setCurrentVarga] = useState<string>(() =>
    VARGA_LIST.find((v) => v.fractal === Number(effectiveParams.chartnum ?? 1))?.key || 'Natal',
  );

  // Chart frame mode: 'single' | 'quad'
  const [chartFrameMode, setChartFrameMode] = useState<'single' | 'quad'>('single');
  const vargaSetSaved=useSyncExternalStore(indiaVargaSetStore.subscribe,indiaVargaSetStore.serialized,indiaVargaSetStore.serialized);
  const vargaSet=useMemo(()=>normalizeIndiaVargaSet(JSON.parse(vargaSetSaved).fractals),[vargaSetSaved]);
  const fallbackRequests=useRef<IndiaChartRequestCache|null>(null);
  if(!fallbackRequests.current)fallbackRequests.current=createIndiaChartRequestCache();
  const requests=indiaChartRequests??fallbackRequests.current;
  useEffect(()=>()=>{fallbackRequests.current?.clear();},[]);
  const frameRef=useRef(chartFrameMode);frameRef.current=chartFrameMode;

  // Center badge type
  const centerBadgeType=tableSettings.indiaStageMode;
  const setCenterBadgeType=(value:string)=>{
    indiaTableSettingsStore.save({indiaStageMode:value as 'single'|'sbc'|'tripataki'});
    if(chartFrameMode==='single'&&value==='tripataki'&&!chartObj?.jyotish?.tripataki?.byCenter)handleFieldsChange({tripataki:1});
  };

  // Chart style: 'south' | 'north' | 'east'
  const sharedChartStyle = useIndiaChartStyle();
  const chartStyle = sharedChartStyle ?? normalizeIndiaChartStyle(effectiveParams.indiaChartStyle);
  const setChartStyle = writeIndiaChartStyle;
  useEffect(() => {
    const pending = pendingRequest.current;
    const matching = pending && matchesRequest(effectiveParams, pending.params);
    setFields({ ...settingsFields(effectiveParams, zeriMode), ...(matching ? pending.displayPatch : {}) });
    if(frameRef.current==='single')setCurrentVarga(VARGA_LIST.find(v => v.fractal === Number(effectiveParams.chartnum ?? 1))?.key || 'Natal');
    // The election workspace publishes new parameters before its result; keep
    // the patch until a matching result arrives. A different chart selection
    // must use its own saved display settings instead.
    if (pending && (!matching || (chartObj?.params && chartObj !== pending.chartObj))) pendingRequest.current = null;
  }, [effectiveParams, zeriMode]);

  // A failed calculation leaves the previously calculated chart in place.
  // Restore its selected varga so the failed choice can be retried directly.
  useEffect(() => {
    if (loading) {
      requestWasLoading.current = true;
      return;
    }
    if (!requestWasLoading.current) return;
    requestWasLoading.current = false;
    if (!pendingRequest.current) return;
    pendingRequest.current = null;
    setFields(settingsFields(effectiveParams, zeriMode));
    if(frameRef.current==='single')setCurrentVarga(VARGA_LIST.find(v => v.fractal === Number(effectiveParams.chartnum ?? 1))?.key || 'Natal');
  }, [loading, effectiveParams, zeriMode]);

  // Degree format & glyph mode
  const [degreeDisplayMode, setDegreeDisplayMode] = useState<'degree' | 'full'>('degree');
  const [planetGlyphMode, setPlanetGlyphMode] = useState<'text' | 'glyph'>('text');
  const overlayBB=tableSettings.indiaOverlayBB;
  const setOverlayBB=(enabled:boolean)=>indiaTableSettingsStore.save({indiaOverlayBB:enabled});
  const overlayPoint = useMemo(() => {
    const point = chartObj?.jyotish?.nadi?.bhriguBindu;
    const index = point?.signIndex;
    if (!overlayBB || !Number.isInteger(index) || index < 0 || index >= 12) return undefined;
    const degree = Number(point.signlon);
    const position = point.signlon != null && Number.isFinite(degree) ? ` ${degree.toFixed(1)}°` : '';
    return { signNumber: index + 1, label: 'BB', title: `Bhrigu Bindu ${point.signLabel || SIGN_NAMES[index + 1]}${position}` };
  }, [chartObj, overlayBB]);

  // Interactive Graha Drishti aspect highlight
  const [aspectSourceId, setAspectSourceId] = useState<string | null>(null);

  // Desktop sidebar collapse
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);

  // Mobile navigation: 'chart' | 'sidebar' | 'deck'
  const [mobileView, setMobileView] = useState<'chart' | 'sidebar' | 'deck'>('chart');

  // Quick feature dialog / AI Assistant dialog

  const handleFieldsChange = (patch: Record<string, any>) => {
    if(patch.indiaNakScheme!==undefined)indiaTableSettingsStore.save({indiaNakshatraCount:Number(patch.indiaNakScheme) as 27|28});
    if(patch.tripataki)requestedTripataki.current=sourceSignature(chart);
    const school = patch.indiaSchool === undefined ? null : normalizeIndiaSchool(patch.indiaSchool);
    const preset = school ? INDIA_SCHOOL_DEFAULTS[school] : null;
    const hsys = preset ? (zeriMode ? normalizeIndiaHouseSystem(fields.indiaHsys ?? fields.hsys) : preset.hsys) : null;
    const updated = { ...fields, ...patch, ...(chartFrameMode==='quad'?{chartnum:vargaSet[0]}:{}), ...(preset && school ? {
      indiaSchool: school, indiaAyanamsa: preset.ayanamsa, hsys, indiaHsys: hsys,
      indiaAspectParadigm: preset.aspect, ...(preset.dasha ? { dashaSystem: preset.dasha } : {}),
    } : {}) };
    setFields(updated);
    // These settings only change how the existing result is rendered.
    const displayOnly = Object.keys(patch).length > 0 &&
      Object.keys(patch).every(key => ['indiaLagnaRef', 'indiaDirection', 'indiaNakScheme'].includes(key));
    if (displayOnly && pendingRequest.current) Object.assign(pendingRequest.current.displayPatch, patch);
    if (!displayOnly && onRecalculate) {
      pendingRequest.current = { params: updated, chartObj, displayPatch: {} };
      onRecalculate(updated);
    }
  };

  const handlePlanetClick = (planetId: string) => {
    setAspectSourceId((prev) => (prev === planetId ? null : planetId));
  };

  // Varga must come from the native IndiaChartKernel: multiplying D1
  // longitudes cannot reproduce varga houses, angles or Jyotish methods.
  const activeVargaDef = useMemo(
    () => VARGA_LIST.find(v => chartFrameMode==='quad'?v.fractal===vargaSet[0]:v.key===currentVarga) || VARGA_LIST[0],
    [currentVarga,chartFrameMode,vargaSet],
  );
  const renderedVargaDef = useMemo(
    () => VARGA_LIST.find((v) => v.fractal === Number(chartObj?.params?.chartnum ?? effectiveParams.chartnum ?? 1)) || VARGA_LIST[0],
    [chartObj?.params?.chartnum, effectiveParams.chartnum],
  );
  const activeChartObj = chartObj;
  const primaryMismatch=chartFrameMode==='quad'&&renderedVargaDef.fractal!==vargaSet[0];
  const vargaCharts=useIndiaVargaCharts({enabled:chartFrameMode==='quad',visible,fractals:vargaSet,params:fields,
    main:{ready:!loading&&!error&&!pendingRequest.current&&matchesRequest(effectiveParams,fields),result:chartObj},
    requests,name:chart?.name||'印度分盘'});
  const referenceObjects = useMemo(() => {
    const objects = chartObj?.chart?.objects ?? chartObj?.objects;
    return [...(Array.isArray(objects) ? objects : []), ...(Array.isArray(chartObj?.lots) ? chartObj.lots : [])]
      .filter(item => item && typeof item === 'object');
  }, [chartObj]);
  // Display selection affects the chart only; analysis and snapshots keep the
  // complete native result. Election mode uses the reference default set.
  const displayChartObj = useMemo(() => {
    if (!chartObj?.chart) return chartObj;
    const points = new Set<string>(zeriMode ? DEFAULT_OBJECTS : display.planets);
    if (points.has('Asc')) { points.add('Ascendant'); points.add('ASC'); }
    const lots = new Set<string>(zeriMode ? DEFAULT_LOTS : display.lots);
    return { ...chartObj, chart: { ...chartObj.chart,
      objects: (chartObj.chart.objects || []).filter((item: any) => (points.has(item?.id) || lots.has(item?.id)) && Number.isFinite(item?.lon)),
    }, lots: (chartObj.lots || []).filter((item: any) => (points.has(item?.id) || lots.has(item?.id)) && Number.isFinite(item?.lon)) };
  }, [chartObj, zeriMode, display.planets, display.lots]);

  // AI 快照：仅当原生 jyotish 结果已在手时注册；构造器本身对缺块返回 null。
  useEffect(() => {
    if(!visible)return;
    if(loading||error||pendingRequest.current||primaryMismatch)return;
    return registerAiSnapshot(zeriMode ? 'zeri.india.chart' : 'india.chart', () => {
      const snapshot = buildIndiaSnapshot(chartObj);
      return snapshot && chart?.params ? { ...snapshot, sourceSignature: sourceSignature(chart) } : null;
    });
  }, [chartObj, chart, zeriMode,visible,loading,error,fields,primaryMismatch]);

  // ── AI 挂载快照（原版键 `indiachart` / 别名 `indiachart_current`）──
  // 只有拿到真实 jyotish 结果（含 chart）才写；排版走**逐字移植**的原版
  // `buildIndiaSnapshotText`（西占核心段来自 task-15 的 astroAiSnapshot），
  // 空结果不写（saveTechniqueSnapshot 对空串不覆盖旧快照）。
  useEffect(() => {
    if(!visible)return;
    const key = zeriMode ? 'indiazeri' : 'indiachart';
    if(loading||error||pendingRequest.current||primaryMismatch){
      invalidateTechniqueSnapshot(key);
      if(!zeriMode)invalidateTechniqueSnapshot('indiachart_current');
      return;
    }
    const indiaResult = chartObj && typeof chartObj === 'object' && chartObj.chart ? chartObj : null;
    if (!indiaResult) return;
    try {
      const fieldsForSnapshot = {...effectiveParams,...fields,transitDate:fields.transitDate||indiaResult.jyotish?.gochara?.transitDate,indiaNakScheme:String(tableSettings.indiaNakshatraCount),
        indiaTransitPlanet:tableSettings.transitPlanet,indiaTransitKind:tableSettings.transitKind,indiaTransitDays:tableSettings.transitDays};
      const chartnum = Number(indiaResult?.params?.chartnum ?? chart?.params?.chartnum ?? 1) || 1;
      const text = appendAvailableIndiaTransit(buildIndiaSnapshotTextGuarded(indiaResult, indiaSnapshotFields(fieldsForSnapshot), chartnum),fieldsForSnapshot);
      if (!text) return;
      const meta = { tab: key, chartnum, source: 'ai/original/eastern/indiaSnapshot',...indiaTablesSnapshotMeta(chart,fieldsForSnapshot) };
      saveTechniqueSnapshot(key, text, meta);
      // 原版 `indiachart_current` 是 indiachart 的别名键（同一文本，另存一份供按当前分盘挂载）。
      if (!zeriMode) saveTechniqueSnapshot('indiachart_current', text, { ...meta, alias: 'indiachart' });
    } catch (reason) {
      console.warn('印占判读快照未生成',reason);
    }
  }, [chartObj, chart, fields, zeriMode,tableSettings,transitRevision,visible,loading,error,primaryMismatch]);

  const handleVargaChange = (key: string) => {
    const selected = VARGA_LIST.find((v) => v.key === key);
    if (!selected) return;
    setCurrentVarga(selected.key);
    if(chartFrameMode==='quad')return;
    setFields(previous => ({ ...previous, chartnum: selected.fractal }));
    // A previous choice may still be calculating. Switching back to the
    // currently rendered chart must issue a newer request too, so that the
    // pending result cannot overwrite the user's latest selection.
    if (selected.key !== currentVarga && onRecalculate) {
      const updated = { ...fields, chartnum: selected.fractal };
      pendingRequest.current = { params: updated, chartObj, displayPatch: {} };
      onRecalculate(updated);
    }
  };
  const requestVarga=(chartnum:number)=>{
    const updated={...fields,chartnum};setFields(updated);
    if(onRecalculate){pendingRequest.current={params:updated,chartObj,displayPatch:{}};onRecalculate(updated);}
  };
  const changeChartFrameMode=(mode:'single'|'quad')=>{
    setChartFrameMode(mode);
    const target=mode==='quad'?vargaSet[0]:VARGA_LIST.find(v=>v.key===currentVarga)?.fractal??1;
    if(target!==renderedVargaDef.fractal||pendingRequest.current)requestVarga(target);
  };
  const changeVargaSet=(value:number[])=>{
    const next=saveIndiaVargaSet(value);
    if(chartFrameMode==='quad'&&next[0]!==vargaSet[0])requestVarga(next[0]);
  };
  // Restoring settings or changing them in another open workspace also changes
  // the first chart. The existing main-request path owns analysis and AI.
  useEffect(()=>{
    if(chartFrameMode!=='quad'||!visible||loading||error)return;
    const target=vargaSet[0];
    if(target!==renderedVargaDef.fractal&&Number(pendingRequest.current?.params.chartnum)!==target)requestVarga(target);
  },[chartFrameMode,vargaSet[0],renderedVargaDef.fractal,visible,loading,error]);
  useEffect(()=>{
    const identity=sourceSignature(chart);
    if(!visible||chartFrameMode==='quad'||centerBadgeType!=='tripataki'||chartObj?.jyotish?.tripataki?.byCenter||loading||error||!onRecalculate||requestedTripataki.current===identity)return;
    let timer:ReturnType<typeof setTimeout>;
    const schedule=()=>{clearTimeout(timer);if(document.visibilityState==='hidden')return;timer=setTimeout(()=>{
      if(document.visibilityState==='hidden')return;requestedTripataki.current=identity;handleFieldsChange({tripataki:1});
    },200);};
    schedule();document.addEventListener('visibilitychange',schedule);
    return()=>{clearTimeout(timer);document.removeEventListener('visibilitychange',schedule);};
  },[visible,chartFrameMode,centerBadgeType,chartObj,chart,loading,error,onRecalculate]);

  const ayanamsaLabel = useMemo(() => {
    const item = INDIA_AYANAMSA_OPTIONS.find((o) => o.value === fields.indiaAyanamsa);
    return item ? item.label : 'Lahiri / Chitrapaksha';
  }, [fields.indiaAyanamsa]);

  const hsysLabel = useMemo(() => {
    const item = INDIA_HOUSE_SYSTEM_OPTIONS.find((o) => o.value === fields.hsys);
    return item ? (item.shortLabel || item.label) : '整宫制 Whole Sign';
  }, [fields.hsys]);

  const zeriTimePlace = zeriMode ? <LiuYaoTimePlace label="印度" referenceView value={{
    date: fields.date || '', time: fields.time || '', zone: fields.zone || '',
    latitude: fields.latitude, longitude: fields.longitude, cityName: fields.cityName || '',
  }} onChange={value => handleFieldsChange({ ...value, place: value.cityName })} /> : undefined;
  const hasChart = Array.isArray(chartObj?.chart?.objects) && chartObj.chart.objects.length > 0;
  // Only identify calculation settings that the displayed result actually carries.
  const resultAyanamsa = chartObj?.params?.indiaAyanamsa ?? chartObj?.params?.siderealMode;
  const resultHouse = chartObj?.params?.indiaHsys ?? chartObj?.params?.hsys;
  const resultAyanamsaLabel = resultAyanamsa == null ? '' :
    INDIA_AYANAMSA_OPTIONS.find(option => String(option.value) === String(resultAyanamsa))?.label ?? String(resultAyanamsa);
  const resultHouseLabel = resultHouse == null ? '' :
    INDIA_HOUSE_SYSTEM_OPTIONS.find(option => String(option.value) === String(resultHouse))?.label ?? String(resultHouse);

  const needsTripataki = chartFrameMode === 'single' && centerBadgeType === 'tripataki'
    && !chartObj?.jyotish?.tripataki?.byCenter && !!onRecalculate;
  const waitingForTripataki = needsTripataki && !error && (
    loading || !!pendingRequest.current?.params.tripataki || requestedTripataki.current !== sourceSignature(chart)
  );
  const lastRegularStage = useRef<'single' | 'sbc'>('single');
  useLayoutEffect(() => {
    if (chartFrameMode === 'single' && centerBadgeType !== 'tripataki') lastRegularStage.current = centerBadgeType;
  }, [chartFrameMode, centerBadgeType]);
  const stageMode = chartFrameMode === 'quad' ? 'quad' : needsTripataki && hasChart ? lastRegularStage.current : centerBadgeType;
  const waitingForVarga = chartFrameMode === 'single' && activeVargaDef.fractal !== renderedVargaDef.fractal;
  const chartStatus = error ? '' : waitingForTripataki ? '正在计算三旗盘…'
    : waitingForVarga ? `正在计算 D${activeVargaDef.fractal}…` : loading ? '正在更新…' : '';
  const currentDivision = `D${renderedVargaDef.fractal} ${renderedVargaDef.name}`;
  const stageTitle = stageMode === 'sbc' ? `全吉盘 · ${currentDivision}`
    : stageMode === 'tripataki' ? `三旗盘 · ${currentDivision}` : currentDivision;
  const chartContext = [
    stageMode === 'quad'
      ? `并列：${vargaSet.map(n => `D${n}`).join(' / ')} · 右栏与判读：D${vargaSet[0]}`
      : `当前显示：${stageTitle}`,
    resultAyanamsaLabel && `岁差 ${resultAyanamsaLabel}`,
    resultHouseLabel && `宫制 ${resultHouseLabel}`,
  ].filter(Boolean).join(' · ');
  const retryTripataki = needsTripataki && !waitingForTripataki && !loading && (
    <ShadcnButton type="button" size="sm" variant="outline" onClick={() => handleFieldsChange({ tripataki: 1 })}>
      重试三旗盘
    </ShadcnButton>
  );
  const stageRef = useRef<HTMLDivElement>(null);
  // Fade on a displayed change. The selected division can change before the backend has returned it.
  usePageMotion(stageRef, [
    stageMode, stageMode === 'quad' ? vargaSet.join('/') : renderedVargaDef.fractal, chartStyle,
    degreeDisplayMode, planetGlyphMode, fields.indiaLagnaRef, fields.indiaDirection, overlayBB, resultAyanamsa, resultHouse,
  ].join('|'));

  return (
    <div className="horosa-vedic-studio">
      <TechniqueQuickFunctions kind={["india", "vedic", "jyotish"]} label="印度占星" />
      {/* Tablet view switcher; phones use the bottom workbench controls. */}
      {!phone && <RadioGroup<'sidebar' | 'chart' | 'deck'> liquidTabs
        className="horosa-vedic-mobile-nav" aria-label="印占平板视图"
        value={mobileView} onValueChange={setMobileView}>
        <RadioGroupItem variant="segment" nativeButton render={<button type="button" />}
          value="sidebar" className={`horosa-vedic-mob-tab ${mobileView === 'sidebar' ? 'is-active' : ''}`}>
          印占设置
        </RadioGroupItem>
        <RadioGroupItem variant="segment" nativeButton render={<button type="button" />}
          value="chart" className={`horosa-vedic-mob-tab ${mobileView === 'chart' ? 'is-active' : ''}`}>
          星盘 ({chartStyle === 'south' ? '南印' : chartStyle === 'north' ? '北印' : '东印'})
        </RadioGroupItem>
        <RadioGroupItem variant="segment" nativeButton render={<button type="button" />}
          value="deck" className={`horosa-vedic-mob-tab ${mobileView === 'deck' ? 'is-active' : ''}`}>
          大运/分析
        </RadioGroupItem>
      </RadioGroup>}

      {/* Main 3-Column Studio Grid Layout */}
      <ResponsiveWorkbench desktopColumns="standard" title="印占"
        className={`vedic-workbench-layout ${isSidebarCollapsed ? 'sidebar-is-collapsed' : ''}`}
        overlayClassName="horosa-vedic-overlay"
        settingsOpen={showMobileDrawer} onSettingsOpenChange={changeMobileDrawer}
        settings={<div className={`vedic-column-left ${!phone && mobileView !== 'sidebar' ? 'mob-hidden' : ''}`}>
          <VedicSettingsSidebar
            fields={{...fields,indiaNakScheme:String(tableSettings.indiaNakshatraCount)}}
            onFieldsChange={handleFieldsChange}
            currentVarga={currentVarga}
            onVargaChange={handleVargaChange}
            chartStyle={chartStyle}
            onChartStyleChange={setChartStyle}
            degreeDisplayMode={degreeDisplayMode}
            onDegreeDisplayModeChange={setDegreeDisplayMode}
            planetGlyphMode={planetGlyphMode}
            onPlanetGlyphModeChange={setPlanetGlyphMode}
            overlayBB={overlayBB}
            onOverlayBBChange={setOverlayBB}
            chartFrameMode={chartFrameMode}
            onChartFrameModeChange={changeChartFrameMode}
            vargaSet={vargaSet}
            onVargaSetChange={changeVargaSet}
            centerBadgeType={centerBadgeType}
            onCenterBadgeTypeChange={setCenterBadgeType}
            isCollapsed={!phone && isSidebarCollapsed}
            onToggleCollapse={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
            timePlace={zeriTimePlace}
            sidebarExtra={sidebarExtra}
          />
        </div>}

        stage={<div className={`vedic-column-center ${!phone && mobileView !== 'chart' ? 'mob-hidden' : ''}`} role="region" aria-label="印度星盘">
          {phone && hasChart && chartFrameMode==='single' && <RadioGroup<string> className="horosa-vedic-varga-shortcuts"
            aria-label="快捷分盘" value={currentVarga} onValueChange={handleVargaChange}>
            {QUICK_VARGAS.map(varga => <RadioGroupItem variant="segment" nativeButton render={<button type="button" />}
              key={varga.key} value={varga.key} disabled={!onRecalculate}
              aria-label={`D${varga.fractal} ${varga.name}`} title={varga.significance}>
              <strong>D{varga.fractal}</strong><span>{varga.name}</span>
            </RadioGroupItem>)}
          </RadioGroup>}
          {hasChart ? <div className="horosa-vedic-chart-toolbar">
            <p className="horosa-vedic-chart-context" aria-label="当前印占盘面" title={chartContext}>{chartContext}</p>
            <ResultFeedback className="horosa-vedic-chart-status" status={chartStatus} />
            {retryTripataki}
          </div> : retryTripataki}
          {hasChart && error && <ResultFeedback  error={<>{error}；当前显示上次结果。</>} />}
          {phone && <div className="horosa-vedic-chart-actions">
            <ShadcnButton unstyled type="button" onClick={() => setZoomed(value => !value)}>{zoomed ? '适合屏幕' : '放大盘面'}</ShadcnButton>
          </div>}
          <div className={`horosa-vedic-chart-viewport ${phone && zoomed ? 'is-zoomed' : ''}`} data-chart-view={stageMode}>
          <div ref={stageRef} className="horosa-vedic-chart-stage" aria-busy={hasChart && !!chartStatus}>
            {stageMode==='quad'?<VedicVargaGrid cells={vargaCharts.cells} retry={n=>{if(n===vargaSet[0]&&primaryMismatch)requestVarga(n);vargaCharts.retry(n);}}
              chartStyle={chartStyle} fields={fields} display={display} zeriMode={zeriMode} degreeDisplayMode={degreeDisplayMode} planetGlyphMode={planetGlyphMode}
              aspectSourceId={aspectSourceId} onPlanetClick={handlePlanetClick} overlayBB={overlayBB} ayanamsaLabel={ayanamsaLabel} hsysLabel={hsysLabel}/>:zeriMode && !hasChart ? <p role={error ? 'alert' : 'status'}>{error || (loading ? '正在计算印度盘…' : '请选择有效的时间与地点。')}</p> : stageMode!=='single'?<VedicStageCharts mode={stageMode} jyotish={chartObj?.jyotish}/>:chartStyle === 'south' ? (
              <VedicSouthChart
                chartObj={displayChartObj}
                referenceObjects={referenceObjects}
                chartnum={renderedVargaDef.fractal}
                label={renderedVargaDef.name}
                lagnaRef={fields.indiaLagnaRef}
                degreeDisplayMode={degreeDisplayMode}
                planetGlyphMode={planetGlyphMode}
                aspectSourceId={aspectSourceId}
                aspectParadigm={fields.indiaAspectParadigm}
                overlayPoint={overlayPoint}
                onPlanetClick={handlePlanetClick}
                ayanamsaLabel={resultAyanamsaLabel || ayanamsaLabel}
                hsysLabel={resultHouseLabel || hsysLabel}
              />
            ) : chartStyle === 'east' ? (
              <VedicEastChart
                chartObj={displayChartObj}
                referenceObjects={referenceObjects}
                chartnum={renderedVargaDef.fractal}
                label={renderedVargaDef.name}
                lagnaRef={fields.indiaLagnaRef}
                degreeDisplayMode={degreeDisplayMode}
                planetGlyphMode={planetGlyphMode}
                aspectSourceId={aspectSourceId}
                aspectParadigm={fields.indiaAspectParadigm}
                overlayPoint={overlayPoint}
                onPlanetClick={handlePlanetClick}
                ayanamsaLabel={resultAyanamsaLabel || ayanamsaLabel}
                hsysLabel={resultHouseLabel || hsysLabel}
                direction={fields.indiaDirection}
              />
            ) : (
              <VedicNorthChart
                chartObj={displayChartObj}
                referenceObjects={referenceObjects}
                chartnum={renderedVargaDef.fractal}
                label={renderedVargaDef.name}
                lagnaRef={fields.indiaLagnaRef}
                degreeDisplayMode={degreeDisplayMode}
                planetGlyphMode={planetGlyphMode}
                aspectSourceId={aspectSourceId}
                aspectParadigm={fields.indiaAspectParadigm}
                overlayPoint={overlayPoint}
                onPlanetClick={handlePlanetClick}
                ayanamsaLabel={resultAyanamsaLabel || ayanamsaLabel}
                hsysLabel={resultHouseLabel || hsysLabel}
                direction={fields.indiaDirection}
              />
            )}
          </div>
          </div>
        </div>}

        details={<div className={`vedic-column-right ${!phone && mobileView !== 'deck' ? 'mob-hidden' : ''}`}>
          {chartFrameMode==='quad'&&(primaryMismatch||loading||!!pendingRequest.current)?<ResultFeedback  status={<>D{vargaSet[0]} 判读正在计算…</>} />:( !zeriMode || hasChart) && <><VedicDashaDeck
            chartObj={activeChartObj}
            activeTab={activeDeckTab}
            onActiveTabChange={setActiveDeckTab}
            currentVarga={activeVargaDef.key}
            chartParams={{...fields,indiaNakScheme:String(tableSettings.indiaNakshatraCount)}}
            onVargaChange={handleVargaChange}
            birthDate={fields.date}
            onRecalculate={handleFieldsChange}
            birthTime={fields.time}
          />
          </>}
        </div>}
      />


    </div>
  );
};
