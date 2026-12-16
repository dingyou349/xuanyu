import { useEffect, useMemo, useRef, useState } from "react";
import { chartZoneCurrentCivil, type AstroCivilStep } from "../shared/civilTime";
import { registerAiSnapshot } from "../../ai/snapshotRegistry";
import { saveCalendarTabSnapshot, saveMiscSnapshot } from "../../ai/original/misc/save";
import { buildNongliSnapshotText } from "../../ai/original/misc/nongliSnapshot";
import { buildTongshuSnapshotText } from "../../ai/original/misc/tongshuSnapshot";
import { buildHuangliSnapshotText } from "../../platform/calendar/huangliSnapshot.js";
import { buildMonthCalendar, calendarMonthRequest, getReferenceCalendarMonth, requestReferenceCalendarMonth } from "../../platform/calendar/monthCalendar";
import { civilMonthDays, parseCivilInputDate } from "../../platform/calendar/civilCalendar.js";
import { civilYearAuspicious } from "../../platform/calendar/civilTongshu.js";
import { qimenYearGuaFor, qimenYearGuaForMonthDay } from "../../platform/calendar/qimenYearGua";
import { EVENT_CATEGORIES, yongshiVerdict } from "../../platform/calendar/tongshuData.js";
import { loadTongshuSettings, saveTongshuSettings, type TongshuSettings } from "../../platform/calendar/tongshuSettings";
import {
  buildDonggongMonth,
  buildHuangliAiSnapshotLines,
  buildHuangliMonth,
  calendarDay,
  computeLiexiuContext,
  computeTongshuResult,
  dayInMonth,
  directoryCalendarView,
  parseCalendarParams,
  shiftMonth,
  ymdOf,
} from "./calendarBoardHelpers";
import type {
  AlmanacDay,
  AlmanacView,
  CalendarChartInput,
  DonggongVerdict,
  EventCategoryOption,
  QimenDayResult,
  QimenHourRow,
  YearAuspiciousBoard,
  YearAuspiciousCategoryResult,
} from "./calendarTypes";

const YEAR_EVENT_CATEGORIES: EventCategoryOption[] = EVENT_CATEGORIES;
const DEFAULT_YEAR_CATEGORIES = YEAR_EVENT_CATEGORIES.filter((category) => !category.sensitive);

