import { Button as ShadcnButton } from "@/components/ui/button";
import { ChevronDown } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { AiAgentRun, type AiAgentActivity, type AiAgentStep } from "../AiAgentRun";
import { formatElapsedDuration } from "../messageVariants";
import type { ToolTraceRecord } from "../provenanceContracts";
import { readProvenanceToolTraces } from "../provenanceStore";
import "./oracle-chronicle.css";

export interface OracleChronicleProps {
  /** Completed or live Pi tool steps. */
  steps?: readonly AiAgentStep[];
  /** Live Pi agent activity (when streaming/running tools). */
  liveActivity?: AiAgentActivity | null;
  onDecision?: (id: string, approved: boolean) => void;
  /** Reasoning / deep thinking text (live or completed). */
  reasoning?: string;
  /** Whether this turn is currently streaming. */
  streaming?: boolean;
  /** True once main answer text has started arriving (triggers Claude-style auto-collapse). */
  hasAnswerText?: boolean;
  /** Timestamp when live thinking/turn started (for real-time stopwatch). */
  startedAt?: number;
  /** Persisted reasoning or total duration in ms for completed messages. */
  durationMs?: number;
  /** Whether the message ended partially or with error. */
  partial?: boolean;
  /** Persisted structured tool traces with args summary, preview, and duration. */
  toolTraces?: readonly ToolTraceRecord[];
  /** Local owner scope for lazy-fetching full tool output from provenanceStore. */
  evidenceOwner?: string;
  /** Provenance bundle id (variant.id or message.id) for provenanceStore lookup. */
  evidenceBundleId?: string;
}

const TRACE_STATE_LABELS: Record<ToolTraceRecord["state"], string> = {
  sent: "已完成",
  approved: "已允许",
  denied: "已拒绝",
  error: "失败",
};

const PHASE_LABELS: Record<AiAgentActivity["phase"], string> = {
  connecting: "连接中",
  working: "处理中",
  approval: "待确认",
  answering: "生成中",
  complete: "已完成",
  stopped: "已停止",
  error: "已中断",
};

/**
 * Unified Horological Chronicle Strip (推演手记)
 * ---------------------------------------------------------------------------
 * Collapses both Pi tool-execution traces and model deep reasoning into a
 * single razor-clean, expandable timeline strip:
 * - Auto-expands with a live stopwatch while thinking/calling tools
 * - Smoothly auto-collapses once the final answer begins streaming (unless user toggled)
 * - Always auto-expands when awaiting human tool approval
 */
