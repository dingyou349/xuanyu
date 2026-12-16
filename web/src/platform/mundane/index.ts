/**
 * 世俗占星（mundane）· 星阙原版逐字移植入口。
 *
 * 本目录为 Windows 原版 astrostudyui/src 的**逐字随包**：
 * - `momentPipeline.js` = 原版 divination/mundane/momentPipeline.js（精确时刻→排盘复用基座 + 入宫时长/主管判定）
 * - `describe.js`       = 原版 divination/mundane/describe.js（世俗判读层：落宫判词/食/天气/定局/四轴特殊点/恒星）
 * - `ruleset.js`        = 原版 divination/mundane/ruleset.js（四流派规则集）
 * - `greatConjTable.js` / `conjunctionEras.js` / `greatYear.js` = 原版大合相纪元 / 历史分期 / 岁差大年
 * - `saros.js` / `omenology.js` = 原版食族 / 天象占
 * - `solunar.js`        = 原版恒星派入境（Campanus 量角化 / 8 盘种 / 角化判据）
 * - `vedicMundane.js`   = 原版吠陀世运（九主 / Vimshottari / KP 副主 / 二十七宿 / 云之孕 / 七潮盘 / Muntha）
 * - `mundaneHorary.js` / `chorography.js` / `progressions.js` / `patterns.js` = 原版世运问判 / 地理分野 / 小限法达 / 盘型格局
 * - `regionCharts.js`   = 原版 divination/data/regionCharts.js（地区盘预置 + 用户自定义存取）
 * 上面已随包在 web/src/renderers/astroClassical/ 的原版 data/engine/lifespan 小工具
 * （signs / chartFacts / lifespanEngine / safeStorage 等）按 suzhan 先例跨目录复用，路径改写逐条登记在
 * `web/tests/fixtures/mundane-original-source-oracle.json` 的 meta.files[*].normalizations。
 *
 * 逐字性由 `web/tests/mundane-original-source-parity.test.ts`（剥头 + 逆向回放归一化 → 原版 sha256 比对）钉死；
 * 算法正确性由 `scripts/generate-mundane-oracle.cjs` 直接执行原版代码产出的金标（≥300 例）逐字段比对。
 *
 * 三个含网络依赖的原版模块（momentPipeline → utils/request→antd；solunar / vedicMundane → 同链）在移动端
 * 由 `.ts` 适配层承接（nativeRequest / nativeAstroService / nativeDateTime）；适配层只做端点转译与参数搬运，
 * 未登记端点或非原生环境一律抛错（面板显示「需后端」），绝不本地近似冒充后端。
 *
 * 本文件只做类型化转出（不改任何算法）：.js 引擎保持原版函数体/数据表/分支/注释不变。
 */
import * as MomentPipelineModule from "./momentPipeline.js";
import * as DescribeModule from "./describe.js";
import * as RulesetModule from "./ruleset.js";
import * as GreatConjTableModule from "./greatConjTable.js";
import * as ConjunctionErasModule from "./conjunctionEras.js";
import * as SarosModule from "./saros.js";
import * as SolunarModule from "./solunar.js";
import * as VedicMundaneModule from "./vedicMundane.js";
import * as MundaneHoraryModule from "./mundaneHorary.js";
import * as OmenologyModule from "./omenology.js";
import * as GreatYearModule from "./greatYear.js";
import * as ChorographyModule from "./chorography.js";
import * as ProgressionsModule from "./progressions.js";
import * as PatternsModule from "./patterns.js";
import * as RegionChartsModule from "./regionCharts.js";
import * as MundaneMainLogicModule from "./mundaneMainLogic.js";
import * as SignsModule from "../../renderers/astroClassical/signs.js";

export { MomentPipelineModule, DescribeModule, RulesetModule, GreatConjTableModule, ConjunctionErasModule };
export { SarosModule, SolunarModule, VedicMundaneModule, MundaneHoraryModule, OmenologyModule, GreatYearModule };
export { ChorographyModule, ProgressionsModule, PatternsModule, RegionChartsModule, MundaneMainLogicModule };

