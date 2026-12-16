import { useEffect, useState } from "react";
import { SmallTable, astroSymbol } from "./AstroExtraCommon";
import { computeEminence, computePredominator, computeSevenRays, RAY_NAMES_CN } from "./astroClassicalDerived.js";
import { classicalGlobalValue, CLASSICAL_GLOBALS_EVENT } from "./classicalChartGlobals.js";
import { BORDER, ClassicalBlock, type ClassicalChartObject, GOLD, MUTED } from "./classicalCommon";

interface EminenceRow {
  key: string;
  name: string;
  almuten?: string;
  factors?: string;
  score: number;
}

interface PredominatorResult {
  ok?: boolean;
  winner: string;
  sunScore: number;
  moonScore: number;
  master?: string;
  method?: string;
}

interface SevenRaysResult {
  totals?: number[];
}

/**
 * 显赫程度 Eminence（components/astro/AstroEminence.js 的面板移植）。
 * 五指标各 0-2 分，总分 0-10 → 等级；计分核心 computeEminence 住 vendored astroClassicalDerived 单源。
 * 展开态另算主宰光体 computePredominator（Valens 三判据；busyPlaces/dynamicalDivisions/domicileMasterMethod
 * 读 vendored classicalChartGlobals 全局真值仓，改档事件即时重渲）。
 * chartObj 含 vulcan 字段时附祝融星行（真实响应字段，无则不显）。
 */

