import { useRef, useState } from "react";
import { CityPickerModal } from "../CityPickerModal";
import { CivilPlaceField, CivilTimeGroup, CivilTimeStepper } from "./CivilTimeControls";
import { DivinationTimeField, type DivinationMoment } from "../../renderers/horary/DivinationTimeField";
import { chartZoneCurrentCivil } from "../../renderers/astroOriginalRadixParams";
import { shiftAstroCivilTime, type AstroCivilStep } from "../../renderers/astroSettings/astroCivilStep";
import { liuyaoCoordinate } from "../../platform/coordinateDegrees";
export { liuyaoCoordinate } from "../../platform/coordinateDegrees";

export type LiuYaoTimePlaceValue = DivinationMoment & {
  longitude?: string | number;
  latitude?: string | number;
  cityName: string;
};

export type TimePlaceAction = "edit" | "quick" | "step" | "now" | "location" | "confirm";

export function TimePlaceControls({ value, onChange, label = "六爻", className = "xy-liuyao-card xy-liuyao-time-place",
  showLocation = true, showZone = true, showStep = true, showApply = true, heading = showLocation ? "时间与地点" : null,
  onApply, initialStep = "4m", stepOptions }: {
  value: LiuYaoTimePlaceValue;
  onChange: (value: LiuYaoTimePlaceValue, action: TimePlaceAction) => void;
  label?: string;
  className?: string;
  referenceView?: boolean;
  heading?: string | null;
  onApply?: (value: LiuYaoTimePlaceValue) => void;
  showLocation?: boolean;
  showZone?: boolean;
  showStep?: boolean;
  showApply?: boolean;
  initialStep?: AstroCivilStep;
  stepOptions?: readonly AstroCivilStep[];
}) {
  const [step, setStep] = useState(initialStep);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [error, setError] = useState("");
  const latest = useRef(value);
  latest.current = value;
  const change = (next: LiuYaoTimePlaceValue, action: TimePlaceAction) => {
    latest.current = next;
    setError("");
    if (action === "confirm" && onApply) onApply(next);
    else onChange(next, action);
  };
  const changeTime = (next: DivinationMoment, action: TimePlaceAction) => change({ ...latest.current, ...next }, action);
  const shift = (direction: 1 | -1, action: "step" | "edit") => {
    try { changeTime({ ...latest.current, ...shiftAstroCivilTime(latest.current.date, latest.current.time, step, direction) }, action); }
    catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); }
  };
  const now = (action: "now" | "edit") => {
    try { changeTime({ ...latest.current, ...chartZoneCurrentCivil(new Date(), latest.current.zone) }, action); }
    catch { setError("时区无效，无法取此刻。请检查时区后重试。"); }
  };
  const hasMoment = Boolean(value.date && value.time && value.zone);
  const latitude = liuyaoCoordinate(value.latitude, "latitude"), longitude = liuyaoCoordinate(value.longitude, "longitude");

  return <section className={`${className} civil-time-place`} aria-label={`${label}${showLocation ? "时间与地点" : "时间控制"}`}>
    {heading && <h4>{heading}</h4>}
    <CivilTimeGroup zone={showZone ? value.zone : undefined} error={error} stepper={showStep &&
      <CivilTimeStepper label={label} step={step} stepOptions={stepOptions} onStepChange={setStep}
        onShift={direction => shift(direction, "step")} disabled={!hasMoment} nowDisabled={!value.zone}
        onNow={() => now("now")} onApply={showApply ? () => change(latest.current, "confirm") : undefined} />}>
      {hasMoment ? <DivinationTimeField label={label} value={value} showZone={showZone} step={step} stepOptions={stepOptions} onStepChange={setStep}
        onDraftChange={next => changeTime(next, "edit")} onQuickCommit={next => changeTime(next, "quick")}
        onCommit={next => changeTime(next, "confirm")} onShift={direction => shift(direction, "edit")} onNow={() => now("edit")} />
        : <p className="xy-liuyao-hint">当前盘未提供完整起课时间和时区。</p>}
    </CivilTimeGroup>
    {showLocation && <CivilPlaceField cityName={value.cityName} latitude={latitude} longitude={longitude}
      aria-label={`${label}选择地点`} onClick={() => setPickerOpen(true)} />}
    {showLocation && <CityPickerModal staged isOpen={pickerOpen} resetOnReopen applySelectedZone timeZoneDate={value.date}
      initialCityName={latitude !== undefined && longitude !== undefined ? (value.cityName || "当前坐标") : "北京"}
      initialLatitude={latitude} initialLongitude={longitude} initialZone={value.zone || undefined}
      onCancel={() => setPickerOpen(false)} onConfirm={location => {
        setPickerOpen(false);
        if (!Number.isFinite(location.latitude) || Math.abs(location.latitude) > 90 ||
            !Number.isFinite(location.longitude) || Math.abs(location.longitude) > 180) {
          setError("请选择有效的地点坐标。"); return;
        }
        try { chartZoneCurrentCivil(new Date(), location.zone); }
        catch { setError("请选择有效的地点时区。"); return; }
        // The reference retains the wall-clock time when the place changes.
        change({ ...latest.current, latitude:location.latitude, longitude:location.longitude,
          zone:location.zone, cityName:location.fullName || location.city }, "location");
      }} />}
  </section>;
}
