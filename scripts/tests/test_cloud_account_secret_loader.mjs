import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { loadSecretFiles } from '../../deploy/cloud-account/secret-files.mjs';

test('loads a protected file into the supplied process environment', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'horosa-secret-test-'));
  try {
    const path = join(directory, 'secret');
    await writeFile(path, 'synthetic-secret\n');
    const environment = {};
    loadSecretFiles([['TEST_SECRET', path]], environment);
    assert.equal(environment.TEST_SECRET, 'synthetic-secret');
    await writeFile(path, 'first\nsecond\n');
    assert.throws(() => loadSecretFiles([['TEST_SECRET', path]], environment), /Invalid secret file/);
    await writeFile(path, '');
    assert.throws(() => loadSecretFiles([['TEST_SECRET', path]], environment), /Invalid secret file/);
  } finally {
    await rm(directory, { recursive: true });
  }
});
