import assert from 'node:assert/strict';
import { mkdtempDisposableSync, readdirSync, realpathSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { BrowserSession } from '../audit/lib/browser-session.mjs';

test('a failed browser launch removes its temporary profile', async (t) => {
  const temp = mkdtempDisposableSync(path.join(realpathSync(os.tmpdir()), 'horosa-audit-test-'));
  const originalChrome = process.env.HOROSA_CHROME;
  t.after(() => {
    if (originalChrome === undefined) delete process.env.HOROSA_CHROME;
    else process.env.HOROSA_CHROME = originalChrome;
    assert.equal(realpathSync(temp.path), temp.path);
    temp.remove();
  });

  t.mock.method(os, 'tmpdir', () => temp.path);
  process.env.HOROSA_CHROME = path.join(temp.path, 'missing-chrome.exe');
  writeFileSync(path.join(temp.path, 'report.json'), '{}');

  await assert.rejects(new BrowserSession().open(), { code: 'ENOENT' });
  assert.deepEqual(readdirSync(temp.path), ['report.json']);
});
