import {
  ZH_NAMES,
  ZH_SYMBOLS,
  formatHouseSystemName,
  formatRulership,
} from "../deck/astroDeckConstants";
import { AstroMsg } from "./astroClassicalBridge";
import {
  asArray,
  asHouseSystemInput,
  asNullableRecord,
  asRecord,
  asString,
  extractAstroEnvelope,
  extractRawObjects,
  type AstroHouseLike,
  type AstroRawObjectLike,
  type AstroRecord,
} from "./astroTypes";

export interface InfoDeckMutualItem {
  kind: "正互容" | "邪互容";
  badgeClass: string;
  pA: string;
  idA: string;
  symA: string;
  ruleA: string;
  referenceRuleA: string;
  pB: string;
  idB: string;
  symB: string;
  ruleB: string;
  referenceRuleB: string;
}

export interface InfoDeckReceptionItem {
  kind: "正接纳" | "邪接纳";
  badgeClass: string;
  bene: string;
  beneId: string;
  symBene: string;
  beneDignity: string;
  referenceBeneDignity: string;
  supp: string;
  suppId: string;
  symSupp: string;
  suppRules: string;
  referenceSuppRules: string;
  isRefused: boolean;
  referenceRefused: boolean;
}

export interface InfoDeckSurroundItem {
  tag: string;
  desc: string;
  ids?: string[];
}

export interface InfoDeckAspectItem extends AstroRecord {
  p1: string;
  id?: string;
  asp?: number | string;
  delta?: number;
  status: "精准" | "入相" | "离相";
}

export interface AstroInfoDeckData {
  params: AstroRecord;
  zodiacal: string;
  hsys: string;
  dayerStar: string;
  timerStar: string;
  ascLord: string;
  houses: AstroHouseLike[];
  planets: Array<AstroRawObjectLike & { lon: number }>;
  mutualList: InfoDeckMutualItem[];
  receptionList: InfoDeckReceptionItem[];
  surroundItems: InfoDeckSurroundItem[];
  parallelItems: Array<{ desc: string }>;
  antisciaItems: Array<{ desc: string }>;
  allExact: InfoDeckAspectItem[];
  allApp: InfoDeckAspectItem[];
  allSep: InfoDeckAspectItem[];
  elements: { 火: number; 土: number; 风: number; 水: number };
  modalities: { 基本: number; 固定: number; 变动: number };
}

const SIGN_RULERS: Record<string, string> = {
  Aries: "Mars",
  Taurus: "Venus",
  Gemini: "Mercury",
  Cancer: "Moon",
  Leo: "Sun",
  Virgo: "Mercury",
  Libra: "Venus",
  Scorpio: "Mars",
  Sagittarius: "Jupiter",
  Capricorn: "Saturn",
  Aquarius: "Saturn",
  Pisces: "Jupiter",
};

const SIGN_ELEMENT_MAP: Record<string, "火" | "土" | "风" | "水"> = {
  Aries: "火", Leo: "火", Sagittarius: "火",
  Taurus: "土", Virgo: "土", Capricorn: "土",
  Gemini: "风", Libra: "风", Aquarius: "风",
  Cancer: "水", Scorpio: "水", Pisces: "水",
};

const SIGN_MODALITY_MAP: Record<string, "基本" | "固定" | "变动"> = {
  Aries: "基本", Cancer: "基本", Libra: "基本", Capricorn: "基本",
  Taurus: "固定", Leo: "固定", Scorpio: "固定", Aquarius: "固定",
  Gemini: "变动", Virgo: "变动", Sagittarius: "变动", Pisces: "变动",
};

export function formatZodiacal(value: unknown): string {
  if (value === null || value === undefined || value === "") return "";
  const text = String(value);
  if (text === "0" || text.toLowerCase() === "tropical" || text === "回归黄道") return "回归黄道";
  if (text === "1" || text.toLowerCase() === "sidereal" || text === "恒星黄道") return "恒星黄道";
  return text;
}

