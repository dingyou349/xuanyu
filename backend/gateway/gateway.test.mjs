import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import zlib from 'node:zlib';
import { once } from 'node:events';
import { createGateway, loadGatewayConfig } from './gateway.mjs';
import { readFileSync } from 'node:fs';

test('the HTTP gateway depends on the same public v2 route policy as Vite and Cloud Node', () => {
  const source = readFileSync(new URL('./gateway.mjs', import.meta.url), 'utf8');
  assert.ok(source.includes("import { publicCloudV2Route } from '../../shared/api/public-cloud-v2.mjs'"));
  assert.match(source, /publicCloudV2Route\(routeMethod, path\)/);
});

test('the skill pilot routes only its two explicit operations and reports missing configuration', async () => {
  const upstream = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', chunk => chunks.push(chunk));
    req.on('end', () => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify({ path: req.url, body: Buffer.concat(chunks).toString() })); });
  });
  const skillOrigin = await listen(upstream);
  const enabled = await listen(createGateway({ skillOrigin }));
  const disabled = await listen(createGateway({ rustOrigin: skillOrigin }));
  assert.equal((await request(disabled, '/api/v1/techniques/run', { method: 'POST', body: '{}' })).status, 503);
  const response = await request(enabled, '/api/v1/techniques/run', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"technique":"bazi"}' });
  assert.equal(response.status, 200);
  assert.equal(JSON.parse(response.body).body, '{"technique":"bazi"}');
  assert.equal((await request(enabled, '/api/v1/techniques/catalog')).status, 200);
  assert.equal((await request(enabled, '/api/v1/techniques/memory')).status, 404);
  assert.equal((await request(enabled, '/api/v1/techniques/run')).status, 405);
  assert.equal(loadGatewayConfig({ XUANYU_GATEWAY_SKILL_ORIGIN: skillOrigin }).skillOrigin, skillOrigin);
});

const gatewayPort = Number(process.env.XUANYU_GATEWAY_TEST_PORT || 0);
const ownedServers = new Set();

async function listen(server, port = 0) {
  ownedServers.add(server);
  server.listen(port, '127.0.0.1');
  await once(server, 'listening');
  if (process.env.XUANYU_PROXY_PORT_TRACE === '1') console.log('PROXY_TEST_LISTEN pid=' + process.pid + ' port=' + server.address().port);
  return `http://127.0.0.1:${server.address().port}`;
}

async function close(server) {
  if (!server || !ownedServers.has(server)) return;
  const closedPort = server.address()?.port;
  ownedServers.delete(server);
  server.closeAllConnections();
  if (server.listening) await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  if (process.env.XUANYU_PROXY_PORT_TRACE === '1') console.log('PROXY_TEST_RELEASED pid=' + process.pid + ' port=' + closedPort);
}

after(async () => {
  await Promise.all([...ownedServers].map(close));
});

function request(origin, path, { method = 'GET', headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request(origin, { path, method, headers, agent: false }, res => {
      const chunks = [];
      res.on('data', chunk => chunks.push(chunk));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks).toString() }));
      res.on('error', reject);
    });
    req.on('error', reject);
    req.end(body);
  });
}

async function fixture(cloudHandler) {
  const seen = [];
  function echo(service) {
    return (req, res) => {
      const chunks = [];
      req.on('data', chunk => chunks.push(chunk));
      req.on('end', () => {
        const item = { service, method: req.method, path: req.url, authorization: req.headers.authorization,
          cookie: req.headers.cookie, origin: req.headers.origin, modelTransport: req.headers['x-xuanyu-model-transport'], body: Buffer.concat(chunks).toString() };
        seen.push(item);
        res.writeHead(200, { 'Content-Type': 'application/json', 'X-Upstream': service });
        res.end(JSON.stringify(item));
      });
    };
  }
  const rust = http.createServer(echo('rust'));
  const cloud = http.createServer(cloudHandler ?? echo('cloud'));
  const predict = http.createServer(echo('predict'));
  const rustOrigin = await listen(rust);
  const cloudOrigin = await listen(cloud);
  const predictOrigin = await listen(predict);
  const gateway = createGateway({ rustOrigin, cloudOrigin, predictOrigin, allowedOrigins: ['http://127.0.0.1:5173'] });
  const origin = await listen(gateway, gatewayPort);
  return { origin, gateway, rust, cloud, predict, seen, cleanup: async () => Promise.all([close(gateway), close(rust), close(cloud), close(predict)]) };
}

