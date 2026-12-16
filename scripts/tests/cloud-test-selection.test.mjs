import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { collectManifest } from '../reference-test-workflow/manifest.mjs';
import { inventory, planChanges } from '../test-maintenance/discovery.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const cloudDir = join(root, 'backend/cloud-go');

test('cloud suite discovers Go tests under backend/cloud-go and omits retired cloud-node', async () => {
  const manifest = JSON.parse(readFileSync(join(root, 'scripts/reference-test-workflow/manifest.json'), 'utf8'));
  const collected = await collectManifest({ root, manifest });
  const cloudFiles = collected.files.filter((item) => item.suite === 'cloud-unit').map((item) => item.path);
  assert.ok(cloudFiles.length > 0, 'expected Go tests collected for cloud-unit');
  assert.ok(cloudFiles.every((file) => /^backend\/cloud-go\/.+_test\.go$/i.test(file)));
  assert.ok(!collected.issues.some((issue) => issue.suite === 'cloud-unit' && issue.code === 'EMPTY_REGISTERED_SUITE'));

  const goFiles = inventory(root, ['backend/cloud-go/cmd/xuanyu-cloud/main_test.go', 'backend/cloud-go/internal/oauth/pg_store_test.go']);
  assert.equal(goFiles.items.length, 2);
  assert.ok(goFiles.items.every((item) => item.suite === 'cloud' && item.excluded === null));

  const plan = planChanges([{ path: 'backend/cloud-go/internal/api/router.go', status: 'M' }]);
  assert.equal(plan.cloud.mode, 'full');

  const listResult = spawnSync(process.platform === 'win32' ? 'go.exe' : 'go', ['-C', cloudDir, 'test', '-list', '.', './internal/api'], {
    cwd: root,
    encoding: 'utf8',
    timeout: 30000,
  });
  assert.equal(listResult.status, 0, listResult.stderr);
  assert.match(listResult.stdout, /^Test/m);
});
