import { Button as ShadcnButton } from "@/components/ui/button";
import { Input as ShadcnInput } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { useState, useMemo, useEffect, memo } from "react";
import { WheelPickerDialog, WheelPickerConfirmButton } from "./WheelPickerDialog";
import { getZodiacSign } from "../profile/profileManager";
import {
  solarToLunar, lunarToSolar, getLunarLeapMonth, getLunarLeapDays, getLunarMonthDays,
  getLunarMonthsInYear, computeTrueSolarTime, LUNAR_DAY_NAMES,
} from "../utils/lunarSolarUtils";
import { isChinaHistoricalDST } from "../data/chinaRegions";
import { civilMonthDays, parseCivilInputDate } from "../platform/calendar/civilCalendar";
import { shiftAstroCivilTime, type AstroCivilStep } from "../renderers/astroSettings/astroCivilStep";
import { techniqueTimeLabels, type TechniqueTimeKind } from "../design/techniqueCapabilities";
import { chartZoneCurrentCivil } from "./time/civilZone";
import {
  STEP_BUTTONS,
  clockText,
  dateText,
  hasLocalPreview,
  localZoneOffset,
  readClock,
  readDate,
  type DateTimeStepField,
} from "./datetime/dateTimePickerUtils";
import {
  DateTimeGanZhiBoard,
  DateTimeProPrecisionPanel,
  DateTimeTelemetryBar,
  DateTimeWheelColumns,
} from "./datetime/DateTimePickerPanels";

export interface DateTimePickerModalProps {
  isOpen: boolean;
  initialValue?: { date: string; time: string };
  longitude?: number;
  zone?: string;
  timeKind?: TechniqueTimeKind;
  allowTrueSolarTime?: boolean;
  onConfirm: (dateStr: string, timeStr: string) => void;
  onCancel: () => void;
}

