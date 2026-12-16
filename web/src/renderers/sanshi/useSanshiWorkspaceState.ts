import { useEffect, useMemo, useRef, useState } from "react";
import type { TimePlaceAction, TimePlaceValue } from "@/components/time/TimePlaceControls";
import {
  readSanshiWorkspace,
  sanshiCalculationOptions,
  sanshiStateCalculationKey,
  type SanshiReadingState,
} from "../../platform/sanshiCase";
import { qijuMethodOptionPatch, qijuMethodSelectValue } from "../../platform/qimen/DunJiaOptions.js";
import { TAIYI_SCHOOL_OPTIONS } from "../../platform/taiyi/taiyiSchool.js";
import { dayBoundaryToAfter23NewDay, lateZiHourModeToBit } from "../../platform/yizhangjing/dayBoundary.js";
import { GLOBAL_SETTINGS_EVENT, readGlobalSettings, type GlobalSettings } from "../../shell/globalSettings";
import type { DivinationMoment } from "../shared/DivinationTimeField";
import { chartZoneCurrentCivil } from "../shared/civilTime";
import { initialSanshiExtras } from "./SanShiOptions";
import type { SanshiSihuaSelection } from "./SanshiSihuaReading";
import {
  SANSHI_TAB_GROUPS,
  asSanshiSourceChart,
  decimalCoordinate,
  initialSanshiOptions,
  initialSanshiPalace,
  initialSanshiTab,
  type SanshiChartInput,
  type SanshiDeepTabKey,
  type SanshiPalace,
  type SanshiTabGroup,
} from "./sanshiTypes";

export interface UseSanshiWorkspaceStateArgs {
  chart?: SanshiChartInput;
  dateStr?: string;
  timeStr?: string;
  zone?: string;
  lon?: number | string;
  lat?: number | string;
  question?: string;
  onOptionsChange?(sourceChart: SanshiChartInput, options: Record<string, string | number | boolean>): void;
  onWorkspaceChange?(sourceChart: SanshiChartInput, params: Record<string, string | number>): void;
  onRecalculate?(params: Record<string, unknown>): void;
}

