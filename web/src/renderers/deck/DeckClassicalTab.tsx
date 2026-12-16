import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { useId, useMemo, type CSSProperties } from "react";
import { DeckSectionIndex } from "./DeckSectionIndex";
import { astroSymbol } from "../astroClassical/AstroExtraCommon";
import { classicalValueOf } from "../astroClassical/classicalCommon";
import { AstroDispositorPanel } from "../astroClassical/AstroDispositorPanel";
import { AstroClassicalPanels } from "../astroClassical/AstroClassicalPanels";
import { AstroLifespanPanel } from "../astroClassical/AstroLifespanPanel";
import { AstroDodecaPanel } from "../astroClassical/AstroDodecaPanel";
import { monomoiriaTriplicityLord } from "./astroDeckConstants";
import { bodyPartsOf, degreePosition } from "../../ai/original/astro/bodyParts";
import {
  APOGEE_DIR, APOGEE_LIGHT, APOGEE_NUM, buildClassicalTabData, CLASSICAL_SECTIONS,
  GOLD, JADE, MONOMOIRIA_SYSTEM_OPTIONS, MUTED, PHASE_LABEL, PHASIS_EVENT_LABEL,
  QUALITY, QUALITY_COL, QUALITY_TIP, SPECIAL, SPECIAL_COL, SPECIAL_TIP, pn, sym,
  type ClassicalMutualItem, type ClassicalReceptionItem,
} from "./deckClassicalModel";
import {
  ClassicalCard as Card,
  ClassicalConfigurationsCards,
  ClassicalEmpty as Empty,
  ClassicalLine as Line,
  ClassicalSection,
} from "./DeckClassicalSections";

export interface DeckClassicalTabProps {
  mutualList: ClassicalMutualItem[];
  receptionList: ClassicalReceptionItem[];
  surroundItems: Array<{ tag: string; desc: string; ids?: string[] }>;
  parallelItems: Array<{ desc: string }>;
  antisciaItems: Array<{ desc: string }>;
  visibleStars?: string[];
  monomoiriaSystem: "chaldean" | "triplicity";
  setMonomoiriaSystem: (sys: "chaldean" | "triplicity") => void;
  chartData?: unknown;
  referenceLayout?: boolean;
  sectionIndex?: boolean;
}

