import { CivilPlaceField, CivilTimeGroup, CivilTimeStepper } from "../../components/time/CivilTimeControls";
import React from "react";
import type { AstroSettings } from "./astroSettingsConstants";
import { SwitchField, RadioSegmentedControl } from "../../components/shared";
import { DivinationTimeField, type DivinationMoment } from "../shared/DivinationTimeField";

export interface AstroDateTimeLocationSectionProps {
  settings: AstroSettings;
  updateSetting: <K extends keyof AstroSettings>(
    key: K,
    val: AstroSettings[K],
  ) => void;
  dateTime: string;
  dateTimeError?: string;
  onDateTimeChange: (moment: DivinationMoment, confirmed: boolean) => void;
  zone?: string;
  cityName: string;
  onChooseLocation: () => void;
  lat: number;
  lon: number;
  onStepTime: (direction: 1 | -1) => void;
  onSetNow: () => void;
  onTriggerRecalc: () => void;
}

export const AstroDateTimeLocationSection: React.FC<
  AstroDateTimeLocationSectionProps
> = ({
  settings,
  updateSetting,
  dateTime,
  dateTimeError,
  onDateTimeChange,
  zone = "+08:00",
  cityName,
  onChooseLocation,
  lat,
  lon,
  onStepTime,
  onSetNow,
  onTriggerRecalc,
}) => {
  const [date = "", time = ""] = dateTime.trim().split(/\s+/);
  const step = settings.stepSize || "4m";

  return (
    <>
      {/* ── 顶部头栏与单/多盘切换 ── */}
      <div className="sidebar-header-box">
        <h3 className="sidebar-main-title">命盘设置</h3>
        <div style={{ minWidth: 140 }}>
          <RadioSegmentedControl
            size="sm"
            ariaLabel="命盘模式"
            value={settings.mode || "single"}
            onChange={(m) => updateSetting("mode", m === "multi" ? "multi" : "single")}
            options={[
              { value: "single", label: "单盘" },
              { value: "multi", label: "多盘" },
            ]}
          />
        </div>
      </div>

      {/* ── 即时排盘开关 (Apple HIG UISwitch) ── */}
      <SwitchField
        checked={settings.realtime}
        onChange={(val) => updateSetting("realtime", val)}
        label="即时排盘"
        subtitle="时间/参数微调时立即重绘星盘"
        tone="cyan"
      />

      <div className="sidebar-section-block civil-time-place">
        <CivilTimeGroup zone={zone} error={dateTimeError} stepper={
          <CivilTimeStepper step={step} onStepChange={value => updateSetting("stepSize", value)}
          onShift={onStepTime} onNow={onSetNow} onApply={onTriggerRecalc}
          backwardLabel="后退一个时间步长" forwardLabel="前进一个时间步长" />}>
          <DivinationTimeField label="出生" triggerLabel="出生日期与时间" value={{date, time, zone}}
            step={step} onStepChange={value => updateSetting("stepSize", value)}
            onShift={onStepTime} onNow={onSetNow}
            onDraftChange={next => onDateTimeChange(next, false)} onCommit={next => onDateTimeChange(next, true)} />
        </CivilTimeGroup>
        <CivilPlaceField cityName={cityName} latitude={lat} longitude={lon} onClick={onChooseLocation}
          aria-label="选择地点" title="经纬度查找" />
      </div>
    </>
  );
};
