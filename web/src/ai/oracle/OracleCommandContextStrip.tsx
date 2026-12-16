import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button as ShadcnButton } from "@/components/ui/button";
import { AlertCircle, ArrowUp, Square, X } from "lucide-react";
import type { RefObject } from "react";
import type { Chart } from "../../types";
import type { AiNoModelPreview } from "../AiChatStreamView";
import type { DerivedContextInspection } from "../AiContextInspectorDrawer";
import type { AiSendContextResult } from "../aiSendContext";
import type { IntentTechniqueSuggestion } from "../intentTechniqueAdvisor";
import type { OracleAskPayload } from "../oracleBridge";
import type { ContextLayerSummary } from "../provenanceContracts";
import { formatTokenCount, formatTokenSpeed } from "../providerTelemetry";
import type { WenceTechniqueChipInfo, WenceTechniquePreset } from "../wenceTechniquePresets";
import type { OracleContextCapsulesMeta, OracleLiveStreamStats } from "./OracleCommandBar";

export interface ImplicitLayerBadge {
  key: string;
  label: string;
  title: string;
}

function formatApproxChars(chars: number): string {
  if (chars >= 1000) return `${(chars / 1000).toFixed(1)}k`;
  return String(chars);
}

export function deriveImplicitLayerBadges(args: {
  contextCapsules?: OracleContextCapsulesMeta | null;
  activeContextLayers?: readonly ContextLayerSummary[];
  derivedInspection: DerivedContextInspection | null;
  sendContext?: AiSendContextResult | null;
}): ImplicitLayerBadge[] {
  const { contextCapsules, activeContextLayers, derivedInspection, sendContext } = args;
  const badges: ImplicitLayerBadge[] = [];
  const layerByKind = new Map((activeContextLayers ?? []).map((layer) => [layer.kind, layer]));
  const matCount =
    contextCapsules?.materialCount ??
    derivedInspection?.materialCount ??
    (layerByKind.get("materials")?.status === "ready" || layerByKind.get("materials")?.status === "clipped" ? 1 : 0);
  if (matCount > 0) {
    badges.push({
      key: "materials",
      label: `资料 ${matCount}`,
      title: `已附带 ${matCount} 份本机资料 · 点击查看发送内容`,
    });
  }
  const memCount = contextCapsules?.memoryCount ?? 0;
  const hasMem =
    Boolean(contextCapsules?.hasMemory) ||
    memCount > 0 ||
    Boolean(derivedInspection?.hasMemory) ||
    layerByKind.get("memory")?.status === "ready";
  if (hasMem) {
    badges.push({
      key: "memory",
      label: memCount > 0 ? `记忆 ${memCount}` : "记忆",
      title: "已附带本机确认记忆 · 点击查看发送内容",
    });
  }
  const hasStyle =
    Boolean(contextCapsules?.hasPersonalStyle) ||
    Boolean(derivedInspection?.hasPersonalStyle) ||
    layerByKind.get("personal-style")?.status === "ready";
  if (hasStyle) {
    badges.push({
      key: "personal-style",
      label: "口径",
      title: "已应用个人解读口径 · 点击查看发送内容",
    });
  }
  const hasSum = Boolean(contextCapsules?.hasSummary) || Boolean(derivedInspection?.hasSummary);
  if (hasSum) {
    badges.push({
      key: "summary",
      label: "摘要",
      title: "已附带早期对话压缩摘要 · 点击查看发送内容",
    });
  }
  const promptCount =
    contextCapsules?.promptCount ??
    ((sendContext?.template ? 1 : 0) + (sendContext?.referenceTemplates?.length ?? 0));
  if (promptCount > 0) {
    badges.push({
      key: "prompt",
      label: promptCount > 1 ? `模版 ${promptCount}` : "模版",
      title: "已启用提示词模版 · 点击查看发送内容",
    });
  }
  return badges;
}

