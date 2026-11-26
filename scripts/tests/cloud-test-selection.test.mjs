import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const cloud = join(root, 'backend/cloud-node');
const vitest = join(cloud, 'node_modules/vitest/vitest.mjs');

function list(integration) {
  const env = { ...process.env };
  delete env.HOROSA_TEST_PG_URL;
  if (integration) env.HOROSA_RUN_PG_TESTS = '1';
  else delete env.HOROSA_RUN_PG_TESTS;
  const result = spawnSync(process.execPath, [vitest, 'list', '--filesOnly'], { cwd: cloud, env, encoding: 'utf8', timeout: 30000 });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.replaceAll('\\', '/');
}

test('normal cloud tests omit destructive PostgreSQL integration fixtures unless explicitly enabled', () => {
  const normal = list(false);
  assert.match(normal, /test\/schema-migrations\.test\.ts/);
  assert.doesNotMatch(normal, /\.integration\.test\.ts/);
  assert.match(list(true), /test\/ai-user-models-pg\.integration\.test\.ts/);
});
