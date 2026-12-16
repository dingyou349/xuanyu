import { ZH_NAMES, ZH_SYMBOLS } from "./astroDeckConstants";
import { asNullableRecord, asRecord, type AstroRecord } from "../astro/astroTypes";

export const MUTED = "var(--xy-text-muted)";
export const GOLD = "var(--xy-gold)";
export const DANGER = "var(--xy-danger)";
export const JADE = "var(--xy-success)";

export const PHASE_LABEL: Record<string, string> = { cazimi: "核心", combust: "焦伤", underBeams: "日光束下", free: "自由光" };
export const PHASIS_EVENT_LABEL: Record<string, string> = { morningRising: "晨星初现", eveningSetting: "昏星初没" };
export const SEASON_T: Record<string, string> = { "春": "春·主宰", "夏": "夏·宰执", "秋": "秋·受制", "冬": "冬·被执", "中": "中" };
export const TYPE_COL: Record<string, string> = { "围攻": DANGER, "围荣": GOLD, "围耀": "var(--xy-accent)" };
export const APOGEE_DIR: Record<string, string> = { rising: "升·趋远地点", falling: "降·趋近地点" };
export const APOGEE_NUM: Record<string, string> = { increasing: "数增·渐疾", decreasing: "数减·渐迟" };
export const APOGEE_LIGHT: Record<string, string> = { waxing: "光增·渐盈", waning: "光减·渐亏" };
export const QUALITY: Record<string, string> = { B: "明", D: "暗", E: "空", S: "烟" };
export const QUALITY_TIP: Record<string, string> = { B: "光明·增吉", D: "黑暗·减力", E: "空虚·中性", S: "烟雾·微凶" };
export const QUALITY_COL: Record<string, string> = { B: JADE, D: DANGER, E: MUTED, S: GOLD };
export const SPECIAL: Record<string, string> = { pitted: "陷度", azemene: "慢病度", fortune: "增福度" };
export const SPECIAL_TIP: Record<string, string> = { pitted: "落此度力弱受损", azemene: "主残疾·慢性病", fortune: "吉力增益" };
export const SPECIAL_COL: Record<string, string> = { pitted: DANGER, azemene: DANGER, fortune: JADE };

export const BODY_IDS = ["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn"];
export const MONOMOIRIA_SYSTEM_OPTIONS: Array<{ value: "chaldean" | "triplicity"; label: string }> = [
  { value: "chaldean", label: "迦勒底序" },
  { value: "triplicity", label: "三分序" },
];

export const CLASSICAL_SECTIONS = {
  configurations: "格局补充",
  aspects: "相位动态",
  conditions: "状态",
  degrees: "度数",
  medical: "医疗",
  lifespan: "寿命",
  derivations: "衍化",
};

export const sym = (id: string) => (id && ZH_SYMBOLS[id]) || "";
export const pn = (id: string) => (id && ZH_NAMES[id]) || id || "";

export interface ClassicalObject {
  id: string;
  lon?: number;
  sign?: string;
  signlon?: number;
  decl?: number;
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
  apogeeDir?: string;
  numberTrend?: string;
  lightTrend?: string;
  mansion?: { idx?: number; cn?: string; nature?: string; use?: string };
  degreeQuality?: string;
  degreeGender?: string;
  specialDegree?: Record<string, boolean>;
  monomoiria?: string;
  ninthPart?: string;
  darijan?: string;
  dignities?: { face?: string };
}

export interface SurroundRayPoint {
  id: string;
  aspect?: number | string | null;
  delta?: number | string | null;
}

export interface BesiegeActor {
  id: string;
  season?: string;
  retro?: boolean;
}

export interface BesiegeDefense {
  id: string;
  byBody?: boolean;
  strong?: boolean;
}

export interface BesiegementDetail {
  kind: string;
  nature?: string;
  target: string;
  targetRetro?: boolean;
  severe?: boolean;
  besiegers?: BesiegeActor[];
  defense?: BesiegeDefense[];
}

export interface ClassicalMutualItem {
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
}

export interface ClassicalReceptionItem {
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
}

