/** Ashtakoota scoring for sidereal lunar longitudes, matching the 3.14 tables. */
import { civilInputDateKey, civilInputDateToSlash } from "../calendar/civilCalendar";
import { invokeUniversalBackendRpc } from "../tauriBridge";
import { partnerFromChartParams, type RelativePair, type RelativePartnerBirth } from "./relativeMobile";

export type KootaName = "Varna" | "Vashya" | "Tara" | "Yoni" | "Graha Maitri" | "Gana" | "Bhakoot" | "Nadi";
export type KootaRow = { name: KootaName; max: number; score: number; classic: number };
export type KootaDosha = { koota: "Nadi" | "Bhakoot"; present: boolean; cancel: string[] };
export type AshtakootaResult = { rows: KootaRow[]; total: number; classicTotal: number; max: 36;
  doshas: KootaDosha[]; groomNakshatra: number; brideNakshatra: number; groomSign: number; brideSign: number };
export type AshtakootaSide = "inner" | "outer";
export type ScoredAshtakootaPair = AshtakootaResult & { maleSide: AshtakootaSide; ayanamsa: string };
type ScoreBirth = { date: string; time: string; zone: string; lat: number; lon: number };
type ScoreRequest = { inner: ScoreBirth; outer: ScoreBirth; siderealAyanamsa: string; maleSide: AshtakootaSide };
type ScoreEnvelope = { ResultCode: number; Result?: unknown };
export type FetchAshtakootaScore = (request: ScoreRequest) => Promise<ScoreEnvelope>;

export const KOOTA_LABELS: Record<KootaName, string> = {
  Varna: "种姓", Vashya: "相制", Tara: "星宿吉凶", Yoni: "生类", "Graha Maitri": "星主友谊",
  Gana: "性情组", Bhakoot: "星座距", Nadi: "脉",
};
const NAMES = Object.keys(KOOTA_LABELS) as KootaName[];
const DOSHA_CANCEL_LABELS: Record<string, string> = {
  sameSignDifferentNakshatra: "两人月亮同座不同宿",
  sameNakshatraDifferentSign: "两人月亮同宿不同座",
  sameNakshatraDifferentPada: "两人月亮同宿不同足",
  sameSignLord: "两人月亮所在座的座主是同一颗星",
  friendlySignLords: "两人月亮所在座的座主互为天然之友",
};
export const ashtakootaCancelLabel = (key: string) => DOSHA_CANCEL_LABELS[key] || key;

const picks = new Map<string, AshtakootaSide>();
const subscribers = new Set<() => void>();
const timeWithSeconds = (time: string) => time.length === 5 ? `${time}:00` : time;
const birthKey = ({ date, time, zone, latitude, longitude }: RelativePartnerBirth) =>
  JSON.stringify([civilInputDateKey(date), timeWithSeconds(time), zone, latitude, longitude]);
const pairKey = (a: RelativePartnerBirth, b: RelativePartnerBirth) => `${birthKey(a)}#${birthKey(b)}`;

function pickedAshtakootaSide({ a, b }: RelativePair): AshtakootaSide | undefined {
  const direct = picks.get(pairKey(a, b));
  const reversed = picks.get(pairKey(b, a));
  return direct ?? (reversed === "inner" ? "outer" : reversed === "outer" ? "inner" : undefined);
}

export function defaultAshtakootaSide(a: unknown, b: unknown): AshtakootaSide {
  const gender = (value: unknown) => String(value).toLowerCase();
  const female = (value: unknown) => ["0", "false", "女", "female", "f"].includes(gender(value));
  const male = (value: unknown) => ["1", "true", "男", "male", "m"].includes(gender(value));
  return (female(a) && !female(b)) || (male(b) && !male(a)) ? "outer" : "inner";
}

export function ashtakootaSideForPair(pair: RelativePair | null, a: unknown, b: unknown): AshtakootaSide {
  return (pair && pickedAshtakootaSide(pair)) || defaultAshtakootaSide(a, b);
}

/** Page preferences last for this running window and follow the two charts if they switch places. */
export function rememberAshtakootaSide(pair: RelativePair, side: AshtakootaSide, fallback: AshtakootaSide): void {
  const previous = pickedAshtakootaSide(pair);
  const key = pairKey(pair.a, pair.b);
  picks.delete(pairKey(pair.b, pair.a));
  picks.delete(key);
  if (side !== fallback) picks.set(key, side);
  while (picks.size > 32) picks.delete(picks.keys().next().value!);
  if (previous !== pickedAshtakootaSide(pair)) subscribers.forEach(listener => listener());
}

export function subscribeAshtakootaSide(listener: () => void): () => void {
  subscribers.add(listener);
  return () => { subscribers.delete(listener); };
}

