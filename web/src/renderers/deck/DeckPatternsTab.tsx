import { ZodiacGlyph } from "../astro/ZodiacGlyph";
import { getZodiacSign, ZODIAC_SIGNS } from "../astro/astroConstants";
import { Table as SharedTable } from "@/components/ui/table";
import { Button as ShadcnButton } from "@/components/ui/button";
import React, { createContext, useContext, useEffect, useState, useSyncExternalStore } from "react";
import { invokeUniversalBackendRpc } from "../../platform/tauriBridge";
import { fetchFailed, notFetched } from "../degradeCopy";
import { chartParamsForAnalysis } from "../../platform/mundane/nativeRequest";
import { ZH_NAMES, ZH_SYMBOLS, ZODIAC_NAMES, formatDegMin } from "./astroDeckConstants";
import { buildPatternOverview } from "../../ai/original/astro/astroPatternOverview";
import { useVoidClassical } from "../astroSettings/astroInfoDisplayStore";
import { CLASSICAL_GLOBALS_EVENT, classicalGlobalValue, fixedStarOrbParamsFor } from "../astroClassical/classicalChartGlobals.js";
import { astroSymbol } from "../astroClassical/AstroExtraCommon";

export interface DeckPatternsTabProps {
  elements: { 火: number; 土: number; 风: number; 水: number };
  modalities: { 基本: number; 固定: number; 变动: number };
  /**
   * 当前本命盘（本仓 calculateChartNative 结果或宿主 chart 外壳）。
   * 格局检测必须用真实起盘参数请求 astroextra/analysis；缺盘时显式未取数。
   */
  chartData?: any;
  referenceLayout?: boolean;
}

/** 引擎 detect_patterns 的 type → 中文名（仅用于展示，不改变引擎返回的 label/points）。 */
const PATTERN_CN: Record<string, string> = {
  grand_trine: "大三角",
  yod: "上帝之指（Yod）",
  t_square: "T 三角",
  grand_cross: "大十字",
  mystic_rectangle: "神秘矩形",
  kite: "风筝",
  cradle: "摇篮",
  grand_sextile: "大六角",
  stellium_sign: "同座星群",
  stellium_orb: "紧密星群",
};

interface PatternRow {
  type?: string;
  label?: string;
  points?: unknown[];
  apex?: string;
  tail?: string;
  sign?: string;
  span?: number;
}

const pointLabel = (id: unknown): string => ZH_NAMES[`${id}`] || `${id ?? "?"}`;

function patternTitle(pattern: PatternRow): string {
  const cn = pattern.type ? PATTERN_CN[pattern.type] : "";
  const raw = pattern.label || pattern.type || "未标注格局";
  return cn ? `${cn}（${raw}）` : raw;
}

// ── 展示小工具（沿用原版 AstroAnalysisLab 的字宽/行内样式口径）──────────────
const glyphStyle: React.CSSProperties = { display: "inline-block", minWidth: "1.3em", textAlign: "center" };
const mutedStyle: React.CSSProperties = { opacity: 0.7, marginLeft: 4 };
const dimStyle: React.CSSProperties = { opacity: 0.6 };
const wordStyle: React.CSSProperties = { margin: "0 4px" };
const bodyStyle: React.CSSProperties = { fontSize: 12.5, lineHeight: 2 };

const SIGN_KEYS = ZODIAC_SIGNS.map(sign => sign.id);

const ReferenceGlyphContext = createContext(false);

/** 星体/交点 glyph（未知回字面量）。 */
function Glyph({ id }: { id: unknown }) {
  const key = `${id}`;
  const reference = useContext(ReferenceGlyphContext);
  return <span style={glyphStyle} className="pat-glyph" role={reference ? "img" : undefined} aria-label={reference ? pointLabel(key) : undefined}>
    {reference ? <span aria-hidden="true">{astroSymbol(key)}</span> : (ZH_SYMBOLS[key] || key)}
  </span>;
}

/** 星座 glyph（用于古典格局的优势相位/凌驾括号，对齐原版 astroSymbol(sign)）。 */
function SignGlyph({ sign }: { sign: string }) {
  const entry = getZodiacSign(sign);
  if (!entry) return <span className="pat-sign-glyph" style={glyphStyle}>{sign}</span>;
  return <ZodiacGlyph sign={entry.id} style={glyphStyle} className="pat-sign-glyph"
    label={ZODIAC_NAMES[sign] || `${entry.zh}座`}/>;
}

function fmtNum(v: unknown, digits = 2): string {
  const n = Number(v);
  if (!Number.isFinite(n)) return `${v ?? ""}`;
  return String(Number(n.toFixed(digits)));
}
const signCn = (s?: string): string => (s ? ZODIAC_NAMES[s] || s : "");
const glyphCnOne = (id?: string): string =>
  ({ Sun: "日", Moon: "月", Mercury: "水", Venus: "金", Mars: "火", Jupiter: "木", Saturn: "土" } as Record<string, string>)[id || ""] || (id || "");

