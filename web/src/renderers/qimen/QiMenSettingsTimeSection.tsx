import React from "react";
import { Compass, ChevronRight } from "lucide-react";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Input as ShadcnInput } from "@/components/ui/input";
import { FieldSelect } from "../../components/shared";
import { NumericTimeBasisSelect } from "../../components/time/CivilTimeControls";
import { TimePlaceControls, type TimePlaceValue } from "../../components/time/TimePlaceControls";
import { parseCoordinateDegrees } from "../../platform/coordinateDegrees";
import {
  CHART_CATEGORY_OPTIONS,
  qijuMethodOptionsFor,
  qijuMethodSelectValue,
  SCHOOL_OPTIONS,
  SEX_OPTIONS,
} from "../../platform/qimen/DunJiaCalc";
import { PAIPAN_UI_OPTIONS } from "../../platform/qimen/route";
import type { QiMenSettingsOptionValue, QiMenSettingsRecalcOverrides } from "./useQiMenSettingsState";

export interface QiMenSettingsTimeSectionProps {
  dateStr: string;
  timeStr: string;
  zone: string;
  lat: number;
  lon: number;
  placeName: string;
  onTimePlaceApply: (next: {
    date: string;
    time: string;
    zone: string;
    lat: number;
    lon: number;
    place: string;
  }) => void;
  paiPanType: number;
  qijuMethod: string;
  shuziReportNumber: string;
  onShuziReportNumberInput: (value: string) => void;
  school: string;
  chartCategory: string;
  sex: number;
  timeAlg: number;
  onOptionChange: (key: string, value: QiMenSettingsOptionValue) => void;
  triggerRecalc: (overrides?: QiMenSettingsRecalcOverrides) => void;
  showProSections: boolean;
  onExpandPro: () => void;
  onSwitchToPro?: () => void;
}

export const QiMenSettingsTimeSection: React.FC<QiMenSettingsTimeSectionProps> = ({
  dateStr,
  timeStr,
  zone,
  lat,
  lon,
  placeName,
  onTimePlaceApply,
  paiPanType,
  qijuMethod,
  shuziReportNumber,
  onShuziReportNumberInput,
  school,
  chartCategory,
  sex,
  timeAlg,
  onOptionChange,
  showProSections,
  onExpandPro,
  onSwitchToPro,
}) => (
  <>
    <section className="qimen-set-card">
      <h4 className="qimen-set-card-title">时间与地点</h4>
      <TimePlaceControls
        label="遁甲"
        className="xy-liuyao-time-place"
        heading={null}
        referenceView
        value={{ date: dateStr, time: timeStr, zone, latitude: lat, longitude: lon, cityName: placeName }}
        onChange={(next: TimePlaceValue) => {
          const latitude = parseCoordinateDegrees(next.latitude, "latitude");
          const longitude = parseCoordinateDegrees(next.longitude, "longitude");
          if (latitude === undefined || longitude === undefined) return;
          onTimePlaceApply({
            date: next.date,
            time: next.time,
            zone: next.zone,
            lat: latitude,
            lon: longitude,
            place: next.cityName,
          });
        }}
      />
    </section>

    <section className="qimen-set-card">
      <h4 className="qimen-set-card-title">核心排盘</h4>
      <div className="qimen-set-grid">
        <FieldSelect
          label="排盘"
          value={paiPanType}
          onChange={(val) => onOptionChange("paiPanType", Number(val))}
          options={PAIPAN_UI_OPTIONS}
        />
        <FieldSelect
          label="起局"
          value={qijuMethodSelectValue(paiPanType, qijuMethod)}
          onChange={(val) => onOptionChange("qijuMethod", String(val))}
          options={qijuMethodOptionsFor(paiPanType)}
        />
        <FieldSelect
          label="盘式"
          value={school}
          onChange={(val) => onOptionChange("school", String(val))}
          options={SCHOOL_OPTIONS}
        />
        <FieldSelect
          label="盘类"
          value={chartCategory}
          onChange={(val) => onOptionChange("chartCategory", String(val))}
          options={CHART_CATEGORY_OPTIONS}
        />
        <FieldSelect
          label="性别"
          value={sex}
          onChange={(val) => onOptionChange("sex", Number(val))}
          options={SEX_OPTIONS}
        />
        <NumericTimeBasisSelect
          meanSolar={false}
          legacy={false}
          label="时间算法"
          value={timeAlg}
          onChange={(val) => onOptionChange("timeAlg", Number(val))}
        />
        {qijuMethod === "shuzi" && (
          <label className="qimen-set-wide-field">
            <span>报数</span>
            <ShadcnInput
              value={shuziReportNumber}
              onChange={(e) => onShuziReportNumberInput(e.target.value)}
              onBlur={() => onOptionChange("shuziReportNumber", shuziReportNumber)}
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing || e.keyCode === 229) return;
                if (e.key === "Enter") onOptionChange("shuziReportNumber", shuziReportNumber);
              }}
              placeholder="阴盘起局: 输入报数(各位求和÷9定局)"
            />
          </label>
        )}
      </div>
    </section>

    {!showProSections && (
      <section className="qimen-set-card qimen-set-pro-gateway">
        <p className="qimen-set-gateway-copy">
          需要调整置闰/拆补天数、中宫寄宫、暗干五法、飞盘顺逆或相关人员？
        </p>
        <div className="qimen-set-gateway-actions">
          <ShadcnButton type="button" size="sm" variant="secondary" onClick={onExpandPro}>
            <Compass size={13} aria-hidden="true" />
            <span>展开专业流派与传本参数</span>
            <ChevronRight size={13} aria-hidden="true" />
          </ShadcnButton>
          {onSwitchToPro && (
            <ShadcnButton type="button" size="sm" variant="outline" onClick={onSwitchToPro}>
              切入专业研局
            </ShadcnButton>
          )}
        </div>
      </section>
    )}
  </>
);