export interface ClassicalTabDerivedData {
  hasObjects: boolean;
  objects: ClassicalObject[];
  isDiurnal: boolean;
  besiegement: BesiegementDetail[];
  findObj: (id: string) => ClassicalObject | undefined;
  selectedMutuals: ClassicalMutualItem[];
  selectedReceptions: ClassicalReceptionItem[];
  nativeAttacks: Array<{ target: string; label: string; left: SurroundRayPoint; right: SurroundRayPoint }>;
  nativeHouses: Array<{ target: string; left: SurroundRayPoint; right: SurroundRayPoint }>;
  nativePlanets: Array<{ target: string; left: string; right: string }>;
  attacks: Array<{ tag: string; desc: string; ids?: string[] }>;
  houseClamps: Array<{ tag: string; desc: string; ids?: string[] }>;
  planetClamps: Array<{ tag: string; desc: string; ids?: string[] }>;
  encircle: Array<{ left: string; right: string; mid: string; span: number }>;
  oobRows: ClassicalObject[];
  phasisRows: ClassicalObject[];
  joyRows: ClassicalObject[];
  feralRows: ClassicalObject[];
  apogeeRows: ClassicalObject[];
  mansionRows: ClassicalObject[];
  qualityRows: ClassicalObject[];
  specialRows: ClassicalObject[];
  bodyRows: ClassicalObject[];
  degreeLords: ClassicalObject[];
  parallelGroups: string[][];
  contraGroups: Array<[string, string[]]>;
  sectLight: string;
  sectBenefic: string;
  sectMalefic: string;
  sameSect: string[];
  contraSect: string[];
}

function asObj(v: unknown): AstroRecord {
  return asRecord(v);
}

function asList(v: unknown): unknown[] {
  return Array.isArray(v) ? v : [];
}

function asRayPoint(v: unknown): SurroundRayPoint {
  const o = asRecord(v);
  return {
    id: typeof o.id === "string" ? o.id : "",
    aspect: typeof o.aspect === "number" || typeof o.aspect === "string" ? o.aspect : null,
    delta: typeof o.delta === "number" || typeof o.delta === "string" ? o.delta : null,
  };
}

