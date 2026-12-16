import { Compass } from "lucide-react";
import React, { useEffect, useRef, useState } from "react";
import { FieldSelect, SidebarSection } from "../../components/shared";
import { presetOf, ZIWEI_SCHOOL_PRESETS } from "../../platform/zeri/ziweiPresets.js";
import {
  ZiWeiCustomBrightnessEditor,
  ZiWeiCustomSihuaEditor,
} from "./ZiWeiCustomTablesPanel";
import {
  siHuaTableFor,
  type ChartStarRef,
  type SiHuaTable,
  type StarLightTable,
} from "./ziweiDisplayOverrides";
import {
  ZIWEI_BRIGHTNESS_SOURCE_OPTIONS,
  ZIWEI_CHART_TYPE_OPTIONS,
  ZIWEI_LATE_ZI_OPTIONS,
  ZIWEI_LEAP_MONTH_OPTIONS,
  ZIWEI_PRESET_SELECT_OPTIONS,
  ZIWEI_SIHUA_SCHOOL_OPTIONS,
  ZIWEI_TIANMA_BASIS_OPTIONS,
  ZIWEI_YEAR_BOUNDARY_OPTIONS,
  presetToSchoolOptions,
  type ZiWeiSchoolOptions,
} from "./ziweiSettingsConfig";

export interface ZiWeiSettingsSchoolSectionProps {
  open: boolean;
  onToggle: () => void;
  schoolOptions: ZiWeiSchoolOptions;
  onUpdateSchoolOptions: (patch: Partial<ZiWeiSchoolOptions>) => void;
  customSihuaTable?: SiHuaTable | null;
  customSihuaNotice?: string | null;
  onSaveCustomSihua?: (table: SiHuaTable) => boolean;
  customBrightnessTable?: StarLightTable | null;
  customBrightnessNotice?: string | null;
  chartStars: ChartStarRef[];
  onSaveCustomBrightness?: (table: StarLightTable) => boolean;
}

