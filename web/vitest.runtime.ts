import { availableParallelism, totalmem } from 'node:os';

/** Keep UI workers bounded; callers can still override Vitest --maxWorkers. */
export function testWorkerBudget({ cpus = availableParallelism(), memoryBytes = totalmem() } = {}): number {
  return Math.max(1, Math.min(12, Math.floor(cpus * 0.75), cpus - 2, Math.floor(memoryBytes / (2 * 1024 ** 3))));
}
