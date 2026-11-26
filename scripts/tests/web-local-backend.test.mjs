import assert from 'node:assert/strict';
import { test } from 'node:test';
import { join } from 'node:path';
import { createServiceKeeper, latestRustService, loopbackPort, sameOrigin } from '../../web/scripts/local-backend.mjs';

test('automatic startup uses the most recently built service across the fixed build profiles', () => {
  const workspace = 'horosa-mobile';
  const debug = join(workspace, 'target', 'debug', 'horosa-service.exe');
  const release = join(workspace, 'target', 'release', 'horosa-service.exe');
  const files = new Map([[debug, 100], [release, 200]]);
  const stat = (path) => files.has(path) ? { mtimeMs: files.get(path), isFile: () => true } : undefined;
  assert.equal(latestRustService(workspace, stat), release);
  files.set(debug, 300);
  assert.equal(latestRustService(workspace, stat), debug);
  files.delete(debug);
  assert.equal(latestRustService(workspace, stat), release);
  files.delete(release);
  assert.equal(latestRustService(workspace, stat), undefined);
});

test('an existing ready service is reused and an occupied non-Horosa port is left alone', async () => {
  let health = 'ready';
  const keeper = createServiceKeeper(() => Promise.resolve(health), () => assert.fail('unexpected launch'), { readyFor: 0, retryAfter: 0 });
  assert.equal(await keeper.ensure(), true);
  health = 'invalid';
  assert.equal(await keeper.ensure(), false);
  keeper.close();
});

test('concurrent cold requests share one launch and a later outage can recover', async () => {
  let health = 'absent';
  let starts = 0;
  let stops = 0;
  const keeper = createServiceKeeper(async () => health, () => {
    starts++;
    health = 'ready';
    return { running: () => health === 'ready', stop: () => { stops++; } };
  }, { readyFor: 0, pollEvery: 1 });
  const first = keeper.ensure();
  assert.equal(keeper.ensure(), first);
  assert.deepEqual(await Promise.all([first, keeper.ensure()]), [true, true]);
  health = 'absent';
  assert.equal(await keeper.ensure(), true);
  assert.equal(starts, 2);
  keeper.close();
  assert.equal(stops, 1);
  assert.equal(await keeper.ensure(), false);
});

test('a cold launch failure is bounded and throttled for later requests', async () => {
  let attempts = 0;
  const keeper = createServiceKeeper(async () => 'absent', () => {
    attempts++;
    throw new Error('no binary');
  });
  assert.equal(await keeper.ensure(), false);
  assert.equal(await keeper.ensure(), false);
  assert.equal(attempts, 1);
  keeper.close();
});

test('automatic startup only uses explicit IPv4 loopback targets', () => {
  assert.equal(loopbackPort('http://127.0.0.1:18192'), 18192);
  for (const target of ['http://127.0.0.1:8092/x', 'http://127.0.0.1:0', 'http://127.0.0.1:8092/#x',
    'https://127.0.0.1:8092', 'http://127.0.0.2:8092', 'http://attacker.invalid:8092', 'http://user@127.0.0.1:8092']) {
    assert.equal(loopbackPort(target), null, target);
  }
});

test('loopback Vite can forward its own origin without trusting other sites or ports', () => {
  const headers = { host: '127.0.0.1:5186', origin: 'http://127.0.0.1:5186', 'sec-fetch-site': 'same-origin' };
  assert.equal(sameOrigin(headers, 5186), true);
  assert.equal(sameOrigin({ host: 'localhost:5186' }, 5186), true);
  assert.equal(sameOrigin({ ...headers, origin: 'http://127.0.0.1:5173' }, 5186), false);
  assert.equal(sameOrigin({ ...headers, 'sec-fetch-site': 'cross-site' }, 5186), false);
  assert.equal(sameOrigin({ host: 'attacker.invalid:5186' }, 5186), false);
  assert.equal(sameOrigin({ host: '127.0.0.1:8092' }, 5186), false);
});
