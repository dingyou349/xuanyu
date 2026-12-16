import assert from 'node:assert/strict';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { once } from 'node:events';
import { test } from 'node:test';
import { createServer, loadConfigFromFile, preview } from 'vite';
import { createGateway } from '../../backend/gateway/gateway.mjs';

const webRoot = path.resolve(fileURLToPath(new URL('../', import.meta.url)));
const configFile = path.join(webRoot, 'vite.config.ts');
const envNames = [
  'XUANYU_GATEWAY_TARGET', 'XUANYU_API_TARGET', 'XUANYU_ACCOUNT_API_TARGET',
  'XUANYU_PREDICT_TARGET', 'XUANYU_ACCOUNT_HTTPS_PROXY',
];

async function loadActualProxy(targets, surface) {
  const previous = new Map(envNames.map(name => [name, process.env[name]]));
  for (const name of envNames) process.env[name] = targets[name] ?? '';
  try {
    // vite.config.ts classifies its tests relative to the web working directory.
    assert.equal(path.resolve(process.cwd()), webRoot);
    const loaded = await loadConfigFromFile({ command: 'serve', mode: 'test' }, configFile, webRoot, 'silent');
    assert.ok(loaded, 'the real Vite configuration must load');
    const proxy = loaded.config[surface]?.proxy;
    assert.ok(proxy, surface + ' must explicitly configure the proxy');
    return proxy;
  } finally {
    for (const [name, value] of previous) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
}

async function listen(server) {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  console.log('PROXY_TEST_LISTEN pid=' + process.pid + ' port=' + server.address().port);
  return server.address().port;
}

async function closeServer(server) {
  if (!server?.listening) return;
  server.closeAllConnections();
  await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
}

async function verifyReleased(port) {
  const probe = net.createServer();
  try {
    await new Promise((resolve, reject) => {
      probe.once('error', reject);
      probe.listen(port, '127.0.0.1', resolve);
    });
  } finally {
    if (probe.listening) await new Promise((resolve, reject) => probe.close(error => error ? reject(error) : resolve()));
  }
}

function request(origin, requestPath, { method = 'GET', headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request(origin, { path: requestPath, method, headers, agent: false }, res => {
      const chunks = [];
      res.on('data', chunk => chunks.push(chunk));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks).toString() }));
      res.on('error', reject);
    });
    req.on('error', reject);
    req.end(body);
  });
}

async function fixture(t, surface, split) {
  const servers = [];
  const ports = [];
  let vite;
  t.after(async () => {
    if (vite) await vite.close();
    for (const server of [...servers].reverse()) await closeServer(server);
    for (const port of ports) await verifyReleased(port);
    console.log('PROXY_TEST_RELEASED pid=' + process.pid + ' ports=' + ports.join(','));
  });
  const seen = [];
  let streamClosed = Promise.resolve();
  let streamClose;
  const resetStreamClosed = () => {
    streamClosed = new Promise(resolve => { streamClose = resolve; });
    return streamClosed;
  };
  resetStreamClosed();
  function echo(service) {
    return (req, res) => {
      const chunks = [];
      req.on('data', chunk => chunks.push(chunk));
      req.on('end', () => {
        seen.push({ service, method: req.method, path: req.url,
          authorization: req.headers.authorization, body: Buffer.concat(chunks).toString() });
        if (service === 'cloud' && req.method === 'POST' && (req.url === '/api/v1/ai/chat/stream' || req.url === '/api/v2/ai/agent/turn')) {
          res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' });
          res.write('data: first\n\n');
          res.on('close', streamClose);
          return;
        }
        res.writeHead(200, { 'Content-Type': 'application/json', 'X-Upstream': service });
        res.end(JSON.stringify(seen.at(-1)));
      });
    };
  }
  const rust = http.createServer(echo('rust'));
  const cloud = http.createServer(echo('cloud'));
  const predict = http.createServer(echo('predict'));
  for (const server of [rust, cloud, predict]) {
    servers.push(server);
    ports.push(await listen(server));
  }
  const rustOrigin = 'http://127.0.0.1:' + rust.address().port;
  const cloudOrigin = 'http://127.0.0.1:' + cloud.address().port;
  const predictOrigin = 'http://127.0.0.1:' + predict.address().port;
  const gateway = createGateway({ rustOrigin, cloudOrigin, predictOrigin, allowedOrigins: ['http://127.0.0.1:5173'] });
  servers.push(gateway);
  ports.push(await listen(gateway));
  const gatewayOrigin = 'http://127.0.0.1:' + gateway.address().port;
  const targets = split
    ? { XUANYU_GATEWAY_TARGET: gatewayOrigin, XUANYU_API_TARGET: rustOrigin,
        XUANYU_ACCOUNT_API_TARGET: cloudOrigin, XUANYU_PREDICT_TARGET: predictOrigin }
    : { XUANYU_GATEWAY_TARGET: gatewayOrigin };
  const proxy = await loadActualProxy(targets, surface);
  const common = { configFile: false, root: webRoot, logLevel: 'silent', appType: 'custom' };
  if (surface === 'server') {
    // Vite treats port 0 as its default development port, so reserve an
    // ephemeral port and require that exact port when starting the server.
    const reservation = net.createServer();
    const devPort = await listen(reservation);
    await new Promise((resolve, reject) => reservation.close(error => error ? reject(error) : resolve()));
    vite = await createServer({ ...common, optimizeDeps: { noDiscovery: true, include: [] },
      server: { proxy, host: '127.0.0.1', port: devPort, strictPort: true, open: false, watch: null } });
    await vite.listen();
  } else {
    // No build is performed: the existing web root suffices to install preview middleware.
    vite = await preview({ ...common, build: { outDir: '.' },
      preview: { proxy, host: '127.0.0.1', port: 0, strictPort: true, open: false } });
  }
  ports.push(vite.httpServer.address().port);
  console.log('PROXY_TEST_LISTEN pid=' + process.pid + ' surface=' + surface +
    ' split=' + split + ' ports=' + ports.join(','));
  return { origin: 'http://127.0.0.1:' + vite.httpServer.address().port, cloud, seen, get streamClosed() { return streamClosed; }, resetStreamClosed };
}