export const DateTimePickerModal = memo(function DateTimePickerModal({
  isOpen, initialValue, longitude = 120.0, zone, timeKind = "natal", allowTrueSolarTime = true, onConfirm, onCancel,
}: DateTimePickerModalProps) {
  const timeLabels = techniqueTimeLabels(timeKind);
  const colPrefix = timeKind === "natal" ? "出生" : timeKind === "event" ? "起课" : "";
  const parsed = useMemo(() => {
    const rawDate = initialValue?.date ?? "2000-01-01";
    const rawTime = initialValue?.time ?? "12:00:00";
    const parsedDate = parseCivilInputDate(rawDate);
    const date = parsedDate && Math.abs(parsedDate.year) <= 99999 ? parsedDate : null;
    const clock = readClock(rawTime);
    return {
      ...(date || { year: 2000, month: 1, day: 1 }),
      ...(clock || { hour: 12, minute: 0, second: 0 }),
      dateInput: date ? dateText(date.year, date.month, date.day) : rawDate,
      timeInput: clock ? clockText(clock.hour, clock.minute, clock.second) : rawTime,
    };
  }, [initialValue?.date, initialValue?.time]);

  const [year, setYear] = useState(parsed.year);
  const [month, setMonth] = useState(parsed.month);
  const [day, setDay] = useState(parsed.day);
  const [hour, setHour] = useState(parsed.hour);
  const [minute, setMinute] = useState(parsed.minute);
  const [second, setSecond] = useState(parsed.second);
  const [dateInput, setDateInput] = useState(parsed.dateInput);
  const [timeInput, setTimeInput] = useState(parsed.timeInput);
  const [inputError, setInputError] = useState("");
  const [mode, setMode] = useState<"common" | "pro">("common");
  const [calendarTab, setCalendarTab] = useState<"solar" | "lunar" | "ganzhi">("solar");

  const [lunarYear, setLunarYear] = useState(2000);
  const [lunarMonth, setLunarMonth] = useState(1);
  const [lunarDay, setLunarDay] = useState(1);
  const [lunarIsLeap, setLunarIsLeap] = useState(false);

  function syncLunar(y: number, m: number, d: number) {
    if (!hasLocalPreview(y, m, d)) return;
    const lunar = solarToLunar(y, m, d);
    setLunarYear(lunar.lunarYear);
    setLunarMonth(lunar.lunarMonth);
    setLunarDay(lunar.lunarDay);
    setLunarIsLeap(lunar.isLeap);
  }
  function applyDate(y: number, m: number, d: number) {
    const days = civilMonthDays(y, m);
    const safeDay = days.includes(d) ? d : days.filter(value => value <= d).at(-1) ?? days[0];
    if (!safeDay || Math.abs(y) > 99999) return;
    setYear(y); setMonth(m); setDay(safeDay);
    setDateInput(dateText(y, m, safeDay));
    setInputError("");
    syncLunar(y, m, safeDay);
    if (!hasLocalPreview(y, m, safeDay)) setCalendarTab("solar");
  }
  function applyClock(h: number, m: number, s: number) {
    setHour(h); setMinute(m); setSecond(s);
    setTimeInput(clockText(h, m, s));
    setInputError("");
  }

  useEffect(() => {
    if (!isOpen) return;
    setYear(parsed.year); setMonth(parsed.month); setDay(parsed.day);
    setHour(parsed.hour); setMinute(parsed.minute); setSecond(parsed.second);
    setDateInput(parsed.dateInput); setTimeInput(parsed.timeInput); setInputError("");
    setCalendarTab("solar");
    setMode(hasLocalPreview(parsed.year, parsed.month, parsed.day) ? "common" : "pro");
    syncLunar(parsed.year, parsed.month, parsed.day);
  }, [isOpen, parsed]);

  const enteredDate = readDate(dateInput);
  const enteredClock = readClock(timeInput);
  const localPreview = !!enteredDate && !!enteredClock && hasLocalPreview(year, month, day);

  const handleDateInput = (value: string) => {
    setDateInput(value); setInputError(""); setCalendarTab("solar");
    const parts = readDate(value);
    if (parts) {
      setYear(parts.year); setMonth(parts.month); setDay(parts.day);
      syncLunar(parts.year, parts.month, parts.day);
      if (!hasLocalPreview(parts.year, parts.month, parts.day)) setMode("pro");
    }
  };
  const handleTimeInput = (value: string) => {
    setTimeInput(value); setInputError("");
    const parts = readClock(value);
    if (parts) { setHour(parts.hour); setMinute(parts.minute); setSecond(parts.second); }
  };

  const handleSwitchTab = (targetTab: "solar" | "lunar" | "ganzhi") => {
    if (targetTab !== "solar" && !localPreview) return;
    if (targetTab === "lunar") syncLunar(year, month, day);
    if (targetTab !== "solar") setMode("common");
    setCalendarTab(targetTab);
  };

  const yearItems = useMemo(() => {
    const start = year >= 1900 && year <= 2050 ? 1900 : Math.max(-99999, year - 75);
    const end = year >= 1900 && year <= 2050 ? 2050 : Math.min(99999, year + 75);
    const items = [];
    for (let y = start; y <= end; y++) if (y !== 0) items.push({ label: `${y}`, value: y });
    return items;
  }, [year]);

  const dayItems = useMemo(() => civilMonthDays(year, month).map(value => ({ label: `${value}日`, value })), [year, month]);
  const lunarMonthOptions = useMemo(() => getLunarMonthsInYear(lunarYear), [lunarYear]);
  const lunarMonthItems = useMemo(() => lunarMonthOptions.map((m) => ({ label: m.label, value: m.isLeap ? -m.month : m.month })), [lunarMonthOptions]);
  const lunarDayItems = useMemo(() => {
    const maxDays = lunarIsLeap ? getLunarLeapDays(lunarYear) : getLunarMonthDays(lunarYear, lunarMonth);
    return Array.from({ length: maxDays }, (_, idx) => ({ label: LUNAR_DAY_NAMES[idx] || `${idx + 1}日`, value: idx + 1 }));
  }, [lunarYear, lunarMonth, lunarIsLeap]);

  const handleLunarYearChange = (newY: number) => {
    setLunarYear(newY);
    const leap = getLunarLeapMonth(newY);
    const safeIsLeap = lunarIsLeap && leap === lunarMonth;
    setLunarIsLeap(safeIsLeap);
    const s = lunarToSolar(newY, lunarMonth, lunarDay, safeIsLeap);
    applyDate(s.solarYear, s.solarMonth, s.solarDay);
  };

  const handleLunarMonthChange = (encodedMonthVal: number) => {
    const isLeapVal = encodedMonthVal < 0;
    const actualMonth = Math.abs(encodedMonthVal);
    setLunarIsLeap(isLeapVal);
    setLunarMonth(actualMonth);
    const s = lunarToSolar(lunarYear, actualMonth, lunarDay, isLeapVal);
    applyDate(s.solarYear, s.solarMonth, s.solarDay);
  };

  const handleLunarDayChange = (newD: number) => {
    setLunarDay(newD);
    const s = lunarToSolar(lunarYear, lunarMonth, newD, lunarIsLeap);
    applyDate(s.solarYear, s.solarMonth, s.solarDay);
  };

  const handleCurrentTime = () => {
    const now = new Date();
    const targetZone = zone?.trim() || localZoneOffset(now);
    let civil: { date: string; time: string };
    try { civil = chartZoneCurrentCivil(now, targetZone); }
    catch { civil = chartZoneCurrentCivil(now, localZoneOffset(now)); }
    const d = readDate(civil.date);
    const t = readClock(civil.time);
    if (d) applyDate(d.year, d.month, d.day);
    if (t) applyClock(t.hour, t.minute, t.second);
  };

  const inputProblem = () => !enteredDate
    ? "请输入真实民用日期：4或5位年份，公元前加负号；没有公元0年，1582年10月5日至14日不存在。"
    : !enteredClock ? "请输入有效钟表时刻（HH:mm:ss），小时0–23，分秒0–59。" : "";

  const shiftSeconds = (deltaSeconds: number) => {
    const problem = inputProblem();
    if (problem) { setInputError(problem); return; }
    let total = hour * 3600 + minute * 60 + second + deltaSeconds;
    if (total < 0 || total >= 86400) {
      const dayDelta: 1 | -1 = total < 0 ? -1 : 1;
      total = ((total % 86400) + 86400) % 86400;
      const next = shiftAstroCivilTime(dateText(year, month, day), clockText(0, 0, 0), "1d", dayDelta);
      const d = readDate(next.date);
      if (d) applyDate(d.year, d.month, d.day);
    }
    applyClock(Math.floor(total / 3600), Math.floor((total % 3600) / 60), total % 60);
  };

  const stepCivil = (step: AstroCivilStep, direction: 1 | -1) => {
    const problem = inputProblem();
    if (problem) { setInputError(problem); return; }
    const next = shiftAstroCivilTime(dateText(year, month, day), clockText(hour, minute, second), step, direction);
    const parts = readDate(next.date);
    const clock = readClock(next.time);
    if (!parts || !clock) { setInputError("日期超出4或5位年份范围。"); return; }
    applyDate(parts.year, parts.month, parts.day);
    applyClock(clock.hour, clock.minute, clock.second);
  };
  const handleStep = (field: DateTimeStepField, delta: number) => {
    const steps: Record<DateTimeStepField, AstroCivilStep> = { year: "1y", month: "1mo", day: "1d", hour: "1h", minute: "10m" };
    stepCivil(steps[field], delta < 0 ? -1 : 1);
  };

  const dateFormatted = dateText(year, month, day);
  const timeFormatted = clockText(hour, minute, second);
  const currentLunar = useMemo(() => localPreview ? solarToLunar(year, month, day) : null, [localPreview, year, month, day]);
  const zodiac = useMemo(() => localPreview ? getZodiacSign(dateFormatted) : "", [localPreview, dateFormatted]);
  const solarTimeInfo = useMemo(() => localPreview ? computeTrueSolarTime(dateFormatted, timeFormatted, longitude) : null,
    [localPreview, dateFormatted, timeFormatted, longitude]);
  const isHistoricalDst = useMemo(() => localPreview && isChinaHistoricalDST(dateFormatted), [localPreview, dateFormatted]);

  const handleAdoptTrueSolarTime = () => {
    if (!solarTimeInfo) return;
    const date = parseCivilInputDate(solarTimeInfo.trueSolarDateStr);
    const clock = readClock(solarTimeInfo.trueSolarTimeStr);
    if (date && clock) { applyDate(date.year, date.month, date.day); applyClock(clock.hour, clock.minute, clock.second); }
  };
  const handleConfirm = () => {
    const problem = inputProblem();
    if (problem) { setInputError(problem); return; }
    onConfirm(dateFormatted, timeFormatted);
  };

  return (
    <WheelPickerDialog open={isOpen} onCancel={onCancel} label={timeLabels.pickerTitle}>
      {/* Header Bar */}
      <div className="wheel-picker-header">
        <ShadcnButton type="button" variant="ghost" size="sm" className="picker-btn-cancel" onClick={onCancel}>
          取消
        </ShadcnButton>

        <RadioGroup className="picker-mode-switch" aria-label="排盘输入精度模式" value={mode}
          onValueChange={(value) => setMode(value as "common" | "pro")}>
          <RadioGroupItem variant="segment" value="common" nativeButton render={<button type="button" />}
            className={`mode-btn ${mode === "common" ? "active" : ""}`}>
            通用
          </RadioGroupItem>
          <RadioGroupItem variant="segment" value="pro" nativeButton render={<button type="button" />}
            className={`mode-btn ${mode === "pro" ? "active" : ""}`}>
            专业
          </RadioGroupItem>
        </RadioGroup>

        <WheelPickerConfirmButton type="button" variant="default" size="sm" className="picker-btn-confirm" onClick={handleConfirm}>
          确定
        </WheelPickerConfirmButton>
      </div>

      {/* Calendar Tabs (公历 · 农历 · 干支) */}
      <RadioGroup liquidTabs className="wheel-picker-tabs" aria-label="日期历法" value={calendarTab}
        onValueChange={(value) => handleSwitchTab(value as "solar" | "lunar" | "ganzhi")}>
        {([["solar", "公历", false], ["lunar", "农历", !localPreview], ["ganzhi", "干支", !localPreview]] as const).map(([key, label, disabled]) => (
          <RadioGroupItem key={key} variant="segment" value={key} nativeButton render={<button type="button" />}
            className={`tab-item ${calendarTab === key ? "active" : ""}`}
            onClick={() => { if (calendarTab === key) handleSwitchTab(key); }}
            disabled={disabled}>
            {label}
          </RadioGroupItem>
        ))}
      </RadioGroup>

      {/* Sub Info Row */}
      <div className="wheel-picker-subbar">
        <div className="subbar-text">
          <span>
            {calendarTab === "lunar"
              ? `农历：${currentLunar?.lunarYear}年 ${currentLunar?.lunarMonthStr} ${currentLunar?.lunarDayStr}`
              : `公历：${dateFormatted}`}
          </span>
          {currentLunar && <span className="subbar-meta">
            {currentLunar.ganzhiYear}年·{currentLunar.ganzhiMonth}月·{currentLunar.ganzhiDay}日 · 生肖{currentLunar.shengXiao} · {zodiac}
          </span>}
        </div>
        <ShadcnButton type="button" variant="pill" size="xs" className="current-time-pill-btn"
          onClick={handleCurrentTime} title={zone ? `一键对齐 ${zone} 当前时刻` : "一键对齐当前时刻"}>
          当前时刻
        </ShadcnButton>
      </div>

      <div className="grid shrink-0 gap-2 px-4 py-2.5">
        <div className="grid grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] gap-2.5">
          <label className="grid min-w-0 gap-1 text-xs">
            民用日期
            <ShadcnInput className="xy-input w-full min-w-0" aria-label="民用日期" type="text" value={dateInput}
              onChange={event => handleDateInput(event.target.value)} placeholder="-0044-03-15" aria-invalid={!enteredDate} />
          </label>
          <label className="grid min-w-0 gap-1 text-xs">
            钟表时刻（含秒）
            <ShadcnInput className="xy-input w-full min-w-0" aria-label="钟表时刻（含秒）" type="text" value={timeInput}
              onChange={event => handleTimeInput(event.target.value)} placeholder="12:00:00" inputMode="text" aria-invalid={!enteredClock} />
          </label>
        </div>
        <small className="leading-normal text-xy-text-secondary">
          4或5位年份，公元前加负号；1582-10-15以前用儒略历，无公元0年。
          {!localPreview && "农历、干支与校时预览仅用于1900-01-31至2050年的日期。"}
        </small>
        {inputError && <div role="alert" className="text-xs text-xy-danger">{inputError}</div>}
      </div>

      {solarTimeInfo && (isHistoricalDst || allowTrueSolarTime) && (
        <DateTimeTelemetryBar
          solarTimeInfo={solarTimeInfo}
          isHistoricalDst={isHistoricalDst}
          allowTrueSolarTime={allowTrueSolarTime}
          longitude={longitude}
          onDeductDstHour={() => stepCivil("1h", -1)}
          onAdoptTrueSolarTime={handleAdoptTrueSolarTime}
        />
      )}

      {mode === "pro" ? (
        <DateTimeProPrecisionPanel
          zone={zone}
          longitude={longitude}
          dateFormatted={dateFormatted}
          timeFormatted={timeFormatted}
          onShiftSeconds={shiftSeconds}
          onZeroSeconds={() => applyClock(hour, minute, 0)}
          onStep={handleStep}
        />
      ) : calendarTab === "ganzhi" ? (
        <DateTimeGanZhiBoard
          currentLunar={currentLunar}
          hour={hour}
          minute={minute}
          onSelectHour={(h) => applyClock(h, 0, 0)}
        />
      ) : (
        <DateTimeWheelColumns
          calendarTab={calendarTab}
          yearPickerTitle={timeLabels.yearPickerTitle}
          colPrefix={colPrefix}
          year={year}
          month={month}
          day={day}
          hour={hour}
          minute={minute}
          yearItems={yearItems}
          dayItems={dayItems}
          lunarYear={lunarYear}
          lunarMonth={lunarMonth}
          lunarDay={lunarDay}
          lunarIsLeap={lunarIsLeap}
          lunarMonthItems={lunarMonthItems}
          lunarDayItems={lunarDayItems}
          onSolarDateChange={applyDate}
          onLunarYearChange={handleLunarYearChange}
          onLunarMonthChange={handleLunarMonthChange}
          onLunarDayChange={handleLunarDayChange}
          onHourChange={(value) => applyClock(value, minute, second)}
          onMinuteChange={(value) => applyClock(hour, value, second)}
        />
      )}

      {mode === "common" && (
        <div className="wheel-picker-stepper-strip max-[600px]:hidden" role="toolbar" aria-label="快捷微调">
          <span className="stepper-tip">快捷微调:</span>
          {STEP_BUTTONS.map(({ field, delta, label, title }) => (
            <ShadcnButton key={label} variant="toolbar" size="xs" type="button" onClick={() => handleStep(field, delta)} title={title}>{label}</ShadcnButton>
          ))}
        </div>
      )}

      <div className="wheel-picker-summary-footer">
        <span className="summary-date-tag">{dateInput} {timeInput}</span>
        {currentLunar && (
          <span className="summary-ganzhi-tag">
            农历 {currentLunar.lunarYear}年 {currentLunar.lunarMonthStr} {currentLunar.lunarDayStr}
          </span>
        )}
        {zodiac && <span className="summary-sign-tag">✦ {zodiac}</span>}
      </div>
    </WheelPickerDialog>
  );
});
