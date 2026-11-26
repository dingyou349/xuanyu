/**
 * 择日盘（election）平台入口：公共 API + 类型。
 *
 * 引擎与数据件为本仓**逐字随包**的原版 JS（生成器见 scripts/generate-babylon-election-oracle.cjs，
 * 还原校验见 tests/election-original-source-parity.test.ts）：divination/election 全 16 件
 * + engine/data 依赖闭包（signs/planets/dignities/hellenisticData/houseMeanings/chartFacts/
 * almuten/classicalChartGlobals 复用 astroClassical 批次已随包路径）。
 *
 * 后端链路 fail-closed：returnCharts（回归盘/主限命中，依 /chart + moment）经
 * shims/{moment,momentPipeline,astro}Unavailable.js 取用即抛「需后端」，绝不返回估算值。
 *
 * 输入口径：runElection 收的是原版 /chart 的 Result 形对象（chart.objects/houses/aspects/
 * mutuals/surround/lots）。原版后端会给行星 selfDignity/dignities/isPeregrining/isVOC/
 * aboveHorizon 与 chart.timerStar/dayerStar/nongli；移动端 Rust 排盘目前不给这些字段，
 * 面板对缺字段**显式「未取数」**（判据按缺省处理），绝不本地补造。
 */
import * as Engine from "./electionEngine.js";
import * as Snapshot from "./electionSnapshot.js";
import * as Params from "./electionParams.js";
import * as Schools from "./westernSchools.js";
import * as Topics from "./topicMaster.js";
import * as Cast from "./castMoments.js";
import * as Dignity from "./dignityReport.js";
import * as Lots from "./lotsEngine.js";
import * as Considerations from "./considerations.js";
import * as Flags from "./hardFlags.js";
import * as Packs from "./rulePacks.js";
import * as Scoring from "./scoring.js";
import * as Modules from "./modules.js";
import * as Orb from "./orbPolicy.js";
import * as Workflow from "./workflow.js";
import * as Aspects from "./aspectsEngine.js";
import * as AspectData from "./aspects.js";
import * as Decan from "./decanImages.js";
import * as Thema from "./themaMundi.js";
import * as Mansions from "./lunarMansions.js";
import * as Stars from "./fixedStars.js";
import * as Egyptian from "./egyptianDays.js";
import * as PlanetaryHours from "./planetaryHours.js";
import * as TimeLords from "./timeLords.js";
import * as Natal from "./natalIntegration.js";
import * as Mundane from "./mundaneIntegration.js";
import * as ReturnCharts from "./returnCharts.js";
import * as Native from "./electionNative";
import * as Signs from "../../renderers/astroClassical/signs.js";
import * as Planets from "../../renderers/astroClassical/planets.js";
import * as DignityData from "../../renderers/astroClassical/dignities.js";
import * as Hellenistic from "../../renderers/astroClassical/hellenisticData.js";

export const MODULES = {
  Engine, Snapshot, Params, Schools, Topics, Cast, Dignity, Lots, Considerations, Flags,
  Packs, Scoring, Modules, Orb, Workflow, Aspects, Decan, Thema, Mansions, Stars, Egyptian,
  PlanetaryHours, TimeLords, Natal, Mundane, ReturnCharts, Native, Signs, Planets, DignityData, Hellenistic,
};

// —— 合参真实取数适配层（本仓新增；不属原版随包件）——
export {
  normalizeDateText, normalizeTimeText, momentOfResult, momentKey, natalParamsOf,
  electionChartParams, calculateElectionChartForMoment, fetchElectionReturnSet,
  fetchElectionPdHits, fetchElectionMundaneSet, runElectionScan,
} from "./electionNative";

// —— 数据表（右栏速查与面板共用单一真值）——
export const SIGNS: Record<string, any> = Signs.SIGNS;
export const SIGN_ORDER: string[] = Signs.SIGN_ORDER;
export const PLANETS: Record<string, any> = Planets.PLANETS;
export const TOPIC_MASTER: Record<string, any> = Topics.TOPIC_MASTER;
export const TOPIC_LIST: string[] = Topics.TOPIC_LIST;
export const CAST_MOMENTS: Record<string, string> = Cast.CAST_MOMENTS;
export const WEST_SCHOOLS: Record<string, any> = Schools.WEST_SCHOOLS;
export const WEST_SCHOOL_ORDER: string[] = Schools.WEST_SCHOOL_ORDER;
export const CORE_MODULE_KEYS: string[] = Schools.CORE_MODULE_KEYS;
export const ELECTION_PARAM_SPEC: any[] = Params.ELECTION_PARAM_SPEC;
export const WEIGHTS: Record<string, number> = Scoring.WEIGHTS;
export const GRADE_CN: Record<string, string> = Scoring.GRADE_CN;
export const EGYPTIAN_TERMS: any = DignityData.EGYPTIAN_TERMS;
export const PTOLEMAIC_TERMS: any = DignityData.PTOLEMAIC_TERMS;
export const TETRABIBLOS_TERMS: any = DignityData.TETRABIBLOS_TERMS;
export const FACES: any = DignityData.FACES;
export const CHALDEAN_TERMS_DAY: any = Hellenistic.CHALDEAN_TERMS_DAY;
export const CHALDEAN_TERMS_NIGHT: any = Hellenistic.CHALDEAN_TERMS_NIGHT;
export const SIGN_EN: string[] = Hellenistic.SIGN_EN;
export const LUNAR_MANSIONS: any[] = Mansions.LUNAR_MANSIONS;
export const MANSION_ELECTION_SETS: any = Mansions.MANSION_ELECTION_SETS;
export const TOPIC_MANSION_MAP: any = Mansions.TOPIC_MANSION_MAP;
export const FIXED_STARS: any[] = Stars.FIXED_STARS;
export const EGYPTIAN_DAYS: any = Egyptian.EGYPTIAN_DAYS;
export const PLANETARY_HOURS: any = PlanetaryHours.PLANETARY_HOURS;
export const DAY_RULERS: string[] = PlanetaryHours.DAY_RULERS;
export const THEMA_MUNDI: any[] = Thema.THEMA_MUNDI;
export const THEMA_MUNDI_ASPECT_LESSONS: any[] = Thema.THEMA_MUNDI_ASPECT_LESSONS;
export const THEMA_MUNDI_NOTES: any[] = Thema.THEMA_MUNDI_NOTES;
export const ASPECTS: any = AspectData.ASPECTS;
export const ASPECT_ANGLES: number[] = AspectData.ASPECT_ANGLES;
export const PLANET_ORB: Record<string, number> = AspectData.PLANET_ORB;
export const ELECTION_ORBS: any = AspectData.ELECTION_ORBS;
export const SOLAR_RETURN_DAYS: number = TimeLords.SOLAR_RETURN_DAYS;
export const LUNAR_RETURN_DAYS: number = TimeLords.LUNAR_RETURN_DAYS;

