import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { endpointFilePath, writeEndpointAtomic } from '../lib/runtime-endpoints.mjs';
import { createServiceKeeper, forwardLoopbackHttp, isLocalOAuthCallback, latestRustService, localBackendPlugin, loopbackPort, sameOrigin } from '../../web/scripts/local-backend.mjs';

test('Vite preview offers storage discovery only for explicitly configured loopback proxies', async () => {
  const defaultGateway = 'http://127.0.0.1:8091';
  const customGateway = 'http://127.0.0.1:8092';
  const remoteGateway = 'https://gateway.example.test';
  for (const [gateway, env, proxy, expected] of [
    [remoteGateway, { XUANYU_GATEWAY_TARGET: remoteGateway }, remoteGateway, 404],
    [customGateway, { XUANYU_GATEWAY_TARGET: customGateway, XUANYU_API_TARGET: remoteGateway }, remoteGateway, 404],
    [defaultGateway, {}, defaultGateway, 404],
    [defaultGateway, { XUANYU_GATEWAY_TARGET: defaultGateway }, defaultGateway, 200],
    [customGateway, { XUANYU_GATEWAY_TARGET: customGateway }, customGateway, 200],
    [defaultGateway, { XUANYU_API_TARGET: 'http://localhost:8092' }, { target: 'http://localhost:8092' }, 200],
    [defaultGateway, { XUANYU_API_TARGET: 'http://[::1]:8092' }, 'http://[::1]:8092', 200],
    [customGateway, { XUANYU_GATEWAY_TARGET: customGateway }, { target: remoteGateway }, 404],
    [customGateway, { XUANYU_GATEWAY_TARGET: customGateway }, '/api', 404],
  ]) {
    const httpServer = new EventEmitter();
    httpServer.address = () => ({ address: '127.0.0.1', port: 5176 });
    let middleware;
    const plugin = localBackendPlugin('.', { XUANYU_WEB_AUTOSTART: '0', ...env }, { '/api': proxy }, gateway);
    plugin.configurePreviewServer({
      httpServer,
      config: { preview: {} },
      middlewares: { use(handler) { middleware = handler; } },
    });
    await middleware({
      method: 'GET', url: '/__xuanyu/local-backend?storage=1&wait=1', headers: { host: '127.0.0.1:5176' },
    }, {
      writeHead(status) { assert.equal(status, expected, JSON.stringify({ env, proxy })); },
      end(body) {
        assert.deepEqual(JSON.parse(body), expected === 200
          ? { service: 'xuanyu-local-backend', status: 'unmanaged' }
          : { code: 'LOCAL_BACKEND_UNMANAGED' });
      },
    }, () => assert.fail('storage discovery should be handled by Vite'));
    httpServer.emit('close');
  }
});

test('automatic startup uses the most recently built service across the fixed build profiles', () => {
  const workspace = 'xuanyu';
  const debug = join(workspace, 'target', 'debug', 'xuanyu-service.exe');
  const release = join(workspace, 'target', 'release', 'xuanyu-service.exe');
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
  // Explicit forced wake-up bypasses the failure throttle and ready cache to re-probe immediately.
  assert.equal(await keeper.ensure({ force: true }), false);
  assert.equal(attempts, 2);
  keeper.close();
});

test('forced ensure bypasses stale ready cache and relaunches a crashed service', async () => {
  let health = 'ready';
  let starts = 0;
  const keeper = createServiceKeeper(async () => health, () => {
    starts++;
    health = 'ready';
    return { running: () => true, stop: () => {} };
  }, { readyFor: 60000, pollEvery: 1 });
  assert.equal(await keeper.ensure(), true);
  assert.equal(starts, 0);
  health = 'absent';
  // Normal ensure still serves the ready cache window; forced ensure detects the crash and relaunches.
  assert.equal(await keeper.ensure(), true);
  assert.equal(starts, 0);
  assert.equal(await keeper.ensure({ force: true }), true);
  assert.equal(starts, 1);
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

function startHttpTestServer(handler) {
  return new Promise((resolve, reject) => {
    const srv = http.createServer(handler);
    srv.once('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      resolve({
        srv,
        port: addr.port,
        origin: `http://127.0.0.1:${addr.port}`,
        close: () => new Promise(res => srv.close(res)),
      });
    });
  });
}

