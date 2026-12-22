import { ArrowUpRight, Compass } from "lucide-react";
import { Button } from "@/components/ui/button";
import { armSharedMorphOrigin } from "../../design/sharedElementMorph";
import { techniqueLabelForKind } from "../../design/workbench";
import { haptic } from "../../mobile/mobileHaptics";
import { openMobileArtifactSheet } from "../../mobile/mobileHomeBridge";
import type { AgentConversationTurn } from "../agent/types";
import styles from "./mobile-capsule.module.css";

export interface MobileArtifactCardProps {
  turn: AgentConversationTurn;
  onFocusStage?: (kind?: string) => void;
}

/**
 * Claude Artifact-style inline chart card embedded inside an AI turn.
 * On mobile it raises the draggable Artifact Bottom Sheet directly to the computed chart;
 * on desktop it reveals/focuses the right-hand chart stage.
 */
export function MobileArtifactCard({ turn, onFocusStage }: MobileArtifactCardProps) {
  const orch = turn.orchestration;
  if (!orch) return null;

  const primaryKind = orch.projection.primaryKind;
  const primaryFact = orch.groundedFacts.find((f) => f.status === "computed");
  const title =
    (primaryKind && techniqueLabelForKind(primaryKind)) ||
    primaryFact?.label ||
    "实算命盘";

  const computedLabels = orch.groundedFacts
    .filter((f) => f.status === "computed")
    .map((f) => f.label)
    .slice(0, 3);

  const subtitle =
    primaryFact?.summary?.trim().slice(0, 56) ||
    (computedLabels.length > 0 ? `已实算：${computedLabels.join(" · ")}` : "点击展开原盘视图");

  const handleOpen = (event: React.MouseEvent<HTMLButtonElement>) => {
    haptic("selection");
    armSharedMorphOrigin(event.currentTarget, ".xy-obs-chart-host, [data-slot='drawer-popup']");
    onFocusStage?.(primaryKind);
    if (typeof window !== "undefined" && window.matchMedia("(max-width: 1023px)").matches) {
      openMobileArtifactSheet({ mode: "chart", snap: "half" });
    }
  };

  return (
    <Button
      unstyled
      type="button"
      className={styles.artifactCard}
      aria-label={`查看${title}原盘`}
      onClick={handleOpen}
    >
      <span className={styles.artifactCardIcon} aria-hidden="true">
        <Compass className="size-4" />
      </span>
      <span className={styles.artifactCardBody}>
        <strong className={styles.artifactCardTitle}>{title} · 实算原盘</strong>
        <span className={styles.artifactCardSub}>{subtitle}</span>
      </span>
      <span className={styles.artifactCardAction}>
        <span>查看</span>
        <ArrowUpRight className="size-3.5" aria-hidden="true" />
      </span>
    </Button>
  );
}
