import { useEffect, useMemo, useRef, useState } from "react";
import type { Chart } from "../../types";
import { computeTaiyiPan, resolveTaiyiDayConst, resolveTaiyiYearBound, type TaiyiComputeParams } from "../../platform/taiyi/compute";
import { resolveTaiyiDisplayPan } from "../../platform/taiyi/displayPan";
import { taiyiSchoolBasis } from "../../platform/taiyi/displaySnapshot";
import { buildTaiyiBackendRequest } from "../../platform/taiyi/backendRequest";
import { dunOfKook } from "../../platform/taiyi/taiyiSchool.js";
import { TAIYI_PAGE_SETTINGS } from "../../platform/taiyi/pageSettings";
import { freezeTaiyiCase } from "../../platform/taiyi/case";
import { buildSavedTaiyiContext } from "../../ai/savedTaiyiContext";
import { sourceSignature } from "../../ai/sourceIdentity";
import { parseCoordinateDegrees, type TimePlaceValue } from "../../components/time/TimePlaceControls";
import { dayBoundaryToAfter23NewDay, lateZiHourModeToBit } from "../../platform/yizhangjing/dayBoundary.js";
import { GLOBAL_SETTINGS_EVENT, GLOBAL_SETUP_STORAGE_KEY, readGlobalSettings, type GlobalSettings } from "../../shell/globalSettings";
import { computeTaiyiScanPan } from "../../platform/zeri/taiyiZeriScanEngine.js";
import { taiyiPalaceDetails } from "./TaiyiBoardSvg";
import { buildTaiyiPlainModel } from "./taiyiPlainInsights";
import { computeTaiyiDerived } from "./taiyiDerived";
import { useTaiyiBackendFetch } from "./useTaiyiBackendFetch";
import { useTaiyiPersistence } from "./useTaiyiPersistence";
import {
  EMPTY_PARAMS,
  TAIYI_TABS,
  asTaiyiPan,
  asTaiyiSourceChart,
  boundaryBit,
  isRecord,
  panSectionRows,
  savedSchool,
  taiyiSex,
  type TaiyiChartInput,
  type TaiyiDerivedSuccess,
  type TaiyiPanData,
  type TaiyiShenSuanItem,
  type TaiyiTabKey,
} from "./taiyiTypes";

function useParamState<T>(incoming: T, source: string): [T, (value: T) => void] {
  const [state, setState] = useState({ source, incoming, value: incoming });
  const value = state.source === source && Object.is(state.incoming, incoming) ? state.value : incoming;
  return [value, (next) => setState({ source, incoming, value: next })];
}

export interface UseTaiyiWorkspaceArgs {
  chart?: TaiyiChartInput;
  zeriMode: boolean;
  phone: boolean;
  onWorkspaceChange?(current: Chart): void;
}

