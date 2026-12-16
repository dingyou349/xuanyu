import { Table as SharedTable } from "@/components/ui/table";
import { ZodiacGlyph } from "../astro/ZodiacGlyph";
import { PlanetIcon } from "../../components/shared/PlanetIcon";
import { MotionIcon } from "../../components/shared/AspectIcon";
import type { ReactNode } from "react";
import { usePlanetListStyle } from "../astroSettings/astroInfoDisplayStore";
import * as AstroConst from "../astroClassical/astroConst.js";
import { termsTableForVariant } from "../astroClassical/hellenisticData.js";
import {
  AstroMsg,
  AstroMsgCN,
  EGYPTIAN_TERMS,
  TERMS_TABLES_BY_VARIANT,
  type AstroTermsTable,
} from "../astro/astroClassicalBridge";
import { asNullableRecord, asRecord, type AstroRawObjectLike } from "../astro/astroTypes";
import {
  DeckLotsSection,
  getAzimuthStr,
  getDignityText,
  getObjectsText,
  glyphOf,
  labelOf,
  NAK_LORD_CN,
  normalizePlanet,
  PLANET_PHASE_LABEL,
  PLANET_PHASIS_EVENT_LABEL,
  PlanetEntry,
  round3,
  Row,
  SignDegBlock,
  splitDegree,
  StarsBlock,
  whichTerm,
  type DeckPlanetObject,
  type FixedStarTuple,
  type NakshatraInfo,
  type OrientOccidentEntry,
} from "./DeckPlanetsHelpers";

export interface DeckPlanetsTabProps {
  planets: AstroRawObjectLike[];
  chartData?: unknown;
  showLots?: boolean;
  compactEntries?: boolean;
  activePlanetId?: string | null;
  onSelectPlanet?: (id: string) => void;
  onHoverPlanet?: (id: string | null) => void;
}

const LIST_OBJECTS = (AstroConst.LIST_OBJECTS || []) as string[];
const LOTS_IDS = (AstroConst.LOTS || []) as string[];

