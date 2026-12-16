import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/components/ui/select";
import React from "react";
import {
  StudioCommandBar,
  StudioSegmentedControl,
  TechniqueQuickFunctions,
} from "../../components/workbench";
import type { StudioViewMode } from "../../hooks/useStudioPreferences";
import {
  ZIWEI_PRESET_SELECT_OPTIONS,
  type ZiWeiSchoolOptions,
} from "./ziweiSettingsConfig";
import { presetPatchFromKey } from "./ziweiStudioHelpers";

export interface ZiWeiDualToggleProps {
  dualView: "day" | "next";
  onChange: (next: "day" | "next") => void;
  onResetLuck: () => void;
}

export const ZiWeiDualToggle: React.FC<ZiWeiDualToggleProps> = ({
  dualView,
  onChange,
  onResetLuck,
}) => (
  <RadioGroup<"day" | "next">
    className="xuanyu-ziwei-dual-toggle-bar xy-studio-seg-group"
    aria-label="晚子时双盘"
    value={dualView}
    onValueChange={(value) => {
      onChange(value);
      onResetLuck();
    }}
  >
    {(["day", "next"] as const).map((val) => (
      <RadioGroupItem
        key={val}
        variant="segment"
        nativeButton
        render={<button type="button" />}
        value={val}
        className={`xy-studio-seg-item xuanyu-dual-toggle-btn${dualView === val ? " is-active" : ""}`}
        onClick={() => {
          if (dualView === val) onResetLuck();
        }}
      >
        {val === "day" ? "当日盘" : "次日盘"}
      </RadioGroupItem>
    ))}
  </RadioGroup>
);

export interface ZiWeiStudioCommandBarProps {
  phone: boolean;
  chartName?: string;
  shortGenderJu: string;
  viewMode: StudioViewMode;
  onViewModeChange: (next: StudioViewMode) => void;
  dualToggleNode: React.ReactNode;
  chartType: number;
  currentSchoolPreset: string;
  onUpdateSchoolOptions: (patch: Partial<ZiWeiSchoolOptions>) => void;
  onPickQuickPreset: (key: string) => void;
  notesOpen: boolean;
  onOpenNotes: () => void;
  mobileBoardView: "grid" | "cards";
  onMobileBoardViewChange: (next: "grid" | "cards") => void;
  canPinSidebar: boolean;
  zeriMode: boolean;
  isPinnedLeft: boolean;
  onTogglePin: () => void;
  showMobileDrawer: boolean;
  onOpenDrawer: () => void;
}

export const ZiWeiStudioCommandBar: React.FC<ZiWeiStudioCommandBarProps> = ({
  phone,
  chartName,
  shortGenderJu,
  viewMode,
  onViewModeChange,
  dualToggleNode,
  chartType,
  currentSchoolPreset,
  onUpdateSchoolOptions,
  onPickQuickPreset,
  notesOpen,
  onOpenNotes,
  mobileBoardView,
  onMobileBoardViewChange,
  canPinSidebar,
  zeriMode,
  isPinnedLeft,
  onTogglePin,
  showMobileDrawer,
  onOpenDrawer,
}) => {
  const currentPresetLabel =
    ZIWEI_PRESET_SELECT_OPTIONS.find((opt) => opt.value === currentSchoolPreset)?.label || "三合派";

  return (
    <StudioCommandBar
      className="ziwei-command-bar"
      ariaLabel="紫微工作台控制栏"
      left={
        <>
          {!phone && <strong className="ziwei-command-title">{chartName || "紫微命盘"}</strong>}
          {!phone && <span className="ziwei-command-ju xy-studio-meta-pill">{shortGenderJu}</span>}
          <StudioSegmentedControl<StudioViewMode>
            ariaLabel="紫微视图模式"
            value={viewMode}
            onValueChange={onViewModeChange}
            options={[
              { value: "plain", label: phone ? "简明" : "简明解读", ariaLabel: "简明解读" },
              { value: "pro", label: phone ? "专业" : "专业研盘", ariaLabel: "专业研盘" },
            ]}
          />
          {!phone && dualToggleNode}
        </>
      }
      center={
        !phone && viewMode === "pro" ? (
          <>
            <StudioSegmentedControl<string>
              ariaLabel="排盘盘式快切"
              value={String(chartType)}
              onValueChange={(val) => onUpdateSchoolOptions({ chartType: Number(val) })}
              options={[
                { value: "1", label: "四化盘" },
                { value: "0", label: "三合盘" },
              ]}
            />
            <Select
              value={currentSchoolPreset}
              onValueChange={(nextKey) => {
                if (!nextKey) return;
                const key = String(nextKey);
                const patch = presetPatchFromKey(key);
                if (!patch) return;
                onPickQuickPreset(key);
                onUpdateSchoolOptions(patch);
              }}
            >
              <SelectTrigger aria-label="快捷流派预设" className="ziwei-preset-quick-trigger">
                <span>{currentPresetLabel}</span>
              </SelectTrigger>
              <SelectContent>
                {ZIWEI_PRESET_SELECT_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value} data-value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </>
        ) : undefined
      }
      quickFunctions={
        !phone ? (
          <TechniqueQuickFunctions
            variant="inline"
            kind="ziwei"
            label="紫微"
            actions={[{ label: "笔记", onClick: onOpenNotes, dialog: true, expanded: notesOpen }]}
          />
        ) : undefined
      }
      actions={
        phone ? (
          <StudioSegmentedControl<"grid" | "cards">
            ariaLabel="紫微移动视图"
            value={mobileBoardView}
            onValueChange={onMobileBoardViewChange}
            options={[
              { value: "grid", label: "方阵" },
              { value: "cards", label: "卡片" },
            ]}
          />
        ) : undefined
      }
      sidebarControl={{
        canPin: canPinSidebar && !zeriMode,
        pinned: isPinnedLeft,
        onTogglePin,
        drawerOpen: showMobileDrawer,
        onOpenDrawer,
        settingsLabel: "参数",
        settingsAriaLabel: "紫微参数设置",
        pinLabel: "固定参数栏",
        unpinLabel: "收起参数栏",
      }}
    />
  );
};
