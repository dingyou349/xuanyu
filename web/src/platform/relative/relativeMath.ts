/**
 * 合盘（relativechart）未尽诸法 · 原版纯算法 TS 端口（非逐字 JS 副本）。
 *
 * 原版这几法的算式在 astropy 后端（前端只渲染响应），故本文件按**原版 Python 函数体逐行同构**移植：
 * 同名函数、同判定分支、同常量表、同取整/归一化次序；仅在容器（类型标注、返回值字段名）上适配 TS。
 * 每个函数头记原版路径；逐例金标（原版 python -I 直执行）与还原校验见
 *   web/tests/relative-extra-original-source-parity.test.ts
 *   web/tests/fixtures/relative-extra-original-source-oracle.json（meta.python 记各原版文件 sha256）
 *
 * 原版来源：
 *   astropy/astrostudy/helper.py            —— getMiddleDate（儒略日时间中点）/ getMiddleSpace（短弧空间中点）
 *                                              / splitDegree / convert*To*（经纬度串 ↔ 十进制度）
 *   astropy/astrostudy/astroextra.py        —— score_relative_comp（关系量化评分纯函数）+ 三张权重表
 *   astropy/astrostudy/germany/midpoint.py  —— MidPoint.getMidpoints（非 uranian 历史路径：合盘复用）
 *   astropy/astrostudy/modern/chartcomp.py  —— antiAtoB / cantiAtoB / midpointAtoB / compute 内相位四段
 *   astropy/astrostudy/modern/chartcomposite.py —— 逐因子短弧中点（objects 与 angles 两段）
 */

import { astroYear, civilJulday, civilRevjul, formatCivilDate } from "../calendar/civilCalendar";
// ───────────────────────── Python 语义小工具（int()/round()/取余） ─────────────────────────
/** Python int(str)：可选正负号 + 十进制整数；非法抛出（原版对非法输入同抛 ValueError）。 */
function pyInt(value: unknown): number {
  const text = String(value).trim();
  if (!/^[+-]?\d+$/.test(text)) throw new Error(`invalid literal for int(): ${text}`);
  return Number(text);
}
/** Python round(x)：银行家取整（.5 取偶）。 */
export function pyRound(value: number): number {
  const floor = Math.floor(value);
  const diff = value - floor;
  if (diff > 0.5) return floor + 1;
  if (diff < 0.5) return floor;
  return floor % 2 === 0 ? floor : floor + 1;
}
/**
 * Python round(x, ndigits)：按双精度**真值十进制展开**正确舍入（.5 取偶）。
 * 不能写成 pyRound(x*10^n)/10^n —— 乘法自身误差会把 46.450000000000003 折成 464.5 恰好平局而少进一位。
 */
export function pyRoundDigits(value: number, ndigits: number): number {
  if (!Number.isFinite(value)) return value;
  // toPrecision(17) 足以唯一定位该 double 的数值（尾数溢出位不影响“非平局”判定）。
  let text = value.toPrecision(17);
  if (/e/i.test(text)) text = expandExponent(text);
  const negative = text.startsWith("-");
  if (negative) text = text.slice(1);
  const [intPart, fracPart = ""] = text.split(".");
  if (fracPart.length <= ndigits) return value;
  const kept = fracPart.slice(0, ndigits);
  const next = fracPart.charCodeAt(ndigits) - 48;
  const rest = fracPart.slice(ndigits + 1);
  let roundUp = false;
  if (next > 5) roundUp = true;
  else if (next === 5) {
    if (/[1-9]/.test(rest)) roundUp = true;
    else roundUp = (kept.length > 0 ? kept.charCodeAt(kept.length - 1) - 48 : intPart.charCodeAt(intPart.length - 1) - 48) % 2 === 1;
  }
  let digits = intPart + kept;
  if (roundUp) {
    digits = String(BigInt(digits) + 1n).padStart(digits.length, "0");
  }
  const cut = digits.length - ndigits;
  const out = Number(`${digits.slice(0, cut) || "0"}.${digits.slice(cut) || "0"}`);
  return negative ? -out : out;
}
function expandExponent(text: string): string {
  const match = /^([+-]?)(\d+)(?:\.(\d+))?e([+-]\d+)$/i.exec(text);
  if (!match) return text;
  const [, sign, intPart, fracPart = "", expText] = match;
  const exp = Number(expText);
  const digits = intPart + fracPart;
  const pointAt = intPart.length + exp;
  if (pointAt <= 0) return `${sign}0.${"0".repeat(-pointAt)}${digits}`;
  if (pointAt >= digits.length) return `${sign}${digits}${"0".repeat(pointAt - digits.length)}`;
  return `${sign}${digits.slice(0, pointAt)}.${digits.slice(pointAt)}`;
}
/** Python int(x)：向零截断。 */
const pyTrunc = (value: number): number => Math.trunc(value);
/** Python '%02d'。 */
const pad2 = (value: number): string => String(Math.abs(value)).padStart(2, "0");