export function useTaiyiWorkspace({ chart, zeriMode, phone, onWorkspaceChange }: UseTaiyiWorkspaceArgs) {
  const sourceChart = asTaiyiSourceChart(chart);
  const params = sourceChart?.params ?? EMPTY_PARAMS;
  const options: Record<string, unknown> = isRecord(params.options) ? params.options : {};
  const paramOf = (key: string): unknown => (options[key] !== undefined ? options[key] : params[key]);
  const sourceKey = sourceSignature(chart);

  const savedSettings = useMemo(
    () => (sourceChart?.recordType === "case" ? TAIYI_PAGE_SETTINGS.defaults() : TAIYI_PAGE_SETTINGS.load()),
    [sourceKey, sourceChart?.recordType],
  );
  const incomingStyle = zeriMode ? 3 : Number(paramOf("style") ?? savedSettings.style);
  const incomingTn = Number(paramOf("tn") ?? savedSettings.tn);
  const incomingYearBound = resolveTaiyiYearBound(paramOf("yearBound") ?? savedSettings.yearBound);
  const incomingDayConst = resolveTaiyiDayConst(paramOf("dayConst") ?? savedSettings.dayConst);
  const incomingSex = taiyiSex(paramOf("sex") ?? paramOf("gender"));
  const [style, setStyle] = useParamState<number>(incomingStyle, sourceKey);
  const [tn, setTn] = useParamState<number>(incomingTn, sourceKey);
  const [yearBound, setYearBound] = useParamState<"pillar" | "lunar">(incomingYearBound, sourceKey);
  const [dayConst, setDayConst] = useParamState<"sync" | "literal">(incomingDayConst, sourceKey);
  const [sexChoice, setSex] = useParamState<number>(incomingSex, sourceKey);
  const isLifeStyle = style === 5;
  const sex = isLifeStyle && sexChoice === -1 ? 1 : sexChoice;

  const incomingBasis = !zeriMode && (paramOf("timeBasis") ?? savedSettings.timeBasis) === "trueSolar" ? "trueSolar" : "direct";
  const [timeBasis, setTimeBasis] = useParamState<"direct" | "trueSolar">(incomingBasis, sourceKey);
  const incomingGame = zeriMode ? 0 : boundaryBit(paramOf("gameTheory")) ?? savedSettings.gameTheory;
  const [gameTheory, setGameTheory] = useParamState<number>(incomingGame, sourceKey);
  const [recast, setRecast] = useState<{ source: string; count: number } | null>(null);
  const recastCount = recast?.source === sourceKey ? recast.count : 0;
  const recalculate = () => setRecast((previous) => ({ source: sourceKey, count: previous?.source === sourceKey ? previous.count + 1 : 1 }));

  const [globalBoundary, setGlobalBoundary] = useState(() => {
    const global = readGlobalSettings();
    return { day: dayBoundaryToAfter23NewDay(global.dayBoundary), hour: lateZiHourModeToBit(global.lateZiHourMode) };
  });
  useEffect(() => {
    const update = (event: Event) => {
      if (event.type === "storage" && (event as StorageEvent).key !== GLOBAL_SETUP_STORAGE_KEY) return;
      const global = (event as CustomEvent<GlobalSettings>).detail || readGlobalSettings();
      const day = dayBoundaryToAfter23NewDay(global.dayBoundary);
      const hour = lateZiHourModeToBit(global.lateZiHourMode);
      setGlobalBoundary((previous) => (previous.day === day && previous.hour === hour ? previous : { day, hour }));
    };
    window.addEventListener(GLOBAL_SETTINGS_EVENT, update);
    window.addEventListener("storage", update);
    return () => {
      window.removeEventListener(GLOBAL_SETTINGS_EVENT, update);
      window.removeEventListener("storage", update);
    };
  }, []);

  const incomingAfter23 = boundaryBit(paramOf("after23NewDay")) ?? globalBoundary.day;
  const incomingLateZi = boundaryBit(paramOf("lateZiHourUseNextDay")) ?? globalBoundary.hour;
  const [dayOverride, setDayOverride] = useState<{ source: string; value: number } | null>(null);
  const after23 = dayOverride?.source === sourceKey ? dayOverride.value : incomingAfter23;
  const lateZi = incomingLateZi;

  const caseSettings = isRecord(sourceChart?.settings) ? sourceChart.settings : undefined;
  const incomingSchool = useMemo(
    () =>
      savedSchool(
        paramOf("school") ??
          (sourceChart?.recordType === "case" &&
          (caseSettings?.schema === "taiyi-case-v1" || caseSettings?.schema === "zeri-taiyi-v1")
            ? caseSettings.school
            : undefined) ??
          savedSettings.school,
      ),
    [sourceKey],
  );
  const [school, setSchool] = useParamState<Record<string, string>>(incomingSchool, sourceKey);
  const [requestedTab, setActiveTab] = useState<TaiyiTabKey>("overview");
  const [detailsOpen, setDetailsOpen] = useState(false);
  const palaceTrigger = useRef<SVGElement>(null);
  const deckRef = useRef<HTMLElement>(null);
  const incomingBoardMark = (paramOf("showBoardMark") ?? savedSettings.showBoardMark) === true;
  const [showBoardMark, setShowBoardMark] = useParamState(incomingBoardMark, sourceKey);
  const [selectedPalace, setSelectedPalace] = useState<number | null>(null);

  const [castPlace, setCastPlace] = useState<{ source: string; value: TimePlaceValue } | null>(null);
  const activeCastPlace = castPlace?.source === sourceKey ? castPlace.value : null;
  const timePlace: TimePlaceValue = activeCastPlace ?? {
    date: String(params.date ?? ""),
    time: String(params.time ?? ""),
    zone: String(params.zone ?? ""),
    latitude: (params.latitude ?? params.lat) as string | number | undefined,
    longitude: (params.longitude ?? params.lon) as string | number | undefined,
    cityName: String(params.cityName ?? params.place ?? ""),
  };
  const effectiveParams = useMemo(() => {
    if (!activeCastPlace) return params;
    const { nongli: _oldNongli, ...rest } = params;
    return {
      ...rest,
      ...activeCastPlace,
      latitude: parseCoordinateDegrees(activeCastPlace.latitude, "latitude"),
      longitude: parseCoordinateDegrees(activeCastPlace.longitude, "longitude"),
    };
  }, [params, activeCastPlace]);

  const computed = useMemo(() => {
    const savedOptions = isRecord(effectiveParams.options) ? effectiveParams.options : {};
    const computeInput = { ...effectiveParams, options: { ...savedOptions, style, tn, yearBound, dayConst, sex, school: null } } as TaiyiComputeParams & { options: Record<string, unknown> };
    return computeTaiyiPan(computeInput);
  }, [effectiveParams, style, tn, yearBound, dayConst, sex]);
  const localPan = computed.pan;

  const paramsName = typeof params.name === "string" ? params.name : undefined;
  const backendRequest = useMemo(() => buildTaiyiBackendRequest({
    params: effectiveParams, style, tn, yearBound, dayConst, sex, timeBasis,
    after23NewDay: after23 === 1, lateZiHourUseNextDay: lateZi === 1, gameTheory: style !== 5 && gameTheory === 1,
    includeDisplayMetadata: true, name: paramsName,
  }), [effectiveParams, style, tn, yearBound, dayConst, sex, timeBasis, after23, lateZi, gameTheory, paramsName]);
  const backendKey = JSON.stringify(backendRequest);
  const originalBackendKey = JSON.stringify(buildTaiyiBackendRequest({
    params, style: incomingStyle, tn: incomingTn, yearBound: incomingYearBound, dayConst: incomingDayConst,
    sex: incomingSex, timeBasis: incomingBasis, after23NewDay: incomingAfter23 === 1,
    lateZiHourUseNextDay: incomingLateZi === 1, gameTheory: incomingStyle !== 5 && incomingGame === 1,
    includeDisplayMetadata: true, name: paramsName,
  }));

  const corruptCase =
    !zeriMode &&
    sourceChart?.recordType === "case" &&
    caseSettings?.schema === "taiyi-case-v1" &&
    caseSettings.calculationKey !== undefined &&
    recastCount === 0 &&
    buildSavedTaiyiContext(chart).status !== "ready";
  const restoredCase =
    !corruptCase &&
    sourceChart?.recordType === "case" &&
    (caseSettings?.schema === "taiyi-case-v1" || (zeriMode && caseSettings?.schema === "zeri-taiyi-v1")) &&
    isRecord(sourceChart.result) &&
    (Array.isArray(sourceChart.result.palace16) || sourceChart.result.kook != null) &&
    backendKey === originalBackendKey &&
    JSON.stringify(school) === JSON.stringify(incomingSchool) &&
    recastCount === 0;

  const requestKey = JSON.stringify([backendKey, recastCount]);
  const hasDate = Boolean(String(effectiveParams.date ?? "").trim());
  const { backendResult, backendPending, backendRefusedEpoch, backendError } = useTaiyiBackendFetch({
    requestKey,
    backendRequest,
    hasDate,
    restoredCase,
    corruptCase,
  });

  const usableLocalPan = useMemo(() => {
    if (backendRefusedEpoch) return null;
    if (zeriMode) {
      try {
        return computeTaiyiScanPan(
          {
            zone: effectiveParams.zone,
            lat: parseCoordinateDegrees(timePlace.latitude, "latitude"),
            lon: parseCoordinateDegrees(timePlace.longitude, "longitude"),
            ad: 1,
          },
          { tn, after23NewDay: after23, lateZiHourUseNextDay: lateZi },
          effectiveParams.date,
          effectiveParams.time,
        );
      } catch {
        return null;
      }
    }
    return timeBasis === "direct" && after23 === 1 && lateZi === 1 && (style === 5 || gameTheory === 0) ? localPan : null;
  }, [backendRefusedEpoch, zeriMode, effectiveParams, timePlace.latitude, timePlace.longitude, tn, after23, lateZi, timeBasis, style, gameTheory, localPan]);

  const display = useMemo(() => {
    if (corruptCase) return { pan: null, source: "none" as const, degraded: true, schoolApplied: false };
    if (restoredCase && isRecord(sourceChart?.result)) {
      return {
        pan: sourceChart.result,
        source: caseSettings?.source === "backend" ? ("backend" as const) : ("local" as const),
        degraded: caseSettings?.source !== "backend",
        schoolApplied: true,
      };
    }
    return resolveTaiyiDisplayPan({ backendPan: backendResult, localPan: usableLocalPan, school });
  }, [corruptCase, restoredCase, sourceChart?.result, caseSettings?.source, backendResult, usableLocalPan, school]);

  const pan = useMemo<TaiyiPanData | null>(
    () =>
      display.pan
        ? asTaiyiPan({ ...display.pan, clockTime: [timePlace.date, timePlace.time].filter(Boolean).join(" ") })
        : null,
    [display.pan, timePlace.date, timePlace.time],
  );
  useEffect(() => {
    setSelectedPalace(null);
  }, [backendKey, school, sourceKey, showBoardMark]);

  const juText = pan?.kook?.text || (pan?.kook?.yinYang && pan.kook.num != null ? `${pan.kook.yinYang}遁${pan.kook.num}局` : null);
  const dun = dunOfKook(pan) as string | null;
  const gameLabel = style === 5 ? "命法不适用" : gameTheory === 0 ? "关闭" : panSectionRows(pan, "博弈").length ? "开启" : "开启（本次未算博弈）";

  const latitude = parseCoordinateDegrees(timePlace.latitude, "latitude");
  const longitude = parseCoordinateDegrees(timePlace.longitude, "longitude");
  const caseParams = useMemo(() => ({
    date: timePlace.date, time: timePlace.time, zone: timePlace.zone, latitude, longitude,
    gender: sex === 0 ? "female" : "male", ...(timePlace.cityName ? { cityName: timePlace.cityName } : {}),
    options: { style, tn, yearBound, dayConst, sex, timeBasis, after23NewDay: after23, lateZiHourUseNextDay: lateZi, gameTheory, showBoardMark },
  }), [timePlace.date, timePlace.time, timePlace.zone, latitude, longitude, timePlace.cityName, sex, style, tn, yearBound, dayConst, timeBasis, after23, lateZi, gameTheory, showBoardMark]);
  const currentCase = useMemo(
    () => (!zeriMode && (restoredCase || !backendPending) ? freezeTaiyiCase(chart, caseParams, pan, display.source, school) : null),
    [zeriMode, restoredCase, backendPending, chart, caseParams, pan, display.source, school],
  );
  const currentDraft = useMemo(
    () =>
      ({
        ...(sourceChart ?? {}),
        kind: sourceChart?.kind ?? "taiyi",
        name: sourceChart?.name ?? "太乙",
        coreVersion: typeof sourceChart?.coreVersion === "string" ? sourceChart.coreVersion : "taiyi-case-v1",
        calculatedAt: typeof sourceChart?.calculatedAt === "string" ? sourceChart.calculatedAt : "",
        params: caseParams,
        result: {},
        recordType: "case",
        settings: { schema: "taiyi-case-v1", module: "taiyi", school, source: display.source },
      }) as unknown as Chart,
    [sourceChart, caseParams, school, display.source],
  );

  const derived = useMemo(() => computeTaiyiDerived(pan), [pan]);
  const derivedSuccess: TaiyiDerivedSuccess | null = derived && !("error" in derived) ? derived : null;
  const schoolBasis = taiyiSchoolBasis(pan);

  const persistence = useTaiyiPersistence({
    chart, sourceKey, zeriMode, pan, computedNongli: computed.nongli, derivedSuccess, schoolBasis,
    displaySource: display.source, effectiveParams, timePlace, latitude, longitude,
    style, tn, yearBound, dayConst, sex, timeBasis, after23, lateZi, gameTheory, showBoardMark, school,
    gameLabel, juText, restoredCase, backendPending, currentCase, currentDraft, onWorkspaceChange,
    onSetCastPlace: (value) => setCastPlace({ source: sourceKey, value }), onRecalculate: recalculate,
  });

  const shuli = isRecord(derivedSuccess?.shuli) ? derivedSuccess.shuli : null;
  const geju = Array.isArray(derivedSuccess?.geju) ? derivedSuccess.geju : [];
  const victory = isRecord(derivedSuccess?.victory) ? derivedSuccess.victory : null;
  const shiJing = Array.isArray(derivedSuccess?.shiJing) ? derivedSuccess.shiJing : null;
  const heShen = isRecord(derivedSuccess?.heShen) ? derivedSuccess.heShen : null;
  const shenSuanEntries: Array<[string, TaiyiShenSuanItem]> = isRecord(derivedSuccess?.shenSuan)
    ? Object.entries(derivedSuccess.shenSuan).map(([k, v]) => [k, (isRecord(v) ? v : {}) as TaiyiShenSuanItem])
    : [];
  const branch12 = Array.isArray(pan?.branch12) ? pan.branch12 : [];
  const palace16 = Array.isArray(pan?.palace16) ? pan.palace16 : [];

  const visibleTabs = TAIYI_TABS.filter(({ key }) => {
    if (key === "life") return isLifeStyle && !zeriMode;
    if (isLifeStyle && key === "doors") return panSectionRows(pan, "八门与宿曜").length > 0;
    if (isLifeStyle && key === "rulings") return ["断法", "七大兵法", "博弈"].some((title) => panSectionRows(pan, title).length > 0);
    return true;
  });
  const activeTab = visibleTabs.some((tab) => tab.key === requestedTab) ? requestedTab : "overview";
  useEffect(() => {
    if (activeTab !== requestedTab) setActiveTab(activeTab);
  }, [activeTab, requestedTab]);
  useEffect(() => {
    const deck = deckRef.current;
    if (deck) (deck.closest(".xy-overlay-body") ?? deck).scrollTop = 0;
  }, [activeTab, selectedPalace]);

  const palaceDetail = pan && showBoardMark && !isLifeStyle && selectedPalace !== null ? taiyiPalaceDetails(pan, selectedPalace, geju) : null;
  const selectPalace = (index: number | null, trigger: SVGElement | null = null) => {
    setSelectedPalace(index);
    if (index === null) return;
    setActiveTab("palaces");
    if (phone) {
      palaceTrigger.current = trigger;
      setDetailsOpen(true);
    }
  };

  const taiyiPlainModel = useMemo(
    () => buildTaiyiPlainModel({ pan, isLifeStyle, juText, dun, victory, shuli, geju, palace16, degraded: display.degraded }),
    [pan, isLifeStyle, juText, dun, victory, shuli, geju, palace16, display.degraded],
  );

  return {
    sourceKey,
    style, setStyle, tn, setTn, yearBound, setYearBound, dayConst, setDayConst, sex, setSex, isLifeStyle,
    timeBasis,
    setTimeBasis,
    gameTheory,
    setGameTheory,
    after23,
    lateZi,
    setAfter23: (value: number) => setDayOverride({ source: sourceKey, value }),
    school,
    setSchoolAxis: (axisKey: string, value: string) => setSchool({ ...school, [axisKey]: value }),
    showBoardMark,
    setShowBoardMark,
    timePlace,
    activeCastPlace,
    setCastPlaceValue: (value: TimePlaceValue | null) => setCastPlace(value ? { source: sourceKey, value } : null),
    applyCastPlaceValue: (value: TimePlaceValue) => {
      setCastPlace({ source: sourceKey, value });
      recalculate();
    },
    latitude,
    longitude,
    hasDate,
    corruptCase,
    restoredCase,
    backendPending,
    backendError,
    computedError: computed.error,
    display,
    pan,
    juText,
    dun,
    gameLabel,
    schoolBasis,
    derived,
    derivedSuccess,
    shuli,
    geju,
    victory,
    shiJing,
    heShen,
    shenSuanEntries,
    branch12,
    palace16,
    visibleTabs,
    activeTab,
    setActiveTab,
    detailsOpen,
    setDetailsOpen,
    palaceTrigger,
    deckRef,
    selectedPalace,
    setSelectedPalace,
    palaceDetail,
    selectPalace,
    recalculate,
    taiyiPlainModel,
    ...persistence,
  };
}
