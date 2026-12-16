import { FieldSelect } from "../../components/shared";
import { getQuestionGuide } from "../../platform/horary/questionGuide.js";
import { NATURAL_SIGNIFICATORS } from "../../platform/horary/naturalSignificators.js";
import { turnedHouseOf } from "../../platform/horary/significators.js";
import {
  LEAN,
  HoraryGrounding, HoraryGroundingStateOf,
  cn, clsPlanetCnUI, plainState,
} from "../../platform/horary/horaryCore.js";
import {
  HORARY_ASPECT_CN,
  HORARY_TEXT,
  type HoraryJudgment,
  type HorarySchoolConfig,
  type NaturalSignificatorEntry,
} from "./horaryTypes";

interface LeanInfo {
  word: string;
  sub: string;
}

interface QuestionGuideInfo {
  title: string;
  focus: string;
  yes: string;
  no: string;
}

export interface HoraryJudgmentPrimaryProps {
  j: HoraryJudgment;
  opts: Record<string, unknown>;
  school: HorarySchoolConfig;
  turnP: number;
  turnT: number;
  setTurnP: (v: number) => void;
  setTurnT: (v: number) => void;
  activeView?: string;
  category: string;
  referenceLayout: boolean;
  questionText: string;
  castingCamp: string;
  disclaimer: string;
}

const CAMP_LABELS: Record<string, string> = {
  astrologer: "占星师中心（Ⅰ）",
  querent: "问卜者中心（Ⅱ）",
  midpoint: "时空中点（关系盘）",
};