/** 阿拉伯点中文名（与原版 AstroAnalysisLab.js LOT_CN 同源）。 */
const LOT_CN: Record<string, string> = {
  "Pars Fortuna": "福点", "Pars Spirit": "精神点", "Pars Faith": "信仰点", "Pars Substance": "资财点",
  "Pars Wedding [Male]": "婚姻点(男)", "Pars Wedding [Female]": "婚姻点(女)", "Pars Sons": "子女点",
  "Pars Father": "父亲点", "Pars Mother": "母亲点", "Pars Brothers": "兄弟点", "Pars Diseases": "疾厄点",
  "Pars Death": "死亡点", "Pars Travel": "旅行点", "Pars Friends": "朋友点", "Pars Enemies": "仇敌点",
  "Pars Saturn": "土星点", "Pars Jupiter": "木星点", "Pars Mars": "火星点", "Pars Venus": "金星点",
  "Pars Mercury": "水星点", "Pars Horsemanship": "骑术点", "Pars Life": "生命点", "Pars Radix": "本源点",
  "Pars Basis": "根基点", "Pars Exaltation": "擢升点", "Pars Sons Valens": "儿子点",
  "Pars Daughters": "女儿点", "Pars Praxis": "事业点", "Pars Wedding Dorothean": "婚姻点(通式)",
  "Pars Eros": "爱欲点", "Pars Necessity": "必然点", "Pars Courage": "勇气点", "Pars Victory": "胜利点",
  "Pars Nemesis": "报应点",
};

