import {
  ASK_CATEGORIES,
  caseVerdictOf,
  statsExclusionReason,
  type CaseVerdict,
  type OutcomeStatus,
} from "../archive/caseOutcome";
import { archiveKindLabel } from "../archive/archiveWorkspacePrefs";
import type { ArchiveSummary } from "../archive/types";
import { clopperPearson95 } from "./verifyStats";

export interface CaseOutcomeRow {
  record: ArchiveSummary;
  verdict: CaseVerdict;
  status: OutcomeStatus;
  kindLabel: string;
  askCategory: string;
  countsInHitRate: boolean;
  excludedBecause: string;
}

export interface HitRateBucket {
  key: string;
  label: string;
  totalCases: number;
  pending: number;
  undecidable: number;
  excluded: number;
  counted: number;
  hit: number;
  partial: number;
  miss: number;
  strictRate: number | null;
  strictCi95: { lo: number; hi: number } | null;
  inclusiveRate: number | null;
  inclusiveCi95: { lo: number; hi: number } | null;
}

export interface CaseOutcomeDashboard {
  overall: HitRateBucket;
  byTechnique: HitRateBucket[];
  byCategory: HitRateBucket[];
  exclusionReasons: Array<{ reason: string; count: number }>;
  rows: CaseOutcomeRow[];
}

function makeBucket(key: string, label: string, rows: readonly CaseOutcomeRow[]): HitRateBucket {
  let pending = 0;
  let undecidable = 0;
  let excluded = 0;
  let hit = 0;
  let partial = 0;
  let miss = 0;

  for (const r of rows) {
    if (r.status === "pending") {
      pending += 1;
    } else if (r.status === "undecidable") {
      undecidable += 1;
    } else if (!r.countsInHitRate) {
      excluded += 1;
    } else if (r.status === "hit") {
      hit += 1;
    } else if (r.status === "partial") {
      partial += 1;
    } else if (r.status === "miss") {
      miss += 1;
    }
  }

  const counted = hit + partial + miss;
  const strict = counted > 0 ? clopperPearson95(hit, counted) : null;
  const inclusive = counted > 0 ? clopperPearson95(hit + partial, counted) : null;

  return {
    key,
    label,
    totalCases: rows.length,
    pending,
    undecidable,
    excluded,
    counted,
    hit,
    partial,
    miss,
    strictRate: strict ? strict.rate : null,
    strictCi95: strict ? { lo: strict.lo, hi: strict.hi } : null,
    inclusiveRate: inclusive ? inclusive.rate : null,
    inclusiveCi95: inclusive ? { lo: inclusive.lo, hi: inclusive.hi } : null,
  };
}

/**
 * Aggregates Xuanyu saved case records (`recordType === "case"`) into pre-registration
 * compliant hit-rate analytics with exact two-sided Clopper–Pearson 95% confidence intervals.
 */
export function computeCaseOutcomeDashboard(records: readonly ArchiveSummary[]): CaseOutcomeDashboard {
  const cases = (records || []).filter((r) => r.recordType === "case" && !r.deletedAt);
  const rows: CaseOutcomeRow[] = cases.map((record) => {
    const verdict = caseVerdictOf(record);
    const status = verdict.outcome.status;
    const excludedBecause = statsExclusionReason(verdict);
    const isScoredStatus = status === "hit" || status === "partial" || status === "miss";
    const countsInHitRate = isScoredStatus && excludedBecause === "";
    return {
      record,
      verdict,
      status,
      kindLabel: archiveKindLabel(record.kind || "other"),
      askCategory: verdict.askCategory || "未分类",
      countsInHitRate,
      excludedBecause,
    };
  });

  const overall = makeBucket("all", "全部事盘", rows);

  // Breakdown by technique kind
  const techMap = new Map<string, CaseOutcomeRow[]>();
  for (const row of rows) {
    const k = row.record.kind || "other";
    const arr = techMap.get(k) ?? [];
    arr.push(row);
    techMap.set(k, arr);
  }
  const byTechnique = Array.from(techMap.entries())
    .map(([k, list]) => makeBucket(k, archiveKindLabel(k), list))
    .sort((a, b) => b.counted - a.counted || b.totalCases - a.totalCases);

  // Breakdown by ASK_CATEGORIES (10 standard categories + 未分类)
  const catOrder: string[] = [...ASK_CATEGORIES, "未分类"];
  const catMap = new Map<string, CaseOutcomeRow[]>();
  for (const row of rows) {
    const arr = catMap.get(row.askCategory) ?? [];
    arr.push(row);
    catMap.set(row.askCategory, arr);
  }
  const byCategory = catOrder
    .filter((cat) => (catMap.get(cat)?.length ?? 0) > 0)
    .map((cat) => makeBucket(cat, cat, catMap.get(cat)!));

  // Exclusion reasons transparency count
  const reasonMap = new Map<string, number>();
  for (const row of rows) {
    if (row.excludedBecause) {
      reasonMap.set(row.excludedBecause, (reasonMap.get(row.excludedBecause) || 0) + 1);
    }
  }
  const exclusionReasons = Array.from(reasonMap.entries())
    .map(([reason, count]) => ({ reason, count }))
    .sort((a, b) => b.count - a.count);

  return {
    overall,
    byTechnique,
    byCategory,
    exclusionReasons,
    rows,
  };
}
