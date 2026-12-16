import { useEffect, useState } from "react";
import { CheckCircle2, ChevronDown, ChevronRight, Compass, LoaderCircle, AlertCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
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
          ? "正在结合实算盘面生成多维合参"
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

  return [
    {
      id: "step-plan",
      phase: "planning",
      label: turn.plan ? `意图识别：${turn.plan.intentLabel}` : "正在识别问策意图与规划术数矩阵",
      status: turn.plan ? "done" : turn.status === "error" ? "error" : "running",
      techniques: turn.plan?.recommendedTechniques.map((t) => t.label),
    },
    ...(turn.status === "calculating"
      ? [
          {
            id: "step-calc",
            phase: "calculating" as const,
            label: "正在调用计算核心排出真盘并提取依据",
            status: "running" as const,
          },
        ]
      : []),
  ];
}

export function AgentTimelineStrip({ turn, onFocusAnchor }: AgentTimelineStripProps) {
  const isInFlight =
    turn.status === "planning" || turn.status === "calculating" || turn.status === "streaming";
  const [open, setOpen] = useState(isInFlight);

  useEffect(() => {
    setOpen(isInFlight);
  }, [isInFlight]);

  const steps = buildStepsForTurn(turn);
  const computedFacts = (turn.orchestration?.groundedFacts ?? []).filter(
    (f) => f.status === "computed" && f.anchor,
  );
  const missingCount = (turn.orchestration?.groundedFacts ?? []).filter(
    (f) => f.status !== "computed",
  ).length;

  const summaryLabel = isInFlight
    ? steps[steps.length - 1]?.label || "灵枢推演中…"
    : `推演手记 · ${turn.plan?.intentLabel || "实算推演"}${computedFacts.length ? `（已实算 ${computedFacts.length} 项${missingCount ? `，${missingCount} 项待补充` : ""}）` : ""}`;

  return (
    <Collapsible open={open} onOpenChange={setOpen} className={styles.timelineCard}>
      <CollapsibleTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="xs"
            className={styles.timelineTrigger}
            aria-label={open ? "收起推演手记" : "展开推演手记"}
          />
        }
      >
        <span className="inline-flex min-w-0 items-center gap-2">
          {isInFlight ? (
            <LoaderCircle className="size-3.5 shrink-0 animate-spin text-xy-accent" aria-hidden="true" />
          ) : turn.status === "error" ? (
            <AlertCircle className="size-3.5 shrink-0 text-xy-danger" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="size-3.5 shrink-0 text-xy-success" aria-hidden="true" />
          )}
          <span className="truncate font-medium text-xy-text">{summaryLabel}</span>
        </span>
        <span className="inline-flex shrink-0 items-center gap-1 text-xy-text-muted">
          <span>{open ? "收起" : "展开"}</span>
          {open ? (
            <ChevronDown className="size-3.5" aria-hidden="true" />
          ) : (
            <ChevronRight className="size-3.5" aria-hidden="true" />
          )}
        </span>
      </CollapsibleTrigger>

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
        </div>

        {computedFacts.length > 0 && (
          <div className={styles.anchorRow} role="group" aria-label="可联动盘面锚点">
            {computedFacts.map((fact) => (
              <Button
                key={fact.key}
                type="button"
                variant="outline"
                size="xs"
                onClick={() => fact.anchor && onFocusAnchor(fact.anchor, fact.kind)}
              >
                <Compass className="size-3 text-xy-accent" aria-hidden="true" />
                <span>{fact.label}</span>
                <Badge variant="success" size="xs">
                  已实算
                </Badge>
              </Button>
            ))}
          </div>
        )}
      </CollapsibleContent>
    </Collapsible>
  );
}
