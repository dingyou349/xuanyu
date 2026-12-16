import { Table as SharedTable } from "@/components/ui/table";
import { buildAntisciaTable } from "../../platform/horary/antisciaTable.js";
import {
  CHALDEAN_SEQ, ANG_CN,
  cn, classicalReception, dignCn, hasRefuse, pGlyph,
} from "../../platform/horary/horaryCore.js";
import {
  HORARY_ASPECT_CN,
  HORARY_SEVEN,
  HORARY_TEXT,
  type HoraryJudgment,
} from "./horaryTypes";

interface AntisciaRow {
  key: string;
  cn: string;
  antiText: string;
  antiHits: string[];
  contraText: string;
  contraHits: string[];
}

interface ReceptionItem {
  beneficiary: string;
  supplier: string;
  supplierRulerShip?: string[];
}

interface MutualReceptionItem {
  planetA?: { id?: string; rulerShip?: string[] };
  planetB?: { id?: string; rulerShip?: string[] };
}

interface ClassicalReceptionBundle {
  recNormal: ReceptionItem[];
  recAbnormal: ReceptionItem[];
  mutNormal: MutualReceptionItem[];
  mutAbnormal: MutualReceptionItem[];
}

const THIRDS_TEXT: Record<string, string> = {
  all: "三颗全安全 → 大致可圆满达成",
  "2/3": "两颗安全 → 约完成三分之二",
  "1/3": "一颗安全 → 约完成三分之一",
  none: "皆不安全 → 难成 / 易败坏",
};

const TIMING_VARIANT_TEXT: Record<string, string> = {
  applied: "看被入相星",
  byHouse: "按宫（皆果→天/皆续→周/皆角→月）",
};

