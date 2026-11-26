import { SectionHeader as SharedSectionHeader } from "@/components/shared/SectionHeader";
import { Card as SharedCard } from "@/components/ui/card";
import { INFO_CARD } from "@/components/shared/surfaces";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { useId, useMemo } from "react";
import type { ReactNode } from "react";
import { DeckSectionIndex } from "./DeckSectionIndex";
import { astroSymbol } from "../astroClassical/AstroExtraCommon";
import { classicalValueOf } from "../astroClassical/classicalCommon";
import { AstroDispositorPanel } from "../astroClassical/AstroDispositorPanel";
import { AstroClassicalPanels } from "../astroClassical/AstroClassicalPanels";
import { AstroLifespanPanel } from "../astroClassical/AstroLifespanPanel";
import { AstroDodecaPanel } from "../astroClassical/AstroDodecaPanel";
import { monomoiriaTriplicityLord, ZH_NAMES, ZH_SYMBOLS } from "./astroDeckConstants";
import { bodyPartsOf, degreePosition } from "../../ai/original/astro/bodyParts";
import { connectionPurityById } from "../../ai/original/astro/astroPatternOverview";

/**
 * 占星右栏「古典」页签 —— 与原版 `AstroInfo.js`(mode="classical") + `AstroChartMain.js` 古典 TabPane 同信息架构。
 *
 * 原版分节骨架（见 renderers/help/AstroHelpDoc.tsx 古典分节说明）：
 *   格局补充(接纳/互容/光线围攻/围攻详断/夹宫/夹星/围绕/主宰星链与宫神星)
 *   → 相位动态(纬照) → 状态(出界/偕日相/喜乐/宗派/野逸/远地点/行星状态盘)
 *   → 度数(月站/度数性质/特殊度数/度数主星/十二分度) → 医疗(身体部位)
 *   → 寿命(寿命格局全套) → 衍化(世界范式盘/派生宫·转宫/显赫程度/七气候带)。
 *
 * 取数纪律：关系类(接纳/互容/围攻/夹宫/夹星/纬照)与状态·度数类一律读原生 Result 真实字段
 * （objects[].outOfBounds/phase/joy/ofSect/feral/apogeeDir/degreeQuality/specialDegree/mansion…，
 * 与原版 gen* 同源同字段），缺字段显式原版空态文案；不重算算法、不补造。宫主两表/衍化/寿命/十二分度
 * 直接复用既有移植面板（astroClassical/*）。
 */

export interface DeckClassicalTabProps {
  mutualList: Array<{
    kind: "正互容" | "邪互容";
    badgeClass: string;
    pA: string;
    idA?: string;
    symA: string;
    ruleA: string;
    referenceRuleA?: string;
    pB: string;
    idB?: string;
    symB: string;
    ruleB: string;
    referenceRuleB?: string;
  }>;
  receptionList: Array<{
    kind: "正接纳" | "邪接纳";
    badgeClass: string;
    bene: string;
    beneId?: string;
    symBene: string;
    beneDignity: string;
    referenceBeneDignity?: string;
    supp: string;
    suppId?: string;
    symSupp: string;
    suppRules: string;
    referenceSuppRules?: string;
    isRefused: boolean;
    referenceRefused?: boolean;
  }>;
  surroundItems: Array<{ tag: string; desc: string; ids?: string[] }>;
  parallelItems: Array<{ desc: string }>;
  antisciaItems: Array<{ desc: string }>;
  visibleStars?: string[];
  monomoiriaSystem: "chaldean" | "triplicity";
  setMonomoiriaSystem: (sys: "chaldean" | "triplicity") => void;
  /** 原生本命 Result（宫主两表/衍化/寿命/十二分度面板与围攻详断取数）。 */
  chartData?: any;
  referenceLayout?: boolean;
  sectionIndex?: boolean;
}

const MUTED = "var(--horosa-muted)";
const GOLD = "var(--horosa-gold)";
const DANGER = "var(--horosa-danger)";
const JADE = "var(--horosa-jade)";

