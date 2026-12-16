import { useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { sourceSignature } from '../../ai/sourceIdentity';
import { TechniqueVisibility } from '../../pages/technique/TechniqueVisibility';
import { createIndiaChartRequestCache, type IndiaChartRequestCache } from '../../platform/india/indiaChartRequests';
import { indiaTableSettingsStore } from '../../platform/india/indiaTableSettings';
import { indiaTransitRevision, subscribeIndiaTransit } from '../../platform/india/indiaTransitStore';
import { indiaVargaSetStore, normalizeIndiaVargaSet, saveIndiaVargaSet } from '../../platform/india/indiaVargaSet';
import { normalizeIndiaChartStyle, useIndiaChartStyle, writeIndiaChartStyle } from './vedicChartStyleStore';
import { resolveIndiaLagnaSign } from './vedicChartDisplay';
import {
  INDIA_AYANAMSA_OPTIONS,
  INDIA_HOUSE_SYSTEM_OPTIONS,
  INDIA_SCHOOL_DEFAULTS,
  VARGA_LIST,
  VEDIC_DEFAULT_LOTS,
  VEDIC_DEFAULT_OBJECTS,
  normalizeIndiaHouseSystem,
  normalizeIndiaSchool,
  type VedicPlanetNotation,
} from './vedicConstants';
import type { VedicDeckTabId } from './VedicDashaDeck';
import {
  buildVedicInspectorData,
  readVedicNotation,
  writeVedicNotation,
  type VedicSelectedTarget,
  type VedicViewMode,
} from './vedicPlainGuide';
import { useIndiaVargaCharts } from './useVedicVargaCharts';
import { useIndiaTableSettings } from './VedicTableControls';
import { useVedicStudioSnapshots } from './useVedicStudioSnapshots';
import {
  buildVedicDisplayChart,
  matchesRequest,
  resolveEffectiveParams,
  resolveVedicChartObj,
  resolveVedicOverlayPoint,
  settingsFields,
} from './vedicStudioHelpers';
import {
  asRecord,
  asString,
  extractVedicChartHouses,
  extractVedicChartLots,
  extractVedicChartObjects,
  type VedicChartObject,
  type VedicFields,
  type VedicRecalculateHandler,
  type VedicStudioChartProp,
} from './vedicTypes';

export interface UseVedicStudioControllerOptions {
  chart: VedicStudioChartProp;
  result?: unknown;
  onRecalculate?: VedicRecalculateHandler;
  zeriMode: boolean;
  loading: boolean;
  error: string;
  indiaChartRequests?: IndiaChartRequestCache;
  viewMode: VedicViewMode;
  setViewMode: (next: VedicViewMode) => void;
}

export function useVedicStudioController({
  chart,
  result,
  onRecalculate,
  zeriMode,
  loading,
  error,
  indiaChartRequests,
  viewMode,
  setViewMode,
}: UseVedicStudioControllerOptions) {
  const display = useMemo(() => ({ planets: VEDIC_DEFAULT_OBJECTS, lots: VEDIC_DEFAULT_LOTS }), []);
  const chartObj = useMemo(() => resolveVedicChartObj(result, chart), [result, chart]);
  const visible = useContext(TechniqueVisibility);
  const tableSettings = useIndiaTableSettings();
  const transitRevision = useSyncExternalStore(subscribeIndiaTransit, indiaTransitRevision, indiaTransitRevision);

  const effectiveParams = useMemo(() => resolveEffectiveParams(chartObj, chart), [chartObj, chart]);
  const pendingRequest = useRef<{ params: VedicFields; chartObj: VedicChartObject; displayPatch: VedicFields } | null>(null);
  const [hasPendingRequest, setHasPendingRequest] = useState(false);
  const [pendingTripataki, setPendingTripataki] = useState(false);
  const requestWasLoading = useRef(false);
  const requestedTripataki = useRef('');
  const [requestedTripatakiSig, setRequestedTripatakiSig] = useState('');

  const setPending = (next: { params: VedicFields; chartObj: VedicChartObject; displayPatch: VedicFields } | null) => {
    pendingRequest.current = next;
    setHasPendingRequest(Boolean(next));
    setPendingTripataki(Boolean(next?.params.tripataki));
  };

  const [fields, setFields] = useState<VedicFields>(() => settingsFields(effectiveParams, zeriMode));
  const deckSchool = normalizeIndiaSchool(fields.indiaSchool);
  const [activeDeckTab, setActiveDeckTab] = useState<VedicDeckTabId>(() => INDIA_SCHOOL_DEFAULTS[deckSchool].primary);
  useEffect(() => {
    setActiveDeckTab(INDIA_SCHOOL_DEFAULTS[deckSchool].primary);
  }, [deckSchool]);

  const [currentVarga, setCurrentVarga] = useState<string>(() =>
    VARGA_LIST.find((v) => v.fractal === Number(effectiveParams.chartnum ?? 1))?.key || 'Natal',
  );
  const [chartFrameMode, setChartFrameMode] = useState<'single' | 'quad'>('single');
  const vargaSetSaved = useSyncExternalStore(indiaVargaSetStore.subscribe, indiaVargaSetStore.serialized, indiaVargaSetStore.serialized);
  const vargaSet = useMemo(() => normalizeIndiaVargaSet(JSON.parse(vargaSetSaved).fractals), [vargaSetSaved]);
  const [fallbackRequests] = useState(() => createIndiaChartRequestCache());
  const requests = indiaChartRequests ?? fallbackRequests;
  useEffect(() => () => { fallbackRequests.clear(); }, [fallbackRequests]);
  const frameRef = useRef(chartFrameMode);
  useLayoutEffect(() => {
    frameRef.current = chartFrameMode;
  }, [chartFrameMode]);

  const centerBadgeType = tableSettings.indiaStageMode;
  const tripatakiByCenter = asRecord(asRecord(chartObj.jyotish)?.tripataki)?.byCenter;
  const sharedChartStyle = useIndiaChartStyle();
  const chartStyle = sharedChartStyle ?? normalizeIndiaChartStyle(effectiveParams.indiaChartStyle);

  useEffect(() => {
    const pending = pendingRequest.current;
    const matching = pending && matchesRequest(effectiveParams, pending.params);
    setFields({ ...settingsFields(effectiveParams, zeriMode), ...(matching ? pending.displayPatch : {}) });
    if (frameRef.current === 'single') {
      setCurrentVarga(VARGA_LIST.find((v) => v.fractal === Number(effectiveParams.chartnum ?? 1))?.key || 'Natal');
    }
    if (pending && (!matching || (chartObj.params && chartObj !== pending.chartObj))) {
      setPending(null);
    }
  }, [effectiveParams, zeriMode, chartObj]);

  useEffect(() => {
    if (loading) {
      requestWasLoading.current = true;
      return;
    }
    if (!requestWasLoading.current) return;
    requestWasLoading.current = false;
    if (!pendingRequest.current) return;
    setPending(null);
    setFields(settingsFields(effectiveParams, zeriMode));
    if (frameRef.current === 'single') {
      setCurrentVarga(VARGA_LIST.find((v) => v.fractal === Number(effectiveParams.chartnum ?? 1))?.key || 'Natal');
    }
  }, [loading, effectiveParams, zeriMode]);

  const [degreeDisplayMode, setDegreeDisplayMode] = useState<'degree' | 'full'>('degree');
  const [savedNotation, setSavedNotation] = useState<VedicPlanetNotation | null>(() => readVedicNotation());
  const notationMode: VedicPlanetNotation = savedNotation ?? (viewMode === 'plain' ? 'cn' : 'abbr');
  const planetGlyphMode: 'text' | 'glyph' = notationMode === 'glyph' ? 'glyph' : 'text';

  const handleNotationChange = (next: VedicPlanetNotation) => {
    setSavedNotation(next);
    writeVedicNotation(next);
  };
  const handlePlanetGlyphModeChange = (next: 'text' | 'glyph') => {
    handleNotationChange(next === 'glyph' ? 'glyph' : (viewMode === 'plain' ? 'cn' : 'abbr'));
  };

  const overlayBB = tableSettings.indiaOverlayBB;
  const setOverlayBB = (enabled: boolean) => indiaTableSettingsStore.save({ indiaOverlayBB: enabled });
  const overlayPoint = useMemo(() => resolveVedicOverlayPoint(chartObj, overlayBB), [chartObj, overlayBB]);

  const [aspectSourceId, setAspectSourceId] = useState<string | null>(null);
  const [selectedTarget, setSelectedTarget] = useState<VedicSelectedTarget | null>(null);

  const handleFieldsChange: VedicRecalculateHandler = (patch) => {
    if (patch.indiaNakScheme !== undefined) {
      indiaTableSettingsStore.save({ indiaNakshatraCount: Number(patch.indiaNakScheme) as 27 | 28 });
    }
    if (patch.tripataki) {
      const sig = sourceSignature(chart);
      requestedTripataki.current = sig;
      setRequestedTripatakiSig(sig);
    }
    const school = patch.indiaSchool === undefined ? null : normalizeIndiaSchool(patch.indiaSchool);
    const preset = school ? INDIA_SCHOOL_DEFAULTS[school] : null;
    const hsys = preset ? (zeriMode ? normalizeIndiaHouseSystem(fields.indiaHsys ?? fields.hsys) : preset.hsys) : null;
    const updated: VedicFields = {
      ...fields,
      ...patch,
      ...(chartFrameMode === 'quad' ? { chartnum: vargaSet[0] } : {}),
      ...(preset && school
        ? {
            indiaSchool: school,
            indiaAyanamsa: preset.ayanamsa,
            hsys,
            indiaHsys: hsys,
            indiaAspectParadigm: preset.aspect,
            ...(preset.dasha ? { dashaSystem: preset.dasha } : {}),
          }
        : {}),
    };
    setFields(updated);
    const displayOnly =
      Object.keys(patch).length > 0 &&
      Object.keys(patch).every((key) => ['indiaLagnaRef', 'indiaDirection', 'indiaNakScheme'].includes(key));
    if (displayOnly && pendingRequest.current) Object.assign(pendingRequest.current.displayPatch, patch);
    if (!displayOnly && onRecalculate) {
      setPending({ params: updated, chartObj, displayPatch: {} });
      onRecalculate(updated);
    }
  };

  const setCenterBadgeType = (value: string) => {
    indiaTableSettingsStore.save({ indiaStageMode: value as 'single' | 'sbc' | 'tripataki' });
    if (chartFrameMode === 'single' && value === 'tripataki' && !tripatakiByCenter) {
      handleFieldsChange({ tripataki: 1 });
    }
  };

  const activeVargaDef = useMemo(
    () => VARGA_LIST.find((v) => (chartFrameMode === 'quad' ? v.fractal === vargaSet[0] : v.key === currentVarga)) || VARGA_LIST[0],
    [currentVarga, chartFrameMode, vargaSet],
  );
  const renderedVargaDef = useMemo(
    () => VARGA_LIST.find((v) => v.fractal === Number(chartObj.params?.chartnum ?? effectiveParams.chartnum ?? 1)) || VARGA_LIST[0],
    [chartObj.params?.chartnum, effectiveParams.chartnum],
  );
  const primaryMismatch = chartFrameMode === 'quad' && renderedVargaDef.fractal !== vargaSet[0];

  const requestVarga = (chartnum: number) => {
    const updated = { ...fields, chartnum };
    setFields(updated);
    if (onRecalculate) {
      setPending({ params: updated, chartObj, displayPatch: {} });
      onRecalculate(updated);
    }
  };

  const changeChartFrameMode = (mode: 'single' | 'quad') => {
    setChartFrameMode(mode);
    const target = mode === 'quad' ? vargaSet[0] : VARGA_LIST.find((v) => v.key === currentVarga)?.fractal ?? 1;
    if (target !== renderedVargaDef.fractal || pendingRequest.current) requestVarga(target);
  };

  const changeViewMode = (next: VedicViewMode) => {
    setViewMode(next);
    if (next === 'plain') {
      if (chartFrameMode === 'quad') changeChartFrameMode('single');
      if (centerBadgeType !== 'single') setCenterBadgeType('single');
    }
  };

  const handleVargaChange = (key: string) => {
    const selected = VARGA_LIST.find((v) => v.key === key);
    if (!selected) return;
    setCurrentVarga(selected.key);
    if (chartFrameMode === 'quad') return;
    setFields((previous) => ({ ...previous, chartnum: selected.fractal }));
    if (selected.key !== currentVarga && onRecalculate) {
      const updated = { ...fields, chartnum: selected.fractal };
      setPending({ params: updated, chartObj, displayPatch: {} });
      onRecalculate(updated);
    }
  };

  const changeVargaSet = (value: number[]) => {
    const next = saveIndiaVargaSet(value);
    if (chartFrameMode === 'quad' && next[0] !== vargaSet[0]) requestVarga(next[0]);
  };

  const handleStageViewSelect = (next: 'single' | 'quad' | 'sbc' | 'tripataki') => {
    if (next === 'quad') {
      changeChartFrameMode('quad');
    } else {
      if (chartFrameMode === 'quad') changeChartFrameMode('single');
      setCenterBadgeType(next);
    }
  };

  const vargaCharts = useIndiaVargaCharts({
    enabled: chartFrameMode === 'quad',
    visible,
    fractals: vargaSet,
    params: fields,
    main: { ready: !loading && !error && !hasPendingRequest && matchesRequest(effectiveParams, fields), result: chartObj },
    requests,
    name: asString(chart?.name) || '印度分盘',
  });

  const referenceObjects = useMemo(
    () => [...extractVedicChartObjects(chartObj), ...extractVedicChartLots(chartObj)],
    [chartObj],
  );
  const displayChartObj = useMemo(() => buildVedicDisplayChart(chartObj), [chartObj]);
  const ascSignNumber = useMemo(
    () => resolveIndiaLagnaSign(referenceObjects, extractVedicChartHouses(chartObj), asString(fields.indiaLagnaRef)),
    [referenceObjects, chartObj, fields.indiaLagnaRef],
  );
  const inspectorData = useMemo(
    () => (selectedTarget ? buildVedicInspectorData(chartObj, selectedTarget, ascSignNumber, asString(fields.indiaAspectParadigm)) : null),
    [chartObj, selectedTarget, ascSignNumber, fields.indiaAspectParadigm],
  );

  useVedicStudioSnapshots({
    visible, loading, error, hasPendingRequest, primaryMismatch, zeriMode,
    chartObj, chart, effectiveParams, fields, tableSettings, transitRevision,
  });

  useEffect(() => {
    if (chartFrameMode !== 'quad' || !visible || loading || error) return;
    const target = vargaSet[0];
    if (target !== renderedVargaDef.fractal && Number(pendingRequest.current?.params.chartnum) !== target) requestVarga(target);
  }, [chartFrameMode, vargaSet[0], renderedVargaDef.fractal, visible, loading, error]);

  useEffect(() => {
    const identity = sourceSignature(chart);
    if (!visible || chartFrameMode === 'quad' || centerBadgeType !== 'tripataki' || tripatakiByCenter || loading || error || !onRecalculate || requestedTripataki.current === identity) return;
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      clearTimeout(timer);
      if (document.visibilityState === 'hidden') return;
      timer = setTimeout(() => {
        if (document.visibilityState === 'hidden') return;
        requestedTripataki.current = identity;
        setRequestedTripatakiSig(identity);
        handleFieldsChange({ tripataki: 1 });
      }, 200);
    };
    schedule();
    document.addEventListener('visibilitychange', schedule);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', schedule);
    };
  }, [visible, chartFrameMode, centerBadgeType, tripatakiByCenter, chart, loading, error, onRecalculate]);

  const ayanamsaLabel = useMemo(
    () => INDIA_AYANAMSA_OPTIONS.find((o) => o.value === fields.indiaAyanamsa)?.label || 'Lahiri / Chitrapaksha',
    [fields.indiaAyanamsa],
  );
  const hsysLabel = useMemo(() => {
    const item = INDIA_HOUSE_SYSTEM_OPTIONS.find((o) => o.value === fields.hsys);
    return item ? (item.shortLabel || item.label) : '整宫制 Whole Sign';
  }, [fields.hsys]);

  const hasChart = Array.isArray(chartObj.chart?.objects) && chartObj.chart.objects.length > 0;
  const resultAyanamsa = chartObj.params?.indiaAyanamsa ?? chartObj.params?.siderealMode;
  const resultHouse = chartObj.params?.indiaHsys ?? chartObj.params?.hsys;
  const resultAyanamsaLabel = resultAyanamsa == null ? '' :
    INDIA_AYANAMSA_OPTIONS.find((option) => String(option.value) === String(resultAyanamsa))?.label ?? String(resultAyanamsa);
  const resultHouseItem = resultHouse == null ? undefined : INDIA_HOUSE_SYSTEM_OPTIONS.find((option) => String(option.value) === String(resultHouse));
  const resultHouseLabel = resultHouse == null ? '' : resultHouseItem?.shortLabel ?? resultHouseItem?.label ?? String(resultHouse);

  const needsTripataki = chartFrameMode === 'single' && centerBadgeType === 'tripataki' && !tripatakiByCenter && !!onRecalculate;
  const waitingForTripataki = needsTripataki && !error && (loading || pendingTripataki || requestedTripatakiSig !== sourceSignature(chart));
  const [lastRegularStage, setLastRegularStage] = useState<'single' | 'sbc'>('single');
  useLayoutEffect(() => {
    if (chartFrameMode === 'single' && centerBadgeType !== 'tripataki') setLastRegularStage(centerBadgeType);
  }, [chartFrameMode, centerBadgeType]);

  const stageMode: 'single' | 'quad' | 'sbc' | 'tripataki' =
    chartFrameMode === 'quad' ? 'quad' : needsTripataki && hasChart ? lastRegularStage : centerBadgeType;
  const activeStageChoice: 'single' | 'quad' | 'sbc' | 'tripataki' = chartFrameMode === 'quad' ? 'quad' : centerBadgeType;
  const waitingForVarga = chartFrameMode === 'single' && activeVargaDef.fractal !== renderedVargaDef.fractal;
  const chartStatus = error ? '' : waitingForTripataki ? '正在计算三旗盘…' : waitingForVarga ? `正在计算 D${activeVargaDef.fractal}…` : loading ? '正在更新…' : '';
  const currentDivision = `D${renderedVargaDef.fractal} ${renderedVargaDef.name}`;
  const stageTitle = stageMode === 'sbc' ? `全吉盘 · ${currentDivision}` : stageMode === 'tripataki' ? `三旗盘 · ${currentDivision}` : currentDivision;
  const chartContext = [
    stageMode === 'quad' ? `并列：${vargaSet.map((n) => `D${n}`).join(' / ')} · 右栏与判读：D${vargaSet[0]}` : `当前显示：${stageTitle}`,
    resultAyanamsaLabel && `岁差 ${resultAyanamsaLabel}`,
    resultHouseLabel && `宫制 ${resultHouseLabel}`,
  ].filter(Boolean).join(' · ');

  return {
    display, chartObj, tableSettings, fields, activeDeckTab, setActiveDeckTab,
    currentVarga, chartFrameMode, vargaSet, centerBadgeType, setCenterBadgeType,
    chartStyle, setChartStyle: writeIndiaChartStyle, degreeDisplayMode, setDegreeDisplayMode,
    notationMode, planetGlyphMode, handleNotationChange, handlePlanetGlyphModeChange,
    overlayBB, setOverlayBB, overlayPoint, aspectSourceId, setAspectSourceId,
    selectedTarget, setSelectedTarget, handleFieldsChange, requestVarga,
    changeChartFrameMode, changeViewMode, handleVargaChange, changeVargaSet, handleStageViewSelect,
    activeVargaDef, renderedVargaDef, primaryMismatch, hasPendingRequest, vargaCharts,
    referenceObjects, displayChartObj, ascSignNumber, inspectorData,
    ayanamsaLabel, hsysLabel, hasChart, resultAyanamsa, resultHouse,
    resultAyanamsaLabel, resultHouseLabel, needsTripataki, waitingForTripataki,
    stageMode, activeStageChoice, chartStatus, chartContext,
  };
}
