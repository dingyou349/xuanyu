import React from "react";
import {
  CivilPlaceField,
  CivilTimeGroup,
  CivilTimeStepper,
  NumericTimeBasisSelect,
} from "../../../components/time/CivilTimeControls";
import { REFERENCE_CIVIL_STEPS } from "../../../components/time/civilTimeOptions";
import { CityPickerModal, type SelectedLocation } from "../../../components/CityPickerModal";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { FieldSelect } from "../../../components/shared/index";
import { DivinationTimeField, type DivinationMoment } from "../../shared/DivinationTimeField";
import { BAZI_SCHOOL_ITEMS, type BaZiOpt } from "./baziSettingsConstants";
import type { BaZiStepUnit } from "./baziCalculationInput";

export type BaZiOptUpdater = <K extends keyof BaZiOpt>(key: K, val: BaZiOpt[K]) => void;

export interface BaZiSettingsChartTabProps {
  baziOpt: BaZiOpt;
  updateOpt: BaZiOptUpdater;
  dateStr: string;
  timeStr: string;
  zone: string;
  cityName: string;
  lat: number;
  lon: number;
  timeError: string;
  stepSize: BaZiStepUnit;
  setStepSize: (unit: BaZiStepUnit) => void;
  stepTime: (direction: 1 | -1, confirmed?: boolean) => void;
  setNow: (confirmed?: boolean) => void;
  changeMoment: (next: DivinationMoment, confirmed: boolean) => void;
  triggerRecalc: () => void;
  locationOpen: boolean;
  setLocationOpen: (open: boolean) => void;
  applyLocation: (location: SelectedLocation) => void;
  onChooseLocation?: () => void;
}

const SECTION_TRIGGER_CLS =
  "xuanyu-section-header-btn border-0 rounded-none px-3 py-1.5 bg-[color-mix(in_srgb,var(--xy-surface-sunken)_42%,var(--xy-surface))] shadow-none";

export function BaZiSettingsChartTab({
  baziOpt,
  updateOpt,
  dateStr,
  timeStr,
  zone,
  cityName,
  lat,
  lon,
  timeError,
  stepSize,
  setStepSize,
  stepTime,
  setNow,
  changeMoment,
  triggerRecalc,
  locationOpen,
  setLocationOpen,
  applyLocation,
  onChooseLocation,
}: BaZiSettingsChartTabProps) {
  return (
    <>
      <Collapsible className="xuanyu-side-section" defaultOpen>
        <CollapsibleTrigger render={<ShadcnButton variant="ghost" />} className={SECTION_TRIGGER_CLS}>
          <span className="section-head-title">时间与地点</span>
          <span className="collapse-arrow" aria-hidden="true">▾</span>
        </CollapsibleTrigger>
        <CollapsibleContent className="xuanyu-section-body civil-time-place">
          <CivilTimeGroup
            zone={zone}
            error={timeError}
            stepper={
              <CivilTimeStepper
                step={stepSize}
                onStepChange={(value) => setStepSize(value as BaZiStepUnit)}
                stepOptions={REFERENCE_CIVIL_STEPS}
                onShift={stepTime}
                onNow={() => setNow()}
                onApply={() => triggerRecalc()}
                backwardLabel="后退一个时间步长"
                forwardLabel="前进一个时间步长"
              />
            }
          >
            <DivinationTimeField
              label="出生"
              triggerLabel="出生日期与时间"
              value={{ date: dateStr, time: timeStr, zone }}
              step={stepSize}
              stepOptions={REFERENCE_CIVIL_STEPS}
              onStepChange={(value) => setStepSize(value as BaZiStepUnit)}
              onShift={(direction) => stepTime(direction, false)}
              onNow={() => setNow(false)}
              onDraftChange={(next) => changeMoment(next, false)}
              onCommit={(next) => changeMoment(next, true)}
            />
          </CivilTimeGroup>
          <CivilPlaceField
            cityName={cityName}
            latitude={lat}
            longitude={lon}
            aria-label="选择地点"
            onClick={onChooseLocation ?? (() => setLocationOpen(true))}
          />
          <CityPickerModal
            isOpen={locationOpen}
            resetOnReopen
            staged
            applySelectedZone
            timeZoneDate={dateStr}
            initialCityName={cityName}
            initialLatitude={lat}
            initialLongitude={lon}
            initialZone={zone}
            onCancel={() => setLocationOpen(false)}
            onConfirm={applyLocation}
          />
        </CollapsibleContent>
      </Collapsible>

      <Collapsible className="xuanyu-side-section" defaultOpen>
        <CollapsibleTrigger render={<ShadcnButton variant="ghost" />} className={SECTION_TRIGGER_CLS}>
          <span className="section-head-title">基本起盘</span>
          <span className="collapse-arrow" aria-hidden="true">▾</span>
        </CollapsibleTrigger>
        <CollapsibleContent className="xuanyu-section-body">
          <div className="xuanyu-field-grid xy-workbench-settings-grid">
            <FieldSelect
              label="性别"
              value={baziOpt.gender ?? 1}
              onChange={(val) => updateOpt("gender", Number(val))}
              options={[
                { value: 1, label: "男" },
                { value: 0, label: "女" },
                { value: -1, label: "未知(按男排)" },
              ]}
            />

            <NumericTimeBasisSelect
              label="时间算法"
              value={baziOpt.timeAlg ?? 0}
              onChange={(val) => updateOpt("timeAlg", val)}
            />

            <div data-settings-span="full">
              <FieldSelect<NonNullable<BaZiOpt["ziHourMode"]>>
                label="晚子时"
                value={baziOpt.ziHourMode ?? "zichu"}
                onChange={(val) => updateOpt("ziHourMode", val)}
                options={[
                  { value: "zichu", label: "子初换日（23点即换日）" },
                  { value: "zichuToday", label: "子初换日·时干今日" },
                  { value: "yezi", label: "夜子时（日守今·时干次日）" },
                  { value: "zizheng", label: "子正换日（24点换日）" },
                ]}
              />
            </div>
          </div>
        </CollapsibleContent>
      </Collapsible>
    </>
  );
}