export function useSanshiWorkspaceState({
  chart,
  dateStr,
  timeStr,
  zone,
  lon,
  lat,
  question,
  onOptionsChange,
  onWorkspaceChange,
  onRecalculate,
}: UseSanshiWorkspaceStateArgs) {
  const sourceChart = asSanshiSourceChart(chart);
  const frozen = useMemo(() => readSanshiWorkspace(chart), [chart]);
  const damagedFrozen = sourceChart?.result?.schema === "sanshi-case-v1" && !frozen;
  const initial = useRef(initialSanshiOptions(chart));

  const [guireng, setGuireng] = useState(initial.current.values.guireng);
  const [sex, setSex] = useState(initial.current.values.sex);
  const [taiyiStyle, setTaiyiStyle] = useState(initial.current.values.taiyiStyle);
  const [taiyiAccum, setTaiyiAccum] = useState(initial.current.values.taiyiAccum);
  const [paiPanType, setPaiPanType] = useState(initial.current.values.paiPanType);
  const [school, setSchool] = useState(initial.current.values.school);
  const [qijuMethod, setQijuMethod] = useState(initial.current.values.qijuMethod);
  const [shuziReportNumber, setShuziReportNumber] = useState(initial.current.values.shuziReportNumber);
  const [yueJiangMethod, setYueJiangMethod] = useState(initial.current.values.yueJiangMethod);
  const [fenZhouYe, setFenZhouYe] = useState(initial.current.values.fenZhouYe);
  const [timeAlg, setTimeAlg] = useState(initial.current.values.timeAlg);
  const [taiyiTimeBasis, setTaiyiTimeBasis] = useState<"direct" | "trueSolar">(initial.current.values.taiyiTimeBasis);
  const [chartCategory, setChartCategory] = useState<"shi" | "ming">(initial.current.values.chartCategory);
  const [faRelatedPeople, setFaRelatedPeople] = useState(initial.current.values.faRelatedPeople);
  const [boundary, setBoundary] = useState(() => ({
    after23NewDay: initial.current.values.after23NewDay,
    lateZiHourUseNextDay: initial.current.values.lateZiHourUseNextDay,
  }));
  const boundaryOverrides = useRef(initial.current.overrides);
  const previousChart = useRef(chart);
  const sourceChanged = previousChart.current !== chart;

  useEffect(() => {
    const update = (event: Event) => {
      const global = (event as CustomEvent<GlobalSettings>).detail || readGlobalSettings();
      setBoundary((previous) => ({
        after23NewDay: boundaryOverrides.current.day ? previous.after23NewDay : dayBoundaryToAfter23NewDay(global.dayBoundary),
        lateZiHourUseNextDay: boundaryOverrides.current.hour ? previous.lateZiHourUseNextDay : lateZiHourModeToBit(global.lateZiHourMode),
      }));
    };
    window.addEventListener(GLOBAL_SETTINGS_EVENT, update);
    return () => window.removeEventListener(GLOBAL_SETTINGS_EVENT, update);
  }, []);

  const [extras, setExtras] = useState(() => initialSanshiExtras(chart));
  const setExtra = (key: string, value: string | number | boolean) =>
    setExtras((previous) => ({ ...previous, [key]: value }));

  const applyQimenLinkedPatch = (key: "paiPanType" | "qijuMethod", nextValue: number | string) => {
    const patch = qijuMethodOptionPatch(key, nextValue, {
      paiPanType,
      school,
      qijuMethod,
      jiGongMode: String(extras.jiGongMode || "kun"),
      godsPreset: String(extras.godsPreset || "baihu_xuanwu"),
      anGanMode: String(extras.anGanMode || "off"),
    });
    if (patch.paiPanType !== undefined) setPaiPanType(Number(patch.paiPanType));
    if (patch.qijuMethod !== undefined) setQijuMethod(String(patch.qijuMethod));
    if (patch.school !== undefined) setSchool(String(patch.school));
    const extraKeys = ["jiGongMode", "godsPreset", "anGanMode"] as const;
    if (extraKeys.some((k) => patch[k] !== undefined)) {
      setExtras((prev) => {
        const next = { ...prev };
        for (const k of extraKeys) {
          if (patch[k] !== undefined) next[k] = patch[k];
        }
        return next;
      });
    }
  };
  const handlePaiPanTypeChange = (nextType: number) => {
    const nextQiju = qijuMethodSelectValue(nextType, qijuMethod);
    setPaiPanType(nextType);
    if (nextQiju !== qijuMethod) {
      applyQimenLinkedPatch("qijuMethod", nextQiju);
    } else {
      applyQimenLinkedPatch("paiPanType", nextType);
    }
  };
  const handleQijuMethodChange = (nextMethod: string) => applyQimenLinkedPatch("qijuMethod", nextMethod);

  const [questionText, setQuestionText] = useState<string>(question || "");
  const [deepTab, setDeepTab] = useState<SanshiDeepTabKey>(() => initialSanshiTab(chart));
  const [palace, setPalace] = useState<SanshiPalace>(() => initialSanshiPalace(chart));
  const [sihuaReading, setSihuaReading] = useState<{ key: string; selection: SanshiSihuaSelection } | null>(null);
  const lastTabByGroup = useRef<Partial<Record<SanshiTabGroup, SanshiDeepTabKey>>>({});
  const [moment, setMoment] = useState<DivinationMoment>({ date: dateStr || "", time: timeStr || "", zone: zone || "" });
  const [place, setPlace] = useState({ lon, lat, cityName: String(sourceChart?.params?.cityName || sourceChart?.params?.place || "") });
  const [timeError, setTimeError] = useState("");

  useEffect(() => {
    setMoment({ date: dateStr || "", time: timeStr || "", zone: zone || "" });
    setPlace({ lon, lat, cityName: String(sourceChart?.params?.cityName || sourceChart?.params?.place || "") });
    setQuestionText(question || "");
    setTimeError("");
  }, [chart, sourceChart, dateStr, timeStr, zone, lon, lat, question]);

  const calculationOptions = useMemo(
    () => ({
      ...sanshiCalculationOptions(sourceChart?.params?.options || {}),
      ...extras,
      guireng,
      sex,
      taiyiStyle,
      taiyiAccum,
      paiPanType,
      school,
      qijuMethod: qijuMethodSelectValue(paiPanType, qijuMethod),
      shuziReportNumber,
      yueJiangMethod,
      fenZhouYe,
      timeAlg,
      taiyiTimeBasis,
      chartCategory,
      faRelatedPeople,
      ...boundary,
      sanshiDayFollowsGlobal: !boundaryOverrides.current.day,
      sanshiLateZiFollowsGlobal: !boundaryOverrides.current.hour,
    }),
    [
      sourceChart,
      extras,
      guireng,
      sex,
      taiyiStyle,
      taiyiAccum,
      paiPanType,
      school,
      qijuMethod,
      shuziReportNumber,
      yueJiangMethod,
      fenZhouYe,
      timeAlg,
      taiyiTimeBasis,
      chartCategory,
      faRelatedPeople,
      boundary,
    ],
  );
  const readingKey = JSON.stringify([moment, place.lon, place.lat, sex, timeAlg, boundary]);
  const sihuaSelection =
    sihuaReading?.key === readingKey
      ? sihuaReading.selection
      : frozen?.computed.ziweiSihua &&
          frozen.state.moment.date === moment.date &&
          frozen.state.moment.time === moment.time &&
          frozen.state.moment.zone === moment.zone &&
          frozen.state.place.lon === place.lon &&
          frozen.state.place.lat === place.lat &&
          frozen.state.options.sex === sex &&
          frozen.state.options.timeAlg === timeAlg &&
          frozen.state.options.after23NewDay === boundary.after23NewDay &&
          frozen.state.options.lateZiHourUseNextDay === boundary.lateZiHourUseNextDay
        ? frozen.computed.ziweiSihua
        : { daxianIdx: 0, liunianIdx: 0 };

  const options = useMemo(
    () => ({
      ...calculationOptions,
      sanshiInfoTab: deepTab,
      sanshiPalace: palace,
      ...(sihuaSelection.daxianIdx || sihuaSelection.liunianIdx
        ? { sanshiDaxianIdx: sihuaSelection.daxianIdx, sanshiLiunianIdx: sihuaSelection.liunianIdx }
        : {}),
    }),
    [calculationOptions, deepTab, palace, sihuaSelection.daxianIdx, sihuaSelection.liunianIdx],
  );
  const effectiveOptions = useMemo(
    () => ({
      ...calculationOptions,
      taiyiSchool: Object.fromEntries(Object.keys(TAIYI_SCHOOL_OPTIONS).map((key) => [key, extras[`taiyiSchool_${key}`]])),
    }),
    [calculationOptions, extras],
  );
  const readingState: SanshiReadingState = { moment, place, question: questionText, options };
  const frozenActive = Boolean(frozen && sanshiStateCalculationKey(frozen.state) === sanshiStateCalculationKey(readingState));

  useEffect(() => {
    if (previousChart.current !== chart) {
      previousChart.current = chart;
      const next = initialSanshiOptions(chart);
      boundaryOverrides.current = next.overrides;
      setGuireng(next.values.guireng);
      setSex(next.values.sex);
      setTaiyiStyle(next.values.taiyiStyle);
      setTaiyiAccum(next.values.taiyiAccum);
      setPaiPanType(next.values.paiPanType);
      setSchool(next.values.school);
      setQijuMethod(next.values.qijuMethod);
      setShuziReportNumber(next.values.shuziReportNumber);
      setYueJiangMethod(next.values.yueJiangMethod);
      setFenZhouYe(next.values.fenZhouYe);
      setTimeAlg(next.values.timeAlg);
      setTaiyiTimeBasis(next.values.taiyiTimeBasis);
      setChartCategory(next.values.chartCategory);
      setFaRelatedPeople(next.values.faRelatedPeople);
      setBoundary({ after23NewDay: next.values.after23NewDay, lateZiHourUseNextDay: next.values.lateZiHourUseNextDay });
      const nextExtras = initialSanshiExtras(chart);
      setExtras(nextExtras);
      setDeepTab(initialSanshiTab(chart));
      setPalace(initialSanshiPalace(chart));
      setSihuaReading(null);
      lastTabByGroup.current = {};
      onOptionsChange?.(chart, {
        ...next.values,
        ...nextExtras,
        sanshiInfoTab: initialSanshiTab(chart),
        sanshiPalace: initialSanshiPalace(chart),
      });
      return;
    }
    onOptionsChange?.(chart, options);
  }, [chart, options, onOptionsChange]);

  const updateMoment = (next: DivinationMoment) => {
    setTimeError("");
    setMoment(next);
    onWorkspaceChange?.(chart, { date: next.date, time: next.time, zone: next.zone });
  };
  const plot = (at = moment) => {
    const latitude = decimalCoordinate(place.lat, true);
    const longitude = decimalCoordinate(place.lon, false);
    if (!at.date || !at.time || !at.zone || latitude === undefined || longitude === undefined) {
      setTimeError("请填写完整的起盘时间、时区和地点。");
      return;
    }
    setTimeError("");
    onRecalculate?.({
      ...sourceChart?.params,
      ...at,
      latitude,
      longitude,
      cityName: place.cityName,
      gender: sex === 0 ? "female" : "male",
      question: questionText,
      options,
    });
  };
  const plotNow = () => {
    try {
      const next = { ...moment, ...chartZoneCurrentCivil(new Date(), moment.zone) };
      updateMoment(next);
      plot(next);
    } catch (error) {
      setTimeError(error instanceof Error ? error.message : String(error));
    }
  };
  const changeTimePlace = (next: TimePlaceValue, action: TimePlaceAction) => {
    const at = { date: next.date, time: next.time, zone: next.zone };
    if (action === "location") {
      if (next.latitude === undefined || next.longitude === undefined) return;
      setTimeError("");
      setMoment(at);
      const cityName = next.cityName || "自定义坐标";
      setPlace({ lat: next.latitude, lon: next.longitude, cityName });
      onWorkspaceChange?.(chart, {
        latitude: next.latitude,
        longitude: next.longitude,
        lat: next.latitude,
        lon: next.longitude,
        zone: next.zone,
        cityName,
      });
      return;
    }
    updateMoment(at);
    if (action === "confirm" || action === "step" || action === "now" || action === "quick") plot(at);
  };
  const selectDeepTab = (next: SanshiDeepTabKey) => {
    const group = SANSHI_TAB_GROUPS.find((item) => item.tabs.some((tab) => tab === next));
    if (group) lastTabByGroup.current[group.value] = next;
    setDeepTab(next);
  };
  const selectSihua = (value: SanshiSihuaSelection) => setSihuaReading({ key: readingKey, selection: value });
  const setAfter23NewDay = (value: number) => {
    boundaryOverrides.current.day = true;
    setBoundary((previous) => ({ ...previous, after23NewDay: value }));
  };
  const setLateZiHourUseNextDay = (value: number) => {
    boundaryOverrides.current.hour = true;
    setBoundary((previous) => ({ ...previous, lateZiHourUseNextDay: value }));
  };
  const setQuestionAndNotify = (value: string) => {
    setQuestionText(value);
    onWorkspaceChange?.(chart, { question: value });
  };

  return {
    sourceChart,
    frozen,
    damagedFrozen,
    frozenActive,
    sourceChanged,
    guireng,
    setGuireng,
    sex,
    setSex,
    taiyiStyle,
    setTaiyiStyle,
    taiyiAccum,
    setTaiyiAccum,
    paiPanType,
    handlePaiPanTypeChange,
    school,
    setSchool,
    qijuMethod,
    handleQijuMethodChange,
    shuziReportNumber,
    setShuziReportNumber,
    yueJiangMethod,
    setYueJiangMethod,
    fenZhouYe,
    setFenZhouYe,
    timeAlg,
    setTimeAlg,
    taiyiTimeBasis,
    setTaiyiTimeBasis,
    chartCategory,
    setChartCategory,
    faRelatedPeople,
    setFaRelatedPeople,
    boundary,
    setAfter23NewDay,
    setLateZiHourUseNextDay,
    extras,
    setExtra,
    questionText,
    setQuestionAndNotify,
    deepTab,
    selectDeepTab,
    palace,
    setPalace,
    sihuaSelection,
    selectSihua,
    lastTabByGroup,
    moment,
    place,
    timeError,
    readingKey,
    options,
    effectiveOptions,
    readingState,
    plot,
    plotNow,
    changeTimePlace,
  };
}
