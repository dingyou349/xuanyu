import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'xuanyu-reference-collection-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  execFileSync('git', ['-c', 'init.defaultBranch=master', 'init', '-q'], { cwd: root });
  return {
    root,
    file(path, body = '') {
      const target = join(root, path);
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, body);
    },
  };
}

const suite = (id, include, extra = {}) => ({
  id, owner: id, layer: 'unit', adapter: 'node', profiles: ['base', 'full'], timeoutMs: 5000,
  include, ...extra,
});

test('collects tracked and non-ignored new tests, including Web source tests, and reports an orphan', async (t) => {
  const f = fixture(t);
  f.file('.gitignore', 'scratch/\n');
  f.file('web/tests/panel.test.ts');
  f.file('web/src/utils/calendar.test.ts');
  f.file('scripts/loose/test_orphan.py');
  f.file('scratch/test_ignored.py');
  execFileSync('git', ['add', 'web/tests/panel.test.ts'], { cwd: f.root });
  const { collectManifest } = await import('../reference-test-workflow/manifest.mjs');
  const report = await collectManifest({ root: f.root, manifest: { version: 1, suites: [
    suite('web', ['web/tests/**/*.test.ts', 'web/src/**/*.test.ts'], { adapter: 'vitest' }),
  ] } });
  assert.equal(report.ok, false);
  assert.deepEqual(report.files.map(({ path, suite: owner }) => [path, owner]).sort(), [
    ['web/src/utils/calendar.test.ts', 'web'], ['web/tests/panel.test.ts', 'web'],
  ]);
  assert.ok(report.issues.some(({ code, path }) => code === 'ORPHAN' && path === 'scripts/loose/test_orphan.py'));
  assert.ok(!JSON.stringify(report).includes('scratch/test_ignored.py'));
});

test('rejects overlapping ownership and explicit paths that no longer exist', async (t) => {
  const f = fixture(t);
  f.file('site/scripts/a.test.mjs');
  const { collectManifest } = await import('../reference-test-workflow/manifest.mjs');
  const report = await collectManifest({ root: f.root, manifest: { version: 1, suites: [
    suite('site', ['site/scripts/**/*.test.mjs'], { files: ['site/scripts/missing.test.mjs'] }),
    suite('tools', ['site/scripts/**/*.test.mjs']),
  ] } });
  assert.equal(report.ok, false);
  assert.ok(report.issues.some(({ code, path }) => code === 'OVERLAP' && path === 'site/scripts/a.test.mjs'));
  assert.ok(report.issues.some(({ code, path }) => code === 'STALE_FILE' && path === 'site/scripts/missing.test.mjs'));
});

test('manual ownership requires a reason and does not disguise an unverified test as executed', async (t) => {
  const f = fixture(t);
  f.file('apps/android/src/test/java/ScreenTest.kt');
  const { collectManifest } = await import('../reference-test-workflow/manifest.mjs');
  const invalid = await collectManifest({ root: f.root, manifest: { version: 1, suites: [
    suite('android', [], { adapter: 'manual', files: ['apps/android/src/test/java/ScreenTest.kt'] }),
  ] } });
  assert.equal(invalid.ok, false);
  assert.ok(invalid.issues.some(({ code }) => code === 'MANUAL_REASON_REQUIRED'));

  const valid = await collectManifest({ root: f.root, manifest: { version: 1, suites: [
    suite('android', [], { adapter: 'manual', files: ['apps/android/src/test/java/ScreenTest.kt'], reason: 'Android SDK required' }),
  ] } });
  assert.equal(valid.ok, true);
  assert.deepEqual(valid.files.map(({ path, suite: owner }) => [path, owner]), [
    ['apps/android/src/test/java/ScreenTest.kt', 'android'],
  ]);
  assert.equal(valid.suites[0].status, 'not_run');
});

test('does not accept a path outside the inventory root', async (t) => {
  const f = fixture(t);
  const { collectManifest } = await import('../reference-test-workflow/manifest.mjs');
  const report = await collectManifest({ root: f.root, manifest: { version: 1, suites: [
    suite('escape', [], { files: ['../outside.test.mjs'] }),
  ] } });
  assert.equal(report.ok, false);
  assert.ok(report.issues.some(({ code }) => code === 'UNSAFE_PATH'));
});

test('separates explicitly excluded browser tests into a second real gate', async (t) => {
  const f = fixture(t);
  f.file('web/tests/core.test.ts');
  f.file('web/tests/panel.browser.test.ts');
  const { collectManifest } = await import('../reference-test-workflow/manifest.mjs');
  const report = await collectManifest({ root: f.root, manifest: { version: 1, suites: [
    suite('web', ['web/tests/**/*.test.ts'], { exclude: ['web/tests/**/*.browser.test.ts'], adapter: 'vitest' }),
    suite('browser', ['web/tests/**/*.browser.test.ts'], { adapter: 'vitest' }),
  ] } });
  assert.equal(report.ok, true, JSON.stringify(report.issues));
  assert.deepEqual(report.files.map(({ path, suite: owner }) => [path, owner]).sort(), [
    ['web/tests/core.test.ts', 'web'], ['web/tests/panel.browser.test.ts', 'browser'],
  ]);
});

test('an active required suite with declared test patterns cannot silently collect zero files', async (t) => {
  const f = fixture(t);
  const { collectManifest } = await import('../reference-test-workflow/manifest.mjs');
  const report = await collectManifest({ root: f.root, manifest: { version: 1, suites: [
    suite('empty-required', ['scripts/tests/**/*.test.mjs'], { kind: 'test' }),
  ] } });
  assert.equal(report.ok, false);
  assert.ok(report.issues.some(issue => issue.code === 'EMPTY_REGISTERED_SUITE' && issue.suite === 'empty-required'));
});
