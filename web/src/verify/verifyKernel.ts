/**
 * Pure BigInt Exact Statistical Verification Kernel
 * Faithful TypeScript port of XingQue v3.16.0 `headless/verifyKernel.js`.
 *
 * Zero floating-point arithmetic in verdicts: Fisher's exact test, exact binomial test,
 * Bonferroni & Holm multiple-testing corrections, and FIPS 180-4 SHA-256 canonical
 * fingerprinting all use exact integer / BigInt rational math for deterministic cross-host parity.
 */

import {
  VerifyError,
  binomialExact,
  fail,
  fingerprint,
  fisherExact,
  parseRational,
  sha256,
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
  type VerifyCaseRecord,
  type VerifyTechniqueOutput,
} from "./verifyKernelPredicates";
import {
  ALTS,
  KINDS,
  associationFromCounts,
  compileStatement,
  finalizeStatements,
  implicationVerdict,
  rateFromCounts,
  type CompiledClaim,
  type CompiledStatement,
  type FinalizeInputItem,
  type StatementHint,
  type StatementResult,
} from "./verifyKernelStatements";

export {
  VerifyError,
  binomialExact,
  fingerprint,
  fisherExact,
  sha256,
  type Alternative,
  type CompiledClaim,
  type CompiledPredicate,
  type CompiledStatement,
  type CorrectionMethod,
  type ExactProb,
  type Rational,
  type StatementHint,
  type StatementKind,
  type StatementResult,
  type VerdictCode,
  type VerifyCaseRecord,
  type VerifyTechniqueOutput,
};

export function evaluateClaimDetailed(compiled: CompiledClaim, cases: readonly VerifyCaseRecord[]) {
  return finalizeStatements(
    compiled.statements.map((s) => ({ s, r: s.evaluate(cases) })),
    compiled.correction,
  );
}

export function evaluateClaim(compiled: CompiledClaim, cases: readonly VerifyCaseRecord[]): StatementResult[] {
  return evaluateClaimDetailed(compiled, cases).statements;
}

const isCount = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= 0;

function asRecord(v: unknown): Record<string, unknown> | null {
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
}

export function recheckStatements(
  statements: unknown,
  correction: string,
): Array<{ id: string; field: string }> {
  if (!Array.isArray(statements) || !statements.length) return [{ id: "", field: "statements" }];
  if (!["none", "bonferroni", "holm"].includes(correction)) return [{ id: "", field: "correction" }];
  const bad: Array<{ id: string; field: string }> = [];
  const raw: FinalizeInputItem[] = [];
  statements.forEach((stUnknown, i) => {
    const st = asRecord(stUnknown);
    const id = st && typeof st.id === "string" ? st.id : `#${i + 1}`;
    try {
      const params = st ? asRecord(st.params) : null;
      if (
        !st ||
        typeof st.kind !== "string" ||
        !(KINDS as readonly string[]).includes(st.kind) ||
        typeof st.id !== "string" ||
        !params
      ) {
        fail("shape");
      }
      const kind = st.kind as StatementKind;
      const s: Pick<CompiledStatement, "id" | "kind" | "title" | "params" | "alpha"> = {
        id: st.id,
        kind,
        title: typeof st.title === "string" ? st.title : "",
        params,
        alpha: undefined,
      };
      const head = {
        population: Number(st.population),
        whereUnknown: Number(st.whereUnknown),
        unknown: Number(st.unknown),
      };
      if (kind === "implication") {
        if (!isCount(st.support) || !isCount(st.counterexamples) || !isCount(params.minSupport)) fail("counts");
        raw.push({
          s,
          r: {
            ...head,
            support: st.support,
            counterexamples: st.counterexamples,
            counterexampleKeys: Array.isArray(st.counterexampleKeys) ? (st.counterexampleKeys as string[]) : undefined,
            verdict: implicationVerdict(st.support, st.counterexamples, params.minSupport),
          },
        });
        return;
      }
      if (
        typeof params.alternative !== "string" ||
        !(ALTS as readonly string[]).includes(params.alternative) ||
        typeof params.alpha !== "string" ||
        !isCount(params.minCases)
      ) {
        fail("params");
      }
      const alternative = params.alternative as Alternative;
      s.alpha = parseRational(params.alpha, "alpha");
      if (kind === "association") {
        const t = asRecord(st.table) || {};
        if (
          !isCount(t.featureAndLabel) ||
          !isCount(t.featureOnly) ||
          !isCount(t.labelOnly) ||
          !isCount(t.neither) ||
          !isCount(params.minSupport)
        ) {
          fail("counts");
        }
        const minLift =
          params.minLift === null || params.minLift === undefined
            ? null
            : parseRational(String(params.minLift), "minLift");
        raw.push({
          s,
          r: {
            ...head,
            ...associationFromCounts(
              { alternative, minCases: params.minCases, minSupport: params.minSupport, minLift },
              t.featureAndLabel,
              t.featureOnly,
              t.labelOnly,
              t.neither,
            ),
          },
        });
        return;
      }
      if (!isCount(st.hits) || !isCount(st.n) || st.hits > st.n || typeof params.p0 !== "string") fail("counts");
      raw.push({
        s,
        r: {
          ...head,
          ...rateFromCounts({ alternative, minCases: params.minCases, p0: parseRational(params.p0, "p0") }, st.hits, st.n),
        },
      });
    } catch (e) {
      bad.push({ id, field: e instanceof Error && e.message === "counts" ? "counts" : "params" });
    }
  });
  if (bad.length) return bad;
  const again = finalizeStatements(raw, correction as CorrectionMethod).statements;
  statements.forEach((stUnknown, i) => {
    const st = asRecord(stUnknown) || {};
    const a = again[i];
    if (fingerprint(a) === fingerprint(st)) return;
    const aRec = a as unknown as Record<string, unknown>;
    const keys = Array.from(new Set(Object.keys(aRec).concat(Object.keys(st))));
    const field =
      keys.find(
        (k) => fingerprint(aRec[k] === undefined ? null : aRec[k]) !== fingerprint(st[k] === undefined ? null : st[k]),
      ) || "statement";
    bad.push({ id: typeof st.id === "string" ? st.id : `#${i + 1}`, field });
  });
  return bad;
}