// ───────────────────────── helper.py：经纬度串 ↔ 十进制度 ─────────────────────────
// 原版行：astrostudy/helper.py convertLatStrToDegree / convertLonStrToDegree / convertLatToStr / convertLonToStr
export function splitDegree(degree: number): [number, number] {
  const deg = Math.trunc(degree);
  let minute = pyRound((degree - deg) * 60);
  let degOut = deg;
  if (minute >= 60) {
    degOut += 1;
    minute -= 60;
  } else if (minute <= -60) {
    degOut -= 1;
    minute += 60;
  }
  return [degOut, minute];
}

/** Python int(str) 的容错版：非法（含小数）→ 0（原版 try/except ValueError 的 else 分支）。 */
function minutesOf(text: string | undefined): number {
  if (!text) return 0;
  return /^[+-]?\d+$/.test(text.trim()) ? Number(text.trim()) : 0;
}

export function convertLatStrToDegree(lat: unknown): number {
  if (typeof lat === "number") return lat;
  const latstr = String(lat).toLowerCase();
  if (!latstr.includes("n") && !latstr.includes("s")) {
    const value = Number(latstr.trim() === "" ? NaN : latstr);
    return Number.isFinite(value) ? value : 0.0;
  }
  let positive = 1;
  let parts = latstr.split("n");
  if (parts.length === 1) {
    parts = latstr.split("s");
    positive = -1;
  }
  const min = minutesOf(parts[1]);
  const deg = pyInt(parts[0].trim());
  return (deg + min / 60.0) * positive;
}

export function convertLonStrToDegree(lon: unknown): number {
  if (typeof lon === "number") return lon;
  const lonstr = String(lon).toLowerCase();
  if (!lonstr.includes("e") && !lonstr.includes("w")) {
    const value = Number(lonstr.trim() === "" ? NaN : lonstr);
    return Number.isFinite(value) ? value : 0.0;
  }
  let positive = 1;
  let parts = lonstr.split("e");
  if (parts.length === 1) {
    parts = lonstr.split("w");
    positive = -1;
  }
  const min = minutesOf(parts[1]);
  const deg = pyInt(parts[0].trim());
  return (deg + min / 60.0) * positive;
}

export function convertLatToStr(degree: number): string {
  const [deg, minute] = splitDegree(degree);
  const latdeg = deg >= 0 ? deg : -deg;
  const latmin = minute >= 0 ? minute : -minute;
  const dir = deg >= 0 ? "n" : "s";
  return String(latdeg) + dir + (latmin >= 10 ? String(latmin) : "0" + String(latmin));
}

export function convertLonToStr(degree: number): string {
  const [deg, minute] = splitDegree(degree);
  const londeg = deg >= 0 ? deg : -deg;
  const lonmin = minute >= 0 ? minute : -minute;
  const dir = deg >= 0 ? "e" : "w";
  return String(londeg) + dir + (lonmin >= 10 ? String(lonmin) : "0" + String(lonmin));
}

