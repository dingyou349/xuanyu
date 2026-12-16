import { useMemo, type ReactNode } from "react";
import { DualPersonaStudioFrame } from "../../components/workbench/DualPersonaStudioFrame";
import { StudioPlainInsightDeck } from "../../components/workbench/StudioPlainInsightDeck";
import { buildCnyibuPlainModel, type CnyibuKind } from "./cnyibuPlainInsights";

export interface CnyibuDualPersonaWrapperProps {
  kind: CnyibuKind;
  title?: string;
  chart?: unknown;
  result?: unknown;
  commandCenter?: ReactNode;
  getSummaryText?: () => string | null | undefined;
  children: ReactNode;
}

/**
 * Shared dual-persona studio frame for all 14 `cnyibu` (卜·其他) divination boards.
 * Keeps every oracle's native engine, snapshot, and mobile drawer 100% intact while
 * providing unified 简明解读 ↔ 专业研盘 switching, 1-line guide, copy summary, and AI handoff.
 */
export function CnyibuDualPersonaWrapper({
  kind,
  title,
  chart,
  result,
  commandCenter,
  getSummaryText,
  children,
}: CnyibuDualPersonaWrapperProps) {
  const { model, summaryText } = useMemo(
    () => buildCnyibuPlainModel({ kind, chart, result, extraTitle: title }),
    [kind, chart, result, title],
  );

  return (
    <DualPersonaStudioFrame
      studio="cnyibu"
      title={title || model.eyebrow.replace(/\s*·\s*简明解读$/, "")}
      testId={`cnyibu-${kind}-dual-studio`}
      guideSummary={model.guideLine}
      commandCenter={
        commandCenter ?? (
          <span className="text-xs text-xy-text-secondary">
            {model.headline}
          </span>
        )
      }
      getSummaryText={getSummaryText ?? (() => summaryText || undefined)}
      aiPrompt={model.aiPrompts[0]?.prompt}
      plainDeck={({ setViewMode }) => (
        <StudioPlainInsightDeck
          model={model}
          tone={kind === "geomancy" ? "western" : "eastern"}
          onSwitchToPro={() => setViewMode("pro")}
          testId={`cnyibu-${kind}-plain-deck`}
        />
      )}
    >
      {children}
    </DualPersonaStudioFrame>
  );
}