export function BaZiSettingsRulesTab({
  baziOpt,
  updateOpt,
}: {
  baziOpt: BaZiOpt;
  updateOpt: BaZiOptUpdater;
}) {
  return (
    <>
      <Collapsible className="xuanyu-side-section" defaultOpen>
        <CollapsibleTrigger render={<ShadcnButton variant="ghost" />} className={SECTION_TRIGGER_CLS}>
          <span className="section-head-title">起盘口径</span>
          <span className="collapse-arrow" aria-hidden="true">▾</span>
        </CollapsibleTrigger>
        <CollapsibleContent className="xuanyu-section-body">
          <div className="xuanyu-field-grid xy-workbench-settings-grid">
            <FieldSelect<NonNullable<BaZiOpt["minggongMethod"]>>
              label="命宫起法"
              value={baziOpt.minggongMethod ?? "tongxing"}
              onChange={(val) => updateOpt("minggongMethod", val)}
              options={[
                { value: "tongxing", label: "通行版" },
                { value: "shufa", label: "子平数法" },
                { value: "fengyou", label: "星命式（逢酉安身）", shortLabel: "星命式" },
              ]}
            />

            <FieldSelect<NonNullable<BaZiOpt["jieqiFrame"]>>
              label="交节比较"
              value={baziOpt.jieqiFrame ?? "apparent"}
              onChange={(val) => updateOpt("jieqiFrame", val)}
              options={[
                { value: "apparent", label: "按真太阳时" },
                { value: "absolute", label: "按绝对时刻" },
              ]}
            />

            <FieldSelect
              label="节气"
              value={baziOpt.adjustJieqi ?? 0}
              onChange={(val) => updateOpt("adjustJieqi", Number(val) === 1 ? 1 : 0)}
              options={[
                { value: 0, label: "不调整节气" },
                { value: 1, label: "按纬度调整" },
              ]}
            />

            <FieldSelect<NonNullable<BaZiOpt["fenyeVersion"]>>
              label="月律分野"
              value={baziOpt.fenyeVersion ?? "common"}
              onChange={(val) => updateOpt("fenyeVersion", val)}
              options={[
                { value: "common", label: "通行版" },
                { value: "fajue", label: "法诀版" },
              ]}
            />

            <FieldSelect<NonNullable<BaZiOpt["southMonth"]>>
              label="南半球月令"
              value={baziOpt.southMonth ?? "none"}
              onChange={(val) => updateOpt("southMonth", val)}
              options={[
                { value: "none", label: "不对冲" },
                { value: "chong", label: "对冲" },
              ]}
            />

            <FieldSelect<NonNullable<BaZiOpt["dayunPrecision"]>>
              label="起运精度"
              value={baziOpt.dayunPrecision ?? "precise"}
              onChange={(val) => updateOpt("dayunPrecision", val)}
              options={[
                { value: "precise", label: "精确(年月日时)", shortLabel: "精确" },
                { value: "integer", label: "整数(取整岁)", shortLabel: "取整岁" },
              ]}
            />

            <FieldSelect<NonNullable<BaZiOpt["cangVersion"]>>
              label="藏干版本"
              value={baziOpt.cangVersion ?? "common"}
              onChange={(val) => updateOpt("cangVersion", val)}
              options={[
                { value: "common", label: "通行版" },
                { value: "fenye", label: "分野加权" },
              ]}
            />

            <FieldSelect<NonNullable<BaZiOpt["zodiacBoundary"]>>
              label="生肖归属"
              value={baziOpt.zodiacBoundary ?? "lichun"}
              onChange={(val) => updateOpt("zodiacBoundary", val)}
              options={[
                { value: "lichun", label: "立春" },
                { value: "lunar", label: "正月初一" },
              ]}
            />
            <FieldSelect<NonNullable<BaZiOpt["luRenGe"]>>
              label="禄刃定格"
              value={baziOpt.luRenGe ?? "luren"}
              onChange={(val) => updateOpt("luRenGe", val)}
              options={[
                { value: "luren", label: "按禄刃位（三命通会）", shortLabel: "按禄刃位" },
                { value: "benqi", label: "按月令本气比劫", shortLabel: "本气比劫" },
              ]}
            />

            <FieldSelect<NonNullable<BaZiOpt["guaScheme"]>>
              label="卦释配卦"
              value={baziOpt.guaScheme ?? "najia"}
              onChange={(val) => updateOpt("guaScheme", val)}
              options={[
                { value: "najia", label: "天干按纳甲", shortLabel: "按纳甲" },
                { value: "fangwei", label: "天干按方位", shortLabel: "按方位" },
              ]}
            />
          </div>
        </CollapsibleContent>
      </Collapsible>

      <Collapsible className="xuanyu-side-section" defaultOpen>
        <CollapsibleTrigger render={<ShadcnButton variant="ghost" />} className={SECTION_TRIGGER_CLS}>
          <span className="section-head-title">判读规则</span>
          <span className="collapse-arrow" aria-hidden="true">▾</span>
        </CollapsibleTrigger>
        <CollapsibleContent className="xuanyu-section-body">
          <div className="xuanyu-field-block full-width">
            <FieldSelect<NonNullable<BaZiOpt["school"]>>
              label="主用流派"
              value={baziOpt.school ?? "zonghe"}
              onChange={(val) => updateOpt("school", val)}
              options={BAZI_SCHOOL_ITEMS.map(([value, label]) => ({ value, label }))}
            />
          </div>
          <FieldSelect
            label="长生"
            value={baziOpt.phaseType ?? 0}
            onChange={(val) => updateOpt("phaseType", Number(val))}
            options={[
              { value: 0, label: "长生火土同（阴阳同序）" },
              { value: 1, label: "长生水土同（阴阳同序）" },
              { value: 2, label: "长生阳顺阴逆" },
            ]}
          />
          <FieldSelect<NonNullable<BaZiOpt["godKeyPos"]>>
            label="神煞查法"
            value={baziOpt.godKeyPos ?? "年"}
            onChange={(val) => updateOpt("godKeyPos", val)}
            options={[
              { value: "年", label: "按年柱查" },
              { value: "日", label: "按日柱查" },
              { value: "年日", label: "年日都查" },
            ]}
          />
          <FieldSelect<NonNullable<BaZiOpt["tianyiSchool"]>>
            label="天医口径"
            value={baziOpt.tianyiSchool ?? "xieji"}
            onChange={(val) => updateOpt("tianyiSchool", val)}
            options={[
              { value: "xieji", label: "协纪辨方书（兼地医）" },
              { value: "ziping", label: "子平（月支退一位）" },
            ]}
          />
        </CollapsibleContent>
      </Collapsible>
    </>
  );
}