// ───────────────────────── 儒略日（swisseph julday/revjul 同历法域） ─────────────────────────
// 本机 pyswisseph（原版应用运行时）julday/revjul 为**先行格里历**（proleptic Gregorian，无 1582 切换；
// 实测 1000-01-01→2086302.5、100-02-28→1757642.5 均与 Meeus 格里历同式；astroextra 亦显式传 GREG_CAL）。
export function julday(year: number, month: number, day: number, hourUT: number): number {
  let y = year;
  let m = month;
  if (m <= 2) {
    y -= 1;
    m += 12;
  }
  const a = Math.floor(y / 100);
  const b = 2 - a + Math.floor(a / 4);
  return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + day + b - 1524.5 + hourUT / 24;
}
export function revjul(jd: number): { year: number; month: number; day: number; hour: number } {
  const z = Math.floor(jd + 0.5);
  const a = Math.floor((z - 1867216.25) / 36524.25);
  const b = z + 1 + a - Math.floor(a / 4) + 1524;
  const c = Math.floor((b - 122.1) / 365.25);
  const d = Math.floor(365.25 * c);
  const e = Math.floor((b - d) / 30.6001);
  const day = b - d - Math.floor(30.6001 * e) + (jd + 0.5 - z);
  const month = e < 14 ? e - 1 : e - 13;
  const year = month > 2 ? c - 4716 : c - 4715;
  const hour = (jd + 0.5 - z) * 24;
  return { year, month, day: Math.trunc(day), hour };
}

// ───────────────────────── helper.getMiddleDate：儒略日时间中点 ─────────────────────────
// v3.12 astrostudy/helper.py getMiddleDate：民用历/历史纪年，两端各归 UT 取 JD 中点 → 分钟级取整 → 按 zone1 回落当地。
function zoneHours(z: unknown): number {
  try {
    const s = String(z !== undefined && z !== null ? z : "+00:00").trim();
    const sign = s.startsWith("-") ? -1.0 : 1.0;
    const hp = (s.replace(/^[+-]/, "").split(":").concat(["0"])).slice(0, 2);
    const h = Number(hp[0]);
    const m = Number(hp[1]);
    if (!Number.isFinite(h) || !Number.isFinite(m)) return 0.0;
    return sign * (h + m / 60.0);
  } catch {
    return 0.0;
  }
}
function dateTimeParts(d: unknown, t: unknown): [number, number, number, number, number] {
  const ds = String(d).trim();
  const neg = ds.startsWith("-");
  const p = ds.replace(/^-/, "").split("-").flatMap((chunk) => chunk.split("/"));
  const tp = String(t).split(":").concat(["0", "0"]).slice(0, 3);
  return [
    pyInt(p[0]) * (neg ? -1 : 1),
    pyInt(p[1]),
    pyInt(p[2]),
    pyInt(tp[0]),
    pyInt(tp[1]),
  ];
}
export interface MiddleDateResult {
  date: string;
  time: string;
  zone: unknown;
}
export function middleDate(
  date1: unknown, time1: unknown, date2: unknown, time2: unknown, zone1?: unknown, zone2?: unknown,
): MiddleDateResult {
  const [y1, m1, d1, hh1, mi1] = dateTimeParts(date1, time1);
  const [y2, m2, d2, hh2, mi2] = dateTimeParts(date2, time2);
  const z1 = zoneHours(zone1);
  const z2 = zoneHours(zone2);
  const jd1 = civilJulday(astroYear(y1), m1, d1, hh1 + mi1 / 60.0 - z1);
  const jd2 = civilJulday(astroYear(y2), m2, d2, hh2 + mi2 / 60.0 - z2);
  let jdm = (jd1 + jd2) / 2.0 + z1 / 24.0; // 回落 zone1 当地钟面
  jdm = pyRound(jdm * 1440.0) / 1440.0; // 分钟级取整
  let [year, month, day, ut] = civilRevjul(jdm);
  let hh = pyTrunc(ut + 1e-6);
  let mi = pyTrunc(pyRound((ut - hh) * 60.0));
  if (mi === 60) {
    [year, month, day, ut] = civilRevjul(jdm + 30.0 / 86400.0);
    hh = pyTrunc(ut + 1e-6);
    mi = 0;
  }
  return {
    date: formatCivilDate(year, month, day, '/'),
    time: `${pad2(hh)}:${pad2(mi)}`,
    zone: zone1,
  };
}

