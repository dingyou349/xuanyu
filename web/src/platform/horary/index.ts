/**
 * 卜卦（西洋 Horary）技法 TS 入口。
 *
 * 全部实现为 vendored 原版 JS（字节级可回溯，见 web/tests/horary-original-source-parity.test.ts）：
 *  - horaryEngine / horarySnapshot / horarySchools / significators / timing / describe / theftModule /
 *    topicModule / verdictScoring / questionGuide / antisciaTable / horaryOverlayData；
 *  - 引擎链路 radicality / perfection / moon / conditions / aspectsEngine / reception / resultShapes；
 *  - 已由 astroClassical 批次随包的占星类副本（signs/planets/dignities/houseMeanings/hellenisticData/
 *    almuten/chartFacts/chartUtils/safeStorage/classicalChartGlobals/AstroText）直接复用，不重复落盘；
 *  - horaryCore（HoraryMain/HoraryJudgment 纯逻辑逐字提取）、astroHelper（经纬度换算五函数逐字提取）。
 *
 * 输入契约（严禁造假）：runHorary 的 result 必须是星阙原版 `/chart` 的 Result（chart.objects + chart.houses +
 * isDiurnal 等）。缺排盘结果时不要调用引擎——面板一律显式「未取数」。
 */
export { runHorary, ASPECT_CN, __resetHoraryMemoForTest } from "./horaryEngine.js";
export {
  HORARY_SCHOOL_ORDER, HORARY_SCHOOLS, HORARY_PARAM_SPEC, HORARY_PARAM_BY_KEY, SCHOOL_JUDGE_DIFF,
  VOC_EXEMPT_SIGNS, schoolOf, horaryJudgeOpts, horaryBackendFields, horaryTriplicityOf,
  effectiveHoraryParams, overrideCount, presetOf, presetLabelOf, horarySchoolSelectOptions,
} from "./horarySchools.js";
export { buildHorarySnapshot } from "./horarySnapshot.js";
export { buildHoraryOverlay, __resetHoraryOverlayMemoForTest } from "./horaryOverlayData.js";
export { CATEGORY_DEF, turnedHouseOf, parentHouses, personScopeHouse, assignSignificators, moonPromotionCheck } from "./significators.js";
export { buildAntisciaTable } from "./antisciaTable.js";
export { getQuestionGuide } from "./questionGuide.js";
export { judgeLayerOverrides } from "./judgeLayerOverrides.js";
export {
  divinationJudgeOverrides, getDivinationJudgeGlobals, setDivinationJudgeGlobal,
  DIVINATION_JUDGE_DEFAULTS, DIVINATION_JUDGE_EVENT,
} from "./divinationJudgeGlobals.js";
export {
  HORARY_CATEGORIES, CAMP_OPTIONS, PANEL_GROUP_ORDER, PANEL_GROUP_OF, RECEPTION_REFUSE_TOKENS,
  CHALDEAN_SEQ, ANG_CN, LEAN, HoraryGrounding, HoraryGroundingStateOf,
  chipCls, sphericalMidpoint, horaryKeyPlanets, activeSchoolId,
  dignCn, pGlyph, hasRefuse, classicalReception, cn, clsPlanetCnUI, plainState,
} from "./horaryCore.js";
export {
  splitDegree, convertLatToStr, convertLonToStr, convertLatStrToDegree, convertLonStrToDegree,
} from "./astroHelper.js";

import { runHorary } from "./horaryEngine.js";

/** 面板守卫：结果不完整时返回「缺什么」的中文说明；完整返回 null。 */
export function horaryResultProblem(result: unknown): string | null {
  const boxed = result as { chart?: { objects?: unknown; houses?: unknown; isDiurnal?: unknown } } | null | undefined;
  if (!boxed || typeof boxed !== "object") {
    return "暂无数据：尚无排盘结果，请先起盘。";
  }
  const chart = (boxed.chart || {}) as { objects?: unknown; houses?: unknown; isDiurnal?: unknown };
  const objects = Array.isArray(chart.objects) ? chart.objects : [];
  const houses = Array.isArray(chart.houses) ? chart.houses : [];
  const seven = ["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn"]
    .filter((id) => objects.some((o) => o && typeof o === "object" && (o as { id?: unknown }).id === id));
  const problems: string[] = [];
  if (seven.length < 7) problems.push(`七政星体 ${seven.length}/7`);
  if (houses.length < 12) problems.push(`宫位表 ${houses.length}/12`);
  if (typeof chart.isDiurnal !== "boolean") problems.push("昼夜宗派");
  if (!problems.length) return null;
  return `暂无数据：缺少${problems.join("、")}，请重新起盘。`;
}

/** 判读可用性说明，供 AI 上下文附注。 */
export function horaryResultWarnings(result: unknown): string[] {
  const boxed = result as { chart?: Record<string, unknown> } | null | undefined;
  const chart = (boxed && boxed.chart && typeof boxed.chart === "object" ? boxed.chart : {}) as Record<string, unknown>;
  const out: string[] = [];
  if (!chart.timerStar) out.push("时主星");
  if (!chart.dayerStar) out.push("日主星");
  if (!Array.isArray(chart.stars)) out.push("恒星命中");
  if (!chart.antiscias) out.push("映点");
  return out;
}

/** 一次判读（面板与调用方共用同一入口，保证 opts 口径唯一）。 */
export function computeHorary(result: unknown, category: string, opts: Record<string, unknown>) {
  const problem = horaryResultProblem(result);
  if (problem) throw new Error(problem);
  return runHorary(result, category, opts);
}