const PHASE_LABEL: Record<string, string> = { cazimi: "核心", combust: "焦伤", underBeams: "日光束下", free: "自由光" };
const PHASIS_EVENT_LABEL: Record<string, string> = { morningRising: "晨星初现", eveningSetting: "昏星初没" };
const SEASON_T: Record<string, string> = { "春": "春·主宰", "夏": "夏·宰执", "秋": "秋·受制", "冬": "冬·被执", "中": "中" };
const TYPE_COL: Record<string, string> = { "围攻": DANGER, "围荣": GOLD, "围耀": "var(--horosa-accent)" };
const APOGEE_DIR: Record<string, string> = { rising: "升·趋远地点", falling: "降·趋近地点" };
const APOGEE_NUM: Record<string, string> = { increasing: "数增·渐疾", decreasing: "数减·渐迟" };
const APOGEE_LIGHT: Record<string, string> = { waxing: "光增·渐盈", waning: "光减·渐亏" };
const QUALITY: Record<string, string> = { B: "明", D: "暗", E: "空", S: "烟" };
const QUALITY_TIP: Record<string, string> = { B: "光明·增吉", D: "黑暗·减力", E: "空虚·中性", S: "烟雾·微凶" };
const QUALITY_COL: Record<string, string> = { B: JADE, D: DANGER, E: MUTED, S: GOLD };
const SPECIAL: Record<string, string> = { pitted: "陷度", azemene: "慢病度", fortune: "增福度" };
const SPECIAL_TIP: Record<string, string> = { pitted: "落此度力弱受损", azemene: "主残疾·慢性病", fortune: "吉力增益" };
const SPECIAL_COL: Record<string, string> = { pitted: DANGER, azemene: DANGER, fortune: JADE };

const BODY_IDS = ["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn"];
const MONOMOIRIA_SYSTEM_OPTIONS: Array<{ value: "chaldean" | "triplicity"; label: string }> = [
  { value: "chaldean", label: "迦勒底序" },
  { value: "triplicity", label: "三分序" },
];

const sym = (id: string) => (id && ZH_SYMBOLS[id]) || "";
const pn = (id: string) => (id && ZH_NAMES[id]) || id || "";

const CLASSICAL_SECTIONS = {
  configurations: "格局补充", aspects: "相位动态", conditions: "状态", degrees: "度数",
  medical: "医疗", lifespan: "寿命", derivations: "衍化",
};

function ClassicalSection({ prefix, section, description, navigable, children }: {
  prefix: string;
  section: keyof typeof CLASSICAL_SECTIONS;
  description: string;
  navigable: boolean;
  children: ReactNode;
}) {
  const id = `${prefix}-${section}`;
  const label = CLASSICAL_SECTIONS[section];
  return <section id={id} className="classical-section-group" aria-label={label}>
    <SharedSectionHeader title={<span data-deck-section-title="" tabIndex={navigable ? -1 : undefined}>{label}</span>}
      description={description} titleAs="h4" className="deck-section-header" />
    {children}
  </section>;
}

/** 卡片（中文标题 + 英文小字），沿用端口卡片语汇（astroClassical 面板同 cardStyle）。 */
function Card({ zh, en, children }: { zh: string; en: string; children: ReactNode }) {
  return (
    <SharedCard as="div" size="sm" className={`${INFO_CARD} classical-card`}>
      <SharedSectionHeader title={zh} description={en} titleAs="h4" className="classical-card-title" />
      {children}
    </SharedCard>
  );
}

/** 原版空态文案（缺数据即显式，不另造占位）。 */
const Empty = ({ txt }: { txt: string }) => (
  <div className="horosa-empty-line" style={{ fontSize: 12, opacity: 0.6 }}>{txt}</div>
);

const Line = ({ children }: { children: ReactNode }) => (
  <div className="classical-line" style={{ fontSize: 12, lineHeight: 1.9 }}>{children}</div>
);

function ReferenceBody({ id, name, symbol }: { id?: string; name: string; symbol: string }) {
  return <span title={name}><span aria-hidden="true">{id ? astroSymbol(id) : symbol}</span><span className="sr-only">{name}</span></span>;
}

function PurityMark({ idA, idB, objects }: { idA?: string; idB?: string; objects: any[] }) {
  const purity = idA && idB ? connectionPurityById(idA, idB, objects) : null;
  return purity ? <span style={{ color: purity.pure ? JADE : DANGER }}> {purity.label}{purity.swap ? "·互换" : ""}</span> : null;
}