export const ZiWeiSettingsSchoolSection: React.FC<ZiWeiSettingsSchoolSectionProps> = ({
  open,
  onToggle,
  schoolOptions,
  onUpdateSchoolOptions,
  customSihuaTable = null,
  customSihuaNotice = null,
  onSaveCustomSihua,
  customBrightnessTable = null,
  customBrightnessNotice = null,
  chartStars,
  onSaveCustomBrightness,
}) => {
  const [lastSchoolPreset, setLastSchoolPreset] = useState<string>("sanhe");
  const schoolPresetValue = presetOf(schoolOptions.sihuaSchool, schoolOptions, lastSchoolPreset) as string;

  const [sihuaEditorOpen, setSihuaEditorOpen] = useState(false);
  const [sihuaEditorSession, setSihuaEditorSession] = useState(0);
  const [brightnessEditorOpen, setBrightnessEditorOpen] = useState(false);
  const [brightnessEditorSession, setBrightnessEditorSession] = useState(0);

  const lastBuiltinSihuaRef = useRef(
    schoolOptions.sihuaSchool !== "custom" ? schoolOptions.sihuaSchool : "beipai",
  );
  const lastBuiltinBrightnessRef = useRef(
    schoolOptions.brightnessSource !== "custom" ? schoolOptions.brightnessSource : "zi_jian",
  );

  useEffect(() => {
    if (schoolOptions.sihuaSchool !== "custom") {
      lastBuiltinSihuaRef.current = schoolOptions.sihuaSchool;
    }
    if (schoolOptions.brightnessSource !== "custom") {
      lastBuiltinBrightnessRef.current = schoolOptions.brightnessSource;
    }
  }, [schoolOptions.sihuaSchool, schoolOptions.brightnessSource]);

  const sihuaPresetTable = siHuaTableFor(lastBuiltinSihuaRef.current || "beipai");
  const sihuaEditorInitial = customSihuaTable || sihuaPresetTable;

  const handleSihuaSchoolChange = (value: string) => {
    if (value === "custom") {
      setSihuaEditorSession((session) => session + 1);
      setSihuaEditorOpen(true);
      onUpdateSchoolOptions({ sihuaSchool: "custom" });
      return;
    }
    setSihuaEditorOpen(false);
    onUpdateSchoolOptions({ sihuaSchool: value });
  };

  const handleCancelSihuaCustom = () => {
    setSihuaEditorOpen(false);
    if (!customSihuaTable) {
      onUpdateSchoolOptions({ sihuaSchool: lastBuiltinSihuaRef.current || "beipai" });
    }
  };

  const handleBrightnessSourceChange = (value: string) => {
    if (value === "custom") {
      setBrightnessEditorSession((session) => session + 1);
      setBrightnessEditorOpen(true);
      onUpdateSchoolOptions({ brightnessSource: "custom" });
      return;
    }
    setBrightnessEditorOpen(false);
    onUpdateSchoolOptions({ brightnessSource: value });
  };

  const handleCancelBrightnessCustom = () => {
    setBrightnessEditorOpen(false);
    if (!customBrightnessTable) {
      onUpdateSchoolOptions({
        brightnessSource: lastBuiltinBrightnessRef.current || "zi_jian",
      });
    }
  };

  const presetShortLabel =
    ZIWEI_PRESET_SELECT_OPTIONS.find((opt) => String(opt.value) === schoolPresetValue)?.shortLabel ??
    ZIWEI_PRESET_SELECT_OPTIONS.find((opt) => String(opt.value) === schoolPresetValue)?.label?.split(/[（(]/)[0] ??
    "自定义";

  return (
    <SidebarSection
      icon={<Compass size={14} />}
      title="流派与传本算法"
      extra={<span className="ziwei-set-badge">{presetShortLabel}</span>}
      open={open}
      onOpenChange={(next) => {
        if (next !== open) onToggle();
      }}
      className="ziwei-set-card mb-0"
    >
      <div className="ziwei-set-school-stack">
        {/* 流派预设（十档 + 自定义，全部可选） */}
        <div className="ziwei-set-preset-highlight">
          <FieldSelect
            label="流派预设"
            value={schoolPresetValue}
            onChange={(val) => {
              const key = String(val);
              const preset = (ZIWEI_SCHOOL_PRESETS as Record<string, Record<string, unknown>>)[key];
              if (!preset) return;
              setLastSchoolPreset(key);
              onUpdateSchoolOptions(presetToSchoolOptions(preset));
            }}
            options={ZIWEI_PRESET_SELECT_OPTIONS}
          />
        </div>

        <div className="ziwei-set-subgroup">
          <div className="ziwei-set-subhead">四化与星曜体系</div>
          <div className="ziwei-set-single-col-grid">
            {/* 四化流派 */}
            <div className={`xuanyu-field-block${sihuaEditorOpen ? " ziwei-field-wide" : ""}`}>
              <FieldSelect
                label="十干四化流派"
                value={schoolOptions.sihuaSchool}
                onChange={(val) => handleSihuaSchoolChange(String(val))}
                options={ZIWEI_SIHUA_SCHOOL_OPTIONS}
              />
              {customSihuaNotice && (
                <div className="ziwei-custom-warning" role="status">
                  {customSihuaNotice}
                </div>
              )}
              {sihuaEditorOpen && (
                <ZiWeiCustomSihuaEditor
                  key={`sihua-custom-${sihuaEditorSession}`}
                  initialTable={sihuaEditorInitial}
                  presetTable={sihuaPresetTable}
                  onSave={onSaveCustomSihua || (() => false)}
                  onCancel={handleCancelSihuaCustom}
                />
              )}
            </div>

            {/* 庙旺亮度源 */}
            <div className={`xuanyu-field-block${brightnessEditorOpen ? " ziwei-field-wide" : ""}`}>
              <FieldSelect
                label="星曜庙旺体系"
                value={schoolOptions.brightnessSource}
                onChange={(val) => handleBrightnessSourceChange(String(val))}
                options={ZIWEI_BRIGHTNESS_SOURCE_OPTIONS}
              />
              {customBrightnessNotice && (
                <div className="ziwei-custom-warning" role="status">
                  {customBrightnessNotice}
                </div>
              )}
              {brightnessEditorOpen && (
                <ZiWeiCustomBrightnessEditor
                  key={`brightness-custom-${brightnessEditorSession}`}
                  initialTable={customBrightnessTable}
                  chartStars={chartStars}
                  onSave={onSaveCustomBrightness || (() => false)}
                  onCancel={handleCancelBrightnessCustom}
                />
              )}
            </div>
          </div>
        </div>

        <div className="ziwei-set-subgroup">
          <div className="ziwei-set-subhead">盘式与历算口径</div>
          <div className="ziwei-set-single-col-grid">
            {/* 盘式选择：纯显示分支，不改安星 */}
            <div className="xuanyu-field-block">
              <FieldSelect
                label="排盘盘式"
                value={schoolOptions.chartType}
                onChange={(val) => onUpdateSchoolOptions({ chartType: Number(val) })}
                options={ZIWEI_CHART_TYPE_OPTIONS}
              />
            </div>

            {/* 晚子时换日 */}
            <div className="xuanyu-field-block">
              <FieldSelect
                label="晚子时规则"
                value={schoolOptions.lateZi === "global" || !schoolOptions.lateZi ? "zi_zheng" : schoolOptions.lateZi}
                onChange={(val) => onUpdateSchoolOptions({ lateZi: String(val) })}
                options={ZIWEI_LATE_ZI_OPTIONS}
              />
            </div>

            {/* 闰月划分 */}
            <div className="xuanyu-field-block">
              <FieldSelect
                label="闰月处理法则"
                value={schoolOptions.leapMonth === "next" ? "next_month" : schoolOptions.leapMonth}
                onChange={(val) => onUpdateSchoolOptions({ leapMonth: String(val) })}
                options={ZIWEI_LEAP_MONTH_OPTIONS}
              />
            </div>

            {/* 定年界线 */}
            <div className="xuanyu-field-block">
              <FieldSelect
                label="岁首定年界线"
                value={schoolOptions.yearBoundary}
                onChange={(val) => onUpdateSchoolOptions({ yearBoundary: String(val) })}
                options={ZIWEI_YEAR_BOUNDARY_OPTIONS}
              />
            </div>

            {/* 天马依据 */}
            <div className="xuanyu-field-block">
              <FieldSelect
                label="天马起法依据"
                value={schoolOptions.tianmaBasis}
                onChange={(val) => onUpdateSchoolOptions({ tianmaBasis: String(val) })}
                options={ZIWEI_TIANMA_BASIS_OPTIONS}
              />
            </div>
          </div>
        </div>
      </div>
    </SidebarSection>
  );
};
