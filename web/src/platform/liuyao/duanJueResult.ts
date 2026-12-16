import { analyzeLiuyao, guaFromLines } from "./liuyaoFacade.js";
import { buildAnalysisContext, type LiuyaoNongli } from "./adapter";
import { readRiYue } from "./riYueResult";

type UnknownRecord = Record<string, unknown>;
type Result = { status: "off" } | { status: "invalid" } | { status: "valid"; value: UnknownRecord };
type Identity = { values: number[]; moving: number[] };
const record = (value: unknown): value is UnknownRecord =>
  Boolean(value && typeof value === "object" && !Array.isArray(value));

function sameValue(actual: unknown, expected: unknown): boolean {
  if (Array.isArray(expected)) {
    return Array.isArray(actual) && actual.length === expected.length &&
      Array.from(expected).every((item, index) => index in actual && sameValue(actual[index], item));
  }
  if (record(expected)) {
    if (!record(actual)) return false;
    const keys = Object.keys(expected).sort();
    const actualKeys = Object.keys(actual).sort();
    return keys.length === actualKeys.length && keys.every((key, index) =>
      key === actualKeys[index] && sameValue(actual[key], expected[key]));
  }
  return actual === expected;
}

function identityOf(analysis: unknown): Identity | null {
  if (!record(analysis) || !record(analysis.gua) || !record(analysis.dongBian)) return null;
  const values = analysis.gua.value;
  const moves = analysis.dongBian.moves;
  if (!Array.isArray(values) || values.length !== 6 || Array.from(values).some(v => v !== 0 && v !== 1) ||
      !Array.isArray(moves) || !Array.isArray(analysis.yaos) || analysis.yaos.length !== 6) return null;
  const moving: number[] = [];
  for (const move of moves) {
    if (!record(move) || typeof move.pos !== "number" || !Number.isInteger(move.pos) || move.pos < 1 || move.pos > 6 || moving.includes(move.pos)) return null;
    moving.push(move.pos);
  }
  if (analysis.dongBian.movingCount !== moving.length || Array.from(analysis.yaos).some((yao, index) =>
      !record(yao) || typeof yao.pos !== "number" || yao.pos !== index + 1 || typeof yao.moving !== "boolean" || yao.moving !== moving.includes(yao.pos))) return null;
  return { values: values as number[], moving };
}

/** 起卦结果必须包含完整卦线与动爻，且与引擎实际分析的卦逐项一致。 */
export function isLiuYaoCastConsistent(analysis: unknown, cast: unknown): boolean {
  const identity = identityOf(analysis);
  if (!identity || !record(analysis) || !record(analysis.gua)) return false;
  // 旧的静卦调用可省略整个 cast；不完整的 cast 则不能推断为静卦。
  if (cast == null) return identity.moving.length === 0;
  if (!record(cast) || !Array.isArray(cast.lines) || cast.lines.length !== 6 ||
      Array.from(cast.lines).some((value, index) => value !== identity.values[index]) ||
      !Array.isArray(cast.moving) || cast.moving.length !== identity.moving.length ||
      Array.from(cast.moving).some(pos => typeof pos !== "number" || !Number.isInteger(pos) || !identity.moving.includes(pos)) ||
      new Set(cast.moving).size !== cast.moving.length) return false;
  return cast.guaName === undefined || cast.guaName === analysis.gua.name;
}

/** 同时提供农历与分析上下文时，两者须由同一套四柱和节气生成。 */
export function sameLiuYaoTimeSources(analysis: unknown, context: unknown, nongli: unknown): boolean {
  if (context == null || nongli == null) return true;
  if (!record(analysis) || !record(context) || !record(nongli)) return false;
  try {
    const derived = buildAnalysisContext(nongli as unknown as LiuyaoNongli, record(analysis.settings) ? analysis.settings : undefined);
    return (["dayGan", "dayZhi", "monthGan", "monthZhi", "monthNum", "yearGan", "yearZhi", "hourZhi", "jieqiName"] as const)
      .every(key => (context[key] ?? null) === (derived[key] ?? null));
  } catch {
    return false;
  }
}

