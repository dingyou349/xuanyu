import React from "react";
import { Compass, LayoutGrid, Sparkles } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/components/ui/select";
import {
  StudioActionButton,
  StudioCommandBar,
  StudioCommandDivider,
  StudioModeSwitch,
  StudioSegmentedControl,
  StudioToggleChip,
} from "../../components/workbench/StudioCommandBar";
import { haptic } from "../../mobile/mobileHaptics";
import { PAIPAN_UI_OPTIONS } from "../../platform/qimen/route";

export interface QiMenCommandBarProps {
  viewMode: "plain" | "pro";
  onViewModeChange: (mode: "plain" | "pro") => void;
  phone: boolean;
  boardShape: "matrix" | "compass";
  onBoardShapeChange: (shape: "matrix" | "compass") => void;
  canRecalculate: boolean;
  paiPanType: number;
  activePaiPanLabel: string;
  onQuickPaiPanChange: (nextType: number) => void;
  glyphMode: "full" | "short";
  onGlyphModeChange: (mode: "full" | "short") => void;
  wuxingTint: boolean;
  onToggleWuxingTint: () => void;
  showChangSheng: boolean;
  onToggleShowChangSheng: () => void;
  quickFunctions: React.ReactNode;
  onAskAi: () => void;
  canPinSidebar: boolean;
  isPinnedLeft: boolean;
  onTogglePin: () => void;
  drawerOpen: boolean;
  onOpenDrawer: () => void;
}

export const QiMenCommandBar: React.FC<QiMenCommandBarProps> = ({
  viewMode,
  onViewModeChange,
  phone,
  boardShape,
  onBoardShapeChange,
  canRecalculate,
  paiPanType,
  activePaiPanLabel,
  onQuickPaiPanChange,
  glyphMode,
  onGlyphModeChange,
  wuxingTint,
  onToggleWuxingTint,
  showChangSheng,
  onToggleShowChangSheng,
  quickFunctions,
  onAskAi,
  canPinSidebar,
  isPinnedLeft,
  onTogglePin,
  drawerOpen,
  onOpenDrawer,
}) => (
  <StudioCommandBar
    className="qimen-command-bar"
    ariaLabel="奇门遁甲工作台指挥轨"
    left={
      <StudioModeSwitch
        ariaLabel="奇门视图模式"
        value={viewMode}
        onChange={onViewModeChange}
        compact={phone}
        plainLabel="简明断事"
        proLabel="专业研局"
        compactPlainLabel="简明"
        compactProLabel="专业"
      />
    }
    center={
      <>
        <StudioSegmentedControl<"matrix" | "compass">
          ariaLabel="奇门盘面形态"
          value={boardShape}
          onValueChange={(next) => {
            haptic("selection");
            onBoardShapeChange(next);
          }}
          options={[
            { value: "matrix", label: "方阵", icon: <LayoutGrid size={12} aria-hidden="true" /> },
            { value: "compass", label: "圆盘", icon: <Compass size={12} aria-hidden="true" /> },
          ]}
        />

        {!phone && viewMode === "pro" && canRecalculate && (
          <>
            <StudioCommandDivider />
            <Select
              value={String(paiPanType)}
              onValueChange={(val) => {
                if (val != null) onQuickPaiPanChange(Number(val));
              }}
            >
              <SelectTrigger
                aria-label="奇门排盘家快切"
                className="qimen-paipan-quick-trigger h-7 min-h-7 max-md:min-h-7 pl-[9px] pr-2 py-0"
              >
                <span>{activePaiPanLabel}</span>
              </SelectTrigger>
              <SelectContent>
                {PAIPAN_UI_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={String(opt.value)} data-value={String(opt.value)}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </>
        )}

        {!phone && viewMode === "pro" && (
          <StudioSegmentedControl<"full" | "short">
            ariaLabel="九宫字式切换"
            value={glyphMode}
            onValueChange={onGlyphModeChange}
            options={[
              { value: "full", label: "全称" },
              { value: "short", label: "简字" },
            ]}
          />
        )}

        <div className="xy-studio-toggle-group">
          <StudioToggleChip
            pressed={wuxingTint}
            onToggle={onToggleWuxingTint}
            label="五行色"
            title="切换全盘矿物五行色 / 默认素墨点朱"
          />
          {!phone && viewMode === "pro" && (
            <StudioToggleChip
              pressed={showChangSheng}
              onToggle={onToggleShowChangSheng}
              label="长生"
              title="在九宫底脚显示十二长生状态"
            />
          )}
        </div>
      </>
    }
    quickFunctions={quickFunctions}
    actions={
      !phone ? (
        <StudioActionButton className="xy-studio-ai-handoff-btn" onClick={onAskAi}>
          <Sparkles size={12} aria-hidden="true" />
          <span>问AI</span>
        </StudioActionButton>
      ) : undefined
    }
    sidebarControl={{
      canPin: canPinSidebar,
      pinned: isPinnedLeft,
      onTogglePin,
      drawerOpen,
      onOpenDrawer,
      settingsLabel: "参数",
      settingsAriaLabel: "参数",
      pinLabel: "固定参数栏",
      unpinLabel: "收起参数栏",
    }}
  />
);
