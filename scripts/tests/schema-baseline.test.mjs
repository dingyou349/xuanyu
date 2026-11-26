import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, rmdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const script = join(root, 'scripts/audit/schema-parity.mjs');
const baseline = join(root, 'backend/cloud-node/migrations/schema-baseline.json');

test('schema check rejects a baseline that disagrees with the current migrations', () => {
  const directory = mkdtempSync(join(tmpdir(), 'horosa-schema-baseline-'));
  const candidate = join(directory, 'baseline.json');
  try {
    const altered = JSON.parse(readFileSync(baseline, 'utf8'));
    altered.tables.accounts.columns.email.nullable = true;
    writeFileSync(candidate, JSON.stringify(altered));
    const result = spawnSync(process.execPath, [script, '--json', '--baseline', candidate], {
      cwd: root, encoding: 'utf8',
    });
    assert.equal(result.status, 1, result.stderr);
    const report = JSON.parse(result.stdout);
    assert.equal(report.ok, false);
    assert.ok(report.errors.some((error) =>
      error.code === 'NULLABILITY_MISMATCH' && error.table === 'accounts' && error.column === 'email'));
  } finally {
    rmSync(candidate, { force: true });
    rmdirSync(directory);
  }
});
