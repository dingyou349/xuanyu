import { Table as SharedTable } from "@/components/ui/table";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { ZodiacGlyph } from "../astro/ZodiacGlyph";
import { ChevronDown } from "lucide-react";
import type { ReactNode } from "react";
import { ZH_NAMES, ZH_SYMBOLS } from "./astroDeckConstants";
import { usePlanetListStyle } from "../astroSettings/astroInfoDisplayStore";
import * as AstroText from "../astroClassical/astroText.js";
import * as AstroConst from "../astroClassical/astroConst.js";
import { termsTableForVariant, SIGN_EN } from "../astroClassical/hellenisticData.js";

/**
 * 「行星」页签 —— 对齐原版 astrostudyui/src/components/astro/AstroPlanet.js 的逐星信息集。
 *
 * 原版每颗星一张卡，行数视数据而定：落座（含所在界）、落宫、月宿（恒星黄道盘才有）、
 * 映点、反映点、平均速度、当前速度（度；逆行/快慢/停滞/平均）、禀赋、分值、真地平纬度、
 * 视地平纬度、地坪经度、黄经、黄纬、赤经、赤纬、月限、太阳关系、出界、偕日相、喜乐、
 * 宗派、野逸、入垣宫、擢升宫、宰制星座、东出星、西入星、汇合恒星。
 *
 * 后端逐星对象 49 键与原版 1:1，故此处只做展示层格式化（标签/数值口径逐字照抄原版）。
 * 行星列表之后原版还接「希腊点」表（AstroLots）：仅当拿到整盘 chartData 时渲染
 * （逐星对象本身不含 orientOccident / stars / 希腊点，须由整盘取值）。
 */

const AstroMsg: Record<string, any> = (AstroText as any).AstroMsg || {};
const AstroTxtMsg: Record<string, any> = (AstroText as any).AstroTxtMsg || {};
const AstroMsgCN: Record<string, any> = (AstroText as any).AstroMsgCN || {};
const NAK_LORD_CN: Record<string, any> = (AstroConst as any).NAK_LORD_CN || {};

// WI-02 偕日相中文口径（中性词），逐字照抄原版 AstroPlanet.js。
const PLANET_PHASE_LABEL: Record<string, string> = {
  cazimi: "核心",
  combust: "焦伤",
  underBeams: "日光束下",
  free: "自由光",
};
const PLANET_PHASIS_EVENT_LABEL: Record<string, string> = {
  morningRising: "晨星初现",
  eveningSetting: "昏星初没",
};

/** 原版 AstroHelper.splitDegree（逐字）。 */
function splitDegree(degree: any): any[] {
  const res: any[] = [];
  let degstr = degree + "";
  degstr = degstr.toLowerCase();
  const parts = degstr.split("e");
  let deg = parseFloat(degree + "");
  res[0] = parseInt(degree + "");
  let neg = false;
  if (deg < 0) {
    neg = true;
    deg = Math.abs(deg);
    res[0] = Math.abs(res[0]);
  }
  if (parts.length === 2 && parseInt(parts[1]) < 0) {
    res[0] = 0;
    deg = 0;
  }
  const minute = (deg - res[0]) * 60;
  res[1] = parseInt(Math.floor(minute) + "");
  const sec = (minute - res[1]) * 60;
  res[2] = parseInt(Math.round(sec) + "");
  if (res[2] === 60) {
    res[1] = res[1] + 1;
    res[2] = 0;
  }
  if (res[1] === 60) {
    res[0] = res[0] + 1;
    res[1] = 0;
  }
  if (neg) {
    res[0] = 0 - res[0];
    res[3] = ["-"];
  }
  return res;
}

/** 原版 AstroHelper.whichTerm：座内度落在哪一界，返回界主字形。 */
function whichTerm(sign: string, deg: any, termsTable: any): string {
  const ary = (termsTable || (AstroConst as any).EGYPTIAN_TERMS)[sign];
  if (!ary) return "未知";
  for (let i = 0; i < ary.length; i++) {
    const term = ary[i];
    if (term[1] <= deg && term[2] > deg) {
      return AstroMsg[term[0]] || term[0];
    }
  }
  return "未知";
}

/** 原版 AstroHelper.getDignityText：本星自持尊贵 → 字形串；空数组 → 游走。 */
function getDignityText(ary: any): string | null {
  if (ary === undefined || ary === null) return null;
  const res = ary.map((item: any) => AstroMsg[item] || item);
  return res.length === 0 ? "游走" : res.join("，");
}

