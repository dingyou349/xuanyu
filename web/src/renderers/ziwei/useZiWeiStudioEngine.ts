import { useCallback, useEffect, useMemo, useState } from "react";
import { buildZiWeiFieldAlignedGuarded } from "../../ai/original/eastern/ziweiFieldAligned";
import { buildZiWeiVerbatimGuarded } from "../../ai/original/eastern/ziweiVerbatimIndex";
import { registerAiSnapshot } from "../../ai/snapshotRegistry";
import { saveTechniqueSnapshot } from "../../ai/techniqueSnapshots";
import { scheduleDeferredSideEffect } from "../../platform/deferredIdleWork";
import { calculateZiweiViaVerbatimEngine } from "../../platform/ziwei/verbatimEngine";
import { calculateZiweiFull } from "../../platform/ziwei/ziweiCalculation";
import {
  readZiWeiExtraOptions,
  ziweiExtraNeedsLocalEngine,
} from "../../platform/ziwei/ziweiExtraOptions";
import {
  DEFAULT_ZIWEI_ENGINE_OPTIONS,
  readZiWeiEngineOptions,
  ziweiNeedsLocalEngine,
  type ZiWeiEngineOptions,
} from "../../platform/ziwei/ziweiOptions";
import type { Chart } from "../../types";
import { SI_HUA_MAP, SI_HUA_NAMES, type ZiWeiHouseData } from "./ziweiConstants";
import {
  loadBrightnessCustomFromStorage,
  loadSihuaCustomFromStorage,
  saveBrightnessCustomToStorage,
  saveSihuaCustomToStorage,
  siHuaTableFor,
  type ChartStarRef,
  type SiHuaTable,
  type StarLightTable,
} from "./ziweiDisplayOverrides";
import type { ZiWeiSchoolOptions } from "./ziweiSettingsConfig";
import {
  STAR_LIGHT_BASE,
  STAR_LIGHT_SOURCES,
  applyBrightnessOverrides,
  buildActiveChartWithFourPillars,
  buildHouseByZiMap,
  buildLimitsList,
  buildZiWeiAiSnapshotText,
  collectChartStarsForCustom,
  formatLunarSummary,
  resolveBirthYearGan,
  resolveDayStem,
  resolveDetectedPatterns,
  resolveGenderFlags,
  restoreZiWeiSchoolOptions,
  toZiWeiChartData,
} from "./ziweiStudioHelpers";
import {
  asRecord,
  asResultEnvelope,
  normalizeZiWeiHouses,
  type ZiWeiChartLike,
  type ZiWeiResultEnvelope,
} from "./ziweiTypes";

export interface UseZiWeiStudioEngineArgs {
  chart: Chart;
  result?: unknown;
  zeriMode: boolean;
  onSchoolOptionsChange?: (patch: Partial<ZiWeiSchoolOptions>) => void;
}

