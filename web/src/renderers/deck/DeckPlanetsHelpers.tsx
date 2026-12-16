import { Table as SharedTable } from "@/components/ui/table";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { ZodiacGlyph } from "../astro/ZodiacGlyph";
import { PlanetIcon } from "../../components/shared/PlanetIcon";
import { ChevronDown } from "lucide-react";
import type { ReactNode } from "react";
import { ZH_NAMES, ZH_SYMBOLS } from "./astroDeckConstants";
import { AstroMsg, AstroMsgCN, AstroTxtMsg, EGYPTIAN_TERMS, type AstroTermsTable } from "../astro/astroClassicalBridge";
import * as AstroConst from "../astroClassical/astroConst.js";
import { SIGN_EN } from "../astroClassical/hellenisticData.js";
import type { AstroRawObjectLike } from "../astro/astroTypes";

export const NAK_LORD_CN: Record<string, string> = (AstroConst.NAK_LORD_CN || {}) as Record<string, string>;

export const PLANET_PHASE_LABEL: Record<string, string> = {
  cazimi: "核心",
  combust: "焦伤",
  underBeams: "日光束下",
  free: "自由光",
};

export const PLANET_PHASIS_EVENT_LABEL: Record<string, string> = {
  morningRising: "晨星初现",
  eveningSetting: "昏星初没",
};

export type SplitDegreeResult = [number, number, number] | [number, number, number, string[]];
export type FixedStarTuple = [string, string, number, number, string?];

export interface AntisciaPointLike {
  sign: string;
  signlon: number;
}

export interface NakshatraInfo {
  index?: number;
  name?: string;
  label?: string;
  pada?: number;
  lord?: string;
}

export interface OrientOccidentEntry {
  oriental?: Array<{ id?: string }>;
  occidental?: Array<{ id?: string }>;
}

export interface DeckPlanetObject extends AstroRawObjectLike {
  meanSpeed?: number;
  selfDignity?: string[];
  hayyiz?: string;
  isVOC?: boolean;
  governSign?: string;
  governPlanets?: string[];
  antisciaPoint?: AntisciaPointLike | null;
  cantisciaPoint?: AntisciaPointLike | null;
  isViaCombust?: boolean;
  isViaRepression?: boolean;
  score?: number | string;
  altitudeTrue?: number;
  altitudeAppa?: number;
  azimuth?: number;
  lat?: number;
  decl?: number;
  moonPhase?: string;
  sunPos?: string;
  outOfBounds?: boolean;
  oobDelta?: number;
  oobMode?: string;
  phase?: string;
  phasisElong?: number;
  phasisEvent?: string;
  joy?: boolean;
  joyHouse?: number | string;
  ofSect?: boolean;
  feral?: boolean;
  ruleHouses?: string[];
  exaltHouse?: string;
}

export function splitDegree(degree: unknown): SplitDegreeResult {
  let degstr = String(degree);
  degstr = degstr.toLowerCase();
  const parts = degstr.split("e");
  let deg = parseFloat(String(degree));
  let d = parseInt(String(degree), 10);
  let neg = false;
  if (deg < 0) {
    neg = true;
    deg = Math.abs(deg);
    d = Math.abs(d);
  }
  if (parts.length === 2 && parseInt(parts[1], 10) < 0) {
    d = 0;
    deg = 0;
  }
  const minute = (deg - d) * 60;
  let m = parseInt(String(Math.floor(minute)), 10);
  const sec = (minute - m) * 60;
  let s = parseInt(String(Math.round(sec)), 10);
  if (s === 60) {
    m += 1;
    s = 0;
  }
  if (m === 60) {
    d += 1;
    m = 0;
  }
  if (neg) {
    return [0 - d, m, s, ["-"]];
  }
  return [d, m, s];
}

export function whichTerm(sign: string, deg: number, termsTable: AstroTermsTable | null | undefined): string {
  const ary = (termsTable || EGYPTIAN_TERMS)[sign];
  if (!ary) return "未知";
  for (let i = 0; i < ary.length; i++) {
    const term = ary[i];
    if (term[1] <= deg && term[2] > deg) {
      return AstroMsg[term[0]] || term[0];
    }
  }
  return "未知";
}

export function getDignityText(ary: unknown): string | null {
  if (!Array.isArray(ary)) return null;
  const res = ary.map((item) => {
    const key = String(item);
    return AstroMsg[key] || key;
  });
  return res.length === 0 ? "游走" : res.join("，");
}

export function getObjectsText(ary: unknown): string | null {
  if (!Array.isArray(ary) || ary.length === 0) return null;
  const res = ary.map((item) => {
    const key = String(item);
    return AstroMsg[key] || key;
  });
  return res.join(" , ");
}