// ───────────────────────── helper.getMiddleSpace：短弧空间中点 ─────────────────────────
// 原版行：astrostudy/helper.py getMiddleSpace（经度取短弧中点；纬度直接平均）。
export interface MiddleSpaceResult {
  lat: string;
  lon: string;
}
export function middleSpace(lat1: unknown, lon1: unknown, lat2: unknown, lon2: unknown): MiddleSpaceResult {
  const latdeg1 = convertLatStrToDegree(lat1);
  const londeg1 = convertLonStrToDegree(lon1);
  const latdeg2 = convertLatStrToDegree(lat2);
  const londeg2 = convertLonStrToDegree(lon2);
  const latdeg = (latdeg1 + latdeg2) / 2;
  const d = ((londeg2 - londeg1 + 540.0) % 360.0) - 180.0;
  const londeg = ((londeg1 + d / 2.0 + 540.0) % 360.0) - 180.0;
  return { lat: convertLatToStr(latdeg), lon: convertLonToStr(londeg) };
}

// ───────────────────────── astroextra.py：关系量化评分 ─────────────────────────
// 原版行：astrostudy/astroextra.py RELATIVE_ASPECT_WEIGHT / RELATIVE_BODY_WEIGHT* / score_relative_comp
export const RELATIVE_ASPECT_WEIGHT: Record<number, number> = { 0: 6, 60: 3, 90: -4, 120: 4, 180: -5 };
export const CROSS_ASPECT_ORB = 1;
export const RELATIVE_BODY_WEIGHT_DEFAULT = 0.1;
export const RELATIVE_BODY_WEIGHT: Record<string, number> = {
  // 七星（个人/社会主星）
  Sun: 1.0, Moon: 1.0, Mercury: 1.0, Venus: 1.0, Mars: 1.0, Jupiter: 1.0, Saturn: 1.0,
  // 四轴（关系轴/事业轴，合盘中与主星同重）
  Asc: 1.0, Desc: 1.0, MC: 1.0, IC: 1.0,
  // 三王（世代星，合盘仍具张力）
  Uranus: 0.6, Neptune: 0.6, Pluto: 0.6,
  // 婚神（婚姻小行星，关系专属）
  Juno: 0.5,
  // 交点（业力关系轴）
  "North Node": 0.4, "South Node": 0.4,
  // 其余小行星 + 凯龙
  Ceres: 0.2, Pallas: 0.2, Vesta: 0.2, Pholus: 0.2, Chiron: 0.2,
  // 杂点（朔望/福点/暗月/紫气/月亮远近地点）——未列天体亦落默认 0.1
  "Dark Moon": 0.1, "Purple Clouds": 0.1, Syzygy: 0.1, "Pars Fortuna": 0.1,
  Intp_Apog: 0.1, Intp_Perg: 0.1,
};

export interface RelativeScoreItem {
  a: string;
  b: string;
  aspect: number;
  orb: number;
  impact: number;
  direction: string;
}
export interface RelativeScoreResult {
  score: number;
  aspects: RelativeScoreItem[];
  highlights: RelativeScoreItem[];
  challenges: RelativeScoreItem[];
}
/** 原版 safe_float：可转数值取原值，否则回退默认。 */
function safeFloat(value: unknown, fallback: number): number {
  const n = typeof value === "string" ? Number(value.trim() === "" ? NaN : value) : Number(value);
  return Number.isFinite(n) ? n : fallback;
}

