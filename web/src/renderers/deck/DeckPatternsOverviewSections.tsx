import React from "react";
import { asArray, asRecord } from "../astro/astroTypes";
import {
  bodyStyle,
  dimStyle,
  fmtNum,
  Glyph,
  glyphCnOne,
  mutedStyle,
  sectionBodyStyle,
  signCn,
  SignGlyph,
  subHintStyle,
  wordStyle,
} from "./DeckPatternsShared";

const OVR_LABEL: Record<string, string> = { trine: "三分压制", square: "四分压制", sextile: "六分压制" };

interface DoryphoryItem { planet?: string; light?: string; elong?: number }
interface OvercomingItem { over?: string; overSign?: string; under?: string; underSign?: string; aspect?: string }
interface BesiegingItem { planet?: string; left?: string; right?: string; leftOrb?: number; rightOrb?: number }

export function ClassicalPatternsSection({ cp }: { cp: unknown }) {
  const c = asRecord(cp);
  const dory = asArray<DoryphoryItem>(c.doryphory);
  const over = asArray<OvercomingItem>(c.overcoming);
  const bes = asArray<BesiegingItem>(c.besieging);
  const has = dory.length || over.length || bes.length;
  const sub = <T,>(title: string, items: T[], fn: (d: T, i: number) => React.ReactNode) =>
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
        <div style={sectionBodyStyle}>
          {sub("护卫", dory, (d) => (
            <span><Glyph id={d.planet} /><span style={wordStyle}>护卫</span><Glyph id={d.light} /><span style={mutedStyle}>光前 {fmtNum(Math.abs(Number(d.elong)))}°</span></span>
          ))}
          {sub("优势相位", over, (d) => (
            <span>
              <Glyph id={d.over} />{d.overSign ? <span style={{ opacity: 0.7 }}>（<SignGlyph sign={d.overSign} />）</span> : null}
              <span style={wordStyle}>凌驾</span>
              <Glyph id={d.under} />{d.underSign ? <span style={{ opacity: 0.7 }}>（<SignGlyph sign={d.underSign} />）</span> : null}
              <span style={mutedStyle}>{(d.aspect && OVR_LABEL[d.aspect]) || d.aspect}</span>
            </span>
          ))}
          {sub("度数围攻", bes, (d) => (
            <span>
              <Glyph id={d.planet} /><span style={wordStyle}>被</span><Glyph id={d.left} /><Glyph id={d.right} />
              <span style={wordStyle}>度数围攻</span><span style={mutedStyle}>±{fmtNum(Math.max(Number(d.leftOrb), Number(d.rightOrb)))}°</span>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

interface CompanionInfo { oriental: string[]; occidental: string[]; firstOccidental?: string }
interface CareerInfo { id?: string; sign?: string; house?: number | string; flags?: string[] }
interface MoonMercuryEntry { id?: string; sign?: string; modality?: string; ruler?: string; rulerDign?: string; flags?: string[] }
interface AprioriLink { a?: string; b?: string; kind?: string; which?: string }

export interface PatternOverviewData {
  empty?: boolean;
  dragon?: { has?: boolean; kind?: string; note?: string; pair?: string[]; lone?: string; loneSign?: string; loneHouse?: number | string; loneRules?: string[]; reason?: string };
  loneMoon?: { has?: boolean; reason?: string; aboveCount?: number };
  apriori?: { has?: boolean; links?: AprioriLink[]; eightKill?: boolean };
  vocation?: { moon?: CompanionInfo; sun?: CompanionInfo; career?: CareerInfo; style?: CareerInfo };
  jupiter?: { present?: boolean; strong?: boolean; sign?: string; dign?: string; ruleHouses?: string[]; litCount?: number; lit?: string[] };
  afflictedRulers?: string[];
  moonMercury?: { moon?: MoonMercuryEntry; mercury?: MoonMercuryEntry };
}

export function PatternOverviewCards({ data }: { data: PatternOverviewData | null | undefined }) {
  if (!data || data.empty) return null;
  const d = data.dragon || {};
  const lm = data.loneMoon || {};
  const ap = data.apriori || {};
  const v = data.vocation || {};
  const j = data.jupiter || {};
  const af = data.afflictedRulers || [];
  const mm = data.moonMercury || {};

  const compLine = (label: string, comp?: CompanionInfo) => comp ? (
    <div>
      <span style={{ opacity: 0.8 }}>{label}</span>
      <span style={{ marginLeft: 6 }}>东升 {comp.oriental.length ? comp.oriental.map((x, i) => <Glyph key={i} id={x} />) : <span style={dimStyle}>无</span>}</span>
      <span style={{ marginLeft: 10 }}>西没 {comp.occidental.length ? comp.occidental.map((x, i) => (
        <span key={i} style={{ fontWeight: x === comp.firstOccidental ? 700 : 400 }}><Glyph id={x} /></span>
      )) : <span style={dimStyle}>无</span>}</span>
    </div>
  ) : null;

  const mmLine = (label: string, o?: MoonMercuryEntry) => o ? (
    <div>
      <span style={{ opacity: 0.8 }}>{label}</span> <Glyph id={o.id} />
      <span style={mutedStyle}>{signCn(o.sign)}{o.modality ? `·${o.modality}` : ""}{o.ruler ? `·主${glyphCnOne(o.ruler)}${o.rulerDign || ""}` : ""}{o.flags && o.flags.length ? `·${o.flags.join("")}` : ""}</span>
    </div>
  ) : null;

  return (
    <>
      <div className="pattern-eval-card" key="pat-dashi">
        <h5>✦ 大势格局 · 龙脉</h5>
        <div style={bodyStyle}>
          <div>龙脉：{d.has ? (
            d.kind === "龙拥" ? <span>龙拥<span style={mutedStyle}>{d.note || "七星聚一侧"}</span></span>
              : d.pair ? <span>龙截 {d.pair.map((x, i) => <Glyph key={i} id={x} />)}<span style={mutedStyle}>两星联结</span></span>
                : <span>龙截 <Glyph id={d.lone} /><span style={mutedStyle}>{signCn(d.loneSign)}{d.loneHouse ? `·${d.loneHouse}宫` : ""}{d.loneRules && d.loneRules.length ? `·主${d.loneRules.join("/")}宫` : ""}</span></span>
          ) : <span style={dimStyle}>无龙截/龙拥{d.reason ? <span style={mutedStyle}>{d.reason}</span> : null}</span>}</div>
          <div>孤月独明：{lm.has ? <span><Glyph id="Moon" /><span style={mutedStyle}>夜生·唯月在地平上</span></span> : <span style={dimStyle}>否{lm.reason ? <span style={mutedStyle}>{lm.reason}</span> : (lm.aboveCount !== undefined ? <span style={mutedStyle}>地平上{lm.aboveCount}星</span> : null)}</span>}</div>
          <div>先验权力：{ap.has ? <span>{(ap.links || []).map((lk, i) => (
            <span key={i} style={{ marginRight: 10 }}><Glyph id={lk.a} /><span style={{ opacity: 0.7, margin: "0 2px" }}>{lk.kind}</span><Glyph id={lk.b} /><span style={mutedStyle}>{lk.which}联结</span></span>
          ))}{ap.eightKill ? <span style={{ color: "var(--xy-gold)" }}>夜生·八杀朝天大贵</span> : <span style={mutedStyle}>昼生·非八杀朝天</span>}</span> : <span style={dimStyle}>无<span style={mutedStyle}>8·12 或 8·1 之联结</span></span>}</div>
        </div>
      </div>

      <div className="pattern-eval-card" key="pat-banqin">
        <h5>✦ 皇室伴寝 · 东升西没</h5>
        <div style={bodyStyle}>
          {compLine("月(后)", v.moon)}
          {compLine("日(皇)", v.sun)}
          {v.career ? <div>职业(月第一西没)：<Glyph id={v.career.id} /><span style={mutedStyle}>{signCn(v.career.sign)}{v.career.house ? `·${v.career.house}宫` : ""}{v.career.flags && v.career.flags.length ? `·${v.career.flags.join("")}` : ""}</span></div> : null}
          {v.style ? <div>行事(日第一西没)：<Glyph id={v.style.id} /><span style={mutedStyle}>{signCn(v.style.sign)}{v.style.house ? `·${v.style.house}宫` : ""}</span></div> : null}
        </div>
      </div>

      <div className="pattern-eval-card" key="pat-jixiong">
        <h5>✦ 吉凶格局</h5>
        <div style={bodyStyle}>
          {j.present ? <div>强吉木星：<Glyph id="Jupiter" /><span style={mutedStyle}>{j.strong ? "强吉" : "非强吉"}·{signCn(j.sign)}{j.dign ? `·${j.dign}` : ""}{j.ruleHouses && j.ruleHouses.length ? `·主${j.ruleHouses.join("/")}宫` : ""}</span> 照耀{j.litCount}星 {(j.lit || []).map((x, i) => <Glyph key={i} id={x} />)}</div> : null}
          <div>后天凶星：{af.length ? af.map((x, i) => <Glyph key={i} id={x} />) : <span style={dimStyle}>无</span>}<span style={mutedStyle}>主6/8/12宫者</span></div>
          <div style={{ opacity: 0.7 }}>先验：凶 <Glyph id="Mars" /><Glyph id="Saturn" />　吉 <Glyph id="Venus" /><Glyph id="Jupiter" /></div>
        </div>
      </div>

      <div className="pattern-eval-card" key="pat-xinzhi">
        <h5>✦ 心性智识 · 月水</h5>
        <div style={bodyStyle}>
          {mmLine("生性(月)", mm.moon)}
          {mmLine("智识(水)", mm.mercury)}
        </div>
      </div>
    </>
  );
}

interface TranslationItem { mover?: string; from?: string; to?: string }
interface CollectionItem { collector?: string; p1?: string; p2?: string }
interface AversionItem { a?: string; b?: string }
interface BendingItem { planet?: string; at?: string }
interface VoidItem { planet?: string; mode?: string; window?: number }
interface ProhibitionItem { blocker?: string; to?: string; between?: string; rBlocker?: number; rOriginal?: number }
interface FrustrationItem { frustrated?: string; via?: string; to?: string; rDefect?: number; rOriginal?: number }
interface RefranationItem { planet?: string; to?: string; r?: number }

export function AspectDynamicsSection({ ad }: { ad: unknown }) {
  const a = asRecord(ad);
  const translation = asArray<TranslationItem>(a.translation);
  const collection = asArray<CollectionItem>(a.collection);
  const aversion = asArray<AversionItem>(a.aversion);
  const bending = asArray<BendingItem>(a.bending);
  const voidList = asArray<VoidItem>(a.void);
  const prohibition = asArray<ProhibitionItem>(a.prohibition);
  const frustration = asArray<FrustrationItem>(a.frustration);
  const refranation = asArray<RefranationItem>(a.refranation);
  const has = translation.length || collection.length || aversion.length || bending.length
    || voidList.length || prohibition.length || frustration.length || refranation.length;
  const sub = <T,>(title: string, items: T[], fn: (d: T, i: number) => React.ReactNode) =>
    items.length ? (
      <div style={{ marginBottom: 6 }}>
        <strong>{title}</strong>
        {items.map((d, i) => <div key={`${title}-${i}`} style={{ lineHeight: 1.9 }}>{fn(d, i)}</div>)}
      </div>
    ) : null;
  const muted = (txt: React.ReactNode) => (txt ? <span style={subHintStyle}>{txt}</span> : null);
  return (
    <div className="pattern-eval-card">
      <h5>✦ 相位动态 Aspect Dynamics</h5>
      {!has ? <p>未检出传光/聚光/不合意/弯曲/空亡/阻止/挫败/收回。</p> : (
        <div style={sectionBodyStyle}>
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
