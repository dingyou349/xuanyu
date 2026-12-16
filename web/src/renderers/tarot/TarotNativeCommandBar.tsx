import React from "react";
import { ChevronDown, Maximize2, Sparkles } from "lucide-react";
import { Button as ShadcnButton } from "@/components/ui/button";
import { TechniqueQuickFunctions } from "../../components/workbench/TechniqueQuickFunctions";
import {
  StudioCommandBar,
  StudioModeSwitch,
  StudioToggleChip,
} from "../../components/workbench/StudioCommandBar";
import type { StudioViewMode } from "../../hooks/useStudioPreferences";
import type { SourceDeck, SourceSpread } from "./starqueNativeContract";

export interface TarotNativeCommandBarProps {
  viewMode: StudioViewMode;
  onChangeViewMode: (next: StudioViewMode) => void;
  phone: boolean;
  workspacePhase: "reading" | "ritual";
  onToggleWorkspacePhase: () => void;
  hasDisplayed: boolean;
  hasResult: boolean;
  busy: boolean;
  deck: SourceDeck;
  spread: SourceSpread | undefined;
  sourceSpread: string;
  visualPickerOpen: boolean;
  onOpenVisualPicker: () => void;
  showDignityOverlay: boolean;
  onToggleDignityOverlay: () => void;
  focusAltar: boolean;
  onToggleFocusAltar: () => void;
  pinnedSidebar: boolean;
  onTogglePinnedSidebar: () => void;
  settingsDrawerOpen: boolean;
  onOpenSettingsDrawer: (trigger?: HTMLElement | null) => void;
  onSaveCase?: () => void;
}

export function TarotNativeCommandBar({
  viewMode,
  onChangeViewMode,
  phone,
  workspacePhase,
  onToggleWorkspacePhase,
  hasDisplayed,
  hasResult,
  busy,
  deck,
  spread,
  sourceSpread,
  visualPickerOpen,
  onOpenVisualPicker,
  showDignityOverlay,
  onToggleDignityOverlay,
  focusAltar,
  onToggleFocusAltar,
  pinnedSidebar,
  onTogglePinnedSidebar,
  settingsDrawerOpen,
  onOpenSettingsDrawer,
  onSaveCase,
}: TarotNativeCommandBarProps) {
  return (
    <StudioCommandBar
      ariaLabel="塔罗工作台控制轨"
      className="tarot-studio-command-bar"
      left={
        <>
          <StudioModeSwitch
            value={viewMode}
            onChange={onChangeViewMode}
            ariaLabel="塔罗体验模式"
            plainLabel="简明问牌"
            proLabel="专业研阵"
            compact={phone}
          />
          <button
            type="button"
            className="tarot-picker-trigger"
            aria-haspopup="dialog"
            aria-expanded={visualPickerOpen}
            onClick={onOpenVisualPicker}
          >
            <span className="tarot-picker-trigger-title">
              {spread?.label || sourceSpread} · {deck.title.split(" ")[0]}
            </span>
            <span className="tarot-picker-trigger-badge">
              {sourceSpread === "opening_of_key"
                ? "五操作"
                : sourceSpread === "first_reversal"
                  ? "首逆"
                  : `${spread?.count || 0}张`}
            </span>
            <ChevronDown size={13} aria-hidden="true" />
          </button>
        </>
      }
      center={
        !phone && workspacePhase === "reading" ? (
          <>
            {viewMode === "pro" && deck.caps.dignities ? (
              <StudioToggleChip
                pressed={showDignityOverlay}
                onToggle={onToggleDignityOverlay}
                label="尊位微标"
                title="在暗夜牌桌上叠加元素尊位强弱徽标"
              />
            ) : null}
            <StudioToggleChip
              pressed={focusAltar}
              onToggle={onToggleFocusAltar}
              icon={<Maximize2 size={12} aria-hidden="true" />}
              label="全屏观阵"
              title="暂时收起右侧解读区，让大牌阵铺满整屏"
            />
          </>
        ) : undefined
      }
      quickFunctions={
        phone && workspacePhase === "reading" ? (
          <TechniqueQuickFunctions
            kind="tarot"
            label="塔罗"
            save
            hasResult={hasResult && !busy}
            onSave={onSaveCase}
          />
        ) : undefined
      }
      actions={
        workspacePhase === "ritual" && !hasDisplayed ? undefined : (
          <ShadcnButton
            type="button"
            size="sm"
            variant={workspacePhase === "ritual" ? "secondary" : "default"}
            className="tarot-ritual-launch-btn"
            onClick={onToggleWorkspacePhase}
          >
            <Sparkles size={13} aria-hidden="true" />
            <span>{workspacePhase === "ritual" ? "返回牌阵" : "新占问"}</span>
          </ShadcnButton>
        )
      }
      sidebarControl={
        !phone
          ? {
              canPin: workspacePhase === "reading" && viewMode === "pro",
              pinned: workspacePhase === "reading" && viewMode === "pro" && pinnedSidebar,
              onTogglePin: onTogglePinnedSidebar,
              drawerOpen: settingsDrawerOpen,
              onOpenDrawer: onOpenSettingsDrawer,
              settingsLabel: "参数",
              settingsAriaLabel: "打开塔罗抽牌与牌阵设置",
              pinLabel: "固定参数栏",
              unpinLabel: "收起参数栏",
            }
          : undefined
      }
    />
  );
}