export function HoraryJudgmentDetails({
  j, opts, activeView, referenceLayout,
}: {
  j: HoraryJudgment;
  opts: Record<string, unknown>;
  activeView?: string;
  referenceLayout: boolean;
}) {
  const perf = j.perfection;
  const facts = j.facts;
  const cls = classicalReception(j.facts ? j.facts.result : null) as ClassicalReceptionBundle;
  const angCnMap = ANG_CN as Record<string, string>;
  const chaldeanSeq = CHALDEAN_SEQ as string[];
  const antisciaRows = buildAntisciaTable(facts, opts.antisciaOrb) as AntisciaRow[];

  return (
    <>
      <section style={HORARY_TEXT.section} aria-label="卜卦完成" hidden={!!activeView && activeView !== "perfection"}>
        <h3 style={HORARY_TEXT.head}>完成法（命中的完成 / 破坏）</h3>
        {perf ? perf.detail.map((d, i) => <p key={i} style={HORARY_TEXT.line}>· {d}</p>)
          : <p style={HORARY_TEXT.line}>征象星不全，无法判断完成法。</p>}
        <h4 style={HORARY_TEXT.head}>月亮的故事（过去 → 未来）</h4>
        {(j.moonStory.separating || []).slice(0, 2).map((a, i) => (
          <p key={`s${i}`} style={HORARY_TEXT.line}>↤ 月 刚离开 {cn(a.other)}（{HORARY_ASPECT_CN[a.angle]}，已过 {a.orb.toFixed(1)}°）</p>
        ))}
        {(j.moonStory.applying || []).length
          ? (j.moonStory.applying || []).slice(0, 3).map((a, i) => (
            <p key={`a${i}`} style={{ ...HORARY_TEXT.line, ...(a.nature === "positive" ? HORARY_TEXT.pos : (a.nature === "negative" ? HORARY_TEXT.neg : undefined)) }}>↦ 月 接下来会 {cn(a.other)}（{HORARY_ASPECT_CN[a.angle]}，还差 {a.orb.toFixed(1)}°）</p>
          ))
          : <p style={HORARY_TEXT.line}>月亮接下来无主相位（空亡）。</p>}
        {(j.moonStory.immediate || []).length ? (
          <p style={HORARY_TEXT.note}>最近的入相位：{(j.moonStory.immediate || []).slice(0, 4).map((a) => `${cn(a.other)} ${HORARY_ASPECT_CN[a.angle]} 差${a.orb.toFixed(1)}°`).join("；")}</p>
        ) : null}
        {j.moonFinal ? (
          <p style={HORARY_TEXT.line}>◑ 本座终局相位：与 {cn(j.moonFinal.other)} 成{HORARY_ASPECT_CN[j.moonFinal.angle]}（约 {j.moonFinal.tDays} 天后精确）→ 事之收尾{j.moonFinal.angle === 90 || j.moonFinal.angle === 180 ? "偏凶" : "偏吉"}。</p>
        ) : null}
        <h4 style={HORARY_TEXT.head}>相位全览（七政之间）</h4>
        {(j.allAspects || []).length
          ? (j.allAspects || []).map((a, i) => (
            <p key={i} style={{ ...HORARY_TEXT.line, ...(a.nature === "positive" ? HORARY_TEXT.pos : (a.nature === "negative" ? HORARY_TEXT.neg : undefined)) }}>
              {a.applying ? "↦" : "↤"} {cn(a.a)} {HORARY_ASPECT_CN[a.angle]} {cn(a.b)} · {a.applying ? "入相" : "出相"} · 差 {a.orb.toFixed(1)}°{a.exact ? " · 正相位！" : ""}
            </p>
          ))
          : <p style={HORARY_TEXT.line}>七政之间暂无成相。</p>}
        <h4 style={HORARY_TEXT.head}>完成度（三分法则）</h4>
        <p style={HORARY_TEXT.line}>安全 {j.thirds.count}/{j.thirds.total} → {THIRDS_TEXT[j.thirds.fraction] || j.thirds.fraction}</p>
        {opts.antiscia !== false && (
          <div className={referenceLayout ? "horary-verdict-group" : undefined}>
            <h4 style={HORARY_TEXT.head}>映点 / 对映点全表</h4>
            <p style={HORARY_TEXT.note}>映点代表隐藏联结，对映点代表对立；命中按当前容许度计算。</p>
            <SharedTable density="compact" containerProps={{ style: { overflowX: "auto" } }} aria-label="映点与对映点" style={{ width: "100%" }}>
              <thead><tr><th scope="col">星</th><th scope="col">映点</th><th scope="col">命中</th><th scope="col">对映点</th><th scope="col">命中</th></tr></thead>
              <tbody>{antisciaRows.map((row) => (
                <tr key={row.key}>
                  <th scope="row">{row.cn}</th><td>{row.antiText}</td><td>{row.antiHits.join("、") || "—"}</td>
                  <td>{row.contraText}</td><td>{row.contraHits.join("、") || "—"}</td>
                </tr>
              ))}</tbody>
            </SharedTable>
          </div>
        )}
      </section>

      <section style={HORARY_TEXT.section} aria-label="卜卦古典" hidden={!!activeView && activeView !== "reception"}>
        <h3 style={HORARY_TEXT.head}>古典 · 接纳与逐星尊贵</h3>
        <h4 style={HORARY_TEXT.head}>接纳关系</h4>
        {cls.recNormal.length || cls.recAbnormal.length ? (
          <>
            {cls.recNormal.map((it, i) => (
              <p key={`rn${i}`} style={{ ...HORARY_TEXT.line, ...HORARY_TEXT.pos }}>✦ {pGlyph(it.beneficiary)} 被 {pGlyph(it.supplier)} 接纳（{dignCn(it.supplierRulerShip)}）{hasRefuse(it.supplierRulerShip) ? <span style={HORARY_TEXT.neg}> · 拒绝</span> : null}</p>
            ))}
            {cls.recAbnormal.map((it, i) => (
              <p key={`ra${i}`} style={HORARY_TEXT.line}>◦ {pGlyph(it.beneficiary)} 被 {pGlyph(it.supplier)} 接纳（{dignCn(it.supplierRulerShip)}）{hasRefuse(it.supplierRulerShip) ? <span style={HORARY_TEXT.neg}> · 拒绝</span> : null}</p>
            ))}
          </>
        ) : <p style={HORARY_TEXT.line}>七政之间暂无接纳关系。</p>}
        <h4 style={HORARY_TEXT.head}>互容（Mutual Reception）</h4>
        {cls.mutNormal.length || cls.mutAbnormal.length ? (
          <>
            {cls.mutNormal.map((m, i) => (
              <p key={`mn${i}`} style={{ ...HORARY_TEXT.line, ...HORARY_TEXT.pos }}>⇄ {pGlyph((m.planetA || {}).id)}（{dignCn((m.planetA || {}).rulerShip)}） 与 {pGlyph((m.planetB || {}).id)}（{dignCn((m.planetB || {}).rulerShip)}） 互容</p>
            ))}
            {cls.mutAbnormal.map((m, i) => (
              <p key={`ma${i}`} style={HORARY_TEXT.line}>⇄ {pGlyph((m.planetA || {}).id)}（{dignCn((m.planetA || {}).rulerShip)}） 与 {pGlyph((m.planetB || {}).id)}（{dignCn((m.planetB || {}).rulerShip)}） 互容</p>
            ))}
          </>
        ) : <p style={HORARY_TEXT.line}>无互容。</p>}
        <h4 style={HORARY_TEXT.head}>逐星必然尊贵明细</h4>
        <SharedTable density="compact" aria-label="逐星必然尊贵明细" style={{ width: "100%" }}>
          <thead><tr style={{ opacity: 0.7, textAlign: "left" }}><th>星</th><th>落座</th><th>尊贵 token</th><th>计分</th></tr></thead>
          <tbody>
            {HORARY_SEVEN.filter((k) => facts.planets[k]).map((k) => {
              const p = facts.planets[k];
              return (
                <tr key={k}>
                  <td>{cn(k)}</td>
                  <td>{cn(p.sign)} {p.signlon !== undefined ? `${p.signlon.toFixed(1)}°` : ""}</td>
                  <td>{(p.selfDignity || []).length ? dignCn(p.selfDignity) : (p.peregrine ? "游走（无尊贵）" : "—")}</td>
                  <td>{p.dignityScore > 0 ? "+" : ""}{p.dignityScore}</td>
                </tr>
              );
            })}
          </tbody>
        </SharedTable>
        <p style={HORARY_TEXT.note}>本档三分制口径：{j.tripSystem === "dorothean" ? "三主制（含参与主，水象日主取金星）" : "简约制（水象三分主取火星）"}。</p>
        {opts.accidentalMode === "lilly" ? (
          <>
            <h4 style={HORARY_TEXT.head}>偶然尊贵满分表（±38）</h4>
            {Object.keys(j.conditions).filter((k) => j.conditions[k].accidental).map((k) => {
              const a = j.conditions[k].accidental!;
              return (
                <p key={k} style={HORARY_TEXT.line}>
                  <b>{cn(k)}</b> 合计 {a.total > 0 ? "+" : ""}{a.total}：{a.items.map((it) => it.text_zh).join("；")}
                </p>
              );
            })}
          </>
        ) : null}
      </section>

      <section style={HORARY_TEXT.section} aria-label="卜卦时空" hidden={!!activeView && activeView !== "timing"}>
        <h3 style={HORARY_TEXT.head}>何时（应期）</h3>
        <p style={HORARY_TEXT.line}>{j.timing ? j.timing.text : "无准确相位，应期不定（多半不成或需另择时）。"}</p>
        {j.timing && j.timing.variant ? (
          <p style={HORARY_TEXT.note}>变体：{TIMING_VARIANT_TEXT[j.timing.variant] || j.timing.variant}（基准星 {cn(j.timing.baseKey)}）</p>
        ) : null}
        {(j.timing?.modifiers || []).map((m, i) => <p key={i} style={HORARY_TEXT.line}>↺ {m}</p>)}
        {j.timing && j.timing.adjustedQuantity !== undefined ? <p style={HORARY_TEXT.line}>修正后数目：约 <b>{j.timing.adjustedQuantity}</b> {j.timing.unit}（单位种类不变）</p> : null}
        {j.timing && j.timing.secondLaw ? <p style={HORARY_TEXT.note}>{j.timing.secondLaw.text}</p> : null}
        <h4 style={HORARY_TEXT.head}>何处（方位）</h4>
        <p style={HORARY_TEXT.line}>{j.queries.where ? `${j.queries.where.dir}（${j.queries.where.terrain}），距离${j.queries.where.distance}` : "本问题无方位指示。"}</p>
        <h4 style={HORARY_TEXT.head}>行星时（不等长时全表）</h4>
        <p style={HORARY_TEXT.line}>日主星 = 【{cn(facts.meta.dayRuler)}】；当前时主星 = 【{cn(j.hourRuler)}】</p>
        {facts.meta.dayRuler ? (
          <SharedTable density="compact" aria-label="行星时序次表" style={{ width: "100%" }}>
            <thead><tr style={{ opacity: 0.7, textAlign: "left" }}><th>时序</th>{Array.from({ length: 12 }, (_, i) => <th key={i}>{i + 1}</th>)}</tr></thead>
            <tbody>
              {[0, 12].map((base) => {
                const d0 = chaldeanSeq.indexOf(facts.meta.dayRuler!);
                return (
                  <tr key={base}>
                    <td style={{ opacity: 0.7 }}>{base === 0 ? "昼(日出起)" : "夜(日落起)"}</td>
                    {Array.from({ length: 12 }, (_, i) => {
                      const ruler = chaldeanSeq[(d0 + base + i) % 7];
                      return <td key={i} style={{ fontWeight: ruler === j.hourRuler ? 700 : 400 }}>{String(cn(ruler)).replace("星", "")}</td>;
                    })}
                  </tr>
                );
              })}
            </tbody>
          </SharedTable>
        ) : null}
        {j.lots ? (
          <>
            <h4 style={HORARY_TEXT.head}>阿拉伯点（{j.lots.extended ? "核心可靠集" : "福点 / 精神点"}）</h4>
            <p style={HORARY_TEXT.note}>福点昼夜公式按流派取（{j.lots.convention}）。</p>
            <p style={HORARY_TEXT.line}>福点：{j.lots.fortune.signCn}座 {j.lots.fortune.signlon.toFixed(1)}°{j.lots.fortune.dispCn ? `，定位星【${j.lots.fortune.dispCn}】` : ""}</p>
            <p style={HORARY_TEXT.line}>精神点：{j.lots.spirit.signCn}座 {j.lots.spirit.signlon.toFixed(1)}°{j.lots.spirit.dispCn ? `，定位星【${j.lots.spirit.dispCn}】` : ""}</p>
            {(j.lots.extended || []).filter((l) => l.id !== "fortune" && l.id !== "spirit").length ? (
              <SharedTable density="compact" aria-label="阿拉伯点全集" style={{ width: "100%" }}>
                <thead><tr style={{ opacity: 0.7, textAlign: "left" }}><th>点</th><th>位置</th><th>定位星</th><th>用途</th></tr></thead>
                <tbody>
                  {(j.lots.extended || []).filter((l) => l.id !== "fortune" && l.id !== "spirit").map((l) => (
                    <tr key={l.id}>
                      <td>{l.cn}</td>
                      <td>{l.signCn}座 {l.signlon.toFixed(1)}°</td>
                      <td>{l.dispCn || "—"}</td>
                      <td style={{ opacity: 0.75 }}>{l.use}</td>
                    </tr>
                  ))}
                </tbody>
              </SharedTable>
            ) : null}
          </>
        ) : null}
        <h4 style={HORARY_TEXT.head}>各征象星角续果</h4>
        {HORARY_SEVEN.filter((k) => facts.planets[k]).map((k) => (
          <p key={k} style={HORARY_TEXT.line}>{cn(k)}：{angCnMap[facts.planets[k].angularity] || "暂无数据"}（第 {facts.planets[k].house || "?"} 宫）</p>
        ))}
      </section>

      <section style={HORARY_TEXT.section} aria-label="卜卦描述" hidden={!!activeView && activeView !== "describe"}>
        <h3 style={HORARY_TEXT.head}>描述（征象星落座 · Sibly 84 条）</h3>
        {(j.describe || []).length
          ? (j.describe || []).map((d, i) => (
            <p key={i} style={HORARY_TEXT.line}><b>{d.role}：{d.title}</b>{d.temper ? `（性情${d.temper}）` : ""} — {d.body}</p>
          ))
          : <p style={HORARY_TEXT.line}>本问题类别暂无人物/事物描述。</p>}
        {j.topic ? (
          <>
            <h4 style={HORARY_TEXT.head}>专题深化 · {j.topic.title}</h4>
            {j.topic.lines.map((t, i) => (
              <p key={i} style={{ ...HORARY_TEXT.line, ...(t.polarity === "positive" ? HORARY_TEXT.pos : (t.polarity === "negative" ? HORARY_TEXT.neg : undefined)) }}>
                {t.polarity === "positive" ? "▲" : (t.polarity === "negative" ? "▼" : "·")} {t.text}
              </p>
            ))}
          </>
        ) : null}
        {j.theft ? (
          <>
            <h4 style={HORARY_TEXT.head}>盗窃 / 失物（11 步）</h4>
            <p style={HORARY_TEXT.note}>失主＝命主＋月亮；盗贼＝7宫主【{cn(j.theft.thief)}】；赃物＝2宫主【{cn(j.theft.obj)}】；藏匿地＝4宫。</p>
            {j.theft.steps.map((s, i) => (
              <p key={i} style={{ ...HORARY_TEXT.line, ...(s.polarity === "positive" ? HORARY_TEXT.pos : (s.polarity === "negative" ? HORARY_TEXT.neg : undefined)) }}>
                <b>{s.label}</b> {s.text}
              </p>
            ))}
          </>
        ) : null}
      </section>
    </>
  );
}
