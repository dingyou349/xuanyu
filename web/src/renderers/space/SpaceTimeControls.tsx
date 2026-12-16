import { useState, type ReactNode } from "react";
import { CityPickerModal } from "../../components/CityPickerModal";
import { CivilPlaceField, CivilTimeGroup, CivilTimeStepper } from "../../components/time/CivilTimeControls";
import { Button } from "../../components/ui/button";
import { SidebarSection } from "../../components/shared";
import { parseCivilInputDate } from "../../platform/calendar/civilCalendar";
import { chartZoneCurrentCivil } from "../shared/civilTime";
import { parseAstroCivilTime, shiftAstroCivilTime, type AstroCivilStep } from "../shared/civilTime";
import { DivinationTimeField, type DivinationMoment } from "../shared/DivinationTimeField";
import { parseCoordinateDegrees, type TimePlaceValue } from "../../components/time/TimePlaceControls";

const SPACE_YEAR_RANGE = [-12999, 16799] as const;

export function SpaceTimeControls({ value, onChange, onApply, children }: {
  value: TimePlaceValue;
  onChange: (value: TimePlaceValue) => void;
  onApply: (value: TimePlaceValue) => void;
  children?: ReactNode;
}) {
  const [step, setStep] = useState<AstroCivilStep>("4m");
  const [error, setError] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);
  let moment: DivinationMoment | undefined;
  try { moment = { ...parseAstroCivilTime(`${value.date} ${value.time}`), zone: value.zone }; }
  catch { /* A missing or invalid source can be reset with 此刻. */ }

  const change = (patch: Partial<TimePlaceValue>, confirm = false) => {
    const next = { ...value, ...patch };
    const date = parseCivilInputDate(next.date);
    if (!date || date.year < SPACE_YEAR_RANGE[0] || date.year > SPACE_YEAR_RANGE[1]) {
      setError("日期超出三维星盘可用年份范围。");
      return;
    }
    setError("");
    (confirm ? onApply : onChange)(next);
  };
  const shiftBy = (unit: AstroCivilStep, direction: 1 | -1) => {
    try { change(shiftAstroCivilTime(value.date, value.time, unit, direction)); }
    catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); }
  };
  const shift = (direction: 1 | -1) => shiftBy(step, direction);
  const now = () => {
    try { change(chartZoneCurrentCivil(new Date(), value.zone)); }
    catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); }
  };
  const latitude = parseCoordinateDegrees(value.latitude, "latitude");
  const longitude = parseCoordinateDegrees(value.longitude, "longitude");

  return <>
    <SidebarSection title="时间与地点" collapsible={false}>
      <CivilTimeGroup zone={value.zone} error={error} stepper={moment &&
        <CivilTimeStepper label="三维星盘" step={step} onStepChange={setStep} onShift={shift} onNow={now}
          onApply={() => change(value, true)} />}>
        {moment ? <DivinationTimeField label="三维星盘" value={moment} yearRange={SPACE_YEAR_RANGE}
          step={step} onStepChange={setStep} onShift={shift} onNow={now} onDraftChange={change} onCommit={next => change(next, true)} />
          : <Button type="button" variant="outline" size="sm" onClick={now}>此刻</Button>}
      </CivilTimeGroup>
      <div className="space-time-quick-steps" role="group" aria-label="快捷时间步进">
        <Button type="button" variant="outline" size="sm" aria-label="回退1天" onClick={() => shiftBy("1d", -1)}>-1日</Button>
        <Button type="button" variant="outline" size="sm" aria-label="回退1小时" onClick={() => shiftBy("1h", -1)}>-1时</Button>
        <Button type="button" variant="outline" size="sm" aria-label="前进1小时" onClick={() => shiftBy("1h", 1)}>+1时</Button>
        <Button type="button" variant="outline" size="sm" aria-label="前进1天" onClick={() => shiftBy("1d", 1)}>+1日</Button>
      </div>
      <CivilPlaceField aria-label="三维星盘选择地点" cityName={value.cityName} latitude={latitude} longitude={longitude}
        onClick={() => setPickerOpen(true)} />
    </SidebarSection>
    {children}
    <CityPickerModal staged isOpen={pickerOpen} resetOnReopen applySelectedZone timeZoneDate={value.date}
      initialCityName={latitude !== undefined && longitude !== undefined ? (value.cityName || "当前坐标") : "北京"}
      initialLatitude={latitude} initialLongitude={longitude} initialZone={value.zone || undefined}
      onCancel={() => setPickerOpen(false)} onConfirm={location => {
        setPickerOpen(false);
        change({ latitude: location.latitude, longitude: location.longitude, zone: location.zone, cityName: location.fullName || location.city });
      }} />
  </>;
}
