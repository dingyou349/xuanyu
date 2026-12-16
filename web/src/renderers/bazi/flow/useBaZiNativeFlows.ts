import { startTransition, useEffect, useMemo, useRef, useState } from "react";
import {
  fetchBaziNativeFlow,
  formatNativeFlowDays,
  formatNativeFlowHours,
  formatNativeFlowMonths,
  type NativeBaziFlowRow,
} from "../baziNativeFlowBridge";
import type {
  BaZiFormattedDayRow,
  BaZiFormattedHourRow,
  BaZiFormattedMonthRow,
  BaZiResultData,
  BaZiResultInput,
  BaZiYearFlowItem,
} from "../baziTypes";
import { initialDayIndex, initialMonthIndex } from "./baziLuckData";
import type { FlowRailState } from "./BaZiFlowLevelStrip";

function rememberFlowRows(
  cache: Map<string, NativeBaziFlowRow[]>,
  key: string,
  rows: NativeBaziFlowRow[] | null,
  limit: number,
) {
  if (!rows?.length) return;
  cache.delete(key);
  cache.set(key, rows);
  if (cache.size > limit) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
}

export interface UseBaZiNativeFlowsParams {
  baziResult: BaZiResultInput;
  baziData: BaZiResultData;
  dayStem: string;
  currentYear: BaZiYearFlowItem | undefined;
  propSelectedMonthIdx?: number;
  propSelectedDayIdx?: number;
}

export interface UseBaZiNativeFlowsResult {
  monthList: BaZiFormattedMonthRow[];
  dayList: BaZiFormattedDayRow[];
  hourList: BaZiFormattedHourRow[];
  selectedMonthIdx: number;
  selectedDayIdx: number;
  selectedHourIdx: number;
  setLocalMonthIdx: React.Dispatch<React.SetStateAction<number>>;
  setLocalDayIdx: React.Dispatch<React.SetStateAction<number>>;
  setLocalHourIdx: React.Dispatch<React.SetStateAction<number>>;
  currentMonth: BaZiFormattedMonthRow | undefined;
  currentDay: BaZiFormattedDayRow | undefined;
  currentHour: BaZiFormattedHourRow | undefined;
  monthState: FlowRailState | "ready";
  dayState: FlowRailState | "ready";
  hourState: FlowRailState | "ready";
}

