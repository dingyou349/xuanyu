import { Clock3 } from "lucide-react";
import React, { useEffect, useId, useRef, useState } from "react";
import { SidebarSection } from "../../components/shared";
import { CityPickerModal } from "../../components/CityPickerModal";
import {
  BirthGenderControl,
  CivilPlaceField,
  CivilTimeGroup,
  CivilTimeStepper,
  NumericTimeBasisSelect,
} from "../../components/time/CivilTimeControls";
import { parseCoordinateDegrees } from "../../platform/coordinateDegrees";
import { hasZiWeiLongitude } from "../../platform/ziwei/ziweiOptions";
import { DivinationTimeField, type DivinationMoment } from "../shared/DivinationTimeField";
import {
  chartZoneCurrentCivil,
  shiftAstroCivilTime,
  type AstroCivilStep,
} from "../shared/civilTime";
import { genderOf, type ZiWeiSchoolOptions } from "./ziweiSettingsConfig";
import type { ZiWeiChartParamsLike } from "./ziweiTypes";

export interface ZiWeiSettingsTimeSectionProps {
  open: boolean;
  onToggle: () => void;
  chartParams?: ZiWeiChartParamsLike | null;
  schoolOptions: ZiWeiSchoolOptions;
  onUpdateSchoolOptions: (patch: Partial<ZiWeiSchoolOptions>) => void;
  onRecalculate?(updatedParams?: ZiWeiChartParamsLike, updatedName?: string): void;
  zeriMode: boolean;
  onChooseLocation?: () => void;
  onNow?: () => void;
  noLongitudeHint: React.ReactNode;
}

