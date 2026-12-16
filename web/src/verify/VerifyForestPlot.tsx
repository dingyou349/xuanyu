import React from "react";
import type { VerifyRunRecord } from "./certMatch";
import { mantelHaenszelRR, riskRatio } from "./verifyStats";

export function VerifyForestPlot({ strata }: { strata: NonNullable<VerifyRunRecord["strata"]> }) {
  const rows = strata
    .map((s) => ({ ...s, rr: riskRatio(s.a, s.b, s.c, s.d) }))
    .filter((r) => r.rr.estimable);
  if (rows.length < 2) return null;

  const mh = mantelHaenszelRR(strata.map((s) => [s.a, s.b, s.c, s.d]));
  const logMin = Math.log(0.2);
  const logMax = Math.log(5.0);
  const toX = (val: number) => {
    const clamped = Math.max(0.2, Math.min(5.0, val));
    return 110 + ((Math.log(clamped) - logMin) / (logMax - logMin)) * 420;
  };
  const xOne = toX(1);
  const rowH = 26;
  const totalRows = rows.length + (mh.estimable ? 1 : 0);
  const svgH = 38 + totalRows * rowH + 18;

  return (
    <div className="overflow-x-auto rounded-md border border-xy-border bg-xy-surface p-3">
      <svg
        className="xy-verify-forest-svg"
        viewBox={`0 0 660 ${svgH}`}
        role="img"
        aria-label="出生年代分层 Mantel–Haenszel 风险比森林图"
      >
        {[0.25, 0.5, 1, 2, 4].map((tick) => {
          const x = toX(tick);
          return (
            <g key={tick}>
              <line
                x1={x}
                y1={20}
                x2={x}
                y2={svgH - 22}
                stroke={tick === 1 ? "var(--xy-seal)" : "var(--xy-border)"}
                strokeDasharray={tick === 1 ? "4 3" : "2 2"}
                strokeWidth={tick === 1 ? 1.5 : 1}
              />
              <text
                x={x}
                y={svgH - 6}
                textAnchor="middle"
                fill="var(--xy-text-muted)"
                fontSize="10"
                fontFamily="var(--xy-font-mono)"
              >
                {tick}×
              </text>
            </g>
          );
        })}

        {rows.map((r, i) => {
          if (!r.rr.estimable) return null;
          const y = 32 + i * rowH;
          return (
            <g key={r.decade}>
              <text x={8} y={y + 4} fill="var(--xy-text-secondary)" fontSize="11" fontFamily="var(--xy-font-mono)">
                {r.decade} (n={r.rr.n})
              </text>
              <line x1={toX(r.rr.lo)} y1={y} x2={toX(r.rr.hi)} y2={y} stroke="var(--xy-accent)" strokeWidth={1.8} />
              <circle cx={toX(r.rr.rr)} cy={y} r={3.5} fill="var(--xy-accent)" />
              <text x={542} y={y + 4} fill="var(--xy-text-muted)" fontSize="10" fontFamily="var(--xy-font-mono)">
                {r.rr.rr.toFixed(2)} [{r.rr.lo.toFixed(2)}, {r.rr.hi.toFixed(2)}]
              </text>
            </g>
          );
        })}

        {mh.estimable && (
          <g>
            <line
              x1={8}
              y1={24 + rows.length * rowH}
              x2={650}
              y2={24 + rows.length * rowH}
              stroke="var(--xy-border-strong)"
            />
            {(() => {
              const y = 38 + rows.length * rowH;
              const xLo = toX(mh.lo);
              const xHi = toX(mh.hi);
              const xPt = toX(mh.rr);
              return (
                <>
                  <text x={8} y={y + 4} fill="var(--xy-text)" fontSize="11" fontWeight="600" fontFamily="var(--xy-font-mono)">
                    MH 合并 ({mh.strata} 层)
                  </text>
                  <polygon
                    points={`${xLo},${y} ${xPt},${y - 5} ${xHi},${y} ${xPt},${y + 5}`}
                    fill="var(--xy-seal)"
                    opacity={0.85}
                  />
                  <text x={542} y={y + 4} fill="var(--xy-text)" fontSize="10" fontWeight="600" fontFamily="var(--xy-font-mono)">
                    {mh.rr.toFixed(2)} [{mh.lo.toFixed(2)}, {mh.hi.toFixed(2)}]
                  </text>
                </>
              );
            })()}
          </g>
        )}
        <line x1={xOne} y1={20} x2={xOne} y2={svgH - 22} stroke="var(--xy-seal)" strokeWidth={1} opacity={0.4} />
      </svg>
    </div>
  );
}