export function formatReferenceRulership(value: unknown): string {
  const values = Array.isArray(value) ? value : value == null ? [] : [value];
  return values
    .map((item) => {
      const key = String(item);
      return AstroMsg[key] || key;
    })
    .join("+");
}

function itemIdOf(entry: unknown): string {
  if (typeof entry === "string") return entry;
  const rec = asRecord(entry);
  return typeof rec.id === "string" ? rec.id : String(entry ?? "");
}

function dedupeAspects(list: InfoDeckAspectItem[]): InfoDeckAspectItem[] {
  const seen = new Set<string>();
  const out: InfoDeckAspectItem[] = [];
  for (const item of list) {
    const pairKey = [item.p1, String(item.id ?? "")].sort().join("-") + `-${String(item.asp ?? "")}`;
    if (!seen.has(pairKey)) {
      seen.add(pairKey);
      out.push(item);
    }
  }
  return out;
}

export function buildAstroInfoDeckData(
  chartData: unknown,
  onlyRulerExalt: boolean,
): AstroInfoDeckData {
  const { result: r, chart: c, params } = extractAstroEnvelope(chartData);
  const rParams = asRecord(r.params);

  const isDiurnal = c.isDiurnal ?? r.isDiurnal;
  const hasSect = typeof isDiurnal === "boolean";
  const rawHsys = c.hsys ?? params.hsys ?? 1;
  const hsys =
    rParams.hsysDerived === "wholeFromAsc" ? "整宫(变换后上升)" : formatHouseSystemName(asHouseSystemInput(rawHsys));
  const zodiacal = formatZodiacal(params.zodiacal ?? c.zodiacal ?? rParams.zodiacal);

  const rawObjects = extractRawObjects(r, c);
  const planets = rawObjects.filter(
    (o): o is AstroRawObjectLike & { lon: number } => typeof o.lon === "number" && !Number.isNaN(o.lon),
  );

  const dayerStar = asString(c.dayerStar) || asString(r.dayerStar) || (hasSect ? (isDiurnal ? "Sun" : "Moon") : "");
  const timerStar = asString(c.timerStar) || asString(r.timerStar);
  const houses = asArray<AstroHouseLike>(c.houses).filter(
    (h): h is AstroHouseLike => Boolean(h && typeof h === "object"),
  );
  const house1 = houses.find((h) => h.id === "House1");
  const ascSign = asString(planets.find((p) => p.id === "Asc")?.sign) || asString(house1?.sign);
  const ascLord = asString(r.ascLord) || (ascSign ? SIGN_RULERS[ascSign] : "") || "";

  const configurations = asRecord(r.configurations);
  const mutualsRaw = r.mutuals ?? r.mutualReceptions ?? configurations.mutual;
  const receptionsRaw = r.receptions ?? configurations.receptions;
  const surround = asRecord(configurations.surroundings ?? r.surroundings);
  const declParallel = asRecord(r.declinationParallel ?? r.declParallel);
  const antiscias = asNullableRecord(r.antiscias);

  const hasRulerExalt = (values: unknown) =>
    Array.isArray(values) && values.some((value) => value === "ruler" || value === "exalt");

  const mutualList: InfoDeckMutualItem[] = [];
  const addMutual = (rawM: unknown, kind: "正互容" | "邪互容") => {
    const m = asNullableRecord(rawM);
    if (!m) return;
    const planetA = asRecord(m.planetA);
    const planetB = asRecord(m.planetB);
    if (onlyRulerExalt && !(hasRulerExalt(planetA.rulerShip) && hasRulerExalt(planetB.rulerShip))) return;
    const idA = asString(planetA.id) || asString(m.p1) || asString(m.id) || "星体A";
    const idB = asString(planetB.id) || asString(m.p2) || asString(m.idB) || "星体B";
    const rulesAVal = planetA.rulerShip ?? m.dignitiesA ?? m.dignities;
    const rulesBVal = planetB.rulerShip ?? m.dignitiesB ?? m.dignities;
    mutualList.push({
      kind,
      badgeClass: kind === "正互容" ? "mutual" : "mutual-abnormal",
      pA: ZH_NAMES[idA] || idA,
      idA,
      symA: ZH_SYMBOLS[idA] || "✦",
      ruleA: formatRulership(rulesAVal),
      referenceRuleA: formatReferenceRulership(rulesAVal),
      pB: ZH_NAMES[idB] || idB,
      idB,
      symB: ZH_SYMBOLS[idB] || "✦",
      ruleB: formatRulership(rulesBVal),
      referenceRuleB: formatReferenceRulership(rulesBVal),
    });
  };

  if (Array.isArray(mutualsRaw)) {
    mutualsRaw.forEach((m) => addMutual(m, "正互容"));
  } else {
    const mutualsObj = asRecord(mutualsRaw);
    asArray(mutualsObj.normal).forEach((m) => addMutual(m, "正互容"));
    asArray(mutualsObj.abnormal).forEach((m) => addMutual(m, "邪互容"));
  }

  const receptionList: InfoDeckReceptionItem[] = [];
  const addReception = (rawItem: unknown, kind: "正接纳" | "邪接纳") => {
    const rItem = asNullableRecord(rawItem);
    if (!rItem) return;
    if (
      onlyRulerExalt &&
      !(hasRulerExalt(rItem.supplierRulerShip) || (kind === "邪接纳" && hasRulerExalt(rItem.beneficiaryDignity)))
    ) {
      return;
    }
    const beneId = asString(rItem.beneficiary) || asString(rItem.p1) || "星体";
    const suppId = asString(rItem.supplier) || asString(rItem.id) || asString(rItem.p2) || "星体";
    const suppRulesVal = rItem.supplierRulerShip ?? rItem.dignities;
    const sList = asArray(rItem.supplierRulerShip).filter((s): s is string => typeof s === "string");
    const isRefused = sList.some((s) => s === "exile" || s === "fall" || s === "detriment");

    receptionList.push({
      kind,
      badgeClass: kind === "正接纳" ? "reception" : "reception-abnormal",
      bene: ZH_NAMES[beneId] || beneId,
      beneId,
      symBene: ZH_SYMBOLS[beneId] || "✦",
      beneDignity: formatRulership(rItem.beneficiaryDignity),
      referenceBeneDignity: formatReferenceRulership(rItem.beneficiaryDignity),
      supp: ZH_NAMES[suppId] || suppId,
      suppId,
      symSupp: ZH_SYMBOLS[suppId] || "✦",
      suppRules: formatRulership(suppRulesVal),
      referenceSuppRules: formatReferenceRulership(suppRulesVal),
      isRefused,
      referenceRefused: sList.some((s) => s === "exile" || s === "fall"),
    });
  };

  if (Array.isArray(receptionsRaw)) {
    receptionsRaw.forEach((item) => addReception(item, "正接纳"));
  } else {
    const receptionsObj = asRecord(receptionsRaw);
    asArray(receptionsObj.normal).forEach((item) => addReception(item, "正接纳"));
    asArray(receptionsObj.abnormal).forEach((item) => addReception(item, "邪接纳"));
  }

  const surroundItems: InfoDeckSurroundItem[] = [];
  const attacksObj = asNullableRecord(surround.attacks);
  if (attacksObj) {
    for (const [target, list] of Object.entries(attacksObj)) {
      if (Array.isArray(list) && list.length >= 2) {
        const tName = ZH_NAMES[target] || target;
        const id0 = itemIdOf(list[0]);
        const id1 = itemIdOf(list[1]);
        const p1 = ZH_NAMES[id0] || id0;
        const p2 = ZH_NAMES[id1] || id1;
        const firstAspect = asRecord(list[0]).aspect;
        const asp = firstAspect ? `(经 ${String(firstAspect)}° 相位)` : "";
        surroundItems.push({
          tag: "围攻",
          ids: [target, id0, id1],
          desc: `${tName} 被 ${p1} 与 ${p2} ${asp} 光线围攻`,
        });
      }
    }
  }
  const housesSurround = asNullableRecord(surround.houses);
  if (housesSurround) {
    for (const [house, list] of Object.entries(housesSurround)) {
      if (Array.isArray(list) && list.length >= 2) {
        const hName = ZH_NAMES[house] || house;
        const id0 = itemIdOf(list[0]);
        const id1 = itemIdOf(list[1]);
        surroundItems.push({
          tag: "夹宫",
          ids: [id0, id1],
          desc: `${ZH_NAMES[id0] || id0} 与 ${ZH_NAMES[id1] || id1} 夹 ${hName}`,
        });
      }
    }
  }
  const planetsSurround = asNullableRecord(surround.planets);
  if (planetsSurround) {
    for (const [planet, list] of Object.entries(planetsSurround)) {
      if (Array.isArray(list) && list.length >= 2) {
        const pName = ZH_NAMES[planet] || planet;
        const id0 = itemIdOf(list[0]);
        const id1 = itemIdOf(list[1]);
        surroundItems.push({
          tag: "夹星",
          ids: [planet, id0, id1],
          desc: `${ZH_NAMES[id0] || id0} 与 ${ZH_NAMES[id1] || id1} 夹 ${pName}`,
        });
      }
    }
  }

  const parallelItems: Array<{ desc: string }> = [];
  for (const pair of asArray(declParallel.parallel)) {
    if (Array.isArray(pair) && pair.length >= 2) {
      const k0 = String(pair[0]);
      const k1 = String(pair[1]);
      parallelItems.push({ desc: `${ZH_NAMES[k0] || k0} 与 ${ZH_NAMES[k1] || k1} 赤纬平行` });
    }
  }

  const antisciaItems: Array<{ desc: string }> = [];
  if (antiscias) {
    for (const [p1, p2Val] of Object.entries(antiscias)) {
      if (p2Val) {
        const p2 = String(p2Val);
        antisciaItems.push({ desc: `${ZH_NAMES[p1] || p1} 与 ${ZH_NAMES[p2] || p2} 互成映点` });
      }
    }
  }

  const normalAsp = asRecord(asRecord(r.aspects).normalAsp);
  const exactAsp: InfoDeckAspectItem[] = [];
  const appAsp: InfoDeckAspectItem[] = [];
  const sepAsp: InfoDeckAspectItem[] = [];

  for (const [p1, rawObj] of Object.entries(normalAsp)) {
    const obj = asNullableRecord(rawObj);
    if (!obj) continue;
    asArray(obj.Exact).forEach((a) => exactAsp.push({ ...asRecord(a), p1, status: "精准" }));
    asArray(obj.Applicative).forEach((a) => appAsp.push({ ...asRecord(a), p1, status: "入相" }));
    asArray(obj.Separative).forEach((a) => sepAsp.push({ ...asRecord(a), p1, status: "离相" }));
  }

  const elements = { 火: 0, 土: 0, 风: 0, 水: 0 };
  const modalities = { 基本: 0, 固定: 0, 变动: 0 };
  for (const p of planets) {
    const s = asString(p.sign);
    if (SIGN_ELEMENT_MAP[s]) elements[SIGN_ELEMENT_MAP[s]]++;
    if (SIGN_MODALITY_MAP[s]) modalities[SIGN_MODALITY_MAP[s]]++;
  }

  return {
    params,
    zodiacal,
    hsys,
    dayerStar,
    timerStar,
    ascLord,
    houses,
    planets,
    mutualList,
    receptionList,
    surroundItems,
    parallelItems,
    antisciaItems,
    allExact: dedupeAspects(exactAsp),
    allApp: dedupeAspects(appAsp),
    allSep: dedupeAspects(sepAsp),
    elements,
    modalities,
  };
}