export function scoreRelativeComp(
  comp: Record<string, any> | null | undefined,
  bodyWeight?: Record<string, number>,
): RelativeScoreResult {
  const weights = bodyWeight === undefined ? RELATIVE_BODY_WEIGHT : bodyWeight;
  const crossOrb = safeFloat(comp?.crossOrb, CROSS_ASPECT_ORB) || CROSS_ASPECT_ORB;
  const bw = (name: string) => (weights[name] !== undefined ? weights[name] : RELATIVE_BODY_WEIGHT_DEFAULT);
  let score = 50;
  const highlights: RelativeScoreItem[] = [];
  const challenges: RelativeScoreItem[] = [];
  const flat: RelativeScoreItem[] = [];
  const seen = new Set<string>();
  for (const groupKey of ["outToInAsp", "inToOutAsp"]) {
    for (const row of ((comp || {})[groupKey] || [])) {
      const key = row.id;
      for (const asp of (row.objects || [])) {
        const deg = pyTrunc(asp.aspect !== undefined ? Number(asp.aspect) : -999);
        const weight = RELATIVE_ASPECT_WEIGHT[deg] !== undefined ? RELATIVE_ASPECT_WEIGHT[deg] : 0;
        const bId = asp.id || asp.idB || asp.obj || "";
        // The reverse group mirrors the same cross-chart contact. Keep the
        // chart identities ordered: A Sun/B Moon is distinct from A Moon/B Sun.
        const pair = groupKey === "outToInAsp" ? [key, bId, deg] : [bId, key, deg];
        const pairKey = JSON.stringify(pair);
        if (seen.has(pairKey)) continue;
        seen.add(pairKey);
        const orb = safeFloat(asp.orb !== undefined ? asp.orb : (asp.delta !== undefined ? asp.delta : 0), 0);
        const bodyMult = bw(key) * bw(bId);
        const impact = weight * bodyMult * Math.max(0.2, 1.0 - Math.min(orb, crossOrb) / crossOrb);
        score += impact;
        const item: RelativeScoreItem = { a: key, b: bId, aspect: deg, orb, impact, direction: groupKey };
        flat.push(item);
        if (impact > 0) highlights.push(item);
        else if (impact < 0) challenges.push(item);
      }
    }
  }
  const byImpactDesc = (x: RelativeScoreItem, y: RelativeScoreItem) => Math.abs(y.impact) - Math.abs(x.impact);
  return {
    score: Math.max(0, Math.min(100, pyRoundDigits(score, 1))),
    aspects: flat.slice().sort(byImpactDesc).slice(0, 80),
    highlights: highlights.slice().sort((x, y) => y.impact - x.impact).slice(0, 20),
    challenges: challenges.slice().sort((x, y) => x.impact - y.impact).slice(0, 20),
  };
}

// ───────────────────────── germany/midpoint.py：中点表（合盘历史路径） ─────────────────────────
// 原版行：astrostudy/germany/midpoint.py LIST_OBJ 与 MidPoint.getMidpoints（uranian=False 分支）。
export const MIDPOINT_FACTOR_IDS: string[] = [
  "Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn",
  "North Node", "South Node", "Uranus", "Neptune", "Pluto",
  "Dark Moon", "Purple Clouds",
];
const LIST_SIGNS = [
  "Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo",
  "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces",
];

export interface ChartPoint {
  id: string;
  lon: number;
}
export interface MidpointRow {
  lon: number;
  signlon: number;
  sign: string;
  idA: string;
  idB: string;
}
export function originalMidpoints(factors: ChartPoint[]): MidpointRow[] {
  const byId = new Map<string, ChartPoint>();
  // 原版因子黄经均经 flatlib relocate（angle.norm）归一；此处同式归一，非法/超界入参不再另作处理。
  for (const factor of factors) byId.set(factor.id, { id: factor.id, lon: pyMod360(factor.lon) });
  const objs = MIDPOINT_FACTOR_IDS.filter((id) => byId.has(id)).map((id) => byId.get(id)!);
  const middegrees = new Set<number>();
  const mids: MidpointRow[] = [];
  for (const objA of objs) {
    for (const objB of objs) {
      if (objA.id === objB.id) continue;
      let mid = (objA.lon + objB.lon) / 2.0;
      if (Math.abs(mid - objA.lon) > 90) mid = (mid + 180) % 360;
      if (middegrees.has(mid)) continue; // 原版按浮点精确值去重
      const sigidx = Math.trunc(mid / 30);
      mids.push({ lon: mid, signlon: mid % 30, sign: LIST_SIGNS[sigidx], idA: objA.id, idB: objB.id });
      middegrees.add(mid);
    }
  }
  return mids.sort((a, b) => a.lon - b.lon);
}