type Source = { params?: Record<string, unknown>; settings?: Record<string, unknown>; result?: { params?: Record<string, unknown> } };
export function ashtakootaPreferenceForSources(self?: Source | null, partner?: Source | null): AshtakootaSide | null {
  const person = (source?: Source | null) => {
    const params = source?.params ?? source?.result?.params;
    const settings = source?.settings;
    const astrology = settings?.astrology;
    return partnerFromChartParams({ ...params, ...settings, ...(typeof astrology === "object" ? astrology : {}) });
  };
  const a = person(self), b = person(partner);
  return a && b ? pickedAshtakootaSide({ a, b }) ?? null : null;
}

const fetchAshtakootaScore: FetchAshtakootaScore = request => invokeUniversalBackendRpc("astroextra/ashtakoota", request);
const scoreBirth = (person: RelativePartnerBirth): ScoreBirth => ({
  date: civilInputDateToSlash(person.date), time: timeWithSeconds(person.time), zone: person.zone,
  lat: person.latitude, lon: person.longitude,
});

function completeScore(result: unknown, side: AshtakootaSide): result is ScoredAshtakootaPair {
  if (!result || typeof result !== "object") return false;
  const value = result as Partial<ScoredAshtakootaPair>;
  const inRange = (item: unknown, min: number, max: number) => typeof item === "number" && Number.isFinite(item) && item >= min && item <= max;
  const indexIn = (item: unknown, min: number, max: number) => Number.isInteger(item) && inRange(item, min, max);
  return value.maleSide === side && typeof value.ayanamsa === "string" && !!value.ayanamsa.trim() &&
    value.max === 36 && [value.total, value.classicTotal].every(item => inRange(item, 0, 36)) &&
    [value.groomSign, value.brideSign].every(item => indexIn(item, 0, 11)) &&
    [value.groomNakshatra, value.brideNakshatra].every(item => indexIn(item, 1, 27)) &&
    Array.isArray(value.rows) && value.rows.length === NAMES.length && value.rows.every((row, index) =>
      row?.name === NAMES[index] && row.max === index + 1 && [row.score, row.classic].every(item => inRange(item, 0, row.max))) &&
    Array.isArray(value.doshas) && value.doshas.length === 2 && new Set(value.doshas.map(item => item?.koota)).size === 2 &&
    value.doshas.every(item => item && ["Nadi", "Bhakoot"].includes(item.koota) && typeof item.present === "boolean" &&
      Array.isArray(item.cancel) && item.cancel.every(key => typeof key === "string"));
}

export async function requestAshtakootaScore(pair: RelativePair, ayanamsa: string, maleSide: AshtakootaSide,
  fetchScore: FetchAshtakootaScore = fetchAshtakootaScore): Promise<ScoredAshtakootaPair> {
  const response = await fetchScore({ inner: scoreBirth(pair.a), outer: scoreBirth(pair.b), siderealAyanamsa: ayanamsa, maleSide });
  if (response?.ResultCode !== 0 || !completeScore(response.Result, maleSide)) throw Error("本地八重合端点未返回同口径完整评分");
  return response.Result;
}

