import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import {
  discoverHealthyEndpoint,
  endpointFilePath,
  findAvailablePort,
  isLoopbackPortFree,
  isPlainLoopbackHttpOrigin,
  probeServiceHealth,
  readValidEndpoint,
  removeEndpointIfOwned,
  resolveOrAllocateEndpoint,
  validateEndpointRecord,
  writeEndpointAtomic,
} from '../lib/runtime-endpoints.mjs';

function listenJson(handler) {
  return new Promise((resolve, reject) => {
    const server = http.createServer(handler);
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({
        server,
        port: addr.port,
        origin: `http://127.0.0.1:${addr.port}`,
        close: () => new Promise(res => server.close(res)),
      });
    });
  });
}

test('validateEndpointRecord rejects non-loopback, remote hosts, mismatched workspace/port, and credentials', () => {
  const ws = path.join(tmpdir(), 'xuanyu-ws-check');
  const valid = {
    schema: 1,
    service: 'xuanyu-cloud',
    instanceId: 'abc-123',
    pid: process.pid,
    workspace: ws,
    preferredPort: 18090,
    port: 18091,
    origin: 'http://127.0.0.1:18091',
    drifted: true,
  };
  assert.equal(validateEndpointRecord(valid, { service: 'xuanyu-cloud', workspace: ws }), true);
  assert.equal(isPlainLoopbackHttpOrigin('http://127.0.0.1:18091'), true);
  assert.equal(isPlainLoopbackHttpOrigin('http://[::1]:18091'), true);

  for (const badOrigin of [
    'https://127.0.0.1:18091',
    'http://example.com:18091',
    'http://127.0.0.1.evil.test:18091',
    'http://user:pass@127.0.0.1:18091',
    'http://127.0.0.1:18091/api',
    'http://127.0.0.1:18091?x=1',
  ]) {
    assert.equal(isPlainLoopbackHttpOrigin(badOrigin), false, badOrigin);
    assert.equal(validateEndpointRecord({ ...valid, origin: badOrigin }, { service: 'xuanyu-cloud', workspace: ws }), false);
  }
  assert.equal(validateEndpointRecord({ ...valid, port: 9999 }, { service: 'xuanyu-cloud', workspace: ws }), false);
  assert.equal(validateEndpointRecord({ ...valid, workspace: path.join(tmpdir(), 'other-ws') }, { service: 'xuanyu-cloud', workspace: ws }), false);
  assert.equal(validateEndpointRecord({ ...valid, service: 'rust' }, { service: 'xuanyu-cloud', workspace: ws }), false);
});

test('writeEndpointAtomic, readValidEndpoint, and removeEndpointIfOwned enforce ownership and dead-PID filtering', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'xuanyu-ep-'));
  try {
    const file = endpointFilePath(dir, 'xuanyu-cloud');
    const record = {
      schema: 1,
      service: 'xuanyu-cloud',
      instanceId: 'inst-live',
      pid: process.pid,
      workspace: dir,
      preferredPort: 18090,
      port: 18095,
      origin: 'http://127.0.0.1:18095',
      drifted: true,
    };
    writeEndpointAtomic(file, record);
    assert.deepEqual(readValidEndpoint(file, { service: 'xuanyu-cloud', workspace: dir }), record);

    // Dead PID is rejected when checkPid=true.
    writeEndpointAtomic(file, { ...record, pid: 99999999 });
    assert.equal(readValidEndpoint(file, { service: 'xuanyu-cloud', workspace: dir }), null);

    // Wrong owner cannot delete the manifest.
    writeEndpointAtomic(file, record);
    assert.equal(removeEndpointIfOwned(file, { instanceId: 'wrong-id', pid: process.pid }), false);
    assert.equal(JSON.parse(readFileSync(file, 'utf8')).instanceId, 'inst-live');
    assert.equal(removeEndpointIfOwned(file, { instanceId: 'inst-live', pid: process.pid }), true);
    assert.equal(readValidEndpoint(file, { service: 'xuanyu-cloud', workspace: dir }), null);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('findAvailablePort skips foreign occupied ports and falls back safely', async () => {
  const blocker = await listenJson((_req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/plain' });
    res.end('third-party-app');
  });
  try {
    assert.equal(await isLoopbackPortFree(blocker.port), false);
    assert.equal(await findAvailablePort(blocker.port, { fallback: false }), null);

    const nextPort = await findAvailablePort(blocker.port, { fallback: true, range: 5, allowEphemeral: true });
    assert.ok(nextPort && nextPort !== blocker.port);
    assert.equal(await isLoopbackPortFree(nextPort), true);

    // Force range exhaustion to exercise :0 ephemeral fallback (range=0 -> ephemeral).
    const ephPort = await findAvailablePort(blocker.port, { fallback: true, range: 0, allowEphemeral: true });
    assert.ok(ephPort && ephPort !== blocker.port);
  } finally {
    await blocker.close();
  }
});

test('probeServiceHealth, discoverHealthyEndpoint, and resolveOrAllocateEndpoint distinguish foreign apps vs healthy instances', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'xuanyu-disc-'));
  const foreign = await listenJson((_req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end('<html>Foreign Dev App</html>');
  });
  const healthyGo = await listenJson((req, res) => {
    if (req.url === '/api/v1/health' && req.headers.host === 'api.xuanyu.app' && req.headers['cf-connecting-ip'] === '127.0.0.1') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ status: 'UP', apiVersion: 'v1' }));
      return;
    }
    if (req.url === '/healthz') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ status: 'ok', go: 'go1.25.6', version: '1.0.0' }));
      return;
    }
    res.writeHead(404).end();
  });

  try {
    assert.equal(await probeServiceHealth('xuanyu-cloud', foreign.origin), 'invalid');
    assert.equal(await probeServiceHealth('xuanyu-cloud', healthyGo.origin), 'ready');

    // Foreign holds preferred port, while healthyGo lives on drifted manifest port -> discovered cleanly!
    writeEndpointAtomic(endpointFilePath(dir, 'xuanyu-cloud'), {
      schema: 1,
      service: 'xuanyu-cloud',
      instanceId: 'go-drifted',
      pid: process.pid,
      workspace: dir,
      preferredPort: foreign.port,
      port: healthyGo.port,
      origin: healthyGo.origin,
      drifted: true,
    });

    const discovered = await discoverHealthyEndpoint(dir, 'xuanyu-cloud', foreign.origin);
    assert.equal(discovered?.origin, healthyGo.origin);
    assert.equal(discovered?.drifted, true);

    // Without manifest, foreign port causes launch on free fallback port (never touching foreign app).
    const allocated = await resolveOrAllocateEndpoint(dir, 'rust', foreign.port, { fallback: true, range: 5 });
    assert.equal(allocated.action, 'launch');
    assert.ok(allocated.port !== foreign.port);
    assert.equal(allocated.drifted, true);

    // Existing healthy xuanyu-cloud on its own port is reused cleanly when replace=false.
    const reused = await resolveOrAllocateEndpoint(dir, 'xuanyu-cloud', healthyGo.port, { replace: false });
    assert.equal(reused.action, 'reuse');
    assert.equal(reused.origin, healthyGo.origin);
  } finally {
    await foreign.close();
    await healthyGo.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
