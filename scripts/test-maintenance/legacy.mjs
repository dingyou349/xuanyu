import { randomUUID } from 'node:crypto';
import { issueKey } from './ledger.mjs';

// Historical summaries know which files failed, not their exact Vitest case
// identifiers or the code and dependencies that produced the result.
export function legacyEvent(manifest, suite) {
  const patterns = { web: /^web\/tests\/.+\.test\.(?:ts|tsx)$/i,
    cloud: /^backend\/cloud-node\/test\/.+\.test\.ts$/i };
  if (!patterns[suite] || !manifest || typeof manifest.observedAt !== 'string' ||
      !Number.isFinite(Date.parse(manifest.observedAt)) || typeof manifest.source !== 'string' ||
      !manifest.source.trim() || manifest.source.length > 500 || !Array.isArray(manifest.files) ||
      manifest.files.length === 0 || manifest.files.length > 10000) throw new Error('历史清单的范围、时间、来源或文件无效。');
  const seen = new Set();
  const observations = manifest.files.map((entry) => {
    const file = entry?.file;
    if (typeof file !== 'string' || file.includes('\\') || file.split('/').some((part) => !part || part === '.' || part === '..') ||
        !patterns[suite].test(file) || seen.has(file) ||
        (entry.failedCases !== undefined && (!Number.isSafeInteger(entry.failedCases) || entry.failedCases < 0))) {
      throw new Error(`历史清单包含无效或重复文件：${String(file)}`);
    }
    seen.add(file);
    return { id: issueKey(suite, file, '(文件执行)', 'suite'), kind: 'legacy', file, name: '(文件执行)',
      status: 'failed', ambiguous: false, clue: '历史运行失败，待复跑',
      message: `来源：${manifest.source.trim()}${entry.failedCases === undefined ? '' : `；失败用例数 ${entry.failedCases}`}。历史信息不代表当前结果。` };
  });
  return { version: 1, kind: 'run', id: `${Date.now()}-${randomUUID()}`, at: new Date(manifest.observedAt).toISOString(), suite,
    context: { source: 'external', selection: `历史失败文件：${manifest.source.trim()}`, importedAt: new Date().toISOString(),
      exitCode: null, before: null, after: null, reliable: false, granularity: 'file' },
    counts: { total: 0, passed: 0, failed: 0, skipped: 0, todo: 0 }, observations,
    suites: observations.map((item) => ({ file: item.file, status: 'failed', executed: 0 })) };
}

export function hasLegacyImport(events, candidate) {
  const signature = (event) => JSON.stringify([event.suite, event.at, event.context.selection,
    event.observations.map((item) => [item.id, item.message]).sort((a, b) => a[0].localeCompare(b[0]))]);
  const expected = signature(candidate);
  return events.some((event) => event.kind === 'run' && event.context.source === 'external' &&
    event.context.granularity === 'file' && signature(event) === expected);
}