test('routes calculation and local storage to Rust, account resources to Node, preserving requests', async t => {
  const f = await fixture(); t.after(f.cleanup);
  const cloud = await request(f.origin, '/api/v1/charts/summaries?kind=abc', {
    headers: { Authorization: 'Bearer example', Cookie: 'private=example', Origin: 'http://127.0.0.1:5173' },
  });
  const summary = JSON.parse(cloud.body);
  assert.deepEqual([summary.service, summary.path, summary.authorization], ['cloud', '/api/v1/charts/summaries?kind=abc', 'Bearer example']);
  assert.equal(summary.cookie, undefined);
  assert.equal(summary.origin, undefined);
  assert.equal(cloud.headers['access-control-allow-origin'], 'http://127.0.0.1:5173');
  assert.match(cloud.headers['access-control-expose-headers'] ?? '', /x-xuanyu-api-version/i);

  const expected = [
    ['/api/v1/charts/calculate', 'rust'], ['/api/v1/predict/native', 'rust'], ['/api/v1/archives', 'rust'],
    ['/api/v1/profiles/compare-and-swap', 'rust'],
    ['/api/v1/auth/login', 'cloud'], ['/api/v1/me', 'cloud'], ['/api/v1/ai/chat/stream', 'cloud'],
    ['/api/v1/orders/123', 'cloud'], ['/api/v1/products', 'cloud'], ['/api/v1/admin/users', 'cloud'],
  ];
  for (const [path, service] of expected) {
    const result = await request(f.origin, path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"sample":1}' });
    const item = JSON.parse(result.body);
    assert.equal(item.service, service, path);
    assert.equal(item.path, path);
    assert.equal(item.body, '{"sample":1}');
  }
  for (const path of ['/api/v1/charts', '/api/v1/charts/123']) {
    const result = await request(f.origin, path);
    assert.equal(JSON.parse(result.body).service, 'cloud', path);
  }
  const legacy = await request(f.origin, '/predict/dice?kind=legacy', { method: 'POST', body: '{"sample":1}' });
  assert.deepEqual(JSON.parse(legacy.body), { service: 'predict', method: 'POST', path: '/predict/dice?kind=legacy', body: '{"sample":1}' });
});

test('sends authenticated cloud archive mutations to the account service only', async t => {
  const f = await fixture(); t.after(f.cleanup);
  for (const [method, path] of [['POST', '/api/v1/charts'], ['PATCH', '/api/v1/charts/123'], ['DELETE', '/api/v1/charts/123']]) {
    const result = await request(f.origin, path, { method,
      headers: { Authorization: 'Bearer fixture', ...(method === 'DELETE' ? {} : { 'Content-Type': 'application/json' }) },
      ...(method === 'DELETE' ? {} : { body: '{}' }) });
    assert.equal(result.status, 200, `${method} ${path}`);
    assert.equal(JSON.parse(result.body).service, 'cloud');
    assert.equal(JSON.parse(result.body).authorization, 'Bearer fixture');
  }
  assert.equal(f.seen.length, 3);
});

test('preserves a cloud storage refusal without writing to Rust', async t => {
  const f = await fixture((req, res) => {
    req.resume();
    res.writeHead(503, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ code: 'CLOUD_CHART_STORAGE_UNAVAILABLE' }));
  });
  t.after(f.cleanup);
  const result = await request(f.origin, '/api/v1/charts', { method: 'POST', body: '{}' });
  assert.equal(result.status, 503);
  assert.equal(JSON.parse(result.body).code, 'CLOUD_CHART_STORAGE_UNAVAILABLE');
  assert.equal(f.seen.length, 0);
});