export function getAzimuthStr(deg: unknown): string {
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

export const round3 = (n: unknown): number => Math.round(Number(n) * 1000) / 1000;

export function glyphOf(id: string): string {
  return AstroMsg[id] || ZH_SYMBOLS[id] || "✦";
}

export function labelOf(id: string): string {
  return AstroTxtMsg[id] || AstroMsgCN[id] || ZH_NAMES[id] || id;
}

const SIGN_EN_LIST = SIGN_EN as string[];

export function normalizePlanet(p: DeckPlanetObject): { sign: string; signlon: number } {
  const lon = typeof p.lon === "number" ? p.lon : 0;
  const sign = p.sign || SIGN_EN_LIST[((Math.floor(lon / 30) % 12) + 12) % 12] || "Aries";
  const signlon = typeof p.signlon === "number" ? p.signlon : ((lon % 30) + 30) % 30;
  return { sign, signlon };
}

export function PlanetEntry({ id, sign, degree, minute, compact, active, onSelect, onHover, children }: {
  id: string;
  sign: string;
  degree: number;
  minute: number;
  compact: boolean;
  active?: boolean;
  onSelect?: (id: string) => void;
  onHover?: (id: string | null) => void;
  children: ReactNode;
}) {
  const glyph = glyphOf(id);
  const label = labelOf(id);
  if (compact) {
    return (
      <Collapsible
        className={`deck-planet-card astro-natal-planet-card${active ? " is-highlighted" : ""}`}
        onMouseEnter={() => onHover?.(id)}
        onMouseLeave={() => onHover?.(null)}
      >
        <CollapsibleTrigger className="astro-natal-planet-trigger" onClick={() => onSelect?.(id)}>
          <span className="astro-natal-planet-glyph" aria-hidden="true">
            <PlanetIcon planet={id} size={16} fallback={<span className="astro-glyph">{glyph}</span>} />
          </span>
          <strong>{ZH_NAMES[id] || label}</strong>
          <span className="astro-natal-planet-position">
            <ZodiacGlyph sign={sign} />{AstroMsgCN[sign] || sign} {degree}°{String(minute).padStart(2, "0")}′
          </span>
          <ChevronDown className="size-4" aria-hidden="true" />
        </CollapsibleTrigger>
        <CollapsibleContent className="astro-natal-planet-table">{children}</CollapsibleContent>
      </Collapsible>
    );
  }

  return (
    <section
      className={`deck-planet-card${active ? " is-highlighted" : ""}`}
      aria-label={`${glyph}${label}信息`}
      onMouseEnter={() => onHover?.(id)}
      onMouseLeave={() => onHover?.(null)}
    >
      <header className="deck-planet-card-title" onClick={() => onSelect?.(id)} style={onSelect ? { cursor: "pointer" } : undefined}>
        <span className="p-sym"><PlanetIcon planet={id} size={17} fallback={<span className="astro-glyph">{glyph}</span>} /></span>
        <span>{`(${label})`}</span>
      </header>
      {children}
    </section>
  );
}

export function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <tr>
      <th scope="row" className="pl">{label}</th>
      <td className="pv">{children}</td>
    </tr>
  );
}

export function SignDegBlock({ sign, signlon, termsTable }: { sign: string; signlon: unknown; termsTable: AstroTermsTable }) {
  const sd = splitDegree(signlon);
  return (
    <div>
      <span>{sd[0] + "º"}</span>
      {AstroMsgCN[sign] ? <ZodiacGlyph sign={sign} label={AstroMsgCN[sign]} /> : <span className="astro-glyph">{AstroMsg[sign] || sign}</span>}
      <span>{sd[1] + "'；"}</span>
      <span className="astro-glyph">位于&nbsp;{whichTerm(sign, sd[0], termsTable)}&nbsp;界</span>
    </div>
  );
}

export function StarsBlock({ stars }: { stars: FixedStarTuple[] }) {
  if (!stars || !stars.length) return null;
  return (
    <>
      {stars.map((item) => {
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

export function DeckLotsSection({
  lotsList,
  starsMap,
  termsTable,
  compactEntries,
}: {
  lotsList: DeckPlanetObject[];
  starsMap: Record<string, FixedStarTuple[]>;
  termsTable: AstroTermsTable;
  compactEntries: boolean;
}) {
  if (!lotsList.length) return null;
  return (
    <div className="deck-lots-section">
      <div className="deck-lots-title">希腊点</div>
      <div className="deck-planets-grouped deck-lots-scroll" role="region" aria-label="希腊点列表" tabIndex={0}>
        {lotsList.map((lot) => {
          const lotId = lot.id || "";
          const { sign, signlon } = normalizePlanet(lot);
          const sd = splitDegree(lot.signlon);
          const position = splitDegree(signlon);
          const stars = starsMap[lotId];
          const houseKey = lot.house != null ? String(lot.house) : "";
          return (
            <PlanetEntry key={`lot_${lotId}`} id={lotId} compact={compactEntries} sign={sign} degree={position[0]} minute={position[1]}>
              <SharedTable density="compact" wrap={compactEntries} containerProps={{ role: "region", tabIndex: 0, "aria-label": "数据表，可横向滚动" }} className="deck-planets-table">
                <tbody>
                  <Row label="落座">
                    <div>
                      <span>{sd[0] + "º"}</span>
                      <span className="astro-glyph">{AstroMsg[sign] || sign}</span>
                      <span>{sd[1] + "'；"}</span>
                      <span className="astro-glyph">位于&nbsp;{whichTerm(sign, sd[0], termsTable)}&nbsp;界</span>
                    </div>
                  </Row>
                  <Row label="落宫">{AstroMsg[houseKey] || houseKey || "—"}</Row>
                  {Array.isArray(stars) ? (
                    <Row label="汇合恒星"><StarsBlock stars={stars} /></Row>
                  ) : null}
                </tbody>
              </SharedTable>
            </PlanetEntry>
          );
        })}
      </div>
    </div>
  );
}
