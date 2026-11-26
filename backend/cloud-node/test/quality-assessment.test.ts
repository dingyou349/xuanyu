import { describe, expect, it } from 'vitest';
import { assessTechnique, type AssessmentRun } from '../src/quality/assessment.js';

const cases = [
  { id: 'a', label: '基准', testLayer: 'ALGORITHM', techniqueIds: ['direction/x'], blockers: [] },
  { id: 'b', label: '参数', testLayer: 'ALGORITHM', techniqueIds: ['direction/x'], blockers: [] },
  { id: 'candidate-web', label: 'Web', testLayer: 'WEB', techniqueIds: ['direction/x'], blockers: ['外部依赖'] },
  { id: 'candidate-rust', label: 'Rust', testLayer: 'RUST', techniqueIds: ['direction/x'], blockers: [] },
  { id: 'unrelated', label: '其他', testLayer: 'ALGORITHM', techniqueIds: ['direction/y'], blockers: [] },
];
const run = (patch: Partial<AssessmentRun> = {}): AssessmentRun => ({
  id: 'run-1', state: 'COMPLETED', catalogRevision: 'r1', specsMatch: true, finalVerified: true,
  referenceVersion: 'reference-v1', candidateVersion: 'candidate-v1', createdAt: '2026-11-12T00:00:00.000Z', finishedAt: '2026-11-12T00:01:00.000Z',
  records: [
    { caseId: 'a', status: 'MATCH', reason: null, evidenceVerified: true },
    { caseId: 'b', status: 'MATCH', reason: null, evidenceVerified: true },
  ], ...patch,
});
const assessment = (latest: AssessmentRun | null, techniqueId = 'direction/x') => assessTechnique({ techniqueId, catalogRevision: 'r1', cases, latest });

describe('registered technique assessment', () => {
  it('evaluates only directly registered examples together, keeping source candidates and comprehensive status separate', () => {
    expect(assessment(run())).toMatchObject({
      techniqueId: 'direction/x', catalogRevision: 'r1', comprehensive: { status: 'NOT_ASSESSED' },
      algorithm: { gate: 'PASS', planned: 2, completed: 2, run: { id: 'run-1' }, cases: [
        { id: 'a', status: 'MATCH', evidenceVerified: true }, { id: 'b', status: 'MATCH', evidenceVerified: true },
      ] },
      candidates: { web: { registered: 1, blocked: 1 }, rust: { registered: 1, blocked: 0 } },
    });
  });
  it('reports verified differences without marking the full technique as assessed', () => {
    const value = assessment(run({ records: [
      { caseId: 'a', status: 'MATCH', reason: null, evidenceVerified: true },
      { caseId: 'b', status: 'MISMATCH', reason: '字段不同', evidenceVerified: true },
    ] }));
    expect(value.algorithm.gate).toBe('FAIL');
    expect(value.algorithm.cases[1]).toMatchObject({ status: 'MISMATCH', reason: '字段不同' });
    expect(value.comprehensive.status).toBe('NOT_ASSESSED');
  });
  it('does not pass when a latest run selected only part of the required examples', () => {
    const value = assessment(run({ records: [{ caseId: 'a', status: 'MATCH', reason: null, evidenceVerified: true }] }));
    expect(value.algorithm).toMatchObject({ gate: 'INCOMPLETE', planned: 2, completed: 1, cases: [
      { id: 'a', status: 'MATCH' }, { id: 'b', status: null, evidenceVerified: false },
    ] });
  });
  it.each([
    ['an older catalog', { catalogRevision: 'old' }],
    ['changed frozen specifications', { specsMatch: false }],
    ['missing final environment proof', { finalVerified: false }],
    ['unfinished run', { state: 'RUNNING' }],
    ['missing raw case proof', { records: [{ caseId: 'a', status: 'MATCH', reason: null, evidenceVerified: false }, { caseId: 'b', status: 'MATCH', reason: null, evidenceVerified: true }] }],
  ])('marks %s incomplete', (_label, patch) => expect(assessment(run(patch as Partial<AssessmentRun>)).algorithm.gate).toBe('INCOMPLETE'));
  it.each(['ERROR', 'BLOCKED', 'UNSUPPORTED', 'SKIPPED', 'CANCELLED', 'FLAKY'] as const)('does not count %s as a match', status => {
    const value = assessment(run({ records: [
      { caseId: 'a', status, reason: '未通过', evidenceVerified: true },
      { caseId: 'b', status: 'MATCH', reason: null, evidenceVerified: true },
    ] }));
    expect(value.algorithm.gate).toBe('INCOMPLETE');
    expect(value.algorithm.cases[0]?.status).toBe(status);
  });
  it('distinguishes no registered examples from registered but never executed', () => {
    expect(assessment(null).algorithm).toMatchObject({ gate: 'INCOMPLETE', planned: 2, completed: 0, run: null });
    expect(assessment(null, 'unknown').algorithm).toMatchObject({ gate: 'NOT_REGISTERED', planned: 0, completed: 0 });
  });
});
