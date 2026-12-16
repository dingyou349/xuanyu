import { Button as ShadcnButton } from "@/components/ui/button";
import { FieldLegend, FieldSet } from "@/components/ui/field";
import { ChevronRight, Layers, Sliders, Sparkles } from "lucide-react";
import React from "react";
import { CheckboxField, FieldSelect, SidebarSection } from "../../components/shared";
import { DI_ZI } from "./ziweiConstants";
import {
  ZW_DISPLAY_GROUPS,
  ZW_DISPLAY_OVERLAYS,
  ZW_DISPLAY_PRESETS,
  displayPresetLabel,
  displayPresetOf,
  type ZiWeiDisplayOptions,
  type ZiWeiSchoolOptions,
} from "./ziweiSettingsConfig";
import type { ZiWeiTaiSuiRelative } from "./ziweiTypes";

export interface ZiWeiSettingsPlainClarityProps {
  displayOptions: ZiWeiDisplayOptions;
  onUpdateDisplayOptions: (patch: Partial<ZiWeiDisplayOptions>) => void;
  onExpandProSchool: () => void;
  onSwitchToPro?: () => void;
}

export const ZiWeiSettingsPlainClarity: React.FC<ZiWeiSettingsPlainClarityProps> = ({
  displayOptions,
  onUpdateDisplayOptions,
  onExpandProSchool,
  onSwitchToPro,
}) => {
  const activeDisplayPreset = displayPresetOf(displayOptions);

  return (
    <>
      <section className="ziwei-set-card ziwei-set-plain-clarity" aria-label="盘面清晰度设置">
        <div className="ziwei-set-card-static-head">
          <span className="ziwei-set-title-with-icon">
            <Sliders size={14} aria-hidden="true" />
            盘面清晰度
          </span>
          <small>一键切换星曜密度</small>
        </div>
        <div className="ziwei-set-preset-pills" role="group" aria-label="盘面清爽度档位">
          {(
            [
              ["minimal", "精简", "仅主星与四化"],
              ["standard", "标准", "主辅星+杂曜"],
              ["full", "完整", "含十二神与岁数"],
            ] as const
          ).map(([key, title, desc]) => (
            <button
              key={key}
              type="button"
              aria-pressed={activeDisplayPreset === key}
              className={`ziwei-set-preset-pill ${activeDisplayPreset === key ? "is-active" : ""}`}
              onClick={() => {
                const preset = ZW_DISPLAY_PRESETS[key];
                if (preset) onUpdateDisplayOptions(preset);
              }}
            >
              <strong>{title}</strong>
              <span>{desc}</span>
            </button>
          ))}
        </div>

        <div className="ziwei-set-plain-toggles">
          <CheckboxField
            checked={displayOptions.showStarLight}
            label="庙旺标注"
            className="xy-workbench-choice"
            onChange={(checked) => onUpdateDisplayOptions({ showStarLight: checked })}
          />
          <CheckboxField
            checked={displayOptions.showOthers}
            label="显示杂曜"
            className="xy-workbench-choice"
            onChange={(checked) => onUpdateDisplayOptions({ showOthers: checked })}
          />
          <CheckboxField
            checked={displayOptions.showBodyPalace}
            label="身宫同缠"
            ariaLabel="身宫同缠标记"
            className="xy-workbench-choice"
            onChange={(checked) => onUpdateDisplayOptions({ showBodyPalace: checked })}
          />
        </div>
      </section>

      <section className="ziwei-set-pro-gateway">
        <div className="ziwei-set-pro-gateway-copy">
          <strong>
            <Sparkles size={13} aria-hidden="true" />
            需要调整流派与专业算法？
          </strong>
          <p>支持 10 大传本流派预设、自定义十干四化/庙旺表及 6 项流派叠层（借宫 / 活盘 / 气数位等）。</p>
        </div>
        <div className="ziwei-set-pro-gateway-actions">
          <button
            type="button"
            className="ziwei-set-gateway-btn is-primary"
            onClick={onExpandProSchool}
          >
            <span>展开专业流派与传本算法</span>
            <ChevronRight size={13} aria-hidden="true" />
          </button>
          {onSwitchToPro && (
            <button
              type="button"
              className="ziwei-set-gateway-btn"
              onClick={onSwitchToPro}
            >
              直接切入专业研盘
            </button>
          )}
        </div>
      </section>
    </>
  );
};

