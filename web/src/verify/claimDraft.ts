import { claimFileError } from "./verifyClaimFile";
import {
  isRecord,
  type VerifyClaimSpec,
  type VerifyPredicateExpr,
  type VerifyPredicateSpec,
  type VerifyQuoteClaim,
  type VerifySentenceNames,
  type VerifyStatementSpec,
} from "./verifyClaimTypes";
export * from "./verifyClaimTypes";
export * from "./verifyEventTypes";
export * from "./verifyTechniques";
export * from "./verifyVerdictStatus";

export interface VerifySamplePreset {
  readonly key: string;
  readonly label: string;
  readonly cases: {
    celebrities: { rodden: string[]; withTime: boolean };
    limit: number;
  };
}

export interface VerifyClaimKindOption {
  readonly value: "association" | "implication" | "rate";
  readonly label: string;
  readonly hint: string;
}

export interface QuoteCriteriaPatch {
  technique?: string;
  contains?: string | string[];
  eventType?: string;
  sample?: string;
}

export const SAMPLE_PRESETS: readonly VerifySamplePreset[] = Object.freeze([
  {
    key: "aa",
    label: "名人库 · AA 级 · 有出生时刻",
    cases: { celebrities: { rodden: ["AA"], withTime: true }, limit: 300 },
  },
  {
    key: "aaa",
    label: "名人库 · AA / A 级 · 有出生时刻",
    cases: { celebrities: { rodden: ["AA", "A"], withTime: true }, limit: 500 },
  },
]);

export const CLAIM_KINDS: readonly VerifyClaimKindOption[] = Object.freeze([
  Object.freeze({
    value: "association",
    label: "比较两组",
    hint: "有条件的人，结果是不是比没条件的人更常见（或更少 / 不同）",
  }),
  Object.freeze({
    value: "implication",
    label: "是否全都",
    hint: "凡是有条件的人，是不是都有结果（出现 1 个反例即判有反例）",
  }),
  Object.freeze({
    value: "rate",
    label: "占几成",
    hint: "有条件的人里，有结果的占几成；比给定对照比例高（或低 / 不同）吗",
  }),
]);

export const DEFAULT_CLAIM_TITLE = "新的断语";
export const COND_NAME = "条件";
export const RESULT_NAME = "结果";
export const EXCLUDED_NAME = "排除的例";