export function useBaZiNativeFlows({
  baziResult,
  baziData,
  dayStem,
  currentYear,
  propSelectedMonthIdx,
  propSelectedDayIdx,
}: UseBaZiNativeFlowsParams): UseBaZiNativeFlowsResult {
  const [localMonthIdx, setLocalMonthIdx] = useState<number>(0);
  const [localDayIdx, setLocalDayIdx] = useState<number>(0);
  const [localHourIdx, setLocalHourIdx] = useState<number>(0);
  const initialFlowApplied = useRef({ chart: baziResult, month: false, day: false });

  const sourceYear = Number(currentYear?.year);
  const sourceMonths: NativeBaziFlowRow[] | null = Array.isArray(currentYear?.rawDirect?.flowMonths)
    ? currentYear.rawDirect.flowMonths
    : null;
  const birthClock = String(baziData.nongli?.clockTime || baziData.bazi?.nongli?.clockTime || "");
  const nativeMonthsKey = `${sourceYear}:${dayStem}:${birthClock}`;

  const [loadedMonths, setLoadedMonths] = useState<{ key: string; rows: NativeBaziFlowRow[] | null; error?: string } | null>(null);
  const [loadedDays, setLoadedDays] = useState<{ key: string; rows: NativeBaziFlowRow[] | null; error?: string } | null>(null);
  const [loadedHours, setLoadedHours] = useState<{ key: string; rows: NativeBaziFlowRow[] | null; error?: string } | null>(null);

  const monthsCache = useRef(new Map<string, NativeBaziFlowRow[]>());
  const daysCache = useRef(new Map<string, NativeBaziFlowRow[]>());
  const hoursCache = useRef(new Map<string, NativeBaziFlowRow[]>());

  const hasSourceMonths = sourceMonths !== null;
  useEffect(() => {
    if (!currentYear || !Number.isInteger(sourceYear) || !dayStem || hasSourceMonths || monthsCache.current.has(nativeMonthsKey)) {
      return;
    }
    const matched = /^(\d{4})-(\d\d)-(\d\d)/.exec(birthClock);
    const birthParts = matched && sourceYear === Number(matched[1])
      ? { year: Number(matched[1]), month: Number(matched[2]), day: Number(matched[3]), hour: 0, minute: 0, second: 0 }
      : undefined;
    let active = true;
    void fetchBaziNativeFlow("months", { year: sourceYear, dayGan: dayStem, birthParts })
      .then((rows) => {
        if (active) {
          rememberFlowRows(monthsCache.current, nativeMonthsKey, rows, 24);
          startTransition(() => setLoadedMonths({ key: nativeMonthsKey, rows }));
        }
      })
      .catch((e) => {
        if (active) setLoadedMonths({ key: nativeMonthsKey, rows: null, error: String(e) });
      });
    return () => { active = false; };
  }, [currentYear, sourceYear, dayStem, nativeMonthsKey, hasSourceMonths, birthClock]);

  const monthList = useMemo(() => {
    const rows =
      sourceMonths ??
      monthsCache.current.get(nativeMonthsKey) ??
      (loadedMonths?.key === nativeMonthsKey ? loadedMonths.rows : null);
    return rows ? formatNativeFlowMonths(rows) : [];
  }, [sourceMonths, loadedMonths, nativeMonthsKey]);

  const selectingInitialMonth = initialFlowApplied.current.chart !== baziResult || !initialFlowApplied.current.month;
  const selectedMonthIdx = propSelectedMonthIdx !== undefined
    ? propSelectedMonthIdx
    : selectingInitialMonth && monthList.length
      ? initialMonthIndex(monthList)
      : localMonthIdx;
  const currentMonth = monthList[selectedMonthIdx] || monthList[0];

  const dayKey = currentMonth
    ? [currentMonth.year, currentMonth.month, currentMonth.day, dayStem].join("-")
    : "";

  useEffect(() => {
    if (!currentMonth || !dayStem || !dayKey || daysCache.current.has(dayKey)) return;
    const year = Number(currentMonth.year);
    const month = Number(currentMonth.month);
    if (!Number.isInteger(year) || !Number.isInteger(month)) return;
    const next = new Date(0);
    next.setUTCFullYear(year, month, 1);
    next.setUTCHours(0, 0, 0, 0);
    let active = true;
    void Promise.all([
      fetchBaziNativeFlow("days", { year, month, dayGan: dayStem }),
      next.getUTCFullYear() <= 9999
        ? fetchBaziNativeFlow("days", { year: next.getUTCFullYear(), month: next.getUTCMonth() + 1, dayGan: dayStem })
        : Promise.resolve(null),
    ])
      .then(([first, second]) => {
        if (!active) return;
        if (!first) {
          setLoadedDays({ key: dayKey, rows: null });
          return;
        }
        const keyOf = (r: { year: number; month?: number; day?: number }) =>
          r.year * 10000 + (r.month || 0) * 100 + (r.day || 0);
        const start = keyOf(currentMonth);
        const ordered = [...first, ...(second || [])].filter((row) => keyOf(row) >= start).slice(0, 30);
        rememberFlowRows(daysCache.current, dayKey, ordered, 48);
        startTransition(() => setLoadedDays({ key: dayKey, rows: ordered }));
      })
      .catch((e) => {
        if (active) setLoadedDays({ key: dayKey, rows: null, error: String(e) });
      });
    return () => { active = false; };
  }, [currentMonth, dayKey, dayStem]);

  const dayList = useMemo(() => {
    const rows =
      daysCache.current.get(dayKey) ??
      (loadedDays?.key === dayKey ? loadedDays.rows : null);
    return rows ? formatNativeFlowDays(rows) : [];
  }, [loadedDays, dayKey]);

  const selectingInitialDay = initialFlowApplied.current.chart !== baziResult || !initialFlowApplied.current.day;
  const selectedDayIdx = propSelectedDayIdx !== undefined
    ? propSelectedDayIdx
    : selectingInitialDay && dayList.length
      ? initialDayIndex(dayList)
      : localDayIdx;
  const currentDay = dayList[selectedDayIdx] || dayList[0];

  const hourKey = currentDay
    ? [currentDay.year, currentDay.month, currentDay.day, dayStem].join("-")
    : "";

  useEffect(() => {
    if (!currentDay || !dayStem || !hourKey || hoursCache.current.has(hourKey)) return;
    const year = Number(currentDay.year);
    const month = Number(currentDay.month);
    const day = Number(currentDay.day);
    if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return;
    let active = true;
    void fetchBaziNativeFlow("hours", { year, month, day, dayGan: dayStem })
      .then((rows) => {
        if (active) {
          rememberFlowRows(hoursCache.current, hourKey, rows, 64);
          startTransition(() => setLoadedHours({ key: hourKey, rows }));
        }
      })
      .catch((e) => {
        if (active) setLoadedHours({ key: hourKey, rows: null, error: String(e) });
      });
    return () => { active = false; };
  }, [hourKey, dayStem, currentDay]);

  const hourList = useMemo(() => {
    const rows =
      hoursCache.current.get(hourKey) ??
      (loadedHours?.key === hourKey ? loadedHours.rows : null);
    return rows ? formatNativeFlowHours(rows) : [];
  }, [loadedHours, hourKey]);
  const currentHour = hourList[localHourIdx] || hourList[0];

  const monthState: FlowRailState | "ready" = monthList.length
    ? "ready"
    : hasSourceMonths || !dayStem || loadedMonths?.key === nativeMonthsKey
      ? "unavailable"
      : "loading";
  const dayState: FlowRailState | "ready" = dayList.length
    ? "ready"
    : monthState === "loading"
      ? "loading"
      : !currentMonth || !dayStem || loadedDays?.key === dayKey
        ? "unavailable"
        : "loading";
  const hourState: FlowRailState | "ready" = hourList.length
    ? "ready"
    : dayState === "loading"
      ? "loading"
      : !currentDay || !dayStem || loadedHours?.key === hourKey
        ? "unavailable"
        : "loading";

  useEffect(() => {
    initialFlowApplied.current = { chart: baziResult, month: false, day: false };
  }, [baziResult]);

  useEffect(() => {
    if (!monthList.length || initialFlowApplied.current.month) return;
    initialFlowApplied.current.month = true;
    setLocalMonthIdx(initialMonthIndex(monthList));
  }, [monthList, baziResult]);

  useEffect(() => {
    if (!dayList.length || initialFlowApplied.current.day) return;
    initialFlowApplied.current.day = true;
    setLocalDayIdx(initialDayIndex(dayList));
  }, [dayList, baziResult]);

  return {
    monthList,
    dayList,
    hourList,
    selectedMonthIdx,
    selectedDayIdx,
    selectedHourIdx: localHourIdx,
    setLocalMonthIdx,
    setLocalDayIdx,
    setLocalHourIdx,
    currentMonth,
    currentDay,
    currentHour,
    monthState,
    dayState,
    hourState,
  };
}