test('CORS and local-host restrictions reject untrusted browser requests before forwarding', async t => {
  const f = await fixture(); t.after(f.cleanup);
  const preflight = await request(f.origin, '/api/v1/profiles', { method: 'OPTIONS', headers: {
    Origin: 'http://127.0.0.1:5173', 'Access-Control-Request-Method': 'PUT', 'Access-Control-Request-Headers': 'authorization, content-type',
  }});
  assert.equal(preflight.status, 204);
  assert.match(preflight.headers['access-control-allow-methods'], /PUT/);
  assert.match(preflight.headers['access-control-allow-headers'], /authorization/i);
  assert.equal(preflight.headers['access-control-allow-origin'], 'http://127.0.0.1:5173');
  const denied = await request(f.origin, '/api/v1/archives', { method: 'POST', headers: { Origin: 'http://evil.example' }, body: '{}' });
  assert.equal(denied.status, 403);
  assert.equal(denied.headers['access-control-allow-origin'], undefined);
  const rebinding = await request(f.origin, '/api/v1/archives', { headers: { Host: 'evil.example:8092' } });
  assert.equal(rebinding.status, 403);
  const badPath = await request(f.origin, '/api/v1/%2e%2e/ai');
  assert.equal(badPath.status, 400);
  assert.equal(f.seen.length, 0);
});

test('allows the local model transport preflight and exposes its not-sent marker', async t => {
  const f = await fixture(); t.after(f.cleanup);
  const preflight = await request(f.origin, '/api/v1/model-transport', { method: 'OPTIONS', headers: {
    Origin: 'http://127.0.0.1:5173', 'Access-Control-Request-Method': 'POST',
    'Access-Control-Request-Headers': 'content-type,x-xuanyu-model-transport',
  }});
  assert.equal(preflight.status, 204);
  assert.match(preflight.headers['access-control-allow-headers'], /x-xuanyu-model-transport/i);
  assert.match(preflight.headers['access-control-expose-headers'], /x-xuanyu-transport-not-sent/i);
  const forwarded = await request(f.origin, '/api/v1/model-transport', { method: 'POST', headers: {
    Origin: 'http://127.0.0.1:5173', 'Content-Type': 'application/json', 'X-Xuanyu-Model-Transport': '1',
  }, body: '{}' });
  assert.equal(forwarded.status, 200);
  assert.equal(f.seen[0].service, 'rust');
  assert.equal(f.seen[0].origin, 'http://127.0.0.1:5173');
  assert.equal(f.seen[0].modelTransport, '1');
});

test('streams AI chunks immediately and cancels upstream when the client disconnects', { timeout: 5000 }, async t => {
  let downstreamClosed;
  const closed = new Promise(resolve => { downstreamClosed = resolve; });
  const f = await fixture((req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' });
    res.write('data: first\n\n');
    res.on('close', () => downstreamClosed());
  });
  t.after(f.cleanup);
  const req = http.get(`${f.origin}/api/v1/ai/chat/stream`, { agent: false });
  const [res] = await once(req, 'response');
  assert.equal(res.headers['content-type'], 'text/event-stream');
  const [first] = await once(res, 'data');
  assert.equal(first.toString(), 'data: first\n\n');
  res.destroy();
  await closed;
});

test('reports component health and returns a bounded generic error when an upstream is offline', async t => {
  const f = await fixture(); t.after(f.cleanup);
  const ready = await request(f.origin, '/health/ready');
  assert.equal(ready.status, 200);
  assert.deepEqual(JSON.parse(ready.body), { status: 'UP', services: { rust: 'up', cloud: 'up' } });
  await close(f.cloud);
  const unavailable = await request(f.origin, '/api/v1/ai/status');
  assert.equal(unavailable.status, 502);
  assert.equal(JSON.parse(unavailable.body).code, 'BACKEND_UNAVAILABLE');
  assert.doesNotMatch(unavailable.body, /127\.0\.0\.1|Bearer|password/i);
  const notReady = await request(f.origin, '/health/ready');
  assert.equal(notReady.status, 503);
  assert.deepEqual(JSON.parse(notReady.body), { status: 'DOWN', services: { rust: 'up', cloud: 'down' } });
});

test('configuration refuses non-loopback targets and wildcard, null, or remote origins', () => {
  assert.throws(() => loadGatewayConfig({ XUANYU_GATEWAY_RUST_ORIGIN: 'http://example.com:8090' }), /loopback/i);
  assert.throws(() => loadGatewayConfig({ XUANYU_GATEWAY_PREDICT_ORIGIN: 'http://example.com:19089' }), /loopback/i);
  for (const raw of ['*', 'null', 'http://example.com', 'http://localhost:5173/path']) {
    assert.throws(() => loadGatewayConfig({ XUANYU_GATEWAY_ALLOWED_ORIGINS: raw }), /origin/i, raw);
  }
  assert.throws(() => loadGatewayConfig({ XUANYU_GATEWAY_PORT: '99999' }), /port/i);
});

