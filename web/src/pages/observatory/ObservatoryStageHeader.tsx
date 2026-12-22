import { PanelLeftClose, PanelRightClose } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { MotionSharedPill } from "../../components/motion/MotionPrimitives";
import { Icon } from "../../design/icons";
import type { ObservatoryStageMode } from "./DualCoreObservatory";

export type ObservatoryFocusLayoutMode = "oracle" | "split" | "stage";

export interface ObservatoryStageHeaderProps {
  stageMode: ObservatoryStageMode;
  focusMode: ObservatoryFocusLayoutMode;
  stageExpanded: boolean;
  hasChart: boolean;
  chartFreshBadge: boolean;
  stageLabelForChart: string;
  onSelectStageMode: (mode: ObservatoryStageMode) => void;
  onSelectFocusMode: (mode: ObservatoryFocusLayoutMode) => void;
  onCollapsePanel: () => void;
  onOpenFullStudio: () => void;
}

export function ObservatoryStageHeader({
  stageMode,
  focusMode,
  stageExpanded,
  hasChart,
  chartFreshBadge,
  stageLabelForChart,
  onSelectStageMode,
  onSelectFocusMode,
  onCollapsePanel,
  onOpenFullStudio,
}: ObservatoryStageHeaderProps) {
  return (
    <header className="xy-obs-stage-bar">
      <Tabs
        value={stageMode}
        onValueChange={(next) => onSelectStageMode(next as ObservatoryStageMode)}
        className="xy-obs-mode-switch-wrap"
      >
        <TabsList variant="segmented" shape="pill" className="xy-obs-mode-switch" aria-label="实盘舞台视图">
          {(
            [
              { mode: "plain" as const, icon: "sparkle" as const, label: "白话速览", title: "查看普通人白话速览" },
              {
                mode: "chart" as const,
                icon: "technique" as const,
                label: stageMode === "chart" ? stageLabelForChart : "实时盘面",
                title: stageLabelForChart,
              },
              { mode: "overview" as const, icon: "grid" as const, label: "多维概览", title: "并排浏览各术数实算摘要" },
              { mode: "dial" as const, icon: "solsticeDial" as const, label: "浑天观象", title: "节气星历仪" },
              { mode: "dome" as const, icon: "planetariumDome" as const, label: "3D 穹顶", title: "3D 天文馆" },
            ] as const
          ).map((item) => (
            <TabsTrigger
              key={item.mode}
              value={item.mode}
              title={item.title}
              className={`xy-obs-mode-tab${stageMode === item.mode ? " is-active" : ""}${item.mode === "chart" && hasChart ? " has-chart" : ""}`}
            >
              <Icon name={item.icon} size={14} />
              <span className={item.mode === "chart" ? "xy-obs-mode-tab-label" : undefined}>{item.label}</span>
              {item.mode === "chart" && hasChart ? (
                <span className={`xy-obs-live-dot${chartFreshBadge ? " is-pulsing" : ""}`} aria-label="已有实时盘面" />
              ) : null}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      <div className="xy-obs-stage-controls">
        <div className="xy-obs-focus-group" role="group" aria-label="视口布局模式">
          {(
            [
              ["oracle", "专注对话", "收起右侧技法面板"],
              ["split", "同屏对照", "同屏对照"],
              ["stage", "全屏星台", "全屏星台"],
            ] as const
          ).map(([modeKey, label, tip]) => (
            <Button
              key={modeKey}
              type="button"
              variant="ghost"
              size="xs"
              motionPreset="none"
              className={`xy-obs-focus-btn has-motion-pill${focusMode === modeKey ? " is-active" : ""}`}
              aria-label={label}
              title={tip}
              aria-pressed={focusMode === modeKey}
              onClick={() => (modeKey === "oracle" ? onCollapsePanel() : onSelectFocusMode(modeKey))}
            >
              {focusMode === modeKey && (
                <MotionSharedPill
                  layoutId="xy-obs-focus-pill"
                  className="xy-obs-focus-pill-bg"
                />
              )}
              <span className="relative z-[1]">{label}</span>
            </Button>
          ))}
        </div>

        <div className="xy-obs-focus-compact" role="group" aria-label="视口布局切换">
          <Button
            type="button"
            variant="ghost"
            size="xs"
            motionPreset="none"
            className="xy-obs-focus-icon-btn xy-obs-collapse-btn h-7 w-auto min-w-7 gap-1 rounded-full px-1.5 text-[11.5px] font-medium"
            aria-label="收起右侧技法面板"
            title="收起右侧技法面板"
            aria-pressed={focusMode === "oracle"}
            onClick={onCollapsePanel}
          >
            <PanelRightClose className="size-3.5 shrink-0" aria-hidden="true" />
            <span className="xy-obs-collapse-label">收起</span>
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            motionPreset="none"
            className="xy-obs-focus-icon-btn size-7 rounded-full p-0"
            aria-label={stageExpanded ? "同屏对照" : "全屏星台"}
            title={stageExpanded ? "返回同屏对照" : "展开全屏星台"}
            aria-pressed={stageExpanded}
            onClick={() => onSelectFocusMode(stageExpanded ? "split" : "stage")}
          >
            <PanelLeftClose className="size-3.5 shrink-0" aria-hidden="true" />
          </Button>
        </div>

        <Button
          type="button"
          variant="ghost"
          size="xs"
          motionPreset="none"
          className="xy-obs-studio-link"
          onClick={onOpenFullStudio}
        >
          <span>全屏精研</span>
          <span aria-hidden="true">↗</span>
        </Button>
      </div>
    </header>
  );
}