export function DeckPlanetsTab({
  planets,
  chartData,
  showLots = true,
  compactEntries = false,
  activePlanetId = null,
  onSelectPlanet,
  onHoverPlanet,
}: DeckPlanetsTabProps) {
  const listStyle = usePlanetListStyle();
  const env = asRecord(chartData);
  const r = asRecord(env.result);
  const c = asRecord(r.chart);
  const params = asNullableRecord(env.params) ?? asRecord(r.params);
  const isDiurnal = c.isDiurnal ?? r.isDiurnal;

  const typedPlanets = planets as DeckPlanetObject[];
  const cardPlanets: DeckPlanetObject[] = LIST_OBJECTS.length
    ? LIST_OBJECTS.map((id) => typedPlanets.find((p) => (p.id || p.name) === id)).filter((p): p is DeckPlanetObject => Boolean(p))
    : typedPlanets;

  const termsTable = termsTableForVariant(
    params.termsVariant,
    !!isDiurnal,
    TERMS_TABLES_BY_VARIANT,
    EGYPTIAN_TERMS,
    params,
  ) as AstroTermsTable;

  const starsMap: Record<string, FixedStarTuple[]> = {};
  if (Array.isArray(c.stars)) {
    for (const raw of c.stars) {
      const s = asNullableRecord(raw);
      if (s && typeof s.id === "string" && Array.isArray(s.stars)) {
        starsMap[s.id] = s.stars as FixedStarTuple[];
      }
    }
  }
  const orientOccident = asRecord(c.orientOccident) as Record<string, OrientOccidentEntry | undefined>;
  const naksMap = (asNullableRecord(c.nakshatras) ?? asRecord(r.nakshatras)) as Record<string, NakshatraInfo | undefined>;

  let lotsList: DeckPlanetObject[] = [];
  if (chartData && showLots) {
    const objMap: Record<string, DeckPlanetObject> = {};
    if (Array.isArray(c.objects)) {
      for (const raw of c.objects) {
        const o = raw as DeckPlanetObject | null;
        if (o && typeof o.id === "string") objMap[o.id] = o;
      }
    }
    for (const src of [r.lots, c.lots, c.pars]) {
      if (Array.isArray(src)) {
        for (const raw of src) {
          const o = raw as DeckPlanetObject | null;
          if (o && typeof o.id === "string") objMap[o.id] = o;
        }
      }
    }
    lotsList = LOTS_IDS
      .map((id) => objMap[id])
      .filter((o): o is DeckPlanetObject => Boolean(o && typeof o.lon === "number"));
  }

  return (
    <div className="deck-tab-content deck-planets-pane">
      <div className="deck-planets-scroll" role="region" aria-label="行星信息列表" tabIndex={0}>
        {listStyle === "glyphOnly" ? (
          <div className="deck-planets-glyphs" aria-label="行星符号列表">
            {cardPlanets.map((p) => {
              const id = p.id || p.name || "";
              const { sign } = normalizePlanet(p);
              return (
                <span key={id} title={labelOf(id)} className="inline-flex items-center gap-0.5">
                  <PlanetIcon planet={id} size={15} fallback={<span className="astro-glyph">{glyphOf(id)}</span>} />
                  <ZodiacGlyph sign={sign} size={14} />
                </span>
              );
            })}
          </div>
        ) : listStyle === "degreeOnly" ? (
          <div className="deck-planets-degrees" aria-label="行星度数列表">
            {cardPlanets.map((p) => {
              const id = p.id || p.name || "";
              const { sign, signlon } = normalizePlanet(p);
              const sd = splitDegree(signlon);
              return (
                <div key={id} className="deck-planet-degree-row">
                  <PlanetIcon planet={id} size={15} fallback={<span className="astro-glyph">{glyphOf(id)}</span>} />
                  <span>{labelOf(id)}</span>
                  <span>
                    {AstroMsgCN[sign] || sign} {sd[0]}˚{sd[1]}′
                    {typeof p.lonspeed === "number" && p.lonspeed < 0 ? <> <MotionIcon motion="retrograde" size={11} /></> : ""}
                  </span>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="deck-planets-grouped">
            {cardPlanets.map((p) => {
              const id = p.id || p.name || "";
              const { sign, signlon } = normalizePlanet(p);
              const signdeg = splitDegree(signlon);

              const lonspeed = typeof p.lonspeed === "number" ? p.lonspeed : null;
              let speed: string | null = null;
              if (lonspeed !== null) {
                speed = Math.round(lonspeed * 1000) / 1000 + "度";
                if (lonspeed < 0) speed = speed + "；逆行";
                const meanSpeed = Number(p.meanSpeed);
                const deltaSpeed = Math.abs(lonspeed - meanSpeed);
                if (deltaSpeed > 1) {
                  speed = speed + (lonspeed > meanSpeed ? "; 快速" : "; 慢速");
                } else if (lonspeed < 0.003 && lonspeed > 0) {
                  speed = speed + "; 停滞";
                } else {
                  speed = speed + "; 平均";
                }
              }

              let dignities = getDignityText(p.selfDignity);
              if (dignities) {
                if (p.hayyiz && p.hayyiz !== "None") {
                  dignities = dignities + ", " + (AstroMsg[p.hayyiz] || p.hayyiz);
                }
                if (p.isVOC) dignities = dignities + ", 空亡";
              }

              let govern: ReactNode = null;
              if (p.governSign) {
                govern = AstroMsg[p.governSign] || p.governSign;
                if (Array.isArray(p.governPlanets) && p.governPlanets.length > 0) {
                  govern = govern + " , " + getObjectsText(p.governPlanets);
                }
              }

              let occiTxt: string | null = null;
              let orienTxt: string | null = null;
              const oo = orientOccident[id];
              if (oo) {
                occiTxt = getObjectsText((oo.occidental || []).map((it) => it.id));
                orienTxt = getObjectsText((oo.oriental || []).map((it) => it.id));
              }

              const nak = naksMap[id] ?? null;
              const stars = starsMap[id];
              const apt = p.antisciaPoint || null;
              const capt = p.cantisciaPoint || null;
              const houseKey = p.house != null ? String(p.house) : "";

              return (
                <PlanetEntry
                  key={id}
                  id={id}
                  compact={compactEntries}
                  active={activePlanetId === id}
                  onSelect={onSelectPlanet}
                  onHover={onHoverPlanet}
                  sign={sign}
                  degree={signdeg[0]}
                  minute={signdeg[1]}
                >
                  <SharedTable density="compact" wrap={compactEntries} containerProps={{ role: "region", tabIndex: 0, "aria-label": "数据表，可横向滚动" }} className="deck-planets-table">
                    <tbody>
                      <Row label="落座">
                        <div>
                          <span>{signdeg[0] + "º"}</span>
                          <ZodiacGlyph sign={sign} label={AstroMsgCN[sign] || sign} />
                          <span>{signdeg[1] + "'；"}</span>
                          <span className="astro-glyph">
                            位于&nbsp;{whichTerm(sign, signdeg[0], termsTable)}&nbsp;界
                          </span>
                          {signdeg[0] === 29 ? <span>；位于歧度。</span> : null}
                          {p.isViaCombust ? <span>位于燃烧之路</span> : null}
                          {p.isViaRepression ? <span>位于压抑之路</span> : null}
                        </div>
                      </Row>
                      <Row label="落宫">{AstroMsg[houseKey] || houseKey || "—"}</Row>
                      {nak ? (
                        <Row label="月宿">
                          {`${nak.index}. ${nak.name}（${nak.label}）P${nak.pada}`}
                          {" · 宿主"}
                          {(nak.lord && NAK_LORD_CN[nak.lord]) || nak.lord}
                        </Row>
                      ) : null}
                      <Row label="映点">
                        {apt ? <SignDegBlock sign={apt.sign} signlon={apt.signlon} termsTable={termsTable} /> : "—"}
                      </Row>
                      <Row label="反映点">
                        {capt ? <SignDegBlock sign={capt.sign} signlon={capt.signlon} termsTable={termsTable} /> : "—"}
                      </Row>
                      <Row label="平均速度">{typeof p.meanSpeed === "number" ? p.meanSpeed : "—"}</Row>
                      <Row label="当前速度">{speed ?? "—"}</Row>
                      {p.dignities ? <Row label="禀赋">{dignities}</Row> : null}
                      {p.score !== undefined ? <Row label="分值">{p.score}</Row> : null}
                      <Row label="真地平纬度">{typeof p.altitudeTrue === "number" ? round3(p.altitudeTrue) + "º" : "—"}</Row>
                      <Row label="视地平纬度">{typeof p.altitudeAppa === "number" ? round3(p.altitudeAppa) + "º" : "—"}</Row>
                      <Row label="地坪经度">{getAzimuthStr(p.azimuth)}</Row>
                      <Row label="黄经">{typeof p.lon === "number" ? round3(p.lon) + "º" : "—"}</Row>
                      <Row label="黄纬">{typeof p.lat === "number" ? round3(p.lat) + "º" : "—"}</Row>
                      {p.ra !== undefined ? <Row label="赤经">{round3(p.ra) + "º"}</Row> : null}
                      {p.decl !== undefined ? <Row label="赤纬">{round3(p.decl) + "º"}</Row> : null}
                      {p.moonPhase !== undefined ? <Row label="月限">{AstroMsg[p.moonPhase] || p.moonPhase}</Row> : null}
                      {p.sunPos !== undefined ? <Row label="太阳关系">{AstroMsg[p.sunPos] || p.sunPos}</Row> : null}
                      {p.outOfBounds ? (
                        <Row label="出界">
                          {`+${Number(p.oobDelta).toFixed(2)}°`}
                          {id === "Moon" && p.oobMode ? (p.oobMode === "going" ? "（远行）" : "（回归）") : ""}
                        </Row>
                      ) : null}
                      {p.phase ? (
                        <Row label="偕日相">
                          {PLANET_PHASE_LABEL[p.phase] || p.phase}
                          {p.phasisElong != null ? ` (距日 ${Number(p.phasisElong).toFixed(1)}°)` : ""}
                          {p.phasisEvent ? `（${PLANET_PHASIS_EVENT_LABEL[p.phasisEvent] || p.phasisEvent}）` : ""}
                        </Row>
                      ) : null}
                      {p.joy ? <Row label="喜乐">{p.joyHouse}宫</Row> : null}
                      {p.ofSect !== undefined ? <Row label="宗派">{p.ofSect ? "同宗" : "异宗"}</Row> : null}
                      {p.feral ? <Row label="野逸">无相</Row> : null}
                      {p.ruleHouses ? <Row label="入垣宫">{getObjectsText(p.ruleHouses)}</Row> : null}
                      {p.exaltHouse ? <Row label="擢升宫">{AstroMsg[p.exaltHouse] || p.exaltHouse}</Row> : null}
                      {p.governSign ? <Row label="宰制星座"><span className="astro-glyph">{govern}</span></Row> : null}
                      <Row label="东出星"><span className="astro-glyph">{orienTxt ?? "—"}</span></Row>
                      <Row label="西入星"><span className="astro-glyph">{occiTxt ?? "—"}</span></Row>
                      {Array.isArray(stars) ? <Row label="汇合恒星"><StarsBlock stars={stars} /></Row> : null}
                    </tbody>
                  </SharedTable>
                </PlanetEntry>
              );
            })}
          </div>
        )}
      </div>
      <DeckLotsSection lotsList={lotsList} starsMap={starsMap} termsTable={termsTable} compactEntries={compactEntries} />
    </div>
  );
}
