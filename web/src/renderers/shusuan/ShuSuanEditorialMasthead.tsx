import type { ReactNode } from "react";
import { cn } from "../../design/cn";

export interface ShuSuanMastheadPillar {
  label: string;
  value: string;
}

export interface ShuSuanMastheadMetric {
  label: string;
  value: ReactNode;
  accent?: boolean;
}

export interface ShuSuanEditorialMastheadProps {
  /** School display title rendered in Songti display typography. */
  title: string;
  /** Concise mode or gender badge placed gently beside the title. */
  badge?: ReactNode;
  /** Right-aligned tabular timestamp or secondary caption. */
  timestamp?: ReactNode;
  /** Optional inline Four-Pillar / Year-Hour hairline ribbon. */
  pillars?: ReadonlyArray<ShuSuanMastheadPillar>;
  /** Accessible label for the pillars ribbon (defaults to "四柱"). */
  pillarsAriaLabel?: string;
  /** Optional compact horizontal telemetry ribbon (replaces dense boxed grids). */
  metrics?: ReadonlyArray<ShuSuanMastheadMetric>;
  /** Optional calm scholarly footnote directly beneath the masthead. */
  footnote?: ReactNode;
  className?: string;
}

/**
 * Apple Editorial × Neo-Song Codex masthead shared across all 9 ShuSuan schools.
 * Replaces heavy red-dash headings, Bootstrap-blue pillar tiles, and cramped 6-cell boxes
 * with a serene typographic header, inline hairline Four-Pillar ribbon, and non-wrapping telemetry strip.
 */
export function ShuSuanEditorialMasthead({
  title,
  badge,
  timestamp,
  pillars,
  pillarsAriaLabel = "四柱",
  metrics,
  footnote,
  className,
}: ShuSuanEditorialMastheadProps) {
  const validPillars = (pillars || []).filter((item) => item.label || item.value);
  const validMetrics = (metrics || []).filter(
    (item) => item.value !== null && item.value !== undefined && item.value !== "",
  );

  return (
    <header className={cn("shusuan-editorial-masthead", className)}>
      <div className="shusuan-masthead-top">
        <div className="shusuan-masthead-title-wrap">
          <h2 className="shusuan-masthead-title">{title}</h2>
          {badge ? <span className="shusuan-masthead-badge">{badge}</span> : null}
        </div>
        {timestamp ? <span className="shusuan-masthead-time xy-telemetry-num">{timestamp}</span> : null}
      </div>

      {validPillars.length > 0 ? (
        <div className="shusuan-pillar-ribbon" aria-label={pillarsAriaLabel}>
          {validPillars.map((pillar, index) => (
            <div className="shusuan-pillar-cell" key={`${pillar.label}-${index}`}>
              <span className="shusuan-pillar-label">{pillar.label}</span>
              <strong className="shusuan-pillar-value">{pillar.value}</strong>
            </div>
          ))}
        </div>
      ) : null}

      {validMetrics.length > 0 ? (
        <dl className="shusuan-telemetry-strip">
          {validMetrics.map((item) => (
            <div
              className="shusuan-telemetry-item"
              data-accent={item.accent ? "true" : undefined}
              key={item.label}
            >
              <dt>{item.label}</dt>
              <dd className="xy-telemetry-num">{item.value}</dd>
            </div>
          ))}
        </dl>
      ) : null}

      {footnote ? <p className="shusuan-masthead-footnote">{footnote}</p> : null}
    </header>
  );
}
