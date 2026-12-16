import assert from 'node:assert/strict';
import test from 'node:test';
import { hasLegacyImport, legacyEvent } from '../test-maintenance/legacy.mjs';
import { foldEvents, issueKey } from '../test-maintenance/ledger.mjs';

const manifest = {
  observedAt: '2026-11-13T15:38:40.000Z',
  source: '上次完整运行的失败文件清单',
  files: [
    { file: 'web/tests/a.test.ts', failedCases: 3 },
    { file: 'web/tests/b.test.tsx', failedCases: 0 },
  ],
};

test('历史清单只产生文件级待复核，不伪造已执行的用例', () => {
  const event = legacyEvent(manifest, 'web');
  assert.equal(event.at, manifest.observedAt);
  assert.equal(event.context.source, 'external');
  assert.equal(event.context.reliable, false);
  assert.equal(event.counts.total, 0);
  assert.equal(event.observations.length, 2);
  assert.ok(event.observations.every((x) => x.kind === 'legacy' && x.status === 'failed'));
  assert.equal(event.observations[0].id, issueKey('web', 'web/tests/a.test.ts', '(文件执行)', 'suite'));
  assert.equal(foldEvents([event]).length, 2);
});

test('拒绝错误时间、重复、目录穿越和跨测试范围的清单', () => {
  assert.throws(() => legacyEvent({ ...manifest, observedAt: 'unknown' }, 'web'));
  assert.throws(() => legacyEvent({ ...manifest, files: [manifest.files[0], manifest.files[0]] }, 'web'));
  assert.throws(() => legacyEvent({ ...manifest, files: [{ file: 'web/tests/../../outside.test.ts' }] }, 'web'));
  assert.throws(() => legacyEvent({ ...manifest, files: [{ file: 'backend/cloud-go/internal/a_test.go' }] }, 'web'));
  assert.throws(() => legacyEvent({ ...manifest, files: [] }, 'web'));
});

test('历史文件复跑通过后仍需确认原失败用例没有被删除或跳过', () => {
  const old = legacyEvent(manifest, 'web');
  const passed = { version: 1, kind: 'run', id: 'later', at: '2026-11-14T00:00:00.000Z', suite: 'web',
    context: { reliable: true }, counts: {}, observations: [], suites: [{ file: 'web/tests/a.test.ts', status: 'passed', executed: 1 }] };
  const issue = foldEvents([passed, old]).find((x) => x.file === 'web/tests/a.test.ts');
  assert.equal(issue.state, 'open');
  assert.equal(issue.candidatePassRun, 'later');
  const review = { version: 1, kind: 'review', id: 'reviewed', at: '2026-11-14T00:00:01.000Z', issueId: issue.id,
    category: 'verified', evidence: '已核对历史失败用例仍被覆盖', passRun: 'later' };
  assert.equal(foldEvents([passed, old, review]).find((x) => x.file === 'web/tests/a.test.ts').state, 'resolved');
  const laterFailure = { ...passed, id: 'later-failure', at: '2026-11-14T00:00:02.000Z', context: { reliable: false },
    suites: [{ file: 'web/tests/a.test.ts', status: 'failed', executed: 1 }] };
  assert.equal(foldEvents([passed, old, review, laterFailure]).find((x) => x.file === 'web/tests/a.test.ts').state, 'open');
});

test('含跳过用例的文件和复跑失败不产生可确认的历史通过', () => {
  const old = legacyEvent(manifest, 'web');
  const file = 'web/tests/a.test.ts';
  const run = { version: 1, kind: 'run', id: 'later', at: '2026-11-14T00:00:00.000Z', suite: 'web',
    context: { reliable: true }, counts: {}, suites: [{ file, status: 'passed', executed: 1 }],
    observations: [{ id: 'b'.repeat(24), kind: 'case', file, name: 'skipped', status: 'skipped' }] };
  assert.equal(foldEvents([old, run]).find((x) => x.file === file && x.kind === 'legacy').candidatePassRun, null);
  const good = { ...run, observations: [] };
  const failed = { ...run, id: 'failure', at: '2026-11-14T00:00:01.000Z', context: { reliable: false }, suites: [],
    observations: [{ id: issueKey('web', file, '(文件执行)', 'suite'), kind: 'suite', file, name: '(文件执行)', status: 'failed' }] };
  assert.equal(foldEvents([old, good, failed]).find((x) => x.file === file && x.kind === 'legacy').candidatePassRun, null);
});