// —— 引擎入口 ——
export function runElection(result: unknown, topicId: string, natalFacts?: unknown, mundaneSet?: unknown, opts?: unknown) {
  return Engine.runElection(result, topicId, natalFacts, mundaneSet, opts);
}
export function buildElectionSnapshot(j: unknown, extra?: unknown) { return Snapshot.buildElectionSnapshot(j, extra); }
export function resolveElectionParams(westSchoolId: string, globals?: unknown, overrides?: unknown) {
  return Params.resolveElectionParams(westSchoolId, globals, overrides);
}
export function electionCalibreDefaults() { return Params.electionCalibreDefaults(); }
export function calibreSummary(eff: unknown) { return Params.calibreSummary(eff); }
export function calibreOverrideCount(overrides: unknown) { return Params.calibreOverrideCount(overrides); }
export function schoolOf(id: string) { return Schools.schoolOf(id); }
export function castMoment(topicId: string) { return Cast.castMoment(topicId); }
export function topicInfo(id: string) { return Topics.topicInfo(id); }

export function essentialMatrix(facts: unknown, eff?: unknown) { return Dignity.essentialMatrix(facts, eff); }
export function accidentalTable(facts: unknown, eff?: unknown) { return Dignity.accidentalTable(facts, eff); }
export function receptionReport(facts: unknown) { return Dignity.receptionReport(facts); }
export function bonificationReport(facts: unknown) { return Dignity.bonificationReport(facts); }
export function facePositions(facts: unknown) { return Dignity.facePositions(facts); }
export function computeElectionLots(facts: unknown, eff?: unknown) { return Lots.computeElectionLots(facts, eff); }
export function lotDerivedHouses(facts: unknown, lotLon: number) { return Lots.lotDerivedHouses(facts, lotLon); }
export function resolveTopicLots(topic: unknown, eff?: unknown) { return Lots.resolveTopicLots(topic, eff); }
export function buildConsiderations(facts: unknown, eff?: unknown) { return Considerations.buildConsiderations(facts, eff); }
export function evalHardFlags(facts: unknown, topic: unknown, school?: unknown) { return Flags.evalHardFlags(facts, topic, school); }
export function evaluateTopicPack(facts: unknown, topic: unknown, opts?: unknown) { return Packs.evaluateTopicPack(facts, topic, opts); }
export function scoreReport(sections: unknown, flags: unknown, school?: unknown, topic?: unknown) { return Scoring.scoreReport(sections, flags, school, topic); }
export function runModules(facts: unknown, topic: unknown, school?: unknown) { return Modules.runModules(facts, topic, school); }
export function aspectsOf(facts: unknown, key: string) { return Aspects.aspectsOf(facts, key); }
export function generateCandidates(baseDt: unknown, mode: string, opts?: unknown) { return Workflow.generateCandidates(baseDt, mode, opts); }
export function rankResults(rows: unknown) { return Workflow.rankResults(rows); }
export function buildScanRecommendation(ranked: unknown) { return Workflow.buildScanRecommendation(ranked); }
export function agrippaFaceImage(signId: string, faceIndex: number) { return Decan.agrippaFaceImage(signId, faceIndex); }
export function mansionOf(lon: number, anchor?: string, year?: number) { return Mansions.mansionOf(lon, anchor, year); }
export function isEgyptianDay(dateStr: string) { return Egyptian.isEgyptianDay(dateStr); }
export function natalIntegration(natalFacts: unknown, elecFacts: unknown, opts?: unknown) { return Natal.natalIntegration(natalFacts, elecFacts, opts); }
export function mundaneIntegration(elecFacts: unknown, set: unknown) { return Mundane.mundaneIntegration(elecFacts, set); }
export function judgeReturnFacts(kindCn: string, ret: unknown) { return ReturnCharts.judgeReturnFacts(kindCn, ret); }
export function signCongruent(a: string, b: string, angle: number) { return Orb.signCongruent(a, b, angle); }
export function filterAspects(list: unknown, key: string, facts: unknown, profile?: string) { return Orb.filterAspects(list, key, facts, profile); }