export function buildClassicalTabData({
  chartData,
  mutualList,
  receptionList,
  surroundItems,
  visibleStars,
  referenceLayout,
}: {
  chartData: unknown;
  mutualList: ClassicalMutualItem[];
  receptionList: ClassicalReceptionItem[];
  surroundItems: Array<{ tag: string; desc: string; ids?: string[] }>;
  visibleStars?: string[];
  referenceLayout: boolean;
}): ClassicalTabDerivedData {
  const env = asRecord(chartData);
  const result = asRecord(env.result);
  const chart = asRecord(result.chart);
  const hasObjects = Array.isArray(chart.objects);
  const rawObjects = hasObjects ? (chart.objects as unknown[]) : [];
  const objects: ClassicalObject[] = rawObjects.filter((o): o is ClassicalObject => Boolean(asNullableRecord(o)));
  const isDiurnal = !!(chart.isDiurnal ?? result.isDiurnal);
  const nestedResult = asRecord(result.Result);
  const nativeSurround = asNullableRecord(nestedResult.surround) ?? asRecord(result.surround);
  const besiegement: BesiegementDetail[] = Array.isArray(nativeSurround.besiegement)
    ? (nativeSurround.besiegement as BesiegementDetail[])
    : [];
  const findObj = (id: string) => objects.find((o) => o && o.id === id);
  const selected = new Set(visibleStars || []);
  const canDisplay = (id?: string) => !selected.size || !id || selected.has(id);

  const selectedMutuals = mutualList.filter((m) => canDisplay(m.idA) && canDisplay(m.idB));
  const selectedReceptions = receptionList.filter((r) => canDisplay(r.beneId) && canDisplay(r.suppId));

  const ATK_PAIRS: Array<[string, string]> = referenceLayout
    ? [["MinDelta", "最近相位点"], ["MarsSaturn", "火土围攻"], ["SunMoon", "日月围耀"], ["VenusJupiter", "金木围荣"]]
    : [["SunMoon", "日月围耀"], ["VenusJupiter", "金木围荣"], ["MarsSaturn", "火土围攻"], ["MinDelta", "最近相位点"]];

  const nativeAttacks: Array<{ target: string; label: string; left: SurroundRayPoint; right: SurroundRayPoint }> = [];
  for (const [target, obj] of Object.entries(asObj(nativeSurround.attacks))) {
    for (const [key, label] of ATK_PAIRS) {
      const items = asList(asObj(obj)[key]);
      if (items.length === 2) {
        const left = asRayPoint(items[0]);
        const right = asRayPoint(items[1]);
        if (canDisplay(target) && canDisplay(left.id) && canDisplay(right.id)) {
          nativeAttacks.push({ target, label, left, right });
        }
      }
    }
  }

  const nativeHouses: Array<{ target: string; left: SurroundRayPoint; right: SurroundRayPoint }> = [];
  for (const [target, items] of Object.entries(asObj(nativeSurround.houses))) {
    const list = asList(items);
    if (list.length === 2) {
      const left = asRayPoint(list[0]);
      const right = asRayPoint(list[1]);
      if (canDisplay(left.id) && canDisplay(right.id)) {
        nativeHouses.push({ target, left, right });
      }
    }
  }

  const nativePlanets: Array<{ target: string; left: string; right: string }> = [];
  for (const [target, data] of Object.entries(asObj(nativeSurround.planets))) {
    if (target === "BySunMoon") {
      const id = asObj(data).id;
      if (typeof id === "string" && id && canDisplay(id)) {
        nativePlanets.push({ target: id, left: "Sun", right: "Moon" });
      }
      continue;
    }
    const list = Array.isArray(data) ? data : asList(asObj(data).SunMoon);
    if (list.length === 2) {
      const left = String(asObj(list[0]).id ?? list[0]);
      const right = String(asObj(list[1]).id ?? list[1]);
      if (canDisplay(target) && (asObj(data).SunMoon || (canDisplay(left) && canDisplay(right)))) {
        nativePlanets.push({ target, left, right });
      }
    }
  }

  const attacks = surroundItems.filter((s) => s.tag === "围攻" && (s.ids || []).every(canDisplay));
  const houseClamps = surroundItems.filter((s) => s.tag === "夹宫" && (s.ids || []).every(canDisplay));
  const planetClamps = surroundItems.filter((s) => s.tag === "夹星" && (s.ids || []).every(canDisplay));

  const encircle: Array<{ left: string; right: string; mid: string; span: number }> = [];
  const bodies = objects.filter((o): o is ClassicalObject & { lon: number } =>
    Boolean(o && BODY_IDS.includes(o.id) && typeof o.lon === "number"));
  if (bodies.length >= 3) {
    const sorted = bodies.toSorted((a, b) => a.lon - b.lon);
    const n = sorted.length;
    const norm = (x: number) => ((x % 360) + 360) % 360;
    for (let i = 0; i < n; i += 1) {
      const mid = sorted[i];
      const left = sorted[(i - 1 + n) % n];
      const right = sorted[(i + 1) % n];
      const span = norm(mid.lon - left.lon) + norm(right.lon - mid.lon);
      if (span < 90 && canDisplay(left.id) && canDisplay(right.id) && canDisplay(mid.id)) {
        encircle.push({ left: left.id, right: right.id, mid: mid.id, span });
      }
    }
  }

  const oobRows = objects.filter((o) => o && o.outOfBounds && canDisplay(o.id));
  const phasisRows = objects.filter((o) => o && o.phase && canDisplay(o.id));
  const joyRows = objects.filter((o) => o && o.joy && canDisplay(o.id));
  const sectRows = objects.filter((o) => o && o.ofSect !== undefined && canDisplay(o.id));
  const statusObjects = BODY_IDS.map(findObj).filter((o): o is ClassicalObject => Boolean(o && canDisplay(o.id)));
  const feralRows = statusObjects.filter((o) => o.feral);
  const apogeeRows = statusObjects.filter((o) => o.apogeeDir);

  const moon = findObj("Moon");
  const asc = findObj("Asc");
  const mansionRows = [moon, asc].filter((o): o is ClassicalObject => Boolean(o && o.mansion));
  const qualityRows = statusObjects.filter((o) => o.degreeQuality);
  const specialRows = statusObjects.filter((o) => o.specialDegree && Object.values(o.specialDegree).some(Boolean));
  const bodyRows = statusObjects.filter((o) => o.sign);
  const degreeLords = statusObjects.filter((o) => o.monomoiria || o.ninthPart || o.darijan);

  const declParallel = asRecord(result.declParallel ?? result.declinationParallel);
  const parallelGroups: string[][] = Array.isArray(declParallel.parallel)
    ? declParallel.parallel.filter((g): g is string[] => Array.isArray(g))
    : [];
  const contraGroups: Array<[string, string[]]> = Object.entries(asObj(declParallel.contraParallel))
    .filter((entry): entry is [string, string[]] => Array.isArray(entry[1]) && entry[1].length > 0);

  return {
    hasObjects, objects, isDiurnal, besiegement, findObj,
    selectedMutuals, selectedReceptions, nativeAttacks, nativeHouses, nativePlanets,
    attacks, houseClamps, planetClamps, encircle,
    oobRows, phasisRows, joyRows, feralRows, apogeeRows,
    mansionRows, qualityRows, specialRows, bodyRows, degreeLords,
    parallelGroups, contraGroups,
    sectLight: isDiurnal ? "Sun" : "Moon",
    sectBenefic: isDiurnal ? "Jupiter" : "Venus",
    sectMalefic: isDiurnal ? "Saturn" : "Mars",
    sameSect: sectRows.filter((o) => !!o.ofSect).map((o) => o.id),
    contraSect: sectRows.filter((o) => !o.ofSect).map((o) => o.id),
  };
}