/** 原版 AstroHelper.getObjectsText：对象数组 → 字形串（逗号分隔）。 */
function getObjectsText(ary: any): string | null {
  if (ary === undefined || ary === null || ary.length === 0) return null;
  const res = ary.map((item: any) => AstroMsg[item] || item);
  return res.join(" , ");
}

/** 原版 utils/helper.getAzimuthStr（地平经度方位文案，逐字）。 */
function getAzimuthStr(deg: any): string {
  if (typeof deg !== "number" || !Number.isFinite(deg)) return "—";
  const pos = Math.floor(deg / 45);
  const val = Math.round((deg % 45) * 1000) / 1000;
  const restval = Math.round((45 - val) * 1000) / 1000;
  let str = Math.round(deg * 1000) / 1000 + "º，";
  if (pos === 0) str = str + "南偏西" + val + "º";
  else if (pos === 1) str = str + "西偏南" + restval + "º";
  else if (pos === 2) str = str + "西偏北" + val + "º";
  else if (pos === 3) str = str + "北偏西" + restval + "º";
  else if (pos === 4) str = str + "北偏东" + val + "º";
  else if (pos === 5) str = str + "东偏北" + restval + "º";
  else if (pos === 6) str = str + "东偏南" + val + "º";
  else if (pos === 7) str = str + "南偏东" + restval + "º";
  return str;
}

const round3 = (n: any) => Math.round(Number(n) * 1000) / 1000;

function glyphOf(id: string): string {
  return AstroMsg[id] || ZH_SYMBOLS[id] || "✦";
}
function labelOf(id: string): string {
  return AstroTxtMsg[id] || AstroMsgCN[id] || ZH_NAMES[id] || id;
}

/** 逐星对象可能缺 sign/signlon（旧夹具）→ 由 lon 归一补算。 */
function normalizePlanet(p: any): { sign: string; signlon: number } {
  const lon = typeof p.lon === "number" ? p.lon : 0;
  const sign = p.sign || SIGN_EN[((Math.floor(lon / 30) % 12) + 12) % 12] || "Aries";
  const signlon = typeof p.signlon === "number" ? p.signlon : ((lon % 30) + 30) % 30;
  return { sign, signlon };
}

export interface DeckPlanetsTabProps {
  planets: any[];
  /** 整盘 chartData：提供时额外渲染逐星「月宿/东出星/西入星/汇合恒星」与底部「希腊点」表。 */
  chartData?: any;
  showLots?: boolean;
  compactEntries?: boolean;
}

function PlanetEntry({ id, sign, degree, minute, compact, children }: {
  id: string; sign: string; degree: number; minute: number; compact: boolean; children: ReactNode;
}) {
  const glyph = glyphOf(id);
  const label = labelOf(id);
  if (compact) {
    return <Collapsible className="deck-planet-card astro-natal-planet-card">
      <CollapsibleTrigger className="astro-natal-planet-trigger">
        <span className="astro-natal-planet-glyph astro-glyph" aria-hidden="true">{glyph}</span>
        <strong>{ZH_NAMES[id] || label}</strong>
        <span className="astro-natal-planet-position">
          <ZodiacGlyph sign={sign} />{AstroMsgCN[sign] || sign} {degree}°{String(minute).padStart(2, "0")}′
        </span>
        <ChevronDown className="size-4" aria-hidden="true" />
      </CollapsibleTrigger>
      <CollapsibleContent className="astro-natal-planet-table">{children}</CollapsibleContent>
    </Collapsible>;
  }

  return <section className="deck-planet-card" aria-label={`${glyph}${label}信息`}>
    <header className="deck-planet-card-title">
      <span className="p-sym astro-glyph">{glyph}</span>
      <span>{`(${label})`}</span>
    </header>
    {children}
  </section>;
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <tr>
      <th scope="row" className="pl">
        {label}
      </th>
      <td className="pv">{children}</td>
    </tr>
  );
}

/** 落座 / 映点 / 反映点 通用的「度º座形分'；位于 X 界」。 */
function SignDegBlock({ sign, signlon, termsTable }: { sign: string; signlon: any; termsTable: any }) {
  const sd = splitDegree(signlon);
  return (
    <div>
      <span>{sd[0] + "º"}</span>
      {AstroMsgCN[sign] ? <ZodiacGlyph sign={sign} label={AstroMsgCN[sign]} /> : <span className="astro-glyph">{AstroMsg[sign] || sign}</span>}
      <span>{sd[1] + "'；"}</span>
      <span className="astro-glyph">
        位于&nbsp;{whichTerm(sign, sd[0], termsTable)}&nbsp;界
      </span>
    </div>
  );
}

