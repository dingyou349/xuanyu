import { Clock } from "lucide-react";
import { CivilTimeStepper } from "../../components/time/CivilTimeControls";
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { astroYear, civilMonthDays, civilPartsFromWallMs, civilWallMs, civilYmdExists, displayYear } from "../../platform/calendar/civilCalendar";
import { FieldSelect } from "../../components/shared";
import { Input } from "../../components/ui/input";
import { Button } from "../../components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "../../components/ui/popover";
import "./divination-time-field.css";
import type { AstroCivilStep } from "./civilTime";

export interface DivinationMoment { date: string; time: string; zone: string }
type Parts = { year: number; month: number; day: number; hour: number; minute: number; second: number; zone: string };
type ScrubUnit = "year" | "month" | "day" | "hour" | "minute" | "second";
type Scrub = { unit: ScrubUnit; base: Parts; x: number; y: number; x0: number; y0: number; acc: number; steps: number; active: boolean; pointerId: number; emitted: Set<string>; lastEmitted: string };
type Props = {
  label: string;
  triggerLabel?: string;
  displayText?: string;
  value: DivinationMoment;
  onCommit: (value: DivinationMoment) => void;
  onDraftChange?: (value: DivinationMoment) => void;
  onQuickCommit?: (value: DivinationMoment) => void;
  step?: AstroCivilStep;
  onStepChange?: (step: AstroCivilStep) => void;
  onShift?: (direction: 1 | -1) => void;
  onNow?: () => void;
  showZone?: boolean;
  showSeconds?: boolean;
  presentation?: "popover" | "inline";
  precision?: "year" | "month" | "date" | "minute" | "second";
  stepOptions?: readonly AstroCivilStep[];
  yearRange?: readonly [first: number, last: number];
};

const CIVIL_YEAR_RANGE = [-999999, 999999] as const;

const zones = ["+00:00", "+01:00", "+02:00", "+03:00", "+04:00", "+04:30", "+05:00", "+05:30", "+06:00", "+07:00", "+08:00", "+09:00", "+10:00", "+11:00", "+12:00", "-01:00", "-02:00", "-03:00", "-04:00", "-04:30", "-05:00", "-05:30", "-06:00", "-07:00", "-07:30", "-08:00", "-09:00", "-10:00", "-11:00"];
const pad2 = (n: number) => String(n).padStart(2, "0");
const scrubPitch: Record<ScrubUnit, number> = {year:6, month:18, day:12, hour:12, minute:6, second:6};
const partsKey = (p: Parts) => JSON.stringify([p.year,p.month,p.day,p.hour,p.minute,p.second,p.zone]);

function scrubParts(base: Parts, unit: ScrubUnit, steps: number): Parts | null {
  if (unit === "year" || unit === "month") {
    const months = astroYear(base.year) * 12 + base.month - 1 + steps * (unit === "year" ? 12 : 1);
    const year = displayYear(Math.floor(months / 12)), month = ((months % 12) + 12) % 12 + 1;
    if (Math.abs(year) > 999999) return null;
    const days = civilMonthDays(year, month);
    if (!days.length) return null;
    const day = Math.min(base.day, days[days.length - 1]);
    const validDay = days.includes(day) ? day : steps >= 0 ? days.find(value => value >= day) : days.findLast(value => value <= day);
    return validDay === undefined ? null : {...base, year, month, day:validDay};
  }
  const duration = {day:86400000, hour:3600000, minute:60000, second:1000}[unit];
  const next = civilPartsFromWallMs(civilWallMs(base.year,base.month,base.day,base.hour,base.minute,base.second) + steps * duration);
  if (!next || Math.abs(next.year) > 999999 || !civilYmdExists(next.year,next.month,next.day)) return null;
  return {year:next.year, month:next.month, day:next.day, hour:next.hour, minute:next.minute, second:next.second, zone:base.zone};
}