export function OracleChronicle({
  steps = [],
  liveActivity,
  onDecision,
  reasoning = "",
  streaming = false,
  hasAnswerText = false,
  startedAt,
  durationMs,
  partial = false,
  toolTraces = [],
  evidenceOwner,
  evidenceBundleId,
}: OracleChronicleProps) {
  const effectiveSteps = liveActivity ? liveActivity.steps : steps;
  const hasSteps = effectiveSteps.length > 0;
  const hasTraces = !liveActivity && toolTraces.length > 0;
  const hasReasoning = Boolean(reasoning.trim());
  const awaitingApproval = liveActivity?.phase === "approval";

  const userToggledRef = useRef(false);
  const collapseId = useId();
  const internalStartRef = useRef<number>(startedAt ?? Date.now());
  const [elapsedMs, setElapsedMs] = useState<number>(() =>
    streaming ? Math.max(0, Date.now() - (startedAt ?? Date.now())) : durationMs ?? 0,
  );
  const [open, setOpen] = useState<boolean>(() => awaitingApproval || (streaming && !hasAnswerText));
  const [expandedTraceIds, setExpandedTraceIds] = useState<Record<string, boolean>>({});
  const [loadedTraceTexts, setLoadedTraceTexts] = useState<Record<string, string>>({});
  const [loadingTraceIds, setLoadingTraceIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (streaming) {
      internalStartRef.current = startedAt ?? Date.now();
      setElapsedMs(Math.max(0, Date.now() - internalStartRef.current));
      const timer = window.setInterval(() => {
        setElapsedMs(Math.max(0, Date.now() - internalStartRef.current));
      }, 100);
      return () => window.clearInterval(timer);
    }
    if (typeof durationMs === "number") {
      setElapsedMs(durationMs);
    }
    return undefined;
  }, [streaming, startedAt, durationMs]);

  useEffect(() => {
    if (streaming && !hasAnswerText) {
      userToggledRef.current = false;
      setOpen(true);
    }
  }, [streaming]);

  useEffect(() => {
    if (awaitingApproval) {
      setOpen(true);
      return;
    }
    if (hasAnswerText && !userToggledRef.current) {
      setOpen(false);
    }
  }, [awaitingApproval, streaming, hasAnswerText]);

  if (!hasSteps && !hasTraces && !hasReasoning && !liveActivity) return null;

  const isThinkingLive = streaming && !hasAnswerText;
  const displayDuration = formatElapsedDuration(
    streaming ? elapsedMs : durationMs,
  );

  const triggerTitle = hasReasoning
    ? isThinkingLive
      ? "思考中"
      : "思考"
    : liveActivity
      ? PHASE_LABELS[liveActivity.phase]
      : "步骤";

  const summaryParts: string[] = [];
  if (displayDuration) summaryParts.push(displayDuration);
  const stepCount = hasTraces ? toolTraces.length : hasSteps ? effectiveSteps.length : 0;
  if (stepCount > 0) summaryParts.push(`调用 ${stepCount} 步`);

  const handleToggleTraceDetail = async (trace: ToolTraceRecord, idx: number) => {
    const nextOpen = !expandedTraceIds[trace.id];
    setExpandedTraceIds((prev) => ({ ...prev, [trace.id]: nextOpen }));
    if (
      !nextOpen ||
      trace.fullResultText !== undefined ||
      loadedTraceTexts[trace.id] !== undefined ||
      !evidenceOwner ||
      !evidenceBundleId
    ) {
      return;
    }
    setLoadingTraceIds((prev) => ({ ...prev, [trace.id]: true }));
    try {
      const persisted = await readProvenanceToolTraces(evidenceOwner, evidenceBundleId);
      const hit =
        persisted.find((item) => item.id === trace.id) ??
        persisted[idx] ??
        persisted.find((item) => item.toolName === trace.toolName);
      const text = hit?.fullResultText ?? hit?.resultPreview ?? trace.resultPreview ?? "";
      setLoadedTraceTexts((prev) => ({ ...prev, [trace.id]: text }));
    } finally {
      setLoadingTraceIds((prev) => ({ ...prev, [trace.id]: false }));
    }
  };

  const statusBadge = awaitingApproval
    ? "待确认"
    : liveActivity && liveActivity.phase === "error"
      ? "已中断"
      : liveActivity && liveActivity.phase === "stopped"
        ? "已停止"
        : !streaming && partial
          ? "未完成"
          : "";

  const handleToggle = () => {
    userToggledRef.current = true;
    setOpen(prev => !prev);
  };

  return (
    <div
      className={`xy-chronicle${open ? " is-open" : ""}${streaming ? " is-live" : ""}${awaitingApproval ? " is-approval" : ""}`}
      data-chronicle-live={streaming ? "true" : undefined}
    >
      <ShadcnButton
        type="button"
        variant="ghost"
        size="sm"
        className="xy-chronicle-trigger"
        aria-expanded={open}
        aria-controls={collapseId}
        onClick={handleToggle}
      >
        <span
          className={`xy-chronicle-dot${awaitingApproval ? " is-approval" : isThinkingLive ? " is-live" : partial ? " is-error" : " is-done"}`}
          aria-hidden="true"
        />
        <span className="xy-chronicle-title">{triggerTitle}</span>
        {summaryParts.length > 0 && (
          <span className="xy-chronicle-meta xy-telemetry-num">{summaryParts.join(" · ")}</span>
        )}
        <span className="xy-chronicle-spacer" aria-hidden="true" />
        {statusBadge && <span className="xy-chronicle-state">{statusBadge}</span>}
        <ChevronDown size={13} className="xy-chronicle-caret" aria-hidden="true" />
      </ShadcnButton>

      <div
        id={collapseId}
        className="xy-chronicle-collapse"
        data-open={open ? "true" : "false"}
        inert={!open}
        aria-hidden={!open}
      >
        <div className="xy-chronicle-collapse-inner">
          <div className="xy-chronicle-body">
            {liveActivity ? (
              <AiAgentRun activity={liveActivity} onDecision={onDecision} />
            ) : hasTraces ? (
              <section className="ai-agent-run" aria-label="查阅资料过程" data-phase={partial ? "error" : "complete"}>
                <header className="ai-agent-run__header">
                  <h3>查阅资料记录</h3>
                  <p className="ai-agent-run__status">{partial ? "已中断" : "已完成"}</p>
                </header>
                <ol className="ai-agent-run__timeline" role="list" aria-label="查阅步骤">
                  {toolTraces.map((trace, idx) => {
                    const expanded = Boolean(expandedTraceIds[trace.id]);
                    const isLoadingFull = Boolean(loadingTraceIds[trace.id]);
                    const fullText = trace.fullResultText ?? loadedTraceTexts[trace.id];
                    const traceDur = formatElapsedDuration(trace.durationMs);
                    return (
                      <li key={trace.id} className="ai-agent-run__step" data-state={trace.state}>
                        <span className="ai-agent-run__rail" aria-hidden="true" />
                        <div className="ai-agent-run__step-body">
                          <div className="ai-agent-run__step-heading">
                            <strong>{trace.label}</strong>
                            <span className="ai-agent-run__step-status">{TRACE_STATE_LABELS[trace.state]}</span>
                            {traceDur && (
                              <span className="xy-telemetry-num text-[11px] text-xy-text-muted">{traceDur}</span>
                            )}
                            {trace.resultChars !== undefined && (
                              <span className="xy-telemetry-num text-[11px] text-xy-text-muted">
                                {trace.resultChars.toLocaleString()} 字{trace.truncated ? "（已截断）" : ""}
                              </span>
                            )}
                          </div>
                          {trace.argsSummary && (
                            <p className="ai-agent-run__step-detail">查询条件：{trace.argsSummary}</p>
                          )}
                          {trace.error && (
                            <p className="ai-agent-run__step-detail text-xy-danger">未能获取：{trace.error}</p>
                          )}
                          {trace.resultPreview && !expanded && (
                            <pre className="ai-agent-run__preview">{trace.resultPreview}</pre>
                          )}
                          {(trace.resultPreview || trace.fullResultText || (evidenceOwner && evidenceBundleId)) && (
                            <div>
                              <ShadcnButton
                                type="button"
                                size="xs"
                                variant="ghost"
                                className="ai-agent-run__disclosure"
                                aria-expanded={expanded}
                                onClick={() => {
                                  void handleToggleTraceDetail(trace, idx);
                                }}
                              >
                                <ChevronDown size={13} aria-hidden="true" />
                                {expanded ? "收起完整资料" : "查看完整资料"}
                              </ShadcnButton>
                              {expanded && (
                                <pre className="ai-agent-run__preview" role="region" aria-label={`${trace.label}完整资料`} tabIndex={0}>
                                  {isLoadingFull
                                    ? "正在从本机档案读取完整资料…"
                                    : fullText || trace.resultPreview || "（暂无可展示资料）"}
                                </pre>
                              )}
                            </div>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </section>
            ) : hasSteps ? (
              <AiAgentRun
                activity={{
                  phase: partial ? "error" : "complete",
                  steps: [...effectiveSteps],
                }}
              />
            ) : null}

            {hasReasoning && (
              <div className="xy-chronicle-reasoning">
                <div className="xy-chronicle-reasoning-head">
                  <span className="xy-chronicle-reasoning-kicker">思考过程</span>
                  {isThinkingLive && (
                    <span className="xy-chronicle-live-tag xy-telemetry-num">
                      {displayDuration ? `思考中 · ${displayDuration}` : "思考中"}
                    </span>
                  )}
                </div>
                <div className="xy-chronicle-reasoning-text">
                  {reasoning}
                  {streaming && !hasAnswerText && (
                    <span className="ai-streaming-cursor" aria-hidden="true" />
                  )}
                </div>
              </div>
            )}

            {!awaitingApproval && (
              <div className="xy-chronicle-foot">
                <ShadcnButton
                  type="button"
                  variant="ghost"
                  size="xs"
                  onClick={() => {
                    userToggledRef.current = true;
                    setOpen(false);
                  }}
                >
                  收起
                </ShadcnButton>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