export function OracleCommandBanners({
  noModelPreview,
  intentSuggestion,
  showIntentSuggestion,
  onAcceptIntentSuggestion,
  onDismissIntentSuggestion,
}: {
  noModelPreview?: AiNoModelPreview | null;
  intentSuggestion?: IntentTechniqueSuggestion | null;
  showIntentSuggestion: boolean;
  onAcceptIntentSuggestion?: (suggestion: IntentTechniqueSuggestion) => void;
  onDismissIntentSuggestion?: (suggestion: IntentTechniqueSuggestion) => void;
}) {
  const intentTechLabel = intentSuggestion?.techniques.map((item) => item.label).join("、") || "";
  const intentSummaryText = intentSuggestion
    ? intentTechLabel
      ? `建议补充：${intentTechLabel}${intentSuggestion.suggestPartnerChart ? "、合盘对方" : ""}（+约 ${formatApproxChars(intentSuggestion.estimatedAdditionalChars)} 字）`
      : intentSuggestion.suggestPartnerChart
        ? "建议补充：一键关联对方命盘"
        : "建议补充：切入事盘以当下时刻起课"
    : "";

  return (
    <>
      {noModelPreview && (
        <Alert variant="default" className="mb-2">
          <AlertCircle className="size-4" aria-hidden="true" />
          <AlertTitle>{noModelPreview.title}</AlertTitle>
          <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
            <span>{noModelPreview.message}</span>
            <div className="flex flex-wrap gap-2">
              {noModelPreview.onPrimary && (
                <ShadcnButton type="button" size="xs" variant="default" onClick={noModelPreview.onPrimary}>
                  {noModelPreview.primaryLabel || "先排出真盘概览"}
                </ShadcnButton>
              )}
              {noModelPreview.onSecondary && (
                <ShadcnButton type="button" size="xs" variant="outline" onClick={noModelPreview.onSecondary}>
                  {noModelPreview.secondaryLabel || "去设置模型 / 登录"}
                </ShadcnButton>
              )}
            </div>
          </AlertDescription>
        </Alert>
      )}

      {showIntentSuggestion && intentSuggestion && (
        <div className="xy-oracle-intent-bar" role="region" aria-label="智能选技建议">
          <span className="xy-oracle-intent-dot" aria-hidden="true" />
          <span className="xy-oracle-intent-copy" title={intentSuggestion.reason}>
            {intentSummaryText}
          </span>
          <span className="xy-oracle-intent-sep" aria-hidden="true">·</span>
          <div className="xy-oracle-intent-actions">
            {onAcceptIntentSuggestion && (
              <ShadcnButton
                type="button"
                variant="ghost"
                size="xs"
                className="xy-oracle-intent-accept"
                onClick={() => onAcceptIntentSuggestion(intentSuggestion)}
              >
                一键添选
              </ShadcnButton>
            )}
            {onDismissIntentSuggestion && (
              <ShadcnButton
                type="button"
                variant="ghost"
                size="xs"
                className="xy-oracle-intent-dismiss"
                onClick={() => onDismissIntentSuggestion(intentSuggestion)}
              >
                忽略
              </ShadcnButton>
            )}
          </div>
        </div>
      )}
    </>
  );
}

export function OracleCommandContextStrip({
  activeChart,
  mountReady,
  mountDisplayName,
  sourceLocked,
  canInspectContext,
  contextCalculating,
  selectedTechniques,
  techniqueChips,
  activePreset,
  readyCount,
  implicitLayerBadges,
  activeAnchor,
  onInspectContext,
  onClearMount,
  onClearAnchor,
}: {
  activeChart: Chart | null;
  mountReady: boolean;
  mountDisplayName: string;
  sourceLocked: boolean;
  canInspectContext: boolean;
  contextCalculating: boolean;
  selectedTechniques: readonly string[];
  techniqueChips: readonly WenceTechniqueChipInfo[];
  activePreset?: WenceTechniquePreset;
  readyCount: number;
  implicitLayerBadges: readonly ImplicitLayerBadge[];
  activeAnchor?: OracleAskPayload | null;
  onInspectContext: (fallbackTab?: "mount" | "techniques") => void;
  onClearMount?: () => void;
  onClearAnchor?: () => void;
}) {
  return (
    <div className="xy-oracle-context-strip" role="group" aria-label="当前已关联资料">
      {activeChart && (
        <span className={`xy-oracle-ctx-chip${mountReady ? " is-mounted" : ""}`}>
          <ShadcnButton
            type="button"
            variant="ghost"
            size="xs"
            className="xy-oracle-ctx-chip-main"
            disabled={sourceLocked && !canInspectContext}
            onClick={() => onInspectContext("mount")}
            aria-label={`切换或查看已关联命盘：${mountDisplayName}`}
            title={`${mountDisplayName} · 点击${canInspectContext ? "查看发送内容" : "切换档案"}`}
          >
            <span
              className={`xy-oracle-status-dot${contextCalculating ? " is-busy" : mountReady ? " is-ready" : ""}`}
              aria-hidden="true"
            />
            <span className="xy-oracle-ctx-chip-label">{mountDisplayName}</span>
          </ShadcnButton>
          {techniqueChips.length === 0 && (
            <ShadcnButton
              type="button"
              variant="ghost"
              size="xs"
              className="xy-oracle-ctx-chip-sub xy-telemetry-num"
              onClick={() => onInspectContext("techniques")}
              aria-label={`选择合参技法，当前 ${selectedTechniques.length} 项`}
              title={`${activePreset ? activePreset.label : "自选技法"}（${selectedTechniques.length} 项）· 点击${canInspectContext ? "查看发送内容" : "切换"}`}
            >
              {activePreset ? activePreset.label : "技法"} {contextCalculating ? "…" : readyCount || selectedTechniques.length}
            </ShadcnButton>
          )}
          {onClearMount && !sourceLocked && (
            <ShadcnButton
              type="button"
              variant="ghost"
              size="xs"
              className="xy-oracle-ctx-chip-remove"
              aria-label="取消关联当前命盘"
              title="退回通用问答"
              onClick={onClearMount}
            >
              <X size={11} aria-hidden="true" />
            </ShadcnButton>
          )}
        </span>
      )}
      {activeChart &&
        techniqueChips.map((chip) => {
          const glyph = chip.status === "ready" ? "✓" : chip.status === "loading" ? "…" : chip.status === "missing" ? "⚠" : "";
          return (
            <ShadcnButton
              key={chip.key}
              type="button"
              variant="ghost"
              size="xs"
              className={`xy-oracle-ctx-chip xy-oracle-tech-chip is-${chip.status}`}
              onClick={() => onInspectContext("techniques")}
              title={`${chip.label}${chip.chars > 0 ? `（${chip.chars} 字）` : ""} · 点击查看发送内容`}
              aria-label={`${chip.label} ${chip.status === "ready" ? "已就绪" : chip.status === "missing" ? "待出盘" : chip.status === "loading" ? "计算中" : "未关联"}`}
            >
              <span>{chip.label}</span>
              {glyph && <span className="xy-oracle-tech-glyph" aria-hidden="true">{glyph}</span>}
            </ShadcnButton>
          );
        })}
      {implicitLayerBadges.map((badge) => (
        <ShadcnButton
          key={badge.key}
          type="button"
          variant="ghost"
          size="xs"
          className="xy-oracle-ctx-chip xy-oracle-layer-badge xy-telemetry-num"
          onClick={() => onInspectContext("mount")}
          title={badge.title}
        >
          {badge.label}
        </ShadcnButton>
      ))}
      {activeAnchor && (
        <span className="xy-oracle-ctx-chip is-anchor" role="status" aria-label="已引用星象坐标">
          <span className="xy-oracle-anchor-dot" aria-hidden="true" />
          <span className="xy-oracle-ctx-chip-kicker">追问</span>
          <span className="xy-oracle-ctx-chip-label xy-telemetry-num">{activeAnchor.label}</span>
          {onClearAnchor && (
            <ShadcnButton
              type="button"
              variant="ghost"
              size="xs"
              className="xy-oracle-ctx-chip-remove"
              aria-label="移除星象引用"
              onClick={onClearAnchor}
            >
              <X size={11} aria-hidden="true" />
            </ShadcnButton>
          )}
        </span>
      )}
    </div>
  );
}

