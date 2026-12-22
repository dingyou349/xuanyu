import type React from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { readShuSuanPageSettings, writeShuSuanPageSettings } from "./shusuanPageSettings";
import {
  SCHOOL_NAV,
  asRecord,
  type ShuSuanBoardProps,
  type ShuSuanInfoTab,
  type ShuSuanSchool,
} from "./shusuanConstants";
import { dadingSettingsError } from "./DadingZhengchuanWorkbench";
import { dadingDeathMonth } from "../../platform/shusuan/zhengchuanDading.js";
import { tiebanKeIndex, tiebanMainOptions } from "./TiebanOptions";
import { buildTiebanFramework, buildTiebanFrameworkSnapshot } from "../../platform/shusuan/tiebanFramework.js";
import { nanjiBirthAnchors, nanjiSettingsError } from "./NanjiOptions";
import { chunziBirthAnchors, chunziSettingsError } from "./ChunziOptions";
import type { DivinationMoment } from "../shared/DivinationTimeField";
import { readShuSuanSchoolModels, useShuSuanSchoolModelsVersion } from "./snapshotModels";
import { invalidateTechniqueSnapshot } from "../../ai/techniqueSnapshots";
import { validHeluoHuangdiOffset } from "../../ai/heluoMountNative";
import { shusuanReferenceTabs } from "./shusuanReferenceTabs";
import { buildShuSuanPlainModel, type ShuSuanLivePlainSummary } from "./shusuanPlainInsights";
import {
  SCHOOL_UNAVAILABLE_REASON,
  buildShuSuanSnapshotModels,
  coerceNativeGanzhi,
  coerceShuSuanGender,
  resolveQuickDockTabs,
  resolveTiebanPillarState,
  resolveZhengchuanDefaultTab,
} from "./shusuanBoardHelpers";
import { saveShusuanBSnapshot, zhengchuanSnapshotFromSchools } from "../../ai/original/shusuan/adapters-b";
import { parseCivilInputDate } from "../../platform/calendar/civilCalendar";
import {
  deriveShuSuanLocalCalendar,
  isCompletePillarSet,
  type ShuSuanFourPillars,
} from "./shusuanLocalCalendar";
import { heluoInputOptions, useShuSuanSchoolOptions } from "./useShuSuanSchoolOptions";