function sourceOf(analysis: UnknownRecord, context: unknown): UnknownRecord | null {
  if (context != null) return record(context) ? context : null;
  // 兼容旧 GT 调用未传上下文：动变和用神所需日月口径可由 analysis 还原。
  if (!record(analysis.riYue) || !record(analysis.env)) return null;
  return { dayGan: analysis.riYue.dayGan, dayZhi: analysis.riYue.dayZhi,
    monthGan: analysis.riYue.monthGan, monthZhi: analysis.riYue.monthZhi,
    yearZhi: analysis.env.taiSui, kongPair: analysis.kongPair };
}

function recompute(analysis: UnknownRecord, context: unknown): UnknownRecord | null {
  const identity = identityOf(analysis);
  const source = sourceOf(analysis, context);
  if (!identity || !record(analysis.settings) || !source) return null;
  try {
    return analyzeLiuyao(guaFromLines(identity.values), identity.moving, source, analysis.settings) as UnknownRecord | null;
  } catch {
    return null;
  }
}

function sameCore(analysis: UnknownRecord, expected: UnknownRecord): boolean {
  if (!["gua", "palaceType", "yaos", "kongPair", "monthKong", "guaShen", "dongBian", "yongShen"]
    .every(key => sameValue(analysis[key], expected[key]))) return false;
  const actualBian = record(analysis.related) ? analysis.related.bian : undefined;
  const expectedBian = record(expected.related) ? expected.related.bian : undefined;
  if (expectedBian == null) return actualBian == null;
  if (!record(actualBian) || !record(expectedBian)) return false;
  // 此处只比较与变卦结构相关的字段；神煞还需年干，旧版无上下文调用并不一定提供。
  return ["name", "index", "palaceType", "yaos", "gans", "riYue"]
    .every(key => sameValue(actualBian[key], expectedBian[key]));
}

/** GT includes all related hexagrams, so verify their reproducible structural fields too.
 * The legacy no-context path lacks yearGan; shenSha is therefore intentionally excluded. */
export function areLiuYaoRelatedConsistent(analysis: unknown, context?: unknown): boolean {
  if (!record(analysis)) return false;
  const expected = recompute(analysis, context);
  if (!expected || !record(analysis.related) || !record(expected.related)) return false;
  const actualRelated = analysis.related;
  const expectedRelated = expected.related;
  return ["hu", "fu", "zong", "cuo"].every(key => {
    const actual = actualRelated[key];
    const wanted = expectedRelated[key];
    return record(actual) && record(wanted) &&
      ["name", "index", "palaceType", "yaos", "gans", "riYue"].every(field => sameValue(actual[field], wanted[field]));
  });
}

/** 动变、变卦和用神都必须与本卦、动爻、时地口径重算结果一致。 */
export function isLiuYaoCoreConsistent(analysis: unknown, context?: unknown): boolean {
  if (!record(analysis)) return false;
  const expected = recompute(analysis, context);
  return Boolean(expected && sameCore(analysis, expected));
}

/** 复算断诀所依赖的本卦、动爻、日月和口径，缺失或旧盘不得作为当前结果。 */
export function readDuanJue(analysis: unknown, context?: unknown, fallbackSettings?: unknown, cast?: unknown): Result {
  if (!record(analysis) || !record(analysis.settings)) return { status: "invalid" };
  const settings = analysis.settings;
  const keys = ["doctrine", "askType", "yongOverride", "yuepoMode", "tuChangsheng", "guashen",
    "fushen", "shishen", "jinTuiTu", "benming", "yearBoundary"];
  if (record(fallbackSettings) && keys.some(key => fallbackSettings[key] !== undefined &&
      fallbackSettings[key] !== settings[key])) return { status: "invalid" };
  if (cast != null && !isLiuYaoCastConsistent(analysis, cast)) return { status: "invalid" };
  if (settings.doctrine === false) return { status: "off" };
  if (settings.doctrine !== true || !record(analysis.duanJue)) return { status: "invalid" };
  const source = sourceOf(analysis, context);
  if (!source || readRiYue(analysis, source).status !== "valid") return { status: "invalid" };
  const expected = recompute(analysis, source);
  return expected && sameCore(analysis, expected) && record(expected.duanJue) && sameValue(analysis.duanJue, expected.duanJue)
    ? { status: "valid", value: analysis.duanJue }
    : { status: "invalid" };
}
