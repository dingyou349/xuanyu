import "./almanac-primitives.css";

export interface AlmanacCompassEntry {
  label: string;
  value?: string | null;
}

export interface AlmanacFactEntry {
  label: string;
  value?: string | null;
  tone?: "default" | "seal";
}

export interface AlmanacCompassGridProps {
  entries: readonly AlmanacCompassEntry[];
  facts?: readonly AlmanacFactEntry[];
  columns?: 2 | 3;
  className?: string;
}

/**
 * Apple Weather-inspired directional Bento grid (喜神 / 福神 / 财神 / 阳贵 / 阴贵 / 纳音·太岁)
 * paired with clean structured almanac lore facts.
 */
export function AlmanacCompassGrid({
  entries,
  facts,
  columns = 3,
  className = "",
}: AlmanacCompassGridProps) {
  return (
    <div className={`xy-almanac-compass-wrap${className ? ` ${className}` : ""}`}>
      <dl className="xy-almanac-compass-grid" data-columns={columns}>
        {entries.map((entry) => (
          <div key={entry.label} className="xy-almanac-compass-cell">
            <dt>{entry.label}</dt>
            <dd>{entry.value || "—"}</dd>
          </div>
        ))}
      </dl>
      {facts && facts.length > 0 && (
        <dl className="xy-almanac-facts-list">
          {facts
            .filter((fact) => fact.value)
            .map((fact) => (
              <div key={fact.label} className="xy-almanac-fact-row">
                <dt>{fact.label}</dt>
                <dd className={fact.tone === "seal" ? "is-seal" : undefined}>{fact.value}</dd>
              </div>
            ))}
        </dl>
      )}
    </div>
  );
}