export function useShuSuanBoardState({
  chart,
  variant,
  resultViewIdentity,
  onRecalculate,
  onSelectSchool,
  onWorkspaceOptionsChange,
  calculating = false,
}: ShuSuanBoardProps) {
  const [liveSummary, setLiveSummary] = useState<ShuSuanLivePlainSummary | null>(null);
  const r = asRecord(chart.result);
  const params = asRecord(chart.params);

  const defaultSchool = useMemo<ShuSuanSchool>(() => {
    const k = String(variant || chart.kind || "").toLowerCase();
    if (k === "shusuan") return "shaozi";
    if (k === "zhengguan") return "zhengchuan";
    const match = SCHOOL_NAV.find((s) => s.kindKey === k || s.id === k);
    return match ? match.id : "shaozi";
  }, [chart.kind, variant]);

  const [activeSchool, setActiveSchool] = useState<ShuSuanSchool>(defaultSchool);
  const [pendingSchool, setPendingSchool] = useState<ShuSuanSchool | null>(null);
  const [transitionDir, setTransitionDir] = useState<1 | -1>(1);
  const [activeTab, setActiveTab] = useState<ShuSuanInfoTab>("overview");
  const [refreshSchool, setRefreshSchool] = useState<ShuSuanSchool | null>(null);
  const prevCalcRef = useRef(calculating);

  useEffect(() => {
    setActiveSchool((prev) => {
      if (prev !== defaultSchool) {
        const prevIdx = SCHOOL_NAV.findIndex((s) => s.id === (prev === "zhengguan" ? "zhengchuan" : prev));
        const nextIdx = SCHOOL_NAV.findIndex((s) => s.id === (defaultSchool === "zhengguan" ? "zhengchuan" : defaultSchool));
        if (prevIdx >= 0 && nextIdx >= 0 && prevIdx !== nextIdx) setTransitionDir(nextIdx > prevIdx ? 1 : -1);
      }
      return defaultSchool;
    });
    setPendingSchool(null);
    setActiveTab(defaultSchool === "zhengchuan" ? "benming" : "overview");
  }, [defaultSchool]);

  useEffect(() => {
    if (prevCalcRef.current && !calculating) setPendingSchool(null);
    prevCalcRef.current = calculating;
  }, [calculating]);

  const [dateStr, setDateStr] = useState<string>(() => String(params.date || r.dateStr || ""));
  const [timeStr, setTimeStr] = useState<string>(() => String(params.time || r.timeStr || ""));
  const [zone, setZone] = useState<string>(() => String(params.zone || "+08:00"));
  const [gender, setGender] = useState<"male" | "female">(() => coerceShuSuanGender(params.gender ?? r.gender));

  useEffect(() => {
    setDateStr(String(params.date || r.dateStr || ""));
    setTimeStr(String(params.time || r.timeStr || ""));
    setZone(String(params.zone || "+08:00"));
    setGender(coerceShuSuanGender(params.gender ?? r.gender));
  }, [params.date, params.time, params.zone, params.gender, r.dateStr, r.timeStr, r.gender]);

  const handleSelectSchool = useCallback(
    (sch: ShuSuanSchool) => {
      const canonicalNext = sch === "zhengguan" ? "zhengchuan" : sch;
      const canonicalPrev = activeSchool === "zhengguan" ? "zhengchuan" : activeSchool;
      const prevIdx = SCHOOL_NAV.findIndex((s) => s.id === canonicalPrev);
      const nextIdx = SCHOOL_NAV.findIndex((s) => s.id === canonicalNext);
      if (prevIdx >= 0 && nextIdx >= 0 && prevIdx !== nextIdx) {
        setTransitionDir(nextIdx > prevIdx ? 1 : -1);
      }
      const needsAsyncHostFetch =
        Boolean(onRecalculate) &&
        canonicalNext !== defaultSchool &&
        canonicalNext !== "zhengchuan" &&
        canonicalNext !== "heluo" &&
        !r[canonicalNext];
      setPendingSchool(needsAsyncHostFetch ? canonicalNext : null);
      setActiveSchool(sch);
      setActiveTab("overview");
      if (onSelectSchool) onSelectSchool(sch);
    },
    [activeSchool, defaultSchool, onRecalculate, onSelectSchool, r],
  );

  const isSwitchingSchool = Boolean(
    pendingSchool &&
      activeSchool === pendingSchool &&
      defaultSchool !== activeSchool &&
      (calculating || Boolean(onRecalculate)),
  );
  const renderedSchool: ShuSuanSchool = isSwitchingSchool ? defaultSchool : activeSchool;

  const sourceOptions = asRecord(params.options);
  const pagePreferences = readShuSuanPageSettings();
  const referenceTabs = shusuanReferenceTabs(activeSchool, chart)?.tabs;
  useEffect(() => {
    if (referenceTabs && !referenceTabs.some((tab) => tab.key === activeTab)) setActiveTab("overview");
  }, [activeTab, referenceTabs]);

  const opts = useShuSuanSchoolOptions({
    chart, r, params, sourceOptions, pagePreferences, resultViewIdentity,
    dateStr, timeStr, gender, onWorkspaceOptionsChange,
  });
  const {
    beijiSettings, setBeijiSettings, nanjiSettings, setNanjiSettings, nanjiError, setNanjiError,
    chunziSettings, setChunziSettings, chunziError, setChunziError, ke, setKe, useKey, setUseKey,
    pillarOverride, setPillarOverride, overridePillars, setOverridePillars,
    tiebanMethod, setTiebanMethod, tiebanMainSettings, setTiebanMainSettings, tiebanError, setTiebanError,
    tiebanSchool, setTiebanSchool, tiebanKeSystem, setTiebanKeSystem, tiebanTwinFen, setTiebanTwinFen,
    tiebanGuofang, setTiebanGuofang,
    fendjingManual, setFendjingManual, fendjingYearStem, setFendjingYearStem, fendjingHourStem, setFendjingHourStem,
    canpingMethod, setCanpingMethod, canpingDayun, setCanpingDayun,
    heluoZiShu, setHeluoZiShu, heluoSettings, setHeluoSettings, heluoAdvanced, setHeluoAdvanced, publishHeluoOptions,
    zhengchuanSchool, setZhengchuanSchool, zhengchuanAskGz, setZhengchuanAskGz,
    zhengchuanFatherAge, setZhengchuanFatherAge, zhengchuanMotherAge, setZhengchuanMotherAge,
    zhengchuanYuan, setZhengchuanYuan, liuqinHour, setLiuqinHour, liuqinEnv, setLiuqinEnv,
    xinyiSettings, setXinyiSettings, dadingSettings, setDadingSettings,
  } = opts;

  const nativeCanping = chart.kind === "canping" && r.benming && r.fourPillars && Array.isArray(r.dayun) ? r : null;
  const nativePillars = asRecord(r.nativePillars);
  const resultFourPillars = asRecord(r.fourPillars);
  const civilTimeKey = (value: string) => (/^\d{2}:\d{2}$/.test(value) ? `${value}:00` : value);
  const sameResultBirth = dateStr === String(params.date || r.dateStr || "")
    && civilTimeKey(timeStr) === civilTimeKey(String(params.time || r.timeStr || ""))
    && zone === String(params.zone || "+08:00")
    && gender === coerceShuSuanGender(params.gender ?? r.gender);
  const resultPillarMap: Record<string, unknown> = sameResultBirth && Array.isArray(r.pillars)
    ? Object.fromEntries(r.pillars.map((item) => { const rec = asRecord(item); return [String(rec.key ?? ""), rec.ganzhi]; }))
    : {};

  const localCalendar = useMemo(() => deriveShuSuanLocalCalendar({
    ...params, date: dateStr, time: timeStr, zone,
  }), [
    dateStr, timeStr, zone, params.date, params.time, params.zone,
    params.lon, params.longitude, params.gpsLon,
    params.lat, params.latitude, params.gpsLat,
    params.timeAlg, params.after23NewDay, params.lateZiHourUseNextDay,
    params.southMonth, params.gender,
  ]);
  const hasDadingDeathMonth = useMemo(() => localCalendar.complete && !dadingSettingsError(dadingSettings, dateStr)
    && Boolean(dadingDeathMonth(localCalendar.pillars.month, localCalendar.pillars.year[0])?.hit),
  [dateStr, localCalendar, dadingSettings]);

  const nativeDisplayPillars: ShuSuanFourPillars = {
    year: sameResultBirth ? coerceNativeGanzhi(resultPillarMap.year) || coerceNativeGanzhi(nativePillars.year) || coerceNativeGanzhi(resultFourPillars.yearGz) : "",
    month: sameResultBirth ? coerceNativeGanzhi(resultPillarMap.month) || coerceNativeGanzhi(nativePillars.month) || coerceNativeGanzhi(resultFourPillars.monthGz) : "",
    day: sameResultBirth ? coerceNativeGanzhi(resultPillarMap.day) || coerceNativeGanzhi(nativePillars.day) || coerceNativeGanzhi(resultFourPillars.dayGz) : "",
    hour: sameResultBirth ? coerceNativeGanzhi(resultPillarMap.hour) || coerceNativeGanzhi(nativePillars.hour) || coerceNativeGanzhi(resultFourPillars.hourGz) : "",
  };
  const nativeDisplayComplete = isCompletePillarSet(nativeDisplayPillars);
  const localPillarsComplete = isCompletePillarSet(localCalendar.pillars);
  const tiebanAutoSource: "native" | "local" | "none" = nativeDisplayComplete ? "native" : localPillarsComplete ? "local" : "none";
  const tiebanAutoPillars: ShuSuanFourPillars = tiebanAutoSource === "native"
    ? nativeDisplayPillars
    : tiebanAutoSource === "local" ? localCalendar.pillars : { year: "", month: "", day: "", hour: "" };
  const localZoneNote = tiebanAutoSource === "local" && localCalendar.zoneDefaulted ? "；时区缺省按默认 +08:00" : "";
  const autoPillarSourceLabel = tiebanAutoSource === "native"
    ? "四柱历法排定"
    : tiebanAutoSource === "local"
      ? `八字历法换算${localZoneNote ? `（${localZoneNote.replace(/^；/, "")}）` : ""}`
      : "暂无数据（四柱缺失）";

  const verifiedSchool = activeSchool === "canping" && nativeCanping !== null;
  const schoolModelsVersion = useShuSuanSchoolModelsVersion();
  useEffect(() => {
    if (activeSchool !== "zhengchuan" || ["tieban", "shaozi", "dading", "liuqin", "xinyi"].includes(zhengchuanSchool)) return;
    const allModels = readShuSuanSchoolModels();
    const models = { [zhengchuanSchool]: allModels[zhengchuanSchool] };
    const summary = buildShuSuanSnapshotModels({ canping: nativeCanping, schools: models });
    if (!summary.zhengchuan) return;
    const text = zhengchuanSnapshotFromSchools(models);
    if (text) {
      saveShusuanBSnapshot("zhengchuan", text, {
        tab: "zhengchuan", school: summary.zhengchuan.school, builder: "buildZhengChuanSnapshotText",
      });
    }
  }, [nativeCanping, schoolModelsVersion, activeSchool, zhengchuanSchool]);

  const { tiebanPillars, tiebanPillarSourceLabel, pillarOverrideError, tiebanOverrides } = resolveTiebanPillarState({
    tiebanAutoPillars, autoPillarSourceLabel, pillarOverride, overridePillars,
  });
  const tiebanKeKey = tiebanKeSystem === "十二刻斗宫" ? "dou12" : tiebanKeSystem === "明百刻" ? "ming100" : "qing8";
  const tiebanBirthYear = parseCivilInputDate(dateStr)?.year;
  const tiebanFrameworkOptions = {
    school: tiebanSchool.includes("北") ? ("north" as const) : ("south" as const),
    keSystem: tiebanKeKey, ke: tiebanKeIndex(ke), gender, birthYear: tiebanBirthYear,
  };
  const tiebanFrameworkSnapshot = tiebanPillars
    ? buildTiebanFrameworkSnapshot(buildTiebanFramework(tiebanPillars, tiebanFrameworkOptions))
      + (tiebanTwinFen !== "不分" ? `\n双胞胎：${tiebanTwinFen}` : "")
      + (tiebanGuofang ? "\n过房对条" : "")
    : "";
  const currentZhengchuanOptions = {
    ...sourceOptions, zhengchuanSchool, zhengchuanAskGz, zhengchuanFatherAge, zhengchuanMotherAge, zhengchuanYuan,
    zhengchuanLiuqinHour: liuqinHour, zhengchuanLiuqinEnv: liuqinEnv,
    zhengchuanXinyiItem: xinyiSettings.item, zhengchuanXinyiSound: xinyiSettings.sound,
    zhengchuanXinyiKe: xinyiSettings.ke, zhengchuanXinyiGong: xinyiSettings.gong,
    zhengchuanXinyiZhi: xinyiSettings.xqZhi, zhengchuanXinyiYushu: xinyiSettings.xqYushu,
    zhengchuanDadingYear: dadingSettings.year, zhengchuanDadingAge: dadingSettings.age,
    zhengchuanDadingDayun: dadingSettings.dayun, zhengchuanDadingXiaoyun: dadingSettings.xiaoyun,
    zhengchuanDadingSuijun: dadingSettings.suijun,
  };
  const currentZhengchuanOptionsKey = JSON.stringify(currentZhengchuanOptions);
  useEffect(() => {
    if (activeSchool === "zhengchuan" && chart.kind === "zhengchuan" && sameResultBirth) {
      onWorkspaceOptionsChange?.(currentZhengchuanOptions);
    }
  }, [activeSchool, chart.kind, sameResultBirth, currentZhengchuanOptionsKey, onWorkspaceOptionsChange]);

  const submitCalculation = useCallback(() => {
    if (["shaozi", "tieban"].includes(activeSchool) && pillarOverrideError) return;
    if (activeSchool === "heluo" && !validHeluoHuangdiOffset(heluoSettings.huangdiOffset)) return;
    if (!onRecalculate) return;
    const error = activeSchool === "nanji" ? nanjiSettingsError(nanjiSettings) : "";
    setNanjiError(error);
    const cError = activeSchool === "chunzi" ? chunziSettingsError(chunziSettings) : "";
    setChunziError(cError);
    const mainOptions = tiebanMainOptions(tiebanMainSettings);
    setTiebanError(activeSchool === "tieban" ? mainOptions.error : "");
    if (error || cError || (activeSchool === "tieban" && mainOptions.error)) return;
    const nextOptions: Record<string, unknown> = { ...sourceOptions };
    if (["shaozi", "tieban"].includes(activeSchool)) {
      for (const key of ["yearGz", "monthGz", "dayGz", "hourGz"]) delete nextOptions[key];
      Object.assign(nextOptions, tiebanOverrides);
    }
    if (activeSchool === "tieban") {
      for (const key of Object.keys(tiebanMainSettings)) delete nextOptions[key];
      Object.assign(nextOptions, mainOptions.options, {
        method: tiebanMethod === "算盘打数" ? "suanpan" : "kunji",
        tiebanSchool: tiebanSchool.includes("北") ? "north" : "south",
        tiebanKeSystem: tiebanKeKey,
        tiebanKe: tiebanKeIndex(ke),
        tiebanTwinFen: ({ "上分": "shang", "中分": "zhong", "下分": "xia" } as Record<string, string>)[tiebanTwinFen] || "off",
        tiebanGuofang,
      });
    }
    if (activeSchool === "nanji") {
      for (const key of Object.keys(nextOptions)) if (key.startsWith("nanji")) delete nextOptions[key];
      const manualDraft = { ...nanjiSettings, nanjiMode: "manual" };
      const fields = nanjiSettingsError(manualDraft) ? { ...nanjiSettings, ...nanjiBirthAnchors(dateStr, timeStr) } : nanjiSettings;
      for (const [key, value] of Object.entries(fields)) if (value !== "") nextOptions[key] = value;
    }
    if (activeSchool === "chunzi") {
      for (const key of Object.keys(nextOptions)) if (key.startsWith("chunzi")) delete nextOptions[key];
      const manualDraft = { ...chunziSettings, chunziLunarMode: "manual" };
      const fields = chunziSettingsError(manualDraft) ? { ...chunziSettings, ...chunziBirthAnchors(dateStr) } : chunziSettings;
      for (const [key, value] of Object.entries(fields)) if (value !== "") nextOptions[key] = value;
    }
    if (activeSchool === "beiji") {
      for (const key of Object.keys(nextOptions)) if (key.startsWith("beiji")) delete nextOptions[key];
      for (const [key, value] of Object.entries(beijiSettings)) { if (value !== "") nextOptions[key] = value; }
    }
    if (activeSchool === "zhengchuan") Object.assign(nextOptions, currentZhengchuanOptions);
    if (activeSchool === "heluo") Object.assign(nextOptions, heluoSettings, { ziShuMode: heluoZiShu }, heluoInputOptions(heluoAdvanced));
    invalidateTechniqueSnapshot(activeSchool);
    onRecalculate({
      date: dateStr, time: timeStr, zone, gender, ke, useKey,
      options: {
        ...nextOptions,
        ...(activeSchool === "shaozi" ? { ke, useKey } : {}),
        ...(activeSchool === "fendjing" ? { stemOverride: fendjingManual, yearStem: fendjingYearStem, hourStem: fendjingHourStem } : {}),
        ...(activeSchool === "canping" ? { canpingMethod, dayunRule: canpingDayun } : {}),
      },
      canpingMethod, dayunRule: canpingDayun, technique: activeSchool,
    });
  }, [
    onRecalculate, dateStr, timeStr, zone, gender, ke, useKey, activeSchool, canpingMethod, canpingDayun,
    sourceOptions, pillarOverride, pillarOverrideError, overridePillars, tiebanMainSettings, tiebanMethod, tiebanSchool,
    tiebanKeSystem, tiebanTwinFen, tiebanGuofang, fendjingManual, fendjingYearStem, fendjingHourStem,
    nanjiSettings, chunziSettings, beijiSettings, heluoSettings, heluoZiShu, heluoAdvanced, currentZhengchuanOptions,
  ]);

  useEffect(() => {
    if (refreshSchool === null) return;
    setRefreshSchool(null);
    if (refreshSchool === activeSchool) submitCalculation();
  }, [refreshSchool, activeSchool, submitCalculation]);

  const refresh = () => setRefreshSchool(activeSchool);
  const refreshOption = <T,>(setValue: React.Dispatch<React.SetStateAction<T>>) =>
    (value: React.SetStateAction<T>) => { setValue(value); refresh(); };
  const changeMoment = (moment: DivinationMoment) => {
    setZone(moment.zone);
    if (activeSchool === "nanji" && (dateStr !== moment.date || timeStr !== moment.time)) {
      const { nanjiLunarYear, ...anchors } = nanjiBirthAnchors(moment.date, moment.time);
      setNanjiSettings((current) => ({ ...current, ...anchors, ...(dateStr !== moment.date ? { nanjiLunarYear } : {}) }));
    }
    if (activeSchool === "chunzi" && dateStr !== moment.date) {
      setChunziSettings((current) => ({ ...current, ...chunziBirthAnchors(moment.date) }));
    }
    refresh();
  };

  const hasInspector = ["shaozi", "tieban", "fendjing", "beiji", "nanji", "chunzi", "heluo"].includes(activeSchool)
    || (activeSchool === "canping" && verifiedSchool)
    || (activeSchool === "zhengchuan" && ["tieban", "shaozi", "dading", "liuqin", "xinyi"].includes(zhengchuanSchool));

  const stageControls = useMemo(
    () => ({
      ke,
      onChangeKe: (nextKe: string) => { setKe(nextKe); setRefreshSchool(activeSchool); },
      calculating,
      beijiKeMode: beijiSettings.beijiKeMode,
      beijiKe: beijiSettings.beijiKe,
      onChangeBeijiKe: (nextKe: number) => {
        setBeijiSettings((prev) => ({ ...prev, beijiKeMode: "manual", beijiKe: nextKe }));
        setRefreshSchool(activeSchool);
      },
      chunziKeMode: chunziSettings.chunziKeMode,
      chunziKe: chunziSettings.chunziKe,
      onChangeChunziKe: (nextKe: number) => {
        setChunziSettings((prev) => ({ ...prev, chunziKeMode: "manual", chunziKe: nextKe }));
        setRefreshSchool(activeSchool);
      },
      fendjingManual, fendjingYearStem, fendjingHourStem,
      onChangeFendjingStems: (patch: { manual?: boolean; yearStem?: string; hourStem?: string }) => {
        if (patch.manual !== undefined) setFendjingManual(patch.manual);
        if (patch.yearStem !== undefined) setFendjingYearStem(patch.yearStem);
        if (patch.hourStem !== undefined) setFendjingHourStem(patch.hourStem);
        setRefreshSchool(activeSchool);
      },
      xinyiKe: xinyiSettings.ke,
      xinyiGong: xinyiSettings.gong,
      onChangeXinyiQuick: (patch: { ke?: string; gong?: string }) => {
        setXinyiSettings((prev) => ({
          ...prev, ...(patch.ke !== undefined ? { ke: patch.ke } : {}), ...(patch.gong !== undefined ? { gong: patch.gong } : {}),
        }));
      },
    }),
    [ke, activeSchool, calculating, beijiSettings.beijiKeMode, beijiSettings.beijiKe, chunziSettings.chunziKeMode, chunziSettings.chunziKe, fendjingManual, fendjingYearStem, fendjingHourStem, xinyiSettings.ke, xinyiSettings.gong],
  );

  const handleSelectZhengchuanSchool = useCallback((school: string) => {
    const subOrder = ["tieban", "shaozi", "dading", "liuqin", "xinyi"];
    const prevIdx = subOrder.indexOf(zhengchuanSchool);
    const nextIdx = subOrder.indexOf(school);
    if (prevIdx >= 0 && nextIdx >= 0 && prevIdx !== nextIdx) {
      setTransitionDir(nextIdx > prevIdx ? 1 : -1);
    }
    writeShuSuanPageSettings({ zhengchuanSchool: school });
    invalidateTechniqueSnapshot("zhengchuan");
    setActiveTab(resolveZhengchuanDefaultTab(school));
    setZhengchuanSchool(school);
  }, [zhengchuanSchool]);

  const reportLiveSummary = useCallback((next: ShuSuanLivePlainSummary | null) => {
    setLiveSummary((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
  }, []);

  const hasRealNativeResult = Boolean(
    verifiedSchool || r[renderedSchool]
      || (renderedSchool === "heluo" && Boolean(r.heluo || r.xianTianGua || (dateStr && timeStr && localCalendar.complete)))
      || (renderedSchool === "zhengchuan" && Boolean(dateStr && timeStr && localCalendar.complete)),
  );
  const displayPillars = hasRealNativeResult
    ? nativeDisplayComplete ? nativeDisplayPillars : localCalendar.complete ? localCalendar.pillars : undefined
    : undefined;
  const shusuanPlainModel = useMemo(
    () => buildShuSuanPlainModel({
      activeSchool: renderedSchool, zhengchuanSchool, pillars: displayPillars, gender, dateStr, timeStr,
      hasNativeData: hasRealNativeResult, unavailableReason: SCHOOL_UNAVAILABLE_REASON[renderedSchool]?.note,
      result: r, liveSummary,
    }),
    [renderedSchool, zhengchuanSchool, displayPillars, hasRealNativeResult, gender, dateStr, timeStr, r, liveSummary],
  );

  const quickDockTabs = resolveQuickDockTabs({
    referenceTabs, activeSchool, zhengchuanSchool, hasDadingDeathMonth, xinyiItem: xinyiSettings.item,
  });

  return {
    r, params, sourceOptions, activeSchool, renderedSchool, isSwitchingSchool, transitionDir, activeTab, setActiveTab,
    dateStr, setDateStr, timeStr, setTimeStr, zone, gender, setGender,
    handleSelectSchool, beijiSettings, setBeijiSettings, nanjiSettings, setNanjiSettings, nanjiError,
    chunziSettings, setChunziSettings, chunziError, ke, setKe, useKey, setUseKey,
    pillarOverride, setPillarOverride, overridePillars, setOverridePillars, pillarOverrideError,
    tiebanMethod, setTiebanMethod, tiebanMainSettings, setTiebanMainSettings, tiebanError,
    tiebanSchool, setTiebanSchool, tiebanKeSystem, setTiebanKeSystem, tiebanTwinFen, setTiebanTwinFen,
    tiebanGuofang, setTiebanGuofang, tiebanPillars, tiebanPillarSourceLabel, tiebanFrameworkOptions, tiebanFrameworkSnapshot,
    fendjingManual, setFendjingManual, fendjingYearStem, setFendjingYearStem, fendjingHourStem, setFendjingHourStem,
    canpingMethod, setCanpingMethod, canpingDayun, setCanpingDayun,
    heluoZiShu, setHeluoZiShu, heluoSettings, setHeluoSettings, setHeluoAdvanced, publishHeluoOptions,
    zhengchuanSchool, handleSelectZhengchuanSchool, zhengchuanAskGz, setZhengchuanAskGz,
    zhengchuanFatherAge, setZhengchuanFatherAge, zhengchuanMotherAge, setZhengchuanMotherAge,
    zhengchuanYuan, setZhengchuanYuan, liuqinHour, setLiuqinHour, liuqinEnv, setLiuqinEnv,
    xinyiSettings, setXinyiSettings, dadingSettings, setDadingSettings,
    nativeCanping, sameResultBirth, localCalendar, nativeDisplayPillars, nativeDisplayComplete,
    verifiedSchool, submitCalculation, refresh, refreshOption, changeMoment,
    hasInspector, stageControls, reportLiveSummary, displayPillars, shusuanPlainModel, quickDockTabs,
  };
}
