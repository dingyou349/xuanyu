/**
 * Shared typed structures for Verify claims, predicates, statements, samples, and certificates.
 */

import type { StatementHint, StatementResult } from "./verifyKernel";

export type VerifyPredicateExpr = string | VerifyPredicateSpec;

export interface VerifyPredicateNumberSpec {
  regex?: string;
  flags?: string;
  op?: string;
  value?: number;
  [key: string]: unknown;
}

export interface VerifyPredicateEventSpec {
  type?: string;
  flags?: string;
  [key: string]: unknown;
}

export interface VerifyPredicateSpec {
  technique?: string;
  section?: string;
  contains?: string | string[];
  regex?: string;
  flags?: string;
  number?: VerifyPredicateNumberSpec;
  field?: string;
  eq?: unknown;
  in?: unknown[];
  gte?: number;
  lte?: number;
  exists?: boolean;
  unknown?: boolean | Array<string | number>;
  category?: string | boolean;
  prefix?: boolean;
  event?: VerifyPredicateEventSpec;
  all?: VerifyPredicateExpr[];
  any?: VerifyPredicateExpr[];
  not?: VerifyPredicateExpr;
  const?: boolean;
  ref?: string;
  [key: string]: unknown;
}

export interface VerifyCelebrityFilter {
  rodden?: string[];
  withTime?: boolean;
  [key: string]: unknown;
}

export interface VerifyMineFilter {
  tags?: string[];
  [key: string]: unknown;
}

export interface VerifyCasesSpec {
  celebrities?: boolean | VerifyCelebrityFilter;
  mine?: VerifyMineFilter;
  file?: string;
  format?: string;
  map?: Record<string, string>;
  kind?: string;
  limit?: number;
  offset?: number;
  [key: string]: unknown;
}

export interface VerifyQuoteCases extends VerifyCasesSpec {
  celebrities: { rodden: string[]; withTime: boolean };
  limit: number;
}

export interface VerifyClockSpec {
  now?: string;
  tz?: string;
  [key: string]: unknown;
}

export interface VerifyStatementSpec {
  id?: string;
  kind?: string;
  title?: string;
  where?: VerifyPredicateExpr;
  if?: VerifyPredicateExpr;
  then?: VerifyPredicateExpr;
  feature?: VerifyPredicateExpr;
  label?: VerifyPredicateExpr;
  alternative?: string;
  alpha?: string;
  minCases?: number;
  minSupport?: number;
  minLift?: string | null;
  p0?: string;
  [key: string]: unknown;
}

export interface VerifyClaimSpec {
  title?: string;
  description?: string;
  cases?: VerifyCasesSpec;
  clock?: VerifyClockSpec;
  correction?: string;
  define?: Record<string, VerifyPredicateSpec>;
  statements?: VerifyStatementSpec[];
  options?: Record<string, unknown>;
  sections?: unknown;
  techniques?: string[];
  [key: string]: unknown;
}

export interface VerifyClaimDocument extends VerifyClaimSpec {
  cases: VerifyCasesSpec;
  define: Record<string, VerifyPredicateSpec>;
  statements: VerifyStatementSpec[];
}

export interface VerifyQuoteClaim extends VerifyClaimDocument {
  title: string;
  cases: VerifyQuoteCases;
  clock: { now: string; tz: string };
}

export interface VerifySentenceNames {
  cond: VerifyPredicateExpr | null | undefined;
  result: VerifyPredicateExpr | null | undefined;
}

export interface VerifyCertificateCellStat {
  ok?: unknown;
  failed?: unknown;
  truncated?: unknown;
  [key: string]: unknown;
}

export interface VerifyCertificatePayload {
  format?: unknown;
  claim?: VerifyClaimSpec;
  statements?: StatementResult[];
  definitions?: Array<{ name: string; yes: number; no: number; unknown: number }>;
  fingerprints?: Record<string, string>;
  cases?: { count?: unknown; [key: string]: unknown };
  run?: { cells?: Record<string, VerifyCertificateCellStat>; [key: string]: unknown };
  display?: Record<string, StatementHint> | null;
  engine?: unknown;
  [key: string]: unknown;
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}