async function checkStream(f, streamPath = '/api/v1/ai/chat/stream') {
  const closedPromise = f.resetStreamClosed();
  const req = http.request(f.origin, { path: streamPath, method: 'POST', agent: false,
    headers: { 'Content-Type': 'application/json' } });
  req.end('{}');
  const [res] = await once(req, 'response');
  assert.equal(res.statusCode, 200);
  assert.match(res.headers['content-type'] ?? '', /text\/event-stream/);
  const [first] = await once(res, 'data');
  assert.equal(first.toString(), 'data: first\n\n');
  res.destroy();
  let timeout;
  try {
    await Promise.race([closedPromise, new Promise((_, reject) => {
      timeout = setTimeout(() => reject(new Error('upstream stream did not close after downstream disconnect')), 5000);
    })]);
  } finally {
    clearTimeout(timeout);
  }
}

for (const surface of ['server', 'preview']) {
  for (const split of [false, true]) {
    test('actual Vite ' + surface + ' proxy routes the public v2 allowlist with split targets=' + split,
      { timeout: 30000 }, async t => {
        const f = await fixture(t, surface, split);
        const routes = [
          ['GET', '/api/v2/products?cursor=a%2Bb&limit=5'], ['GET', '/api/v2/orders'],
          ['GET', '/api/v2/orders/order_1-2?fresh=1'], ['GET', '/api/v2/orders/' + 'a'.repeat(128)],
          ['GET', '/api/v2/me/ai-benefits'], ['GET', '/api/v2/me/ai-usage?from=2026-11-01'],
          ['GET', '/api/v2/ai/models'], ['GET', '/api/v2/ai/mode'], ['POST', '/api/v2/orders'],
          ['POST', '/api/v2/orders/order_1-2/pay'], ['POST', '/api/v2/orders/order_1-2/sync'],
          ['POST', '/api/v2/ai/consent'], ['POST', '/api/v2/ai/agent/plan'],
        ];
        for (const [method, requestPath] of routes) {
          const body = method === 'POST' ? '{"idempotencyKey":"synthetic-key"}' : undefined;
          const result = await request(f.origin, requestPath, { method, body, headers: {
            Authorization: 'Bearer synthetic', ...(body ? { 'Content-Type': 'application/json' } : {}),
          }});
          assert.equal(result.status, 200, method + ' ' + requestPath);
          const item = JSON.parse(result.body);
          assert.equal(item.service, 'cloud', method + ' ' + requestPath);
          assert.equal(item.method, method);
          assert.equal(item.path, requestPath);
          assert.equal(item.authorization, 'Bearer synthetic');
          assert.equal(item.body, body ?? '');
        }
        const count = f.seen.length;
        const denied = [
          ['GET', '/api/v2'], ['GET', '/api/v2/admin/users'], ['GET', '/api/v2/ai/chat/stream'],
          ['GET', '/api/v2/products/extra'], ['GET', '/api/v2/orders/id/pay'],
          ['GET', '/api/v2/orders/' + 'a'.repeat(129)], ['POST', '/api/v2/ai/models'],
          ['GET', '/api/v2/ai/agent/plan'], ['GET', '/api/v2/ai/agent/turn'],
          ['PUT', '/api/v2/orders'], ['DELETE', '/api/v2/orders/id'], ['HEAD', '/api/v2/products'],
          ['GET', '/api/v2/orders/id%2fpay'],
        ];
        for (const [method, requestPath] of denied) {
          const result = await request(f.origin, requestPath, { method });
          assert.ok([400, 404].includes(result.status), method + ' ' + requestPath + ': ' + result.status);
          assert.equal(f.seen.length, count, method + ' ' + requestPath + ' reached an upstream');
        }
        for (const [requestPath, service] of [
          ['/api/v1/archives?kind=all', 'rust'], ['/api/v1/ai/status', 'cloud'], ['/predict/dice', 'predict'],
        ]) {
          const result = await request(f.origin, requestPath);
          assert.equal(result.status, 200);
          assert.equal(JSON.parse(result.body).service, service, requestPath);
          assert.equal(JSON.parse(result.body).path, requestPath);
        }
        await checkStream(f, '/api/v1/ai/chat/stream');
        await checkStream(f, '/api/v2/ai/agent/turn');
        await closeServer(f.cloud);
        const unavailable = await request(f.origin, '/api/v2/products');
        assert.ok(unavailable.status >= 500 && unavailable.status < 600);
        assert.doesNotMatch(unavailable.body, /127\.0\.0\.1|Bearer|password/i);
      });
  }
}

