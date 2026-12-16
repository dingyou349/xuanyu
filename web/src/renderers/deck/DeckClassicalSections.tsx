import { SectionHeader as SharedSectionHeader } from "@/components/shared/SectionHeader";
import { Card as SharedCard } from "@/components/ui/card";
import { INFO_CARD } from "@/components/shared/surfaces";
import type { CSSProperties, ReactNode } from "react";
import { astroSymbol } from "../astroClassical/AstroExtraCommon";
import { connectionPurityById } from "../../ai/original/astro/astroPatternOverview";
import {
  CLASSICAL_SECTIONS, DANGER, JADE, MUTED, SEASON_T, TYPE_COL, pn, sym,
  type ClassicalObject, type ClassicalTabDerivedData,
} from "./deckClassicalModel";

const EMPTY_STYLE: CSSProperties = { fontSize: 12, opacity: 0.6 };
const LINE_STYLE: CSSProperties = { fontSize: 12, lineHeight: 1.9 };
const BESIEGE_WRAP_STYLE: CSSProperties = { marginBottom: 8, lineHeight: 1.9 };
const BESIEGE_NATURE_STYLE: CSSProperties = { color: MUTED, fontSize: 11 };
const BESIEGE_LIST_STYLE: CSSProperties = { fontSize: 12.5, color: MUTED };
const BESIEGE_DEFENSE_STYLE: CSSProperties = { fontSize: 12, color: MUTED };

export function ClassicalSection({ prefix, section, description, navigable, children }: {
  prefix: string;
  section: keyof typeof CLASSICAL_SECTIONS;
  description: string;
  navigable: boolean;
  children: ReactNode;
}) {
  const id = `${prefix}-${section}`;
  const label = CLASSICAL_SECTIONS[section];
  return (
    <section id={id} className="classical-section-group" aria-label={label}>
      <SharedSectionHeader
        title={<span data-deck-section-title="" tabIndex={navigable ? -1 : undefined}>{label}</span>}
        description={description}
        titleAs="h4"
        className="deck-section-header"
      />
      {children}
    </section>
  );
}

export function ClassicalCard({ zh, en, children }: { zh: string; en: string; children: ReactNode }) {
  return (
    <SharedCard as="div" size="sm" className={`${INFO_CARD} classical-card`}>
      <SharedSectionHeader title={zh} description={en} titleAs="h4" className="classical-card-title" />
      {children}
    </SharedCard>
  );
}

export const ClassicalEmpty = ({ txt }: { txt: string }) => (
  <div className="xuanyu-empty-line" style={EMPTY_STYLE}>{txt}</div>
);

export const ClassicalLine = ({ children }: { children: ReactNode }) => (
  <div className="classical-line" style={LINE_STYLE}>{children}</div>
);

function ReferenceBody({ id, name, symbol }: { id?: string; name: string; symbol: string }) {
  return <span title={name}><span aria-hidden="true">{id ? astroSymbol(id) : symbol}</span><span className="sr-only">{name}</span></span>;
}

function PurityMark({ idA, idB, objects }: { idA?: string; idB?: string; objects: ClassicalObject[] }) {
  const purity = idA && idB ? connectionPurityById(idA, idB, objects) : null;
  return purity ? <span style={{ color: purity.pure ? JADE : DANGER }}> {purity.label}{purity.swap ? "·互换" : ""}</span> : null;
}