// ───────────────────────── modern/chartcomp.py：相位/映点/反映点/中点接触 ─────────────────────────
// 原版行：astrostudy/modern/chartcomp.py compute 内四段与 antiAtoB / cantiAtoB / midpointAtoB。
/** flatlib Object.antiscia()/.cantiscia()（relocate 内 angle.norm = Python `value % 360.0`）；perchart 灌入 antisciaPoint/cantisciaPoint。 */
function pyMod360(value: number): number {
  const r = value % 360;
  return r < 0 ? r + 360 : r; // 单次加法保精度：写成双模 (x%360+360)%360 会在 360−lon 上丢 ~1e-13
}
export function antisciaPointLon(lon: number): number {
  // flatlib antiscia() 的实参是 `360 - obj.lon + 180`（左结合）——逐位同源，勿化简成 180 - lon
  return pyMod360((360 - lon) + 180);
}
export function cantisciaPointLon(lon: number): number {
  return pyMod360(360 - lon);
}
function shortestDelta(a: number, b: number): number {
  let delta = Math.abs(a - b);
  if (delta > 180) delta = 360 - delta;
  return delta;
}

export interface AspectRow {
  id: string;
  objects: { id: string; aspect: number; delta: number }[];
}
/** 原版 ChartComp.compute：目标盘各点对另一盘的 0/60/90/120/180 相位（严格 <1°，首个命中分支生效）。 */
export function aspectRows(targets: ChartPoint[], others: ChartPoint[]): AspectRow[] {
  const res: AspectRow[] = [];
  for (const target of targets) {
    const found: AspectRow["objects"] = [];
    const targetLon = pyMod360(target.lon);
    for (const other of others) {
      const delta = shortestDelta(targetLon, pyMod360(other.lon));
      let aspect = -1;
      let out = delta;
      if (delta < CROSS_ASPECT_ORB) aspect = 0;
      else if (Math.abs(delta - 60) < CROSS_ASPECT_ORB) { aspect = 60; out = Math.abs(delta - 60); }
      else if (Math.abs(delta - 90) < CROSS_ASPECT_ORB) { aspect = 90; out = Math.abs(delta - 90); }
      else if (Math.abs(delta - 120) < CROSS_ASPECT_ORB) { aspect = 120; out = Math.abs(delta - 120); }
      else if (Math.abs(delta - 180) < CROSS_ASPECT_ORB) { aspect = 180; out = Math.abs(delta - 180); }
      if (aspect >= 0) found.push({ id: other.id, aspect, delta: out });
    }
    res.push({ id: target.id, objects: found });
  }
  return res;
}

export interface AntisciaContact {
  idA: string;
  idB: string;
  delta: number;
}
/** 原版 ChartComp.antiAtoB / cantiAtoB：A 盘各点与 B 盘各点的映点/反映点接触（折最短弧，<1°）。 */
export function antiContacts(objsA: ChartPoint[], objsB: ChartPoint[], contra: boolean): AntisciaContact[] {
  const res: AntisciaContact[] = [];
  for (const objA of objsA) {
    const lonA = pyMod360(objA.lon);
    for (const objB of objsB) {
      if (objA.id === objB.id) continue;
      const lonB = pyMod360(objB.lon);
      const point = contra ? cantisciaPointLon(lonB) : antisciaPointLon(lonB);
      const delta = shortestDelta(lonA, point);
      if (delta < 1) res.push({ idA: objA.id, idB: objB.id, delta });
    }
  }
  return res;
}

