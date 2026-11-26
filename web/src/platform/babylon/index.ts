/**
 * 巴比伦占星（babylon）平台入口：公共 API + 类型。
 *
 * 引擎与数据件为本仓**逐字随包**的原版 JS（生成器见 scripts/generate-babylon-election-oracle.cjs，
 * 还原校验见 tests/babylon-original-source-parity.test.ts）——纯算术历 + 图式天文 + 数理引擎，
 * 零后端依赖；唯有 AI 快照里的实算历象（朔望/邻近食/NA·KUR，原版 /astroextra/ephemeris）
 * 经 universal_backend_rpc 取数（桌面 Tauri invoke / 网页 POST /api/v1/predict/native 同一通道，
 * 白名单 web/src/platform/tauriBridge.ts:291）→ shims/requestUnavailable.js 失败 fail-closed，绝不估算历象。
 *
 * 口径（与原版一致，不可省略）：星盘位置须为**恒星黄道 · 毕宿锚（Aldebaran=金牛15°）**，
 * 即排盘请求 zodiacal=1 + siderealAyanamsa='aldebaran_15tau'；本模块绝不把回归黄道
 * 位置当作巴比伦星盘呈现。
 */
import * as Units from "./units.js";
import * as Calendar from "./calendar.js";
import * as Micro from "./microzodiac.js";
import * as MathAstro from "./mathAstro.js";
import * as Horoscope from "./horoscope.js";
import * as Data from "./babylonianData.js";
import * as Schools from "./babylonSchools.js";
import * as Snapshot from "./babylonSnapshot.js";
import * as JulianDay from "./julianDayIndex.js";

export { babylonMountParams, babylonSettingsFingerprint, buildBabylonMountSnapshot } from './mountSnapshot';

export const MODULES = { Units, Calendar, Micro, MathAstro, Horoscope, Data, Schools, Snapshot, JulianDay };

// —— 常量/表 ——
export const BABYLON_SCHEMES: Record<string, any> = Schools.BABYLON_SCHEMES;
export const SCHEME_ORDER: string[] = Schools.SCHEME_ORDER;
export const BABYLON_PARAM_SPEC: any[] = Schools.BABYLON_PARAM_SPEC;
export const PRODUCTS: any[] = Schools.PRODUCTS;
export const MULAPIN: any = Data.MULAPIN;
export const BABYLON_SIGNS: any[] = Data.BABYLON_SIGNS;
export const BABYLON_PLANETS: any[] = Data.BABYLON_PLANETS;
export const BABYLON_ZIQPU: any[] = Data.BABYLON_ZIQPU;
export const BABYLON_ZIQPU_MULAPIN: string[] = Data.BABYLON_ZIQPU_MULAPIN;
export const BABYLON_NORMAL_STARS: any[] = Data.BABYLON_NORMAL_STARS;
export const NOTES: Record<string, string> = Data.NOTES;
export const EAE: any = Data.EAE;
export const FOUR_LANDS: any[] = Data.FOUR_LANDS;
export const BABYLON_COLORS: any[] = Data.BABYLON_COLORS;
export const GOAL_YEAR: any[] = Data.GOAL_YEAR;
export const LUNAR_SIX: any[] = Data.LUNAR_SIX;
export const SAROS: any = Data.SAROS;
export const HEMEROLOGY: any = Data.HEMEROLOGY;
export const MICROZODIAC_EXTRA: any = Data.MICROZODIAC_EXTRA;
export const GOD_NUMBERS: any = Data.GOD_NUMBERS;
export const BABYLON_EXALTATIONS: any[] = Data.BABYLON_EXALTATIONS;
export const BABYLON_TRIPLICITIES: any[] = Data.BABYLON_TRIPLICITIES;
export const BABYLON_TERMS_ARIES: any[] = Data.BABYLON_TERMS_ARIES;
export const BABYLON_CONSTANTS: any = Data.BABYLON_CONSTANTS;
export const MONTHS: any[] = Calendar.MONTHS;
export const SYSTEM_A: any = Data.SYSTEM_A;
export const SYSTEM_B: any = Data.SYSTEM_B;
export const DATE_CONSTANTS: any[] = Data.DATE_CONSTANTS;
export const PERIOD_RELATIONS: any[] = Data.PERIOD_RELATIONS;
export const LUNAR_PHI: any = MathAstro.LUNAR_PHI;
export const TRAPEZOID: any = MathAstro.TRAPEZOID;
export const PLANET_ORDER: string[] = Horoscope.PLANET_ORDER;
export const SE1_NISANNU1_JDN: number = Calendar.SE1_NISANNU1_JDN;

