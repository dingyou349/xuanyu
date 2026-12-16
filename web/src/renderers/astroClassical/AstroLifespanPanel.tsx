import { Button as ShadcnButton } from "@/components/ui/button";
import { useState } from "react";
import { safeLocalStorageGet, safeLocalStorageSet } from "./safeStorage.js";
import buildFacts from "./chartFacts.js";
import { classicalGlobalValue } from "./classicalChartGlobals.js";
import { runLifespan } from "./lifespanEngine.js";
import { PLANETARY_YEARS } from "./lifespanData.js";
import { SIGNS } from "./signs.js";
import { chartIdOfKey } from "./chartUtils.js";
import { astroSymbol, fmtNum, SmallTable } from "./AstroExtraCommon";
import { BORDER, ClassicalBlock, type ClassicalChartObject, kvStyle, MUTED, subTitle } from "./classicalCommon";
import { GLOBAL_SETTINGS_EVENT } from "../../shell/globalSettings";

interface LifespanStateRow {
  planet: string;
  hayyiz?: string;
  sunState?: string;
  orient?: string;
  motion?: string;
  inSect?: boolean;
  house?: number;
}

interface LifespanCandidateRow {
  key: string;
  house?: number;
  aphetic?: boolean;
  rank?: number | null;
  reason?: string;
}

interface LifespanTimelineRow {
  _key: string;
  planet: string;
  aspect: number;
  aspectKind?: string;
  dangerSign: string;
  dangerLon: number;
  arc: number;
  age: number;
}

interface LifespanModifier {
  kind?: string;
  planet: string;
  aspect: string;
  delta: number;
}

interface LifespanAffliction {
  planet: string;
  aspect: string;
}

interface LifespanResult {
  isDiurnal?: boolean;
  birthType?: string;
  hyleg?: { key: string; sign: string; signlon: number | null; house?: number } | null;
  alcocoden?: {
    alcocoden?: string;
    viaDignity?: string;
    aspectToHyleg?: string;
    house?: number;
    angularity?: string;
    band?: string;
    baseYears?: number;
    modifiers?: LifespanModifier[];
    predictedYears?: number | null;
  } | null;
  rulers?: {
    epikratetor: string;
    oikodespotes?: string;
    kurios?: string;
    concordant?: boolean;
  } | null;
  candidates: LifespanCandidateRow[];
  states: { rows: LifespanStateRow[] };
  medical: {
    sixthSign?: string;
    sixthRuler?: string;
    hylegAfflictions?: LifespanAffliction[];
    bodyHyleg?: string[];
    note?: string;
  };
  timeline?: { rows?: Array<Omit<LifespanTimelineRow, "_key">>; note?: string };
}

/**
 * 古典寿命格局面板（components/astro/AstroLifespan.js 的面板移植）。
 * 链路：vendored chartFacts.buildFacts(本命 Result) → vendored lifespanEngine.runLifespan。
 * 生命主/寿主星/盘主体系/行星状态/医疗危机/向运时间轴全部来自真实本命盘（缺字段「未取数」，不补造）。
 * 取主法三档与全局古典档（domicileMasterMethod 等）经 vendored classicalChartGlobals 消费。
 */

const METHODS = [
  { value: "ptolemy", label: "托勒密", en: "Ptolemy", desc: "释放位限 10/1/11/7/9（权重降序）；地平下及 8/12 宫排除" },
  { value: "alcabitius", label: "阿尔卡比修斯", en: "Alcabitius", desc: "增 8 宫；7/8/9 宫须星座性别合宗派；上升前 5° 入命" },
  { value: "dorotheus", label: "多罗修斯", en: "Dorotheus", desc: "托勒密诸位 + 阴阳星座×象限双合；无寿主则降级顺移" },
];
const DIGNITY_CN: Record<string, string> = { domicile: "本垣", exaltation: "擢升", triplicity: "三分", term: "界", face: "十度" };
const BAND_CN: Record<string, string> = { greatest: "大限", mean: "中限", least: "小限" };
const HAYYIZ_CN: Record<string, string> = { Hayyiz: "得时得地", DemiHayyiz: "得时不得地", InWrongPos: "失位", None: "—" };
const SUNSTATE_CN: Record<string, string> = { cazimi: "日心", combust: "焦伤", under_beams: "日光束下" };
const ORIENT_CN: Record<string, string> = { oriental: "东出", occidental: "西入" };
const RAY_CN: Record<string, string> = { "0": "合（本体）", "90": "刑（四分凶光）", "180": "冲（对分凶光）" };
const RAYKIND_CN: Record<string, string> = { body: "本体", "dexter-square": "右四分", "sinister-square": "左四分", opposition: "对分" };
const YEARBAND_CN: Record<string, string> = { least: "小限", mean: "中限", greatest: "大限" };

