/**
 * Statement compilation, exact raw evaluation, and multiple-testing finalization.
 */

import {
  applyCorrection,
  binomialExact,
  fail,
  fisherExact,
  parseRational,
  ratCmp,
  ratToSci,
  ratToText,
  type Alternative,
  type CorrectionMethod,
  type ExactProb,
  type Rational,
  type StatementKind,
  type VerdictCode,
} from "./verifyKernelMath";
import {
  compilePredicate,
  type CompiledPredicate,
  type PredicateLeafSink,
  type VerifyCaseRecord,
} from "./verifyKernelPredicates";

export const ALTS: readonly Alternative[] = ["greater", "less", "two-sided"];
export const KINDS: readonly StatementKind[] = ["implication", "association", "rate"];

function posInt(v: unknown, dflt: number, what: string): number {
  if (v === undefined) return dflt;
  if (typeof v !== "number" || !Number.isInteger(v) || v < 0) fail(`${what} 要非负整数`);
  return v;
}

export interface StatementResult {
  id: string;
  kind: StatementKind;
  title: string;
  params: Record<string, unknown>;
  population: number;
  whereUnknown: number;
  unknown: number;
  verdict: VerdictCode;
  // implication
  support?: number;
  counterexamples?: number;
  counterexampleKeys?: string[];
  // association
  n?: number;
  table?: { featureAndLabel: number; featureOnly: number; labelOnly: number; neither: number };
  rateWithFeature?: string;
  rateWithoutFeature?: string;
  baseRate?: string;
  lift?: string;
  oddsRatio?: string;
  liftOk?: boolean;
  // rate
  hits?: number;
  rate?: string;
  p0?: string;
  // shared test fields
  p?: string;
  threshold?: string;
  significant?: boolean;
}

export interface StatementHint {
  sequentialStop?: boolean;
  pMore?: string;
  thresholdMore?: string;
}

export interface RawStatementEvaluation {
  population: number;
  whereUnknown: number;
  unknown: number;
  verdict?: VerdictCode;
  support?: number;
  counterexamples?: number;
  counterexampleKeys?: string[];
  n?: number;
  table?: { featureAndLabel: number; featureOnly: number; labelOnly: number; neither: number };
  rateWithFeature?: string;
  rateWithoutFeature?: string;
  baseRate?: string;
  lift?: string;
  oddsRatio?: string;
  hits?: number;
  rate?: string;
  p0?: string;
  p?: string;
  pExact?: ExactProb;
  liftOk?: boolean | null;
  insufficient?: boolean;
}

export interface CompiledStatement {
  id: string;
  kind: StatementKind;
  title: string;
  techniques: Set<string>;
  alpha?: Rational;
  params: Record<string, unknown>;
  evaluate: (cases: readonly VerifyCaseRecord[]) => RawStatementEvaluation;
}

export interface CompiledClaim {
  statements: CompiledStatement[];
  correction: CorrectionMethod;
  definitions: Array<{ name: string; pred: CompiledPredicate }>;
  techniques: string[];
  leaves: Array<(c: VerifyCaseRecord) => boolean | null>;
  leafSnips: Array<(c: VerifyCaseRecord) => string>;
}

export function implicationVerdict(support: number, counterexamples: number, minSupport: number): VerdictCode {
  if (counterexamples > 0) return "refuted";
  return support === 0 || support < minSupport ? "insufficient" : "holds";
}

export function associationFromCounts(
  judge: { alternative: Alternative; minCases: number; minSupport: number; minLift: Rational | null },
  a: number,
  b: number,
  c2: number,
  d: number,
) {
  const { alternative, minCases, minSupport, minLift } = judge;
  const n = a + b + c2 + d;
  const p = fisherExact(a, b, c2, d, alternative);
  const liftNum = BigInt(a) * BigInt(n);
  const liftDen = BigInt(a + b) * BigInt(a + c2);
  let insufficient = n < minCases || a + b === 0 || c2 + d === 0 || a + c2 === 0 || b + d === 0;
  const opposite = BigInt(a) * BigInt(c2 + d) < BigInt(c2) * BigInt(a + b);
  if (alternative === "greater" && a < minSupport && !opposite) insufficient = true;
  if (alternative === "two-sided" && a < minSupport && c2 < minSupport) insufficient = true;
  const liftOk =
    minLift === null
      ? null
      : liftDen !== 0n && ratCmp(liftNum, liftDen, minLift[0], minLift[1]) * (alternative === "less" ? -1 : 1) >= 0;
  return {
    n,
    table: { featureAndLabel: a, featureOnly: b, labelOnly: c2, neither: d },
    rateWithFeature: ratToText(BigInt(a), BigInt(a + b)),
    rateWithoutFeature: ratToText(BigInt(c2), BigInt(c2 + d)),
    baseRate: ratToText(BigInt(a + c2), BigInt(n)),
    lift: ratToText(liftNum, liftDen),
    oddsRatio: ratToText(BigInt(a) * BigInt(d), BigInt(b) * BigInt(c2)),
    p: ratToSci(p.num, p.den, 8),
    pExact: p,
    liftOk,
    insufficient,
  };
}