export const ZiWeiSettingsTimeSection: React.FC<ZiWeiSettingsTimeSectionProps> = ({
  open,
  onToggle,
  chartParams,
  schoolOptions,
  onUpdateSchoolOptions,
  onRecalculate,
  zeriMode,
  onChooseLocation,
  onNow,
  noLongitudeHint,
}) => {
  const [date, setDate] = useState<string>(() => chartParams?.date ?? "");
  const [time, setTime] = useState<string>(() => chartParams?.time ?? "");
  const [zone, setZone] = useState<string>(() => chartParams?.zone || "+08:00");
  const [gender, setGender] = useState<string>(() => genderOf(chartParams?.gender));
  const [stepUnit, setStepUnit] = useState<AstroCivilStep>("4m");
  const [timeError, setTimeError] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);
  const timeBasisId = useId();
  const momentRef = useRef<DivinationMoment>({ date, time, zone });

  useEffect(() => {
    const next = chartParams?.date ?? "";
    momentRef.current = { ...momentRef.current, date: next };
    setDate(next);
  }, [chartParams?.date]);
  useEffect(() => {
    const next = chartParams?.time ?? "";
    momentRef.current = { ...momentRef.current, time: next };
    setTime(next);
  }, [chartParams?.time]);
  useEffect(() => {
    const next = chartParams?.zone || "+08:00";
    momentRef.current = { ...momentRef.current, zone: next };
    setZone(next);
  }, [chartParams?.zone]);
  useEffect(() => setGender(genderOf(chartParams?.gender)), [chartParams?.gender]);

  const hasLongitude = hasZiWeiLongitude(chartParams);

  const saveMoment = (moment: DivinationMoment) => {
    momentRef.current = moment;
    setTimeError("");
    setDate(moment.date);
    setTime(moment.time);
    setZone(moment.zone);
  };
  const commitMoment = (moment: DivinationMoment) => {
    saveMoment(moment);
    onRecalculate?.({ ...chartParams, ...moment, gender });
  };

  const shiftTime = (delta: number, commit: boolean) => {
    try {
      const current = momentRef.current;
      const next = {
        ...current,
        ...shiftAstroCivilTime(current.date, current.time, stepUnit, delta < 0 ? -1 : 1),
      };
      if (commit) commitMoment(next);
      else saveMoment(next);
    } catch {
      setTimeError("日期或时间无效，无法步进。");
    }
  };

  const handleGenderChange = (nextGender: string) => {
    setGender(nextGender);
    if (onRecalculate) {
      onRecalculate({ ...chartParams, ...momentRef.current, gender: nextGender });
    }
  };

  const setNow = () => {
    if (onNow) {
      onNow();
      return;
    }
    try {
      const currentZone = momentRef.current.zone;
      commitMoment({ ...chartZoneCurrentCivil(new Date(), currentZone), zone: currentZone });
    } catch {
      setTimeError("时区无效，无法取此刻。请检查时区后重试。");
    }
  };

  const setDraftNow = () => {
    try {
      const currentZone = momentRef.current.zone;
      saveMoment({ ...chartZoneCurrentCivil(new Date(), currentZone), zone: currentZone });
    } catch {
      setTimeError("时区无效，无法取此刻。请检查时区后重试。");
    }
  };

  const timeBasisLabel = schoolOptions.timeAlg === 0 ? "真太阳时" : "直接时间";

  return (
    <SidebarSection
      icon={<Clock3 size={14} />}
      title="生辰时空与步进"
      extra={<span className="ziwei-set-badge">{timeBasisLabel}</span>}
      open={open}
      onOpenChange={(next) => {
        if (next !== open) onToggle();
      }}
      className="ziwei-set-card mb-0"
    >
      <div className="civil-birth-controls ziwei-set-time-body">
          <CivilTimeGroup
            zone={zone}
            error={timeError}
            stepper={
              <CivilTimeStepper
                step={stepUnit}
                onStepChange={setStepUnit}
                onShift={(delta) => shiftTime(delta, true)}
                stepLabel="时间微调步进"
                onNow={setNow}
                onApply={() => commitMoment(momentRef.current)}
              />
            }
          >
            <DivinationTimeField
              label={zeriMode ? "紫微择日" : "出生"}
              triggerLabel="出生日期与时间"
              value={{ date, time, zone }}
              onCommit={commitMoment}
              onDraftChange={saveMoment}
              onQuickCommit={commitMoment}
              step={stepUnit}
              onStepChange={setStepUnit}
              onShift={(delta) => shiftTime(delta, false)}
              onNow={setDraftNow}
            />
          </CivilTimeGroup>
          <div className="civil-birth-options">
            <BirthGenderControl value={gender} onChange={handleGenderChange} />
            <div className="ziwei-set-basis-field">
              <label htmlFor={timeBasisId} className="civil-time-label">
                计算基准时间
              </label>
              <NumericTimeBasisSelect
                id={timeBasisId}
                ariaLabel="计算基准时间"
                selectClassName="h-[34px] min-h-[34px] px-2 text-[11.5px]"
                value={schoolOptions.timeAlg}
                meanSolar={false}
                legacy={false}
                hasLongitude={hasLongitude}
                onChange={(timeAlg) => onUpdateSchoolOptions({ timeAlg })}
              />
            </div>
          </div>
          {!hasLongitude && <div data-nowire="timeAlg">{noLongitudeHint}</div>}
          <CivilPlaceField
            aria-label="紫微选择地点"
            cityName={chartParams?.cityName || chartParams?.place}
            latitude={chartParams?.latitude ?? chartParams?.lat}
            longitude={chartParams?.longitude ?? chartParams?.lon}
            disabled={!onChooseLocation && !onRecalculate}
            onClick={() => (onChooseLocation ? onChooseLocation() : setPickerOpen(true))}
          />
          <CityPickerModal
            staged
            isOpen={pickerOpen}
            resetOnReopen
            applySelectedZone
            timeZoneDate={date}
            initialCityName={chartParams?.cityName || chartParams?.place || "当前坐标"}
            initialLatitude={parseCoordinateDegrees(chartParams?.latitude ?? chartParams?.lat, "latitude")}
            initialLongitude={parseCoordinateDegrees(chartParams?.longitude ?? chartParams?.lon, "longitude")}
            initialZone={zone || undefined}
            onCancel={() => setPickerOpen(false)}
            onConfirm={(location) => {
              setPickerOpen(false);
              if (
                !Number.isFinite(location.latitude) ||
                Math.abs(location.latitude) > 90 ||
                !Number.isFinite(location.longitude) ||
                Math.abs(location.longitude) > 180
              ) {
                setTimeError("请选择有效的地点坐标。");
                return;
              }
              try {
                chartZoneCurrentCivil(new Date(), location.zone);
              } catch {
                setTimeError("请选择有效的地点时区。");
                return;
              }
              const moment = { ...momentRef.current, zone: location.zone };
              saveMoment(moment);
              const cityName = location.fullName || location.city;
              onRecalculate?.({
                ...chartParams,
                ...moment,
                latitude: location.latitude,
                longitude: location.longitude,
                lat: location.latitude,
                lon: location.longitude,
                cityName,
                place: cityName,
                gender,
              });
            }}
          />
      </div>
    </SidebarSection>
  );
};