test('forwards only registered public v2 operations to cloud with their method, query and body intact', async t => {
  const f = await fixture(); t.after(f.cleanup);
  const routes = [
    ['GET', '/api/v2/products?cursor=a%2Bb&limit=5'],
    ['GET', '/api/v2/orders'],
    ['GET', '/api/v2/orders/order_1-2?fresh=1'],
    ['GET', '/api/v2/orders/' + 'a'.repeat(128)],
    ['GET', '/api/v2/me/ai-benefits'],
    ['GET', '/api/v2/me/ai-usage?from=2026-11-01'],
    ['GET', '/api/v2/ai/models'],
    ['GET', '/api/v2/ai/mode'],
    ['POST', '/api/v2/orders'],
    ['POST', '/api/v2/orders/order_1-2/pay'],
    ['POST', '/api/v2/orders/order_1-2/sync'],
    ['POST', '/api/v2/ai/consent'],
    ['POST', '/api/v2/ai/agent/plan'],
    ['POST', '/api/v2/ai/agent/turn'],
  ];
  for (const [method, path] of routes) {
    const body = method === 'POST' ? '{"idempotencyKey":"synthetic-key"}' : undefined;
    const result = await request(f.origin, path, { method, body, headers: {
      Authorization: 'Bearer synthetic', Cookie: 'private=synthetic', Origin: 'http://127.0.0.1:5173',
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    }});
    assert.equal(result.status, 200, method + ' ' + path);
    const item = JSON.parse(result.body);
    assert.equal(item.service, 'cloud', method + ' ' + path);
    assert.equal(item.method, method);
    assert.equal(item.path, path);
    assert.equal(item.authorization, 'Bearer synthetic');
    assert.equal(item.cookie, undefined);
    assert.equal(item.origin, undefined);
    assert.equal(item.body, body ?? '');
    assert.equal(result.headers['access-control-allow-origin'], 'http://127.0.0.1:5173');
  }
  assert.equal(f.seen.length, routes.length);
});

test('preflights registered v2 operations but rejects unknown paths and methods without forwarding', async t => {
  const f = await fixture(); t.after(f.cleanup);
  const preflight = (path, method, requestedHeaders = 'authorization, content-type') => request(f.origin, path, {
    method: 'OPTIONS', headers: { Origin: 'http://127.0.0.1:5173', 'Access-Control-Request-Method': method,
      'Access-Control-Request-Headers': requestedHeaders },
  });
  for (const [path, method] of [['/api/v2/orders', 'POST'], ['/api/v2/ai/models?limit=1', 'GET']]) {
    const result = await preflight(path, method);
    assert.equal(result.status, 204, method + ' ' + path);
    assert.equal(result.headers['access-control-allow-origin'], 'http://127.0.0.1:5173');
    assert.match(result.headers['access-control-allow-methods'] ?? '', new RegExp(method));
    assert.match(result.headers['access-control-allow-headers'] ?? '', /authorization/i);
    assert.match(result.headers['access-control-allow-headers'] ?? '', /content-type/i);
  }
  assert.equal((await preflight('/api/v2/orders', 'POST', 'x-unknown')).status, 403);

  const denied = [
    ['GET', '/api/v2'], ['GET', '/api/v2/admin/users'], ['GET', '/api/v2/ai/chat/stream'],
    ['GET', '/api/v2/products/extra'], ['GET', '/api/v2/orders/id/pay'],
    ['GET', '/api/v2/orders/' + 'a'.repeat(129)], ['POST', '/api/v2/ai/models'],
    ['PUT', '/api/v2/orders'], ['DELETE', '/api/v2/orders/id'], ['HEAD', '/api/v2/products'],
  ];
  for (const [method, path] of denied) {
    assert.equal((await request(f.origin, path, { method })).status, 404, method + ' ' + path);
    assert.equal((await preflight(path, method)).status, 404, 'preflight ' + method + ' ' + path);
  }
  for (const path of ['/api/v2/orders/%2e%2e', '/api/v2/orders/id%2fpay', '/api/v2//products']) {
    assert.equal((await request(f.origin, path)).status, 400, path);
  }
  assert.equal((await request(f.origin, '/api/v2/products', { headers: { Origin: 'http://evil.example' } })).status, 403);
  assert.equal((await request(f.origin, '/api/v2/products', { headers: { Host: 'evil.example:8092' } })).status, 403);
  assert.equal(f.seen.length, 0);
});