/** 轻量三列表（替代原版 antd SmallTable，仅本页签内联样式）。 */
function MiniTable({ columns, rows }: {
  columns: Array<{ key: string; title: string; render?: (v: any, row: any) => React.ReactNode }>;
  rows: any[];
}) {
  return (
    
    <SharedTable density="compact" containerProps={{"className":"pat-mini-table-scroll","style":{ overflowX: "auto", maxWidth: "100%" }}} className="pat-mini-table" style={{width: "100%"}}>
      <thead>
        <tr>
          {columns.map((c) => (
            <th key={c.key} style={{textAlign: "left", opacity: 0.7, fontWeight: 600}}>{c.title}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, i) => (
          <tr key={i}>
            {columns.map((c) => (
              <td key={c.key} >
                {c.render ? c.render(row[c.key], row) : row[c.key]}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </SharedTable>
    
  );
}

/**
 * 取真实起盘参数：chartParamsForAnalysis 是原版 AstroExtraCommon.chartParams 的移动端等价
 * （见 platform/mundane/nativeRequest.ts），这里只合并「盘外壳 params」与「result.params」，
 * 不另造 date/time/zone/经纬度。
 */
function analysisParamsOf(chartData: any, voidClassical: boolean): Record<string, any> | null {
  if (!chartData || typeof chartData !== "object") return null;
  const source = chartData.result && chartData.result.chart ? chartData.result : chartData;
  const merged = {
    ...(source || {}),
    params: { ...(chartData.params || {}), ...((source && source.params) || {}) },
  };
  const raw = (merged.params || {}) as Record<string, any>;
  const params = chartParamsForAnalysis(merged, {
    zone: raw.zone,
    lat: raw.lat ?? raw.latitude,
    lon: raw.lon ?? raw.longitude,
  });
  return params ? { ...params, ...fixedStarOrbParamsFor(raw), voidClassical } : null;
}

function subscribeClassical(update: () => void) {
  window.addEventListener(CLASSICAL_GLOBALS_EVENT, update);
  window.addEventListener("storage", update);
  return () => { window.removeEventListener(CLASSICAL_GLOBALS_EVENT, update); window.removeEventListener("storage", update); };
}
function fixedStarSnapshot() {
  return `${classicalGlobalValue("fixedStarOrb")}|${classicalGlobalValue("fixedStarOrbMode")}`;
}

/** 解包 {ResultCode, Result}；非 0 错误码显式抛错（不把错误信封当 patterns）。 */
function analysisResultOf(response: unknown): any {
  const envelope = response as { ResultCode?: unknown; Result?: unknown } | null;
  if (envelope && typeof envelope === "object" && "Result" in envelope) {
    const code = Number(envelope.ResultCode);
    if (Number.isFinite(code) && code !== 0) {
      throw new Error(`astroextra/analysis 返回错误码 ${code}`);
    }
    return envelope.Result;
  }
  return response;
}

/** 读「仅按本垣擢升计算互容接纳」设置（原版 getOnlyRulerExaltReceptionEnabled 同口径）。 */
function onlyRulExaltEnabled(): boolean {
  try {
    if (typeof window === "undefined" || !window.localStorage) return false;
    const raw = window.localStorage.getItem("globalSetup");
    if (!raw) return false;
    const setup = JSON.parse(raw);
    return !!(setup && (setup.showOnlyRulExaltReception === 1 || setup.showOnlyRulExaltReception === true));
  } catch {
    return false;
  }
}

// ── 原版 renderClassicalPatterns：护卫 / 优势相位（凌驾 右旋三分四分六分）/ 度数围攻 ──
const OVR_LABEL: Record<string, string> = { trine: "三分压制", square: "四分压制", sextile: "六分压制" };

function ClassicalPatternsSection({ cp }: { cp: any }) {
  const c = cp || {};
  const dory: any[] = c.doryphory || [];
  const over: any[] = c.overcoming || [];
  const bes: any[] = c.besieging || [];
  const has = dory.length || over.length || bes.length;
  const sub = (title: string, items: any[], fn: (d: any, i: number) => React.ReactNode) =>
    items.length ? (
      <div style={{ marginBottom: 6 }}>
        <strong>{title}</strong>
        {items.map((d, i) => (
          <div key={`${title}-${i}`} style={{ lineHeight: 1.9 }}>{fn(d, i)}</div>
        ))}
      </div>
    ) : null;
  return (
    <div className="pattern-eval-card">
      <h5>✦ 古典格局</h5>
      {!has ? <p>未检出古典格局。</p> : (
        <div style={{ fontSize: 12.5 }}>
          {sub("护卫", dory, (d) => (
            <span><Glyph id={d.planet} /><span style={wordStyle}>护卫</span><Glyph id={d.light} /><span style={mutedStyle}>光前 {fmtNum(Math.abs(d.elong))}°</span></span>
          ))}
          {sub("优势相位", over, (d) => (
            <span>
              <Glyph id={d.over} />{d.overSign ? <span style={{ opacity: 0.7 }}>（<SignGlyph sign={d.overSign} />）</span> : null}
              <span style={wordStyle}>凌驾</span>
              <Glyph id={d.under} />{d.underSign ? <span style={{ opacity: 0.7 }}>（<SignGlyph sign={d.underSign} />）</span> : null}
              <span style={mutedStyle}>{OVR_LABEL[d.aspect] || d.aspect}</span>
            </span>
          ))}
          {sub("度数围攻", bes, (d) => (
            <span>
              <Glyph id={d.planet} /><span style={wordStyle}>被</span><Glyph id={d.left} /><Glyph id={d.right} />
              <span style={wordStyle}>度数围攻</span><span style={mutedStyle}>±{fmtNum(Math.max(d.leftOrb, d.rightOrb))}°</span>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

// ── 原版 renderPatternOverview：大势格局·龙脉 / 皇室伴寝·东升西没 / 吉凶格局 / 心性智识·月水 ──
function PatternOverviewCards({ data }: { data: any }) {
  if (!data || data.empty) return null;
  const cards: React.ReactNode[] = [];
  const title = (t: string) => <h5>{t}</h5>;

  // 1) 大势格局 · 龙脉（龙截龙拥 + 孤月独明 + 先验权力）
  const d = data.dragon || {};
  const lm = data.loneMoon || {};
  const ap = data.apriori || {};
  cards.push(
    <div className="pattern-eval-card" key="pat-dashi">
      {title("✦ 大势格局 · 龙脉")}
      <div style={bodyStyle}>
        <div>龙脉：{d.has ? (
          d.kind === "龙拥" ? <span>龙拥<span style={mutedStyle}>{d.note || "七星聚一侧"}</span></span>
            : d.pair ? <span>龙截 {d.pair.map((x: string, i: number) => <Glyph key={i} id={x} />)}<span style={mutedStyle}>两星联结</span></span>
              : <span>龙截 <Glyph id={d.lone} /><span style={mutedStyle}>{signCn(d.loneSign)}{d.loneHouse ? `·${d.loneHouse}宫` : ""}{(d.loneRules && d.loneRules.length) ? `·主${d.loneRules.join("/")}宫` : ""}</span></span>
        ) : <span style={dimStyle}>无龙截/龙拥{d.reason ? <span style={mutedStyle}>{d.reason}</span> : null}</span>}</div>
        <div>孤月独明：{lm.has ? <span><Glyph id="Moon" /><span style={mutedStyle}>夜生·唯月在地平上</span></span> : <span style={dimStyle}>否{lm.reason ? <span style={mutedStyle}>{lm.reason}</span> : (lm.aboveCount !== undefined ? <span style={mutedStyle}>地平上{lm.aboveCount}星</span> : null)}</span>}</div>
        <div>先验权力：{ap.has ? <span>{ap.links.map((lk: any, i: number) => (
          <span key={i} style={{ marginRight: 10 }}><Glyph id={lk.a} /><span style={{ opacity: 0.7, margin: "0 2px" }}>{lk.kind}</span><Glyph id={lk.b} /><span style={mutedStyle}>{lk.which}联结</span></span>
        ))}{ap.eightKill ? <span style={{ color: "var(--horosa-gold)" }}>夜生·八杀朝天大贵</span> : <span style={mutedStyle}>昼生·非八杀朝天</span>}</span> : <span style={dimStyle}>无<span style={mutedStyle}>8·12 或 8·1 之联结</span></span>}</div>
      </div>
    </div>
  );

  // 2) 皇室伴寝 · 东升西没
  const v = data.vocation || {};
  const compLine = (label: string, comp: any) => comp ? (
    <div>
      <span style={{ opacity: 0.8 }}>{label}</span>
      <span style={{ marginLeft: 6 }}>东升 {comp.oriental.length ? comp.oriental.map((x: string, i: number) => <Glyph key={i} id={x} />) : <span style={dimStyle}>无</span>}</span>
      <span style={{ marginLeft: 10 }}>西没 {comp.occidental.length ? comp.occidental.map((x: string, i: number) => (
        <span key={i} style={{ fontWeight: x === comp.firstOccidental ? 700 : 400 }}><Glyph id={x} /></span>
      )) : <span style={dimStyle}>无</span>}</span>
    </div>
  ) : null;
  cards.push(
    <div className="pattern-eval-card" key="pat-banqin">
      {title("✦ 皇室伴寝 · 东升西没")}
      <div style={bodyStyle}>
        {compLine("月(后)", v.moon)}
        {compLine("日(皇)", v.sun)}
        {v.career ? <div>职业(月第一西没)：<Glyph id={v.career.id} /><span style={mutedStyle}>{signCn(v.career.sign)}{v.career.house ? `·${v.career.house}宫` : ""}{v.career.flags && v.career.flags.length ? `·${v.career.flags.join("")}` : ""}</span></div> : null}
        {v.style ? <div>行事(日第一西没)：<Glyph id={v.style.id} /><span style={mutedStyle}>{signCn(v.style.sign)}{v.style.house ? `·${v.style.house}宫` : ""}</span></div> : null}
      </div>
    </div>
  );

  // 3) 吉凶格局（强吉木·照耀 + 后天凶星 + 先验吉凶）
  const j = data.jupiter || {};
  const af: string[] = data.afflictedRulers || [];
  cards.push(
    <div className="pattern-eval-card" key="pat-jixiong">
      {title("✦ 吉凶格局")}
      <div style={bodyStyle}>
        {j.present ? <div>强吉木星：<Glyph id="Jupiter" /><span style={mutedStyle}>{j.strong ? "强吉" : "非强吉"}·{signCn(j.sign)}{j.dign ? `·${j.dign}` : ""}{(j.ruleHouses && j.ruleHouses.length) ? `·主${j.ruleHouses.join("/")}宫` : ""}</span> 照耀{j.litCount}星 {j.lit.map((x: string, i: number) => <Glyph key={i} id={x} />)}</div> : null}
        <div>后天凶星：{af.length ? af.map((x, i) => <Glyph key={i} id={x} />) : <span style={dimStyle}>无</span>}<span style={mutedStyle}>主6/8/12宫者</span></div>
        <div style={{ opacity: 0.7 }}>先验：凶 <Glyph id="Mars" /><Glyph id="Saturn" />　吉 <Glyph id="Venus" /><Glyph id="Jupiter" /></div>
      </div>
    </div>
  );

  // 4) 心性智识 · 月水
  const mm = data.moonMercury || {};
  const mmLine = (label: string, o: any) => o ? (
    <div><span style={{ opacity: 0.8 }}>{label}</span> <Glyph id={o.id} /><span style={mutedStyle}>{signCn(o.sign)}{o.modality ? `·${o.modality}` : ""}{o.ruler ? `·主${glyphCnOne(o.ruler)}${o.rulerDign || ""}` : ""}{o.flags && o.flags.length ? `·${o.flags.join("")}` : ""}</span></div>
  ) : null;
  cards.push(
    <div className="pattern-eval-card" key="pat-xinzhi">
      {title("✦ 心性智识 · 月水")}
      <div style={bodyStyle}>
        {mmLine("生性(月)", mm.moon)}
        {mmLine("智识(水)", mm.mercury)}
      </div>
    </div>
  );
  return <>{cards}</>;
}

// ── 原版 renderAspectDynamics：相位动态 (传光/聚光/空亡/阻止/挫败/收回/不合意/交点弯曲) ──
function AspectDynamicsSection({ ad }: { ad: any }) {
  const a = ad || {};
  const translation: any[] = a.translation || [];
  const collection: any[] = a.collection || [];
  const aversion: any[] = a.aversion || [];
  const bending: any[] = a.bending || [];
  const voidList: any[] = a.void || [];
  const prohibition: any[] = a.prohibition || [];
  const frustration: any[] = a.frustration || [];
  const refranation: any[] = a.refranation || [];
  const has = translation.length || collection.length || aversion.length || bending.length
    || voidList.length || prohibition.length || frustration.length || refranation.length;
  const sub = (title: string, items: any[], fn: (d: any, i: number) => React.ReactNode) =>
    items.length ? (
      <div style={{ marginBottom: 6 }}>
        <strong>{title}</strong>
        {items.map((d, i) => <div key={`${title}-${i}`} style={{ lineHeight: 1.9 }}>{fn(d, i)}</div>)}
      </div>
    ) : null;
  const muted = (txt: React.ReactNode) => (txt ? <span style={{ opacity: 0.65, fontSize: 11, marginLeft: 4 }}>{txt}</span> : null);
  return (
    <div className="pattern-eval-card">
      <h5>✦ 相位动态 Aspect Dynamics</h5>
      {!has ? <p>未检出传光/聚光/不合意/弯曲/空亡/阻止/挫败/收回。</p> : (
        <div style={{ fontSize: 12.5 }}>
          {sub("传光 Translation", translation, (d) => <span><Glyph id={d.mover} /> 自 <Glyph id={d.from} /> 传光予 <Glyph id={d.to} /></span>)}
          {sub("聚光 Collection", collection, (d) => <span><Glyph id={d.collector} /> 聚 <Glyph id={d.p1} /> <Glyph id={d.p2} /> 之光</span>)}
          {sub("空亡 Void", voidList, (d) => <span><Glyph id={d.planet} /> 离座前不再成精确相位{muted(`${d.mode === "classical" ? "古典义" : "本座义"}·窗口 ${fmtNum(d.window, 1)}°`)}</span>)}
          {sub("阻止 Prohibition", prohibition, (d) => <span><Glyph id={d.blocker} /> 抢先入相 <Glyph id={d.to} />，截断 <Glyph id={d.between} />{muted(`剩 ${fmtNum(d.rBlocker, 1)}° < ${fmtNum(d.rOriginal, 1)}°`)}</span>)}
          {sub("挫败 Frustration", frustration, (d) => <span><Glyph id={d.frustrated} /> 入相 <Glyph id={d.via} />，然 <Glyph id={d.via} /> 先成 <Glyph id={d.to} /> 而移情{muted(`剩 ${fmtNum(d.rDefect, 1)}° < ${fmtNum(d.rOriginal, 1)}°`)}</span>)}
          {sub("收回 Refranation", refranation, (d) => <span><Glyph id={d.planet} /> 入相 <Glyph id={d.to} /> 中途留停而撤离{muted(`剩 ${fmtNum(d.r, 1)}°`)}</span>)}
          {sub("不合意 Aversion", aversion, (d) => <span><Glyph id={d.a} /> 与 <Glyph id={d.b} /> 不合意（无相）</span>)}
          {sub("交点弯曲 Bending", bending, (d) => <span><Glyph id={d.planet} /> 落{d.at}</span>)}
        </div>
      )}
    </div>
  );
}

// ── 原版 renderAccidentalDignity：偶然尊贵（每星加权得分 + 因子明细） ──
function AccidentalDignitySection({ rows }: { rows: any[] }) {
  const list: any[] = rows || [];
  return (
    <div className="pattern-eval-card">
      <h5>✦ 偶然尊贵 Accidental Dignity</h5>
      {list.length ? (
        <MiniTable
          rows={list}
          columns={[
            { key: "planet", title: "星体", render: (v) => <Glyph id={v} /> },
            { key: "score", title: "得分", render: (v) => `${v > 0 ? "+" : ""}${v}` },
            { key: "factors", title: "因子", render: (v) => (v || []).join("  ") },
          ]}
        />
      ) : <p>暂无</p>}
    </div>
  );
}

// ── 原版 renderDistribution：分布权重（元素 / 模式 / 半球） ──
function DistributionSection({ dist }: { dist: any }) {
  if (!dist) return null;
  const rows: Array<{ group: string; key: string; value: any }> = [];
  Object.keys(dist.elements || {}).forEach((k) => rows.push({ group: "元素", key: k, value: dist.elements[k] }));
  Object.keys(dist.modes || {}).forEach((k) => rows.push({ group: "模式", key: k, value: dist.modes[k] }));
  Object.keys(dist.hemispheres || {}).forEach((k) => rows.push({ group: "半球", key: k, value: dist.hemispheres[k] }));
  return (
    <div className="pattern-eval-card">
      <h5>✦ 分布权重</h5>
      <MiniTable
        rows={rows}
        columns={[
          { key: "group", title: "分类" },
          { key: "key", title: "项目" },
          { key: "value", title: "数量" },
        ]}
      />
    </div>
  );
}

// ── 原版 renderAlmutem：Almuten 与古典得分 ──
function AlmutemSection({ almutem }: { almutem: any }) {
  if (!almutem) return null;
  const totals = Object.keys(almutem.totals || {}).map((k) => ({ planet: k, score: almutem.totals[k] })).sort((a, b) => b.score - a.score);
  return (
    <div className="pattern-eval-card">
      <h5>✦ Almuten 与古典得分</h5>
      <div style={{ marginBottom: 8, fontSize: 12.5 }}>总主：<Glyph id={almutem.winner} /></div>
      <MiniTable
        rows={totals}
        columns={[
          { key: "planet", title: "星体", render: (v) => <Glyph id={v} /> },
          { key: "score", title: "分数" },
        ]}
      />
    </div>
  );
}

// ── 原版 renderTopicAlmuten：逐题主星 ──
function TopicAlmutenSection({ rows }: { rows: any[] }) {
  const list: any[] = rows || [];
  return (
    <div className="pattern-eval-card">
      <h5>✦ 逐题主星 Topical Almuten</h5>
      {list.length ? (
        <MiniTable
          rows={list}
          columns={[
            { key: "topic", title: "题" },
            { key: "house", title: "宫", render: (v) => `${v}宫` },
            { key: "significator", title: "自然象征", render: (v) => <Glyph id={v} /> },
            { key: "almuten", title: "主星", render: (v) => (v ? <Glyph id={v} /> : "—") },
          ]}
        />
      ) : <p>暂无</p>}
    </div>
  );
}

// ── 原版 renderPlanetaryHours：行星时（昼弧/夜弧各 12 不等时） ──
function PlanetaryHoursSection({ ph }: { ph: any }) {
  if (!ph || !Array.isArray(ph.hours) || !ph.hours.length) {
    return (
      <div className="pattern-eval-card">
        <h5>✦ 行星时 Planetary Hours</h5>
        <p>该地无升降(极区)或星历不可用。</p>
      </div>
    );
  }
  const rows: any[] = ph.hours;
  const hourModeLabel = ({ sunrise: "日出起等长", unequal: "昼夜不等时", equal24: "廿四时等分" } as Record<string, string>)[ph.hourMode] || "";
  const dayRows = rows.filter((h) => h.diurnal);
  const nightRows = rows.filter((h) => !h.diurnal);
  const single = ph.hourMode === "equal24";
  const col = (arc: any[], title: string) => (
    <div>
      <div style={{ fontSize: 11, opacity: 0.6, marginBottom: 3 }}>{title}</div>
      {arc.map((h, i) => (
        <div key={h.index} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "1px 6px", borderRadius: 4, background: h.current ? "var(--xy-accent-soft)" : "transparent", fontWeight: h.current ? 600 : 400 }}>
          <span><span style={{ opacity: 0.5, fontSize: 11, marginRight: 4 }}>{single ? h.index - 1 : i + 1}</span><Glyph id={h.ruler} /></span>
          <span style={{ opacity: 0.7, fontSize: 11 }}>{`${h.start}`.slice(0, 5)}</span>
        </div>
      ))}
    </div>
  );
  return (
    <div className="pattern-eval-card">
      <h5>✦ 行星时 Planetary Hours{hourModeLabel ? `（${hourModeLabel}）` : ""}</h5>
      <div style={{ marginBottom: 6, opacity: 0.85, fontSize: 12 }}>
        值日星 <Glyph id={ph.dayRuler} />　日出 {ph.sunrise && `${ph.sunrise}`.slice(0, 5)}　日落 {ph.sunset && `${ph.sunset}`.slice(0, 5)}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0 16px" }}>
        {single ? (
          <>{col(rows.slice(0, 12), "0-11 时")}{col(rows.slice(12, 24), "12-23 时")}</>
        ) : (
          <>{col(dayRows, "昼时")}{col(nightRows, "夜时")}</>
        )}
      </div>
    </div>
  );
}

// ── 原版 renderEgyptian：埃及历法（天狼偕日升 + 上升十分宫） ──
function EgyptianSection({ eg }: { eg: any }) {
  const e = eg || {};
  if (!e.siriusRising && !e.decanIndex) return null;
  return (
    <div className="pattern-eval-card">
      <h5>✦ 埃及历法 Egyptian Calendar</h5>
      <div style={{ lineHeight: 1.95, fontSize: 12.5 }}>
        <div>天狼偕日升 <span style={{ opacity: 0.6, fontSize: 11 }}>埃及岁首</span>：{e.siriusRising || "—"}{e.siriusYear ? <span style={{ opacity: 0.6, fontSize: 11, marginLeft: 4 }}>（{e.siriusYear}）</span> : null}</div>
        {e.decanIndex ? <div>上升十分宫：第 {e.decanIndex} 旬 · <SignGlyph sign={e.decanSign} /> · 主 <Glyph id={e.decanRuler} /><span style={{ opacity: 0.6, fontSize: 11, marginLeft: 6 }}>夜时主十分宫</span></div> : null}
      </div>
    </div>
  );
}

// ── 原版 renderTemperament：气质评估 ──
function TemperamentSection({ temp }: { temp: any }) {
  if (!temp) return null;
  const rows: Array<{ group: string; key: string; value: any }> = [];
  Object.keys(temp.temperaments || {}).forEach((k) => rows.push({ group: "气质", key: k, value: temp.temperaments[k] }));
  Object.keys(temp.qualities || {}).forEach((k) => rows.push({ group: "性质", key: k, value: temp.qualities[k] }));
  return (
    <div className="pattern-eval-card">
      <h5>✦ 气质评估</h5>
      <MiniTable
        rows={rows}
        columns={[
          { key: "group", title: "分类" },
          { key: "key", title: "项目" },
          { key: "value", title: "分数" },
        ]}
      />
    </div>
  );
}

/** 阿拉伯点位置：优先 sign/signlon，缺则用绝对黄经折算（不造度数）。 */
function lotDegree(row: any): string {
  let sign = row.sign;
  let signlon = row.signlon;
  if ((signlon == null || sign == null) && typeof row.lon === "number") {
    const L = ((row.lon % 360) + 360) % 360;
    const idx = Math.floor(L / 30);
    sign = SIGN_KEYS[idx];
    signlon = L - idx * 30;
  }
  if (signlon == null) return sign ? signCn(sign) : "—";
  return `${signCn(sign)} ${formatDegMin(signlon)}`.trim();
}

// ── 原版 renderLots：阿拉伯点 Arabic Lots（N） ──
function LotsSection({ lots }: { lots: any[] }) {
  const list: any[] = lots || [];
  return (
    <div className="pattern-eval-card">
      <h5>✦ 阿拉伯点 Arabic Lots（{list.length}）</h5>
      <MiniTable
        rows={list.slice(0, 120)}
        columns={[
          { key: "label", title: "点", render: (v) => <span>{LOT_CN[v] || v}<span style={{ opacity: 0.55, fontSize: 11, marginLeft: 6 }}>{`${v}`.replace("Pars ", "")}</span></span> },
          { key: "category", title: "题", render: (v) => v || "其它" },
          { key: "position", title: "位置", render: (_v, row) => lotDegree(row) },
        ]}
      />
    </div>
  );
}

// ── 原版 renderFixedStars：恒星触发（中文名 + 王者/比尼属性） ──
function FixedStarsSection({ hits }: { hits: any[] }) {
  const list: any[] = hits || [];
  const posOf = (row: any) => (row.sign && row.signlon != null ? `${signCn(row.sign)} ${formatDegMin(row.signlon)}` : row.sign ? signCn(row.sign) : "—");
  return (
    <div className="pattern-eval-card">
      <h5>✦ 恒星触发</h5>
      <MiniTable
        rows={list.slice(0, 80)}
        columns={[
          { key: "star", title: "恒星", render: (v, row) => <span>{row.cn || v}<span style={{ opacity: 0.5, fontSize: 11, marginLeft: 6 }}>{v}</span></span> },
          { key: "attr", title: "属性", render: (_v, row) => {
            if (row.royal) return <span style={{ color: "var(--horosa-gold)" }}>{`王·${row.royal} ${row.nature}`}</span>;
            if (row.behenian) return <span style={{ color: "var(--horosa-jade)" }}>{`比尼 ${row.nature}`}</span>;
            return "—";
          } },
          { key: "point", title: "触发点", render: (v) => <Glyph id={v} /> },
          { key: "sign", title: "位置", render: (_v, row) => posOf(row) },
          { key: "orb", title: "容许度", render: (v) => (v != null ? `${fmtNum(v)}°` : "—") },
        ]}
      />
    </div>
  );
}

// ── 原版 renderBabylonian：参照星定位（每七政最近亮参照星 + 黄经距） ──
function BabylonianSection({ rows }: { rows: any[] }) {
  const list: any[] = rows || [];
  if (!list.length) return null;
  return (
    <div className="pattern-eval-card">
      <h5>✦ 参照星定位 Reference Stars</h5>
      <MiniTable
        rows={list}
        columns={[
          { key: "planet", title: "行星", render: (v) => <Glyph id={v} /> },
          { key: "cn", title: "参照星", render: (v, row) => <span>{v || row.star}<span style={{ opacity: 0.5, fontSize: 11, marginLeft: 4 }}>{row.star}</span></span> },
          { key: "dist", title: "黄经距", render: (v, row) => <span>{fmtNum(v)}°{row.conj ? <span style={{ color: "var(--horosa-gold)", marginLeft: 4 }}>合</span> : null}</span> },
          { key: "cubits", title: "楔文读法", render: (v, row) => (row.latDir === undefined ? null : <span style={{ fontSize: 11.5 }}>{row.latDir}{row.lonDir} {v} 肘 {row.fingers} 指</span>) },
        ]}
      />
    </div>
  );
}

/**
 * 格局页签（原版 TabPane tab="格局" → <AstroAnalysisLab/> 全量分析）。
 *
 * 数据源两路，均为真实原生结果，绝不本地近似：
 *   1) `astroextra/analysis`（analyze_chart 全量：相位格局 / 古典格局 / 分布权重 / Almuten /
 *      逐题主星 / 行星时 / 埃及历 / 气质 / 阿拉伯点 / 恒星触发 / 参照星定位 / 相位动态 / 偶然尊贵）；
 *   2) 本仓逐字移植的 `buildPatternOverview`（大势格局·龙脉 / 皇室伴寝·东升西没 / 吉凶格局 / 心性智识·月水）。
 *
 * 铁律：只渲染引擎实际返回的数据；无盘参数、服务失败、返回缺 patterns 段一律显式「未取数」，
 * 显式缺字段的区块如实留空，绝不补造格局、也绝不保留固定泛述评估。
 */
const ELEMENT_COLOR = {
  火: ZODIAC_SIGNS[0].color, 土: ZODIAC_SIGNS[1].color, 风: ZODIAC_SIGNS[2].color, 水: ZODIAC_SIGNS[3].color,
};

function Distribution({ counts, total, colors }: { counts: Record<string, number>; total: number; colors?: Record<string, string> }) {
  return <>
    <div className="astro-deck-distribution">
      {Object.entries(counts).map(([label, count]) => (
        <div className="astro-deck-distribution-cell" key={label}>
          <span>{label} <strong>{count}</strong></span>
          <span className="astro-deck-distribution-track" aria-hidden="true">
            <span style={{
              inlineSize: `${count / total * 100}%`,
              backgroundColor: colors?.[label],
            }} />
          </span>
        </div>
      ))}
    </div>
    <p className="astro-deck-distribution-total">共 {total} 颗已计入星体</p>
  </>;
}

export function DeckPatternsTab({ elements, modalities, chartData, referenceLayout = false }: DeckPatternsTabProps) {
  const voidClassical = useVoidClassical();
  const fixedStarSettings = useSyncExternalStore(subscribeClassical, fixedStarSnapshot, () => "1|flat");
  const planetTotal = elements.火 + elements.土 + elements.风 + elements.水;
  const [patterns, setPatterns] = useState<PatternRow[] | null>(null);
  const [analysis, setAnalysis] = useState<any>(null);
  const [error, setError] = useState("");
  // 缺盘参数＝本版没数据（未取数），RPC 失败＝取数失败；两者前缀必须不同（E4a 第二批）。
  const [degrade, setDegrade] = useState<"missing" | "failed">("failed");
  const [loading, setLoading] = useState(false);
  const [retryRevision, setRetryRevision] = useState(0);

  useEffect(() => {
    const params = analysisParamsOf(chartData, voidClassical);
    if (!params) {
      setPatterns(null);
      setAnalysis(null);
      setError("缺当前盘真实起盘参数（日期/时间/时区/经纬度），不发起格局检测。");
      setDegrade("missing");
      setLoading(false);
      return undefined;
    }
    let gone = false;
    setPatterns(null);
    setAnalysis(null);
    setError("");
    setLoading(true);
    // 网页经 /api/v1/predict/native（astroextra/analysis 白名单），桌面经 universal_backend_rpc；
    // 两端同一 Rust analyze_chart 引擎。
    invokeUniversalBackendRpc<any>("astroextra/analysis", params)
      .then((response) => {
        const result = analysisResultOf(response);
        const rows = result && (result as any).patterns;
        if (!Array.isArray(rows)) {
          throw new Error("返回结果不含 patterns 段");
        }
        if (!gone) { setPatterns(rows as PatternRow[]); setAnalysis(result); }
      })
      .catch((err) => {
        if (!gone) { setDegrade("failed"); setError(err instanceof Error ? err.message : String(err)); }
      })
      .finally(() => {
        if (!gone) setLoading(false);
      });
    return () => {
      gone = true;
    };
  }, [chartData, voidClassical, fixedStarSettings, retryRevision]);

  // 格局补全四卡（大势格局·龙脉 / 皇室伴寝·东升西没 / 吉凶格局 / 心性智识·月水）：
  // 复用本仓逐字移植的 buildPatternOverview 单一真值（与信息 tab 口径一致），失败/空盘如实不渲染。
  let overview: any = null;
  const resultObj: any = chartData?.result || {};
  if (resultObj && resultObj.chart) {
    try {
      const ov = buildPatternOverview(resultObj.chart, resultObj, { onlyRulExalt: onlyRulExaltEnabled() });
      overview = ov && !ov.empty ? ov : null;
    } catch {
      overview = null;
    }
  }

  return (
    <ReferenceGlyphContext.Provider value={referenceLayout}>
    <div className="deck-tab-content deck-patterns-pane">
      {!referenceLayout && <div className="deck-section-header">
        <span className="eyebrow">CHART GEOMETRY & PATTERNS</span>
        <h4>格局分析</h4>
      </div>}
      <div className="pattern-cards">
        {!referenceLayout && <>
        <div className="pattern-eval-card">
          <h5>元素分布</h5>
          {planetTotal > 0 ? (
            <Distribution counts={elements} total={planetTotal} colors={ELEMENT_COLOR} />
          ) : (
            <p>无已计入星体，无法统计元素分布</p>
          )}
        </div>
        <div className="pattern-eval-card">
          <h5>三形态分布</h5>
          {planetTotal > 0 ? (
            <Distribution counts={modalities} total={planetTotal} />
          ) : (
            <p>无已计入星体，无法统计三形态分布</p>
          )}
        </div>

        </>}

        {/* 相位格局（原生 analyze_chart · detect_patterns：大三角 / T 三角 / 大十字 / 同座星群…） */}
        <div className="pattern-eval-card" data-pattern-source="astroextra/analysis">
          <h5>{referenceLayout ? "相位格局" : "✦ 相位格局（原生 analyze_chart · patterns）"}</h5>
          {loading ? <p role="status">{referenceLayout ? "正在加载格局…" : "正在请求真实格局检测…"}</p> : null}
          {!loading && error ? (
            <p role="alert">{degrade === "missing" ? notFetched(error) : fetchFailed(error)}{referenceLayout && degrade === "failed" && <> <ShadcnButton unstyled type="button" onClick={() => setRetryRevision(value => value + 1)}>重试</ShadcnButton></>}</p>
          ) : null}
          {!loading && !error && patterns !== null && patterns.length === 0 ? (
            <p role="status">{referenceLayout ? "未检出主要格局。" : "未检出几何格局：引擎在真实盘面上返回 0 条（大三角 / T 三角 / 大十字等）。"}</p>
          ) : null}
          {!loading && !error && patterns !== null && patterns.length > 0 && referenceLayout ? (
            <ul className="pattern-reference-list" aria-label="相位格局">
              {patterns.map((pattern, index) => (
                <li key={`${pattern.type || "pattern"}-${index}`} data-pattern-type={pattern.type || ""}>
                  <strong>{pattern.label || pattern.type || "未标注格局"}</strong>
                  {Array.isArray(pattern.points) && pattern.points.length > 0 && <div>
                    {pattern.points.map((point, pointIndex) => <React.Fragment key={pointIndex}>
                      {pointIndex > 0 && " / "}<Glyph id={point} />
                    </React.Fragment>)}
                  </div>}
                  {pattern.apex && <div>顶点：<Glyph id={pattern.apex} /></div>}
                  {pattern.sign && <div>星座：<SignGlyph sign={pattern.sign} /></div>}
                  {pattern.span !== undefined && Number.isFinite(Number(pattern.span)) && <div>跨度：{Number(pattern.span).toFixed(2)}°</div>}
                </li>
              ))}
            </ul>
          ) : null}
          {!loading && !error && patterns !== null && patterns.length > 0 && !referenceLayout ? (
            <div>
              <p style={{ fontSize: 12 }}>
                引擎返回 {patterns.length} 条真实格局（原样展示，未增删、未改写）：
              </p>
              <ul aria-label="几何格局检测结果" style={{ margin: 0, paddingLeft: 18, fontSize: 12.5, lineHeight: 1.9 }}>
                {patterns.map((pattern, index) => (
                  <li key={`${pattern.type || "pattern"}-${index}`} data-pattern-type={pattern.type || ""}>
                    <strong>{patternTitle(pattern)}</strong>
                    {Array.isArray(pattern.points) && pattern.points.length > 0 ? (
                      <>
                        {"："}
                        {pattern.points.map(pointLabel).join("、")}
                      </>
                    ) : null}
                    {pattern.sign ? <> · 星座 {pattern.sign}</> : null}
                    {pattern.span !== undefined && Number.isFinite(Number(pattern.span))
                      ? <> · 跨度 {Number(pattern.span).toFixed(2)}°</>
                      : null}
                    {pattern.apex ? <> · 顶点 {pointLabel(pattern.apex)}</> : null}
                    {pattern.tail ? <> · 尾星 {pointLabel(pattern.tail)}</> : null}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>

        {/* ── 以下区块与原版 AstroAnalysisLab 同序同标签；analysis 未取到时不渲染，不补造 ── */}
        {analysis ? <ClassicalPatternsSection cp={analysis.classicalPatterns} /> : null}
        {overview ? <PatternOverviewCards data={overview} /> : null}
        {analysis ? <AspectDynamicsSection ad={analysis.aspectDynamics} /> : null}
        {analysis ? <AccidentalDignitySection rows={analysis.accidentalDignity} /> : null}
        {analysis ? <DistributionSection dist={analysis.distribution} /> : null}
        {analysis ? <AlmutemSection almutem={analysis.almutem} /> : null}
        {analysis ? <TopicAlmutenSection rows={analysis.topicAlmuten} /> : null}
        {analysis ? <PlanetaryHoursSection ph={analysis.planetaryHours} /> : null}
        {analysis ? <EgyptianSection eg={analysis.egyptianCalendar} /> : null}
        {analysis ? <TemperamentSection temp={analysis.temperament} /> : null}
        {analysis ? <LotsSection lots={analysis.extraLots} /> : null}
        {analysis ? <FixedStarsSection hits={analysis.fixedStarHits} /> : null}
        {analysis ? <BabylonianSection rows={analysis.babylonianStars} /> : null}
      </div>
    </div>
    </ReferenceGlyphContext.Provider>
  );
}

export default DeckPatternsTab;