// ── 原版组件 components/mundane/MundaneMain.js 内的纯逻辑（判定表/盘面要素/推运年代分组） ──
export const {
  MUNDANE_TYPES, INGRESSES, SIGN_KEYS, norm360m, SEVEN, PLANET_ZH,
  // 与 describe.PLANET_CN / conjunctionEras.ELEMENT_CN 同名（值域不同：此处为组件层简短表），别名转出。
  PLANET_CN: MUNDANE_MAIN_PLANET_CN, ELEMENT_CN: MUNDANE_MAIN_ELEMENT_CN,
  ELEMENT_COLOR, ELEMENT_BG, ELEMENT_SHORT, MODALITY_CN, SEASON_INGRESS_CN,
  MUNDANE_ORB_SCHEME_CN, MUNDANE_INGRESS_RULE_CN, CYCLE_PAIRS, CYCLE_ASPECTS, BARBAULT_SETS,
  triadPhase, AGE_EPOCHS, currentYear, clampYear, yearLabel, ymd, ageEpochFor,
  dignities, dignityText, computeAges, ascRuler,
  formatMundaneHouseTable, formatMundaneChorographyTable,
} = MundaneMainLogicModule;

// ── 星历/网络链路（原版 momentPipeline / solunar / vedicMundane 内，经移动端适配层走 Rust） ──
export const { fetchMundaneEvents, fetchLunations, chartAtMoment, momentToDateTime } = MomentPipelineModule;
export const { solveSiderealIngress } = SolunarModule;
export const { solveVedicSolarIngress, computeNavanayaka } = VedicMundaneModule;

// ── momentPipeline 纯判定（入宫时长 / 入境主管） ──
export const { signKeyFromLon, nodeDistance, ingressDurationMonths, ingressGovernance } = MomentPipelineModule;

// ── describe 判读层 ──
export const {
  describeMundaneChart, describeMundaneFromChart, describeIngressSkeleton, describeMundaneVictor,
  describeEclipse, describeEclipseAfflictions, describeMundaneWeather, describeMundaneSyzygy,
  describeSpecialAxes, mundaneConjunctionIndicator, buildMundaneStarPoints, mundaneFixedStarHits, mundaneStarLon,
} = DescribeModule;
export const {
  PLANET_SIGNIFICATION, PLANET_CN, PLANET_GLYPH, MUNDANE_HOUSE_MEANINGS, PLANET_IN_MUNDANE_HOUSE,
  ECLIPSE_ELEMENT, ECLIPSE_DECAN, MUNDANE_HOUSE_FULL, PLANET_MUNDANE_FULL, SIGN_MUNDANE_TEMPER,
  MUNDANE_FIXED_STARS, MUNDANE_ASPECT_FRAME,
} = DescribeModule;

// ── ruleset 流派规则集 ──
export const { MUNDANE_RULESETS, MUNDANE_RULESET_DEFAULT, rulesetConfig, hiddenBodiesFor, RULESET_BODY_LABEL } = RulesetModule;

// ── 大合相纪元 / 历史分期 ──
export const { GREAT_CONJ_TABLE } = GreatConjTableModule;
export const { CONJUNCTION_LAYERS, PARALLEL_TRIADS, ELEMENT_ORDER, ELEMENT_CN, computeConjunctionEras, detectMarsSaturnCancer } = ConjunctionErasModule;

// ── 食族 Saros ──
export const { SAROS_CONST, SAROS_LIFECYCLE, SAROS_READING_STEPS, SAROS_NUMBERING_NOTE, SAROS_TABLE_TODO, sarosNodeType, describeSarosFamily } = SarosModule;

// ── 恒星派入境（角化量角化 / 盘种 / 权重 / 角化容许） ──
export const {
  SOLUNAR_TYPES, SOLUNAR_WEIGHTS, ANGULARITY_ORBS, PLANET_ANGULAR_OMEN, OMEN_COMBOS,
  mundoPositionOf, computeAngularity, isDormantChart, rulerDeathSignature, describeSolunar,
} = SolunarModule;