export function AstroEminencePanel({ value }: { value: ClassicalChartObject | null | undefined }) {
  const [open, setOpen] = useState(false);
  const [, force] = useState(0);

  useEffect(() => {
    const onGlobals = () => force((n) => n + 1);
    if (typeof window !== "undefined") window.addEventListener(CLASSICAL_GLOBALS_EVENT, onGlobals);
    return () => {
      if (typeof window !== "undefined") window.removeEventListener(CLASSICAL_GLOBALS_EVENT, onGlobals);
    };
  }, []);

  const data = computeEminence(value) as {
    ok: boolean;
    isDay?: boolean;
    rows: EminenceRow[];
    total: number;
    level: string;
    levelColor: string;
    note?: string;
  };
  let pred: PredominatorResult | null = null;
  const rayMode = open ? classicalGlobalValue("rayWeighting") : "off";
  let rays: SevenRaysResult | null = null;
  if (open) {
    try {
      pred = computePredominator(value, {
        busyPlaces: `${classicalGlobalValue("busyPlaces") || "1,4,5,7,10,11"}`.split(",").map((x) => parseInt(x, 10)).filter((n) => Number.isFinite(n)),
        dynamicalDivisions: classicalGlobalValue("dynamicalDivisions"),
        domicileMasterMethod: classicalGlobalValue("domicileMasterMethod"),
        termsVariant: value && value.params ? value.params.termsVariant : 0,
        geminiBoundEmended: value && value.params ? value.params.geminiBoundEmended : 0,
        customTermsDay: value && value.params ? value.params.customTermsDay : undefined,
        customTermsNight: value && value.params ? value.params.customTermsNight : undefined,
      }) as PredominatorResult | null;
    } catch { pred = null; }
    try { rays = (rayMode === "equal" || rayMode === "weighted") ? (computeSevenRays(value, rayMode) as SevenRaysResult | null) : null; } catch { rays = null; }
  }
  const raysOn = !!(rays && Array.isArray(rays.totals));
  const vulcan = value && value.vulcan ? value.vulcan : null;

  return (
    <ClassicalBlock
      title={<span>显赫程度 <span style={{ opacity: 0.6, fontWeight: 400 }}>Eminence</span></span>}
      onToggle={() => setOpen(!open)}
      extra={
        <span style={{ color: MUTED, fontSize: 12 }}>
          {data.ok ? <span style={{ color: data.levelColor, fontWeight: 600, marginRight: 8 }}>{data.level}　{data.total}/10</span> : null}
          {open ? "收起 ▲" : "展开 ▼"}
        </span>
      }
    >
      {open ? (
        !data.ok ? (
          <div style={{ fontSize: 12, opacity: 0.72, padding: "4px 0" }}>暂无数据：缺少星体位置，显赫计分无从起算</div>
        ) : (
          <div>
            <div style={{ color: MUTED, fontSize: 12, marginBottom: 6 }}>
              {data.isDay ? "昼生盘(区间光体=日)" : "夜生盘(区间光体=月)"}。五指标各 0-2 分，合计映射显赫等级。
              <span style={{ marginLeft: 6 }}>各分值为便于横向比较之现代计分，非典籍原文权重。</span>
            </div>
            <SmallTable<EminenceRow>
              scrollX
              rowKey={(r) => r.key}
              rows={data.rows}
              columns={[
                { key: "name", title: "指标", render: (v, r) => (<span>{String(v ?? "")}{r.almuten ? <span style={{ marginLeft: 4 }}>{astroSymbol(r.almuten)}</span> : null}</span>) },
                { key: "factors", title: "满足要素" },
                { key: "score", title: "小分", render: (v) => { const n = Number(v ?? 0); return (<span style={{ fontWeight: 600, color: n >= 1.5 ? GOLD : (n > 0 ? "inherit" : MUTED) }}>{n}</span>); } },
              ]}
            />
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 8, paddingTop: 6, borderTop: `1px solid ${BORDER}` }}>
              <span style={{ fontWeight: 600 }}>总分 {data.total} / 10</span>
              <span style={{ color: data.levelColor, fontWeight: 700 }}>{data.level}</span>
            </div>
            <div style={{ color: MUTED, fontSize: 12, marginTop: 6, lineHeight: 1.7 }}>
              显赫由两光位置、福点、护卫、盘主、四显赫点综合判定：总分 ≥8 显赫 / 6-7 显著 / 3-5 平凡 / &lt;3 暗晦。
              {data.note ? <div style={{ color: GOLD, marginTop: 2 }}>{data.note}</div> : null}
            </div>
            {pred && pred.ok ? (
              <div style={{ marginTop: 8, paddingTop: 6, borderTop: `1px solid ${BORDER}`, fontSize: 12.5, lineHeight: 1.8 }}>
                <div>
                  <span style={{ color: MUTED }}>主宰光体　</span>
                  {astroSymbol(pred.winner)}（日 {pred.sunScore} 分 / 月 {pred.moonScore} 分）
                  <span style={{ color: MUTED, marginLeft: 8 }}>主宰主星</span>　{pred.master ? astroSymbol(`${pred.master}`.charAt(0).toUpperCase() + `${pred.master}`.slice(1)) : "—"}
                  <span style={{ color: MUTED, marginLeft: 4 }}>（{pred.method === "bound" ? "界主派" : "庙主派"}）</span>
                </div>
              </div>
            ) : null}
            {raysOn && rays?.totals ? (
              <div style={{ marginTop: 6, fontSize: 12.5, lineHeight: 1.8 }}>
                <span style={{ color: MUTED }}>七射线分布　</span>
                {rays.totals.map((v: number, i: number) => `${i + 1}·${RAY_NAMES_CN[i]} ${v}`).join("／")}
                <span style={{ color: MUTED, marginLeft: 6 }}>(灵学体系推算)</span>
              </div>
            ) : null}
            {vulcan && vulcan.lon !== undefined ? (
              <div style={{ marginTop: 6, fontSize: 12.5, lineHeight: 1.8 }}>
                <span style={{ color: MUTED }}>祝融星　</span>
                {astroSymbol(vulcan.sign ?? "")} {Number(vulcan.signlon).toFixed(2)}°
                <span style={{ color: MUTED, marginLeft: 6 }}>(推算行星)</span>
              </div>
            ) : null}
          </div>
        )
      ) : null}
    </ClassicalBlock>
  );
}