export function DeckClassicalTab({
  mutualList,
  receptionList,
  surroundItems,
  parallelItems,
  visibleStars,
  monomoiriaSystem,
  setMonomoiriaSystem,
  chartData,
  referenceLayout = false,
  sectionIndex = false,
}: DeckClassicalTabProps) {
  const sectionId = useId();
  const sectionProps = { prefix: sectionId, navigable: sectionIndex };
  const value = useMemo(() => classicalValueOf(chartData), [chartData]);
  const hasObjects = Array.isArray(chartData?.result?.chart?.objects);
  const objects: any[] = hasObjects ? chartData.result.chart.objects : [];
  const isDiurnal = !!(chartData?.result?.chart?.isDiurnal ?? chartData?.result?.isDiurnal);
  const nativeSurround: any = chartData?.result?.Result?.surround || chartData?.result?.surround || {};
  const besiegement: any[] = Array.isArray(nativeSurround.besiegement) ? nativeSurround.besiegement : [];
  const findObj = (id: string) => objects.find((o) => o && o.id === id);
  const selected = new Set(visibleStars || []);
  // AstroInfo treats an empty planetDisplay as unrestricted, including when
  // no selection was supplied. Other cards have their own display rules.
  const canDisplay = (id?: string) => !selected.size || !id || selected.has(id);
  const selectedMutuals = mutualList.filter(m => canDisplay(m.idA) && canDisplay(m.idB));
  const selectedReceptions = receptionList.filter(r => canDisplay(r.beneId) && canDisplay(r.suppId));

  // 格局补充：关系类优先读原生 Result.surround（与原版 genSurround*Dom / AstroOriginalSurroundPanel 同形），
  // 缺原生段时回落到既有 surroundItems（tag=围攻/夹宫/夹星），保证两路取数都被尊重。
  const asObj = (v: any) => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, any>) : {});
  const asList = (v: any) => (Array.isArray(v) ? v : []);
  const ATK_PAIRS: Array<[string, string]> = referenceLayout
    ? [["MinDelta", "最近相位点"], ["MarsSaturn", "火土围攻"], ["SunMoon", "日月围耀"], ["VenusJupiter", "金木围荣"]]
    : [["SunMoon", "日月围耀"], ["VenusJupiter", "金木围荣"], ["MarsSaturn", "火土围攻"], ["MinDelta", "最近相位点"]];
  const nativeAttacks: Array<{ target: string; label: string; left: any; right: any }> = [];
  for (const [target, obj] of Object.entries(asObj(nativeSurround.attacks))) {
    for (const [key, label] of ATK_PAIRS) {
      const items = asList(asObj(obj)[key]);
      if (items.length === 2 && canDisplay(target) && canDisplay(asObj(items[0]).id) && canDisplay(asObj(items[1]).id))
        nativeAttacks.push({ target, label, left: asObj(items[0]), right: asObj(items[1]) });
    }
  }
  const nativeHouses: Array<{ target: string; left: any; right: any }> = [];
  for (const [target, items] of Object.entries(asObj(nativeSurround.houses))) {
    const list = asList(items);
    if (list.length === 2 && canDisplay(asObj(list[0]).id) && canDisplay(asObj(list[1]).id))
      nativeHouses.push({ target, left: asObj(list[0]), right: asObj(list[1]) });
  }
  const nativePlanets: Array<{ target: string; left: string; right: string }> = [];
  for (const [target, data] of Object.entries(asObj(nativeSurround.planets))) {
    if (target === "BySunMoon") {
      const id = asObj(data).id;
      if (id && canDisplay(id)) nativePlanets.push({ target: id, left: "Sun", right: "Moon" });
      continue;
    }
    const list = Array.isArray(data) ? data : asList(asObj(data).SunMoon);
    const left = String(asObj(list[0]).id ?? list[0]), right = String(asObj(list[1]).id ?? list[1]);
    // The reference's special SunMoon branch filters only the target.
    if (list.length === 2 && canDisplay(target) && (asObj(data).SunMoon || (canDisplay(left) && canDisplay(right))))
      nativePlanets.push({ target, left, right });
  }

  const attacks = surroundItems.filter((s) => s.tag === "围攻" && (s.ids || []).every(canDisplay));
  const houseClamps = surroundItems.filter((s) => s.tag === "夹宫" && (s.ids || []).every(canDisplay));
  const planetClamps = surroundItems.filter((s) => s.tag === "夹星" && (s.ids || []).every(canDisplay));

  // 围绕：某星被「紧邻两侧」两七政夹持、过其黄道弧 < 90°（与原版 genSurroundEncircleDom / AI 快照同几何）。
  const encircle: Array<{ left: string; right: string; mid: string; span: number }> = [];
  {
    const bodies = objects.filter((o) => o && BODY_IDS.indexOf(o.id) >= 0 && typeof o.lon === "number");
    if (bodies.length >= 3) {
      const sorted = bodies.slice().sort((a, b) => a.lon - b.lon);
      const n = sorted.length;
      const norm = (x: number) => ((x % 360) + 360) % 360;
      for (let i = 0; i < n; i += 1) {
        const mid = sorted[i];
        const left = sorted[(i - 1 + n) % n];
        const right = sorted[(i + 1) % n];
        const span = norm(mid.lon - left.lon) + norm(right.lon - mid.lon);
        if (span < 90 && canDisplay(left.id) && canDisplay(right.id) && canDisplay(mid.id))
          encircle.push({ left: left.id, right: right.id, mid: mid.id, span });
      }
    }
  }

  // 状态 / 度数：一律读原生对象字段（与原版 gen* 同源），缺字段回原版空态。
  const oobRows = objects.filter((o) => o && o.outOfBounds && canDisplay(o.id));
  const phasisRows = objects.filter((o) => o && o.phase && canDisplay(o.id));
  const joyRows = objects.filter((o) => o && o.joy && canDisplay(o.id));
  const sectRows = objects.filter((o) => o && o.ofSect !== undefined && canDisplay(o.id));
  const statusObjects = BODY_IDS.map(findObj).filter((o) => o && canDisplay(o.id));
  const feralRows = statusObjects.filter((o) => o.feral);
  const apogeeRows = statusObjects.filter((o) => o.apogeeDir);

  const moon = findObj("Moon");
  const asc = findObj("Asc");
  const mansionRows = [moon, asc].filter((o) => o && o.mansion);
  const qualityRows = statusObjects.filter((o) => o.degreeQuality);
  const specialRows = statusObjects.filter((o) => o.specialDegree && Object.values(o.specialDegree).some(Boolean));
  const bodyRows = statusObjects.filter((o) => o.sign);
  const degreeLords = statusObjects.filter((o) => o.monomoiria || o.ninthPart || o.darijan);
  const declParallel = chartData?.result?.declParallel ?? chartData?.result?.declinationParallel;
  const parallelGroups: any[] = Array.isArray(declParallel?.parallel) ? declParallel.parallel : [];
  const contraGroups: Array<[string, any[]]> = Object.entries(asObj(declParallel?.contraParallel))
    .filter(([, ids]) => Array.isArray(ids) && ids.length) as Array<[string, any[]]>;

  const sectLight = isDiurnal ? "Sun" : "Moon";
  const sectBenefic = isDiurnal ? "Jupiter" : "Venus";
  const sectMalefic = isDiurnal ? "Saturn" : "Mars";
  const sameSect = sectRows.filter((o) => !!o.ofSect).map((o) => o.id);
  const contraSect = sectRows.filter((o) => !o.ofSect).map((o) => o.id);

  return (
    <div className="deck-tab-content deck-classical-pane">
      {sectionIndex && <DeckSectionIndex name="古典分组" idPrefix={sectionId} sections={CLASSICAL_SECTIONS} />}
      {/* ── 格局补充 / Configurations ─────────────────────────────── */}
      <ClassicalSection {...sectionProps} section="configurations" description="Configurations">

        <Card zh="接纳" en="Reception">
          {referenceLayout && receptionList.length ? (["正接纳", "邪接纳"] as const).map(kind => (
            <div key={kind} role="group" aria-label={kind}>
              <div>{kind}：</div>
              {selectedReceptions.filter(item => item.kind === kind).map((rItem, idx) => (
                <Line key={`${kind}-${idx}`}>
                  <ReferenceBody id={rItem.beneId} name={rItem.bene} symbol={rItem.symBene} />
                  {kind === "邪接纳" ? ` (${rItem.referenceBeneDignity ?? rItem.beneDignity})` : null}
                  {" 被 "}<ReferenceBody id={rItem.suppId} name={rItem.supp} symbol={rItem.symSupp} />
                  {` 接纳 (${rItem.referenceSuppRules ?? rItem.suppRules})`}
                  <PurityMark idA={rItem.beneId} idB={rItem.suppId} objects={objects} />
                  {(rItem.referenceRefused ?? rItem.isRefused) ? " 拒绝" : null}
                </Line>
              ))}
            </div>
          )) : selectedReceptions.length ? selectedReceptions.map((rItem, idx) => (
            <Line key={`c-rec-${idx}`}>
              {rItem.symBene} {rItem.bene} 被 {rItem.symSupp} {rItem.supp} 接纳 {rItem.suppRules ? `(${rItem.suppRules})` : ""}
              {rItem.isRefused && <strong className="refusal-alert"> [拒绝]</strong>}
            </Line>
          )) : <Empty txt="暂无接纳信息" />}
        </Card>

        <Card zh="互容" en="Mutual Reception">
          {referenceLayout && mutualList.length ? (["正互容", "邪互容"] as const).map(kind => (
            <div key={kind} role="group" aria-label={kind}>
              <div>{kind}：</div>
              {selectedMutuals.filter(item => item.kind === kind).map((m, idx) => (
                <Line key={`${kind}-${idx}`}>
                  <ReferenceBody id={m.idA} name={m.pA} symbol={m.symA} />{` (${m.referenceRuleA ?? m.ruleA}) 与 `}
                  <ReferenceBody id={m.idB} name={m.pB} symbol={m.symB} />{` (${m.referenceRuleB ?? m.ruleB}) 互容`}
                  <PurityMark idA={m.idA} idB={m.idB} objects={objects} />
                </Line>
              ))}
            </div>
          )) : selectedMutuals.length ? selectedMutuals.map((m, idx) => (
            <Line key={`c-mut-${idx}`}>
              {m.symA} {m.pA} 与 {m.symB} {m.pB} 互容 {m.ruleA ? `(${m.ruleA})` : ""}
            </Line>
          )) : <Empty txt="暂无互容信息" />}
        </Card>

        <Card zh="光线围攻" en="Besiegement by Rays">
          {nativeAttacks.length ? nativeAttacks.map((a, idx) => (
            <Line key={`c-atk-${idx}`}>
              {referenceLayout ? <>
                <ReferenceBody id={a.target} name={pn(a.target)} symbol={sym(a.target)} /> 被{" "}
                <ReferenceBody id={a.left.id} name={pn(a.left.id)} symbol={sym(a.left.id)} />{" "}
                {a.left.aspect != null && <span title={a.left.delta != null ? `误差${a.left.delta}` : undefined}>(通过{a.left.aspect}相位)</span>} 与{" "}
                <ReferenceBody id={a.right.id} name={pn(a.right.id)} symbol={sym(a.right.id)} />{" "}
                {a.right.aspect != null && <span title={a.right.delta != null ? `误差${a.right.delta}` : undefined}>(通过{a.right.aspect}相位)</span>} 围攻
              </> : <>
                <span className="cl-label surround">围攻</span> {sym(a.target)} {pn(a.target)} 被 {sym(a.left.id)} {pn(a.left.id)} 与 {sym(a.right.id)} {pn(a.right.id)} 围攻（{a.label}）
              </>}
            </Line>
          )) : attacks.length ? attacks.map((s, idx) => (
            <Line key={`c-atk-p-${idx}`}><span className="cl-label surround">围攻</span> {s.desc}</Line>
          )) : <Empty txt="暂无围攻信息" />}
        </Card>

        <Card zh="围攻详断" en="Besiegement Analysis · 三围 / 势 / 极 / 救">
          {besiegement.length ? besiegement.map((b, i) => (
            <div key={`bsg-${i}`} className="classical-line" style={{ marginBottom: 8, lineHeight: 1.9 }}>
              <div>
                <strong style={{ color: TYPE_COL[b.kind] || MUTED }}>{b.kind}</strong>
                <span style={{ color: MUTED, fontSize: 11 }}>（{b.nature}）</span>
                &emsp;{sym(b.target)} {pn(b.target)}
                {b.targetRetro ? <span style={{ color: DANGER, marginLeft: 4 }}>逆</span> : null}
                {b.severe ? <span style={{ color: DANGER, marginLeft: 4 }}>凶剧·见血</span> : null}
              </div>
              <div style={{ fontSize: 12.5, color: MUTED }}>
                {(b.besiegers || []).map((x: any, j: number) => (
                  <span key={j} style={{ marginRight: 12 }}>
                    {sym(x.id)} {pn(x.id)}
                    <span style={{ marginLeft: 2 }}>{SEASON_T[x.season] || x.season || ""}</span>
                    {x.retro ? <span style={{ marginLeft: 2 }}>逆</span> : null}
                  </span>
                ))}
              </div>
              {Array.isArray(b.defense) && b.defense.length ? (
                <div style={{ fontSize: 12, color: MUTED }}>
                  协防：{b.defense.map((y: any, k: number) => (
                    <span key={k} style={{ marginRight: 10 }}>
                      {sym(y.id)} {pn(y.id)} {y.byBody ? "以身作盾" : "遥光"}{y.strong ? "·强" : "·弱"}
                    </span>
                  ))}
                </div>
              ) : null}
            </div>
          )) : <Empty txt="无围攻/围荣/围耀" />}
        </Card>

        <Card zh="夹宫" en="Enclosure by Houses">
          {nativeHouses.length ? nativeHouses.map((h, idx) => (
            <Line key={`c-hs-${idx}`}>
              {referenceLayout ? <>
                <ReferenceBody id={h.left.id} name={pn(h.left.id)} symbol={sym(h.left.id)} /> 与{" "}
                <ReferenceBody id={h.right.id} name={pn(h.right.id)} symbol={sym(h.right.id)} /> 夹{" "}
                <ReferenceBody id={h.target} name={pn(h.target)} symbol={sym(h.target)} />
              </> : <><span className="cl-label surround">夹宫</span> {sym(h.left.id)} {pn(h.left.id)} 与 {sym(h.right.id)} {pn(h.right.id)} 夹 {pn(h.target)}</>}
            </Line>
          )) : houseClamps.length ? houseClamps.map((s, idx) => (
            <Line key={`c-hs-p-${idx}`}><span className="cl-label surround">夹宫</span> {s.desc}</Line>
          )) : <Empty txt="暂无夹宫信息" />}
        </Card>

        <Card zh="夹星" en="Enclosure by Planets">
          {nativePlanets.length ? nativePlanets.map((pl, idx) => (
            <Line key={`c-pl-${idx}`}>
              {referenceLayout ? <>
                <ReferenceBody id={pl.left} name={pn(pl.left)} symbol={sym(pl.left)} /> 与{" "}
                <ReferenceBody id={pl.right} name={pn(pl.right)} symbol={sym(pl.right)} /> 夹{" "}
                <ReferenceBody id={pl.target} name={pn(pl.target)} symbol={sym(pl.target)} />
              </> : <><span className="cl-label surround">夹星</span> {sym(pl.left)} {pn(pl.left)} 与 {sym(pl.right)} {pn(pl.right)} 夹 {pn(pl.target)}</>}
            </Line>
          )) : planetClamps.length ? planetClamps.map((s, idx) => (
            <Line key={`c-pl-p-${idx}`}><span className="cl-label surround">夹星</span> {s.desc}</Line>
          )) : <Empty txt="暂无夹星信息" />}
        </Card>

        <Card zh="围绕" en="Encircled by Bodies">
          {encircle.length ? encircle.map((e, idx) => (
            <Line key={`c-enc-${idx}`}>
              {referenceLayout ? <>
                <ReferenceBody id={e.left} name={pn(e.left)} symbol={sym(e.left)} /> 与{" "}
                <ReferenceBody id={e.right} name={pn(e.right)} symbol={sym(e.right)} /> 围绕{" "}
                <ReferenceBody id={e.mid} name={pn(e.mid)} symbol={sym(e.mid)} />
              </> : <>{sym(e.left)} {pn(e.left)} 与 {sym(e.right)} {pn(e.right)} 围绕 {sym(e.mid)} {pn(e.mid)}</>}
              <span style={{ color: MUTED, marginLeft: 6 }}>（跨 {e.span.toFixed(1)}°）</span>
            </Line>
          )) : <Empty txt="无围绕（紧邻两侧星体跨度 ≥ 90°）" />}
        </Card>

        {/* 主宰星链与宫主两表：整宫制宫主表 + 当前分宫制宫神星表（既有移植面板）。 */}
        <AstroDispositorPanel value={value} />
      </ClassicalSection>

      {/* ── 相位动态 / Aspect Dynamics ────────────────────────────── */}
      <ClassicalSection {...sectionProps} section="aspects" description="Aspect Dynamics">
        <Card zh="纬照" en="Declination Parallel">
          {parallelGroups.length || contraGroups.length ? <>
            {parallelGroups.map((ids, idx) => Array.isArray(ids) && <Line key={`c-par-${idx}`}>
              <span style={{ color: MUTED }}>平行星体 {idx + 1}</span>　{ids.map((id: string, i: number) => <span key={`${id}-${i}`} title={findObj(id)?.decl != null ? `赤纬：${Math.round(Number(findObj(id).decl) * 1000) / 1000}度` : undefined}>{sym(id)} {pn(id)}　</span>)}
            </Line>)}
            {contraGroups.map(([id, ids]) => <Line key={`c-contra-${id}`}>
              <span style={{ color: MUTED }}>相对 {sym(id)} {pn(id)} 星体</span>　{ids.map((other: string, i: number) => <span key={`${other}-${i}`} title={findObj(other)?.decl != null ? `赤纬：${Math.round(Number(findObj(other).decl) * 1000) / 1000}度` : undefined}>{sym(other)} {pn(other)}　</span>)}
            </Line>)}
          </> : parallelItems.length ? parallelItems.map((p, idx) => (
            <Line key={`c-par-${idx}`}>{p.desc}</Line>
          )) : <Empty txt="暂无纬照（同/反赤纬）" />}
        </Card>
      </ClassicalSection>

      {/* ── 状态 / Conditions ────────────────────────────────────── */}
      <ClassicalSection {...sectionProps} section="conditions" description="Conditions">

        <Card zh="出界" en="Out of Bounds">
          {oobRows.length ? oobRows.map((o) => (
            <Line key={`oob-${o.id}`}>
              {sym(o.id)} {pn(o.id)} 出界 +{Number(o.oobDelta).toFixed(2)}°
              {o.id === "Moon" && o.oobMode ? (o.oobMode === "going" ? "（远行）" : "（回归）") : ""}
            </Line>
          )) : <Empty txt="无行星出界（赤纬皆在黄赤交角内）" />}
        </Card>

        <Card zh="偕日相" en="Phasis">
          {phasisRows.length ? phasisRows.map((o) => (
            <Line key={`ph-${o.id}`}>
              {sym(o.id)} {pn(o.id)} {PHASE_LABEL[o.phase] || o.phase}
              {o.phasisElong != null ? <span style={{ color: MUTED }}>（距日 {Number(o.phasisElong).toFixed(1)}°）</span> : ""}
              {o.phasisEvent ? <span style={{ color: MUTED }}>·{PHASIS_EVENT_LABEL[o.phasisEvent] || o.phasisEvent}</span> : ""}
            </Line>
          )) : <Empty txt="暂无（星历未含日月五星）" />}
        </Card>

        <Card zh="喜乐" en="Joy">
          {joyRows.length ? joyRows.map((o) => (
            <Line key={`joy-${o.id}`}>{sym(o.id)} {pn(o.id)} 喜乐 （{o.joyHouse}宫）</Line>
          )) : <Empty txt="无行星处其喜乐宫" />}
        </Card>

        <Card zh="宗派" en="Sect">
          {hasObjects ? (
            <>
              <Line>
                <span style={{ color: MUTED }}>宗派光：</span>{sym(sectLight)} {pn(sectLight)}&nbsp;（{isDiurnal ? "日盘" : "夜盘"}）
              </Line>
              <Line>
                <span style={{ color: MUTED }}>同宗吉/凶星：</span>{sym(sectBenefic)} {pn(sectBenefic)}&nbsp;/&nbsp;{sym(sectMalefic)} {pn(sectMalefic)}
              </Line>
              <Line>
                <span style={{ color: MUTED }}>同宗：</span>
                {sameSect.length ? sameSect.map((id) => <span key={id}>{sym(id)} {pn(id)}&nbsp;</span>) : <span>—</span>}
              </Line>
              <Line>
                <span style={{ color: MUTED }}>异宗：</span>
                {contraSect.length ? contraSect.map((id) => <span key={id}>{sym(id)} {pn(id)}&nbsp;</span>) : <span>—</span>}
              </Line>
            </>
          ) : <Empty txt="暂无宗派信息" />}
        </Card>

        <Card zh="野逸" en="Feral">
          {feralRows.length ? feralRows.map((o) => (
            <Line key={`f-${o.id}`}>{sym(o.id)} {pn(o.id)} 野逸</Line>
          )) : <Empty txt="无野逸行星（七政皆有相）" />}
        </Card>

        <Card zh="远地点" en="Apogee · Number · Light">
          {apogeeRows.length ? apogeeRows.map((o) => (
            <Line key={`ap-${o.id}`}>
              {sym(o.id)} {pn(o.id)}&nbsp;
              <span style={{ color: o.apogeeDir === "rising" ? GOLD : JADE }}>{APOGEE_DIR[o.apogeeDir] || o.apogeeDir}</span>
              {o.numberTrend ? <span style={{ color: MUTED, marginLeft: 8 }}>{APOGEE_NUM[o.numberTrend] || ""}</span> : null}
              {o.lightTrend ? <span style={{ color: MUTED, marginLeft: 8 }}>{APOGEE_LIGHT[o.lightTrend] || ""}</span> : null}
            </Line>
          )) : <Empty txt="暂无" />}
        </Card>

        {/* 行星状态盘：原版把 `AstroLifespan parts={['status']}` 单独挂在「状态」节
            （AstroInfo.js:1245），其余寿命卡留在「寿命」节 —— 两处各一个实例。 */}
        <AstroLifespanPanel value={value} parts={["status"]} />
      </ClassicalSection>

      {/* ── 度数 / Degrees ───────────────────────────────────────── */}
      <ClassicalSection {...sectionProps} section="degrees" description="Degrees">

        <Card zh="月站" en="Lunar Mansions">
          {mansionRows.length ? mansionRows.map((o) => (
            <div key={`mn-${o.id}`} style={{ fontSize: 12, marginBottom: 2 }}>
              <span style={{ color: MUTED }}>{o.id === "Moon" ? "月亮宿" : "上升宿"}：</span>
              第{o.mansion.idx}宿 {o.mansion.cn}
              <span style={{ color: MUTED }}>（{o.mansion.nature} · {o.mansion.use}）</span>
            </div>
          )) : <Empty txt="暂无月站（回归制，与恒星制 Nakshatra 并存）" />}
        </Card>

        <Card zh="度数性质" en="Light / Dark / Empty / Smoky · Gender Degrees">
          {qualityRows.length ? qualityRows.map((o) => (
            <Line key={`dq-${o.id}`}>
              {sym(o.id)} {pn(o.id)}&nbsp;<span style={{ color: QUALITY_COL[o.degreeQuality] || MUTED }}>{QUALITY[o.degreeQuality] || o.degreeQuality}</span>
              <span style={{ color: MUTED, marginLeft: 6 }}>{QUALITY_TIP[o.degreeQuality] || ""}</span>
              {o.degreeGender ? <span style={{ color: MUTED, marginLeft: 8 }}>· {o.degreeGender === "masculine" ? "阳性度" : "阴性度"}</span> : null}
            </Line>
          )) : <Empty txt="暂无" />}
        </Card>

        <Card zh="特殊度数" en="Pitted / Azemene / Fortune Degrees">
          {specialRows.length ? specialRows.map((o) => {
            const tags = Object.keys(o.specialDegree).filter((k) => o.specialDegree[k]);
            if (!tags.length) return null;
            return (
              <Line key={`sd-${o.id}`}>
                {sym(o.id)} {pn(o.id)}&nbsp;
                {tags.map((k) => (
                  <span key={k} style={{ color: SPECIAL_COL[k] || MUTED, marginRight: 8 }}>
                    {SPECIAL[k] || k}<span style={{ opacity: 0.6, fontSize: 11 }}>（{SPECIAL_TIP[k]}）</span>
                  </span>
                ))}
              </Line>
            );
          }) : <Empty txt="无行星落陷度/慢病/增福度" />}
        </Card>

        <Card zh="度数主星" en="Degree Lords · Monomoiria / Ninth / Face / Darijan">
          <div style={{ marginBottom: 6, display: "flex", alignItems: "center", flexWrap: "wrap" }}>
            <span style={{ color: MUTED, marginRight: 6, fontSize: 12 }}>单度体系</span>
            <RadioGroup aria-label="单度体系" className="segmented-toggle" value={monomoiriaSystem}
              onValueChange={setMonomoiriaSystem}>
              {MONOMOIRIA_SYSTEM_OPTIONS.map((opt) => (
                <RadioGroupItem variant="segment" nativeButton render={<button type="button" />}
                  key={opt.value}
                  value={opt.value}
                  className={`seg-btn ${monomoiriaSystem === opt.value ? "active" : ""}`}
                >
                  {opt.label}
                </RadioGroupItem>
              ))}
            </RadioGroup>
          </div>
          {degreeLords.length ? degreeLords.map((o) => {
            const mono = monomoiriaSystem === "triplicity" && typeof o.lon === "number"
              ? monomoiriaTriplicityLord(o.lon, isDiurnal) : o.monomoiria;
            const lord = (label: string, id?: string) => <span aria-label={`${label} ${id ? pn(id) : "无"}`}>
              <span style={{ color: MUTED }}>{label}</span>&nbsp;{id ? astroSymbol(id) : "—"}&ensp;
            </span>;
            return <Line key={`mono-${o.id}`}>
              {sym(o.id)} {pn(o.id)}&emsp;{lord("单度", mono)}{lord("九分", o.ninthPart)}{lord("面", o.dignities?.face)}{lord("Darijan", o.darijan)}
            </Line>;
          }) : <Empty txt="暂无" />}
        </Card>

        {/* 十二分度（既有移植面板）。 */}
        <AstroDodecaPanel value={value} />
      </ClassicalSection>

      {/* ── 医疗 / Medical ───────────────────────────────────────── */}
      <ClassicalSection {...sectionProps} section="medical" description="Medical">
        <Card zh="身体部位" en="Melothesia">
          {bodyRows.length ? bodyRows.map((o) => {
            const parts = bodyPartsOf(String(o.sign).toLowerCase());
            if (!parts || !parts.length) return null;
            const pos = o.signlon != null ? degreePosition(o.signlon) : "";
            return (
              <Line key={`mp-${o.id}`}>
                {sym(o.id)} {pn(o.id)}&emsp;
                {pos ? <span style={{ color: MUTED }}>{pos}</span> : null}&nbsp;{parts.join("、")}
              </Line>
            );
          }) : <Empty txt="暂无" />}
        </Card>
      </ClassicalSection>

      {/* ── 寿命 / Lifespan ──────────────────────────────────────── */}
      <ClassicalSection {...sectionProps} section="lifespan" description="Lifespan">
        <AstroLifespanPanel value={value} parts={["method", "life", "medical", "timeline"]} />
      </ClassicalSection>

      {/* ── 衍化 / Derivations（同一滚动栏底部；派生宫·转宫常开，另三张可折叠） ── */}
      <ClassicalSection {...sectionProps} section="derivations" description="Derivations">
        <AstroClassicalPanels chartData={chartData} />
      </ClassicalSection>
    </div>
  );
}
