import { Button as ShadcnButton } from "@/components/ui/button";
import { Input as ShadcnInput } from "@/components/ui/input";
import { FieldRow } from "@/components/shared/FieldLayout";
import React from "react";
import type { AstroSettings } from "./astroSettingsConstants";
import { XQSelect } from "../../components/xq-ui";
import {ASTRO_FULL_HOUSE_SYSTEMS, ASTRO_SIDEREAL_AYANAMSA_OPTIONS} from "./astroOriginalSettingsOptions";
import {validateSiderealAyanamsa} from './astroCustomAyanamsa';
import { AstroSettingsSection } from "./AstroSettingsSection";
import {
  SCHOOL_PRESET_OPTIONS,
  SCHOOL_PRESET_CUSTOM,
  currentSchoolPreset,
} from "./astroSchoolPresets";

export interface AstroHouseSystemSectionProps {
  settings: AstroSettings;
  updateSetting: <K extends keyof AstroSettings>(
    key: K,
    val: AstroSettings[K],
  ) => void;
  onTriggerRecalc: (override?: { hsys?: number; zodiacal?: number; siderealAyanamsa?: string;
    userAyanT0?:number;userAyanDeg?:number;termsVariant?:number }) => void;
  onEditTerms: () => void;
  /** 选「流派预设」：由父级一次性写入黄道/宫制/界/三分/点反转/区分缓冲/相位模型/点公式并重算。 */
  onSchoolPresetChange?: (presetKey: string) => void;
  compact?: boolean;
}

export const AstroHouseSystemSection: React.FC<AstroHouseSystemSectionProps> = ({
  settings,
  updateSetting,
  onTriggerRecalc,
  onEditTerms,
  onSchoolPresetChange,
  compact = false,
}) => {
  const ayanamsaId = React.useId();
  // 当前流派 = 由实时八维反查命中的档；任一单项被单独改 → 'custom'（显示「自定」）。
  const schoolPreset = currentSchoolPreset(settings);
  const schoolLabel = SCHOOL_PRESET_OPTIONS.find(option => option.value === schoolPreset)?.label ?? "自定";
  const houseLabel = ASTRO_FULL_HOUSE_SYSTEMS.find(option => option.value === settings.hsys)?.label.split(" (")[0] ?? `宫制 ${settings.hsys}`;
  const zodiacLabel = settings.zodiacal === 1
    ? `恒星黄道 · ${(settings.siderealAyanamsa || "lahiri").replaceAll("_", " ")}`
    : "回归黄道";
  return (
    <AstroSettingsSection title="分制与界道" compact={compact} summary={`设置：${schoolLabel} · ${zodiacLabel} · ${houseLabel}`}>
      <div className="xy-workbench-settings-grid">
        {/* 流派预设：与原版 AstroChartMain「盘制 / 流派」面板同位（黄道/宫制 grid 上方） */}
        <XQSelect
          label="流派预设"
          value={schoolPreset}
          onChange={(key) => {
            const val = String(key);
            // 选到「自定」不做动作(它是单项覆盖后的派生显示态，无对应取值)，同原版。
            if (val === SCHOOL_PRESET_CUSTOM) return;
            onSchoolPresetChange?.(val);
          }}
          options={[...SCHOOL_PRESET_OPTIONS]}
        />

        <XQSelect
          label="界道取值"
          value={settings.termsVariant ?? 0}
          onChange={(val) => {
            if (val === 4) { onEditTerms(); return; }
            updateSetting("termsVariant", val);
            if (settings.realtime) onTriggerRecalc({ termsVariant: val });
          }}
          options={[
            { value: 0, label: "埃及界" },
            { value: 1, label: "托勒密界·校勘本", shortLabel: "校勘本" },
            { value: 2, label: "托勒密界·经典传本", shortLabel: "经典传本" },
            { value: 3, label: "迦勒底界" },
            { value: 4, label: "自定义界表" },
          ]}
        />
        {settings.termsVariant === 4 && <ShadcnButton data-settings-span="full" variant="outline" size="field" type="button" onClick={onEditTerms}>编辑界表…</ShadcnButton>}

        <div data-settings-span="full">
          <XQSelect
            label="黄道系统"
            value={settings.zodiacal}
            onChange={(z) => {
              updateSetting("zodiacal", z);
              if (settings.realtime) onTriggerRecalc({ zodiacal: z });
            }}
            options={[
              { value: 0, label: "回归黄道 (Tropical)" },
              { value: 1, label: "恒星黄道 (Sidereal)" },
            ]}
          />
        </div>

        {settings.zodiacal === 1 && <div data-settings-span="full">
          <XQSelect
            label="恒星岁差制 (Ayanamsa)"
            value={settings.siderealAyanamsa || "lahiri"}
            onChange={(a) => {
              updateSetting("siderealAyanamsa", String(a));
              if(settings.realtime){
                try{
                  validateSiderealAyanamsa(1,String(a),settings.userAyanT0,settings.userAyanDeg);
                  onTriggerRecalc({ siderealAyanamsa: String(a) });
                }catch{/* Require both custom values before submitting SIDM_USER. */}
              }
            }}
            options={[...ASTRO_SIDEREAL_AYANAMSA_OPTIONS]}
          />
        </div>}
        {settings.zodiacal===1&&settings.siderealAyanamsa==='user'&&<div
          data-settings-span="full" role="group" aria-label="自定义恒星岁差参数" className="xy-workbench-settings-stack">
          <FieldRow label="参考历元 JD" htmlFor={`${ayanamsaId}-epoch`} density="compact">
            <ShadcnInput id={`${ayanamsaId}-epoch`} aria-label="自定义岁差参考历元JD" type="number" step="any"
              value={settings.userAyanT0??''}
              onChange={e=>{
                const value=e.target.value;
                updateSetting('userAyanT0',value===''?undefined:Number(value));
                if(settings.realtime&&value!==''&&settings.userAyanDeg!==undefined)
                  onTriggerRecalc({userAyanT0:Number(value)});
              }}/>
          </FieldRow>
          <FieldRow label="基准岁差角（度）" htmlFor={`${ayanamsaId}-angle`} density="compact">
            <ShadcnInput id={`${ayanamsaId}-angle`} aria-label="自定义岁差基准角度" type="number" step="any"
              value={settings.userAyanDeg??''}
              onChange={e=>{
                const value=e.target.value;
                updateSetting('userAyanDeg',value===''?undefined:Number(value));
                if(settings.realtime&&value!==''&&settings.userAyanT0!==undefined)
                  onTriggerRecalc({userAyanDeg:Number(value)});
              }}/>
          </FieldRow>
          <small>瑞士星历 SIDM_USER：必须同时提供参考历元和基准角，绝不自动回落 Lahiri。</small>
        </div>}
        <div data-settings-span="full">
          <XQSelect
            label="分宫制 (House System)"
            value={settings.hsys}
            onChange={(h) => {
              updateSetting("hsys", h);
              if (settings.realtime) onTriggerRecalc({ hsys: h });
            }}
            options={[...ASTRO_FULL_HOUSE_SYSTEMS]}
          />
        </div>
      </div>
    </AstroSettingsSection>
  );
};