// —— 单位/六十进制 ——
export function sexParse(s: string | number) { return Units.sexParse(s); }
export function sexFormat(v: number, opts?: unknown) { return Units.sexFormat(v, opts); }
export function lonToSignDeg(lon: number) { return Units.lonToSignDeg(lon); }
export function norm360(x: number) { return Units.norm360(x); }
export function julianDayIndex(year: number, month: number, day: number) { return JulianDay.julianDayIndex(year, month, day); }

// —— 算术历 / Uruk 图式 ——
export function jdnToBabylonian(jdn: number) { return Calendar.jdnToBabylonian(jdn); }
export function babylonianToJdn(seYear: number, monthIdx: number, day: number) { return Calendar.babylonianToJdn(seYear, monthIdx, day); }
export function jdnToDateStr(jdn: number) { return Calendar.jdnToDateStr(jdn); }
export function julianToJdn(year: number, month: number, day: number) { return Calendar.julianToJdn(year, month, day); }
export function cycleYearOf(seYear: number) { return Calendar.cycleYearOf(seYear); }
export function isLeapSeYear(seYear: number) { return Calendar.isLeapSeYear(seYear); }
export function leapMonthType(seYear: number) { return Calendar.leapMonthType(seYear); }
export function monthsOfSeYear(seYear: number) { return Calendar.monthsOfSeYear(seYear); }
export function urukSchemeOf(seYear: number) { return Calendar.urukSchemeOf(seYear); }
export function formatBabylonianDate(bd: unknown) { return Calendar.formatBabylonianDate(bd); }
export function formatSchematic(md: unknown) { return Calendar.formatSchematic(md); }
export function arsacidOf(seYear: number) { return Calendar.arsacidOf(seYear); }

// —— 微黄道 ——
export function dodeca12(lon: number, variant?: string) { return Micro.dodeca12(lon, variant); }
export function microSegment(sign: number, k: number) { return Micro.microSegment(sign, k); }
export function microSegmentRange(sign: number, k: number) { return Micro.microSegmentRange(sign, k); }
export function buildMicroGrid() { return Micro.buildMicroGrid(); }
export function kalendertextD(lonsun: number) { return Micro.kalendertextD(lonsun); }
export function kalendertextK(lmoon: number) { return Micro.kalendertextK(lmoon); }
export function schematicDateToLon(m: number, d: number) { return Micro.schematicDateToLon(m, d); }
export function lonToSchematicDate(lon: number) { return Micro.lonToSchematicDate(lon); }