export function rateFromCounts(judge: { alternative: Alternative; minCases: number; p0: Rational }, k: number, n: number) {
  const { alternative, minCases, p0 } = judge;
  const p = binomialExact(k, n, p0[0], p0[1], alternative);
  return {
    n,
    hits: k,
    rate: ratToText(BigInt(k), BigInt(n)),
    p0: ratToText(p0[0], p0[1]),
    p: ratToSci(p.num, p.den, 8),
    pExact: p,
    insufficient: n === 0 || n < minCases,
  };
}

export function compileStatement(
  stRaw: unknown,
  defs: Record<string, unknown>,
  index: number,
  sink?: PredicateLeafSink,
): CompiledStatement {
  const at = `statements[${index}]`;
  if (!stRaw || typeof stRaw !== "object" || Array.isArray(stRaw)) fail(`${at}:要写成对象`);
  const st = stRaw as Record<string, unknown>;
  const id = st.id === undefined ? `s${index + 1}` : `${st.id}`;
  if (!/^[A-Za-z0-9_.\-\u4e00-\u9fff]{1,60}$/.test(id)) {
    fail(`${at}:id「${id}」只能用字母、数字、汉字、_ . -(1–60 个)`);
  }
  if (typeof st.kind !== "string" || !(KINDS as readonly string[]).includes(st.kind)) {
    fail(`${at}:kind 只认 ${KINDS.join(" / ")}`);
  }
  const kind = st.kind as StatementKind;
  const allow = {
    implication: ["id", "kind", "title", "where", "if", "then", "minSupport"],
    association: ["id", "kind", "title", "where", "feature", "label", "alternative", "alpha", "minCases", "minSupport", "minLift"],
    rate: ["id", "kind", "title", "where", "feature", "p0", "alternative", "alpha", "minCases"],
  }[kind];
  for (const k of Object.keys(st)) {
    if (!allow.includes(k)) fail(`${at}:不认识的键「${k}」(${kind} 只认 ${allow.join(" / ")})`);
  }
  const techniques = new Set<string>();
  const pred = (key: string, required: boolean): CompiledPredicate | null => {
    if (st[key] === undefined) {
      if (required) fail(`${at}:缺 ${key}`);
      return null;
    }
    const p = compilePredicate(st[key], defs, `${at}.${key}`, undefined, sink);
    p.techniques.forEach((t) => techniques.add(t));
    return p;
  };
  const where = pred("where", false);
  const population = (cases: readonly VerifyCaseRecord[]) => {
    const inPop: VerifyCaseRecord[] = [];
    let whereUnknown = 0;
    for (const c of cases) {
      const v = where ? where.test(c) : true;
      if (v === null) whereUnknown += 1;
      else if (v) inPop.push(c);
    }
    return { inPop, whereUnknown };
  };
  const base = { id, kind, title: st.title === undefined ? "" : `${st.title}` };

  if (kind === "implication") {
    const pIf = pred("if", true)!;
    const pThen = pred("then", true)!;
    const minSupport = posInt(st.minSupport, 1, `${at}.minSupport`);
    return {
      ...base,
      techniques,
      params: { minSupport },
      evaluate(cases) {
        const { inPop, whereUnknown } = population(cases);
        let support = 0;
        let unknown = 0;
        const counter: string[] = [];
        for (const c of inPop) {
          const a = pIf.test(c);
          if (a === null) { unknown += 1; continue; }
          if (!a) continue;
          const b = pThen.test(c);
          if (b === null) { unknown += 1; continue; }
          support += 1;
          if (!b) counter.push(c.key);
        }
        return {
          population: inPop.length,
          whereUnknown,
          unknown,
          support,
          counterexamples: counter.length,
          counterexampleKeys: counter.slice(0, 50),
          verdict: implicationVerdict(support, counter.length, minSupport),
        };
      },
    };
  }

  const alternative = (st.alternative === undefined ? (kind === "association" ? "greater" : "two-sided") : st.alternative) as Alternative;
  if (!(ALTS as readonly string[]).includes(alternative)) fail(`${at}:alternative 只认 ${ALTS.join(" / ")}`);
  const alphaText = st.alpha === undefined ? "0.01" : st.alpha;
  if (typeof alphaText !== "string") fail(`${at}:alpha 要用字符串写(如 "0.01"),免得小数在不同地方读成不同的值`);
  const alpha = parseRational(alphaText, `${at}.alpha`);
  if (alpha[0] <= 0n || ratCmp(alpha[0], alpha[1], 1n, 1n) >= 0) fail(`${at}:alpha 要在 0 与 1 之间`);
  const minCases = posInt(st.minCases, 30, `${at}.minCases`);
  const feature = pred("feature", true)!;

  if (kind === "association") {
    const label = pred("label", true)!;
    const minSupport = posInt(st.minSupport, 5, `${at}.minSupport`);
    let minLift: Rational | null = null;
    if (st.minLift !== undefined) {
      if (typeof st.minLift !== "string") fail(`${at}:minLift 要用字符串写(如 "1.2")`);
      minLift = parseRational(st.minLift, `${at}.minLift`);
      if (minLift[0] <= 0n) fail(`${at}:minLift 要大于 0`);
    }
    const judge = { alternative, minCases, minSupport, minLift };
    return {
      ...base,
      techniques,
      alpha,
      params: { alternative, alpha: alphaText, minCases, minSupport, minLift: st.minLift === undefined ? null : st.minLift },
      evaluate(cases) {
        const { inPop, whereUnknown } = population(cases);
        let a = 0, b = 0, c2 = 0, d = 0, unknown = 0;
        for (const c of inPop) {
          const f = feature.test(c);
          const l = label.test(c);
          if (f === null || l === null) { unknown += 1; continue; }
          if (f && l) a += 1;
          else if (f) b += 1;
          else if (l) c2 += 1;
          else d += 1;
        }
        return { population: inPop.length, whereUnknown, unknown, ...associationFromCounts(judge, a, b, c2, d) };
      },
    };
  }

  if (typeof st.p0 !== "string") fail(`${at}:p0 要用字符串写(如 "0.5" 或 "1/12")`);
  const p0 = parseRational(st.p0, `${at}.p0`);
  if (p0[0] < 0n || ratCmp(p0[0], p0[1], 1n, 1n) > 0) fail(`${at}:p0 要在 0 与 1 之间`);
  const judge = { alternative, minCases, p0 };
  return {
    ...base,
    techniques,
    alpha,
    params: { alternative, alpha: alphaText, minCases, p0: st.p0 },
    evaluate(cases) {
      const { inPop, whereUnknown } = population(cases);
      let k = 0, n = 0, unknown = 0;
      for (const c of inPop) {
        const f = feature.test(c);
        if (f === null) { unknown += 1; continue; }
        n += 1;
        if (f) k += 1;
      }
      return { population: inPop.length, whereUnknown, unknown, ...rateFromCounts(judge, k, n) };
    },
  };
}

