import { Button as ShadcnButton } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ResponsiveDialog } from "@/components/ui/responsive-dialog";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Brain, Check, ChevronDown, Compass, Cpu } from "lucide-react";
import type { ReactElement, ReactNode } from "react";
import type { AiMode, ThinkingLevel } from "../../aiModelService";
import { describeReasoningEffort } from "../../aiModelService";
import { ASK_MODES, ASK_MODE_DESCRIPTIONS, type AskMode } from "../AiAgentModeMenu";
import { reasoningLevelLabel } from "../AiReasoningStarSlider";
import { clampThinkingLevelToSupport, type ModelReasoningSupport } from "../providerTelemetry";

export interface OracleToolOverlayProps {
  compact: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  align?: "start" | "end";
  label: string;
  popoverClassName: string;
  renderTrigger: (extraProps: {
    onClick?: () => void;
    "aria-expanded"?: boolean;
    "aria-haspopup"?: "dialog";
  }) => ReactElement;
  children: ReactNode;
}

export function OracleToolOverlay({
  compact,
  open,
  onOpenChange,
  align = "start",
  label,
  popoverClassName,
  renderTrigger,
  children,
}: OracleToolOverlayProps) {
  if (compact) {
    return (
      <>
        {renderTrigger({
          onClick: () => onOpenChange(true),
          "aria-expanded": open,
          "aria-haspopup": "dialog",
        })}
        <ResponsiveDialog
          open={open}
          onClose={() => onOpenChange(false)}
          label={label}
          className="xy-oracle-mobile-sheet"
        >
          <div className="xy-oracle-sheet-body">{children}</div>
        </ResponsiveDialog>
      </>
    );
  }

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger render={renderTrigger({})} />
      <PopoverContent side="top" align={align} sideOffset={10} collisionPadding={12} className={popoverClassName}>
        {children}
      </PopoverContent>
    </Popover>
  );
}

export function OracleEngineMenu({
  compactDrawer,
  open,
  onOpenChange,
  aiMode,
  engineLabel,
  askMode,
  piToolsAvailable,
  onAskModeChange,
  onModeChange,
  onOpenCustomConfig,
}: {
  compactDrawer: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  aiMode: AiMode;
  engineLabel: string;
  askMode: AskMode;
  piToolsAvailable: boolean;
  onAskModeChange: (mode: AskMode) => void;
  onModeChange: (mode: AiMode) => void;
  onOpenCustomConfig: () => void;
}) {
  return (
    <OracleToolOverlay
      compact={compactDrawer}
      open={open}
      onOpenChange={onOpenChange}
      align="start"
      label="模型与推演模式"
      popoverClassName="xy-oracle-popover xy-oracle-popover-engine"
      renderTrigger={(extraProps) => (
        <ShadcnButton
          type="button"
          variant="ghost"
          size="xs"
          className="xy-oracle-ghost-btn xy-oracle-pill-engine"
          aria-label={`当前模式：${engineLabel}`}
          title={`${engineLabel} · ${ASK_MODES[askMode]}`}
          {...extraProps}
        >
          <Cpu size={13} aria-hidden="true" />
          <span className="xy-oracle-pill-text">{engineLabel}</span>
          {askMode !== "chat" && <span className="xy-oracle-pill-seal-dot" aria-hidden="true" />}
          <ChevronDown size={12} className="xy-oracle-pill-caret" aria-hidden="true" />
        </ShadcnButton>
      )}
    >
      <div className="xy-oracle-pop-head">
        <span className="xy-oracle-pop-kicker">模型与模式</span>
        <ShadcnButton
          type="button"
          variant="ghost"
          size="xs"
          className="xy-oracle-pop-link"
          onClick={() => {
            onOpenChange(false);
            onOpenCustomConfig();
          }}
        >
          去设置
        </ShadcnButton>
      </div>

      <div className="xy-oracle-pop-section">
        <span className="xy-oracle-pop-label">模型来源</span>
        <SegmentedControl
          ariaLabel="模型接入模式"
          value={aiMode === "custom" ? "custom" : "server"}
          onValueChange={(value) => onModeChange(value as AiMode)}
          options={[
            { value: "server", label: "云端模型" },
            { value: "custom", label: "自定义 API" },
          ]}
        />
      </div>

      <div className="xy-oracle-pop-section">
        <span className="xy-oracle-pop-label">推演模式</span>
        <div className="xy-oracle-pop-list">
          {(Object.entries(ASK_MODES) as Array<[AskMode, string]>).map(([key, label]) => {
            const active = askMode === key;
            const modeDisabled = key !== "chat" && !piToolsAvailable;
            return (
              <ShadcnButton
                key={key}
                type="button"
                variant="ghost"
                size="xs"
                disabled={modeDisabled}
                className={`xy-oracle-pop-item${active ? " is-selected" : ""}`}
                onClick={() => onAskModeChange(key)}
              >
                <div className="xy-oracle-preset-copy">
                  <strong>
                    <Compass size={12} aria-hidden="true" /> {label}
                  </strong>
                  <span>{ASK_MODE_DESCRIPTIONS[key]}</span>
                </div>
                {active && <Check size={13} aria-hidden="true" />}
              </ShadcnButton>
            );
          })}
        </div>
      </div>
    </OracleToolOverlay>
  );
}

