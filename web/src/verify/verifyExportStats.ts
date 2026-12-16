import type { VerifyRunRecord } from "./certMatch";
import { runConclusive } from "./verifyVerdictStatus";
import type { VerifyClaimEntry } from "./verifyStore";

export interface LibraryMultipleTestingStats {
  totalClaims: number;
  lockedClaims: number;
  totalTestedStatements: number;
  significantStatements: number;
  revisedAfterSeeingResult: number;
  expectedFalsePositivesAt01: number;
}

function anonymizeRun(run: VerifyRunRecord | null, alias: (key: string) => string): VerifyRunRecord | null {
  if (!run) return run;
  const result = { ...run };
  if (Array.isArray(run.statements)) {
    result.statements = run.statements.map((statement) =>
      Array.isArray(statement.counterexampleKeys)
        ? { ...statement, counterexampleKeys: statement.counterexampleKeys.map(alias) }
        : statement,
    );
  }
  if (run.names) result.names = {};
  if (run.examples) {
    const anonymizeExample = ({ key }: { key: string }) => ({ key: alias(key) });
    result.examples = run.examples.map((ex) => ({
      name: ex.name,
      yes: ex.yes.map(anonymizeExample),
      no: ex.no.map(anonymizeExample),
      unknown: ex.unknown.map(anonymizeExample),
    }));
  }
  return result;
}

/** Removes identifying case details from the run results in a shared `.verify.json`. */
export function exportVerifyBundle(entry: VerifyClaimEntry, anonymize = false): Record<string, unknown> {
  const clone: VerifyClaimEntry = structuredClone(entry);
  if (anonymize) {
    const aliases = new Map<string, string>();
    const alias = (key: string) => {
      const existing = aliases.get(key);
      if (existing !== undefined) return existing;
      const label = `样本 ${aliases.size + 1}`;
      aliases.set(key, label);
      return label;
    };
    clone.lastRun = anonymizeRun(clone.lastRun, alias);
    for (const version of clone.versions || []) {
      version.lastRun = anonymizeRun(version.lastRun, alias);
      version.anonymized = true;
    }
    if (clone.locked) clone.locked.anonymized = true;
  }
  return {
    format: "xuanyu-verify-entry/1",
    exportedAt: new Date().toISOString(),
    anonymized: anonymize,
    entry: clone,
  };
}

/** Library-wide anti-file-drawer tracker: counts every locked & tested hypothesis across active + retired versions. */
export function computeLibraryStats(entries: readonly VerifyClaimEntry[]): LibraryMultipleTestingStats {
  let lockedClaims = 0;
  let totalTestedStatements = 0;
  let significantStatements = 0;
  let revisedAfterSeeingResult = 0;

  const tallyRun = (run: VerifyRunRecord | null | undefined) => {
    if (!runConclusive(run)) return;
    for (const st of run!.statements) {
      if (st.verdict === "insufficient") continue;
      totalTestedStatements += 1;
      if (st.verdict === "holds") significantStatements += 1;
    }
  };

  for (const e of entries) {
    if (e.locked) lockedClaims += 1;
    tallyRun(e.lastRun);
    for (const v of e.versions || []) {
      if (v.sawResult) revisedAfterSeeingResult += 1;
      tallyRun(v.lastRun);
    }
  }

  return {
    totalClaims: entries.length,
    lockedClaims,
    totalTestedStatements,
    significantStatements,
    revisedAfterSeeingResult,
    expectedFalsePositivesAt01: Number((totalTestedStatements * 0.01).toFixed(2)),
  };
}
