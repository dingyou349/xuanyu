import { Button as ShadcnButton } from "@/components/ui/button";
import type { ReactNode } from "react";
import { cardStyle } from "./AstroExtraCommon";

/** 古典页配色/边框（与 AstroInfoDeck 现有取数方式一致的 CSS 变量）。 */
export const MUTED = "var(--xy-text-muted)";
export const GOLD = "var(--xy-gold)";
export const BORDER = "var(--xy-border, rgba(120,120,120,0.28))";
export const HILITE = "rgba(184,134,11,.12)";
const JADE = "var(--xy-success)";
const DANGER = "var(--xy-danger)";

export interface ClassicalChartBody {
  id?: string;
  lon?: number | null;
  sign?: string;
  signlon?: number | null;
  house?: number | string;
  [key: string]: unknown;
}

export interface ClassicalChartPayload {
  objects?: ClassicalChartBody[];
  angles?: ClassicalChartBody[];
  houses?: Array<Record<string, unknown>>;
  [key: string]: unknown;
}

export interface ClassicalChartObject {
  chart?: ClassicalChartPayload;
  params?: Record<string, unknown>;
  lots?: unknown;
  vulcan?: { lon?: number; sign?: string; signlon?: number };
  [key: string]: unknown;
}

/**
 * 把 AstroInfoDeck 的 chartData 规整成面板所收的 chartObj（= Result 形：chart / params / lots）。
 * 只做搬运，不补造任何字段；无 result 或无 chart 时返回 null，面板据此显式「未取数」。
 */
export function classicalValueOf(chartData: unknown): ClassicalChartObject | null {
  const data = chartData && typeof chartData === "object" ? (chartData as Record<string, unknown>) : null;
  const r = data?.result;
  if (!r || typeof r !== "object") return null;
  const resultObj = r as Record<string, unknown>;
  const chart = resultObj.chart;
  if (!chart || typeof chart !== "object") return null;
  const paramsRaw = data?.params ?? resultObj.params;
  const params = paramsRaw && typeof paramsRaw === "object" ? (paramsRaw as Record<string, unknown>) : {};
  return { ...resultObj, chart: chart as ClassicalChartPayload, params };
}

/** 缺字段一律显式「未取数」（禁止补造）。 */
export function Missing({ what }: { what: string }) {
  return (
    <div className="classical-missing" style={{ fontSize: 12, opacity: 0.72, padding: "4px 0" }}>
      暂无数据：{what}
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