export function useCalendarAlmanacState({
  chart,
  initialView,
  zeriMode,
  selectedDate,
  onSelectionChange,
  onSelectView,
  getTongshuKey,
}: {
  chart?: CalendarChartInput;
  initialView?: string;
  zeriMode: boolean;
  selectedDate?: string;
  onSelectionChange?: (selection: { date: string; hour: number; day: AlmanacDay }) => void;
  onSelectView?: (view: string) => void;
  getTongshuKey: (settings: TongshuSettings, ymd: string) => string;
}) {
  const initial = parseCalendarParams(chart?.params);
  const targetView = zeriMode ? undefined : directoryCalendarView(initialView);
  const [view, setView] = useState<AlmanacView>(
    targetView ?? (chart?.kind === "nongli" ? "nongli" : "huangli"),
  );
  const [riziVisited, setRiziVisited] = useState(targetView === "rizi");
  const [y, setY] = useState(initial.y);
  const [m, setM] = useState(initial.m);
  const [d, setD] = useState(initial.d);
  const [yearDraft, setYearDraft] = useState(String(initial.y));
  const [dateStep, setDateStep] = useState<AstroCivilStep>(targetView === "tongshu" ? "1d" : "1mo");

  useEffect(() => {
    if (!targetView) return;
    setView(targetView);
    if (targetView === "rizi") setRiziVisited(true);
    setDateStep(targetView === "tongshu" ? "1d" : "1mo");
  }, [targetView]);
  useEffect(() => { setYearDraft(String(y)); }, [y]);

  const [hour, setHour] = useState(initial.hour);
  const [settings, setSettings] = useState<TongshuSettings>(() => loadTongshuSettings());
  const [yearCategory, setYearCategory] = useState("marriage");
  const [highlightEvent, setHighlightEvent] = useState<string>("");
  const [yearBoardOpened, setYearBoardOpened] = useState(false);
  const [includeBurial, setIncludeBurial] = useState(false);
  const yearCategories = includeBurial ? YEAR_EVENT_CATEGORIES : DEFAULT_YEAR_CATEGORIES;
  const [qimenHour, setQimenHour] = useState<string | null>(null);
  useEffect(() => { setQimenHour(null); }, [settings.school, y, m, d]);

  const day = useMemo(() => calendarDay(y, m, d, hour), [y, m, d, hour]);
  const ymd = ymdOf(y, m, d);
  const selectionCallback = useRef(onSelectionChange);
  selectionCallback.current = onSelectionChange;
  useEffect(() => {
    selectionCallback.current?.({ date: ymd, hour, day });
  }, [ymd, hour, day]);
  useEffect(() => {
    if (!selectedDate || selectedDate === ymd) return;
    const selected = parseCivilInputDate(selectedDate);
    if (!selected) return;
    setY(selected.year);
    setM(selected.month);
    setD(selected.day);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedDate]);

  useEffect(() => { saveTongshuSettings(settings, ymd); }, [settings, ymd]);
  const tongshuKey = useMemo(() => getTongshuKey(settings, ymd), [getTongshuKey, settings, ymd]);

  const tongshu = useMemo(() => {
    if (view !== "tongshu") return null;
    return computeTongshuResult(settings, y, m, d);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, tongshuKey, y, m, d, settings.school, settings.mingYear]);

  const donggongVerdict = useMemo<DonggongVerdict | null>(() => {
    if (view !== "tongshu" || settings.school !== "donggong") return null;
    try {
      return yongshiVerdict(day, settings.event) as DonggongVerdict;
    } catch {
      return null;
    }
  }, [view, settings.school, settings.event, day]);

  const qimenRows = useMemo<QimenHourRow[]>(() => {
    if (view !== "tongshu" || settings.school !== "qimen") return [];
    const value = tongshu?.value as QimenDayResult | undefined;
    return Array.isArray(value?.rows) ? value.rows : [];
  }, [view, settings.school, tongshu]);
  const qimenActive = qimenRows.find((row) => row.hourZhi === qimenHour)
    || qimenRows.find((row) => row.jx === "吉")
    || qimenRows[0]
    || null;

  const liexiuContext = useMemo(() => {
    if (view !== "tongshu" || settings.school !== "sanyuanliexiu") return null;
    return computeLiexiuContext(y, m, d);
  }, [view, settings.school, y, m, d]);

  const showMonth = view === "nongli" || view === "huangli";
  const { zone, lon, longitude } = chart?.params || {};
  const monthRequest = useMemo(() => calendarMonthRequest(y, m, { zone, lon, longitude }), [y, m, zone, lon, longitude]);
  const [monthStatus, setMonthStatus] = useState<{ request: typeof monthRequest; failed: boolean } | null>(null);
  const [monthAttempt, setMonthAttempt] = useState(0);
  const referenceMonth = getReferenceCalendarMonth(monthRequest)?.result;
  const monthFailed = monthStatus?.request === monthRequest && monthStatus.failed;
  useEffect(() => {
    if (!showMonth || getReferenceCalendarMonth(monthRequest)) return;
    let current = true;
    requestReferenceCalendarMonth(monthRequest).then(
      () => { if (current) setMonthStatus({ request: monthRequest, failed: false }); },
      () => { if (current) setMonthStatus({ request: monthRequest, failed: true }); },
    );
    return () => { current = false; };
  }, [showMonth, monthRequest, monthAttempt]);

  const offlineMonth = useMemo(() => {
    if (!showMonth || referenceMonth) return null;
    try { return buildMonthCalendar(y, m); } catch { return null; }
  }, [showMonth, referenceMonth, y, m]);
  const calendarMonth = referenceMonth || offlineMonth;
  const nongliDay = view === "nongli" ? calendarMonth?.days.find((row) => row.date === ymd) : undefined;
  const nongliGua = useMemo(() => (nongliDay ? qimenYearGuaForMonthDay(nongliDay) : null), [nongliDay]);

  const huangliMonth = useMemo(() => {
    if (view !== "huangli" || !calendarMonth) return null;
    return buildHuangliMonth(calendarMonth);
  }, [view, calendarMonth]);

  const donggongMonth = useMemo(() => {
    if (view !== "tongshu" || settings.school !== "donggong") return null;
    return buildDonggongMonth(y, m, settings.event);
  }, [view, settings.school, settings.event, y, m]);

  const yearBoard = useMemo<YearAuspiciousBoard | null>(() => {
    if (view !== "year") return null;
    try {
      const value = civilYearAuspicious(y, {
        events: yearCategories.map(({ key }) => key),
        topN: 12,
      }) as Record<string, YearAuspiciousCategoryResult | undefined>;
      return { ok: true, value };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : String(error) };
    }
  }, [view, y, yearCategories]);

  const yearGua = useMemo(() => qimenYearGuaFor({ y, m, d, hour }), [y, m, d, hour]);
  const yearList = yearBoard?.ok ? yearBoard.value[yearCategory] : null;

  useEffect(() => {
    if (!day) return;
    try {
      if (!zeriMode) {
        const huangliText = buildHuangliSnapshotText(day, yearBoardOpened ? { yearTop: { year: y } } : undefined) as string;
        if (huangliText) saveCalendarTabSnapshot("huangli", huangliText, { tab: "huangli", ymd, builder: "buildHuangliSnapshotText" });
      }
    } catch { /* 快照失败不阻断页面 */ }
    if (view === "tongshu") {
      try {
        const tongshuText = buildTongshuSnapshotText(
          { school: settings.school, event: settings.event, liexiuUse: settings.liexiuUse, mingYear: settings.mingYear },
          ymd,
        );
        if (tongshuText) saveCalendarTabSnapshot("tongshu", tongshuText, { tab: "tongshu", ymd, school: settings.school, builder: "buildTongshuSnapshotText" });
      } catch { /* 快照失败不阻断页面 */ }
    }
    const lines = buildHuangliAiSnapshotLines({ day, view, tongshu, yearBoard, yearList, yearCategory });
    const snapshotId = zeriMode ? "zeri.huangli" : "calendar.huangli";
    return registerAiSnapshot(snapshotId, () => ({
      id: snapshotId,
      title: "老黄历当日宜忌",
      text: lines.join(String.fromCharCode(10)),
    }));
  }, [day, view, tongshu, yearBoard, yearList, yearCategory, yearBoardOpened, y, ymd, settings.school, settings.event, settings.liexiuUse, settings.mingYear, zeriMode]);

  useEffect(() => {
    if (view !== "nongli" || !calendarMonth) return;
    const text = buildNongliSnapshotText({
      date: { format: () => monthRequest.date.slice(0, -3), zone: referenceMonth ? monthRequest.zone : undefined },
      lon: referenceMonth ? monthRequest.lon : undefined,
      days: calendarMonth.days,
      dateSelected: nongliDay && { ...nongliDay, qimengYearGua: nongliGua?.name },
      yearGua: nongliGua?.desc ? { guaName: nongliGua.name, desc: nongliGua.desc } : undefined,
      offline: !referenceMonth,
    });
    if (!text) return undefined;
    saveMiscSnapshot("calendar", text, {
      tab: "nongli",
      view: "nongli",
      ymd,
      builder: "buildNongliSnapshotText",
      source: referenceMonth ? "calendar/month" : "offline",
    });
    return registerAiSnapshot("calendar.nongli", () => ({
      id: "calendar.nongli",
      title: "农历月历（月历 / 选中日）",
      text,
    }));
  }, [view, calendarMonth, referenceMonth, monthRequest, nongliDay, nongliGua, ymd]);

  const highlightMatchDates = useMemo(() => {
    const matched = new Set<string>();
    if (!highlightEvent || !huangliMonth) return matched;
    for (const row of huangliMonth.days) {
      if (!row.hd) continue;
      try {
        if ((yongshiVerdict(row.hd, highlightEvent) as DonggongVerdict).level === "yi") {
          matched.add(row.date);
        }
      } catch { /* 忽略单日异常 */ }
    }
    return matched;
  }, [highlightEvent, huangliMonth]);

  const updateSettings = (patch: Partial<TongshuSettings>) => setSettings((prev) => ({ ...prev, ...patch }));
  const commitYear = () => {
    const next = Number(yearDraft);
    if (!yearDraft.trim() || !Number.isSafeInteger(next) || next === 0 || Math.abs(next) > 999999) {
      setYearDraft(String(y));
      return;
    }
    setY(next);
    setD((current) => dayInMonth(next, m, current));
    setYearDraft(String(next));
  };
  const availableDays = civilMonthDays(y, m);
  const selectDate = (value: unknown) => {
    const date = parseCivilInputDate(value);
    if (!date) return false;
    setY(date.year);
    setM(date.month);
    setD(date.day);
    return true;
  };
  const selectToday = () => {
    try { selectDate(chartZoneCurrentCivil(new Date(), monthRequest.zone).date); }
    catch { selectDate(chartZoneCurrentCivil(new Date(), "+08:00").date); }
  };
  const stepMonthBy = (delta: number) => {
    const next = shiftMonth(y, m, delta, d);
    setY(next.y);
    setM(next.m);
    setD(next.d);
  };
  const changeView = (value: AlmanacView) => {
    setView(value);
    setDateStep(value === "tongshu" ? "1d" : "1mo");
    if (value === "year") setYearBoardOpened(true);
    if (value === "rizi") setRiziVisited(true);
  };
  const selectSubtechnique = (value: string) => {
    const nextView = directoryCalendarView(value);
    if (!nextView || nextView === view) return;
    changeView(nextView);
    onSelectView?.(nextView);
  };
  const retryMonth = () => {
    setMonthStatus(null);
    setMonthAttempt((previous) => previous + 1);
  };

  return {
    view,
    riziVisited,
    y,
    m,
    d,
    hour,
    ymd,
    day,
    yearDraft,
    setYearDraft,
    dateStep,
    setDateStep,
    setM,
    setD,
    setHour,
    settings,
    updateSettings,
    yearCategory,
    setYearCategory,
    yearCategories,
    includeBurial,
    setIncludeBurial,
    highlightEvent,
    setHighlightEvent,
    highlightMatchDates,
    setQimenHour,
    tongshu,
    donggongVerdict,
    donggongMonth,
    qimenRows,
    qimenActive,
    liexiuContext,
    monthRequest,
    referenceMonth,
    monthFailed,
    calendarMonth,
    nongliDay,
    nongliGua,
    huangliMonth,
    yearBoard,
    yearList,
    yearGua,
    availableDays,
    commitYear,
    selectDate,
    selectToday,
    stepMonthBy,
    changeView,
    selectSubtechnique,
    retryMonth,
  };
}
