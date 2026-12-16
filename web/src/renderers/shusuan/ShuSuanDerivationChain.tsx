import { Card as SharedCard } from "@/components/ui/card";
import { INFO_CARD } from "@/components/shared/surfaces";
import { SectionHeader as SharedSectionHeader } from "@/components/shared/SectionHeader";

export interface DerivationStep {
  key?: string | number;
  label: string;
  input?: string;
  formula?: string;
  result: string;
}

export interface ShuSuanDerivationChainProps {
  title: string;
  ariaLabel?: string;
  steps: readonly DerivationStep[];
  subtitle?: string;
  /** Omit numeric prefix inside label text (badge still shows step index). */
  omitInlineIndex?: boolean;
}

/**
 * Song-Codex visual derivation step chain (`古法演算步进链`).
 * Replaces cramped multi-column HTML tables with scannable numbered derivation cards on desktop & mobile.
 */
export function ShuSuanDerivationChain({
  title,
  ariaLabel,
  steps,
  subtitle,
  omitInlineIndex = true,
}: ShuSuanDerivationChainProps) {
  return (
    <SharedCard as="section" size="sm" className={`${INFO_CARD} nanji-info-card`} aria-label={ariaLabel || title}>
      <SharedSectionHeader title={<>{title}</>} titleAs="h3" />
      {subtitle ? <p className="shusuan-result-subtitle">{subtitle}</p> : null}
      <ol className="shusuan-chain-list">
        {steps.map((step, index) => (
          <li key={step.key ?? `${step.label}-${index}`} className="shusuan-chain-step">
            <span className="shusuan-chain-index" aria-hidden="true">
              {index + 1}
            </span>
            <div className="shusuan-chain-body">
              <span className="shusuan-chain-label">
                {omitInlineIndex ? step.label : `${index + 1} ${step.label}`}
              </span>
              {step.input || step.formula ? (
                <span className="shusuan-chain-formula">
                  {[step.input, step.formula].filter(Boolean).join(" · ")}
                </span>
              ) : null}
              <strong className="shusuan-chain-result">{step.result}</strong>
            </div>
          </li>
        ))}
      </ol>
    </SharedCard>
  );
}
