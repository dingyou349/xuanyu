import assert from 'node:assert/strict';
import { mkdtempDisposableSync, readdirSync, realpathSync, writeFileSync } from 'node:fs';
import { once } from 'node:events';
import { createServer } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { BrowserSession } from '../audit/lib/browser-session.mjs';
import { verifyReleasedPort } from '../audit/lib/technique-consumer-browser.mjs';

test('a failed browser launch removes its temporary profile', async (t) => {
  const temp = mkdtempDisposableSync(path.join(realpathSync(os.tmpdir()), 'xuanyu-audit-test-'));
  const originalChrome = process.env.XUANYU_CHROME;
  t.after(() => {
    if (originalChrome === undefined) delete process.env.XUANYU_CHROME;
    else process.env.XUANYU_CHROME = originalChrome;
    assert.equal(realpathSync(temp.path), temp.path);
    temp.remove();
  });

  t.mock.method(os, 'tmpdir', () => temp.path);
  process.env.XUANYU_CHROME = path.join(temp.path, 'missing-chrome.exe');
  writeFileSync(path.join(temp.path, 'report.json'), '{}');

  await assert.rejects(new BrowserSession().open(), { code: 'ENOENT' });
  assert.deepEqual(readdirSync(temp.path), ['report.json']);
});

test('preview cleanup waits for delayed loopback release and rejects an occupied port', async t => {
  const listener = createServer(socket => socket.destroy());
  listener.listen(0, '127.0.0.1');
  await once(listener, 'listening');
  t.after(() => { if (listener.listening) listener.close(); });
  const origin = 'http://127.0.0.1:' + listener.address().port;
  await assert.rejects(verifyReleasedPort(origin, { timeoutMs: 100 }), /still listening/);
  const closed = once(listener, 'close');
  setTimeout(() => listener.close(), 80);
  await verifyReleasedPort(origin, { timeoutMs: 1500 });
  await closed;
});
