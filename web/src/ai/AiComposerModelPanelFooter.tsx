import { Crown, Plus, RefreshCw } from "lucide-react";
import { Button as ShadcnButton } from "@/components/ui/button";
import { SegmentedControl } from "@/components/ui/segmented-control";
import type { AiMode, ThinkingLevel } from "../aiModelService";
import { AiReasoningStarSlider } from "./AiReasoningStarSlider";
import { ASK_MODES, ASK_MODE_DESCRIPTIONS, type AskMode } from "./AiAgentModeMenu";
import type { AiConnectivityStatus } from "./panel/useAiConnectivityCheck";
import type { ModelReasoningSupport } from "./providerTelemetry";

export function AiComposerModelPanelHeader({
  mode,
  connectivityStatus,
  connectivityLabel,
  connectivityPinging,
  onDeepPing,
  onRecheckConnectivity,
}: {
  mode: AiMode;
  connectivityStatus?: AiConnectivityStatus;
  connectivityLabel?: string;
  connectivityPinging?: boolean;
  onDeepPing?: () => void;
  onRecheckConnectivity?: () => void;
}) {
  return (
    <>
      <div className="xy-model-panel-head">
        <span className="xy-model-panel-kicker">模型</span>
        <div className="xy-model-panel-head-actions">
          {mode === "custom" && onDeepPing && connectivityStatus && connectivityStatus !== "unconfigured" && (
            <ShadcnButton
              variant="link"
              size="xs"
              type="button"
              className="xy-model-inline-action"
              disabled={connectivityPinging}
              onClick={() => onDeepPing()}
            >
              {connectivityPinging ? "测试中…" : "测速"}
            </ShadcnButton>
          )}
          {onRecheckConnectivity && connectivityStatus && connectivityStatus !== "unconfigured" && (
            <ShadcnButton
              variant="link"
              size="xs"
              type="button"
              className="xy-model-inline-action"
              onClick={onRecheckConnectivity}
            >
              <RefreshCw size={11} aria-hidden="true" />
              重检
            </ShadcnButton>
          )}
        </div>
      </div>

      {connectivityLabel && connectivityStatus && connectivityStatus !== "idle" && (
        <p className="xy-model-status-strip">
          <span className="xy-ai-conn-dot" data-status={connectivityStatus} aria-hidden="true" />
          <span role="status">{connectivityLabel}</span>
        </p>
      )}
    </>
  );
}

export function AiComposerModelPanelFooter({
  model,
  thinkingLevel,
  reasoningAvailable,
  reasoningSupport,
  disabled,
  askMode,
  piToolsAvailable,
  onThinkingChange,
  onAskModeChange,
  onManageProviders,
  onOpenSubscription,
  onClosePanel,
}: {
  model: string;
  thinkingLevel: ThinkingLevel;
  reasoningAvailable: boolean;
  reasoningSupport?: ModelReasoningSupport;
  disabled: boolean;
  askMode?: AskMode;
  piToolsAvailable: boolean;
  onThinkingChange: (level: ThinkingLevel) => void;
  onAskModeChange?: (mode: AskMode) => void;
  onManageProviders: () => void;
  onOpenSubscription?: () => void;
  onClosePanel: () => void;
}) {
  return (
    <>
      <div className="xy-model-panel-controls">
        <AiReasoningStarSlider
          className="ai-reasoning-slider"
          thinkingLevel={thinkingLevel}
          levels={reasoningSupport?.levels}
          reasoningSupport={reasoningSupport}
          showTicks
          model={model}
          reasoningAvailable={reasoningAvailable}
          disabled={disabled}
          onChange={onThinkingChange}
        />
        {!reasoningAvailable && <p className="ai-reasoning-help">暂不支持调节</p>}

        {askMode && onAskModeChange && (
          <div className="xy-model-askmode">
            <div className="xy-model-askmode-head">
              <span>推演模式</span>
              <small>{ASK_MODE_DESCRIPTIONS[askMode]}</small>
            </div>
            <SegmentedControl
              ariaLabel="推演模式"
              value={askMode}
              onValueChange={(value) => {
                const next = value as AskMode;
                if (next !== "chat" && !piToolsAvailable) return;
                onAskModeChange(next);
              }}
              options={(Object.entries(ASK_MODES) as Array<[AskMode, string]>).map(
                ([value, label]) => ({
                  value,
                  label,
                  disabled: value !== "chat" && !piToolsAvailable,
                }),
              )}
            />
          </div>
        )}
      </div>

      <div className="xy-model-panel-foot">
        <ShadcnButton
          type="button"
          variant="outline"
          size="sm"
          className="xy-model-foot-btn"
          onClick={() => {
            onClosePanel();
            onManageProviders();
          }}
        >
          <Plus size={13} aria-hidden="true" />
          管理供应商
        </ShadcnButton>
        {onOpenSubscription && (
          <ShadcnButton
            type="button"
            variant="secondary"
            size="sm"
            className="xy-model-foot-btn"
            onClick={() => {
              onClosePanel();
              onOpenSubscription();
            }}
          >
            <Crown size={13} aria-hidden="true" />
            订阅与额度
          </ShadcnButton>
        )}
      </div>
    </>
  );
}