test('a registered v2 operation reports an unavailable cloud instead of a success', async t => {
  const f = await fixture(); t.after(f.cleanup);
  await close(f.cloud);
  const result = await request(f.origin, '/api/v2/products?cursor=one');
  assert.equal(result.status, 502);
  assert.equal(JSON.parse(result.body).code, 'BACKEND_UNAVAILABLE');
  assert.doesNotMatch(result.body, /127\.0\.0\.1|Bearer|password/i);
  assert.equal(f.seen.length, 0);
});

test('compresses large JSON calculation responses when the client accepts gzip', async t => {
  const largePayload = JSON.stringify({ kind: 'bazi', filler: '丙寅丁卯戊辰己巳'.repeat(400) });
  const rust = http.createServer((req, res) => {
    req.resume();
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Length': String(Buffer.byteLength(largePayload)),
    });
    res.end(largePayload);
  });
  const rustOrigin = await listen(rust);
  const gateway = createGateway({ rustOrigin, allowedOrigins: ['http://127.0.0.1:5173'] });
  const origin = await listen(gateway);
  t.after(async () => Promise.all([close(gateway), close(rust)]));

  const rawReply = await new Promise((resolve, reject) => {
    const req = http.request(origin, {
      path: '/api/v1/charts/calculate',
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept-Encoding': 'gzip' },
      agent: false,
    }, res => {
      const chunks = [];
      res.on('data', chunk => chunks.push(chunk));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, raw: Buffer.concat(chunks) }));
      res.on('error', reject);
    });
    req.on('error', reject);
    req.end('{}');
  });
  assert.equal(rawReply.status, 200);
  assert.equal(rawReply.headers['content-encoding'], 'gzip');
  assert.match(rawReply.headers.vary ?? '', /Accept-Encoding/i);
  assert.ok(rawReply.raw.length < Buffer.byteLength(largePayload) / 4);
  assert.equal(zlib.gunzipSync(rawReply.raw).toString('utf8'), largePayload);
});

test('listenWithFallback skips occupied port and gateway recovers when upstream drifts', async t => {
  const { listenWithFallback } = await import('./main.mjs');
  const blocker = http.createServer((_req, res) => res.end('foreign'));
  const blockedOrigin = await listen(blocker);
  const blockedPort = Number(new URL(blockedOrigin).port);

  const probeServer = createGateway({});
  ownedServers.add(probeServer);
  t.after(async () => Promise.all([close(probeServer), close(blocker)]));
  const bound = await listenWithFallback(probeServer, blockedPort, { host: '127.0.0.1', fallback: true, range: 5, allowEphemeral: true });
  assert.equal(bound.drifted, true);
  assert.notEqual(bound.port, blockedPort);

  // Upstream drift failover on ECONNREFUSED:
  const replacementRust = http.createServer((req, res) => {
    req.resume();
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ driftedRust: true, path: req.url }));
  });
  const replacementOrigin = await listen(replacementRust);
  const deadRust = http.createServer((_req, res) => res.end('dead'));
  const deadOrigin = await listen(deadRust);
  await close(deadRust);

  const gw = createGateway({
    rustOrigin: deadOrigin,
    resolveUpstreamOrigin: async kind => kind === 'rust' ? replacementOrigin : null,
  });
  const gwOrigin = await listen(gw);
  t.after(async () => Promise.all([close(gw), close(replacementRust)]));

  const res = await request(gwOrigin, '/api/v1/charts/calculate', { method: 'POST', body: '{}' });
  assert.equal(res.status, 200);
  assert.deepEqual(JSON.parse(res.body), { driftedRust: true, path: '/api/v1/charts/calculate' });
});