export interface MidpointContact {
  midpoint: MidpointRow;
  delta: number;
  aspect: number;
}
/** 原版 ChartComp.midpointAtoB：目标盘各点落在「来源盘中点表」的 0/90/180 上（<1°），键=目标 id（空表亦留键）。 */
export function midpointContacts(targets: ChartPoint[], factorSource: ChartPoint[]): Record<string, MidpointContact[]> {
  const mids = originalMidpoints(factorSource);
  const asps: Record<string, MidpointContact[]> = {};
  for (const obj of targets) {
    const rows: MidpointContact[] = [];
    const targetLon = pyMod360(obj.lon);
    for (const mid of mids) {
      let delta = Math.abs(targetLon - mid.lon);
      if (delta > 180) delta = 360 - delta;
      if (delta < 1) {
        rows.push({ midpoint: mid, delta, aspect: 0 });
      } else if (Math.abs(delta - 90) < 1 || Math.abs(delta - 270) < 1) {
        let tmpdelta = Math.abs(delta - 90);
        if (tmpdelta > 1) tmpdelta = Math.abs(delta - 270);
        rows.push({ midpoint: mid, delta: tmpdelta, aspect: 90 });
      } else if (Math.abs(delta - 180) < 1) {
        rows.push({ midpoint: mid, delta: Math.abs(delta - 180), aspect: 180 });
      }
    }
    asps[obj.id] = rows;
  }
  return asps;
}

// ───────────────────────── modern/chartcomposite.py：组合盘逐因子短弧中点 ─────────────────────────
/** 原版 ChartComposite.compute 的 objects/angles 两段（四轴归角轴集合，两盘同名同性者取短弧中点）。 */
const ANGLE_IDS = ["Asc", "Desc", "MC", "IC"];
export function compositeOfCharts(ptsA: ChartPoint[], ptsB: ChartPoint[]): ChartPoint[] {
  const byIdB = new Map<string, ChartPoint>();
  for (const point of ptsB) byIdB.set(point.id, point);
  const out: ChartPoint[] = [];
  for (const point of ptsA) {
    const other = byIdB.get(point.id);
    if (!other) continue; // 原版 outer.getObject(id) 缺则 KeyError；此处跳过（真实两盘同名集完备）
    if (ANGLE_IDS.includes(point.id) !== ANGLE_IDS.includes(other.id)) continue;
    let deg = (point.lon + other.lon) / 2;
    if (Math.abs(deg - point.lon) > 90) deg = (deg + 180) % 360;
    out.push({ id: point.id, lon: deg });
  }
  return out;
}

// ───────────────────────── 原版 PerChart 顺序（合盘五法共用的对象次序） ─────────────────────────
// 原版 modern/chartcomp.py：innerObjs = PerChart.chart.objects + chart.angles，次序即构造序；
// 本表由冻结金标（cases.pairs[*].comp.inToOutAsp 行序）逐位核实，与 windows 端一致（Sun…JupiterVenus, Asc, Desc, MC, IC）。
export const PERCHART_OBJECT_ORDER: string[] = [
  "Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto",
  "Chiron", "North Node", "South Node", "Syzygy", "Pars Fortuna", "Dark Moon", "Purple Clouds",
  "Pholus", "Ceres", "Pallas", "Juno", "Vesta", "Intp_Apog", "Intp_Perg",
  "MoonSun", "SaturnMars", "JupiterVenus", "Asc", "Desc", "MC", "IC",
];
/** 把任意次序的星体表归置到原版 PerChart 顺序（不在表内者按原序附后，稳定）。 */
export function orderOriginalObjects(points: ChartPoint[]): ChartPoint[] {
  const rank = new Map<string, number>();
  PERCHART_OBJECT_ORDER.forEach((id, i) => rank.set(id, i));
  return points.slice().sort((a, b) => {
    const ra = rank.has(a.id) ? rank.get(a.id)! : PERCHART_OBJECT_ORDER.length;
    const rb = rank.has(b.id) ? rank.get(b.id)! : PERCHART_OBJECT_ORDER.length;
    return ra - rb;
  });
}