// ── 吠陀世运 ──
export const {
  VARA_LORDS, PLANET_CN_V, NAVANAYAKA_OFFICES, NAVANAYAKA_NOTES, varaLordOf,
  VIMSHOTTARI_SEQ, VIMSHOTTARI_MUNDANE_MEANINGS, vimshottariFromMoon, kpSubLordAt, KP_NOTES,
  NAKSHATRA_27, NAK_KEYPOINTS, GARBHA_CONST, GARBHA_OMENS, garbhaDeliveryDate,
  SAPTA_NADI_COLS, buildSaptaNadi, SAPTA_NADI_READING, ARGHA_RULES, TRANSIT_RULES,
  ECLIPSE_VEDIC_RULES, KURMA_MODERN, KURMA_DISCLAIMER, munthaSign,
} = VedicMundaneModule;

// ── 世运问判 ──
export const { MUNDANE_HORARY_KINDS, describeWarQuestion, describeWeatherQuestion, describePriceQuestion } = MundaneHoraryModule;

// ── 天象占 ──
export const { ECLIPSE_COLOR_OMEN, ECLIPSE_COLOR_NOTE, COMET_OMEN, WEATHER_OMENS, OMEN_STRUCTURE_NOTE, QUADRANT_NATIONS, describeQuadrantNations } = OmenologyModule;

// ── 岁差大年与时代 ──
export const {
  GREAT_YEAR_CONST, AGE_SEQUENCE_NOTE, AGE_BOUNDARY_METHODS, AGE_CLAIMS, AGE_CLAIMS_RANGE, TIDAL_NOTE,
  ayanamsaAt, computeCurrentAge,
} = GreatYearModule;

// ── 地理分野 ──
export const { MUNDANE_QUADRANTS, SIGN_CHOROGRAPHY, CHOROGRAPHY_DISCLAIMER, CHOROGRAPHY_DATASETS, describeChorography } = ChorographyModule;

// ── 小限 / 法达 ──
export const { MUNDANE_PROG_SIGN_ORDER, MUNDANE_SIGN_CN, MUNDANE_PROG_PLANET_CN, mundaneProfection, mundaneFirdaria } = ProgressionsModule;

// ── 盘型与格局 ──
export const {
  DISTRIBUTION_MUNDANE, ELEMENT_MUNDANE, MODE_MUNDANE, PATTERN_MUNDANE,
  jonesType, mundaneDistribution, mundanePatternMeaning, MUNDANE_ELEMENT_CN, MUNDANE_MODE_CN,
} = PatternsModule;

// ── 地区盘预置/用户存取 ──
export const {
  REGION_CHARTS, REGION_CANDIDATES, regionCandidates, loadUserRegions, saveUserRegion, removeUserRegion, allRegions, MUNDANE_CAPITALS,
} = RegionChartsModule;

// ── 复用随包的星座表（面板文案与判定同一来源） ──
export const { SIGNS, SIGN_ORDER, signOfLon, signInfo } = SignsModule;

/**
 * 原版 `divination/engine/chartFacts.buildFacts`（已在 web/src/renderers/astroClassical/ 逐字随包）。
 * 世俗判读层全部以 facts 为输入；此入口供面板与金标回放同一取数口径。
 */
export { default as mundaneFactsOf } from "../../renderers/astroClassical/chartFacts.js";

export interface GreatConjTableRow {
  year: number;
  deg: number;
  sign: string;
  element: string;
  note: string;
}

const greatConjTable = (GreatConjTableModule as { GREAT_CONJ_TABLE: GreatConjTableRow[] }).GREAT_CONJ_TABLE;

/**
 * 原版 GREAT_CONJ_TABLE 的行取用（非原版函数，仅供金标逐行回放与面板渲染；
 * 表体本身逐字随包于 greatConjTable.js）。
 */
export function greatConjTableRow(index: number): GreatConjTableRow | undefined {
  return greatConjTable[index];
}

/** 原版 GREAT_CONJ_TABLE 行数。 */
export function greatConjTableLength(): number {
  return greatConjTable.length;
}

// ── 移动端适配层（非原版逐字副本；端点转译与 fail-closed 契约见各文件头） ──
export { default as nativeRequest, fetchPreciseJieqiSeed, chartParamsForAnalysis, MundaneBackendUnavailableError, MUNDANE_ENDPOINT_MAP, MUNDANE_BACKEND_HINT } from "./nativeRequest";
export { default as nativeConstants, ServerRoot } from "./nativeConstants";
export { fetchChart, MundaneChartUnavailableError } from "./nativeAstroService";
export { default as DateTime } from "./nativeDateTime";
