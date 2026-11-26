import { useState, type ReactNode } from "react";
import { CityPickerModal } from "../../components/CityPickerModal";
import { CivilPlaceField, CivilTimeGroup, CivilTimeStepper } from "../../components/time/CivilTimeControls";
import { Button } from "../../components/ui/button";
import { XQSideSection } from "../../components/xq-ui";
import { parseCivilInputDate } from "../../platform/calendar/civilCalendar";
import { chartZoneCurrentCivil } from "../astroOriginalRadixParams";
import { parseAstroCivilTime, shiftAstroCivilTime, type AstroCivilStep } from "../astroSettings/astroCivilStep";
import { DivinationTimeField, type DivinationMoment } from "../horary/DivinationTimeField";
import { liuyaoCoordinate, type LiuYaoTimePlaceValue } from "../liuyao/LiuYaoTimePlace";

const SPACE_YEAR_RANGE = [-12999, 16799] as const;

export function SpaceTimeControls({ value, onChange, onApply, children }: {
  value: LiuYaoTimePlaceValue;
  onChange: (value: LiuYaoTimePlaceValue) => void;
  onApply: (value: LiuYaoTimePlaceValue) => void;
  children?: ReactNode;
}) {
  const [step, setStep] = useState<AstroCivilStep>("4m");
  const [error, setError] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);
  let moment: DivinationMoment | undefined;
  try { moment = { ...parseAstroCivilTime(`${value.date} ${value.time}`), zone: value.zone }; }
  catch { /* A missing or invalid source can be reset with 此刻. */ }

  const change = (patch: Partial<LiuYaoTimePlaceValue>, confirm = false) => {
    const next = { ...value, ...patch };
    const date = parseCivilInputDate(next.date);
    if (!date || date.year < SPACE_YEAR_RANGE[0] || date.year > SPACE_YEAR_RANGE[1]) {
      setError("日期超出三维星盘可用年份范围。");
      return;
    }
    setError("");
    (confirm ? onApply : onChange)(next);
  };
  const shift = (direction: 1 | -1) => {
    try { change(shiftAstroCivilTime(value.date, value.time, step, direction)); }
    catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); }
  };
  const now = () => {
    try { change(chartZoneCurrentCivil(new Date(), value.zone)); }
    catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); }
  };
  const latitude = liuyaoCoordinate(value.latitude, "latitude");
  const longitude = liuyaoCoordinate(value.longitude, "longitude");

  return <>
    <XQSideSection title="时间与地点" collapsible={false}>
      <CivilTimeGroup zone={value.zone} error={error} stepper={moment &&
        <CivilTimeStepper label="三维星盘" step={step} onStepChange={setStep} onShift={shift} onNow={now}
          onApply={() => change(value, true)} />}>
        {moment ? <DivinationTimeField label="三维星盘" value={moment} yearRange={SPACE_YEAR_RANGE}
          step={step} onStepChange={setStep} onShift={shift} onNow={now} onDraftChange={change} onCommit={next => change(next, true)} />
          : <Button type="button" variant="outline" size="sm" onClick={now}>此刻</Button>}
      </CivilTimeGroup>
      <CivilPlaceField aria-label="三维星盘选择地点" cityName={value.cityName} latitude={latitude} longitude={longitude}
        onClick={() => setPickerOpen(true)} />
    </XQSideSection>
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
