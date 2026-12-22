import { useEffect, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, ChevronDown, ChevronRight, Compass, LoaderCircle, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import type { ChartAnchorRef } from "../provenanceContracts";
import type { AgentConversationTurn, AgentStepTrace } from "../agent/types";
import styles from "./agent-hub.module.css";

export interface AgentTimelineStripProps {
  turn: AgentConversationTurn;
  onFocusAnchor: (anchor: ChartAnchorRef, kind?: string) => void;
}

function buildStepsForTurn(turn: AgentConversationTurn): AgentStepTrace[] {
  if (turn.orchestration?.steps.length) {
    const base = [...turn.orchestration.steps];
    base.push({
      id: "step-synth",
      phase: turn.status === "error" ? "error" : turn.status === "done" || turn.status === "partial" ? "done" : "synthesizing",
      label:
        turn.status === "streaming"
          ? "正在结合实算盘面生成解读"
          : turn.status === "error"
            ? "推演过程出现中断"
            : turn.status === "aborted"
              ? "已停止推演"
              : "多维交叉合参完成",
      status:
        turn.status === "streaming"
          ? "running"
          : turn.status === "error"
            ? "error"
            : "done",
    });
    return base;
  }

  const isFinished = turn.status === "done" || turn.status === "partial";
  return [
    {
      id: "step-plan",
      phase: "planning",
      label: turn.plan
        ? `意图识别：${turn.plan.intentLabel}`
        : isFinished
          ? "已完成实盘核对与解读"
          : "正在识别问题并规划术数",
      status: turn.plan || isFinished ? "done" : turn.status === "error" ? "error" : "running",
      techniques: turn.plan?.recommendedTechniques.map((t) => t.label),
    },
    ...(turn.status === "calculating"
      ? [
          {
            id: "step-calc",
            phase: "calculating" as const,
            label: "正在排出实盘并提取依据",
            status: "running" as const,
          },
        ]
      : []),
  ];
}

/**
 * 素笺一体式推演轨迹条：
 * 将「实盘排盘步骤」「深度思考脉络」与「快捷切盘胶囊」收拢为一枚轻盈可展开的顶部轨迹带。
 */
export function AgentTimelineStrip({ turn, onFocusAnchor }: AgentTimelineStripProps) {
  const isInFlight =
    turn.status === "planning" || turn.status === "calculating" || turn.status === "streaming";
  const hasProse = Boolean(turn.markdown?.trim());
  const hasReasoning = Boolean(turn.reasoning?.trim());
  const shouldAutoOpen = isInFlight && !hasProse;
  const [open, setOpen] = useState(shouldAutoOpen);
  const startAtRef = useRef<number | null>(isInFlight ? Date.now() : null);
  const [elapsedSec, setElapsedSec] = useState<number>(0);
  const previewRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setOpen(shouldAutoOpen);
  }, [shouldAutoOpen]);

  // Live elapsed timer during planning/calculating/reasoning; freezes cleanly once prose starts.
  useEffect(() => {
    if (isInFlight && !hasProse) {
      if (startAtRef.current === null) startAtRef.current = Date.now();
      const id = window.setInterval(() => {
        if (startAtRef.current !== null) {
          setElapsedSec(Math.max(0.1, (Date.now() - startAtRef.current) / 1000));
        }
      }, 200);
      return () => window.clearInterval(id);
    }
    if (startAtRef.current !== null) {
      setElapsedSec((prev) => Math.max(prev, (Date.now() - startAtRef.current!) / 1000));
      startAtRef.current = null;
    }
    return undefined;
  }, [hasProse, isInFlight]);

  useEffect(() => {
    if (previewRef.current && isInFlight && hasReasoning && !hasProse) {
      previewRef.current.scrollTop = previewRef.current.scrollHeight;
    }
  }, [hasProse, hasReasoning, isInFlight, turn.reasoning]);

  const steps = buildStepsForTurn(turn);
  const computedFacts = (turn.orchestration?.groundedFacts ?? []).filter(
    (f) => f.status === "computed" && f.anchor,
  );
  const factNames = computedFacts.map((f) => f.label).slice(0, 3).join(" · ");
  const formattedTime = elapsedSec >= 0.4 ? `${elapsedSec.toFixed(1)} 秒` : "";

  const summaryLabel = isInFlight
    ? hasReasoning && !hasProse
      ? formattedTime
        ? `深度思考中 · ${formattedTime}`
        : "正在深度推演思考…"
      : steps[steps.length - 1]?.label || "正在思考与排盘…"
    : computedFacts.length > 0
      ? `已实算 ${factNames}${computedFacts.length > 3 ? ` 等 ${computedFacts.length} 项` : ""}`
      : `推演过程 · ${turn.plan?.intentLabel || "实算推演"}`;

  const liveReasoningTail =
    isInFlight && hasReasoning && !hasProse
      ? (turn.reasoning || "").trim().slice(-240)
      : "";

  return (
    <Collapsible open={open} onOpenChange={setOpen} className={styles.timelineCard}>
      <div className={styles.timelineHeaderRow}>
        <CollapsibleTrigger
          render={
            <Button
              unstyled
              type="button"
              className={styles.timelineTrigger}
              aria-label={open ? "收起推演与思考过程" : "查看推演与思考过程"}
            />
          }
        >
          {isInFlight ? (
            <LoaderCircle className="size-3.5 shrink-0 animate-spin text-xy-accent" aria-hidden="true" />
          ) : turn.status === "error" ? (
            <AlertCircle className="size-3.5 shrink-0 text-xy-danger" aria-hidden="true" />
          ) : (
            <Sparkles className="size-3.5 shrink-0 text-xy-accent" aria-hidden="true" />
          )}
          <span className={styles.timelineSummary}>{summaryLabel}</span>
          {hasReasoning && !isInFlight ? (
            <span className={styles.timelineThoughtTag}>
              {formattedTime ? `已思考 ${formattedTime}` : "含思考过程"}
            </span>
          ) : null}
          {open ? (
            <ChevronDown className="size-3.5 shrink-0 text-xy-text-muted" aria-hidden="true" />
          ) : (
            <ChevronRight className="size-3.5 shrink-0 text-xy-text-muted" aria-hidden="true" />
          )}
        </CollapsibleTrigger>

        {computedFacts.length > 0 && !isInFlight ? (
          <div className={styles.timelineQuickPills} role="group" aria-label="快捷切换实盘">
            {computedFacts.slice(0, 3).map((fact) => (
              <Button
                key={fact.key}
                unstyled
                type="button"
                className={styles.timelineQuickPill}
                title={`点击在右侧展开「${fact.label}」实盘`}
                onClick={() => fact.anchor && onFocusAnchor(fact.anchor, fact.kind)}
              >
                <span className={styles.timelineQuickDot} aria-hidden="true" />
                <span>{fact.label}</span>
              </Button>
            ))}
          </div>
        ) : null}
      </div>

      {!open && liveReasoningTail ? (
        <div ref={previewRef} className={styles.timelineLivePreview} aria-live="polite">
          {liveReasoningTail}
        </div>
      ) : null}

      <CollapsibleContent>
        <div className={styles.timelineSteps}>
          {steps.map((step) => (
            <div key={step.id} className={styles.timelineStepRow}>
              <span className="inline-flex items-center gap-1.5">
                {step.status === "running" ? (
                  <LoaderCircle className="size-3 animate-spin text-xy-accent" aria-hidden="true" />
                ) : step.status === "error" ? (
                  <AlertCircle className="size-3 text-xy-danger" aria-hidden="true" />
                ) : (
                  <CheckCircle2 className="size-3 text-xy-success" aria-hidden="true" />
                )}
                <span>{step.label}</span>
              </span>
              {step.detail ? (
                <span className="shrink-0 text-xy-text-muted">{step.detail}</span>
              ) : null}
            </div>
          ))}

          {hasReasoning ? (
            <div className={styles.timelineReasoningBlock} aria-label="推演思考过程">
              <div className={styles.timelineReasoningLabel}>
                {isInFlight && !hasProse ? "深度推演脉络" : "推演思考过程"}
              </div>
              {turn.reasoning?.trim()}
            </div>
          ) : null}

          {computedFacts.length > 0 && (
            <div className={styles.anchorRow} role="group" aria-label="可联动盘面锚点">
              {computedFacts.map((fact) => (
                <Button
                  key={fact.key}
                  type="button"
                  variant="outline"
                  size="xs"
                  motionPreset="none"
                  className="h-7 rounded-full px-2.5 text-xs"
                  onClick={() => fact.anchor && onFocusAnchor(fact.anchor, fact.kind)}
                >
                  <Compass className="size-3 text-xy-accent" aria-hidden="true" />
                  <span>{fact.label}</span>
                </Button>
              ))}
            </div>
          )}
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}
