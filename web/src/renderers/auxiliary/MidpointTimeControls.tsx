import { ResultFeedback } from "@/components/ui/feedback";
import { CivilTimeStepper } from "@/components/time/CivilTimeControls";
import { Input as ShadcnInput } from "@/components/ui/input";
import { useEffect, useRef, useState } from "react";
import { FieldSelect } from "../../components/shared";
import { civilMonthDays, civilYmdExists } from "../../platform/calendar/civilCalendar";
import type { AstroCivilStep } from "../shared/civilTime";

type Moment = { date: string; time: string; zone: string };
type Parts = { year: number; month: number; day: number; hour: number; minute: number; second: number; zone: string };
type Props = { value: Moment; onCommit: (next: Moment) => void; step: AstroCivilStep;
  onStepChange: (step: AstroCivilStep) => void; onShift: (direction: 1 | -1) => void; onNow: () => void; onConfirm: () => void };

export const AUX_TIMEZONES: [string, string][] = [
  ["+00:00", "东0区"], ["+01:00", "东1区"], ["+02:00", "东2区"], ["+03:00", "东3区"],
  ["+04:00", "东4区"], ["+04:30", "东4.5"], ["+05:00", "东5区"], ["+05:30", "东5.5"],
  ["+06:00", "东6区"], ["+07:00", "东7区"], ["+08:00", "东8区"], ["+09:00", "东9区"],
  ["+10:00", "东10"], ["+11:00", "东11"], ["+12:00", "东12"], ["-01:00", "西1区"],
  ["-02:00", "西2区"], ["-03:00", "西3区"], ["-04:00", "西4区"], ["-04:30", "西4.5"],
  ["-05:00", "西5区"], ["-05:30", "西5.5"], ["-06:00", "西6区"], ["-07:00", "西7区"],
  ["-07:30", "西7.5"], ["-08:00", "西8区"], ["-09:00", "西9区"], ["-10:00", "西10"], ["-11:00", "西11"],
];
const zones = AUX_TIMEZONES;
const pad = (n: number) => String(n).padStart(2, "0");
const numbers = (n: number) => Array.from({ length: n }, (_, i) => i);
const branches = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"];

function parse(value: Moment): Parts | null {
  const d = /^(-?\d{1,6})[-/](\d{1,2})[-/](\d{1,2})$/.exec(value.date.trim());
  const t = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(value.time.trim());
  if (!d || !t) return null;
  const [year, month, day, hour, minute, second] = [Number(d[1]), Number(d[2]), Number(d[3]), Number(t[1]), Number(t[2]), Number(t[3] || 0)];
  if (!year || !civilYmdExists(year, month, day) || hour > 23 || minute > 59 || second > 59) return null;
  return { year, month, day, hour, minute, second, zone: value.zone };
}
function format(p: Parts): Moment {
  const year = `${p.year < 0 ? "-" : ""}${String(Math.abs(p.year)).padStart(4, "0")}`;
  return { date: `${year}-${pad(p.month)}-${pad(p.day)}`, time: `${pad(p.hour)}:${pad(p.minute)}:${pad(p.second)}`, zone: p.zone };
}

/** Reference midpoint panel keeps all date fields and its five step controls visible. */
export function MidpointTimeControls({ value, onCommit, step, onStepChange, onShift, onNow, onConfirm }: Props) {
  const parts = parse(value);
  const partsRef = useRef(parts);
  const [yearDraft, setYearDraft] = useState(() => parts ? String(Math.abs(parts.year)) : "");
  const [error, setError] = useState("");
  const editingYear = useRef(false);
  useEffect(() => {
    const next = parse(value);
    partsRef.current = next;
    if (!editingYear.current) setYearDraft(next ? String(Math.abs(next.year)) : "");
  }, [value.date, value.time, value.zone]);

  const apply = (patch: Partial<Parts>) => {
    const current = partsRef.current;
    if (!current) { setError("日期或时间无效，请先重新排盘。"); return; }
    const next = { ...current, ...patch };
    const days = civilMonthDays(next.year, next.month);
    if (!days.length) { setError("日期无效。"); return; }
    if (!days.includes(next.day)) next.day = days.find(day => day >= next.day) ?? days[days.length - 1];
    partsRef.current = next;
    setError("");
    onCommit(format(next));
  };
  const flushYear = () => {
    editingYear.current = false;
    const year = Number(yearDraft);
    if (!Number.isInteger(year) || year < 1 || year > 999999) { setError("年份须为 1 至 999999。"); return false; }
    setError("");
    if (partsRef.current && year !== Math.abs(partsRef.current.year)) apply({ year: partsRef.current.year < 0 ? -year : year });
    return true;
  };
  if (!parts) return <ResultFeedback  error={<>中点时间无效，请先重新排盘。</>} />;
  const zoneList = zones.some(([zone]) => zone === parts.zone) ? zones : [[parts.zone, parts.zone] as [string, string], ...zones];
  const days = civilMonthDays(parts.year, parts.month);
  return <div className="quant-midpoint-time">
    <div className="quant-midpoint-time-grid">
      <FieldSelect ariaLabel="中点纪元" value={parts.year < 0 ? -1 : 1}
        onChange={era => apply({ year: Math.abs(partsRef.current?.year ?? parts.year) * era })}
        options={[{ value: 1, label: "AD" }, { value: -1, label: "BC" }]} />
      <ShadcnInput aria-label="中点年份" type="number" min="1" max="999999" value={yearDraft}
        onFocus={() => { editingYear.current = true; }} onChange={e => { editingYear.current = true; setYearDraft(e.target.value); }}
        onBlur={flushYear} onKeyDown={e => { if (e.nativeEvent.isComposing || e.keyCode === 229) return; if (e.key === "Enter") { e.preventDefault(); flushYear(); } }} />
      <FieldSelect ariaLabel="中点月份" value={parts.month} onChange={month => apply({ month })}
        options={numbers(12).map(i => ({ value: i + 1, label: `${i + 1}月` }))} />
      <FieldSelect ariaLabel="中点日期" value={parts.day} onChange={day => apply({ day })}
        options={days.map(day => ({ value: day, label: String(day) }))} />
      <FieldSelect ariaLabel="中点时区" value={parts.zone} onChange={zone => apply({ zone })}
        options={zoneList.map(([zone, label]) => ({ value: zone, label }))} />
      <FieldSelect ariaLabel="中点小时" value={parts.hour} onChange={hour => apply({ hour })}
        options={numbers(24).map(hour => ({ value: hour, label: `${hour}点${hour % 2 === 0 ? branches[hour / 2] : ""}` }))} />
      <FieldSelect ariaLabel="中点分钟" value={parts.minute} onChange={minute => apply({ minute })}
        options={numbers(60).map(minute => ({ value: minute, label: `${minute}分` }))} />
      <FieldSelect ariaLabel="中点秒" value={parts.second} onChange={second => apply({ second })}
        options={numbers(60).map(second => ({ value: second, label: `${second}秒` }))} />
    </div>
    <CivilTimeStepper label="中点" step={step} onStepChange={onStepChange} onShift={onShift}
      stepOptions={["1y","1mo","1d","1h","4m"]} backwardLabel="中点时间后退" forwardLabel="中点时间前进"
      onNow={onNow} onApply={() => { if (flushYear()) onConfirm(); }} />
    {error && <ResultFeedback  error={<>{error}</>} />}
  </div>;
}