const MANSION_ROW_STYLE: CSSProperties = { fontSize: 12, marginBottom: 2 };
const SPECIAL_TIP_STYLE: CSSProperties = { opacity: 0.6, fontSize: 11 };
const MONO_LABEL_STYLE: CSSProperties = { color: MUTED, marginRight: 6, fontSize: 12 };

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
  const data = buildClassicalTabData({
    chartData, mutualList, receptionList, surroundItems, visibleStars, referenceLayout,
  });
  const {
    hasObjects, isDiurnal, findObj,
    oobRows, phasisRows, joyRows, feralRows, apogeeRows,
    mansionRows, qualityRows, specialRows, bodyRows, degreeLords,
    parallelGroups, contraGroups, sectLight, sectBenefic, sectMalefic, sameSect, contraSect,
  } = data;

  return (
    <div className="deck-tab-content deck-classical-pane">
      {sectionIndex && <DeckSectionIndex name="古典分组" idPrefix={sectionId} sections={CLASSICAL_SECTIONS} />}
      <ClassicalSection {...sectionProps} section="configurations" description="Configurations">
        <ClassicalConfigurationsCards
          data={data}
          referenceLayout={referenceLayout}
          hasReceptionList={receptionList.length > 0}
          hasMutualList={mutualList.length > 0}
        />
        <AstroDispositorPanel value={value} />
      </ClassicalSection>

      <ClassicalSection {...sectionProps} section="aspects" description="Aspect Dynamics">
        <Card zh="纬照" en="Declination Parallel">
          {parallelGroups.length || contraGroups.length ? <>
            {parallelGroups.map((ids, idx) => (
              <Line key={`c-par-${idx}`}>
                <span style={{ color: MUTED }}>平行星体 {idx + 1}</span>　
                {ids.map((id, i) => {
                  const decl = findObj(id)?.decl;
                  return (
                    <span key={`${id}-${i}`} title={decl != null ? `赤纬：${Math.round(Number(decl) * 1000) / 1000}度` : undefined}>
                      {sym(id)} {pn(id)}　
                    </span>
                  );
                })}
              </Line>
            ))}
            {contraGroups.map(([id, ids]) => (
              <Line key={`c-contra-${id}`}>
                <span style={{ color: MUTED }}>相对 {sym(id)} {pn(id)} 星体</span>　
                {ids.map((other, i) => {
                  const decl = findObj(other)?.decl;
                  return (
                    <span key={`${other}-${i}`} title={decl != null ? `赤纬：${Math.round(Number(decl) * 1000) / 1000}度` : undefined}>
                      {sym(other)} {pn(other)}　
                    </span>
                  );
                })}
              </Line>
            ))}
          </> : parallelItems.length ? parallelItems.map((p, idx) => (
            <Line key={`c-par-${idx}`}>{p.desc}</Line>
          )) : <Empty txt="暂无纬照（同/反赤纬）" />}
        </Card>
      </ClassicalSection>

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
              {sym(o.id)} {pn(o.id)} {(o.phase && PHASE_LABEL[o.phase]) || o.phase}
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
              <span style={{ color: o.apogeeDir === "rising" ? GOLD : JADE }}>{(o.apogeeDir && APOGEE_DIR[o.apogeeDir]) || o.apogeeDir}</span>
              {o.numberTrend ? <span style={{ color: MUTED, marginLeft: 8 }}>{APOGEE_NUM[o.numberTrend] || ""}</span> : null}
              {o.lightTrend ? <span style={{ color: MUTED, marginLeft: 8 }}>{APOGEE_LIGHT[o.lightTrend] || ""}</span> : null}
            </Line>
          )) : <Empty txt="暂无" />}
        </Card>

        <AstroLifespanPanel value={value} parts={["status"]} />
      </ClassicalSection>

      <ClassicalSection {...sectionProps} section="degrees" description="Degrees">
        <Card zh="月站" en="Lunar Mansions">
          {mansionRows.length ? mansionRows.map((o) => (
            <div key={`mn-${o.id}`} style={MANSION_ROW_STYLE}>
              <span style={{ color: MUTED }}>{o.id === "Moon" ? "月亮宿" : "上升宿"}：</span>
              第{o.mansion?.idx}宿 {o.mansion?.cn}
              <span style={{ color: MUTED }}>（{o.mansion?.nature} · {o.mansion?.use}）</span>
            </div>
          )) : <Empty txt="暂无月站（回归制，与恒星制 Nakshatra 并存）" />}
        </Card>

        <Card zh="度数性质" en="Light / Dark / Empty / Smoky · Gender Degrees">
          {qualityRows.length ? qualityRows.map((o) => (
            <Line key={`dq-${o.id}`}>
              {sym(o.id)} {pn(o.id)}&nbsp;
              <span style={{ color: (o.degreeQuality && QUALITY_COL[o.degreeQuality]) || MUTED }}>
                {(o.degreeQuality && QUALITY[o.degreeQuality]) || o.degreeQuality}
              </span>
              <span style={{ color: MUTED, marginLeft: 6 }}>{(o.degreeQuality && QUALITY_TIP[o.degreeQuality]) || ""}</span>
              {o.degreeGender ? <span style={{ color: MUTED, marginLeft: 8 }}>· {o.degreeGender === "masculine" ? "阳性度" : "阴性度"}</span> : null}
            </Line>
          )) : <Empty txt="暂无" />}
        </Card>

        <Card zh="特殊度数" en="Pitted / Azemene / Fortune Degrees">
          {specialRows.length ? specialRows.map((o) => {
            const tags = o.specialDegree ? Object.keys(o.specialDegree).filter((k) => o.specialDegree?.[k]) : [];
            if (!tags.length) return null;
            return (
              <Line key={`sd-${o.id}`}>
                {sym(o.id)} {pn(o.id)}&nbsp;
                {tags.map((k) => (
                  <span key={k} style={{ color: SPECIAL_COL[k] || MUTED, marginRight: 8 }}>
                    {SPECIAL[k] || k}<span style={SPECIAL_TIP_STYLE}>（{SPECIAL_TIP[k]}）</span>
                  </span>
                ))}
              </Line>
            );
          }) : <Empty txt="无行星落陷度/慢病/增福度" />}
        </Card>

        <Card zh="度数主星" en="Degree Lords · Monomoiria / Ninth / Face / Darijan">
          <div style={{ marginBottom: 6, display: "flex", alignItems: "center", flexWrap: "wrap" }}>
            <span style={MONO_LABEL_STYLE}>单度体系</span>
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
              ? monomoiriaTriplicityLord(o.lon, isDiurnal) || undefined : o.monomoiria;
            const lord = (label: string, id?: string) => (
              <span aria-label={`${label} ${id ? pn(id) : "无"}`}>
                <span style={{ color: MUTED }}>{label}</span>&nbsp;{id ? astroSymbol(id) : "—"}&ensp;
              </span>
            );
            return (
              <Line key={`mono-${o.id}`}>
                {sym(o.id)} {pn(o.id)}&emsp;{lord("单度", mono)}{lord("九分", o.ninthPart)}{lord("面", o.dignities?.face)}{lord("Darijan", o.darijan)}
              </Line>
            );
          }) : <Empty txt="暂无" />}
        </Card>

        <AstroDodecaPanel value={value} />
      </ClassicalSection>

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

      <ClassicalSection {...sectionProps} section="lifespan" description="Lifespan">
        <AstroLifespanPanel value={value} parts={["method", "life", "medical", "timeline"]} />
      </ClassicalSection>

      <ClassicalSection {...sectionProps} section="derivations" description="Derivations">
        <AstroClassicalPanels chartData={chartData} />
      </ClassicalSection>
    </div>
  );
}
