import { describe, expect, it } from "vitest";
import { sha256, occurrences, undoNormalizations } from "./helpers/vendoredSourceParity";
import { restoreProjectDisplaySource } from "./helpers/restoreProjectDisplaySource";
import { restoreV3161Source } from "./helpers/restoreV3161Source";
import { readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import * as Engine from "../src/platform/election/electionEngine.js";
import * as Dignity from "../src/platform/election/dignityReport.js";
import * as Flags from "../src/platform/election/hardFlags.js";
import * as Packs from "../src/platform/election/rulePacks.js";
import * as Scoring from "../src/platform/election/scoring.js";
import * as Lots from "../src/platform/election/lotsEngine.js";
import * as Cons from "../src/platform/election/considerations.js";
import * as Params from "../src/platform/election/electionParams.js";
import * as Schools from "../src/platform/election/westernSchools.js";
import * as Snap from "../src/platform/election/electionSnapshot.js";
import * as Workflow from "../src/platform/election/workflow.js";
import * as Orb from "../src/platform/election/orbPolicy.js";
import * as Modules from "../src/platform/election/modules.js";
import * as Natal from "../src/platform/election/natalIntegration.js";
import * as Mundane from "../src/platform/election/mundaneIntegration.js";
import * as ReturnCharts from "../src/platform/election/returnCharts.js";
import * as Facts from "../src/renderers/astroClassical/chartFacts.js";
import * as Aspects from "../src/platform/election/aspectsEngine.js";
import * as Moon from "../src/platform/election/moon.js";
import * as Radical from "../src/platform/election/radicality.js";
import * as Cond from "../src/platform/election/conditions.js";
import * as Recep from "../src/platform/election/reception.js";
import * as TimeLords from "../src/platform/election/timeLords.js";
import * as Parans from "../src/platform/election/paransLocal.js";
import * as Topics from "../src/platform/election/topicMaster.js";
import * as Cast from "../src/platform/election/castMoments.js";
import * as Stars from "../src/platform/election/fixedStars.js";
import * as Mansions from "../src/platform/election/lunarMansions.js";
import * as Egyptian from "../src/platform/election/egyptianDays.js";
import * as Fertility from "../src/platform/election/signFertility.js";
import * as AspectData from "../src/platform/election/aspects.js";
import * as DignityData from "../src/renderers/astroClassical/dignities.js";
import * as PlanetaryHours from "../src/platform/election/planetaryHours.js";
import * as Thema from "../src/platform/election/themaMundi.js";
import * as Decan from "../src/platform/election/decanImages.js";
import * as BodyParts from "../src/platform/election/bodyParts.js";
import * as Signs from "../src/renderers/astroClassical/signs.js";
import * as Planets from "../src/renderers/astroClassical/planets.js";
import * as Hellenistic from "../src/renderers/astroClassical/hellenisticData.js";

/**
 * 择日盘（election）vendored 文件来源校验 + 原版金标逐例回放。
 *
 * 证明方式（fixture 由 scripts/generate-babylon-election-oracle.cjs 生成）：
 *  1) meta.files[*] 整文件逐字副本 —— 头记录原版路径 + 原版 sha256；把声明的归一化
 *     （import 路径 / require→import / 后端链路 fail-closed shim）逐条**逆向**回放后，
 *     字节 sha256 必须等于原版 sha256。
 *  2) cases[*] 金标 —— 用 esbuild 直接执行**未改动的原版模块**（backend/moment 链路以
 *     fail-closed stub 顶替）冻结；此处用 vendored 模块按同一 (module, fn, args) 回放，
 *     runElection 的中间量（候选日评分/红线/用事条件/尊贵矩阵/阿拉伯点/参考表）逐字节一致。
 *
 * 注意：fixture 中的 charts[*] 是**输入数据**（与 /chart Result 同形），金标冻结的是
 * 原版引擎在该输入上的输出；其中不少后端字段（selfDignity/isPeregrining/isVOC…）在
 * 移动端 Rust 排盘里恒缺 —— 面板据此显式「未取数」，绝不补造（见 ElectionPanel）。
 */

type Op = { op: "sub"; from: string; to: string; count: number };

const oracle: any = JSON.parse(
  readFileSync(path.resolve(process.cwd(), "tests/fixtures/election-original-source-oracle.json"), "utf8"),
);
const v3132Migrations: Record<string, any> = JSON.parse(
  readFileSync(path.resolve(process.cwd(), "tests/fixtures/via-combusta-v3132-source-updates.json"), "utf8"),
).files;
const META = oracle.meta as any;
const FILES = META.files as Record<string, any>;
const CHARTS = oracle.charts as Record<string, any>;
const ROOT = path.resolve(process.cwd(), "src/platform/election");
const REUSED_FROM_HORARY = new Set([
  "accidentalDignity.js", "aspects.js", "aspectsEngine.js", "bodyParts.js",
  "conditions.js", "decanImages.js", "fixedStars.js", "lots.js", "moon.js",
  "planetaryHours.js", "radicality.js", "reception.js", "resultShapes.js",
]);
const horaryOracle: any = JSON.parse(
  readFileSync(path.resolve(process.cwd(), "tests/fixtures/horary-original-source-oracle.json"), "utf8"),
);

const jsonify = (v: unknown) => (v === undefined ? null : JSON.parse(JSON.stringify(v)));
const factsOf = (chartId: string) => Facts.buildFacts(CHARTS[chartId]);
const SIGNS = Signs.SIGNS;
const SIGN_ORDER = Signs.SIGN_ORDER;
const PLANETS = Planets.PLANETS;
const MUNDANE_SET = () => ({
  ingress: factsOf("c2"), newMoon: factsOf("c3"), fullMoon: factsOf("c4"), eclipse: null,
});

// 与生成脚本同式的中间量投影（runElection → 可比较的 JSON）。
function projectReport(j: any) {
  return {
    topicId: j.topic.topic_id || j.topic.id,
    westSchool: j.westSchool,
    score: j.overall.score, grade: j.overall.grade, gradeCn: j.overall.gradeCn, headline: j.overall.headline,
    penalty: j.penalty, base: j.base,
    hard_flags: j.hard_flags.map((f: any) => ({ id: f.id, severity: f.severity, factor: f.factor, message: f.message })),
    sections: j.sections.map((s: any) => ({ key: s.key, title: s.title, score: s.score, verdict: s.verdict, findings: (s.findings || []).map((f: any) => f.text_zh || f.message) })),
    topicPack: { passed: j.topicPack.passed, total: j.topicPack.total, notes: j.topicPack.notes, items: j.topicPack.items.map((it: any) => ({ kind: it.kind, code: it.code, label: it.label, pass: it.pass })) },
    considerations: j.considerations ? { verdict: j.considerations.verdict, verdictCn: j.considerations.verdictCn, hitCount: j.considerations.hitCount, astrologer7th: j.considerations.astrologer7th.map((x: any) => x.title) } : null,
    timing: j.timing, crisis: j.crisis, recommendations: j.recommendations,
    castMoment: j.castMoment, calibre: j.calibre.summary,
    lots: {
      hermetic: j.facts.lots.hermetic.map((r: any) => ({ id: r.id, lon: r.lon, house: r.house })),
      topical: j.facts.lots.topical.map((r: any) => ({ id: r.id, lon: r.lon, house: r.house })),
      topicLotIds: j.facts.topicLotIds,
    },
    essential: Dignity.essentialMatrix(j.facts, j.calibre.eff).map((r: any) => ({ key: r.key, sign: r.sign, score: r.score, domicile: r.domicile, exaltation: r.exaltation, triplicity: r.triplicity, triplicityPart: r.triplicityPart, term: r.term, face: r.face, detriment: r.detriment, fall: r.fall, peregrine: r.peregrine })),
    accidental: Dignity.accidentalTable(j.facts, j.calibre.eff).map((r: any) => ({ key: r.key, total: r.total })),
  };
}

const TABLES: Record<string, () => unknown> = {
  EGYPTIAN_TERMS: () => DignityData.EGYPTIAN_TERMS,
  PTOLEMAIC_TERMS: () => DignityData.PTOLEMAIC_TERMS,
  TETRABIBLOS_TERMS: () => DignityData.TETRABIBLOS_TERMS,
  FACES: () => DignityData.FACES,
  CHALDEAN_TERMS_DAY: () => Hellenistic.CHALDEAN_TERMS_DAY,
  CHALDEAN_TERMS_NIGHT: () => Hellenistic.CHALDEAN_TERMS_NIGHT,
  SIGN_EN: () => Hellenistic.SIGN_EN,
  LUNAR_MANSIONS: () => Mansions.LUNAR_MANSIONS,
  MANSION_ELECTION_SETS: () => Mansions.MANSION_ELECTION_SETS,
  TOPIC_MANSION_MAP: () => Mansions.TOPIC_MANSION_MAP,
  FIXED_STARS_BEHENIAN: () => Stars.FIXED_STARS.filter((s: any) => s.behenian),
  FIXED_STARS: () => Stars.FIXED_STARS,
  EGYPTIAN_DAYS: () => Egyptian.EGYPTIAN_DAYS,
  DAY_RULERS: () => PlanetaryHours.DAY_RULERS,
  PLANETARY_HOURS: () => PlanetaryHours.PLANETARY_HOURS,
  THEMA_MUNDI: () => Thema.THEMA_MUNDI,
  THEMA_MUNDI_ASPECT_LESSONS: () => Thema.THEMA_MUNDI_ASPECT_LESSONS,
  THEMA_MUNDI_NOTES: () => Thema.THEMA_MUNDI_NOTES,
  DECAN_IMAGES_AGRIPPA: () => Decan.DECAN_IMAGES_AGRIPPA,
  TOPIC_MASTER: () => Topics.TOPIC_MASTER,
  CAST_MOMENTS: () => Cast.CAST_MOMENTS,
  PLANET_ORB: () => AspectData.PLANET_ORB,
  ELECTION_ORBS: () => AspectData.ELECTION_ORBS,
  ASPECTS: () => AspectData.ASPECTS,
  SIGNS: () => Object.fromEntries(Object.entries(SIGNS).map(([k, v]: any) => [k, { cn: v.cn, element: v.element, domicile: v.domicile, body_parts: v.body_parts, direction: v.direction }])),
  PLANETS: () => PLANETS,
  BODY_PARTS: () => SIGN_ORDER.map((sg: string) => ({ sg, parts: BodyParts.bodyPartsOf(sg), deg: BodyParts.degreePosition(15.5), side: BodyParts.moleSide(SIGNS[sg].gender), front: BodyParts.moleFrontBack(true) })),
};

// 组件内嵌纯函数（原版 ElectionReference.js 的 hourRuler，逐字提取，sha256 见 meta.extracted）。
const CHALDEAN_HOUR_RING = ["saturn", "jupiter", "mars", "sun", "venus", "mercury", "moon"];
function hourRuler(weekday: number, hour1to24: number) {
  const start = CHALDEAN_HOUR_INDEX(PlanetaryHours.DAY_RULERS[weekday]);
  return CHALDEAN_HOUR_RING[(start + hour1to24 - 1) % 7];
}
function CHALDEAN_HOUR_INDEX(planet: string) { return CHALDEAN_HOUR_RING.indexOf(planet); }

/** 与生成脚本逐条对应的回放适配器。 */
function invoke(moduleKey: string, fn: string, args: any[]): unknown {
  const key = `${moduleKey}.${fn}`;
  switch (key) {
    case "engine.runElection":
      return projectReport(Engine.runElection(CHARTS[args[0] as string], args[1], null, null, args[2] || {}));
    case "engine.runElectionNatal": {
      const [elecId, natalId, mundaneIds, topicId] = args as [string, string, string[], string];
      const mundaneSet: Record<string, unknown> = { ingress: factsOf(mundaneIds[0]), newMoon: factsOf(mundaneIds[1]), fullMoon: factsOf(mundaneIds[2]), eclipse: null };
      const j: any = Engine.runElection(CHARTS[elecId], topicId, factsOf(natalId), mundaneSet, {});
      return {
        natal: j.natal && { available: j.natal.available, notes: (j.natal.notes || []).map((n: any) => ({ kind: n.kind, pol: n.pol, text: n.text })) },
        mundane: j.mundane && { available: j.mundane.available, notes: (j.mundane.notes || []).map((n: any) => ({ pol: n.pol, text: n.text })) },
      };
    }
    case "natal.natalIntegration":
      return Natal.natalIntegration(factsOf(args[0] as string), factsOf(args[1] as string), Params.electionCalibreDefaults());
    case "mundane.mundaneIntegration":
      return Mundane.mundaneIntegration(factsOf(args[0] as string), MUNDANE_SET());
    case "flags.evalHardFlags": {
      const [chartId, topicId, schoolId] = args as [string, string, string];
      return Flags.evalHardFlags(factsOf(chartId), (Topics.TOPIC_MASTER as any)[topicId], Schools.schoolOf(schoolId));
    }
    case "packs.evaluateTopicPack": {
      const [chartId, topicId, marker] = args as [string, string, any];
      const opts = marker === "opts"
        ? { tradeSide: "sell", talismanStar: "venus", surgeryPart: "cancer", surgeryPartOpposite: true }
        : {};
      return Packs.evaluateTopicPack(factsOf(chartId), (Topics.TOPIC_MASTER as any)[topicId], opts);
    }
    case "scoring.scoreReport": {
      const facts = factsOf(args[0] as string);
      const school = Schools.schoolOf("modern_main");
      const topic = (Topics.TOPIC_MASTER as any).marriage;
      return Scoring.scoreReport(Modules.runModules(facts, topic, school), Flags.evalHardFlags(facts, topic, school), school, topic);
    }
    case "modules.runModules":
      return Modules.runModules(factsOf(args[0] as string), (Topics.TOPIC_MASTER as any).marriage, Schools.schoolOf("hellenistic"))
        .map((s: any) => ({ key: s.key, title: s.title, score: s.score, verdict: s.verdict, findings: (s.findings || []).map((f: any) => ({ polarity: f.polarity, key: f.key, weight: f.weight, text: f.text_zh })) }));
    case "dignityReport.essentialMatrix":
      return Dignity.essentialMatrix(factsOf(args[0] as string), null);
    case "dignityReport.accidentalTable":
      return Dignity.accidentalTable(factsOf(args[0] as string), null);
    case "dignityReport.receptionReport":
      return Dignity.receptionReport(factsOf(args[0] as string));
    case "dignityReport.bonificationReport":
      return Dignity.bonificationReport(factsOf(args[0] as string));
    case "dignityReport.facePositions":
      return Dignity.facePositions(factsOf(args[0] as string));
    case "lots.computeElectionLots": {
      const facts = factsOf(args[0] as string);
      if (args[1] === "schmidt") {
        const eff = { ...Params.electionCalibreDefaults(), lotsReversal: "schmidt", marriageTradition: "paulus", querentGender: "female", erosConstruction: "valens" };
        const lots: any = Lots.computeElectionLots(facts, eff);
        return { hermetic: lots.hermetic, topical: lots.topical, topicLotIds: Lots.resolveTopicLots((Topics.TOPIC_MASTER as any).marriage, { querentGender: "female", marriageTradition: "paulus", erosConstruction: "valens" }) };
      }
      const lots: any = Lots.computeElectionLots(facts, Params.electionCalibreDefaults());
      return { hermetic: lots.hermetic, topical: lots.topical };
    }
    case "lots.lotDerivedHouses": {
      const facts = factsOf(args[0] as string);
      const lots: any = Lots.computeElectionLots(facts, Params.electionCalibreDefaults());
      return Lots.lotDerivedHouses(facts, lots.byId.fortune ? lots.byId.fortune.lon : null);
    }
    case "considerations.buildConsiderations": {
      const c: any = Cons.buildConsiderations(factsOf(args[0] as string), Params.electionCalibreDefaults());
      return {
        verdict: c.verdict, verdictCn: c.verdictCn, hitCount: c.hitCount,
        lilly: c.lilly.map((x: any) => ({ key: x.key, hit: x.hit, severity: x.severity, title: x.title, detail: x.detail })),
        ramesey: c.ramesey.map((x: any) => ({ key: x.key, hit: x.hit })),
        bonatti: c.bonatti.map((x: any) => ({ key: x.key, hit: x.hit })),
        astrologer7th: c.astrologer7th.map((x: any) => x.title),
      };
    }
    case "moon.resolveMoonVoc": {
      const facts = factsOf(args[0] as string);
      return ["classic", "by_orb", "by_sign_perfect", "by_sign_orb", "kenodromia", "exempt4"]
        .map((vocMode) => ({ vocMode, ...(Moon as any).resolveMoonVoc(facts, { vocMode }) }));
    }
    case "moon.moonReport": {
      const r: any = (Moon as any).moonReport(factsOf(args[0] as string), {});
      return { voc: r.voc, findings: (r.findings || []).map((f: any) => ({ key: f.key, polarity: f.polarity, weight: f.weight, text: f.text_zh })) };
    }
    case "radicality.radicality": {
      const r: any = (Radical as any).radicality(factsOf(args[0] as string), {});
      return {
        suitable: r.suitable, ascRuler: r.ascRuler, ascEarly: r.ascEarly, ascLate: r.ascLate,
        warnings: (r.warnings || []).map((f: any) => ({ key: f.key, text: f.text })),
        ok: (r.ok || []).map((t: any) => (typeof t === "string" ? t : t.text)),
        moleHints: r.moleHints,
      };
    }
    case "radicality.considerations19":
      return Radical.considerations19(factsOf(args[0] as string), {});
    case "radicality.hourAgreementTest":
      return Radical.hourAgreementTest(factsOf(args[0] as string), {});
    case "radicality.moleHints":
      return Radical.moleHints(factsOf(args[0] as string));
    case "radicality.ascRulerKey":
      return Radical.ascRulerKey(factsOf(args[0] as string));
    case "conditions.planetCondition": {
      const facts = factsOf(args[0] as string);
      return Object.keys(facts.planets).map((k) => ({ k, cond: Cond.planetCondition(k, facts, {}) }));
    }
    case "conditions.isBesieged": {
      const facts = factsOf(args[0] as string);
      return Object.keys(facts.planets).map((k) => ({ k, b: Cond.isBesieged(k, facts) }));
    }
    case "reception.receptionsOf": {
      const facts = factsOf(args[0] as string);
      return Object.keys(facts.planets).map((k) => ({ k, r: Recep.receptionsOf(facts, k) }));
    }
    case "aspects.aspectsOf": {
      const facts = factsOf(args[0] as string);
      return Object.keys(facts.planets).map((k) => ({ k, a: Aspects.aspectsOf(facts, k) }));
    }
    case "aspects.aspectBetween": {
      const facts = factsOf(args[0] as string);
      return [["moon", "mars"], ["sun", "moon"], ["venus", "jupiter"], ["saturn", "mars"]].map(([a, b]) => ({ a, b, x: Aspects.aspectBetween(facts, a, b) }));
    }
    case "aspects.antiscionBetween": {
      const facts = factsOf(args[0] as string);
      return [["sun", "jupiter"], ["moon", "venus"], ["moon", "jupiter"]].map(([a, b]) => ({ a, b, x: Aspects.antiscionBetween(facts, a, b) }));
    }
    case "structure.projectFacts": {
      const f: any = factsOf(args[0] as string);
      return {
        meta: f.meta, lons: f.lons,
        houses: Object.fromEntries(Object.entries(f.houses).map(([k, v]: any) => [k, { sign: v.sign, lon: v.lon, ruler: v.ruler, planets: v.planets }])),
        planets: Object.fromEntries(Object.entries(f.planets).map(([k, v]: any) => [k, { lon: v.lon, sign: v.sign, house: v.house, angularity: v.angularity, retro: v.retro, speed: v.speed, combustion: v.combustion, orientality: v.orientality, dignityScore: v.dignityScore, peregrine: v.peregrine, isVOC: v.isVOC, aboveHorizon: v.aboveHorizon }])),
      };
    }
    case "natal.ageAt":
      return TimeLords.ageAt(args[0], args[1]);
    case "natal.fractionalAge":
      return TimeLords.fractionalAge(args[0], args[1]);
    case "natal.profectionMD":
      return TimeLords.profectionMD(args[0], args[1]);
    case "natal.profectionHouse":
      return TimeLords.profectionHouse(args[0] as number);
    case "natal.firdariaAt":
      return TimeLords.firdariaAt(args[0] as number, args[1] as boolean);
    case "natal.firdariaSubAt":
      return TimeLords.firdariaSubAt(args[0] as number, args[1] as boolean, args[2] as string);
    case "natal.zrL1At":
      return TimeLords.zrL1At(args[0], args[1] as number);
    case "natal.zrL2At":
      return TimeLords.zrL2At(args[0], args[1] as number);
    case "natal.zrL1AtF":
      return TimeLords.zrL1AtF(args[0], args[1] as number);
    case "snapshot.buildElectionSnapshot": {
      if (args[1] === "withReturns") {
        const j: any = Engine.runElection(CHARTS[args[0] as string], "trade", null, null, { tradeSide: "sell" });
        return Snap.buildElectionSnapshot(j, {
          returnSet: {
            solar: { momentStr: "2026-01-01 03:12:00", facts: factsOf("c2") },
            lunar: { momentStr: "2025-12-30 08:40:00", facts: factsOf("c4") },
          },
          pdHits: [{ date: "2026-01-05", deltaDays: 4, significator: "ASC", promissor: "Sun", method: "Ptolemy" }],
        } as any);
      }
      const j: any = Engine.runElection(CHARTS[args[0] as string], "marriage", null, null, {});
      return Snap.buildElectionSnapshot(j, {});
    }
    case "snapshot.judgeReturnFacts": {
      if (args[0] === "null") return ReturnCharts.judgeReturnFacts("月返", null);
      const ret = { momentStr: "2026-01-01 03:12:00", facts: factsOf("c2") };
      return ReturnCharts.judgeReturnFacts("日返", ret as any);
    }
    case "ref.table":
      expect(TABLES[args[0] as string], `参考表 ${args[0]} 必须登记`).toBeTruthy();
      return TABLES[args[0] as string]();
    case "ref.termsRow": {
      const sg = args[0] as string;
      const i = SIGN_ORDER.indexOf(sg);
      return {
        egyptian: (DignityData.EGYPTIAN_TERMS as any)[sg], ptolemaic: (DignityData.PTOLEMAIC_TERMS as any)[sg],
        tetrabiblos: (DignityData.TETRABIBLOS_TERMS as any)[sg], faces: (DignityData.FACES as any)[sg].map((p: string) => (PLANETS as any)[p] ? (PLANETS as any)[p].cn : p),
        chaldeanDay: (Hellenistic.CHALDEAN_TERMS_DAY as any)[(Hellenistic.SIGN_EN as any)[i]],
        chaldeanNight: (Hellenistic.CHALDEAN_TERMS_NIGHT as any)[(Hellenistic.SIGN_EN as any)[i]],
      };
    }
    case "ref.termFaceAt": {
      const [lon, sg] = args as [number, string];
      return {
        term0: DignityData.termRulerAt(lon, 0), term1: DignityData.termRulerAt(lon, 1), term2: DignityData.termRulerAt(lon, 2), term3: DignityData.termRulerAt(lon, 3),
        face: DignityData.faceAt(lon), trip: DignityData.triplicityRulers(SIGNS[sg].element, "dorothean"), tripP: DignityData.triplicityRulers(SIGNS[sg].element, "ptolemaic") || null,
      };
    }
    case "ref.mansionOf":
      return Mansions.mansionOf(args[0], "equal_aries0", 2000);
    case "ref.mansionOfSheratan":
      return Mansions.mansionOf(args[0], "sheratan", 2026);
    case "ref.hourRuler":
      return hourRuler(args[0] as number, args[1] as number);
    case "ref.starLonAt":
      return { algol: Stars.starLonAt(45.5, args[0] as number), sirius: Stars.starLonAt(103, args[0] as number) };
    case "ref.starOrbFor":
      return Stars.FIXED_STARS.slice(0, 6).map((s: any) => ({ n: s.name_en, orb1: Stars.starOrbFor(s, { fixedStarOrb: 1 } as any), orbSchool: Stars.starOrbFor(s, { fixedStarOrbMode: "school" } as any) }));
    case "ref.isEgyptianDay":
      return Egyptian.isEgyptianDay(args[0] as string);
    case "ref.fertilityOf":
      return SIGN_ORDER.map((sg: string) => ({ sg, f: Fertility.fertilityOf(sg) }));
    case "ref.castMoment":
      return Object.keys(Topics.TOPIC_MASTER).map((t) => ({ t, m: Cast.castMoment(t) }));
    case "ref.agrippaFaceImage":
      return SIGN_ORDER.flatMap((sg: string) => [0, 1, 2].map((fi) => ({ sg, fi, img: Decan.agrippaFaceImage(sg, fi) })));
    case "ref.decanImageAt":
      return [[0, 0], [0, 15], [3, 11.5], [9, 29.9]].map(([sgIdx, deg]: number[]) => ({ sgIdx, deg, decan: Decan.decanImageAt(SIGN_ORDER[sgIdx], deg) }));
    case "ref.paransAt": {
      const bodies = [
        { key: "sun", cn: "太阳", lon: 15, lat: 0 },
        { key: "moon", cn: "月亮", lon: 100, lat: 5 },
        { key: "jupiter", cn: "木星", lon: 200, lat: -1 },
      ];
      const stars = Stars.FIXED_STARS.slice(0, 6).map((s: any) => ({ name_cn: s.name_cn, lon: s.lon_1995, dec: s.declination, avoid: !!(s.election && s.election.avoid), meaning: s.meaning }));
      return Parans.paransAt(39.9, bodies, stars, 2);
    }
    case "ref.eclToEq":
      return [[0, 0], [90, 0], [15, 1.5], [180, -2]].map(([lon, lat]: number[]) => Parans.eclToEq(lon, lat));
    case "ref.riseHourAngle":
      return [[39.9, 23.4], [39.9, -23.4], [70, 80], [0, 0]].map(([lat, dec]: number[]) => Parans.riseHourAngle(lat, dec));
    case "ref.axisLstDeg":
      return [[15, 10, 39.9], [180, -20, 39.9]].map(([ra, dec, lat]: number[]) => Parans.axisLstDeg(ra, dec, lat));
    case "workflow.generateCandidates":
      return Workflow.generateCandidates(stubDt(17) as any, args[0] === "hours" ? "hours" : "days", args[0] === "hours" ? { startHour: 6, endHour: 22 } : { days: 14 }).map((c: any) => c.label);
    case "workflow.rankResults":
      return Workflow.rankResults([
        { label: "a", score: 55, crit: 0, high: 1, idx: 2 }, { label: "b", score: 55, crit: 0, high: 0, idx: 5 },
        { label: "c", score: 61, crit: 1, high: 0, idx: 1 }, null, { label: "d", score: 0, crit: 3, high: 2, idx: 0 },
      ] as any).map((r: any) => r.label);
    case "workflow.buildScanRecommendation":
      return args[0] === "empty"
        ? Workflow.buildScanRecommendation([] as any)
        : Workflow.buildScanRecommendation([{ label: "10:00", score: 66, grade: "不错", crit: 0, high: 1 }] as any);
    case "scoring.computePenalty":
      return Scoring.computePenalty([{ id: "a", severity: "critical", factor: "moon" }, { id: "b", severity: "low", factor: "moon" }, { id: "c", severity: "medium", factor: "saturn" }] as any);
    case "scoring.stretchBase":
      return Scoring.stretchBase(args[0] as number);
    case "scoring.const":
      return (Scoring as any)[args[0] as string];
    case "params.const": {
      const v = (Params as any)[args[0] as string];
      return typeof v === "function" ? v() : v;
    }
    case "params.calibreOverrideCount":
      return [
        Params.calibreOverrideCount(null),
        Params.calibreOverrideCount({ orbProfile: "sign", vocMode: "", termsVariant: null, bodySet: "classical7" } as any),
      ];
    case "params.resolveElectionParams": {
      if (args.length === 1) return Params.resolveElectionParams(args[0] as string, { cazimiOrb: 0.3, vocMode: "by_orb", antiscia: 1 } as any, null);
      const [paramKey, value] = args as [string, unknown];
      const eff: any = Params.resolveElectionParams("modern_main", null, { [paramKey]: value });
      return { [paramKey]: eff[paramKey] };
    }
    case "params.calibreSummary":
      return Params.calibreSummary(Params.resolveElectionParams(args[0] as string, null, null));
    case "schools.const":
      return (Schools as any)[args[0] as string];
    case "schools.schoolOf":
      return Schools.schoolOf(args[0] as string);
    case "orb.const":
      return [["aries", "leo", 120], ["aries", "taurus", 30], ["aries", "cancer", 90], ["pisces", "taurus", 60], ["libra", "libra", 0]]
        .map(([a, b, ang]: any[]) => Orb.signCongruent(a, b, ang));
    case "orb.aspectInProfile": {
      const facts = factsOf("c1");
      const x = { other: "mars", angle: 90, orb: 6 };
      return ["modern", "moiety", "sign"].map((p) => ({ p, hit: Orb.aspectInProfile(x as any, "moon", facts, p as any) }));
    }
    case "orb.filterAspects": {
      const facts = factsOf("c1");
      const list = Aspects.aspectsOf(facts, "moon");
      return ["modern", "moiety", "sign"].map((p) => ({ p, kept: Orb.filterAspects(list as any, "moon", facts, p as any).length }));
    }
    default:
      break;
  }
  if (key.startsWith("scoring.scoreReport#")) {
    const fixtures = [
      { sections: [{ key: "moon", score: 70 }, { key: "asc_ruler", score: 60 }, { key: "x", score: 10 }], flags: [], school: null, topic: null },
      { sections: [{ key: "moon", score: 30 }], flags: [{ id: "moon_square", severity: "high", factor: "moon" }, { id: "moon_slow", severity: "low", factor: "moon" }], school: null, topic: (Topics.TOPIC_MASTER as any).marriage },
      { sections: [{ key: "moon", score: 30 }], flags: [{ id: "moon_void_of_course", severity: "critical", factor: "moon" }], school: null, topic: (Topics.TOPIC_MASTER as any).marriage },
      { sections: [], flags: [], school: Schools.schoolOf("hellenistic"), topic: (Topics.TOPIC_MASTER as any).marriage },
    ];
    const i = Number(key.split("#")[1]);
    const arg: any = fixtures[i];
    return Scoring.scoreReport(arg.sections, arg.flags, arg.school, arg.topic);
  }
  throw new Error(`未登记的回放适配器 ${key}`);
}

/** 与生成脚本同式的候选日 DateTime stub（generateCandidates 只消费这些字段）。 */
function stubDt(day: number): any {
  return {
    month: 10, date: day, hour: 9, minute: 0, ad: 1, zone: "+08:00",
    clone() { return stubDt(day); },
    addDate(n: number) { return stubDt(day + n); },
    setTime() { return stubDt(day); },
  };
}

describe("择日盘 vendored 文件 · 原版 sha256 逐文件核对", () => {
  it("每个整文件副本：头记录来源 + 原版 sha256，正文逆向归一化后与原版逐字节一致", async () => {
    const names = Object.keys(FILES).sort();
    expect(names.length, "vendored 文件数").toBeGreaterThanOrEqual(37);
    for (const name of names) {
      const entry = FILES[name];
      if (REUSED_FROM_HORARY.has(name)) {
        const shim = (await readFile(path.join(ROOT, name), "utf8")).replace(/\r\n/g, "\n");
        expect(shim, `${name} 必须为规范重导出 shim`).toBe(
          `export * from "../horary/${name}";\nexport { default } from "../horary/${name}";\n`,
        );
        expect(horaryOracle.meta.files[name].originalSha256, `${name} 原版 sha256 与 horary 规范来源一致`).toBe(entry.originalSha256);
        continue;
      }
      const bytes = restoreProjectDisplaySource(
        restoreV3161Source(await readFile(path.join(ROOT, name)), path.join(ROOT, name)),
        path.join(ROOT, name),
      );
      const migration = v3132Migrations[`election/${name}`];
      let text = bytes.toString("utf8");
      if (migration) {
        expect(sha256(bytes), `${name} 3.13.2 落盘 sha256`).toBe(migration.afterSha256);
        text = undoNormalizations(text, migration.operations as Op[], `${name} 3.13.2 更新`);
        expect(sha256(text), `${name} 更新可还原至历史副本`).toBe(migration.beforeSha256);
      }
      expect(sha256(text), `${name} 历史副本 sha256 与 fixture 不符`).toBe(entry.vendoredSha256);
      expect(text.startsWith(META.headerBegin), `${name} 必须带来源头`).toBe(true);
      expect(text.includes(entry.source), `${name} 头部必须记录原版路径`).toBe(true);
      expect(text.includes(entry.originalSha256), `${name} 头部必须记录原版 sha256`).toBe(true);
      const at = text.indexOf(META.bodyMark as string);
      expect(at, `${name} 缺正文开始标记`).toBeGreaterThanOrEqual(0);
      const body = text.slice(at + (META.bodyMark as string).length);
      const original = undoNormalizations(body, entry.normalizations as Op[], name);
      expect(sha256(Buffer.from(original, "utf8")), `${name} 正文还原后必须与原版逐字节一致`)
        .toBe(entry.originalSha256);
    }
  });

  it("后端链路（moment / services.astro / mundane.momentPipeline）为 fail-closed shim，不得返回估算值", async () => {
    for (const entry of META.shims as string[]) {
      const text = await readFile(path.join(ROOT, entry), "utf8");
      expect(text, `${entry} 必须声明「需后端」`).toContain("需后端");
    }
    const sources = Object.values(FILES).map((f: any) => f.source);
    for (const needed of [
      "divination/election/electionEngine.js", "divination/election/hardFlags.js", "divination/election/rulePacks.js",
      "divination/election/modules.js", "divination/election/scoring.js", "divination/election/considerations.js",
      "divination/election/lotsEngine.js", "divination/election/dignityReport.js", "divination/election/electionSnapshot.js",
      "divination/election/workflow.js", "divination/engine/aspectsEngine.js", "divination/engine/moon.js",
      "divination/engine/timeLords.js", "divination/data/topicMaster.js", "divination/data/fixedStars.js",
    ]) {
      expect(sources, `${needed} 必须随包`).toContain(needed);
    }
    expect(META.reusedVendored, "复用 astroClassical 批次模块的清单").toContain("divination/data/signs.js");
    expect(META.reusedVendored).toContain("divination/engine/chartFacts.js");
  });

  it("候选日评分与择日条件金标规模（≥200 例，跨年月/用事/边界）", () => {
    const cases = oracle.cases as any[];
    expect(cases.length, "election 金标例数").toBeGreaterThanOrEqual(200);
    const runElection = cases.filter((c) => c.fn === "runElection");
    expect(runElection.length, "runElection 例数").toBeGreaterThanOrEqual(200);
    const topicIds = new Set(runElection.map((c) => c.args[1]));
    expect(topicIds.size, "跨用事类型数").toBeGreaterThanOrEqual(26);
    const dates = new Set(Object.values(CHARTS).map((c: any) => c.params.date));
    expect(dates.size, "跨年月数").toBeGreaterThanOrEqual(8);
    const kinds = new Set(cases.map((c) => `${c.module}.${c.fn}`));
    for (const needed of [
      "engine.runElection", "flags.evalHardFlags", "packs.evaluateTopicPack", "scoring.scoreReport",
      "dignityReport.essentialMatrix", "lots.computeElectionLots", "considerations.buildConsiderations",
      "moon.resolveMoonVoc", "ref.table", "ref.termsRow", "ref.hourRuler", "snapshot.buildElectionSnapshot",
    ]) {
      expect(kinds.has(needed), `金标必须覆盖 ${needed}`).toBe(true);
    }
  });
});

describe("择日盘 · 原版金标回放", () => {
  const cases = oracle.cases as Array<{ module: string; fn: string; args: any[]; expected: unknown }>;

  it("vendored 引擎逐例输出与未改动原版完全一致（含全部中间量）", () => {
    for (const item of cases) {
      const got = jsonify(invoke(item.module, item.fn, item.args));
      expect(got, `${item.module}.${item.fn}(${JSON.stringify(item.args).slice(0, 120)}) 与金标不符`)
        .toEqual(item.expected);
    }
  });

  it("组件内嵌 hourRuler 逐字提取：sha256 与 7×24 全表一致", () => {
    const extracted = META.extracted as any;
    expect(extracted.hourRuler.sha256, "hourRuler 函数体 sha256").toMatch(/^[0-9a-f]{64}$/);
    expect(extracted.chaldeanHourRing.sha256, "CHALDEAN_HOUR_RING sha256").toMatch(/^[0-9a-f]{64}$/);
    // 7 日 × 24 时全表在 cases 中已冻结（ref.hourRuler 168 例），此处核对本地实现与其一致。
    for (let wd = 0; wd < 7; wd += 1) {
      for (let h = 1; h <= 24; h += 1) {
        const hit = cases.find((c) => c.fn === "hourRuler" && c.args[0] === wd && c.args[1] === h);
        expect(hit, `hourRuler(${wd},${h}) 金标必须存在`).toBeTruthy();
        expect(hourRuler(wd, h)).toBe(hit!.expected);
      }
    }
  });

  it("缺数据不补造：runElection 对非法盘返回 null / 对缺字段按缺省处理而非造值", () => {
    expect(Engine.runElection(null as any, "marriage", null, null, {})).toBeNull();
    expect(Engine.runElection({} as any, "marriage", null, null, {})).toBeNull();
    const j: any = Engine.runElection(CHARTS.c1, "marriage", null, null, {});
    expect(j.natal).toBeNull();
    expect(j.mundane).toBeNull();
    expect(j.crisis).toBeNull();
  });
});
