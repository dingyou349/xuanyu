export type CaseStatus = 'MATCH' | 'MISMATCH' | 'ERROR' | 'BLOCKED' | 'UNSUPPORTED' | 'SKIPPED' | 'CANCELLED' | 'FLAKY';
export type Gate = 'PASS' | 'FAIL' | 'INCOMPLETE';

export function calculateGate(planned: number, results: readonly { status: CaseStatus; evidenceComplete: boolean }[]): Gate {
  if (!Number.isInteger(planned) || planned <= 0 || results.length !== planned || results.some(result => !result.evidenceComplete)) return 'INCOMPLETE';
  if (results.some(result => result.status === 'MISMATCH')) return 'FAIL';
  if (results.some(result => result.status !== 'MATCH')) return 'INCOMPLETE';
  return 'PASS';
}
