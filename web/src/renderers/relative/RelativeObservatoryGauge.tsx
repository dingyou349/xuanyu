import type { ReactNode } from "react";

export interface RelativeObservatoryGaugeProps {
  /** Current real numeric value (or null when loading/unavailable). */
  value: number | null;
  /** Maximum scale (100 for Score, 36 for Ashtakoota). */
  max: number;
  /** Benchmark tick value (50 for Score, 18 for Ashtakoota). */
  benchmark: number;
  /** Benchmark caption shown beside tick (e.g. "中性 50" / "基准 18"). */
  benchmarkLabel: string;
  /** Primary display text (e.g. "82.5" or "24 / 36"). */
  displayText: string;
  /** Qualitative band pill text (e.g. "高度顺畅" / "上佳契合"). */
  bandLabel?: string;
  /** Tone derived honestly from real score vs benchmark. */
  tone?: "good" | "neutral" | "tension";
  /** Accessible label for the SVG gauge. */
  ariaLabel: string;
  /** Small caption below the readout. */
  subtitle?: ReactNode;
}

const CX = 120;
const CY = 114;
const R = 88;
const START_DEG = 210;
const SWEEP_DEG = 240;

function polar(deg: number, radius: number): [number, number] {
  const rad = (deg * Math.PI) / 180;
  return [CX + radius * Math.cos(rad), CY - radius * Math.sin(rad)];
}

function arcPath(startDeg: number, endDeg: number, radius: number): string {
  const sweep = startDeg - endDeg;
  if (sweep <= 0.01) return "";
  const [x1, y1] = polar(startDeg, radius);
  const [x2, y2] = polar(endDeg, radius);
  const large = sweep > 180 ? 1 : 0;
  return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${radius} ${radius} 0 ${large} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
}

/** Precision Horological Observatory semicircular arc gauge for Score (0–100) and Ashtakoota (0–36). */
export function RelativeObservatoryGauge({
  value,
  max,
  benchmark,
  benchmarkLabel,
  displayText,
  bandLabel,
  tone = "neutral",
  ariaLabel,
  subtitle,
}: RelativeObservatoryGaugeProps) {
  const clamped = value === null || !Number.isFinite(value) ? 0 : Math.max(0, Math.min(max, value));
  const ratio = max > 0 ? clamped / max : 0;
  const endDeg = START_DEG - SWEEP_DEG;
  const valueDeg = START_DEG - SWEEP_DEG * ratio;
  const benchDeg = START_DEG - SWEEP_DEG * (benchmark / max);
  const [bx1, by1] = polar(benchDeg, R - 9);
  const [bx2, by2] = polar(benchDeg, R + 9);
  const [vx, vy] = polar(valueDeg, R);

  const ticks = Array.from({ length: 25 }, (_, i) => {
    const deg = START_DEG - (SWEEP_DEG * i) / 24;
    const major = i % 6 === 0;
    const [x1, y1] = polar(deg, R + (major ? 10 : 6));
    const [x2, y2] = polar(deg, R + 2);
    return { i, major, x1, y1, x2, y2 };
  });

  return (
    <div className={`relative-obs-gauge is-tone-${tone}`}>
      <svg
        viewBox="0 0 240 176"
        className="relative-obs-gauge-svg"
        role="img"
        aria-label={ariaLabel}
      >
        {/* Outer subtle vernier ticks */}
        {ticks.map((t) => (
          <line
            key={t.i}
            x1={t.x1}
            y1={t.y1}
            x2={t.x2}
            y2={t.y2}
            className={t.major ? "relative-obs-tick is-major" : "relative-obs-tick"}
          />
        ))}
        {/* Background track */}
        <path d={arcPath(START_DEG, endDeg, R)} className="relative-obs-track" />
        {/* Active arc */}
        {value !== null && ratio > 0.002 && (
          <path d={arcPath(START_DEG, valueDeg, R)} className="relative-obs-fill" />
        )}
        {/* Benchmark vernier needle */}
        <line x1={bx1} y1={by1} x2={bx2} y2={by2} className="relative-obs-benchmark" />
        {/* Active end indicator dot */}
        {value !== null && (
          <circle cx={vx} cy={vy} r="4.5" className="relative-obs-dot" />
        )}
        {/* Min / Max / Benchmark scale labels cleanly offset below arc caps */}
        <text x="44" y="173" textAnchor="middle" className="relative-obs-scale-text">0</text>
        <text x="120" y="14" textAnchor="middle" className="relative-obs-scale-text is-bench">
          {benchmarkLabel}
        </text>
        <text x="196" y="173" textAnchor="middle" className="relative-obs-scale-text">{max}</text>
      </svg>

      <div className="relative-obs-gauge-center">
        <div className="relative-obs-gauge-value relative-score-number xy-telemetry-num">{displayText}</div>
        {bandLabel && <span className={`relative-obs-band-pill is-tone-${tone}`}>{bandLabel}</span>}
        {subtitle && <div className="relative-obs-gauge-sub">{subtitle}</div>}
      </div>
    </div>
  );
}