export function compileClaim(claim: unknown): CompiledClaim {
  if (!claim || typeof claim !== "object" || Array.isArray(claim)) fail("命题文件要是一个 JSON 对象");
  const obj = claim as Record<string, unknown>;
  const defs = obj.define === undefined ? {} : obj.define;
  if (!defs || typeof defs !== "object" || Array.isArray(defs)) fail("define 要写成 { 名字: 判据 }");
  const defsMap = defs as Record<string, unknown>;
  const sink = {
    leaves: [] as Array<(c: VerifyCaseRecord) => boolean | null>,
    leafSnips: [] as Array<(c: VerifyCaseRecord) => string>,
  };
  const definitions = Object.keys(defsMap)
    .sort()
    .map((k) => ({ name: k, pred: compilePredicate(k, defsMap, `define.${k}`, undefined, sink) }));
  if (!Array.isArray(obj.statements) || !obj.statements.length) fail("statements 要非空数组(至少一条命题)");
  const statements = obj.statements.map((st, i) => compileStatement(st, defsMap, i, sink));
  const ids = statements.map((s) => s.id);
  if (new Set(ids).size !== ids.length) {
    fail(`statements 里有重复的 id:${ids.filter((x, i) => ids.indexOf(x) !== i).join(", ")}`);
  }
  const correction = (obj.correction === undefined ? "bonferroni" : `${obj.correction}`) as CorrectionMethod;
  if (!["none", "bonferroni", "holm"].includes(correction)) {
    fail(`correction 只认 none / bonferroni / holm(这里是「${correction}」)`);
  }
  const techniques = new Set<string>();
  statements.forEach((s) => s.techniques.forEach((t) => techniques.add(t)));
  definitions.forEach((d) => d.pred.techniques.forEach((t) => techniques.add(t)));
  return {
    statements,
    correction,
    definitions,
    techniques: Array.from(techniques).sort(),
    leaves: sink.leaves,
    leafSnips: sink.leafSnips,
  };
}

export function prepareCase(compiled: CompiledClaim, c: VerifyCaseRecord, opts?: { snippets?: boolean }): void {
  c.leaf = (compiled.leaves || []).map((f) => f(c));
  c.leafSnip = opts?.snippets === false ? [] : (compiled.leafSnips || []).map((f, i) => (c.leaf![i] === true ? f(c) : ""));
}

export function definitionExamples(compiled: CompiledClaim, cases: readonly VerifyCaseRecord[], n = 5) {
  const cap = Number.isInteger(n) && n > 0 ? n : 5;
  return (compiled.definitions || []).map((d) => {
    const ex: {
      name: string;
      yes: Array<{ key: string; name?: unknown; hit?: string }>;
      no: Array<{ key: string; name?: unknown }>;
      unknown: Array<{ key: string; name?: unknown }>;
    } = { name: d.name, yes: [], no: [], unknown: [] };
    for (const c of cases) {
      let v: boolean | null | undefined;
      try { v = d.pred.test(c); } catch { v = undefined; }
      const k = v === true ? "yes" : v === false ? "no" : "unknown";
      if (ex[k].length >= cap) continue;
      let hit = "";
      if (k === "yes" && typeof d.pred.explain === "function") {
        try { hit = d.pred.explain(c) || ""; } catch { hit = ""; }
      }
      ex[k].push({ key: c.key, name: c.fields ? c.fields.name : undefined, ...(hit ? { hit } : {}) });
    }
    return ex;
  });
}

export function countDefinitions(compiled: CompiledClaim, cases: readonly VerifyCaseRecord[]) {
  return (compiled.definitions || []).map((d) => {
    let yes = 0, no = 0, unknown = 0;
    for (const c of cases) {
      const v = d.pred.test(c);
      if (v === true) yes += 1;
      else if (v === false) no += 1;
      else unknown += 1;
    }
    return { name: d.name, yes, no, unknown };
  });
}
