import * as spec from './spec.js';

export interface RegisteredCase {
  id: string; label: string; testLayer: string; runner: string; techniqueIds: readonly string[];
  sourcePaths: readonly string[]; blockers: readonly string[]; mappingBasis: string;
  [key: string]: unknown;
}
export interface RegisteredSuite {
  id: string; name: string; module: string; revision: string; environmentId: string; testLayer: string;
  techniqueIds: readonly string[]; caseIds: readonly string[]; description: string; supportedStrategies: readonly string[];
  blockers: readonly string[];
}
export interface QualityRegistry {
  catalog: { revision: string; techniques: readonly { id: string; label: string; group: string; parentId: string | null; source: string; [key: string]: unknown }[]; sources: readonly { id: string; sourcePath: string; sha256: string | null; sourceKind: string; techniqueIds: readonly string[]; executable: boolean; blockers: readonly string[]; mappingBasis: string }[]; sourceCounts: Record<string, number>; note: string };
  cases: readonly RegisteredCase[]; suites: readonly RegisteredSuite[];
}

/** Older India suites remain available when loading the registry predating the expanded catalog. */
export function defaultRegistry(): QualityRegistry {
  const exports = spec as unknown as Record<string, unknown>;
  if (exports.QUALITY_CATALOG && exports.REGISTERED_CASES && exports.REGISTERED_SUITES) return { catalog: exports.QUALITY_CATALOG, cases: exports.REGISTERED_CASES, suites: exports.REGISTERED_SUITES } as QualityRegistry;
  const cases: RegisteredCase[] = spec.CASE_IDS.map(id => ({ id, label: id, testLayer: 'ALGORITHM', runner: 'india-v1', techniqueIds: [], sourcePaths: [], blockers: [], mappingBasis: 'Existing India registration' }));
  return { catalog: { revision: 'india-v1', techniques: [], sources: [], sourceCounts: {}, note: 'Existing India registry' }, cases, suites: spec.SUITES.map(suite => ({ ...suite, environmentId: 'local-india', testLayer: 'ALGORITHM', techniqueIds: [], blockers: [] })) };
}