test('single-backend dynamic discovery routes around drifted port without restarting Vite proxy and streams SSE', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'xuanyu-vite-dyn-'));
  const backend = await startHttpTestServer((req, res) => {
    if (req.url === '/healthz') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ status: 'ok', go: 'go1.25.6', version: '1.0.0' }));
      return;
    }
    if (req.url === '/api/v1/ai/chat/stream') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' });
      res.write('data: {"chunk":1}\n\n');
      res.end('data: [DONE]\n\n');
      return;
    }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true, routedPath: req.url }));
  });

  try {
    writeEndpointAtomic(endpointFilePath(dir, 'xuanyu-cloud'), {
      schema: 1,
      service: 'xuanyu-cloud',
      instanceId: 'inst-dyn-1',
      pid: process.pid,
      workspace: dir,
      preferredPort: 18090,
      port: backend.port,
      origin: backend.origin,
      drifted: true,
    });

    const configuredGateway = 'http://127.0.0.1:18090';
    const fakeServer = await startHttpTestServer(async (req, res) => {
      await middleware(req, res, () => {
        res.writeHead(418, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ bypassedToNext: true, url: req.url }));
      });
    });

    const plugin = localBackendPlugin(dir, { XUANYU_WEB_AUTOSTART: '0' }, { '/api': configuredGateway }, configuredGateway);
    let middleware;
    plugin.configureServer({
      httpServer: fakeServer.srv,
      config: { server: {}, logger: { info() {}, warn() {} } },
      middlewares: { use(fn) { middleware = fn; } },
    });

    try {
      // Non-public /api/v2/* internal admin paths must still bypass cleanly to next().
      const adminRes = await fetch(`${fakeServer.origin}/api/v2/admin/console/users`);
      assert.equal(adminRes.status, 418);
      assert.equal((await adminRes.json()).bypassedToNext, true);

      // Regular /api/v1/* transparently routes to the drifted xuanyu-cloud port!
      const apiRes = await fetch(`${fakeServer.origin}/api/v1/health`);
      assert.equal(apiRes.status, 200);
      assert.deepEqual(await apiRes.json(), { ok: true, routedPath: '/api/v1/health' });

      // SSE chunk streaming passes through without buffering.
      const sseRes = await fetch(`${fakeServer.origin}/api/v1/ai/chat/stream`, { method: 'POST', body: '{}' });
      assert.equal(sseRes.status, 200);
      assert.match(await sseRes.text(), /"chunk":1/);
    } finally {
      await fakeServer.close();
    }
  } finally {
    await backend.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('forwardLoopbackHttp automatically fails over on ECONNREFUSED to newly drifted backend', async () => {
  const newBackend = await startHttpTestServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ recovered: true, url: req.url }));
  });
  const oldBackend = await startHttpTestServer((_req, res) => res.end('old'));
  const deadOrigin = oldBackend.origin;
  await oldBackend.close();

  const proxySrv = await startHttpTestServer(async (req, res) => {
    await forwardLoopbackHttp(req, res, deadOrigin, async () => newBackend.origin);
  });

  try {
    const res = await fetch(`${proxySrv.origin}/api/v1/me`);
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { recovered: true, url: '/api/v1/me' });
  } finally {
    await proxySrv.close();
    await newBackend.close();
  }
});

test('isLocalOAuthCallback allows cross-site GET callback redirects to loopback without weakening other routes', () => {
  assert.equal(
    isLocalOAuthCallback('GET', '/api/v1/auth/oauth/github/callback', {
      host: '127.0.0.1:5173',
      'sec-fetch-site': 'cross-site',
    }, 5173),
    true,
  );
  assert.equal(
    isLocalOAuthCallback('GET', '/api/v1/auth/oauth/linuxdo/callback', {
      host: 'localhost:5173',
      'sec-fetch-site': 'cross-site',
    }, 5173),
    true,
  );
  assert.equal(
    isLocalOAuthCallback('POST', '/api/v1/auth/oauth/github/callback', { host: '127.0.0.1:5173' }, 5173),
    false,
  );
  assert.equal(
    isLocalOAuthCallback('GET', '/api/v1/auth/oauth/github/callback', {
      host: '127.0.0.1:5173',
      origin: 'https://evil.example',
    }, 5173),
    false,
  );
  assert.equal(
    isLocalOAuthCallback('GET', '/api/v1/auth/oauth/github/start', { host: '127.0.0.1:5173' }, 5173),
    false,
  );
});

test('localBackendPlugin preserves Origin on /api/v1/auth/oauth/* and allows cross-site GET callback', async () => {
  const httpServer = new EventEmitter();
  httpServer.address = () => ({ address: '127.0.0.1', port: 5173 });
  let middleware;
  const gateway = 'http://127.0.0.1:8091';
  const plugin = localBackendPlugin('.', { XUANYU_WEB_AUTOSTART: '0' }, { '/api/v1/auth': gateway }, gateway);
  plugin.configureServer({
    httpServer,
    config: { server: {}, logger: { info() {}, warn() {} } },
    middlewares: { use(handler) { middleware = handler; } },
  });

  // 1. POST /api/v1/auth/oauth/github/start preserves Origin header for browser cookie binding
  const startReq = {
    method: 'POST',
    url: '/api/v1/auth/oauth/github/start',
    headers: { host: '127.0.0.1:5173', origin: 'http://127.0.0.1:5173', 'sec-fetch-site': 'same-origin' },
  };
  let startPassed = false;
  await middleware(startReq, { destroyed: false, writeHead() { assert.fail('unexpected direct reply'); }, end() {} }, () => { startPassed = true; });
  assert.equal(startPassed, true);
  assert.equal(startReq.headers.origin, 'http://127.0.0.1:5173');

  // 2. GET /api/v1/auth/oauth/github/callback passes through even when Sec-Fetch-Site is cross-site
  const cbReq = {
    method: 'GET',
    url: '/api/v1/auth/oauth/github/callback?code=abc&state=xyz',
    headers: { host: '127.0.0.1:5173', 'sec-fetch-site': 'cross-site' },
  };
  let cbPassed = false;
  await middleware(cbReq, { destroyed: false, writeHead() { assert.fail('callback should not be 403'); }, end() {} }, () => { cbPassed = true; });
  assert.equal(cbPassed, true);
  httpServer.emit('close');
});

test('createServiceKeeper triggers fallback start when fallbackOnInvalid is enabled', async () => {
  let health = 'invalid';
  let starts = 0;
  const keeper = createServiceKeeper(
    async () => health,
    async () => {
      starts++;
      health = 'ready';
      return { running: () => true, stop() {} };
    },
    { readyFor: 0, retryAfter: 0, pollEvery: 1, fallbackOnInvalid: true },
  );
  assert.equal(await keeper.ensure(), true);
  assert.equal(starts, 1);
  keeper.close();
});
