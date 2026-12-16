import { Button as ShadcnButton } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Wallet } from "lucide-react";
import type { CSSProperties } from "react";
import type { ObservationReadingTone } from "../../pages/home/observation/observationPrefs";
import type { Chart } from "../../types";
import type { AiSendContextResult } from "../aiSendContext";
import type { deriveContextInspection } from "../AiContextInspectorDrawer";
import type { OracleAskPayload } from "../oracleBridge";
import { formatTokenCount } from "../providerTelemetry";
import type { WenceTechniqueChipInfo } from "../wenceTechniquePresets";
import { OracleToolOverlay } from "./OracleCommandEngine";
import { OracleQuotaSection, type OracleQuotaMeterData } from "./OracleCommandQuota";

export type { OracleQuotaMeterData };

export interface OracleContextMeterData {
  usedTokens: number;
  windowTokens: number;
  windowSource: "upstream" | "estimated";
  usageExact: boolean;
  breakdown: {
    systemAndChart: number;
    history: number;
    draft: number;
  };
  autoCompact?: {
    enabled: boolean;
    thresholdPercent: number;
    willCompactOnSend?: boolean;
  };
  onToggleAutoCompact?: (enabled: boolean) => void;
  canCompact?: boolean;
  onCompact?: () => void;
}

export interface OracleCommandTelemetryProps {
  compactDrawer: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  contextMeter?: OracleContextMeterData | null;
  quotaMeter?: OracleQuotaMeterData | null;
  activeChart: Chart | null;
  partnerChart?: Chart | null;
  sourceContextEnabled: boolean;
  techniqueChips: readonly WenceTechniqueChipInfo[];
  derivedInspection: ReturnType<typeof deriveContextInspection> | null;
  activeAnchor?: OracleAskPayload | null;
  toneDef: { id: ObservationReadingTone; label: string; hint: string };
  sendContext?: AiSendContextResult | null;
  canInspectContext: boolean;
  onInspectContext: (fallbackTab?: "mount" | "techniques") => void;
}

