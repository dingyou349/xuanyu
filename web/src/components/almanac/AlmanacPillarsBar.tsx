import "./almanac-primitives.css";

export interface AlmanacPillarItem {
  label: string;
  value: string;
  primary?: boolean;
}

export interface AlmanacPillarsBarProps {
  pillars: readonly AlmanacPillarItem[];
  ariaLabel?: string;
  compact?: boolean;
  className?: string;
}

/**
 * Apple HIG 4-pillar GanZhi modular strip (年柱 / 月柱 / 日柱 / 时柱)
 * shared by the Almanac workbench (老黄历 / 农历) and Lidian Today's Almanac.
 */
export function AlmanacPillarsBar({
  pillars,
  ariaLabel = "当日干支历柱",
  compact = false,
  className = "",
}: AlmanacPillarsBarProps) {
  if (!pillars.length) return null;
  return (
    <dl
      className={`xy-almanac-pillars${compact ? " is-compact" : ""}${className ? ` ${className}` : ""}`}
      aria-label={ariaLabel}
    >
      {pillars.map((item) => (
        <div key={item.label} className={`xy-almanac-pillar${item.primary ? " is-primary" : ""}`}>
          <dt>{item.label}</dt>
          <dd>{item.value || "—"}</dd>
        </div>
      ))}
    </dl>
  );
}
