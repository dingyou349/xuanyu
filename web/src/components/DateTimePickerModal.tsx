import { Button as ShadcnButton } from "@/components/ui/button";
import { Input as ShadcnInput } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { useState, useMemo, useEffect, memo } from "react";
import { WheelPickerDialog,WheelPickerConfirmButton } from "./WheelPickerDialog";
import { WheelColumn } from "./ScrollWheelPicker";
import { getZodiacSign } from "../profile/profileManager";
import {
  solarToLunar,
  lunarToSolar,
  getLunarLeapMonth,
  getLunarLeapDays,
  getLunarMonthDays,
  getLunarMonthsInYear,
  computeTrueSolarTime,
  LUNAR_DAY_NAMES,
  TIAN_GAN,
  DI_ZHI,
} from "../utils/lunarSolarUtils";
import { isChinaHistoricalDST } from "../data/chinaRegions";
import {
  astroYear, civilMonthDays, formatCivilDate, parseCivilInputDate,
} from "../platform/calendar/civilCalendar";
import { shiftAstroCivilTime, type AstroCivilStep } from "../renderers/astroSettings/astroCivilStep";

export interface DateTimePickerValue {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second?: number;
}

export interface DateTimePickerModalProps {
  isOpen: boolean;
  initialValue?: {
    date: string; // "YYYY-MM-DD"
    time: string; // "HH:MM:SS" or "HH:MM"
  };
  longitude?: number; // 东经经度，用于精准推算真太阳时与经度差 (默认 120.0 北京时间中央经线)
  onConfirm: (dateStr: string, timeStr: string) => void;
  onCancel: () => void;
}

// Format number with leading zero
function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function dateText(year: number, month: number, day: number): string {
  return formatCivilDate(astroYear(year), month, day);
}
function readClock(value: string) {
  const match = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(value.trim());
  if (!match) return null;
  const [hour, minute, second] = [Number(match[1]), Number(match[2]), Number(match[3] || 0)];
  return hour <= 23 && minute <= 59 && second <= 59 ? { hour, minute, second } : null;
}
function clockText(hour: number, minute: number, second: number): string {
  return `${pad2(hour)}:${pad2(minute)}:${pad2(second)}`;
}
function readDate(value: string) {
  return /^-?\d{4,5}[-/]\d{1,2}[-/]\d{1,2}$/.test(value.trim()) ? parseCivilInputDate(value) : null;
}
// This local preview table covers 1900-01-31 through 2050. Historical
// birth inputs still go to the real calculation engine without this preview.
function hasLocalPreview(year: number, month: number, day: number) {
  return year >= 1900 && year <= 2050 && (year !== 1900 || month > 1 || day >= 31);
}

const SHICHEN_LIST = [
  { name: "子时", range: "23:00-01:00", hour: 0 },
  { name: "丑时", range: "01:00-03:00", hour: 2 },
  { name: "寅时", range: "03:00-05:00", hour: 4 },
  { name: "卯时", range: "05:00-07:00", hour: 6 },
  { name: "辰时", range: "07:00-09:00", hour: 8 },
  { name: "巳时", range: "09:00-11:00", hour: 10 },
  { name: "午时", range: "11:00-13:00", hour: 12 },
  { name: "未时", range: "13:00-15:00", hour: 14 },
  { name: "申时", range: "15:00-17:00", hour: 16 },
  { name: "酉时", range: "17:00-19:00", hour: 18 },
  { name: "戌时", range: "19:00-21:00", hour: 20 },
  { name: "亥时", range: "21:00-23:00", hour: 22 },
];