function readParts(value: DivinationMoment): Parts | null {
  const d = /^([+-]?\d{1,6})[-/](\d{1,2})[-/](\d{1,2})$/.exec(value.date.trim());
  const t = /^(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?$/.exec(value.time.trim());
  if (!d || !t) return null;
  const [year, month, day, hour, minute, second] = [Number(d[1]), Number(d[2]), Number(d[3]), Number(t[1]), Number(t[2]), Number(t[3] || 0)];
  if (!civilYmdExists(year, month, day) || hour > 23 || minute > 59 || second > 59) return null;
  return { year, month, day, hour, minute, second, zone: value.zone };
}

function asMoment(parts: Parts): DivinationMoment {
  const year = `${parts.year < 0 ? "-" : ""}${String(Math.abs(parts.year)).padStart(4, "0")}`;
  return { date: `${year}-${pad2(parts.month)}-${pad2(parts.day)}`, time: `${pad2(parts.hour)}:${pad2(parts.minute)}:${pad2(parts.second)}`, zone: parts.zone };
}

function quickDigits(raw: string): string {
  return raw.replace(/[０-９]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0xff10 + 48)).replace(/\D/g, "").slice(0, 14);
}

function quickMoment(digits: string, zone: string): DivinationMoment | string {
  const s = digits.padEnd(14, "0");
  const year = Number(s.slice(0, 4)), month = Number(s.slice(4, 6)) || 1, day = Number(s.slice(6, 8)) || 1;
  const hour = Number(s.slice(8, 10)), minute = Number(s.slice(10, 12)), second = Number(s.slice(12, 14));
  if (!year) return "年份不能为 0000";
  if (month > 12) return `月份须在 01–12（输入 ${pad2(month)}）`;
  const days = civilMonthDays(year, month);
  const lastDay = days.at(-1);
  if (lastDay !== undefined && day > lastDay) return `${year} 年 ${month} 月只有 ${lastDay} 天（输入 ${pad2(day)}）`;
  if (!days.includes(day)) return `${year} 年 ${month} 月没有 ${pad2(day)} 日`;
  if (hour > 23) return `小时须在 00–23（输入 ${pad2(hour)}）`;
  if (minute > 59) return `分钟须在 00–59（输入 ${pad2(minute)}）`;
  if (second > 59) return `秒须在 00–59（输入 ${pad2(second)}）`;
  return asMoment({ year, month, day, hour, minute, second, zone });
}