test('仅供提示的通过不会撤销手动复跑证据，后续文件失败会撤销', () => {
  const file = manifest.files[0].file;
  const old = legacyEvent(manifest, 'web');
  const passed = { version: 1, kind: 'run', id: 'manual-pass', at: '2026-11-14T00:00:00.000Z', suite: 'web',
    context: { reliable: true }, counts: {}, observations: [], suites: [{ file, status: 'passed', executed: 1 }] };
  const advisory = { ...passed, id: 'hook-pass', at: '2026-11-14T00:01:00.000Z', context: { source: 'hook', completed: true, reliable: false } };
  const issue = foldEvents([old, passed, advisory]).find(issue => issue.file === file);
  assert.equal(issue.state, 'open');
  assert.equal(issue.candidatePassRun, passed.id);
  const failure = { ...advisory, id: 'hook-fail', at: '2026-11-14T00:02:00.000Z', context: { ...advisory.context, completed: false },
    suites: [{ file, status: 'failed', executed: 1 }] };
  assert.equal(foldEvents([old, passed, advisory, failure]).find(issue => issue.file === file).candidatePassRun, null);
});

test('已写入的旧版文件级事件也不能直接因文件通过而自动关闭', () => {
  const old = legacyEvent(manifest, 'web');
  old.observations.forEach((item) => { item.kind = 'suite'; });
  const passed = { version: 1, kind: 'run', id: 'later', at: '2026-11-14T00:00:00.000Z', suite: 'web',
    context: { reliable: true }, counts: {}, observations: [], suites: [{ file: 'web/tests/a.test.ts', status: 'passed', executed: 1 }] };
  const issue = foldEvents([old, passed]).find((x) => x.file === 'web/tests/a.test.ts');
  assert.equal(issue.kind, 'legacy');
  assert.equal(issue.state, 'open');
  assert.equal(issue.candidatePassRun, 'later');
});

test('相同来源、时间和文件的历史清单只导入一次', () => {
  const prior = legacyEvent(manifest, 'web');
  const reordered = legacyEvent({ ...manifest, files: [...manifest.files].reverse() }, 'web');
  assert.equal(hasLegacyImport([prior], reordered), true);
  const changed = legacyEvent({ ...manifest, files: manifest.files.slice(0, 1) }, 'web');
  assert.equal(hasLegacyImport([prior], changed), false);
});

test('合并分段的可信结果可供明确复核，事件保留迁移依据并继续要求真实通过', () => {
  const old = legacyEvent(manifest, 'web');
  const file = 'web/tests/merged.test.ts';
  const run = { version: 1, kind: 'run', id: 'merged-pass', at: '2026-11-15T00:00:00.000Z', suite: 'web',
    context: { reliable: true, after: 'hash' }, counts: {}, suites: [{ file, status: 'passed', executed: 1 }],
    observations: [{ id: issueKey('web', file, 'old regression'), kind: 'case', file, name: 'old regression', status: 'passed' }] };
  const issue = foldEvents([old, run]).find(x => x.file === manifest.files[0].file);
  assert.equal(issue.state, 'open');
  const review = { version: 1, kind: 'review', id: 'migration-review', at: '2026-11-15T00:00:01.000Z', issueId: issue.id,
    category: 'verified', evidence: '已核对原断言、用例名与迁移分段全部覆盖', passRun: run.id,
    migration: { from: issue.file, target: file, prefix: 'old ' } };
  assert.equal(foldEvents([old, run, review]).find(x => x.id === issue.id).state, 'resolved');
  for (const changed of [
    { context: { reliable: false, after: 'hash' } },
    { observations: [{ ...run.observations[0], status: 'skipped' }] },
    { observations: [{ ...run.observations[0], name: 'another regression' }] },
  ]) assert.notEqual(foldEvents([old, { ...run, ...changed }, review]).find(x => x.id === issue.id).state, 'resolved');
  assert.throws(() => foldEvents([old, run, { ...review, migration: { ...review.migration, target: '../outside.test.ts' } }]), /复核/);
});