const sym = (key: string) => astroSymbol(chartIdOfKey(key) || key);
const sn = (sign: string) => (sign && SIGNS[sign] ? SIGNS[sign].cn : sign || "-");
const degText = (signlon: unknown) => (signlon == null ? "-" : `${fmtNum(signlon, 1)}°`);
const houseText = (h: unknown) => (h ? `${String(h)}宫` : "-");
const posText = (sign: string, signlon: unknown) => `${sn(sign)} ${degText(signlon)}`;

export function AstroLifespanPanel({ value, parts: partsProp }: { value: ClassicalChartObject | null | undefined; parts?: string[] }) {
  const [method, setMethod] = useState<string>(() => safeLocalStorageGet("horosa.lifespan.method") || "ptolemy");
  const [timelineOpen, setTimelineOpen] = useState(false);
  /**
   * 分区渲染（对齐原版 `AstroLifespan.js:100-103` 的 `parts` 契约）：
   * 古典 tab 把「行星状态盘」单独挂在「状态」节（`parts={['status']}`），
   * 其余寿命卡挂在「寿命」节（`parts={['method','life','medical','timeline']}`）。
   * 缺省 = 全渲染（向后兼容）。
   */
  const parts = partsProp || ["method", "life", "status", "medical", "timeline"];
  const show = (key: string) => parts.indexOf(key) >= 0;

  if (!value || !value.chart) {
    return (
      <ClassicalBlock title={<span>寿命格局 <span style={{ fontSize: 11, fontWeight: 400, opacity: 0.6 }}>Length of Life</span></span>}>
        <div style={{ fontSize: 12, opacity: 0.72, padding: "4px 0" }}>暂无数据：请先完成本命排盘以推算生命主/寿主星链。</div>
      </ClassicalBlock>
    );
  }

  const p = value.params || {};
  const pick = (k: string) => (p[k] !== undefined && p[k] !== null && p[k] !== "" ? Number(p[k]) : Number(classicalGlobalValue(k)));
  const solarOrbOpts = { cazimiOrb: pick("cazimiOrb"), combustOrb: pick("combustOrb"), underBeamsOrb: pick("underBeamsOrb") };

  let res: LifespanResult | null = null;
  let facts: unknown = null;
  try {
    facts = buildFacts(value, solarOrbOpts);
    res = facts ? (runLifespan(facts, { method }) as LifespanResult | null) : null;
  } catch (e: unknown) {
    const errMsg = e instanceof Error ? e.message : String(e);
    return (
      <ClassicalBlock title="寿命格局 Length of Life">
        <div style={{ fontSize: 12, color: "var(--xy-danger)" }}>寿命格局计算出错：{errMsg}</div>
      </ClassicalBlock>
    );
  }
  if (!res) {
    return (
      <ClassicalBlock title="寿命格局 Length of Life">
        <div style={{ fontSize: 12, opacity: 0.72, padding: "4px 0" }}>暂无数据：缺少星体位置，无法解析本命盘。</div>
      </ClassicalBlock>
    );
  }

  const hy = res.hyleg;
  const alc = res.alcocoden;
  const activeMethod = METHODS.find((m) => m.value === method) || METHODS[0];
  const predicted = alc && alc.predictedYears != null ? alc.predictedYears : null;
  const tl = res.timeline || { rows: [], note: "" };
  const timelineRows: LifespanTimelineRow[] = (tl.rows || []).map((r, i) => ({ ...r, _key: `${r.planet}-${r.aspectKind}-${i}` }));
  const planetaryYearsMap = PLANETARY_YEARS as Record<string, { least: number; mean: number; greatest: number }>;
  const py = alc && alc.alcocoden ? planetaryYearsMap[alc.alcocoden] : null;

  const renderStatus = () => (
    <ClassicalBlock title={<span>行星状态盘 <span style={{ fontSize: 11, fontWeight: 400, opacity: 0.6 }}>Planetary Conditions</span></span>}>
      <SmallTable<LifespanStateRow>
        scrollX
        rowKey={(r) => r.planet}
        rows={res.states.rows}
        columns={[
          { key: "planet", title: "行星", render: (v) => sym(String(v ?? "")) },
          { key: "hayyiz", title: "得时", render: (v) => (HAYYIZ_CN[String(v ?? "")] || "—") },
          { key: "sunState", title: "日下", render: (v) => (SUNSTATE_CN[String(v ?? "")] || "—") },
          { key: "orient", title: "出没", render: (v) => (ORIENT_CN[String(v ?? "")] || "—") },
          { key: "motion", title: "行度", render: (v) => (v === "retro" ? "逆" : "顺") },
          { key: "inSect", title: "同区分", render: (v) => (v ? "✓" : "—") },
          { key: "house", title: "宫", render: (v) => houseText(v) },
        ]}
      />
    </ClassicalBlock>
  );
  // 只请求「行星状态盘」时（古典 tab 的「状态」节），只出这一张卡，不得把整块寿命面板再渲染一遍。
  if (!show("method") && !show("life") && !show("medical") && !show("timeline")) {
    return <div>{show("status") ? renderStatus() : null}</div>;
  }

  return (
    <div>
      {/* 作者选择 */}
      <ClassicalBlock title={<span>寿命格局 <span style={{ fontSize: 11, fontWeight: 400, opacity: 0.6 }}>Length of Life</span></span>}>
        <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <span style={{ fontSize: 12, opacity: 0.7 }}>取主法：</span>
          {METHODS.map((m) => (
            <ShadcnButton unstyled
              key={m.value}
              type="button"
              onClick={() => { setMethod(m.value); safeLocalStorageSet("horosa.lifespan.method", m.value); window.dispatchEvent(new Event(GLOBAL_SETTINGS_EVENT)); }}
              style={{
                cursor: "pointer", fontSize: 12, padding: "2px 10px", borderRadius: 6,
                border: `1px solid ${BORDER}`,
                background: method === m.value ? "var(--xy-accent)" : "transparent",
                color: method === m.value ? "var(--xy-accent-contrast)" : "inherit",
              }}
            >
              {m.label}<span style={{ fontSize: 10, opacity: 0.7, marginLeft: 4 }}>{m.en}</span>
            </ShadcnButton>
          ))}
          <span style={{ fontSize: 12, opacity: 0.7, marginLeft: "auto" }}>
            {res.isDiurnal ? "日生盘" : "夜生盘"} · {res.birthType === "conjunctional" ? "朔月型" : "望月型"}
          </span>
        </div>
        <div style={{ fontSize: 11, opacity: 0.65, marginTop: 7 }}>{activeMethod.label} {activeMethod.en}：{activeMethod.desc}</div>
      </ClassicalBlock>

      {/* 生命主候选 */}
      <ClassicalBlock title={<span>生命主（Hyleg<span style={{ fontWeight: 400, opacity: 0.65, fontSize: 12 }}> · {activeMethod.label}法</span>）{hy ? <span>　→　{sym(hy.key)} {posText(hy.sign, hy.signlon)}（{houseText(hy.house)}）</span> : "　→　未定"}</span>}>
        <SmallTable<LifespanCandidateRow>
          scrollX
          rowKey={(r) => r.key}
          rows={res.candidates}
          columns={[
            { key: "key", title: "候选点", render: (v) => sym(String(v ?? "")) },
            { key: "house", title: "宫位", render: (v) => houseText(v) },
            { key: "aphetic", title: "释放位", render: (v) => (v ? "✓" : "—") },
            { key: "rank", title: "权重", render: (v) => (v == null ? "-" : String(v)) },
            { key: "reason", title: "判定", render: (v) => <span style={{ opacity: 0.85 }}>{String(v ?? "")}</span> },
          ]}
        />
      </ClassicalBlock>

      {/* 寿主星与寿数 */}
      <ClassicalBlock title="寿主星（Alcocoden）与寿数">
        {alc && alc.alcocoden ? (
          <div style={kvStyle}>
            <span>寿主星：{sym(alc.alcocoden)}</span>
            <span>经由：{alc.viaDignity ? (DIGNITY_CN[alc.viaDignity] || alc.viaDignity) : "-"}</span>
            <span>与生命主：{alc.aspectToHyleg || "-"}</span>
            <span>宫位：{houseText(alc.house)}（{alc.angularity === "angular" ? "角宫" : alc.angularity === "succedent" ? "续宫" : "果宫"}）</span>
            <span>寿数档：{alc.band ? (BAND_CN[alc.band] || alc.band) : "-"}（基础 {alc.baseYears} 年）</span>
            {(alc.modifiers || []).map((m, i) => (
              <span key={i} style={{ color: m.kind === "malefic" ? "var(--xy-danger)" : (m.kind === "benefic" ? "var(--xy-success)" : "inherit") }}>
                {sym(m.planet)}{m.aspect}{m.delta > 0 ? "+" : ""}{m.delta}
              </span>
            ))}
            <span style={{ fontWeight: 700 }}>预测寿数 ≈ {alc.predictedYears} 年</span>
          </div>
        ) : (
          <div style={{ fontSize: 12, opacity: 0.7 }}>未能确定寿主星（生命主无具尊贵且相照之星）。</div>
        )}
      </ClassicalBlock>

      {/* 盘主体系 */}
      <ClassicalBlock title={<span>盘主体系 <span style={{ fontSize: 11, fontWeight: 400, opacity: 0.6 }}>Rulership System</span>（占控 / 家主 / 盘主）</span>}>
        {res.rulers ? (
          <div style={kvStyle}>
            <span>占控星 Epikratetor：{sym(res.rulers.epikratetor)}</span>
            <span>家主星 Oikodespotes（船主）：{res.rulers.oikodespotes ? sym(res.rulers.oikodespotes) : "-"}</span>
            <span>盘主星 Kurios（舵手）：{res.rulers.kurios ? sym(res.rulers.kurios) : "-"}</span>
            {res.rulers.concordant ? <span style={{ color: "var(--xy-success)" }}>家主=盘主，格局相合</span> : null}
          </div>
        ) : <span style={{ fontSize: 12, opacity: 0.7 }}>暂无数据。</span>}
      </ClassicalBlock>

      {/* 行星状态盘（原版把它挂在古典 tab 的「状态」节，见 parts 注释） */}
      {show("status") ? renderStatus() : null}

      {/* 医疗危机 */}
      <ClassicalBlock title={<span>医疗危机 <span style={{ fontSize: 11, fontWeight: 400, opacity: 0.6 }}>Medical Crisis</span>（佐勒医疗法）</span>}>
        <div style={kvStyle}>
          <span>第六宫：{res.medical.sixthSign ? sn(res.medical.sixthSign) : "-"}</span>
          <span>六宫主：{res.medical.sixthRuler ? sym(res.medical.sixthRuler) : "-"}</span>
          <span>生命主受克：{(res.medical.hylegAfflictions && res.medical.hylegAfflictions.length)
            ? res.medical.hylegAfflictions.map((a, i) => <span key={i} style={{ color: "var(--xy-danger)", marginRight: 6 }}>{sym(a.planet)}{a.aspect}</span>)
            : "无"}</span>
          {res.medical.bodyHyleg ? <span>生命主部位：{res.medical.bodyHyleg.join("、")}</span> : null}
        </div>
        <div style={{ fontSize: 11, opacity: 0.6, marginTop: 6 }}>{res.medical.note}</div>
      </ClassicalBlock>

      {/* 向运至杀星时间轴（默认折叠） */}
      <ClassicalBlock
        title={<span>向运至杀星 · 寿命时间轴 <span style={{ fontSize: 11, fontWeight: 400, opacity: 0.6 }}>Direction to Anareta</span></span>}
        onToggle={() => setTimelineOpen(!timelineOpen)}
        extra={<span style={{ color: MUTED, fontSize: 12 }}>{timelineOpen ? "收起 ▲" : "展开 ▼"}</span>}
      >
        {timelineOpen ? (
          !hy ? (
            <div style={{ fontSize: 12, opacity: 0.7, marginTop: 4 }}>数据不足，无法定释放星（缺当宗派发光体或上升），向运时间轴不可推算。</div>
          ) : (
            <div>
              <div style={{ ...kvStyle, marginBottom: 8 }}>
                <span style={{ fontWeight: 600 }}>释放星（Hyleg）：{sym(hy.key)} {posText(hy.sign, hy.signlon)}（{houseText(hy.house)}）</span>
                <span style={{ opacity: 0.7 }}>取法：{activeMethod.label}（{activeMethod.en}）法</span>
              </div>
              <div style={{ ...kvStyle, marginBottom: 4 }}>
                <span style={{ fontWeight: 600 }}>寿命主（Alcocoden）：{alc && alc.alcocoden ? sym(alc.alcocoden) : "未定"}</span>
                {py ? (
                  <span>
                    <span style={{ marginRight: 8 }}>小限 {py.least} 年</span>
                    <span style={{ marginRight: 8 }}>中限 {py.mean} 年</span>
                    <span style={{ marginRight: 8 }}>大限 {py.greatest} 年</span>
                    {alc && alc.band ? <span style={{ opacity: 0.7 }}>（本盘取 {YEARBAND_CN[alc.band] || alc.band}）</span> : null}
                  </span>
                ) : <span style={{ opacity: 0.7 }}>—（生命主无具尊贵且相照之星，行星年不可取）</span>}
                {predicted != null ? <span style={{ fontWeight: 700 }}>预测寿数 ≈ {predicted} 年</span> : null}
              </div>
              <div style={{ ...subTitle, margin: "10px 0 2px" }}>向运至杀星时间轴（升序）</div>
              {timelineRows.length ? (
                <SmallTable<LifespanTimelineRow>
                  scrollX
                  rowKey={(r) => r._key}
                  rows={timelineRows}
                  rowStyle={(r) => (predicted != null && r.age <= predicted ? { background: "color-mix(in srgb, var(--xy-danger) 12%, transparent)" } : undefined)}
                  columns={[
                    { key: "planet", title: "杀星", render: (v) => sym(String(v ?? "")) },
                    { key: "aspect", title: "相位", render: (v, r) => <span style={{ opacity: 0.9 }}>{RAY_CN[`${String(v)}`] || `${String(v)}°`}{r.aspectKind && RAYKIND_CN[r.aspectKind] && v !== 0 ? <span style={{ fontSize: 10, opacity: 0.55, marginLeft: 3 }}>{RAYKIND_CN[r.aspectKind]}</span> : null}</span> },
                    { key: "dangerSign", title: "危险度", render: (v, r) => `${sn(String(v ?? ""))} ${fmtNum(r.dangerLon % 30, 1)}°` },
                    { key: "arc", title: "向运弧", render: (v) => `${fmtNum(v, 1)}°` },
                    { key: "age", title: "对应岁数", render: (v, r) => (
                      <span style={{ fontWeight: 700, color: (predicted != null && Number(v) <= predicted) ? "var(--xy-danger)" : "inherit" }}>
                        {fmtNum(v, 1)} 岁{r.aspect === 0 ? <span style={{ fontSize: 10, opacity: 0.6, marginLeft: 3 }}>合</span> : null}
                      </span>
                    ) },
                  ]}
                />
              ) : (
                <div style={{ fontSize: 12, opacity: 0.7 }}>数据不足，无法定杀星位置（缺土星/火星黄经）。</div>
              )}
              <div style={{ fontSize: 11, opacity: 0.6, marginTop: 6 }}>
                {tl.note}
                {predicted != null && timelineRows.length ? <span>　淡红行 = 落在预测寿数（约 {predicted} 岁）之内的危险窗口。</span> : null}
              </div>
            </div>
          )
        ) : null}
      </ClassicalBlock>
    </div>
  );
}
