import { useState } from "react";
import "./almanac-primitives.css";

export interface AlmanacYiJiRowSpec {
  kind: "good" | "bad";
  badge: string;
  items: readonly string[] | undefined;
  emptyText?: string;
}

export interface AlmanacYiJiBlockProps {
  rows: readonly AlmanacYiJiRowSpec[];
  /** Maximum visible chips per row before progressive disclosure (+N 项). Omit or 0 to show all. */
  limit?: number;
  className?: string;
}

function YiJiRow({
  row,
  limit,
}: {
  row: AlmanacYiJiRowSpec;
  limit: number;
}) {
  const [expanded, setExpanded] = useState(false);
  const list = Array.isArray(row.items) ? row.items.filter(Boolean) : [];
  const shouldTruncate = limit > 0 && list.length > limit;
  const visible = shouldTruncate && !expanded ? list.slice(0, limit) : list;

  return (
    <div className="xy-almanac-yiji-row">
      <strong className={`xy-almanac-yiji-badge is-${row.kind}`}>{row.badge}</strong>
      <div className="xy-almanac-yiji-chips">
        {visible.length > 0 ? (
          visible.map((item) => (
            <span key={item} className={`xy-almanac-yiji-chip is-${row.kind}`}>
              {item}
            </span>
          ))
        ) : (
          <span className="xy-almanac-yiji-empty">{row.emptyText ?? "—"}</span>
        )}
        {shouldTruncate && (
          <button
            type="button"
            className="xy-almanac-yiji-more xy-telemetry-num"
            aria-expanded={expanded}
            onClick={() => setExpanded((prev) => !prev)}
          >
            {expanded ? "收起" : `+${list.length - limit} 项`}
          </button>
        )}
      </div>
    </div>
  );
}

/**
 * Shared Apple capsule chip rows for 宜 / 忌 and 吉神 / 凶煞 with optional progressive disclosure.
 */
export function AlmanacYiJiBlock({
  rows,
  limit = 10,
  className = "",
}: AlmanacYiJiBlockProps) {
  return (
    <div className={`xy-almanac-yiji${className ? ` ${className}` : ""}`}>
      {rows.map((row) => (
        <YiJiRow key={`${row.kind}:${row.badge}`} row={row} limit={limit} />
      ))}
    </div>
  );
}
