import { Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { requestQuickAsk } from "../../ai/quickAskBridge";
import { StudioInspectorMetrics } from "./StudioInspectorCard";
import { StudioReadingCard, StudioReadingDeck } from "./StudioReadingDeck";
import { StudioDeltaBadge, type StudioDeltaTone } from "./StudioProTable";

export interface StudioPlainMetric {
  label: string;
  value: string;
  tone?: StudioDeltaTone;
}

export interface StudioPlainHighlight {
  id: string;
  label: string;
  badge?: string;
  tone?: StudioDeltaTone;
  detail: string;
  /** Optional entity/palace/body ID to focus/highlight on the stage canvas when clicked. */
  focusId?: string;
  /** Optional direct action invoked when clicking this signal card (e.g. 3D camera preset). */
  onClick?: () => void;
}

export interface StudioPlainPrompt {
  label: string;
  prompt: string;
}

export interface StudioPlainActionHint {
  message: string;
  buttonLabel: string;
}

export interface StudioPlainInsightModel {
  eyebrow: string;
  headline: string;
  lead: string;
  guideLine: string;
  metrics: StudioPlainMetric[];
  highlights: StudioPlainHighlight[];
  primerTitle: string;
  primerPoints: string[];
  aiPrompts: StudioPlainPrompt[];
  proSwitchText: string;
  actionHint?: StudioPlainActionHint;
}

export interface StudioPlainInsightDeckProps {
  model: StudioPlainInsightModel;
  onSwitchToPro: () => void;
  onPrimaryAction?: () => void;
  onFocusItem?: (id: string) => void;
  selectedFocusId?: string | null;
  /** Domain-appropriate editorial tone: eastern ("本局要义 / 识盘门径") vs western ("盘面要点 / 读盘导览"). */
  tone?: "eastern" | "western";
  signalsTitle?: string;
  testId?: string;
}

/**
 * Unified Beginner ("简明解读") natural-scrolling reading rail shared across studios.
 * Strictly grounded in real engine data (never fabricates missing fields).
 */
export function StudioPlainInsightDeck({
  model,
  onSwitchToPro,
  onPrimaryAction,
  onFocusItem,
  selectedFocusId,
  tone = "eastern",
  signalsTitle,
  testId = "studio-plain-deck",
}: StudioPlainInsightDeckProps) {
  const isWestern = tone === "western";
  const resolvedSignalsEyebrow = isWestern ? "盘面要点" : "本局要义";
  const resolvedSignalsTitle = signalsTitle ?? (isWestern ? "核心特征" : "要诀提要");
  const resolvedPrimerEyebrow = isWestern ? "读盘导览" : "识盘门径";

  const hero = (
    <StudioReadingCard
      eyebrow={model.eyebrow}
      title={model.headline}
      extra={
        model.actionHint && onPrimaryAction ? (
          <Button type="button" size="xs" variant="default" onClick={onPrimaryAction}>
            {model.actionHint.buttonLabel}
          </Button>
        ) : undefined
      }
    >
      <p className="m-0 text-xs leading-relaxed text-xy-text-secondary">{model.lead}</p>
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
      {model.highlights.length > 0 ? (
        <StudioReadingCard eyebrow={resolvedSignalsEyebrow} title={resolvedSignalsTitle}>
          <div className="grid gap-2">
            {model.highlights.map((item) => {
              const handleActivate = item.onClick
                ? item.onClick
                : item.focusId && onFocusItem
                  ? () => onFocusItem(item.focusId!)
                  : undefined;
              const clickable = Boolean(handleActivate);
              const active = Boolean(item.focusId && selectedFocusId && item.focusId === selectedFocusId);
              return (
                <div
                  key={item.id}
                  role={clickable ? "button" : undefined}
                  tabIndex={clickable ? 0 : undefined}
                  aria-pressed={clickable ? active : undefined}
                  onClick={handleActivate}
                  onKeyDown={
                    handleActivate
                      ? (event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            handleActivate();
                          }
                        }
                      : undefined
                  }
                  className={`rounded-(--xy-radius-md) border p-2.5 transition-colors ${
                    active
                      ? "border-xy-accent bg-xy-accent-soft"
                      : "border-xy-border bg-xy-surface-sunken"
                  } ${clickable ? "cursor-pointer hover:border-xy-border-strong" : ""}`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <strong className="text-[13px] font-semibold text-xy-text">{item.label}</strong>
                    {item.badge ? (
                      <StudioDeltaBadge tone={item.tone ?? "neutral"}>{item.badge}</StudioDeltaBadge>
                    ) : null}
                  </div>
                  <p className="mt-1 mb-0 text-xs leading-relaxed text-xy-text-secondary">{item.detail}</p>
                </div>
              );
            })}
          </div>
        </StudioReadingCard>
      ) : null}

      <StudioReadingCard eyebrow={resolvedPrimerEyebrow} title={model.primerTitle}>
        <ul className="m-0 grid gap-1.5 pl-4 text-xs leading-relaxed text-xy-text-secondary">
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
                className="h-auto max-w-full py-1.5 text-left whitespace-normal"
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