export function OracleCommandTelemetry({
  compactDrawer,
  open,
  onOpenChange,
  contextMeter,
  quotaMeter,
  activeChart,
  partnerChart,
  sourceContextEnabled,
  techniqueChips,
  derivedInspection,
  activeAnchor,
  toneDef,
  sendContext,
  canInspectContext,
  onInspectContext,
}: OracleCommandTelemetryProps) {
  if (!((contextMeter && contextMeter.windowTokens > 0) || quotaMeter)) {
    return null;
  }

  const hasContext = Boolean(contextMeter && contextMeter.windowTokens > 0);
  const ratio = hasContext ? Math.min(1, Math.max(0, contextMeter!.usedTokens / contextMeter!.windowTokens)) : 0;
  const percent = Math.min(100, Math.round(ratio * 100));
  const circumference = 2 * Math.PI * 5;
  const remainingTokens = hasContext ? Math.max(0, contextMeter!.windowTokens - contextMeter!.usedTokens) : 0;

  const customQuota = quotaMeter?.mode === "custom" ? quotaMeter.customQuota ?? null : null;
  const serverQuota = quotaMeter?.mode === "server" ? quotaMeter.serverQuota ?? null : null;
  const quotaChipText = (() => {
    if (!quotaMeter) return null;
    if (quotaMeter.mode === "server" && serverQuota) return `余 ${serverQuota.totalRemaining} 点`;
    if (quotaMeter.mode === "custom" && customQuota) {
      if (customQuota.status === "local-free") return "本地免费";
      if (customQuota.status === "ok" || customQuota.status === "local-tracked") return customQuota.headline;
    }
    return null;
  })();
  const quotaChipShort = (() => {
    if (!quotaMeter) return null;
    if (quotaMeter.mode === "server" && serverQuota) return `${serverQuota.totalRemaining}点`;
    if (quotaMeter.mode === "custom" && customQuota) {
      if (customQuota.status === "local-free") return "免费";
      if (customQuota.windows?.length) {
        const first = customQuota.windows[0]!;
        return `${first.shortLabel} ${Math.round(first.percentUsed)}%`;
      }
      if (customQuota.status === "ok") return customQuota.headline;
      if (customQuota.status === "local-tracked" && customQuota.localUsage?.requests) {
        return `${customQuota.localUsage.requests}次`;
      }
    }
    return null;
  })();

  const quotaPct = customQuota?.usedPercent ?? 0;
  const autoCompact = contextMeter?.autoCompact;
  const compactThreshold = autoCompact?.enabled ? autoCompact.thresholdPercent : 90;
  const warnThreshold = Math.max(50, compactThreshold - 20);
  const level =
    percent >= compactThreshold || quotaPct >= 92
      ? "danger"
      : percent >= warnThreshold || quotaPct >= 75
        ? "warn"
        : "normal";

  const ariaLabel = hasContext
    ? `对话容量已用 ${percent}%（${formatTokenCount(contextMeter!.usedTokens)} / ${formatTokenCount(contextMeter!.windowTokens)}）${quotaChipText ? `，剩余额度 ${quotaChipText}` : ""}`
    : `剩余额度 ${quotaChipText || "查看详情"}`;
  const titleText = [
    hasContext
      ? `对话容量 ${formatTokenCount(contextMeter!.usedTokens)}/${formatTokenCount(contextMeter!.windowTokens)}（${percent}%${autoCompact?.enabled ? ` · 满 ${compactThreshold}% 自动精简` : ""}）`
      : null,
    quotaChipText ? `额度 ${quotaChipText}` : null,
    "点击查看构成与额度详情",
  ]
    .filter(Boolean)
    .join(" · ");

  const showContextFooter = Boolean(
    contextMeter?.onToggleAutoCompact || (contextMeter?.canCompact && contextMeter?.onCompact),
  );

  const natalSummary = !sourceContextEnabled
    ? "已关闭附带"
    : activeChart
      ? `${activeChart.recordType === "case" ? "事盘" : "本命盘"} · ${activeChart.name || "当前命盘"}${
          activeChart.params?.date
            ? ` (${activeChart.params.date}${activeChart.params.time ? ` ${String(activeChart.params.time).slice(0, 5)}` : ""})`
            : ""
        }${partnerChart ? ` × ${partnerChart.name || "对方"}` : ""}`
      : "未关联命盘";
  const techNames =
    techniqueChips.length > 0
      ? techniqueChips.map((chip) => chip.label)
      : (derivedInspection?.techniqueDetails ?? []).map((item) => item.title);
  const transitSummary = !sourceContextEnabled
    ? "已关闭附带"
    : [techNames.length > 0 ? techNames.join("、") : null, activeAnchor ? `追问：${activeAnchor.label}` : null]
        .filter(Boolean)
        .join(" · ") || "未附带技法/推运";
  const activeRowTitles = (derivedInspection?.rows ?? [])
    .filter(
      (row) =>
        (row.status === "ready" || row.status === "clipped") &&
        row.kind !== "chart-premise" &&
        row.kind !== "technique",
    )
    .map((row) => row.title);
  const systemSummary = [`口径：${toneDef.label}`, ...activeRowTitles.slice(0, 4)].join(" · ");
  const rawSourceExcerpt = sendContext?.sourceContextEnabled ? sendContext.sourceText.trim() : "";
  const sourceExcerpt = rawSourceExcerpt
    ? rawSourceExcerpt.slice(0, 260) + (rawSourceExcerpt.length > 260 ? "…" : "")
    : "";
  const rawSystemExcerpt = sendContext?.baseSystemPrompt?.trim() || "";
  const systemExcerpt = rawSystemExcerpt
    ? rawSystemExcerpt.slice(0, 180) + (rawSystemExcerpt.length > 180 ? "…" : "")
    : "";

  return (
    <OracleToolOverlay
      compact={compactDrawer}
      open={open}
      onOpenChange={onOpenChange}
      align="end"
      label="对话容量与额度"
      popoverClassName="xy-oracle-popover xy-oracle-popover-context xy-oracle-popover-telemetry"
      renderTrigger={(extraProps) => (
        <ShadcnButton
          type="button"
          variant="ghost"
          size="xs"
          className="xy-oracle-ghost-btn xy-oracle-pill-context xy-oracle-pill-telemetry"
          data-level={level}
          aria-label={ariaLabel}
          title={titleText}
          {...extraProps}
        >
          {hasContext ? (
            <>
              <svg className="xy-context-ring" viewBox="0 0 14 14" width="13" height="13" aria-hidden="true">
                <circle cx="7" cy="7" r="5" className="xy-context-ring-track" />
                <circle
                  cx="7"
                  cy="7"
                  r="5"
                  className="xy-context-ring-fill"
                  strokeDasharray={`${circumference}`}
                  strokeDashoffset={`${circumference * (1 - ratio)}`}
                />
              </svg>
              <span className="xy-context-pill-full xy-telemetry-num">
                {formatTokenCount(contextMeter!.usedTokens)}/{formatTokenCount(contextMeter!.windowTokens)}
              </span>
              <span className="xy-context-pill-pct xy-telemetry-num">{percent}%</span>
            </>
          ) : (
            <Wallet size={13} aria-hidden="true" />
          )}
          {quotaChipText && (
            <>
              {hasContext && <span className="xy-telemetry-divider" aria-hidden="true" />}
              <span className="xy-telemetry-quota-full xy-telemetry-num">{quotaChipText}</span>
              <span className="xy-telemetry-quota-short xy-telemetry-num">{quotaChipShort || quotaChipText}</span>
            </>
          )}
        </ShadcnButton>
      )}
    >
      {hasContext && (
        <div className="xy-telemetry-section">
          <div className="xy-oracle-pop-head">
            <span className="xy-oracle-pop-kicker">对话容量</span>
            {autoCompact && (
              <span className="xy-context-source-tag" data-active={autoCompact.willCompactOnSend ? "true" : undefined}>
                {autoCompact.enabled
                  ? autoCompact.willCompactOnSend
                    ? "发送时自动压缩"
                    : `满 ${autoCompact.thresholdPercent}% 自动压缩`
                  : "自动压缩已关"}
              </span>
            )}
          </div>
          <div
            className="xy-context-meter-bar"
            data-has-threshold={autoCompact?.enabled ? "true" : undefined}
            style={
              autoCompact?.enabled
                ? ({ "--xy-threshold-pct": `${autoCompact.thresholdPercent}%` } as CSSProperties)
                : undefined
            }
            role="progressbar"
            aria-valuenow={percent}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div
              className="xy-context-meter-fill"
              data-level={percent >= compactThreshold ? "danger" : percent >= warnThreshold ? "warn" : "normal"}
              style={{ width: `${Math.max(2, percent)}%` }}
            />
          </div>
          <div className="xy-context-summary-row xy-telemetry-num">
            <strong>
              {contextMeter!.usageExact ? "" : "~"}
              {formatTokenCount(contextMeter!.usedTokens)} / {formatTokenCount(contextMeter!.windowTokens)}
            </strong>
            <span>已用 {percent}%</span>
          </div>
          <dl className="xy-context-breakdown xy-telemetry-num">
            <div><dt>命盘与设定</dt><dd>{formatTokenCount(contextMeter!.breakdown.systemAndChart)}</dd></div>
            <div><dt>历史对话</dt><dd>{formatTokenCount(contextMeter!.breakdown.history)}</dd></div>
            <div><dt>当前输入</dt><dd>{formatTokenCount(contextMeter!.breakdown.draft)}</dd></div>
            <div><dt>剩余</dt><dd>{formatTokenCount(remainingTokens)}</dd></div>
          </dl>

          <div className="xy-context-send-preview" aria-label="发送前上下文摘要预览">
            <div className="xy-context-preview-head">
              <span>发送前上下文预览</span>
              {canInspectContext && (
                <ShadcnButton
                  type="button"
                  variant="ghost"
                  size="xs"
                  className="xy-oracle-pop-link"
                  onClick={() => {
                    onOpenChange(false);
                    onInspectContext("mount");
                  }}
                >
                  完整明细
                </ShadcnButton>
              )}
            </div>
            <dl className="xy-context-preview-fields">
              <div><dt>本命盘</dt><dd title={natalSummary}>{natalSummary}</dd></div>
              <div><dt>推运/技法</dt><dd title={transitSummary}>{transitSummary}</dd></div>
              <div><dt>系统摘要</dt><dd title={systemSummary}>{systemSummary}</dd></div>
            </dl>
            {(sourceExcerpt || systemExcerpt) && (
              <details className="xy-context-preview-details">
                <summary>展开附带摘要正文</summary>
                {sourceExcerpt && <pre className="xy-context-preview-pre">{sourceExcerpt}</pre>}
                {systemExcerpt && <pre className="xy-context-preview-pre is-system">{systemExcerpt}</pre>}
              </details>
            )}
          </div>

          {showContextFooter && (
            <div className={`xy-oracle-pop-foot${contextMeter!.onToggleAutoCompact ? " is-split" : ""}`}>
              {contextMeter!.onToggleAutoCompact && autoCompact && (
                <label className="xy-context-auto-toggle">
                  <Checkbox
                    aria-label="自动精简对话"
                    checked={autoCompact.enabled}
                    onCheckedChange={(checked) => contextMeter!.onToggleAutoCompact?.(Boolean(checked))}
                  />
                  <span>自动压缩</span>
                </label>
              )}
              {contextMeter!.canCompact && contextMeter!.onCompact && (
                <ShadcnButton
                  type="button"
                  variant="outline"
                  size="xs"
                  onClick={() => {
                    onOpenChange(false);
                    contextMeter!.onCompact?.();
                  }}
                >
                  压缩记录
                </ShadcnButton>
              )}
            </div>
          )}
        </div>
      )}

      {quotaMeter && (
        <OracleQuotaSection
          quotaMeter={quotaMeter}
          hasContext={hasContext}
          onClosePopover={() => onOpenChange(false)}
        />
      )}
    </OracleToolOverlay>
  );
}
