import { useState } from "react";
import { DivinationTimeField, type DivinationMoment } from "../../renderers/horary/DivinationTimeField";
import { parseAstroCivilTime, shiftAstroCivilTime, type AstroCivilStep } from "../../renderers/astroSettings/astroCivilStep";
import { chartZoneCurrentCivil } from "../../renderers/astroOriginalRadixParams";
import { REFERENCE_CIVIL_STEPS } from "./civilTimeOptions";

const DATE_STEPS = ["1y", "1mo", "1d"] as const;

function currentCivil(zone: string) {
  const now = new Date();
  try { return { ...chartZoneCurrentCivil(now, zone), zone }; }
  catch { return { ...chartZoneCurrentCivil(now, "+08:00"), zone: "+08:00" }; }
}

export function IsoDateTimeField({ label, date, time = "", zone = "+08:00", showTime = true, showStep = true, placeholder = "未设", onChange }: {
  label: string;
  date: string;
  time?: string;
  zone?: string;
  showTime?: boolean;
  showStep?: boolean;
  placeholder?: string;
  onChange: (next: { date: string; time: string }) => void;
}) {
  const [step, setStep] = useState<AstroCivilStep>(() => showTime ? "4m" : "1d");
  const current = currentCivil(zone);
  let value: DivinationMoment;
  try {
    const localTime = showTime ? time || (date ? "00:00:00" : current.time) : "00:00:00";
    value = { ...parseAstroCivilTime(`${date || current.date} ${localTime}`), zone: current.zone };
  } catch {
    value = current;
  }
  const displayText = date ? `${date}${showTime && time ? ` ${time.slice(0, 5)}` : ""}` : placeholder;
  const commit = (next: Pick<DivinationMoment, "date" | "time">) => {
    onChange({ date: next.date, time: showTime ? next.time.slice(0, 5) : time });
  };
  const steps = showTime ? REFERENCE_CIVIL_STEPS : DATE_STEPS;
  const activeStep = steps.some(option => option === step) ? step : "1d";

  return <DivinationTimeField label={label} triggerLabel={label} value={value} displayText={displayText}
    precision={showTime ? "minute" : "date"} showZone={false} onCommit={commit}
    step={showStep ? activeStep : undefined} stepOptions={steps} onStepChange={setStep}
    onShift={direction => commit(shiftAstroCivilTime(value.date, value.time, activeStep, direction))}
    onNow={() => commit(currentCivil(zone))} />;
}
