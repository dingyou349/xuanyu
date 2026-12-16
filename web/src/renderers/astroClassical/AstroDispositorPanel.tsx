import { astroSymbol, SmallTable } from "./AstroExtraCommon";
import { SIGNS } from "./signs.js";
import { computeDispositors, chartIdOfKey } from "./dispositorChain.js";
import { buildWholeSignRulerRows, buildHouseSystemRulerRows, resolveHouseSystem } from "./wholeSignRulers.js";
import { ClassicalBlock, type ClassicalChartObject, Missing, hint, subNote, subTitle } from "./classicalCommon";

interface RulerRow {
  house: number;
  sign?: string;
  ruler?: string;
  rulerHouseNum?: number | null;
  rulerSign?: string;
  rulerFound?: boolean;
}

/**
 * 主宰星链 + 宫主两表（components/astro/AstroDispositor.js 的面板移植）。
 * 上表 = 整宫制宫主表（自上升星座起算，与行星「nR」宫主标记同源）；
 * 下表 = 当前分宫制宫神星表（行星力量/实际落宫口径，不是主宰依据）；上升整宫制盘下表折叠。
 * 取数：value.chart.objects / value.chart.houses / value.params（真实本命盘，缺则「未取数」）。
 */

const sn = (s: string) => (s ? (SIGNS[String(s).toLowerCase()] && SIGNS[String(s).toLowerCase()].cn) || s : "-");
const symKey = (k: string) => astroSymbol(chartIdOfKey(k) || k);
const TRAD = ["sun", "moon", "mercury", "venus", "mars", "jupiter", "saturn"];

const rulerCols = (signTitle: string, houseTitle: string) => ([
  { key: "house", title: "宫", render: (v: unknown) => `${String(v)}宫` },
  { key: "sign", title: signTitle, render: (v: unknown) => sn(typeof v === "string" ? v : "") },
  { key: "ruler", title: "宫主", render: (v: unknown) => (typeof v === "string" && v ? symKey(v) : "-") },
  { key: "rulerHouseNum", title: houseTitle, render: (v: unknown, r: RulerRow) => (r.rulerFound && v ? `${String(v)}宫` : "-") },
  { key: "rulerSign", title: "宫主落座", render: (_v: unknown, r: RulerRow) => (r.rulerFound && r.rulerSign ? sn(r.rulerSign) : "-") },
]);

export function AstroDispositorPanel({ value }: { value: ClassicalChartObject | null | undefined }) {
  if (!value || !value.chart) {
    return (
      <ClassicalBlock title="主宰星链 与 宫主两表">
        <Missing what="本命星盘数据" />
      </ClassicalBlock>
    );
  }
  const chartObj = value;
  const objects = Array.isArray(value.chart.objects) ? value.chart.objects : [];
  const hasObjects = objects.length > 0;
  const { chains, finals, loops: uniqLoops } = computeDispositors(objects) as {
    chains: Record<string, string[]>;
    finals: Set<string>;
    loops: string[][];
  };
  const wsRows = buildWholeSignRulerRows(chartObj) as RulerRow[];
  const hsRows = buildHouseSystemRulerRows(chartObj) as RulerRow[];
  const hs = resolveHouseSystem(chartObj, null);
  const label = hs.label || "";
  const collapsed = !!hs.isAscWholeSign && wsRows.length > 0;
  const chained = TRAD.filter((k) => chains[k] && chains[k].length);

  return (
    <ClassicalBlock title="主宰星链 与 宫主两表">
      <div style={{ fontSize: 12, lineHeight: 2 }}>
        {!hasObjects ? (
          <Missing what="本命盘 objects（主宰链无从起链）" />
        ) : !chained.length ? (
          <Missing what="可起链的七政落座" />
        ) : (
          chained.map((k) => (
            <div key={k}>
              {chains[k].map((x: string, i: number) => (
                <span key={i}>
                  {i > 0 ? <span style={{ margin: "0 4px" }}>→</span> : null}
                  {symKey(x)}
                </span>
              ))}
            </div>
          ))
        )}
      </div>
      {hasObjects && chained.length ? (
        <div style={{ fontSize: 12, marginTop: 8 }}>
          最终主宰：
          {finals.size
            ? [...finals].map((k: string, i: number) => (
                <span key={i} style={{ marginRight: 6 }}>{symKey(k)}</span>
              ))
            : "无（全部成环）"}
        </div>
      ) : null}
      {uniqLoops.length ? (
        <div style={{ fontSize: 12, marginTop: 4 }}>
          互容环：
          {uniqLoops.map((c: string[], i: number) => (
            <span key={i} style={{ marginRight: 10 }}>
              {c.map((x, j) => (
                <span key={j}>{j > 0 ? " ↔ " : ""}{symKey(x)}</span>
              ))}
            </span>
          ))}
        </div>
      ) : null}

      <div className="classical-subblock" style={{ marginTop: 10 }}>
        <div style={subTitle}>整宫制宫主表(wholeSignRulers)</div>
        <div style={subNote}>宫主 / 主宰口径：自上升星座起算，与行星标签「nR」宫主标记同源。</div>
        {wsRows.length ? (
          <SmallTable<RulerRow> scrollX rowKey={(r) => r.house} rows={wsRows} columns={rulerCols("整宫星座", "宫主落宫(整宫)")} />
        ) : (
          <Missing what="上升星座（整宫制宫主表无从起算）" />
        )}
      </div>

      <div className="classical-subblock" style={{ marginTop: 10 }}>
        <div style={subTitle}>当前分宫制{label ? `(${label})` : ""}宫神星表(houseRows)</div>
        <div style={subNote}>行星力量 / 角续果 / 实际落宫口径，不是主宰依据。</div>
        {collapsed ? (
          <div style={hint}>当前分宫制即整宫制：与上表逐行相同，不再重复列出。</div>
        ) : hsRows.length ? (
          <SmallTable<RulerRow> scrollX rowKey={(r) => r.house} rows={hsRows} columns={rulerCols("宫头座", "宫主落宫")} />
        ) : (
          <Missing what="本命盘 houses（宫头数据）" />
        )}
      </div>
    </ClassicalBlock>
  );
}
