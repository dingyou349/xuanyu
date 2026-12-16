import { Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { requestQuickAsk } from "../../ai/quickAskBridge";
import { StudioInspectorMetrics } from "../../components/workbench/StudioInspectorCard";
import { StudioReadingCard, StudioReadingDeck } from "../../components/workbench/StudioReadingDeck";
import { StudioDeltaBadge } from "../../components/workbench/StudioProTable";
import type { AuxPlainModel } from "./auxPlainInsights";

export interface AuxiliaryPlainDeckProps {
  model: AuxPlainModel;
  onSwitchToPro: () => void;
  onPrimaryAction?: () => void;
  onFocusPoint?: (id: string) => void;
  selectedFocusId?: string | null;
  testId?: string;
}

/**
 * Unified Beginner ("简明解读") reading deck for Auxiliary techniques.
 * Strictly driven by real engine outputs (zero fabricated claims).
 */
export function AuxiliaryPlainDeck({
  model,
  onSwitchToPro,
  onPrimaryAction,
  onFocusPoint,
  selectedFocusId,
  testId = "aux-plain-deck",
}: AuxiliaryPlainDeckProps) {
  const hero = (
    <StudioReadingCard
      eyebrow={model.eyebrow}
      title={model.headline}
      extra={
        model.actionHint && onPrimaryAction ? (
          <Button type="button" size="xs" variant="outline" onClick={onPrimaryAction}>
            {model.actionHint.buttonLabel}
          </Button>
        ) : undefined
      }
    >
      <p className="m-0 font-serif text-[13.5px] leading-[1.7] text-xy-text-secondary">{model.lead}</p>
      {model.metrics.length > 0 ? (
        <StudioInspectorMetrics metrics={model.metrics} telemetry className="mt-2" />
      ) : null}
    </StudioReadingCard>
  );

  return (
    <StudioReadingDeck
      hero={hero}
      ariaLabel={model.eyebrow}
      testId={testId}
      proSwitchPrompt={{
        text: model.proSwitchText,
        buttonLabel: "切换专业研盘",
        onSwitch: onSwitchToPro,
      }}
    >
      <StudioReadingCard eyebrow="盘面要点" title="核心特征">
        <div className="grid divide-y divide-xy-hairline">
          {model.highlights.map((item) => {
            const clickable = Boolean(item.focusId && onFocusPoint);
            const active = Boolean(item.focusId && selectedFocusId && item.focusId === selectedFocusId);
            return (
              <div
                key={item.id}
                role={clickable ? "button" : undefined}
                tabIndex={clickable ? 0 : undefined}
                aria-pressed={clickable ? active : undefined}
                onClick={clickable ? () => onFocusPoint!(item.focusId!) : undefined}
                onKeyDown={
                  clickable
                    ? (event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          onFocusPoint!(item.focusId!);
                        }
                      }
                    : undefined
                }
                className={`py-2.5 transition-colors ${
                  active
                    ? "border-l-2 border-l-xy-accent bg-xy-accent-soft px-2.5"
                    : "bg-transparent px-1"
                } ${clickable ? "cursor-pointer hover:bg-xy-surface-sunken" : ""}`}
              >
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <strong className="text-[13px] font-medium text-xy-text">{item.label}</strong>
                  {item.badge ? (
                    <StudioDeltaBadge tone={item.tone ?? "neutral"}>{item.badge}</StudioDeltaBadge>
                  ) : null}
                </div>
                <p className="mt-1 mb-0 font-serif text-[13px] leading-[1.68] text-xy-text-secondary">{item.detail}</p>
              </div>
            );
          })}
        </div>
      </StudioReadingCard>

      <StudioReadingCard eyebrow="读盘导览" title={model.primerTitle}>
        <ul className="m-0 grid gap-1.5 pl-4 font-serif text-[13px] leading-[1.68] text-xy-text-secondary">
          {model.primerPoints.map((point, index) => (
            <li key={index}>{point}</li>
          ))}
        </ul>
        {model.aiPrompts.length > 0 ? (
          <div className="mt-3 flex flex-wrap gap-2">
            {model.aiPrompts.map((item) => (
              <Button
                key={item.label}
                type="button"
                size="xs"
                variant="outline"
                onClick={() => requestQuickAsk({ prompt: item.prompt, origin: "workbench" })}
              >
                <Sparkles size={13} aria-hidden="true" />
                <span>{item.label}</span>
              </Button>
            ))}
          </div>
        ) : null}
      </StudioReadingCard>
    </StudioReadingDeck>
  );
}