const DEFAULT_THINKING_LEVELS: readonly ThinkingLevel[] = ["default", "low", "medium", "high"];

export function OracleReasoningMenu({
  compactDrawer,
  open,
  onOpenChange,
  thinkingLevel,
  reasoningSupport,
  reasoningModel,
  onThinkingChange,
}: {
  compactDrawer: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  thinkingLevel: ThinkingLevel;
  reasoningSupport?: ModelReasoningSupport | null;
  reasoningModel?: string;
  onThinkingChange: (level: ThinkingLevel) => void;
}) {
  const effectiveLevel = reasoningSupport ? clampThinkingLevelToSupport(thinkingLevel, reasoningSupport) : thinkingLevel;
  const currentLabel = reasoningLevelLabel(effectiveLevel);
  const supportedLevels: readonly ThinkingLevel[] = reasoningSupport?.levels?.length
    ? reasoningSupport.levels
    : DEFAULT_THINKING_LEVELS;

  return (
    <OracleToolOverlay
      compact={compactDrawer}
      open={open}
      onOpenChange={onOpenChange}
      align="start"
      label="思考深度"
      popoverClassName="xy-oracle-popover xy-oracle-popover-reasoning"
      renderTrigger={(extraProps) => (
        <ShadcnButton
          type="button"
          variant="ghost"
          size="xs"
          className="xy-oracle-ghost-btn xy-oracle-pill-reasoning"
          aria-label={`模型推理程度：${currentLabel}`}
          title={describeReasoningEffort(reasoningModel || "", effectiveLevel, reasoningSupport ?? undefined)}
          {...extraProps}
        >
          <Brain size={13} aria-hidden="true" />
          <span className="xy-oracle-pill-text">{currentLabel}</span>
          <ChevronDown size={12} className="xy-oracle-pill-caret" aria-hidden="true" />
        </ShadcnButton>
      )}
    >
      <div className="xy-oracle-pop-head">
        <span className="xy-oracle-pop-kicker">思考深度</span>
      </div>
      <div className="xy-oracle-pop-list">
        {supportedLevels.map((lvl) => {
          const active = effectiveLevel === lvl;
          const label = reasoningLevelLabel(lvl);
          return (
            <ShadcnButton
              key={lvl}
              type="button"
              variant="ghost"
              size="xs"
              className={`xy-oracle-pop-item${active ? " is-selected" : ""}`}
              onClick={() => {
                onThinkingChange(lvl);
                onOpenChange(false);
              }}
            >
              <span>{label}</span>
              {active && <Check size={13} aria-hidden="true" />}
            </ShadcnButton>
          );
        })}
      </div>
    </OracleToolOverlay>
  );
}
