import React, {memo, useState} from "react";
import {CivilTimeGroup} from "../components/time/CivilTimeControls";
import {DivinationTimeField, type DivinationMoment} from "../renderers/horary/DivinationTimeField";
import {chartZoneCurrentCivil} from "../renderers/astro/astroOriginalRadixParams";
import {shiftAstroCivilTime, type AstroCivilStep} from "../renderers/astroSettings/astroCivilStep";
import {parseCivilInputDate} from "../platform/calendar/civilCalendar";
import {DateTime} from "./dateTime";

export interface PlanetariumTimeEditorProps {
  time: DateTime;
  onChange: (newTime: DateTime, confirmed: boolean) => void;
  onClose?: () => void;
}

const range = [-12999,16799] as const;
const pad = (value:number) => String(value).padStart(2,"0");

function asMoment(time:DateTime):DivinationMoment {
  const year = `${time.ad < 0 ? "-" : ""}${String(time.year).padStart(4,"0")}`;
  return {date:`${year}-${pad(time.month)}-${pad(time.date)}`,
    time:`${pad(time.hour)}:${pad(time.minute)}:${pad(time.second)}`,zone:time.zone};
}

function asDateTime(moment:DivinationMoment):DateTime | null {
  const date=parseCivilInputDate(moment.date);
  const [hour,minute,second]=moment.time.split(":").map(Number);
  if (!date || date.year < range[0] || date.year > range[1] ||
      !Number.isInteger(hour) || !Number.isInteger(minute) || !Number.isInteger(second)) return null;
  return new DateTime({ad:date.year < 0 ? -1 : 1, year:Math.abs(date.year),month:date.month,date:date.day,
    hour,minute,second,zone:moment.zone});
}

export const PlanetariumTimeEditor = memo(function PlanetariumTimeEditor({time,onChange,onClose}:PlanetariumTimeEditorProps) {
  const [step,setStep]=useState<AstroCivilStep>("4m");
  const [error,setError]=useState("");
  if (!time) return null;
  const moment=asMoment(time);
  const emit=(next:DivinationMoment,confirmed:boolean) => {
    const converted=asDateTime(next);
    if (!converted) {setError("年份超出范围或日期无效。");return;}
    setError("");onChange(converted,confirmed);
    if (confirmed) onClose?.();
  };
  const shift=(direction:1|-1) => {
    try {emit({...moment,...shiftAstroCivilTime(moment.date,moment.time,step,direction)},false);}
    catch {setError("日期或时间无效，无法步进。");}
  };
  const now=() => {
    try {emit({...chartZoneCurrentCivil(new Date(),moment.zone),zone:moment.zone},false);}
    catch {setError("时区无效，无法取此刻。");}
  };
  return <div className="planetarium-time-editor-popover">
    <h3>调整观测时间</h3>
    <CivilTimeGroup label={null} error={error}>
      <DivinationTimeField presentation="inline" label="观测" value={moment} yearRange={range}
        onDraftChange={next=>emit(next,false)} onCommit={next=>emit(next,true)}
        step={step} onStepChange={setStep} onShift={shift} onNow={now}/>
    </CivilTimeGroup>
  </div>;
});