function StarsBlock({ stars }: { stars: any }) {
  if (!stars || !stars.length) return null;
  return (
    <>
      {stars.map((item: any) => {
        const stardeg = splitDegree(item[2]);
        const sname = item.length > 4 ? item[4] : AstroMsg[item[0]] || item[0];
        return (
          <div key={item[0]}>
            {sname}：
            <span title={"误差" + round3(item[3])}>
              {stardeg[0]}
              <span className="astro-glyph">{AstroMsg[item[1]] || item[1]}</span>
              {stardeg[1] + "'"}
            </span>
          </div>
        );
      })}
    </>
  );
}

export function DeckPlanetsTab({ planets, chartData, showLots = true, compactEntries = false }: DeckPlanetsTabProps) {
  const listStyle = usePlanetListStyle();
  const c = chartData?.result?.chart || {};
  const r = chartData?.result || {};
  const params = chartData?.params || r.params || {};
  const isDiurnal = c.isDiurnal ?? r.isDiurnal;

  // 卡片集合 = 原版 AstroConst.LIST_OBJECTS（AstroPlanet.js:109）。
  // 上游传入的 planets 含所有带黄经的对象（Asc/MC/Desc/IC 及派生点），原版不出它们的卡，
  // 此处按同一清单收口，避免多出「上升/天顶/月亮太阳中点」这类卡。
  const cardIds: string[] = (AstroConst as any).LIST_OBJECTS || [];
  const cardPlanets = cardIds.length
    ? cardIds.map(id => planets.find((p: any) => (p.id || p.name) === id)).filter(Boolean)
    : planets;

  // 界主按所选界系（含迦勒底按昼夜；含狮子/双子界内变体），与中间盘界环、后端尊贵同口径。
  const termsTable = termsTableForVariant(
    params.termsVariant,
    !!isDiurnal,
    (AstroConst as any).TERMS_TABLES_BY_VARIANT,
    (AstroConst as any).EGYPTIAN_TERMS,
    params,
  );

  // 整盘级辅助表（仅在拿到 chartData 时可用）。
  const starsMap: Record<string, any> = {};
  if (Array.isArray(c.stars)) {
    for (const s of c.stars) {
      if (s && s.id) starsMap[s.id] = s.stars;
    }
  }
  const orientOccident: Record<string, any> = c.orientOccident || {};
  const naksMap: Record<string, any> = c.nakshatras || r.nakshatras || {};

  // 底部「希腊点」：原版 AstroLots 按 AstroConst.LOTS 逐个取（chart.objects ∪ lots）。
  let lotsList: any[] = [];
  if (chartData && showLots) {
    const objMap: Record<string, any> = {};
    if (Array.isArray(c.objects)) for (const o of c.objects) if (o && o.id) objMap[o.id] = o;
    for (const src of [r.lots, c.lots, c.pars]) {
      if (Array.isArray(src)) for (const o of src) if (o && o.id) objMap[o.id] = o;
    }
    lotsList = ((AstroConst as any).LOTS || [])
      .map((id: string) => objMap[id])
      .filter((o: any) => o && typeof o.lon === "number");
  }

  return (
    <div className="deck-tab-content deck-planets-pane">
      <div className="deck-planets-scroll" role="region" aria-label="行星信息列表" tabIndex={0}>
      {listStyle === "glyphOnly" ? <div className="deck-planets-glyphs" aria-label="行星符号列表">
        {cardPlanets.map((p: any) => { const id = p.id || p.name; const { sign } = normalizePlanet(p); return <span key={id} title={labelOf(id)} className="astro-glyph">{glyphOf(id)}{AstroMsg[sign] || sign}</span>; })}
      </div> : listStyle === "degreeOnly" ? <div className="deck-planets-degrees" aria-label="行星度数列表">
        {cardPlanets.map((p: any) => { const id = p.id || p.name; const { sign, signlon } = normalizePlanet(p); const sd = splitDegree(signlon); return <div key={id} className="deck-planet-degree-row"><span className="astro-glyph">{glyphOf(id)}</span><span>{labelOf(id)}</span><span>{AstroMsgCN[sign] || sign} {sd[0]}˚{sd[1]}′{p.lonspeed < 0 ? " ℞" : ""}</span></div>; })}
      </div> : <div className="deck-planets-grouped">
        {cardPlanets.map((p) => {
          const id = p.id || p.name;
          const { sign, signlon } = normalizePlanet(p);
          const signdeg = splitDegree(signlon);

          // 当前速度（度；逆行 / 快慢 / 停滞 / 平均）——逐字照抄原版 AstroPlanet.js。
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

          // 禀赋：自持尊贵字形串（空数组=游走）+ 得时 + 空亡。
          let dignities = getDignityText(p.selfDignity);
          if (dignities) {
            if (p.hayyiz && p.hayyiz !== "None") {
              dignities = dignities + ", " + (AstroMsg[p.hayyiz] || p.hayyiz);
            }
            if (p.isVOC) dignities = dignities + ", 空亡";
          }

          // 宰制星座：本星在何处得庙 + 共治行星。
          let govern: ReactNode = null;
          if (p.governSign) {
            govern = AstroMsg[p.governSign] || p.governSign;
            if (Array.isArray(p.governPlanets) && p.governPlanets.length > 0) {
              govern = govern + " , " + getObjectsText(p.governPlanets);
            }
          }

          // 东出星 / 西入星：整盘 orientOccident。
          let occiTxt: string | null = null;
          let orienTxt: string | null = null;
          const oo = orientOccident[id];
          if (oo) {
            occiTxt = getObjectsText((oo.occidental || []).map((it: any) => it.id));
            orienTxt = getObjectsText((oo.oriental || []).map((it: any) => it.id));
          }

          const nak = naksMap ? naksMap[id] : null;
          const stars = starsMap[id];

          const apt = p.antisciaPoint || null;
          const capt = p.cantisciaPoint || null;
          const antisigndeg = apt ? splitDegree(apt.signlon) : null;
          const cantisigndeg = capt ? splitDegree(capt.signlon) : null;

          return (
            <PlanetEntry key={id} id={id} compact={compactEntries} sign={sign} degree={signdeg[0]} minute={signdeg[1]}>
                <SharedTable density="compact" wrap={compactEntries} containerProps={{role:"region",tabIndex:0,"aria-label":"数据表，可横向滚动"}} className="deck-planets-table">
                <tbody>
                  <Row label="落座">
                    <div>
                      <span>{signdeg[0] + "º"}</span>
                      <span className="astro-glyph">{AstroMsg[sign] || sign}</span>
                      <span>{signdeg[1] + "'；"}</span>
                      <span className="astro-glyph">
                        位于&nbsp;{whichTerm(sign, signdeg[0], termsTable)}&nbsp;界
                      </span>
                      {signdeg[0] === 29 ? <span>；位于歧度。</span> : null}
                      {p.isViaCombust ? <span>位于燃烧之路</span> : null}
                      {p.isViaRepression ? <span>位于压抑之路</span> : null}
                    </div>
                  </Row>
                  <Row label="落宫">{AstroMsg[p.house] || p.house || "—"}</Row>
                  {nak ? (
                    <Row label="月宿">
                      {`${nak.index}. ${nak.name}（${nak.label}）P${nak.pada}`}
                      {" · 宿主"}
                      {NAK_LORD_CN[nak.lord] || nak.lord}
                    </Row>
                  ) : null}
                  <Row label="映点">
                    {apt ? (
                      <SignDegBlock sign={apt.sign} signlon={apt.signlon} termsTable={termsTable} />
                    ) : (
                      "—"
                    )}
                  </Row>
                  <Row label="反映点">
                    {capt ? (
                      <SignDegBlock sign={capt.sign} signlon={capt.signlon} termsTable={termsTable} />
                    ) : (
                      "—"
                    )}
                  </Row>
                  <Row label="平均速度">{typeof p.meanSpeed === "number" ? p.meanSpeed : "—"}</Row>
                  <Row label="当前速度">{speed ?? "—"}</Row>
                  {p.dignities ? <Row label="禀赋">{dignities}</Row> : null}
                  {p.score !== undefined ? <Row label="分值">{p.score}</Row> : null}
                  <Row label="真地平纬度">
                    {typeof p.altitudeTrue === "number" ? round3(p.altitudeTrue) + "º" : "—"}
                  </Row>
                  <Row label="视地平纬度">
                    {typeof p.altitudeAppa === "number" ? round3(p.altitudeAppa) + "º" : "—"}
                  </Row>
                  <Row label="地坪经度">{getAzimuthStr(p.azimuth)}</Row>
                  <Row label="黄经">{typeof p.lon === "number" ? round3(p.lon) + "º" : "—"}</Row>
                  <Row label="黄纬">{typeof p.lat === "number" ? round3(p.lat) + "º" : "—"}</Row>
                  {p.ra !== undefined ? <Row label="赤经">{round3(p.ra) + "º"}</Row> : null}
                  {p.decl !== undefined ? <Row label="赤纬">{round3(p.decl) + "º"}</Row> : null}
                  {p.moonPhase !== undefined ? (
                    <Row label="月限">{AstroMsg[p.moonPhase] || p.moonPhase}</Row>
                  ) : null}
                  {p.sunPos !== undefined ? (
                    <Row label="太阳关系">{AstroMsg[p.sunPos] || p.sunPos}</Row>
                  ) : null}
                  {p.outOfBounds ? (
                    <Row label="出界">
                      {`+${Number(p.oobDelta).toFixed(2)}°`}
                      {id === "Moon" && p.oobMode
                        ? p.oobMode === "going"
                          ? "（远行）"
                          : "（回归）"
                        : ""}
                    </Row>
                  ) : null}
                  {p.phase ? (
                    <Row label="偕日相">
                      {PLANET_PHASE_LABEL[p.phase] || p.phase}
                      {p.phasisElong != null ? ` (距日 ${Number(p.phasisElong).toFixed(1)}°)` : ""}
                      {p.phasisEvent
                        ? `（${PLANET_PHASIS_EVENT_LABEL[p.phasisEvent] || p.phasisEvent}）`
                        : ""}
                    </Row>
                  ) : null}
                  {p.joy ? <Row label="喜乐">{p.joyHouse}宫</Row> : null}
                  {p.ofSect !== undefined ? (
                    <Row label="宗派">{p.ofSect ? "同宗" : "异宗"}</Row>
                  ) : null}
                  {p.feral ? <Row label="野逸">无相</Row> : null}
                  {p.ruleHouses ? <Row label="入垣宫">{getObjectsText(p.ruleHouses)}</Row> : null}
                  {p.exaltHouse ? (
                    <Row label="擢升宫">{AstroMsg[p.exaltHouse] || p.exaltHouse}</Row>
                  ) : null}
                  {p.governSign ? <Row label="宰制星座"><span className="astro-glyph">{govern}</span></Row> : null}
                  <Row label="东出星"><span className="astro-glyph">{orienTxt ?? "—"}</span></Row>
                  <Row label="西入星"><span className="astro-glyph">{occiTxt ?? "—"}</span></Row>
                  {Array.isArray(stars) ? (
                    <Row label="汇合恒星">
                      <StarsBlock stars={stars} />
                    </Row>
                  ) : null}
                </tbody>
              </SharedTable>
            </PlanetEntry>
          );
        })}
      </div>}
      </div>

      {lotsList.length > 0 && (
        <div className="deck-lots-section">
          <div className="deck-lots-title">希腊点</div>
          <div className="deck-planets-grouped deck-lots-scroll" role="region" aria-label="希腊点列表" tabIndex={0}>
            {lotsList.map((lot) => {
              const { sign, signlon } = normalizePlanet(lot);
              const sd = splitDegree(lot.signlon);
              const position = splitDegree(signlon);
              const stars = starsMap[lot.id];
              return (
                <PlanetEntry key={`lot_${lot.id}`} id={lot.id} compact={compactEntries} sign={sign} degree={position[0]} minute={position[1]}>
                  <SharedTable density="compact" wrap={compactEntries} containerProps={{role:"region",tabIndex:0,"aria-label":"数据表，可横向滚动"}} className="deck-planets-table">
                    <tbody>
                      <Row label="落座">
                        <div>
                          <span>{sd[0] + "º"}</span>
                          <span className="astro-glyph">{AstroMsg[sign] || sign}</span>
                          <span>{sd[1] + "'；"}</span>
                          <span className="astro-glyph">
                            位于&nbsp;{whichTerm(sign, sd[0], termsTable)}&nbsp;界
                          </span>
                        </div>
                      </Row>
                      <Row label="落宫">{AstroMsg[lot.house] || lot.house || "—"}</Row>
                      {Array.isArray(stars) ? (
                        <Row label="汇合恒星">
                          <StarsBlock stars={stars} />
                        </Row>
                      ) : null}
                    </tbody>
                  </SharedTable>
                </PlanetEntry>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
