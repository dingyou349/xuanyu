import { Palette, Sparkles, Target } from "lucide-react";
import { Button as ShadcnButton } from "@/components/ui/button";
import { StudioCommandBar, StudioModeSwitch, StudioToggleChip } from "@/components/workbench";
import type { StudioViewMode } from "@/hooks/useStudioPreferences";
import { TechniqueQuickFunctions } from "../../components/workbench/TechniqueQuickFunctions";
import { LiuYaoSelect } from "./LiuYaoSelect";
import { YONGSHEN_LIST } from "./liuyaoBoardHelpers";

export interface LiuYaoCommandBarProps {
  viewMode: StudioViewMode;
  onViewModeChange: (next: StudioViewMode) => void;
  phone: boolean;
  workspacePhase: "reading" | "ritual";
  onToggleRitual: () => void;
  currentAskType: string;
  onAskTypeChange: (nextValue: string) => void;
  highlightYongShen: boolean;
  onToggleHighlightYongShen: () => void;
  wuxingTint: boolean;
  onToggleWuxingTint: () => void;
  hasSaveableResult: boolean;
  randomRunning: boolean;
  onQuickTime: () => void;
  onToggleRandom: () => void;
  onQuickYarrow: () => void;
  canPinSidebar: boolean;
  isPinnedLeft: boolean;
  onTogglePin: () => void;
  settingsDrawerOpen: boolean;
  onOpenSettingsDrawer: (trigger?: HTMLElement | null) => void;
}

export function LiuYaoCommandBar({
  viewMode,
  onViewModeChange,
  phone,
  workspacePhase,
  onToggleRitual,
  currentAskType,
  onAskTypeChange,
  highlightYongShen,
  onToggleHighlightYongShen,
  wuxingTint,
  onToggleWuxingTint,
  hasSaveableResult,
  randomRunning,
  onQuickTime,
  onToggleRandom,
  onQuickYarrow,
  canPinSidebar,
  isPinnedLeft,
  onTogglePin,
  settingsDrawerOpen,
  onOpenSettingsDrawer,
}: LiuYaoCommandBarProps) {
  const quickFunctionActions = viewMode === "pro"
    ? [
        { label: "时间卦", onClick: onQuickTime },
        ...(!phone ? [{ id: "reroll", label: randomRunning ? "停止随机" : "再摇一卦", onClick: onToggleRandom }] : []),
        { label: "蓍草起卦", onClick: onQuickYarrow },
      ]
    : [
        { label: "时间卦", onClick: onQuickTime },
        ...(!phone ? [{ id: "reroll", label: randomRunning ? "停止随机" : "再摇一卦", onClick: onToggleRandom }] : []),
      ];

  return (
    <StudioCommandBar
      ariaLabel="六爻工作台控制轨"
      className="liuyao-studio-command-bar"
      left={
        <>
          <StudioModeSwitch
            value={viewMode}
            onChange={onViewModeChange}
            ariaLabel="六爻体验模式"
            plainLabel="简明问卦"
            proLabel="专业研卦"
            compact={phone}
          />
          <div className="liuyao-ask-quick-wrap">
            <LiuYaoSelect
              aria-label="快捷占测事项"
              searchable
              searchPlaceholder="搜索占测事项"
              value={currentAskType}
              onChange={onAskTypeChange}
            >
              {YONGSHEN_LIST.map((c) => (
                <option key={c.key} value={c.key}>{c.label}</option>
              ))}
            </LiuYaoSelect>
          </div>
        </>
      }
      center={
        !phone && workspacePhase === "reading" ? (
          <>
            <StudioToggleChip
              pressed={highlightYongShen}
              onToggle={onToggleHighlightYongShen}
              icon={<Target size={12} aria-hidden="true" />}
              label="用神高亮"
              title="在本卦主盘标注用神、原神、忌神与仇神角标"
            />
            <StudioToggleChip
              pressed={wuxingTint}
              onToggle={onToggleWuxingTint}
              icon={<Palette size={12} aria-hidden="true" />}
              label="五行着色"
              title="按金木水火土为纳甲干支轻度着色"
            />
          </>
        ) : undefined
      }
      quickFunctions={
        workspacePhase === "reading" ? (
          <TechniqueQuickFunctions
            kind="guazhan"
            label="易卦"
            variant="inline"
            save
            hasResult={hasSaveableResult}
            actions={quickFunctionActions}
          />
        ) : undefined
      }
      actions={
        <ShadcnButton
          type="button"
          size="sm"
          variant={workspacePhase === "ritual" ? "secondary" : "default"}
          className="liuyao-ritual-launch-btn"
          onClick={onToggleRitual}
        >
          <Sparkles size={13} aria-hidden="true" />
          <span>{workspacePhase === "ritual" ? "返回卦盘" : "诚心摇卦"}</span>
        </ShadcnButton>
      }
      sidebarControl={
        !phone
          ? {
              canPin: canPinSidebar,
              pinned: isPinnedLeft,
              onTogglePin,
              drawerOpen: settingsDrawerOpen,
              onOpenDrawer: onOpenSettingsDrawer,
              settingsLabel: "参数",
              settingsAriaLabel: "打开六爻起卦与流派设置",
              pinLabel: "固定参数栏",
              unpinLabel: "收起参数栏",
            }
          : undefined
      }
    />
  );
}