for (const surface of ['server', 'preview']) {
  test('actual Vite ' + surface + ' split proxy routes registered v1 commerce to the account target',
    { timeout: 30000 }, async t => {
      const f = await fixture(t, surface, true);
      // The upstreams below are local echo servers, not commerce or payment services.
      const accountRoutes = [
        ['GET', '/api/v1/products?active=1'],
        ['GET', '/api/v1/orders?limit=2'],
        ['POST', '/api/v1/orders'],
        ['GET', '/api/v1/orders/order_1-2'],
        ['POST', '/api/v1/orders/order_1-2/pay'],
        ['POST', '/api/v1/orders/order_1-2/sync'],
        ['POST', '/api/v1/payments/wechat/notify'],
        ['POST', '/api/v1/payments/alipay/notify'],
        ['GET', '/api/v1/me/entitlements'],
        ['GET', '/api/v1/me/memberships'],
      ];
      for (const [method, requestPath] of accountRoutes) {
        const body = method === 'POST' ? '{"fixture":"synthetic"}' : undefined;
        const result = await request(f.origin, requestPath, { method, body, headers: {
          Authorization: 'Bearer synthetic', ...(body ? { 'Content-Type': 'application/json' } : {}),
        }});
        assert.equal(result.status, 200, method + ' ' + requestPath);
        const item = JSON.parse(result.body);
        assert.equal(item.service, 'cloud', method + ' ' + requestPath);
        assert.equal(item.path, requestPath);
        assert.equal(item.method, method);
        assert.equal(item.authorization, 'Bearer synthetic');
        assert.equal(item.body, body ?? '');
      }
      // Routing prefixes end at a slash, query, or path end; lookalikes retain
      // the existing general-computation target instead of reaching accounts.
      for (const requestPath of ['/api/v1/products-extra', '/api/v1/ordersx', '/api/v1/payments-old',
        '/api/v1/charts/calculate', '/api/v1/archives']) {
        const result = await request(f.origin, requestPath);
        assert.equal(result.status, 200, requestPath);
        assert.equal(JSON.parse(result.body).service, 'rust', requestPath);
      }
      await closeServer(f.cloud);
      const unavailable = await request(f.origin, '/api/v1/products');
      assert.ok(unavailable.status >= 500 && unavailable.status < 600);
      assert.doesNotMatch(unavailable.body, /127\.0\.0\.1|Bearer|password/i);
    });
}