export interface FinalizeInputItem {
  s: Pick<CompiledStatement, "id" | "kind" | "title" | "params" | "alpha">;
  r: RawStatementEvaluation;
}

export function finalizeStatements(
  raw: FinalizeInputItem[],
  correction: CorrectionMethod,
): { statements: StatementResult[]; hints: Record<string, StatementHint> } {
  const withTest = raw.filter((x) => x.s.kind !== "implication");
  const tested = withTest.filter((x) => !x.r.insufficient);
  const corr = applyCorrection(
    tested.map((x) => ({ p: x.r.pExact!, alpha: x.s.alpha! })),
    correction,
    withTest.length,
  );
  const corrOf = new Map<string, { threshold: Rational; significant: boolean }>();
  tested.forEach((x, i) => corrOf.set(x.s.id, corr[i]));
  const hints: Record<string, StatementHint> = {};

  const statements: StatementResult[] = raw.map(({ s, r }) => {
    const { pExact, insufficient, liftOk, ...rest } = r;
    const out: StatementResult = {
      id: s.id,
      kind: s.kind,
      title: s.title,
      params: s.params,
      ...rest,
      verdict: rest.verdict ?? "insufficient",
    };
    if (s.kind === "implication") return out;
    if (insufficient || !pExact) {
      out.verdict = "insufficient";
      return out;
    }
    const c = corrOf.get(s.id)!;
    out.threshold = ratToSci(c.threshold[0], c.threshold[1], 8);
    out.significant = c.significant;
    if (s.kind === "association" && liftOk !== null && liftOk !== undefined) out.liftOk = liftOk;
    out.verdict = c.significant && (s.kind !== "association" || liftOk !== false) ? "holds" : "not_supported";
    const cmp = ratCmp(pExact.num, pExact.den, c.threshold[0], c.threshold[1]);
    const h: StatementHint = {};
    if (!c.significant && cmp <= 0) h.sequentialStop = true;
    if (cmp !== 0 && out.p === out.threshold) {
      for (let sig = 12; sig <= 60; sig += 4) {
        const a = ratToSci(pExact.num, pExact.den, sig);
        const b = ratToSci(c.threshold[0], c.threshold[1], sig);
        if (a !== b || sig === 60) {
          h.pMore = a;
          h.thresholdMore = b;
          break;
        }
      }
    }
    if (Object.keys(h).length) hints[s.id] = h;
    return out;
  });
  return { statements, hints };
}