/** A shared civil-time editor. The host decides when a draft triggers calculation. */
export function DivinationTimeField({ label, triggerLabel, displayText, value, onCommit, onDraftChange, onQuickCommit,
  step, onStepChange, onShift, onNow, showZone = true, showSeconds = true, precision = "second", presentation = "popover",
  stepOptions, yearRange = CIVIL_YEAR_RANGE }: Props) {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [parts, setParts] = useState<Parts | null>(() => readParts(value));
  const [yearDraft, setYearDraft] = useState(() => parts ? String(Math.abs(parts.year)) : "");
  const editor = useRef<HTMLDivElement>(null);
  const partsRef = useRef(parts);
  const yearEditing = useRef(false);
  const closing = useRef(false);
  const composing = useRef(false);
  const scrub = useRef<Scrub | null>(null);
  const scrubTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const detachScrub = useRef<(() => void) | null>(null);
  const suppressClick = useRef(false);
  const onEdit = onDraftChange ?? onCommit;
  const onEditRef = useRef(onEdit); onEditRef.current = onEdit;
  const [scrubUnit, setScrubUnit] = useState<ScrubUnit | null>(null);
  const validYear = (year: number) => Number.isInteger(year) && year !== 0 && year >= yearRange[0] && year <= yearRange[1];
  const maxYear = parts && parts.year < 0 ? Math.abs(yearRange[0]) : yearRange[1];

  useEffect(() => {
    const next = readParts(value);
    if (next && scrub.current?.emitted.has(partsKey(next))) return;
    if (scrub.current) { detachScrub.current?.(); scrub.current = null; setScrubUnit(null); }
    partsRef.current = next; setParts(next);
    if (!yearEditing.current && next) setYearDraft(String(Math.abs(next.year)));
  }, [value.date, value.time, value.zone]);

  useEffect(() => () => { detachScrub.current?.(); }, []);

  useEffect(() => {
    if (open || presentation === "inline" || !scrub.current) return;
    detachScrub.current?.(); scrub.current = null; setScrubUnit(null);
    const next = readParts(value);
    partsRef.current = next; setParts(next);
    if (next && !yearEditing.current) setYearDraft(String(Math.abs(next.year)));
  }, [open, presentation]);

  const scrubDown = (event: ReactPointerEvent<HTMLDivElement>, unit: ScrubUnit) => {
    const host = event.currentTarget;
    if (event.button !== 0 || scrub.current || host.querySelector('[aria-expanded="true"]')) return;
    const input = host.querySelector("input");
    if (unit === "year" && input && document.activeElement === input) return;
    event.preventDefault(); event.stopPropagation();
    if (unit !== "year" && yearEditing.current && !flushYear()) return;
    const base = partsRef.current;
    if (!base) return;
    const state: Scrub = {unit, base:{...base}, x:event.clientX, y:event.clientY, x0:event.clientX, y0:event.clientY, acc:0, steps:0, active:false, pointerId:event.pointerId, emitted:new Set([partsKey(base)]), lastEmitted:partsKey(base)};
    scrub.current = state;
    try { host.setPointerCapture(event.pointerId); } catch { /* Window listeners remain active. */ }
    const emit = () => {
      if (!state.active || !partsRef.current) return;
      const key = partsKey(partsRef.current);
      if (key === state.lastEmitted) return;
      state.emitted.add(key); state.lastEmitted = key;
      onEditRef.current(asMoment(partsRef.current));
    };
    const move = (nextEvent: PointerEvent) => {
      if (nextEvent.pointerId !== state.pointerId) return;
      const dx = nextEvent.clientX - state.x, dy = nextEvent.clientY - state.y;
      state.x = nextEvent.clientX; state.y = nextEvent.clientY;
      if (!state.active) {
        if (Math.abs(state.x - state.x0) < 3 && Math.abs(state.y - state.y0) < 3) return;
        state.active = true;
      }
      const distance = Math.hypot(dx,dy);
      const gain = unit === "year" || unit === "minute" || unit === "second" ? distance >= 30 ? 4 : distance >= 18 ? 2 : 1 : 1;
      state.acc += (dx - dy) * gain;
      const steps = Math.trunc(state.acc / scrubPitch[unit]);
      if (steps === state.steps) return;
      const next = scrubParts(state.base,unit,steps);
      if (!next || !validYear(next.year)) { state.acc = state.steps * scrubPitch[unit]; return; }
      state.steps = steps; partsRef.current = next; setParts(next); setYearDraft(String(Math.abs(next.year))); setError(""); setScrubUnit(unit);
      if (!scrubTimer.current) scrubTimer.current = setTimeout(() => { scrubTimer.current = null; emit(); },150);
    };
    const detach = () => {
      window.removeEventListener("pointermove",move); window.removeEventListener("pointerup",finish); window.removeEventListener("pointercancel",finish);
      if (scrubTimer.current) { clearTimeout(scrubTimer.current); scrubTimer.current = null; }
      try { host.releasePointerCapture(state.pointerId); } catch { /* Capture may already be released. */ }
      detachScrub.current = null;
    };
    const finish = (nextEvent: PointerEvent) => {
      if (nextEvent.pointerId !== state.pointerId) return;
      detach();
      if (state.active) emit();
      scrub.current = null; setScrubUnit(null);
      if (nextEvent.type === "pointercancel") return;
      suppressClick.current = true; setTimeout(() => { suppressClick.current = false; },0);
      if (!state.active) {
        if (unit === "year") { input?.focus(); input?.select(); }
        else {
          const button = host.querySelector<HTMLElement>('[role="combobox"]');
          button?.focus(); button?.dispatchEvent(new MouseEvent("mousedown",{bubbles:true,cancelable:true,button:0}));
        }
      }
    };
    detachScrub.current = detach;
    window.addEventListener("pointermove",move); window.addEventListener("pointerup",finish); window.addEventListener("pointercancel",finish);
  };
  const scrubCell = (unit: ScrubUnit, child: ReactNode) => <div className={`divination-time-scrub${scrubUnit === unit ? " is-scrubbing" : ""}`} title="按住上下或左右拖动可连续调整"
    onPointerDownCapture={event => scrubDown(event,unit)} onClickCapture={event => { if (suppressClick.current) { suppressClick.current = false; event.preventDefault(); event.stopPropagation(); } }}>{child}</div>;

  const commitParts = (patch: Partial<Parts>, notify = true) => {
    const base = partsRef.current;
    if (!base) { setError("请选择有效的日期和时间。"); return; }
    const next = { ...base, ...patch };
    if (!validYear(next.year)) { setError("年份超出可用范围。"); return; }
    const days = civilMonthDays(next.year, next.month);
    if (!days.length) { setError("请选择有效的日期。"); return; }
    if (!days.includes(next.day)) next.day = days.find(day => day >= next.day) ?? days[days.length - 1];
    partsRef.current = next; setParts(next); setError("");
    if (notify) onEdit(asMoment(next));
  };
  const flushYear = (notify = true) => {
    const n = Number(yearDraft);
    if (!Number.isInteger(n) || n < 1 || n > maxYear) { setError(`年份须为 1 至 ${maxYear}。`); return false; }
    yearEditing.current = false;
    if (partsRef.current && n !== Math.abs(partsRef.current.year)) commitParts({ year: partsRef.current.year < 0 ? -n : n }, notify);
    return true;
  };
  const leaveQuick = () => { closing.current = true; setEditing(false); setText(""); };
  const commitQuick = (raw: string, fromBlur = false) => {
    if (closing.current) return;
    const digits = quickDigits(raw);
    if (!digits) { leaveQuick(); return; }
    const next = quickMoment(digits, value.zone);
    if (typeof next === "string" || !validYear(Number(next.date.split("-")[0]))) {
      setError(`快捷时间无效：${typeof next === "string" ? next : "年份超出可用范围。"}`);
      if (fromBlur) leaveQuick();
      return;
    }
    leaveQuick(); setError(""); (onQuickCommit ?? onCommit)(next);
  };
  const inputQuick = (raw: string) => {
    const digits = quickDigits(raw); setText(digits); setError("");
    if (digits.length === 14 && !composing.current) commitQuick(raw);
  };
  const startQuick = () => { setOpen(false); closing.current = false; setText(""); setError(""); setEditing(true); };
  const days = parts ? civilMonthDays(parts.year, parts.month) : [];
  const zoneOptions = zones.includes(value.zone) || !value.zone ? zones : [value.zone, ...zones];
  const nums = (length: number) => Array.from({ length }, (_, i) => i);
  const hasTime = precision === "minute" || precision === "second";
  const hasDay = precision === "date" || hasTime;

  const portalContainer = presentation === "popover" ? editor : undefined;
  const editorLabel = `${label}时间编辑器`;
  const fields = parts && <>
    <div className="divination-time-grid">
      <FieldSelect selectClassName="divination-time-select px-2 gap-1" ariaLabel="纪元" portalContainer={portalContainer} value={parts.year < 0 ? -1 : 1} onChange={era => commitParts({ year: Math.abs(parts.year) * era })} options={[{ value: 1, label: "AD" }, { value: -1, label: "BC" }]} />
      {scrubCell("year",<Input className="divination-time-year px-2" aria-label="年份" type="number" min="1" max={maxYear} value={yearDraft} onFocus={() => { yearEditing.current = true; }} onChange={e => { yearEditing.current = true; setYearDraft(e.target.value); }}
        onBlur={event => {
          const target = event.relatedTarget;
          const confirmingHere = target instanceof Element && target.matches(".civil-time-apply") && editor.current?.contains(target);
          flushYear(!confirmingHere);
        }}
        onKeyDown={e => { if (e.nativeEvent.isComposing || e.keyCode === 229) return; if (e.key === "Enter") { e.preventDefault(); flushYear(); } }} />)}
      {precision !== "year" && scrubCell("month",<FieldSelect selectClassName="divination-time-select px-2 gap-1" ariaLabel="月份" portalContainer={portalContainer} value={parts.month} onChange={month => commitParts({ month })} options={nums(12).map(i => ({ value: i + 1, label: `${i + 1}月` }))} />)}
      {hasDay && scrubCell("day",<FieldSelect key={`${parts.year}-${parts.month}`} selectClassName="divination-time-select px-2 gap-1" ariaLabel="日期" portalContainer={portalContainer} value={parts.day} onChange={day => commitParts({ day })} options={days.map(day => ({ value: day, label: String(day) }))} />)}
      {showZone && <FieldSelect selectClassName="divination-time-select px-2 gap-1" ariaLabel="时区" portalContainer={portalContainer} value={parts.zone} onChange={zone => commitParts({ zone })} options={zoneOptions.map(zone => ({ value: zone, label: zone }))} />}
      {hasTime && scrubCell("hour",<FieldSelect selectClassName="divination-time-select px-2 gap-1" ariaLabel="小时" portalContainer={portalContainer} value={parts.hour} onChange={hour => commitParts({ hour })} options={nums(24).map(hour => ({ value: hour, label: `${hour}点` }))} />)}
      {hasTime && scrubCell("minute",<FieldSelect selectClassName="divination-time-select px-2 gap-1" ariaLabel="分钟" portalContainer={portalContainer} value={parts.minute} onChange={minute => commitParts({ minute })} options={nums(60).map(minute => ({ value: minute, label: `${minute}分` }))} />)}
      {precision === "second" && showSeconds && scrubCell("second",<FieldSelect selectClassName="divination-time-select px-2 gap-1" ariaLabel="秒" portalContainer={portalContainer} value={parts.second} onChange={second => commitParts({ second })} options={nums(60).map(second => ({ value: second, label: `${second}秒` }))} />)}
    </div>
    {step && onStepChange && onShift && <CivilTimeStepper label={presentation === "inline" ? label : "弹层"} step={step} onStepChange={onStepChange}
      stepOptions={stepOptions} onShift={onShift} onNow={onNow} portalContainer={portalContainer}
      onApply={() => { if (flushYear(false) && partsRef.current) onCommit(asMoment(partsRef.current)); }} />}
  </>;
  if (presentation === "inline") return <div ref={editor} className="divination-time-field" role="group" aria-label={editorLabel}>
    {fields}
    {error && <span role="alert" className="divination-time-error">{error}</span>}
  </div>;

  return <Popover open={open} onOpenChange={next => { if (next) setError(""); setOpen(next); }}>
  <div className="divination-time-field">
    {editing ? <Input autoFocus className="divination-quick-time" aria-invalid={Boolean(error)} aria-label={`${label}快捷时间`} inputMode="numeric" value={text} placeholder="键入 14 位数字：年月日时分秒"
      onChange={e => inputQuick(e.target.value)} onCompositionStart={() => { composing.current = true; }}
      onCompositionEnd={e => { composing.current = false; inputQuick(e.currentTarget.value); }}
      onBlur={() => commitQuick(text, true)} onKeyDown={e => {
        if (e.nativeEvent.isComposing || e.keyCode === 229) return;
        if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); setError(""); leaveQuick(); }
        if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); commitQuick(text); }
      }} /> : <PopoverTrigger render={<Button type="button" variant="outline" size="sm" className="divination-time-trigger civil-time-trigger" aria-label={triggerLabel ?? `${label}时间`}
      title="单击打开时间编辑器；双击可直接键入 14 位数字（年月日时分秒），输满或回车即生效，Esc 取消"
      onDoubleClick={startQuick} />}><Clock aria-hidden="true" size={14} /><span>{displayText ?? `${value.date} ${value.time}`}</span></PopoverTrigger>}
    {error && <span role="alert" className="divination-time-error">{error}</span>}
    {fields && <PopoverContent ref={editor} side="right" align="start" sideOffset={8} collisionPadding={8}
      aria-label={editorLabel} className="divination-time-popover w-[min(26rem,calc(100dvw-16px))] gap-2 p-2.5">{fields}</PopoverContent>}
  </div></Popover>;
}
