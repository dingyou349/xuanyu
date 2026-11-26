import { Button as ShadcnButton } from "@/components/ui/button";
import type { ReactNode } from "react";
import { cardStyle } from "./AstroExtraCommon";

/** 古典页配色/边框（与 AstroInfoDeck 现有取数方式一致的 CSS 变量）。 */
export const MUTED = "var(--horosa-muted)";
export const GOLD = "var(--horosa-gold)";
export const BORDER = "var(--horosa-border, rgba(120,120,120,0.28))";
export const HILITE = "rgba(184,134,11,.12)";
export const JADE = "var(--horosa-jade)";
export const DANGER = "var(--horosa-danger)";

/**
 * 把 AstroInfoDeck 的 chartData 规整成面板所收的 chartObj（= Result 形：chart / params / lots）。
 * 只做搬运，不补造任何字段；无 result 或无 chart 时返回 null，面板据此显式「未取数」。
 */
export function classicalValueOf(chartData: any): any {
  const r = chartData && chartData.result;
  if (!r || typeof r !== "object") return null;
  const chart = r.chart;
  if (!chart || typeof chart !== "object") return null;
  const params = (chartData && chartData.params) || r.params || {};
  return { ...r, chart, params };
}

/** 缺字段一律显式「未取数」（禁止补造）。 */
export function Missing({ what }: { what: string }) {
  return (
    <div className="classical-missing" style={{ fontSize: 12, opacity: 0.72, padding: "4px 0" }}>
      未取数：{what}
    </div>
  );
}

/**
 * 面板卡片（className 供面板级测试按块定位）。
 * 给 onToggle 时整行标题即折叠开关（与整行 onClick 行为一致，且键盘可达）。
 */
export function ClassicalBlock({ title, extra, onToggle, children }: { title?: ReactNode; extra?: ReactNode; onToggle?: () => void; children: ReactNode }) {
  const head = (
    <>
      <span style={{ fontWeight: 600, fontSize: 13 }}>{title}</span>
      {extra}
    </>
  );
  return (
    <div className="classical-block" style={cardStyle}>
      {title ? (
        onToggle ? (
          <ShadcnButton unstyled
            type="button"
            className="classical-toggle"
            onClick={onToggle}
            style={{
              display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 8, width: "100%",
              marginBottom: 8, padding: 0, background: "transparent", border: "none", color: "inherit",
              font: "inherit", textAlign: "left", cursor: "pointer",
            }}
          >
            {head}
          </ShadcnButton>
        ) : (
          <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 8, marginBottom: 8 }}>{head}</div>
        )
      ) : null}
      {children}
    </div>
  );
}

export const subTitle = { fontSize: 12, fontWeight: 600, marginBottom: 4 } as const;
export const subNote = { fontSize: 11, opacity: 0.75, marginBottom: 4 } as const;
export const hint = { fontSize: 12, opacity: 0.8, padding: "4px 0" } as const;
export const kvStyle = { display: "flex", flexWrap: "wrap", gap: "4px 16px", fontSize: 12, lineHeight: 1.9 } as const;