export function useZiWeiStudioEngine({
  chart,
  result,
  zeriMode,
  onSchoolOptionsChange,
}: UseZiWeiStudioEngineArgs) {
  const r: ZiWeiResultEnvelope = asResultEnvelope(result || chart?.result);
  const backendHouseCount = Array.isArray(r.chart?.houses)
    ? r.chart.houses.length
    : Array.isArray(r.houses)
      ? r.houses.length
      : 0;

  const [initialSchool] = useState(() => restoreZiWeiSchoolOptions(chart?.params));
  const [schoolOptions, setSchoolOptions] = useState<ZiWeiSchoolOptions>(initialSchool.options);
  const [schoolOptionsNotice] = useState<string | null>(initialSchool.notice);
  const [schoolOptionsTouched, setSchoolOptionsTouched] = useState(false);

  useEffect(() => {
    if (zeriMode) setSchoolOptions(restoreZiWeiSchoolOptions(chart?.params).options);
  }, [zeriMode, chart?.params?.options]);

  const {
    timeAlg: optTimeAlg,
    lateZi: optLateZi,
    leapMonth: optLeapMonth,
    yearBoundary: optYearBoundary,
    tianmaBasis: optTianmaBasis,
    chartType: optChartType,
  } = schoolOptions;

  const engineOptions = useMemo<ZiWeiEngineOptions>(() => {
    try {
      return readZiWeiEngineOptions({ options: schoolOptions });
    } catch {
      return { ...DEFAULT_ZIWEI_ENGINE_OPTIONS };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [optTimeAlg, optLateZi, optLeapMonth, optYearBoundary, optTianmaBasis, optChartType]);

  const extraRead = useMemo(() => {
    try {
      return {
        extras: readZiWeiExtraOptions({ options: schoolOptions }),
        error: null as string | null,
      };
    } catch (error) {
      return {
        extras: {} as Record<string, unknown>,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }, [schoolOptions]);

  const localEngine = useMemo<{ result: ZiWeiResultEnvelope | null; error: string | null }>(() => {
    if (zeriMode) return { result: null, error: null };
    const { extras, error: extraError } = extraRead;
    if (extraError) return { result: null, error: extraError };
    const needsVerbatim = ziweiExtraNeedsLocalEngine(extras);
    if (!needsVerbatim && !ziweiNeedsLocalEngine(engineOptions)) {
      return { result: null, error: null };
    }
    if (backendHouseCount === 0 && !schoolOptionsTouched) {
      return { result: null, error: null };
    }
    try {
      const params = { ...(chart?.params || {}), options: schoolOptions };
      const computed = needsVerbatim
        ? calculateZiweiViaVerbatimEngine(params)
        : calculateZiweiFull({ ...(chart?.params || {}), options: engineOptions });
      return { result: asResultEnvelope(computed), error: null };
    } catch (error) {
      return {
        result: null,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }, [engineOptions, chart?.params, backendHouseCount, schoolOptionsTouched, schoolOptions, extraRead, zeriMode]);

  const localEngineActive = Boolean(localEngine.result);
  const effectiveResult: ZiWeiResultEnvelope = localEngine.result || r;
  const chartResultEnv = asResultEnvelope(chart?.result);
  const ziweiChart: ZiWeiChartLike =
    effectiveResult.chart ||
    effectiveResult.ziwei ||
    chartResultEnv.chart ||
    chartResultEnv.ziwei ||
    {};

  const [dualView, setDualView] = useState<"day" | "next">("day");
  const dualAlt: ZiWeiChartLike | null = localEngineActive
    ? ziweiChart.dualAlt || null
    : ziweiChart.dualAlt || r.dualAlt || null;

  const activeChart = useMemo<ZiWeiChartLike>(() => {
    const base = dualView === "next" && dualAlt ? dualAlt : ziweiChart;
    return buildActiveChartWithFourPillars(base);
  }, [dualView, dualAlt, ziweiChart]);

  const rawHouses = activeChart.houses || r.houses || [];
  const normalizedHouses = useMemo<ZiWeiHouseData[]>(
    () => normalizeZiWeiHouses(rawHouses),
    [rawHouses],
  );
  const houseByZi = useMemo(() => buildHouseByZiMap(normalizedHouses), [normalizedHouses]);

  // 显示层自定义表（四化 / 亮度）
  const [sihuaCustomState, setSihuaCustomState] = useState(() => loadSihuaCustomFromStorage());
  const [brightnessCustomState, setBrightnessCustomState] = useState(() =>
    loadBrightnessCustomFromStorage(),
  );

  const updateSchoolOptions = (patch: Partial<ZiWeiSchoolOptions>) => {
    setSchoolOptions((prev) => ({ ...prev, ...patch }));
    onSchoolOptionsChange?.(patch);
    setSchoolOptionsTouched(true);
  };

  const handleSaveCustomSihua = (table: SiHuaTable): boolean => {
    const persisted = saveSihuaCustomToStorage(table);
    setSihuaCustomState({ table, invalid: false, repaired: false, present: true });
    return persisted;
  };
  const handleSaveCustomBrightness = (table: StarLightTable): boolean => {
    const persisted = saveBrightnessCustomToStorage(table);
    setBrightnessCustomState({ table, invalid: false, repaired: false, present: true });
    return persisted;
  };

  const customSihuaNotice = sihuaCustomState.invalid
    ? "本地自定义四化表数据损坏，已回退通用飞星派表；请重新打开「自定义」编辑并保存。"
    : sihuaCustomState.repaired
      ? "本地自定义四化表不完整，缺失或非法的天干已按通用表补全。"
      : null;
  const customBrightnessNotice = brightnessCustomState.invalid
    ? "本地自定义亮度表数据损坏，已回退内置庙旺表；请重新打开「自定义」编辑并保存。"
    : brightnessCustomState.repaired
      ? "本地自定义亮度表含非法格，已丢弃非法格并使用其余有效项。"
      : null;

  const isCustomBrightness = schoolOptions.brightnessSource === "custom";
  const brightnessTable = isCustomBrightness
    ? null
    : STAR_LIGHT_SOURCES[schoolOptions.brightnessSource] || null;
  const resolveStarLight = useCallback(
    (starName: string, branch: string, current?: string) => {
      if (isCustomBrightness) {
        const customValue = brightnessCustomState.table?.[starName]?.[branch];
        if (customValue != null) return customValue;
        return STAR_LIGHT_BASE?.[starName]?.[branch] ?? current;
      }
      return brightnessTable?.[starName]?.[branch] ?? current;
    },
    [isCustomBrightness, brightnessTable, brightnessCustomState.table],
  );

  const chartStarsForCustom = useMemo<ChartStarRef[]>(
    () => collectChartStarsForCustom(normalizedHouses),
    [normalizedHouses],
  );

  const displayHouses = useMemo<ZiWeiHouseData[]>(() => {
    if (!isCustomBrightness && !brightnessTable) return normalizedHouses;
    return applyBrightnessOverrides(normalizedHouses, resolveStarLight);
  }, [normalizedHouses, isCustomBrightness, brightnessTable, resolveStarLight]);

  const displayHouseByZi = useMemo(() => buildHouseByZiMap(displayHouses), [displayHouses]);
  const chartWithDisplayHouses = useMemo(
    () => toZiWeiChartData(activeChart, displayHouses),
    [activeChart, displayHouses],
  );

  const birthYearGan = useMemo(() => resolveBirthYearGan(activeChart), [activeChart]);
  const activeSiHuaMap: SiHuaTable = useMemo(() => {
    if (schoolOptions.sihuaSchool === "custom") {
      return sihuaCustomState.table || SI_HUA_MAP;
    }
    return siHuaTableFor(schoolOptions.sihuaSchool);
  }, [schoolOptions.sihuaSchool, sihuaCustomState.table]);
  const birthSiHua = useMemo(
    () => activeSiHuaMap[birthYearGan] || activeSiHuaMap["甲"] || SI_HUA_MAP["甲"],
    [activeSiHuaMap, birthYearGan],
  );

  const getStarHuaBadges = (starName: string, houseGanzi: string) => {
    const badges: { type: string; isSelf?: boolean }[] = [];
    const sidx = birthSiHua.indexOf(starName);
    if (sidx >= 0) badges.push({ type: SI_HUA_NAMES[sidx], isSelf: false });
    const houseGan = houseGanzi?.charAt(0);
    if (houseGan && activeSiHuaMap[houseGan]) {
      const hidx = activeSiHuaMap[houseGan].indexOf(starName);
      if (hidx >= 0) badges.push({ type: SI_HUA_NAMES[hidx], isSelf: true });
    }
    return badges;
  };

  const dayStem = useMemo(() => resolveDayStem(activeChart), [activeChart]);
  const daySiHua = useMemo(
    () => (dayStem && activeSiHuaMap[dayStem] ? activeSiHuaMap[dayStem] : null),
    [activeSiHuaMap, dayStem],
  );
  const getDayHuaBadge = (starName: string): string | null => {
    if (!daySiHua) return null;
    const idx = daySiHua.indexOf(starName);
    return idx >= 0 ? SI_HUA_NAMES[idx] : null;
  };

  const limitsList = useMemo(() => buildLimitsList(normalizedHouses), [normalizedHouses]);
  const detectedPatternsList = useMemo(
    () => resolveDetectedPatterns(activeChart, normalizedHouses),
    [activeChart, normalizedHouses],
  );

  const genderFlags = useMemo(
    () => resolveGenderFlags(activeChart, chart?.params?.gender),
    [activeChart, chart?.params?.gender],
  );
  const genderLabel = `${genderFlags.isFemale ? "坤造" : "乾造"} · ${genderFlags.isYang ? "阳" : "阴"}${genderFlags.isFemale ? "女" : "男"}`;
  const lunarStr = useMemo(() => formatLunarSummary(activeChart), [activeChart]);
  const ju = activeChart.wuxingJuText || "";
  const shortGenderJu = `${genderFlags.isYang ? "阳" : "阴"}${genderFlags.isFemale ? "女" : "男"}${ju ? ` ${ju}` : ""}`;
  const backendHouseSummary = Number.isInteger(Number(activeChart.lifeHouseIndex))
    ? `${displayHouses[Number(activeChart.lifeHouseIndex)]?.name || "暂无数据"} / ${
        displayHouses[Number(activeChart.bodyHouseIndex)]?.name || "暂无数据"
      }`
    : null;

  // ── AI 挂载快照（键 `ziwei`）：逐字版优先，不可用时回退字段对齐版（首帧绘制后空闲执行） ──
  useEffect(() => {
    if (normalizedHouses.length === 0) return;
    return scheduleDeferredSideEffect(() => {
      try {
        const paramsRec = asRecord(chart?.params);
        const verbatimParams = {
          date: chart?.params?.date,
          time: chart?.params?.time,
          zone: chart?.params?.zone,
          lon: paramsRec?.lon ?? paramsRec?.longitude,
          lat: paramsRec?.lat ?? paramsRec?.latitude,
          gender: chart?.params?.gender,
          timeAlg: localEngineActive ? engineOptions.timeAlg : (paramsRec?.timeAlg ?? 1),
          lateZi: engineOptions.lateZi,
          leapMonth: engineOptions.leapMonth,
          yearBoundary: engineOptions.yearBoundary,
          tianmaBasis: engineOptions.tianmaBasis,
          chartType: engineOptions.chartType,
          localEngine: localEngineActive,
        };
        const verbatimInput = {
          chart: { ...activeChart, houses: rawHouses },
          houses: rawHouses,
          patterns: effectiveResult.patterns ?? activeChart.patterns,
        };
        const verbatimText = buildZiWeiVerbatimGuarded(verbatimParams, verbatimInput);
        if (verbatimText) {
          saveTechniqueSnapshot("ziwei", verbatimText, {
            tab: "ziwei",
            builder: "ziweiVerbatim",
            verbatim: true,
            source: "ai/original/eastern/ziweiSnapshot",
          });
          return;
        }
        const fallbackText = buildZiWeiFieldAlignedGuarded({
          ...verbatimInput,
          lifePalace: effectiveResult.lifePalace,
          bodyPalace: effectiveResult.bodyPalace,
          dayMaster: effectiveResult.dayMaster,
          lifeLord: effectiveResult.lifeLord,
          bodyLord: effectiveResult.bodyLord,
        });
        if (!fallbackText) return;
        saveTechniqueSnapshot("ziwei", fallbackText, {
          tab: "ziwei",
          builder: "ziweiFieldAligned",
          verbatim: false,
          fallbackReason: "verbatim-unavailable",
          source: "ai/original/eastern/ziweiFieldAligned",
        });
      } catch {
        /* 快照失败不影响盘面；绝不写入占位内容 */
      }
    });
  }, [activeChart, rawHouses, effectiveResult, engineOptions, localEngineActive, chart?.params, normalizedHouses.length]);

  // AI 快照注册（ziwei.chart，按需懒生成，避免首帧同步拼装）
  useEffect(() => {
    if (normalizedHouses.length === 0) return;
    return registerAiSnapshot("ziwei.chart", () => ({
      id: "ziwei.chart",
      title: "紫微斗数十二宫",
      text: buildZiWeiAiSnapshotText({
        chartName: chart?.name,
        activeChart,
        normalizedHouses,
        lunarStr,
        genderLabel,
        birthYearGan,
        birthSiHua,
        detectedPatternsList,
      }),
    }));
  }, [normalizedHouses, activeChart, birthYearGan, birthSiHua, detectedPatternsList, chart?.name, lunarStr, genderLabel]);

  return {
    schoolOptions,
    schoolOptionsNotice,
    updateSchoolOptions,
    engineOptions,
    extraRead,
    localEngineActive,
    localEngineError: localEngine.error,
    dualView,
    setDualView,
    dualAlt,
    activeChart,
    normalizedHouses,
    houseByZi,
    sihuaCustomState,
    brightnessCustomState,
    handleSaveCustomSihua,
    handleSaveCustomBrightness,
    customSihuaNotice,
    customBrightnessNotice,
    resolveStarLight,
    chartStarsForCustom,
    displayHouses,
    displayHouseByZi,
    chartWithDisplayHouses,
    birthYearGan,
    activeSiHuaMap,
    getStarHuaBadges,
    getDayHuaBadge,
    limitsList,
    detectedPatternsList,
    shortGenderJu,
    backendHouseSummary,
  };
}