// —— 数理引擎（System A/B + 月亮列） ——
export function jupiterSeriesA(lam0: number, count: number, variant?: string) { return MathAstro.jupiterSeriesA(lam0, count, variant); }
export function jupiterSeriesB(lam0: number, count: number) { return MathAstro.jupiterSeriesB(lam0, count); }
export function saturnSeriesA(lam0: number, count: number) { return MathAstro.saturnSeriesA(lam0, count); }
export function marsSeriesA(lam0: number, count: number) { return MathAstro.marsSeriesA(lam0, count); }
export function venusSeriesA(lam0: number, phenom: string, count: number) { return MathAstro.venusSeriesA(lam0, phenom, count); }
export function mercurySeriesA(lam0: number, phase: string, count: number) { return MathAstro.mercurySeriesA(lam0, phase, count); }
export function lunarPhiSeq(count: number, v0?: number, dir0?: number) { return MathAstro.lunarPhiSeq(count, v0, dir0); }
export function lunarBSeq(lon0: number, count: number) { return MathAstro.lunarBSeq(lon0, count); }
export function lunarFSeqA(count: number, v0?: number, dir0?: number) { return MathAstro.lunarFSeqA(count, v0, dir0); }
export function dayLengthC(lonSun: number, solsticeDeg?: number) { return MathAstro.dayLengthC(lonSun, solsticeDeg); }
export function cPrime(cPrev: number, cCur: number) { return MathAstro.cPrime(cPrev, cCur); }
export function sarosPattern(): number[] { return MathAstro.sarosPattern(); }
export function eclipsePossibilities(anchorMonthIndex: number, monthsSpan: number) { return MathAstro.eclipsePossibilities(anchorMonthIndex, monthsSpan); }
export function verifyPeriods() { return MathAstro.verifyPeriods(); }

// —— 数据 helper ——
export function babylonSign(n: number) { return Data.babylonSign(n); }
export function babylonPlanet(key: string) { return Data.babylonPlanet(key); }
export function exaltationOf(key: string) { return Data.exaltationOf(key); }
export function triplicityOfSign(sign: number) { return Data.triplicityOfSign(sign); }
export function triplicityOfMonth(m: number) { return Data.triplicityOfMonth(m); }
export function termLordOfDeg(deg: number) { return Data.termLordOfDeg(deg); }
export function daySegmentLord(day: number) { return Data.daySegmentLord(day); }
export function landOfMonth(m: number) { return Data.landOfMonth(m); }
export function risingTimeOfSign(sign: number) { return Data.risingTimeOfSign(sign); }
export function cumulativeRisingTime(lon: number) { return Data.cumulativeRisingTime(lon); }

// —— 派系 ——
export function schemeOf(id: string) { return Schools.schemeOf(id); }
export function judgeOpts(id: string, overrides?: unknown) { return Schools.judgeOpts(id, overrides); }
export function backendFields(id: string, overrides?: unknown) { return Schools.backendFields(id, overrides); }
export function presetOf(fields: unknown) { return Schools.presetOf(fields); }
export function schemeAffectsTab(tab: string) { return Schools.schemeAffectsTab(tab); }
export function schemeVaryingKeysForTab(tab: string) { return Schools.schemeVaryingKeysForTab(tab); }
export function schemeVaryingKeysElsewhere(tab: string) { return Schools.schemeVaryingKeysElsewhere(tab); }
export function schemeKeyLabel(key: string) { return Schools.schemeKeyLabel(key); }
export function selectOptions() { return Schools.selectOptions(); }

// —— 个人星盘装配 + AI 快照 ——
export function buildHoroscope(lons: Record<string, number>, jdn: number, opts?: unknown) { return Horoscope.buildHoroscope(lons, jdn, opts); }
export function kiVerdict(row: unknown) { return Horoscope.kiVerdict(row); }
export function chartToLons(chartObj: unknown) { return Snapshot.chartToLons(chartObj); }
export function buildBabylonSnapshotText(bab: unknown, opts?: unknown) { return Snapshot.buildBabylonSnapshotText(bab, opts); }
export function fetchBabylonEphemeris(fields: unknown, jdn: number | null) { return Snapshot.fetchBabylonEphemeris(fields, jdn); }
export function digestBabylonEphemeris(ephem: unknown, birthJdn: number | null) { return Snapshot.digestBabylonEphemeris(ephem, birthJdn); }
export function computeNaKur(fields: unknown, digest: unknown) { return Snapshot.computeNaKur(fields, digest); }
export const COMBUST_ORB: number = Horoscope.COMBUST_ORB;