export function HoraryJudgmentPrimary({
  j, opts, school, turnP, turnT, setTurnP, setTurnT,
  activeView, category, referenceLayout, questionText, castingCamp, disclaimer,
}: HoraryJudgmentPrimaryProps) {
  const sig = j.significators;
  const rad = j.radicality;
  const v = j.verdict;
  const facts = j.facts;
  const stateOf = HoraryGroundingStateOf.stateOfFactory() as (c: unknown) => { icon: string; note: string };
  const cons = (rad.considerations && rad.considerations.items) || [];
  const overall = HoraryGrounding.overall(cons, opts) as LeanInfo;
  const leanMap = LEAN as Record<string, LeanInfo>;
  const lean = leanMap[v.leaning] || leanMap.even;
  const guide = getQuestionGuide(category) as QuestionGuideInfo | null;
  const natural = sig.natural ? (NATURAL_SIGNIFICATORS as Record<string, NaturalSignificatorEntry>)[sig.natural] : undefined;

  return (
    <>
      <section style={HORARY_TEXT.section} className={referenceLayout ? "horary-verdict" : undefined} aria-label="卜卦裁决" hidden={!!activeView && activeView !== "verdict"}>
        <h3 style={HORARY_TEXT.head}>裁决（{school.cn}）</h3>
        <p style={{ ...HORARY_TEXT.line, fontSize: 15, fontWeight: 600 }}>
          {v.profile === "v2" ? `${v.bandCn}（置信度 ${v.confidence}/100）` : lean.word}
        </p>
        <p style={HORARY_TEXT.note}>{v.profile === "v2" ? `全证词池五档判语（三值投影：${String(lean.word).replace("倾向：", "")}）${(v.guards || []).length ? " · 结构护栏生效" : ""}` : lean.sub}</p>
        <p style={HORARY_TEXT.line}>证词天平：有利 <b>{v.posScore}</b>（{(v.positive || []).length} 条）／不利 <b>{v.negScore}</b>（{(v.negative || []).length} 条）</p>
        {(v.conditions || []).map((c, i) => (
          <p key={i} style={HORARY_TEXT.line}>◈ 条件式结论：{c.text}</p>
        ))}
        {referenceLayout && <p style={HORARY_TEXT.note}>判读流派：<b>{school.cn}</b> · {school.desc}</p>}
        {referenceLayout && guide && (
          <div className="horary-verdict-group">
            <h4 style={HORARY_TEXT.head}>断法要点 · {guide.title}</h4>
            <p style={HORARY_TEXT.line}>{guide.focus}</p>
            <p style={{ ...HORARY_TEXT.line, ...HORARY_TEXT.pos }}>▲ 偏成之征：{guide.yes}</p>
            <p style={{ ...HORARY_TEXT.line, ...HORARY_TEXT.neg }}>▼ 偏阻之征：{guide.no}</p>
          </div>
        )}
        {referenceLayout && j.topic && (
          <div className="horary-verdict-group">
            <h4 style={HORARY_TEXT.head}>专题深化 · {j.topic.title}</h4>
            {j.topic.lines.map((t, i) => (
              <p key={i} style={{ ...HORARY_TEXT.line, ...(t.polarity === "positive" ? HORARY_TEXT.pos : (t.polarity === "negative" ? HORARY_TEXT.neg : undefined)) }}>
                {t.polarity === "positive" ? "▲" : (t.polarity === "negative" ? "▼" : "·")} {t.text}
              </p>
            ))}
          </div>
        )}
        <div className={referenceLayout ? "horary-verdict-group" : undefined}>
          {referenceLayout && <h4 style={{ ...HORARY_TEXT.head, ...HORARY_TEXT.pos }}>有利证词（{(v.positive || []).length}）</h4>}
          {(v.positive || []).length ? (v.positive || []).map((p, i) => <p key={i} style={{ ...HORARY_TEXT.line, ...HORARY_TEXT.pos }}>▲ {p.text}</p>) : referenceLayout && <p style={HORARY_TEXT.line}>暂无明显有利证词。</p>}
        </div>
        <div className={referenceLayout ? "horary-verdict-group" : undefined}>
          {referenceLayout && <h4 style={{ ...HORARY_TEXT.head, ...HORARY_TEXT.neg }}>不利证词（{(v.negative || []).length}）</h4>}
          {(v.negative || []).length ? (v.negative || []).map((n, i) => <p key={i} style={{ ...HORARY_TEXT.line, ...HORARY_TEXT.neg }}>▼ {n.text}</p>) : referenceLayout && <p style={HORARY_TEXT.line}>暂无明显不利证词。</p>}
        </div>
        <h4 style={HORARY_TEXT.head}>六类问法（Sibly Query）</h4>
        <p style={HORARY_TEXT.line}>① 能否成事：{j.queries.canHappen.text}</p>
        <p style={HORARY_TEXT.line}>② 事情好坏：{j.queries.goodEvil.text}</p>
        <p style={HORARY_TEXT.line}>③ 消息真假：{j.queries.reportTrue.text}</p>
        <p style={HORARY_TEXT.line}>④ 何处方位：{j.queries.where ? `${j.queries.where.dir}（${j.queries.where.terrain}），距离${j.queries.where.distance}` : "本问无方位指示。"}</p>
        <p style={HORARY_TEXT.line}>⑤ 何时应期：{j.queries.when ? j.queries.when.text : "—"}</p>
        <p style={HORARY_TEXT.line}>⑥ 结局如何：{j.queries.outcome ? j.queries.outcome.text : "—"}</p>
        <p style={HORARY_TEXT.note}>{disclaimer}</p>
      </section>

      <section style={HORARY_TEXT.section} aria-label="卜卦定盘" hidden={!!activeView && activeView !== "grounding"}>
        {referenceLayout && questionText && (
          <div className="horary-verdict-group">
            <h4 style={HORARY_TEXT.head}>所问之事</h4>
            <p style={{ ...HORARY_TEXT.line, fontStyle: "italic" }}>“{questionText}”</p>
            <p style={HORARY_TEXT.note}>起盘阵营：{CAMP_LABELS[castingCamp] || "占星师中心（Ⅰ）"}</p>
          </div>
        )}
        <h3 style={HORARY_TEXT.head}>定盘总判：{overall.word}</h3>
        <p style={HORARY_TEXT.note}>{overall.sub}</p>
        <p style={HORARY_TEXT.line}>
          正面确认 · 时主与命主一致：
          {rad.hourAgreement && rad.hourAgreement.available
            ? (rad.hourAgreement.agree ? rad.hourAgreement.hits.map((h) => h.text).join("；") : "时主与命主不合（同星/同三分/同性质皆不中）——按传统仅失一佐证，不因此弃盘。")
            : "时主/命主数据不全。"}
        </p>
        <h4 style={HORARY_TEXT.head}>判前考量 {cons.length} 条（三态：⚠命中 / ◐已救济 / ✓未命中）</h4>
        <p style={HORARY_TEXT.note}>硬度档：{(rad.considerations && rad.considerations.mode) || "warn"}——考量是「判前停下想想」，除极端情形外不禁判。</p>
        {cons.map((c) => {
          const st = stateOf(c);
          return (
            <p key={c.key} style={HORARY_TEXT.line}>
              {st.icon} {c.idx}. {c.text_zh}{st.note}
              {c.hit && c.mitigable && !c.mitigated && (c.mitigatedBy || []).length ? `（可救济：${(c.mitigatedBy || []).join("；")}）` : ""}
            </p>
          );
        })}
        {(rad.moleHints || []).length ? (
          <>
            <h4 style={HORARY_TEXT.head}>痣记验证（身体印记比对）</h4>
            {(rad.moleHints || []).map((m, i) => (
              <p key={i} style={HORARY_TEXT.line}>
                ◦ {m.source}（{cn(m.sign)}）→ {Array.isArray(m.parts) ? m.parts.join("、") : m.parts}
                {m.side ? ` · ${m.side}` : ""}{m.frontBack ? ` · ${m.frontBack}` : ""}{m.updown ? ` · ${m.updown}` : ""}
              </p>
            ))}
          </>
        ) : null}
      </section>

      <section style={HORARY_TEXT.section} aria-label="卜卦征象" hidden={!!activeView && activeView !== "sig"}>
        <h3 style={HORARY_TEXT.head}>谁代表谁（征象星指派）</h3>
        <p style={HORARY_TEXT.line}>问卜者本人 = 命宫主星 <span className="tag">{cn(sig.querentKey)}</span> ＋ 月亮</p>
        <p style={HORARY_TEXT.line}>{sig.quesitedLabel || "所问之事"} = {sig.quesitedHouse ? `${sig.quesitedHouse}宫主 ` : ""}【{cn(sig.quesitedKey)}】</p>
        {sig.turned ? (
          <p style={HORARY_TEXT.line}>⟳ 转宫：第 {sig.turned.personHouse} 宫人的第 {sig.turned.radicalHouse} 宫事 → 本盘第 {sig.turned.turnedHouse} 宫（引擎已自动转宫）</p>
        ) : null}
        {sig.natural ? <p style={HORARY_TEXT.line}>自然征象星 = 【{cn(sig.natural)}】{sig.naturalPromoted ? "（已升 co-quesited）" : ""}</p> : null}
        {(sig.coSignificators || []).length ? (
          <p style={HORARY_TEXT.line}>用事宫内驻星：{(sig.coSignificators || []).map((k) => `【${cn(k)}】`).join("")}</p>
        ) : null}
        <p style={HORARY_TEXT.line}>此刻「时主星」= 【{cn(j.hourRuler)}】</p>
        {j.hourAgreement ? <p style={HORARY_TEXT.line}>{j.hourAgreement.agree ? "✓" : "·"} {j.hourAgreement.text}</p> : null}
        {j.almuten ? (
          <p style={HORARY_TEXT.line}>
            Almuten（逐度总管）：命度 = {(j.almuten.asc && j.almuten.asc.winners.map(cn).join("/")) || "暂无数据"}
            {j.almuten.quesitedCusp ? `；事项宫头 = ${j.almuten.quesitedCusp.winners.map(cn).join("/")}` : ""}
          </p>
        ) : null}
        {j.moonPromotion && j.moonPromotion.promote ? (
          <p style={HORARY_TEXT.line}>☽ 月亮升格条件命中：{j.moonPromotion.reasons.join("、")} → 判读时月亮可升为主象征。</p>
        ) : null}
        {sig.sharedRuler ? (
          <p style={HORARY_TEXT.line}>同主一星：命主与事项主同为【{cn(sig.sharedRuler.planet)}】{sig.sharedRuler.note ? ` · ${sig.sharedRuler.note}` : ""}</p>
        ) : null}
        {natural && (
          <div className={referenceLayout ? "horary-verdict-group" : undefined}>
            <h4 style={HORARY_TEXT.head}>自然象征 · {natural.cn} {natural.glyph}</h4>
            <p style={HORARY_TEXT.line}>人物：{natural.persons.join("、")}</p>
            <p style={HORARY_TEXT.line}>事物：{natural.things.join("、")}</p>
            {natural.note && <p style={HORARY_TEXT.note}>{natural.note}</p>}
          </div>
        )}
        <h4 style={HORARY_TEXT.head}>转宫（衍生宫速查）</h4>
        <p style={HORARY_TEXT.note}>「P 宫人物的第 T 宫事务」→ 本盘第 ((P+T−2) mod 12)+1 宫。</p>
        <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }} aria-label="转宫速查">
          <FieldSelect ariaLabel="转宫人物宫" value={turnP} onChange={setTurnP}
            options={[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(h => ({ value: h, label: `${h} 宫人物` }))} />
          <span>的</span>
          <FieldSelect ariaLabel="转宫事项宫" value={turnT} onChange={setTurnT}
            options={[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(h => ({ value: h, label: `第 ${h} 宫事` }))} />
          <span>= 本盘第 <b>{turnedHouseOf(turnP, turnT)}</b> 宫（宫主【{cn(((facts.houses || {})[turnedHouseOf(turnP, turnT)] || {}).ruler)}】）</span>
        </div>
        {(j.fixedStars || []).length ? (
          <>
            <h4 style={HORARY_TEXT.head}>恒星会合（≤{opts.fixedStarOrbMode === "byMagnitude" ? "按星等轨·王者≤5°" : `${String(opts.fixedStarOrb || 2)}°`}）</h4>
            {(j.fixedStars || []).map((s, i) => (
              <p key={i} style={{ ...HORARY_TEXT.line, ...(s.nature === "boost" ? HORARY_TEXT.pos : HORARY_TEXT.neg) }}>{s.nature === "boost" ? "★" : "⚠"} {s.point} 会合 {s.star}（{s.meaning}）</p>
            ))}
            {(() => {
              const rows: string[] = [];
              const probes: ReadonlyArray<readonly [string, string]> = [[sig.querentKey, "命主"], [sig.quesitedKey, "事项"], ["moon", "月亮"]];
              probes.forEach(([k, label]) => {
                const p = k ? (facts.planets || {})[k] : undefined;
                const hit = p?.chartId ? (j.backendStars || {})[p.chartId] : undefined;
                if (hit && hit.length) rows.push(`${label}·${cn(k)}：${hit.map((s) => `${s.cn || s.star}（差${s.orb.toFixed(1)}°）`).join("、")}`);
              });
              return rows.length ? <p style={HORARY_TEXT.note}>星历读数：{rows.join("；")}</p> : null;
            })()}
          </>
        ) : null}
        {(j.besiegement || []).length ? (
          <>
            <h4 style={HORARY_TEXT.head}>围攻详断（十六式）</h4>
            {(j.besiegement || []).map((b, i) => (
              <p key={i} style={{ ...HORARY_TEXT.line, ...(b.nature === "凶" ? HORARY_TEXT.neg : HORARY_TEXT.pos) }}>
                {b.nature === "凶" ? "⚔" : "☗"} {clsPlanetCnUI(b.target)} {b.kind || "围攻"}（{b.nature || ""}{b.severe ? "·重" : ""}{b.targetRetro ? "·被围者逆行" : ""}）：
                {(b.besiegers || []).map((x) => `${clsPlanetCnUI(x.id)}（${HORARY_ASPECT_CN[Math.abs(x.aspect)] || `${Math.abs(x.aspect)}°`} 差${typeof x.delta === "number" ? x.delta.toFixed(1) : "—"}°${x.retro ? "·逆" : ""}）`).join("＋")}
                {(b.defense || []).length ? `；协防：${(b.defense || []).map((d) => `${clsPlanetCnUI(d.id)}（${HORARY_ASPECT_CN[Math.abs(d.aspect)] || `${Math.abs(d.aspect)}°`}解${clsPlanetCnUI(d.against)}侧${d.strong ? "·有力" : ""}）`).join("、")}` : ""}
              </p>
            ))}
          </>
        ) : null}
        <h4 style={HORARY_TEXT.head}>各征象星力量</h4>
        <p style={HORARY_TEXT.note}>入庙旺=有力；落陷/游走/燃烧/逆行=无力或受损；角宫快而有力，果宫弱而拖延。</p>
        {Object.keys(j.conditions).map((k) => {
          const c = j.conditions[k];
          const role = k === sig.querentKey ? "（问卜者）" : (k === sig.quesitedKey ? `（${sig.quesitedLabel || "事项"}）` : (k === "moon" ? "（共同征象）" : ""));
          return (
            <div key={k} style={{ marginBottom: 6 }}>
              <p style={HORARY_TEXT.line}>{cn(k)}<span style={{ opacity: 0.7 }}>{role}</span> 力量 {c.score > 0 ? "+" : ""}{c.score}</p>
              <p style={{ ...HORARY_TEXT.note, opacity: 0.85 }}>{plainState(facts, k)}</p>
              {(c.findings || []).map((f, i) => (
                <p key={i} style={{ ...HORARY_TEXT.line, ...(f.polarity === "positive" ? HORARY_TEXT.pos : (f.polarity === "negative" ? HORARY_TEXT.neg : undefined)) }}>
                  {f.polarity === "positive" ? "▲" : (f.polarity === "negative" ? "▼" : "·")} {f.text_zh}
                </p>
              ))}
            </div>
          );
        })}
      </section>
    </>
  );
}