export function ClassicalConfigurationsCards({
  data,
  referenceLayout,
  hasReceptionList,
  hasMutualList,
}: {
  data: ClassicalTabDerivedData;
  referenceLayout: boolean;
  hasReceptionList: boolean;
  hasMutualList: boolean;
}) {
  const {
    objects, besiegement, selectedMutuals, selectedReceptions,
    nativeAttacks, nativeHouses, nativePlanets,
    attacks, houseClamps, planetClamps, encircle,
  } = data;

  return (
    <>
      <ClassicalCard zh="接纳" en="Reception">
        {referenceLayout && hasReceptionList ? (["正接纳", "邪接纳"] as const).map((kind) => (
          <div key={kind} role="group" aria-label={kind}>
            <div>{kind}：</div>
            {selectedReceptions.filter((item) => item.kind === kind).map((rItem, idx) => (
              <ClassicalLine key={`${kind}-${idx}`}>
                <ReferenceBody id={rItem.beneId} name={rItem.bene} symbol={rItem.symBene} />
                {kind === "邪接纳" ? ` (${rItem.referenceBeneDignity ?? rItem.beneDignity})` : null}
                {" 被 "}<ReferenceBody id={rItem.suppId} name={rItem.supp} symbol={rItem.symSupp} />
                {` 接纳 (${rItem.referenceSuppRules ?? rItem.suppRules})`}
                <PurityMark idA={rItem.beneId} idB={rItem.suppId} objects={objects} />
                {(rItem.referenceRefused ?? rItem.isRefused) ? " 拒绝" : null}
              </ClassicalLine>
            ))}
          </div>
        )) : selectedReceptions.length ? selectedReceptions.map((rItem, idx) => (
          <ClassicalLine key={`c-rec-${idx}`}>
            {rItem.symBene} {rItem.bene} 被 {rItem.symSupp} {rItem.supp} 接纳 {rItem.suppRules ? `(${rItem.suppRules})` : ""}
            {rItem.isRefused && <strong className="refusal-alert"> [拒绝]</strong>}
          </ClassicalLine>
        )) : <ClassicalEmpty txt="暂无接纳信息" />}
      </ClassicalCard>

      <ClassicalCard zh="互容" en="Mutual Reception">
        {referenceLayout && hasMutualList ? (["正互容", "邪互容"] as const).map((kind) => (
          <div key={kind} role="group" aria-label={kind}>
            <div>{kind}：</div>
            {selectedMutuals.filter((item) => item.kind === kind).map((m, idx) => (
              <ClassicalLine key={`${kind}-${idx}`}>
                <ReferenceBody id={m.idA} name={m.pA} symbol={m.symA} />{` (${m.referenceRuleA ?? m.ruleA}) 与 `}
                <ReferenceBody id={m.idB} name={m.pB} symbol={m.symB} />{` (${m.referenceRuleB ?? m.ruleB}) 互容`}
                <PurityMark idA={m.idA} idB={m.idB} objects={objects} />
              </ClassicalLine>
            ))}
          </div>
        )) : selectedMutuals.length ? selectedMutuals.map((m, idx) => (
          <ClassicalLine key={`c-mut-${idx}`}>
            {m.symA} {m.pA} 与 {m.symB} {m.pB} 互容 {m.ruleA ? `(${m.ruleA})` : ""}
          </ClassicalLine>
        )) : <ClassicalEmpty txt="暂无互容信息" />}
      </ClassicalCard>

      <ClassicalCard zh="光线围攻" en="Besiegement by Rays">
        {nativeAttacks.length ? nativeAttacks.map((a, idx) => (
          <ClassicalLine key={`c-atk-${idx}`}>
            {referenceLayout ? <>
              <ReferenceBody id={a.target} name={pn(a.target)} symbol={sym(a.target)} /> 被{" "}
              <ReferenceBody id={a.left.id} name={pn(a.left.id)} symbol={sym(a.left.id)} />{" "}
              {a.left.aspect != null && <span title={a.left.delta != null ? `误差${a.left.delta}` : undefined}>(通过{a.left.aspect}相位)</span>} 与{" "}
              <ReferenceBody id={a.right.id} name={pn(a.right.id)} symbol={sym(a.right.id)} />{" "}
              {a.right.aspect != null && <span title={a.right.delta != null ? `误差${a.right.delta}` : undefined}>(通过{a.right.aspect}相位)</span>} 围攻
            </> : <>
              <span className="cl-label surround">围攻</span> {sym(a.target)} {pn(a.target)} 被 {sym(a.left.id)} {pn(a.left.id)} 与 {sym(a.right.id)} {pn(a.right.id)} 围攻（{a.label}）
            </>}
          </ClassicalLine>
        )) : attacks.length ? attacks.map((s, idx) => (
          <ClassicalLine key={`c-atk-p-${idx}`}><span className="cl-label surround">围攻</span> {s.desc}</ClassicalLine>
        )) : <ClassicalEmpty txt="暂无围攻信息" />}
      </ClassicalCard>

      <ClassicalCard zh="围攻详断" en="Besiegement Analysis · 三围 / 势 / 极 / 救">
        {besiegement.length ? besiegement.map((b, i) => (
          <div key={`bsg-${i}`} className="classical-line" style={BESIEGE_WRAP_STYLE}>
            <div>
              <strong style={{ color: TYPE_COL[b.kind] || MUTED }}>{b.kind}</strong>
              <span style={BESIEGE_NATURE_STYLE}>（{b.nature}）</span>
              &emsp;{sym(b.target)} {pn(b.target)}
              {b.targetRetro ? <span style={{ color: DANGER, marginLeft: 4 }}>逆</span> : null}
              {b.severe ? <span style={{ color: DANGER, marginLeft: 4 }}>凶剧·见血</span> : null}
            </div>
            <div style={BESIEGE_LIST_STYLE}>
              {(b.besiegers || []).map((x, j) => (
                <span key={j} style={{ marginRight: 12 }}>
                  {sym(x.id)} {pn(x.id)}
                  <span style={{ marginLeft: 2 }}>{(x.season && SEASON_T[x.season]) || x.season || ""}</span>
                  {x.retro ? <span style={{ marginLeft: 2 }}>逆</span> : null}
                </span>
              ))}
            </div>
            {Array.isArray(b.defense) && b.defense.length ? (
              <div style={BESIEGE_DEFENSE_STYLE}>
                协防：{b.defense.map((y, k) => (
                  <span key={k} style={{ marginRight: 10 }}>
                    {sym(y.id)} {pn(y.id)} {y.byBody ? "以身作盾" : "遥光"}{y.strong ? "·强" : "·弱"}
                  </span>
                ))}
              </div>
            ) : null}
          </div>
        )) : <ClassicalEmpty txt="无围攻/围荣/围耀" />}
      </ClassicalCard>

      <ClassicalCard zh="夹宫" en="Enclosure by Houses">
        {nativeHouses.length ? nativeHouses.map((h, idx) => (
          <ClassicalLine key={`c-hs-${idx}`}>
            {referenceLayout ? <>
              <ReferenceBody id={h.left.id} name={pn(h.left.id)} symbol={sym(h.left.id)} /> 与{" "}
              <ReferenceBody id={h.right.id} name={pn(h.right.id)} symbol={sym(h.right.id)} /> 夹{" "}
              <ReferenceBody id={h.target} name={pn(h.target)} symbol={sym(h.target)} />
            </> : <><span className="cl-label surround">夹宫</span> {sym(h.left.id)} {pn(h.left.id)} 与 {sym(h.right.id)} {pn(h.right.id)} 夹 {pn(h.target)}</>}
          </ClassicalLine>
        )) : houseClamps.length ? houseClamps.map((s, idx) => (
          <ClassicalLine key={`c-hs-p-${idx}`}><span className="cl-label surround">夹宫</span> {s.desc}</ClassicalLine>
        )) : <ClassicalEmpty txt="暂无夹宫信息" />}
      </ClassicalCard>

      <ClassicalCard zh="夹星" en="Enclosure by Planets">
        {nativePlanets.length ? nativePlanets.map((pl, idx) => (
          <ClassicalLine key={`c-pl-${idx}`}>
            {referenceLayout ? <>
              <ReferenceBody id={pl.left} name={pn(pl.left)} symbol={sym(pl.left)} /> 与{" "}
              <ReferenceBody id={pl.right} name={pn(pl.right)} symbol={sym(pl.right)} /> 夹{" "}
              <ReferenceBody id={pl.target} name={pn(pl.target)} symbol={sym(pl.target)} />
            </> : <><span className="cl-label surround">夹星</span> {sym(pl.left)} {pn(pl.left)} 与 {sym(pl.right)} {pn(pl.right)} 夹 {pn(pl.target)}</>}
          </ClassicalLine>
        )) : planetClamps.length ? planetClamps.map((s, idx) => (
          <ClassicalLine key={`c-pl-p-${idx}`}><span className="cl-label surround">夹星</span> {s.desc}</ClassicalLine>
        )) : <ClassicalEmpty txt="暂无夹星信息" />}
      </ClassicalCard>

      <ClassicalCard zh="围绕" en="Encircled by Bodies">
        {encircle.length ? encircle.map((e, idx) => (
          <ClassicalLine key={`c-enc-${idx}`}>
            {referenceLayout ? <>
              <ReferenceBody id={e.left} name={pn(e.left)} symbol={sym(e.left)} /> 与{" "}
              <ReferenceBody id={e.right} name={pn(e.right)} symbol={sym(e.right)} /> 围绕{" "}
              <ReferenceBody id={e.mid} name={pn(e.mid)} symbol={sym(e.mid)} />
            </> : <>{sym(e.left)} {pn(e.left)} 与 {sym(e.right)} {pn(e.right)} 围绕 {sym(e.mid)} {pn(e.mid)}</>}
            <span style={{ color: MUTED, marginLeft: 6 }}>（跨 {e.span.toFixed(1)}°）</span>
          </ClassicalLine>
        )) : <ClassicalEmpty txt="无围绕（紧邻两侧星体跨度 ≥ 90°）" />}
      </ClassicalCard>
    </>
  );
}