function todayNoon(): string {
  const d = new Date();
  const pad = (n: number) => `${n}`.padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} 12:00`;
}

export function techniqueSpec(spec: VerifyPredicateSpec): VerifyPredicateSpec {
  const out: VerifyPredicateSpec = { ...spec };
  if (!`${out.section || ""}`.trim()) delete out.section;
  return out;
}

/** Creates an editable claim draft from a classical quote without fabricating criteria. */
export function draftFromQuote(input: { quote?: string; source?: unknown } = {}): VerifyQuoteClaim {
  const q = `${input.quote || ""}`.trim();
  return {
    title: q ? `「${q.slice(0, 40)}」` : DEFAULT_CLAIM_TITLE,
    cases: structuredClone(SAMPLE_PRESETS[0].cases),
    clock: { now: todayNoon(), tz: "Asia/Shanghai" },
    define: {
      [COND_NAME]: { technique: "bazi", contains: "" },
      [RESULT_NAME]: { event: { type: "" } },
    },
    statements: [
      {
        id: "s1",
        kind: "association",
        title: q.slice(0, 60),
        feature: COND_NAME,
        label: RESULT_NAME,
        alternative: "greater",
        alpha: "0.01",
      },
    ],
  };
}

/** Applies optional inline quote criteria (used by Dianji NoteClaimForm and bridge). */
export function withQuoteCriteria<T extends VerifyClaimSpec = VerifyQuoteClaim>(
  claim: T,
  patch: QuoteCriteriaPatch = {},
): T {
  const out = structuredClone(claim || ({} as T));
  const defs: Record<string, VerifyPredicateSpec> = out.define || {};
  out.define = defs;
  const words = (Array.isArray(patch.contains) ? patch.contains : `${patch.contains || ""}`.split(/[\s,，、]+/))
    .map((w) => `${w}`.trim())
    .filter(Boolean);
  if (patch.technique || words.length) {
    const cur: VerifyPredicateSpec =
      defs[COND_NAME] && defs[COND_NAME].technique
        ? defs[COND_NAME]
        : { technique: "bazi", contains: "" };
    defs[COND_NAME] = techniqueSpec({
      ...cur,
      ...(patch.technique ? { technique: patch.technique } : {}),
      contains: words.length > 1 ? words : (words[0] || ""),
    });
  }
  if (patch.eventType) {
    defs[RESULT_NAME] = { event: { type: `${patch.eventType}`, flags: "i" } };
  }
  const preset = SAMPLE_PRESETS.find((item) => item.key === patch.sample);
  if (preset) {
    out.cases = structuredClone(preset.cases);
  }
  return out;
}

export function rateCondition(st: VerifyStatementSpec | null | undefined): string | null {
  if (!st || st.kind !== "rate") return null;
  const w = st.where;
  if (typeof w === "string") return w === EXCLUDED_NAME ? null : w;
  if (w && typeof w === "object" && Array.isArray(w.all)) {
    const hit = w.all.find((x: unknown) => typeof x === "string" && x !== EXCLUDED_NAME);
    return typeof hit === "string" ? hit : null;
  }
  return null;
}

export function whereWith(
  cond: string | null | undefined,
  where: VerifyPredicateExpr | undefined,
): VerifyPredicateExpr | undefined;
export function whereWith(
  cond: string | null | undefined,
  where: VerifyPredicateExpr | null | undefined,
): VerifyPredicateExpr | null | undefined;
export function whereWith(
  cond: string | null | undefined,
  where: VerifyPredicateExpr | null | undefined,
): VerifyPredicateExpr | null | undefined {
  if (!cond) return where;
  if (where === undefined || where === null) return cond;
  if (where === cond || (typeof where === "object" && Array.isArray(where.all) && where.all.includes(cond))) {
    return where;
  }
  return typeof where === "object" && Array.isArray(where.all)
    ? { all: [cond, ...where.all] }
    : { all: [cond, where] };
}

export function whereWithout(
  cond: string | null | undefined,
  where: VerifyPredicateExpr | undefined,
): VerifyPredicateExpr | undefined;
export function whereWithout(
  cond: string | null | undefined,
  where: VerifyPredicateExpr | null | undefined,
): VerifyPredicateExpr | null | undefined;
export function whereWithout(
  cond: string | null | undefined,
  where: VerifyPredicateExpr | null | undefined,
): VerifyPredicateExpr | null | undefined {
  if (!cond || where === undefined || where === null) return where;
  if (where === cond) return undefined;
  if (typeof where === "object" && Array.isArray(where.all)) {
    const rest = where.all.filter((x: unknown) => x !== cond);
    if (rest.length === where.all.length) return where;
    return !rest.length ? undefined : rest.length === 1 ? rest[0] : { all: rest };
  }
  return where;
}

export function sentenceNames(st: VerifyStatementSpec | null | undefined): VerifySentenceNames {
  if (!st) return { cond: null, result: null };
  if (st.kind === "implication") return { cond: st.if, result: st.then };
  if (st.kind === "association") return { cond: st.feature, result: st.label };
  if (st.kind === "rate") return { cond: rateCondition(st), result: st.feature };
  return { cond: null, result: null };
}

export function rateNeedsReview(st: VerifyStatementSpec | null | undefined): boolean {
  return Boolean(
    st && st.kind === "rate" && !rateCondition(st) && (st.feature === "前件" || st.feature === COND_NAME),
  );
}

export function statementForKind(
  st0: VerifyStatementSpec,
  kind: "association" | "implication" | "rate",
): VerifyStatementSpec;
export function statementForKind(
  st0: VerifyStatementSpec | null | undefined,
  kind: "association" | "implication" | "rate",
): VerifyStatementSpec | null | undefined;
export function statementForKind(
  st0: VerifyStatementSpec | null | undefined,
  kind: "association" | "implication" | "rate",
): VerifyStatementSpec | null | undefined {
  if (!st0 || st0.kind === kind) return st0;
  const keep = (keys: string[]) =>
    keys.reduce<Record<string, unknown>>((acc, k) => (st0[k] !== undefined ? { ...acc, [k]: st0[k] } : acc), {});
  const { cond, result } = sentenceNames(st0);
  const a = typeof cond === "string" && cond ? cond : COND_NAME;
  const b = typeof result === "string" && result ? result : RESULT_NAME;
  const where0 = st0.kind === "rate" ? whereWithout(rateCondition(st0), st0.where) : st0.where;
  const base: VerifyStatementSpec = {
    id: st0.id || "s1",
    ...keep(["title"]),
    ...(where0 !== undefined ? { where: where0 } : {}),
  };
  if (kind === "implication") return { ...base, kind, if: a, then: b, minSupport: 30 };
  if (kind === "rate") {
    return {
      ...base,
      kind,
      where: whereWith(a, where0),
      feature: b,
      p0: "1/2",
      alternative: "greater",
      alpha: st0.alpha || "0.01",
      ...(st0.kind === "association" ? keep(["minCases"]) : {}),
    };
  }
  return {
    ...base,
    kind,
    feature: a,
    label: b,
    alternative: "greater",
    alpha: st0.alpha || "0.01",
    ...(st0.kind === "rate" ? keep(["minCases"]) : {}),
  };
}

export function claimStatements(claim: VerifyClaimSpec | null | undefined): VerifyStatementSpec[] {
  if (!claim || !Array.isArray(claim.statements)) return [];
  return claim.statements.filter((s): s is VerifyStatementSpec => isRecord(s));
}

export function claimShapeError(claim: unknown): string {
  return claimFileError(claim, { app: true });
}

export function referencedPredicates(claim: VerifyClaimSpec | null | undefined): Set<string> {
  const defs: Record<string, VerifyPredicateSpec> = claim?.define || {};
  const used = new Set<string>();
  const walk = (v: unknown) => {
    if (typeof v === "string") {
      if (Object.prototype.hasOwnProperty.call(defs, v)) used.add(v);
      return;
    }
    if (Array.isArray(v)) {
      v.forEach(walk);
      return;
    }
    if (v && typeof v === "object") Object.values(v).forEach(walk);
  };
  walk(claim?.statements || []);
  let grew = true;
  while (grew) {
    const before = used.size;
    Array.from(used).forEach((k) => walk(defs[k]));
    grew = used.size > before;
  }
  return used;
}

export function emptyPredicates(claim: VerifyClaimSpec | null | undefined): string[] {
  const out: string[] = [];
  const defs: Record<string, VerifyPredicateSpec> = claim?.define || {};
  const used = referencedPredicates(claim);
  const blank = (v: unknown) => v === undefined || `${v}`.trim() === "";
  for (const k of Object.keys(defs)) {
    if (!used.has(k)) continue;
    const d: VerifyPredicateSpec = defs[k] || {};
    if (d.technique !== undefined) {
      const hasContains = Array.isArray(d.contains)
        ? d.contains.some((w: unknown) => `${w || ""}`.trim())
        : Boolean(`${d.contains || ""}`.trim());
      if (!hasContains && !d.regex && !d.number) out.push(k);
    }
    if (d.event && !`${d.event.type || ""}`.trim()) out.push(k);
    if (d.field !== undefined) {
      if (blank(d.field)) {
        out.push(k);
        continue;
      }
      if (
        blank(d.eq) &&
        d.in === undefined &&
        blank(d.regex) &&
        d.gte === undefined &&
        d.lte === undefined &&
        d.exists === undefined
      ) {
        out.push(k);
      }
    }
  }
  return out;
}

const CELEBRITY_ONLY_FIELDS = new Set(["rodden", "summary"]);
const MINE_ONLY_FIELDS = new Set(["标签", "备注", "事件记录"]);

export function misfitPredicates(claim: VerifyClaimSpec | null | undefined): string[] {
  const cases = claim?.cases || {};
  const defs: Record<string, VerifyPredicateSpec> = claim?.define || {};
  const used = referencedPredicates(claim);
  const isMine = Boolean(cases.mine);
  const isCel = Boolean(cases.celebrities);
  if (!isMine && !isCel) return [];
  return Object.keys(defs).filter((k) => {
    if (!used.has(k)) return false;
    const d: VerifyPredicateSpec = defs[k] || {};
    const f = `${d.field === undefined ? "" : d.field}`;
    const mineField = f.startsWith("实况·") || f.startsWith("事件·") || MINE_ONLY_FIELDS.has(f);
    if (isMine) return Boolean(d.event) || CELEBRITY_ONLY_FIELDS.has(f);
    return mineField;
  });
}

export function excludedWhoText(keys: readonly string[], whoOf?: (key: string) => string): string {
  return (keys || [])
    .map((k) => {
      const name = typeof whoOf === "function" ? whoOf(k) : "";
      return name && name !== k ? `${k}(${name})` : k;
    })
    .join("、");
}

export function excludeLine(who: string, reason?: string): string {
  return `排除 ${who}：${`${reason || "资料有误"}`.trim().slice(0, 200)}`;
}

export function withExcludedMany<T extends VerifyClaimSpec>(
  claim: T,
  keys: readonly string[],
  reason: string,
  whoOf?: (key: string) => string,
): T {
  const next = structuredClone(claim);
  const defs: Record<string, VerifyPredicateSpec> = next.define || {};
  next.define = defs;
  const prevRaw = defs[EXCLUDED_NAME]?.in;
  const prev: string[] = Array.isArray(prevRaw) ? prevRaw.map(String) : [];
  const add = (keys || []).filter((k, i, all) => Boolean(k) && !prev.includes(k) && all.indexOf(k) === i);
  if (!add.length) return next;
  defs[EXCLUDED_NAME] = { field: "id", in: [...prev, ...add] };
  next.description = `${next.description ? `${next.description}\n` : ""}${excludeLine(excludedWhoText(add, whoOf), reason)}`;
  next.statements = claimStatements(next).map((st) => {
    const keep: VerifyPredicateSpec = { not: EXCLUDED_NAME };
    if (!st.where) return { ...st, where: keep };
    if (
      (typeof st.where === "object" && st.where.not === EXCLUDED_NAME) ||
      (typeof st.where === "object" &&
        Array.isArray(st.where.all) &&
        st.where.all.some((x) => isRecord(x) && x.not === EXCLUDED_NAME))
    ) {
      return st;
    }
    return {
      ...st,
      where:
        typeof st.where === "object" && Array.isArray(st.where.all)
          ? { all: [...st.where.all, keep] }
          : { all: [st.where, keep] },
    };
  });
  return next;
}

export function withExcluded<T extends VerifyClaimSpec>(claim: T, key: string, reason: string): T {
  return withExcludedMany(claim, [key], reason);
}

export function excludedKeys(claim: VerifyClaimSpec | null | undefined): string[] {
  const list = claim?.define?.[EXCLUDED_NAME]?.in;
  return Array.isArray(list) ? list.map(String) : [];
}
