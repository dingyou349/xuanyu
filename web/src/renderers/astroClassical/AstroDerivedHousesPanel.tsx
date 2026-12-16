import { Button as ShadcnButton } from "@/components/ui/button";
import { useState } from "react";
import { astroSymbol, SmallTable } from "./AstroExtraCommon";
import { SIGNS } from "./signs.js";
import { chartIdOfKey } from "./dispositorChain.js";
import { deriveDerivedHouseRows } from "./astroClassicalDerived.js";
import { ClassicalBlock, type ClassicalChartObject, GOLD, MUTED, BORDER } from "./classicalCommon";

interface DerivedHouseRow {
  k: number;
  topic: string;
  origin: number;
  sign?: string;
  planets?: string[];
  ruler?: string;
}

/**
 * 派生宫 · 转宫 Derived Houses（components/astro/AstroDerivedHouses.js 的面板移植）。
 * 以第 b 宫为第 1 宫重派十二宫话题；读 chart.houses + objects[].house，不改主盘。
 * 派生核心 deriveDerivedHouseRows 住 vendored astroClassicalDerived 单源。
 */

const sn = (s: string) => (s ? (SIGNS[String(s).toLowerCase()] && SIGNS[String(s).toLowerCase()].cn) || s : "-");
const symKey = (k: string) => astroSymbol(chartIdOfKey(k) || k);
const PRESETS = [{ b: 1, label: "本命(命1)" }, { b: 4, label: "父母(田4)" }, { b: 7, label: "伴侣(夫7)" }, { b: 5, label: "子女(子5)" }, { b: 10, label: "事业(官10)" }];

export function AstroDerivedHousesPanel({ value }: { value: ClassicalChartObject | null | undefined }) {
  const [base, setBase] = useState(1);
  if (!value || !value.chart) {
    return (
      <ClassicalBlock title={<span>派生宫 · 转宫 <span style={{ opacity: 0.6, fontWeight: 400 }}>Derived Houses</span></span>}>
        <div style={{ fontSize: 12, opacity: 0.72, padding: "4px 0" }}>暂无数据：请先完成本命排盘</div>
      </ClassicalBlock>
    );
  }
  const { rows: rawRows, isWhole } = deriveDerivedHouseRows(value, base) as { rows: DerivedHouseRow[]; isWhole: boolean };
  const rows = rawRows;
  const hasData = rows.some((r) => r.sign || (r.planets && r.planets.length));
  return (
    <ClassicalBlock title={<span>派生宫 · 转宫 <span style={{ opacity: 0.6, fontWeight: 400 }}>Derived Houses</span></span>}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginBottom: 6 }}>
        {PRESETS.map((pr) => (
          <ShadcnButton unstyled key={pr.b} type="button"
            onClick={() => setBase(pr.b)}
            style={{
              fontSize: 12, padding: "2px 8px", borderRadius: 5, cursor: "pointer",
              border: `1px solid ${base === pr.b ? GOLD : BORDER}`,
              background: base === pr.b ? "var(--xy-accent-soft)" : "transparent",
              color: base === pr.b ? GOLD : "inherit",
            }}>
            {pr.label}
          </ShadcnButton>
        ))}
      </div>
      <div style={{ fontSize: 12, color: MUTED, marginBottom: 4 }}>
        以原第 {base} 宫为第 1 宫，派生十二宫话题（如以田宅 4 宫为命=父母之事盘）。
        {isWhole ? "" : "　※ 转宫为整宫制技法，当前非整宫制下仅作话题参考。"}
      </div>
      {hasData ? (
        <SmallTable<DerivedHouseRow>
          scrollX
          rowKey={(r) => r.k}
          rows={rows}
          columns={[
            { key: "k", title: "派生宫", render: (v, r) => `${String(v)}·${r.topic}` },
            { key: "origin", title: "原宫", render: (v) => `${String(v)}宫` },
            { key: "sign", title: "星座", render: (v) => sn(typeof v === "string" ? v : "") },
            { key: "planets", title: "落星", render: (v) => (Array.isArray(v) && v.length ? v.map((id: string, i: number) => <span key={i} style={{ marginRight: 2 }}>{symKey(id)}</span>) : "-") },
            { key: "ruler", title: "宫主", render: (v) => (typeof v === "string" && v ? symKey(v) : "-") },
          ]}
        />
      ) : (
        <div style={{ fontSize: 12, opacity: 0.72, padding: "4px 0" }}>暂无数据：缺少宫位数据，派生宫无从起算</div>
      )}
    </ClassicalBlock>
  );
}