export interface ZiWeiSettingsDisplaySectionProps {
  displayOptions: ZiWeiDisplayOptions;
  onUpdateDisplayOptions: (patch: Partial<ZiWeiDisplayOptions>) => void;
  schoolOptions: ZiWeiSchoolOptions;
  onUpdateSchoolOptions: (patch: Partial<ZiWeiSchoolOptions>) => void;
  overlayExtras: Record<string, unknown>;
}

export const ZiWeiSettingsDisplaySection: React.FC<ZiWeiSettingsDisplaySectionProps> = ({
  displayOptions,
  onUpdateDisplayOptions,
  schoolOptions,
  onUpdateSchoolOptions,
  overlayExtras,
}) => {
  const taiSuiRelatives: ZiWeiTaiSuiRelative[] = Array.isArray(schoolOptions.taiSuiRelatives)
    ? (schoolOptions.taiSuiRelatives as ZiWeiTaiSuiRelative[])
    : [];
  const setTaiSuiRelatives = (next: ZiWeiTaiSuiRelative[]) => {
    onUpdateSchoolOptions({ taiSuiRelatives: next });
  };
  const onUpdateRelative = (idx: number, patch: Partial<ZiWeiTaiSuiRelative>) => {
    setTaiSuiRelatives(taiSuiRelatives.map((rel, i) => (i === idx ? { ...rel, ...patch } : rel)));
  };
  const removeRelative = (idx: number) => {
    setTaiSuiRelatives(taiSuiRelatives.filter((_, i) => i !== idx));
  };

  const activeDisplayPreset = displayPresetOf(displayOptions);
  const activeOverlayCount = ZW_DISPLAY_OVERLAYS.filter(({ key }) => overlayExtras[key] === true).length;

  return (
    <>
      <SidebarSection
        icon={<Sliders size={14} />}
        title="盘面显示与标记"
        extra={<span className="ziwei-set-badge">{displayPresetLabel(activeDisplayPreset)}</span>}
        role="group"
        aria-label="盘面显示与标记"
        className="ziwei-set-card mb-0"
      >
        <div className="xy-workbench-settings-stack ziwei-set-display-stack">
          <FieldSelect
            label="盘面显示"
            value={activeDisplayPreset}
            onChange={(value) => {
              const preset = ZW_DISPLAY_PRESETS[value];
              if (preset) onUpdateDisplayOptions(preset);
            }}
            options={[
              { value: "full", label: "完整" },
              { value: "standard", label: "标准" },
              { value: "minimal", label: "精简" },
              { value: "custom", label: "自定义" },
            ]}
          />
          <FieldSelect<ZiWeiDisplayOptions["centerContent"]>
            label="中宫信息展示层级"
            value={displayOptions.centerContent}
            onChange={(centerContent) => onUpdateDisplayOptions({ centerContent })}
            options={[
              { value: "clean", label: "简洁模式 (四柱核心与命身主)", shortLabel: "简洁模式" },
              { value: "bazi", label: "四柱与节气要素" },
              { value: "full", label: "全量信息 (含子斗、斗君与对冲)", shortLabel: "全量信息" },
            ]}
          />
          {ZW_DISPLAY_GROUPS.map(({ title, options }) => (
            <div key={title} className="ziwei-set-display-group">
              <FieldSet className="min-w-0 gap-1.5 border-0 p-0">
                <FieldLegend
                  variant="label"
                  className="ziwei-set-subhead mb-0 px-0 data-[variant=label]:text-[11px]"
                >
                  {title}
                </FieldLegend>
                <div className="grid grid-cols-2 gap-1.5">
                  {options.map(([key, label, shortLabel]) => {
                    const oppositeLine = key === "showSfszLine";
                    const disabled = oppositeLine && schoolOptions.chartType === 1;
                    return (
                      <CheckboxField
                        key={key}
                        checked={key === "showTips" ? displayOptions.showTips !== false : displayOptions[key]}
                        disabled={disabled}
                        label={shortLabel ?? label}
                        ariaLabel={shortLabel ? label : undefined}
                        subtitle={disabled ? "四化盘不画该虚线，切换到三合盘后可用" : undefined}
                        className={
                          oppositeLine || key === "showTips"
                            ? "xy-workbench-choice col-span-full"
                            : "xy-workbench-choice"
                        }
                        onChange={(checked) => onUpdateDisplayOptions({ [key]: checked })}
                      />
                    );
                  })}
                </div>
              </FieldSet>
            </div>
          ))}
        </div>
      </SidebarSection>

      {/* 叠层只影响显示，沿用流派预设的选项值。 */}
      <SidebarSection
        icon={<Layers size={14} />}
        title="流派叠层（显示）"
        extra={
          <span className={`ziwei-set-badge tabular-nums${activeOverlayCount > 0 ? " is-active" : ""}`}>
            {activeOverlayCount}/{ZW_DISPLAY_OVERLAYS.length}
          </span>
        }
        role="group"
        aria-label="流派叠层（显示）"
        className="ziwei-set-card mb-0"
      >
        <div className="@container/ziwei-overlays">
          <div className="grid gap-1.5 @min-[20rem]/ziwei-overlays:grid-cols-2">
            {ZW_DISPLAY_OVERLAYS.map(({ key, label, subtitle }) => (
              <CheckboxField
                key={key}
                checked={overlayExtras[key] === true}
                label={label}
                subtitle={subtitle}
                className="xy-workbench-choice"
                onChange={(checked) => onUpdateSchoolOptions({ [key]: checked })}
              />
            ))}
          </div>
        </div>

        {overlayExtras.taiSuiRuGua === true && (
          <div className="ziwei-relative-editor mt-2 grid gap-2 border-t border-xy-border pt-2">
            {taiSuiRelatives.map((rel, idx) => (
              <div key={`rel-${idx}`} className="ziwei-relative-row grid min-w-0 grid-cols-2 gap-1">
                <FieldSelect
                  ariaLabel={`关系人${idx + 1}生肖`}
                  value={rel.branch || ""}
                  onChange={(val) => onUpdateRelative(idx, { branch: String(val) })}
                  options={DI_ZI.map((zhi) => ({ value: zhi, label: `${zhi}（生肖）`, shortLabel: `生肖${zhi}` }))}
                />
                <FieldSelect
                  ariaLabel={`关系人${idx + 1}角色`}
                  value={rel.role || ""}
                  onChange={(val) => onUpdateRelative(idx, { role: String(val) })}
                  options={[
                    { value: "", label: "（角色）", shortLabel: "角色" },
                    ...["父", "母", "配偶", "子", "女", "兄弟", "姊妹", "友"].map((r) => ({
                      value: r,
                      label: r,
                    })),
                  ]}
                />
                <FieldSelect
                  ariaLabel={`关系人${idx + 1}性别`}
                  value={rel.sex || ""}
                  onChange={(val) => onUpdateRelative(idx, { sex: String(val) })}
                  options={[
                    { value: "", label: "（性别）", shortLabel: "性别" },
                    { value: "male", label: "男" },
                    { value: "female", label: "女" },
                  ]}
                />
                <ShadcnButton
                  variant="ghost"
                  size="sm"
                  className="min-h-(--xy-settings-control-height)"
                  aria-label={`移除关系人${idx + 1}`}
                  onClick={() => removeRelative(idx)}
                  type="button"
                >
                  移除
                </ShadcnButton>
              </div>
            ))}
            <ShadcnButton
              variant="outline"
              size="sm"
              className="min-h-(--xy-settings-control-height)"
              onClick={() =>
                setTaiSuiRelatives([...taiSuiRelatives, { branch: "子", role: "", sex: "" }])
              }
              type="button"
            >
              ＋添加关系人
            </ShadcnButton>
          </div>
        )}
      </SidebarSection>
    </>
  );
};