export const DateTimePickerModal = memo(function DateTimePickerModal({
  isOpen,
  initialValue,
  longitude = 120.0,
  onConfirm,
  onCancel,
}: DateTimePickerModalProps) {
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

  // Solar options
  const yearItems = useMemo(() => {
    const start = year >= 1900 && year <= 2050 ? 1900 : Math.max(-99999, year - 75);
    const end = year >= 1900 && year <= 2050 ? 2050 : Math.min(99999, year + 75);
    const items = [];
    for (let y = start; y <= end; y++) if (y !== 0) items.push({ label: `${y}`, value: y });
    return items;
  }, [year]);

  const monthItems = useMemo(() => {
    const items = [];
    for (let m = 1; m <= 12; m++) {
      items.push({ label: `${m}月`, value: m });
    }
    return items;
  }, []);

  const dayItems = useMemo(() => civilMonthDays(year, month).map(value => ({ label: `${value}日`, value })), [year, month]);

  const hourItems = useMemo(() => {
    const items = [];
    for (let h = 0; h <= 23; h++) {
      items.push({ label: `${h}时`, value: h });
    }
    return items;
  }, []);

  const minuteItems = useMemo(() => {
    const items = [];
    for (let min = 0; min <= 59; min++) {
      items.push({ label: `${min}分`, value: min });
    }
    return items;
  }, []);

  // Lunar Wheel Options
  const lunarYearItems = useMemo(() => {
    const items = [];
    for (let y = 1900; y <= 2050; y++) {
      const yOffset = (y - 4) % 60;
      const gz = `${TIAN_GAN[(yOffset % 10 + 10) % 10]}${DI_ZHI[(yOffset % 12 + 12) % 12]}`;
      items.push({ label: `${y}年 ${gz}`, value: y });
    }
    return items;
  }, []);

  const lunarMonthOptions = useMemo(() => {
    return getLunarMonthsInYear(lunarYear);
  }, [lunarYear]);

  const lunarMonthItems = useMemo(() => {
    return lunarMonthOptions.map((m) => ({
      label: m.label,
      value: m.isLeap ? -m.month : m.month,
    }));
  }, [lunarMonthOptions]);

  const lunarDayItems = useMemo(() => {
    const maxDays = lunarIsLeap
      ? getLunarLeapDays(lunarYear)
      : getLunarMonthDays(lunarYear, lunarMonth);
    const items = [];
    for (let d = 1; d <= maxDays; d++) {
      items.push({
        label: LUNAR_DAY_NAMES[d - 1] || `${d}日`,
        value: d,
      });
    }
    return items;
  }, [lunarYear, lunarMonth, lunarIsLeap]);

  // When lunar wheels change, propagate to solar date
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
    applyDate(now.getFullYear(), now.getMonth() + 1, now.getDate());
    applyClock(now.getHours(), now.getMinutes(), now.getSeconds());
  };

  const inputProblem = () => !enteredDate
    ? "请输入真实民用日期：4或5位年份，公元前加负号；没有公元0年，1582年10月5日至14日不存在。"
    : !enteredClock ? "请输入有效钟表时刻（HH:mm:ss），小时0–23，分秒0–59。" : "";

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
  const handleStep = (field: "year" | "month" | "day" | "hour" | "minute", delta: number) => {
    const steps: Record<typeof field, AstroCivilStep> = { year: "1y", month: "1mo", day: "1d", hour: "1h", minute: "10m" };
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
  const handleDeductDstHour = () => stepCivil("1h", -1);
  const handleConfirm = () => {
    const problem = inputProblem();
    if (problem) { setInputError(problem); return; }
    onConfirm(dateFormatted, timeFormatted);
  };

  return (
    <WheelPickerDialog open={isOpen} onCancel={onCancel} label="出生日期与时刻滚动选择器">
        {/* Header Bar */}
        <div className="wheel-picker-header">
          <ShadcnButton unstyled type="button" className="picker-btn-cancel" onClick={onCancel}>
            取消
          </ShadcnButton>

          <RadioGroup className="picker-mode-switch" aria-label="排盘输入精度模式" value={mode}
            onValueChange={(value) => setMode(value as "common" | "pro")}>
            <RadioGroupItem variant="segment" value="common" nativeButton render={<button type="button" />}
              className={`mode-btn ${mode === "common" ? "active" : ""}`}
            >
              通用
            </RadioGroupItem>
            <RadioGroupItem variant="segment" value="pro" nativeButton render={<button type="button" />}
              className={`mode-btn ${mode === "pro" ? "active" : ""}`}
            >
              专业
            </RadioGroupItem>
          </RadioGroup>

          <WheelPickerConfirmButton unstyled type="button" className="picker-btn-confirm" onClick={handleConfirm}>
            确定
          </WheelPickerConfirmButton>
        </div>

        {/* Calendar Tabs (公历 · 农历 · 干支) */}
        <RadioGroup liquidTabs className="wheel-picker-tabs" aria-label="日期历法" value={calendarTab}
          onValueChange={(value) => handleSwitchTab(value as "solar" | "lunar" | "ganzhi")}>
          <RadioGroupItem variant="segment" value="solar" nativeButton render={<button type="button" />}
            className={`tab-item ${calendarTab === "solar" ? "active" : ""}`}
            onClick={() => { if (calendarTab === "solar") handleSwitchTab("solar"); }}
          >
            公历
          </RadioGroupItem>
          <RadioGroupItem variant="segment" value="lunar" nativeButton render={<button type="button" />}
            className={`tab-item ${calendarTab === "lunar" ? "active" : ""}`}
            onClick={() => { if (calendarTab === "lunar") handleSwitchTab("lunar"); }}
            disabled={!localPreview}
          >
            农历
          </RadioGroupItem>
          <RadioGroupItem variant="segment" value="ganzhi" nativeButton render={<button type="button" />}
            className={`tab-item ${calendarTab === "ganzhi" ? "active" : ""}`}
            onClick={() => { if (calendarTab === "ganzhi") handleSwitchTab("ganzhi"); }}
            disabled={!localPreview}
          >
            干支
          </RadioGroupItem>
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
          <ShadcnButton unstyled
            type="button"
            className="current-time-pill-btn"
            onClick={handleCurrentTime}
            title="一键对齐系统当前时刻"
          >
            当前时刻
          </ShadcnButton>
        </div>

        <div style={{ padding: "10px 16px", display: "grid", gap: 8, flexShrink: 0 }}>
          <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1.35fr) minmax(0, 1fr)", gap: 10 }}>
            <label style={{ minWidth: 0, display: "grid", gap: 5, fontSize: 12 }}>
              民用日期
              <ShadcnInput unstyled className="xy-input" aria-label="民用日期" type="text" value={dateInput}
                onChange={event => handleDateInput(event.target.value)} placeholder="-0044-03-15"
                aria-invalid={!enteredDate} style={{ width: "100%", minWidth: 0, boxSizing: "border-box" }} />
            </label>
            <label style={{ minWidth: 0, display: "grid", gap: 5, fontSize: 12 }}>
              钟表时刻（含秒）
              <ShadcnInput unstyled className="xy-input" aria-label="钟表时刻（含秒）" type="text" value={timeInput}
                onChange={event => handleTimeInput(event.target.value)} placeholder="12:00:00" inputMode="text"
                aria-invalid={!enteredClock} style={{ width: "100%", minWidth: 0, boxSizing: "border-box" }} />
            </label>
          </div>
          <small style={{ color: "var(--text-secondary)", lineHeight: 1.5 }}>
            4或5位年份，公元前加负号；1582-10-15以前用儒略历，无公元0年。
            {!localPreview && "农历、干支与校时预览仅用于1900-01-31至2050年的日期。"}
          </small>
          {inputError && <div role="alert" style={{ color: "var(--xy-danger)", fontSize: 12 }}>{inputError}</div>}
        </div>

        {/* Historical DST and True Solar Time Banner */}
        {solarTimeInfo && <div className="picker-advanced-telemetry-bar">
          {isHistoricalDst && (
            <div className="dst-alert-tag" title="1986-1991年中国实行夏令时，当时时钟拨快1小时">
              <span>处于历史夏令时期间</span>
              <ShadcnButton unstyled
                type="button"
                className="dst-quick-action-btn"
                onClick={handleDeductDstHour}
                title="将钟表时间自动减1小时"
              >
                扣减1小时
              </ShadcnButton>
            </div>
          )}

          <div className="solar-time-status-pill">
            <span className="solar-label">
              真太阳时校正 (经度 {longitude.toFixed(1)}°): <strong>{solarTimeInfo.formattedOffset}</strong>
            </span>
            <span className="solar-preview">
              ≈ {solarTimeInfo.trueSolarTimeStr.slice(0, 5)}
            </span>
            <ShadcnButton unstyled
              type="button"
              className="solar-apply-btn"
              onClick={handleAdoptTrueSolarTime}
              title="采用校正后的真太阳时"
            >
              采用校正
            </ShadcnButton>
          </div>
        </div>}

        {/* 5-Column Roller Wheels or GanZhi Quick Grid */}
        {mode === "common" && (calendarTab === "ganzhi" ? (
          <div className="picker-ganzhi-interactive-board">
            <div className="ganzhi-pillars-display">
              <div className="pillar-box">
                <span className="p-label">年柱</span>
                <strong className="p-val">{currentLunar?.ganzhiYear}</strong>
                <small className="p-sub">{currentLunar?.shengXiao}年</small>
              </div>
              <div className="pillar-box">
                <span className="p-label">月柱</span>
                <strong className="p-val">{currentLunar?.ganzhiMonth}</strong>
                <small className="p-sub">{currentLunar?.lunarMonthStr}</small>
              </div>
              <div className="pillar-box">
                <span className="p-label">日柱</span>
                <strong className="p-val">{currentLunar?.ganzhiDay}</strong>
                <small className="p-sub">{currentLunar?.lunarDayStr}</small>
              </div>
              <div className="pillar-box">
                <span className="p-label">时辰</span>
                <strong className="p-val">{DI_ZHI[Math.floor((hour + 1) / 2) % 12]}时</strong>
                <small className="p-sub">{pad2(hour)}:{pad2(minute)}</small>
              </div>
            </div>

            <RadioGroup className="shichen-picker-grid" aria-label="十二时辰快速定位"
              value={SHICHEN_LIST[Math.floor((hour + 1) / 2) % 12].name}
              onValueChange={(value) => {
                const selected = SHICHEN_LIST.find((sc) => sc.name === value);
                if (selected) applyClock(selected.hour, 0, 0);
              }}>
              {SHICHEN_LIST.map((sc) => {
                const isActive = Math.floor((hour + 1) / 2) % 12 === Math.floor((sc.hour + 1) / 2) % 12;
                return (
                  <RadioGroupItem variant="segment" value={sc.name} nativeButton render={<button type="button" />}
                    key={sc.name}
                    className={`shichen-btn ${isActive ? "active" : ""}`}
                    onClick={() => { if (isActive) applyClock(sc.hour, 0, 0); }}
                    aria-label={`${sc.name} ${sc.range}`}
                  >
                    <span>{sc.name}</span>
                    <small>{sc.range.slice(0, 5)}</small>
                  </RadioGroupItem>
                );
              })}
            </RadioGroup>
          </div>
        ) : calendarTab === "lunar" ? (
          <div className="wheel-picker-columns-grid">
            <WheelColumn
              items={lunarYearItems}
              value={lunarYear}
              onChange={handleLunarYearChange}
              ariaLabel="出生年份选择"
              className="col-year"
            />
            <WheelColumn
              items={lunarMonthItems}
              value={lunarIsLeap ? -lunarMonth : lunarMonth}
              onChange={handleLunarMonthChange}
              ariaLabel="出生月份选择"
              className="col-month"
            />
            <WheelColumn
              items={lunarDayItems}
              value={lunarDay}
              onChange={handleLunarDayChange}
              ariaLabel="出生日期选择"
              className="col-day"
            />
            <WheelColumn
              items={hourItems}
              value={hour}
              onChange={value => applyClock(value, minute, second)}
              ariaLabel="出生小时选择"
              className="col-hour"
            />
            <WheelColumn
              items={minuteItems}
              value={minute}
              onChange={value => applyClock(hour, value, second)}
              ariaLabel="出生分钟选择"
              className="col-minute"
            />
          </div>
        ) : (
          <div className="wheel-picker-columns-grid">
            <WheelColumn
              items={yearItems}
              value={year}
              onChange={value => applyDate(value, month, day)}
              ariaLabel="出生年份选择"
              className="col-year"
            />
            <WheelColumn
              items={monthItems}
              value={month}
              onChange={value => applyDate(year, value, day)}
              ariaLabel="出生月份选择"
              className="col-month"
            />
            <WheelColumn
              items={dayItems}
              value={day}
              onChange={value => applyDate(year, month, value)}
              ariaLabel="出生日期选择"
              className="col-day"
            />
            <WheelColumn
              items={hourItems}
              value={hour}
              onChange={value => applyClock(value, minute, second)}
              ariaLabel="出生小时选择"
              className="col-hour"
            />
            <WheelColumn
              items={minuteItems}
              value={minute}
              onChange={value => applyClock(hour, value, second)}
              ariaLabel="出生分钟选择"
              className="col-minute"
            />
          </div>
        ))}

        {/* PC Quick Steppers / Shortcut Bar */}
        <div className="wheel-picker-stepper-strip" role="toolbar" aria-label="PC快捷微调">
          <span className="stepper-tip">快捷微调:</span>
          <ShadcnButton unstyled type="button" onClick={() => handleStep("year", -1)} title="减1年">-1年</ShadcnButton>
          <ShadcnButton unstyled type="button" onClick={() => handleStep("year", 1)} title="加1年">+1年</ShadcnButton>
          <ShadcnButton unstyled type="button" onClick={() => handleStep("month", -1)} title="减1月">-1月</ShadcnButton>
          <ShadcnButton unstyled type="button" onClick={() => handleStep("month", 1)} title="加1月">+1月</ShadcnButton>
          <ShadcnButton unstyled type="button" onClick={() => handleStep("day", -1)} title="减1天">-1天</ShadcnButton>
          <ShadcnButton unstyled type="button" onClick={() => handleStep("day", 1)} title="加1天">+1天</ShadcnButton>
          <ShadcnButton unstyled type="button" onClick={() => handleStep("hour", -1)} title="减1小时">-1时</ShadcnButton>
          <ShadcnButton unstyled type="button" onClick={() => handleStep("hour", 1)} title="加1小时">+1时</ShadcnButton>
          <ShadcnButton unstyled type="button" onClick={() => handleStep("minute", -10)} title="减10分钟">-10分</ShadcnButton>
          <ShadcnButton unstyled type="button" onClick={() => handleStep("minute", 10)} title="加10分钟">+10分</ShadcnButton>
        </div>

        {/* Selection Summary Footer */}
        <div className="wheel-picker-summary-footer">
          <span className="summary-date-tag">
            {dateInput} {timeInput}
          </span>
          {currentLunar && <span className="summary-ganzhi-tag">
            农历 {currentLunar.lunarYear}年 {currentLunar.lunarMonthStr} {currentLunar.lunarDayStr}
          </span>}
          {zodiac && <span className="summary-sign-tag">✦ {zodiac}</span>}
        </div>
    </WheelPickerDialog>
  );
});
