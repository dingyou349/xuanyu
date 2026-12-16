import React from "react";
import type { Alternative, StatementResult } from "./verifyKernel";
import { levelText, nullAcceptance, pctNear, rateInterval } from "./verifyStats";
import styles from "./verify-proof-desk.module.css";

export const fracNum = (t: unknown): number => {
  const m = /^(-?\d+)\/(\d+)$/.exec(`${t || ""}`);
  if (m) {
    const den = Number(m[2]);
    return den ? Number(m[1]) / den : NaN;
  }
  const n = Number(t);
  return Number.isFinite(n) ? n : NaN;
};

export const pctFmt = (x: number): string => (Number.isFinite(x) ? `${(x * 100).toFixed(1)}%` : "—");
export const timesFmt = (x: number): string => (Number.isFinite(x) ? (x >= 10 ? x.toFixed(1) : x.toFixed(2)) : "—");
export const pFmt = (t: unknown): string => {
  const n = Number(t);
  if (!Number.isFinite(n)) return `${t || "—"}`;
  return n >= 0.001 ? n.toFixed(4) : n.toExponential(2);
};

export interface NumsItem {
  value: string;
  label: string;
}

/** KPI Nums strip: large tabular value above concise label. */
export function NumsStrip({ items, note }: { items: ReadonlyArray<NumsItem | null>; note?: string }) {
  const valid = items.filter((item): item is NumsItem => Boolean(item));
  if (!valid.length) return null;
  return (
    <div>
      <dl className={styles.numsStrip}>
        {valid.map((item) => (
          <div key={item.label} className={styles.numCell}>
            <dt className={styles.numLabel}>{item.label}</dt>
            <dd className={styles.numVal}>{item.value}</dd>
          </div>
        ))}
      </dl>
      {note && <p className="m-0 text-[11px] text-xy-text-muted">{note}</p>}
    </div>
  );
}

/** Zero-based proportion bars with exact Hypergeometric null acceptance band. */
export function AssociationBars({
  st,
  condLabel,
  resultLabel,
}: {
  st: StatementResult;
  condLabel: string;
  resultLabel: string;
}) {
  if (!st.table) return null;
  const { featureAndLabel: a, featureOnly: b, labelOnly: c, neither: d } = st.table;
  const n1 = a + b;
  const n0 = c + d;
  const p1 = n1 > 0 ? a / n1 : 0;
  const p0 = n0 > 0 ? c / n0 : 0;
  const alt = (st.params.alternative as Alternative) || "greater";
  const band = st.verdict !== "insufficient" && st.threshold ? nullAcceptance(a, b, c, d, alt, st.threshold) : null;
  const maxRate = Math.max(0.25, p1, p0, band ? band.rateHi : 0) * 1.12;

  return (
    <div className="grid gap-2 rounded-md border border-xy-border bg-xy-surface p-2.5 text-xs">
      <div>
        <div className="mb-1 flex flex-wrap justify-between gap-1 xy-telemetry-num">
          <span>有条件组：{a} / {n1} 人（{pctFmt(p1)}）</span>
          {band && (
            <span className="text-[11px] text-xy-text-muted">
              若纯属偶然（{levelText(band.level)}）：{pctFmt(band.rateLo)}–{pctFmt(band.rateHi)}
            </span>
          )}
        </div>
        <svg
          className="xy-verify-bar-svg"
          viewBox="0 0 1000 18"
          preserveAspectRatio="none"
          role="img"
          aria-label={`有${condLabel}组中${resultLabel}比例 ${pctFmt(p1)}`}
        >
          {band && (
            <>
              <rect
                x={Math.min(1000, (band.rateLo / maxRate) * 1000)}
                y={0}
                width={Math.max(4, ((band.rateHi - band.rateLo) / maxRate) * 1000)}
                height={18}
                fill="var(--xy-gold)"
                opacity={0.28}
              />
              <line x1={Math.min(1000, (band.rateLo / maxRate) * 1000)} y1={0} x2={Math.min(1000, (band.rateLo / maxRate) * 1000)} y2={18} stroke="var(--xy-gold)" strokeWidth={2} />
              <line x1={Math.min(1000, (band.rateHi / maxRate) * 1000)} y1={0} x2={Math.min(1000, (band.rateHi / maxRate) * 1000)} y2={18} stroke="var(--xy-gold)" strokeWidth={2} />
            </>
          )}
          <rect x={0} y={0} width={Math.min(1000, (p1 / maxRate) * 1000)} height={18} fill="var(--xy-accent)" opacity={0.84} />
        </svg>
      </div>
      <div>
        <div className="mb-1 xy-telemetry-num">没条件组：{c} / {n0} 人（{pctFmt(p0)}）</div>
        <svg
          className="xy-verify-bar-svg"
          viewBox="0 0 1000 18"
          preserveAspectRatio="none"
          role="img"
          aria-label={`没${condLabel}组中${resultLabel}比例 ${pctFmt(p0)}`}
        >
          <rect x={0} y={0} width={Math.min(1000, (p0 / maxRate) * 1000)} height={18} fill="var(--xy-text-muted)" opacity={0.48} />
        </svg>
      </div>
    </div>
  );
}

export function RateProportionBar({ st, hasCond }: { st: StatementResult; hasCond: boolean }) {
  if (typeof st.hits !== "number" || typeof st.n !== "number") return null;
  const obs = st.n > 0 ? st.hits / st.n : 0;
  const p0 = fracNum(st.p0);
  const alt = (st.params.alternative as Alternative) || "two-sided";
  const iv = st.threshold
    ? rateInterval(st.hits, st.n, alt, st.threshold, { p0, significant: Boolean(st.significant) })
    : null;
  return (
    <div className="grid gap-1.5 rounded-md border border-xy-border bg-xy-surface p-2.5 text-xs">
      <div className="flex flex-wrap justify-between gap-1 xy-telemetry-num">
        <span>{hasCond ? "有条件组" : "全样本"}：{st.hits} / {st.n} 人（{pctNear(obs, p0)}）</span>
        <span className="text-[11px] text-xy-text-muted">
          对照比例 {pctNear(p0, obs)}
          {iv ? ` · ${levelText(iv.level)}区间 ${pctNear(iv.lo, p0)}–${pctNear(iv.hi, p0)}` : ""}
        </span>
      </div>
      <svg
        className="xy-verify-bar-svg"
        viewBox="0 0 1000 18"
        preserveAspectRatio="none"
        role="img"
        aria-label={`观测比例 ${pctFmt(obs)} 对照比例 ${pctFmt(p0)}`}
      >
        {iv && <rect x={iv.lo * 1000} y={0} width={Math.max(4, (iv.hi - iv.lo) * 1000)} height={18} fill="var(--xy-gold)" opacity={0.28} />}
        <rect x={0} y={0} width={obs * 1000} height={18} fill="var(--xy-accent)" opacity={0.84} />
        {Number.isFinite(p0) && <line x1={p0 * 1000} y1={0} x2={p0 * 1000} y2={18} stroke="var(--xy-seal)" strokeWidth={4} />}
      </svg>
    </div>
  );
}