export function OracleCommandStreamingStatus({
  isAutoCompacting,
  steering,
  liveStreamStats,
}: {
  isAutoCompacting: boolean;
  steering?: { pending: boolean; onSubmit: (text: string) => void };
  liveStreamStats?: OracleLiveStreamStats | null;
}) {
  return (
    <div className="xy-oracle-cmd-streaming-bar" role="status">
      <span className="xy-oracle-live-pulse" aria-hidden="true" />
      <span className="xy-oracle-streaming-hint">
        {isAutoCompacting
          ? "正在精简较早对话…"
          : steering
            ? steering.pending
              ? "补充已排队"
              : "可继续输入补充"
            : "生成中…"}
      </span>
      {liveStreamStats && (liveStreamStats.tokensPerSecond || liveStreamStats.outputTokens) ? (
        <span className="xy-oracle-live-telemetry xy-telemetry-num">
          {formatTokenSpeed(liveStreamStats.tokensPerSecond) && (
            <strong>{formatTokenSpeed(liveStreamStats.tokensPerSecond)}</strong>
          )}
          {liveStreamStats.outputTokens ? <span>约 {formatTokenCount(liveStreamStats.outputTokens)}</span> : null}
        </span>
      ) : null}
    </div>
  );
}

export function OracleCommandSubmitButtons({
  isStreaming,
  steering,
  readOnlyCommand,
  hasQuestion,
  blocked,
  sendLabel,
  sendDisabledReason,
  inputRef,
  onStopStream,
  onSubmit,
}: {
  isStreaming: boolean;
  steering?: { pending: boolean; onSubmit: (text: string) => void };
  readOnlyCommand: boolean;
  hasQuestion: boolean;
  blocked: boolean;
  sendLabel: string;
  sendDisabledReason?: string;
  inputRef?: RefObject<HTMLTextAreaElement | null>;
  onStopStream?: () => void;
  onSubmit: () => void;
}) {
  return (
    <div className="xy-oracle-cmd-submit">
      {isStreaming && (
        <ShadcnButton
          type="button"
          variant="ghost"
          size="icon-xs"
          className="xy-oracle-stop-orb"
          onClick={() => {
            onStopStream?.();
            inputRef?.current?.focus({ preventScroll: true });
          }}
          aria-label="停止生成"
          title="停止生成"
        >
          <Square size={12} fill="currentColor" aria-hidden="true" />
        </ShadcnButton>
      )}
      {(!isStreaming || steering || readOnlyCommand) && (
        <ShadcnButton
          type="button"
          variant="ghost"
          size="icon-xs"
          className="xy-oracle-send-orb"
          disabled={!hasQuestion || blocked}
          onClick={onSubmit}
          aria-label={sendLabel}
          title={blocked && !isStreaming ? sendDisabledReason : sendLabel}
        >
          <ArrowUp size={16} strokeWidth={2.2} aria-hidden="true" />
        </ShadcnButton>
      )}
    </div>
  );
}