const VARNA = [3, 2, 1, 4, 3, 2, 1, 4, 3, 2, 1, 4];
const VARNA_CLASSIC = [2, 4, 3, 1, 2, 4, 3, 1, 2, 4, 3, 1];
const VASHYA = [[4, 7], [3, 6], [5], [7, 8], [6], [2, 11], [9, 5], [3], [11], [0, 10], [0], [9]];
const YONI = [0, 1, 2, 3, 3, 4, 5, 2, 5, 6, 6, 7, 8, 9, 8, 9, 10, 10, 4, 11, 12, 11, 13, 0, 13, 7, 1];
const YONI_TABLE = [
  [4,2,2,3,2,2,2,1,0,1,3,3,2,1], [2,4,3,3,2,2,2,2,3,1,2,3,2,0], [2,3,4,2,1,2,1,3,3,1,2,0,3,1],
  [3,3,2,4,2,1,1,1,1,2,2,2,0,2], [2,2,1,2,4,2,1,2,2,1,0,2,1,1], [2,2,2,1,2,4,0,2,2,1,3,3,2,1],
  [2,2,1,1,1,0,4,2,2,2,2,2,1,2], [1,2,3,1,2,2,2,4,3,0,3,2,2,1], [0,3,3,1,2,2,2,3,4,1,2,2,2,1],
  [1,1,1,2,1,1,2,0,1,4,1,1,2,1], [3,2,2,2,0,3,2,3,2,1,4,2,2,1], [3,3,0,2,2,3,2,2,2,1,2,4,3,2],
  [2,2,3,0,1,2,1,2,2,2,2,3,4,2], [1,0,1,2,1,1,2,1,1,1,1,2,2,4],
];
const GANA = [0,1,2,1,0,1,0,0,2,2,1,1,0,2,0,2,0,2,2,1,1,0,2,2,1,1,0];
const GANA_TABLE = [[6,6,1],[5,6,0],[0,0,6]];
const GANA_CLASSIC = [[6,6,0],[5,6,0],[1,0,6]];
const NADI = [0,1,2,2,1,0,0,1,2,2,1,0,0,1,2,2,1,0,0,1,2,2,1,0,0,1,2];
const LORD = ["Mars", "Venus", "Mercury", "Moon", "Sun", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Saturn", "Jupiter"];
const FRIENDS: Record<string, string[]> = { Sun:["Moon","Mars","Jupiter"], Moon:["Sun","Mercury"], Mars:["Sun","Moon","Jupiter"],
  Mercury:["Sun","Venus"], Jupiter:["Sun","Moon","Mars"], Venus:["Mercury","Saturn"], Saturn:["Mercury","Venus"] };
const ENEMIES: Record<string, string[]> = { Sun:["Venus","Saturn"], Moon:[], Mars:["Mercury"], Mercury:["Moon"],
  Jupiter:["Mercury","Venus"], Venus:["Sun","Moon"], Saturn:["Sun","Moon","Mars"] };

function norm(lon: number): number {
  if (!Number.isFinite(lon)) throw new Error("月亮黄经无效");
  const rem = lon % 360;
  return rem < 0 ? rem + 360 : rem;
}
function relation(a: string, b: string): "friend" | "enemy" | "neutral" {
  return FRIENDS[a].includes(b) ? "friend" : ENEMIES[a].includes(b) ? "enemy" : "neutral";
}
function maitri(a: string, b: string, classic: boolean): number {
  if (a === b) return classic ? 3 : 5;
  const key = [relation(a, b), relation(b, a)].sort().join(":");
  const values: Record<string, number> = { "friend:friend":5, "friend:neutral":4, "neutral:neutral":3,
    "enemy:friend":classic ? 2 : 1, "enemy:neutral":classic ? 1 : 0.5, "enemy:enemy":0 };
  return values[key];
}

export function calculateAshtakoota(groomMoon: number, brideMoon: number): AshtakootaResult {
  const g = norm(groomMoon), b = norm(brideMoon);
  const gs = Math.floor(g / 30), bs = Math.floor(b / 30);
  const gn = Math.min(26, Math.floor(g / (360 / 27) + 1e-9));
  const bn = Math.min(26, Math.floor(b / (360 / 27) + 1e-9));
  const gl = LORD[gs], bl = LORD[bs];
  const nadi = NADI[gn] === NADI[bn] ? 0 : 8;
  const distance = (bs - gs + 12) % 12 + 1;
  const bhakoot = [2, 12, 5, 9, 6, 8].includes(distance) ? 0 : 7;
  const vashya = gs === bs || (VASHYA[gs].includes(bs) && VASHYA[bs].includes(gs)) ? 2 :
    VASHYA[gs].includes(bs) || VASHYA[bs].includes(gs) ? 1 : 0;
  const good = (start: number, end: number) => ![3, 5, 7].includes(((end - start + 27) % 27 + 1) % 9);
  const tara = 1.5 * Number(good(bn, gn)) + 1.5 * Number(good(gn, bn));
  const standard = [Number(VARNA[gs] >= VARNA[bs]), vashya, tara, YONI_TABLE[YONI[gn]][YONI[bn]],
    maitri(gl, bl, false), GANA_TABLE[GANA[gn]][GANA[bn]], bhakoot, nadi];
  const classic = [...standard];
  classic[0] = Number(VARNA_CLASSIC[gs] >= VARNA_CLASSIC[bs]);
  classic[4] = maitri(gl, bl, true);
  classic[5] = GANA_CLASSIC[GANA[gn]][GANA[bn]];
  const nadiCancel: string[] = [];
  if (!nadi) {
    if (gs === bs && gn !== bn) nadiCancel.push("sameSignDifferentNakshatra");
    if (gn === bn && gs !== bs) nadiCancel.push("sameNakshatraDifferentSign");
    if (gn === bn && Math.floor(g * 108 / 360) % 4 !== Math.floor(b * 108 / 360) % 4)
      nadiCancel.push("sameNakshatraDifferentPada");
  }
  const bhakootCancel: string[] = [];
  if (!bhakoot) {
    if (gl === bl) bhakootCancel.push("sameSignLord");
    else if (relation(gl, bl) === "friend" && relation(bl, gl) === "friend") bhakootCancel.push("friendlySignLords");
  }
  return { rows: NAMES.map((name, i) => ({ name, max:i + 1, score:standard[i], classic:classic[i] })),
    total:standard.reduce((sum, value) => sum + value, 0), classicTotal:classic.reduce((sum, value) => sum + value, 0), max:36,
    doshas:[{ koota:"Nadi", present:!nadi, cancel:nadiCancel }, { koota:"Bhakoot", present:!bhakoot, cancel:bhakootCancel }],
    groomNakshatra:gn + 1, brideNakshatra:bn + 1, groomSign:gs, brideSign:bs };
}
