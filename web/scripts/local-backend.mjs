import { spawn } from 'node:child_process';
import { mkdirSync, statSync } from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { cloudPath } from '../../backend/gateway/gateway.mjs';
import { publicCloudV2Route } from '../../shared/api/public-cloud-v2.mjs';
import {
  discoverHealthyEndpoint,
  endpointFilePath,
  findAvailablePort,
  isPlainLoopbackHttpOrigin,
  probeServiceHealth,
} from '../../scripts/lib/runtime-endpoints.mjs';

const localHealthPath = '/__xuanyu/local-backend';
const loopbackHosts = ['127.0.0.1', 'localhost', '::1', '[::1]'];
const HOP_HEADERS = new Set([
  'connection', 'keep-alive', 'proxy-authenticate', 'proxy-authorization',
  'te', 'trailer', 'transfer-encoding', 'upgrade',
]);

export function loopbackPort(target) {
  const port = Number(/^http:\/\/(?:127\.0\.0\.1|localhost|\[::1\]):(\d{1,5})\/?$/i.exec(String(target ?? ''))?.[1]);
  return port > 0 && port <= 65535 ? port : null;
}

export function sameOrigin(headers, port) {
  const host = headers.host?.toLowerCase();
  return ['127.0.0.1', 'localhost', '[::1]'].some(name => host === name + ':' + port)
    && (headers.origin === undefined || headers.origin === 'http://' + host)
    && (headers['sec-fetch-site'] === undefined || ['none', 'same-origin'].includes(headers['sec-fetch-site']));
}

export function isLocalOAuthCallback(method, pathname, headers, port) {
  if (String(method ?? '').toUpperCase() !== 'GET') return false;
  if (!/^\/api\/v1\/auth\/oauth\/(?:github|google|discord|qq|linuxdo)\/callback$/.test(String(pathname ?? ''))) {
    return false;
  }
  const host = headers?.host?.toLowerCase();
  return ['127.0.0.1', 'localhost', '[::1]'].some(name => host === name + ':' + port)
    && headers?.origin === undefined;
}

async function probe(origin, pathname, check) {
  try {
    const response = await fetch(origin + pathname, { redirect: 'error', signal: AbortSignal.timeout(1800), cache: 'no-store' });
    if (!response.headers.get('content-type')?.includes('application/json')) return 'invalid';
    return check(response.status, await response.json());
  } catch (error) {
    if (error.cause?.code === 'ECONNREFUSED') return 'absent';
    if (error.name === 'TimeoutError') return 'waiting';
    return 'invalid';
  }
}

function cloudHealth(status, data) {
  if (status === 200 && (data?.status === 'ok' || (data?.status === 'UP' && data?.apiVersion === 'v1'))) return 'ready';
  if (status === 503) return 'waiting';
  return 'invalid';
}

function rustHealth(status, data) {
  if (status === 200 && data?.readiness === true && data.ephemeris === 'ready' && data.storage === 'ready') return 'ready';
  if (status === 503 && data?.readiness === false) return 'waiting';
  return 'invalid';
}

async function gatewayHealth(origin) {
  const live = await probe(origin, '/health/live', (status, data) => {
    if (status !== 200 || data?.status !== 'UP') return 'invalid';
    if (data.service === 'xuanyu-gateway') return 'ready';
    return data.service === undefined ? 'legacy' : 'invalid';
  });
  if (live !== 'legacy') return live;
  // A running, older gateway can be reused after verifying its component status shape.
  return probe(origin, '/health/ready', (status, data) =>
    (status === 200 || status === 503) && ['up', 'down'].includes(data?.services?.rust) &&
    ['up', 'down'].includes(data?.services?.cloud) ? 'ready' : 'invalid');
}

/** Prefer the latest build, even when an older executable still exists in debug/. */
export function latestRustService(workspace, stat = (file) => statSync(file, { throwIfNoEntry: false })) {
  let latest;
  let modifiedAt = -Infinity;
  for (const profile of ['debug', 'release']) {
    const executable = path.join(workspace, 'target', profile, 'xuanyu-service.exe');
    const info = stat(executable);
    if (info?.isFile() && info.mtimeMs > modifiedAt) {
      latest = executable;
      modifiedAt = info.mtimeMs;
    }
  }
  return latest;
}

/** One readiness check and at most one launch across requests from this host. */
export function createServiceKeeper(probeService, start, {
  readyFor = 2500, retryAfter = 2000, startupTimeout = 16000, pollEvery = 250, fallbackOnInvalid = false, onError = () => {},
} = {}) {
  let pending;
  let child;
  let cachedUntil = 0;
  let nextAttempt = 0;
  let state = 'starting';
  let closed = false;

  async function check() {
    const deadline = Date.now() + startupTimeout;
    let started = false;
    do {
      const health = await probeService();
      if (closed) return false;
      if (health === 'ready') return true;
      if (health === 'invalid' && !(fallbackOnInvalid && start && !started && !child?.running())) return false;
      state = 'starting';
      if ((health === 'absent' || (health === 'invalid' && fallbackOnInvalid)) && start && !started && !child?.running()) {
        started = true;
        const launched = start();
        child = launched && typeof launched.then === 'function' ? await launched : launched;
      }
      await delay(pollEvery, undefined, { ref: false });
    } while (!closed && Date.now() < deadline);
    return false;
  }

  return {
    get state() { return state; },
    ensure(options = {}) {
      const force = Boolean(options?.force);
      if (closed) return Promise.resolve(false);
      if (pending) return pending;
      if (force) {
        cachedUntil = 0;
        nextAttempt = 0;
      }
      if (Date.now() < cachedUntil) return Promise.resolve(true);
      if (Date.now() < nextAttempt) return Promise.resolve(false);
      pending = check()
        .catch(error => { onError(error); return false; })
        .then(ready => {
          state = ready ? 'ready' : 'unavailable';
          if (ready) cachedUntil = Date.now() + readyFor;
          else nextAttempt = Date.now() + retryAfter;
          return ready;
        })
        .finally(() => { pending = undefined; });
      return pending;
    },
    close() {
      closed = true;
      if (child?.running()) child.stop();
    },
  };
}

function launch(workspace, port, executable, args, env, report) {
  // The runner owns the process tree and exits with the Web host. Its port
  // lock prevents another preview racing this one from replacing the listener.
  const runner = path.join(workspace, 'scripts', 'run-owned.py');
  const child = spawn('python.exe', [runner, '--ensure', 'port-' + port, '--', executable, ...args], {
    cwd: workspace, env: { ...process.env, ...env }, windowsHide: true,
    stdio: ['ignore', 'inherit', 'inherit'],
  });
  child.on('error', report);
  if (child.pid) report(null, 'port ' + port + ' supervised by PID ' + child.pid);
  return { running: () => Boolean(child.pid && child.exitCode === null && child.signalCode === null && !child.killed), stop: () => child.kill() };
}

function targetFor(url, proxy) {
  for (const [context, config] of Object.entries(proxy)) {
    if (context.startsWith('^') ? new RegExp(context).test(url) : url.startsWith(context))
      return typeof config === 'string' ? config : config.target;
  }
}

function isLoopbackHttpTarget(target) {
  const url = URL.parse(target);
  return Boolean(url && (url.protocol === 'http:' || url.protocol === 'https:') &&
    loopbackHosts.includes(url.hostname) && !url.username && !url.password);
}

function reply(response, status, body) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  response.end(JSON.stringify(body));
}

function sanitizeForwardHeaders(headers, targetHost) {
  const connected = String(headers.connection ?? '')
    .split(',')
    .map(value => value.trim().toLowerCase())
    .filter(Boolean);
  const out = {};
  for (const [key, value] of Object.entries(headers)) {
    const lower = key.toLowerCase();
    if (value === undefined || HOP_HEADERS.has(lower) || connected.includes(lower) || lower === 'host') continue;
    out[key] = value;
  }
  out.host = targetHost;
  return out;
}

function shouldBypassV2Proxy(request, pathname, targetOrigin) {
  if (!pathname.startsWith('/api/v2/')) return false;
  const method = request.method === 'OPTIONS'
    ? String(request.headers['access-control-request-method'] ?? '').toUpperCase()
    : request.method;
  const isLoopbackTarget = isPlainLoopbackHttpOrigin(targetOrigin);
  const isLocalDevSandboxPay = isLoopbackTarget && method === 'POST' && /^\/api\/v2\/orders\/[^/]+\/dev-pay$/.test(pathname);
  return !publicCloudV2Route(method, pathname) && !isLocalDevSandboxPay;
}

/**
 * Stream one HTTP/SSE request to a dynamically discovered loopback origin, with
 * single connect-refused failover re-discovery when the backend restarted on another port.
 */
export async function forwardLoopbackHttp(request, response, initialOrigin, resolveNextOrigin) {
  let bufferedBody;
  const method = String(request.method ?? 'GET').toUpperCase();
  const bodyless = method === 'GET' || method === 'HEAD' || method === 'OPTIONS';
  const contentLength = Number(request.headers['content-length'] ?? '');
  const canBufferSmallRetry = !bodyless && Number.isFinite(contentLength) && contentLength >= 0 && contentLength <= 256 * 1024;
  if (canBufferSmallRetry) {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    bufferedBody = Buffer.concat(chunks);
  }

  const sendAttempt = (origin, allowRetry) => new Promise((resolve, reject) => {
    if (!isPlainLoopbackHttpOrigin(origin)) {
      reject(new Error('Refusing to proxy to non-loopback origin'));
      return;
    }
    const target = new URL(origin);
    const headers = sanitizeForwardHeaders(request.headers, target.host);
    const upstreamReq = http.request({
      hostname: target.hostname.replace(/^\[|\]$/g, ''),
      port: Number(target.port),
      path: request.url ?? '/',
      method,
      headers,
    }, upstreamRes => {
      const outHeaders = sanitizeForwardHeaders(upstreamRes.headers, target.host);
      delete outHeaders.host;
      response.writeHead(upstreamRes.statusCode ?? 502, outHeaders);
      upstreamRes.pipe(response);
      upstreamRes.once('end', resolve);
      upstreamRes.once('error', () => {
        if (!response.destroyed) response.destroy();
        resolve();
      });
    });

    const onClientClose = () => {
      if (!upstreamReq.destroyed) upstreamReq.destroy();
    };
    response.once('close', onClientClose);
    upstreamReq.once('close', () => response.removeListener('close', onClientClose));

    upstreamReq.once('error', async error => {
      response.removeListener('close', onClientClose);
      if (allowRetry && error.code === 'ECONNREFUSED' && !response.headersSent &&
          (bodyless || bufferedBody !== undefined) && typeof resolveNextOrigin === 'function') {
        try {
          const nextOrigin = await resolveNextOrigin(origin);
          if (nextOrigin && nextOrigin !== origin) {
            await sendAttempt(nextOrigin, false);
            resolve();
            return;
          }
        } catch { /* fall through to error */ }
      }
      reject(error);
    });

    if (bufferedBody !== undefined) {
      upstreamReq.end(bufferedBody);
    } else if (bodyless) {
      upstreamReq.end();
    } else {
      request.pipe(upstreamReq);
    }
  });

  try {
    await sendAttempt(initialOrigin, true);
  } catch {
    if (!response.headersSent && !response.destroyed) {
      reply(response, 502, { code: 'BACKEND_UNAVAILABLE', message: '本机后端服务不可达，请稍后重试。' });
    }
  }
}

/** Local-only Vite middleware, shared by the dev server and the built preview. */
export function localBackendPlugin(workspace, env, proxy, gatewayTarget) {
  const preferredGatewayPort = loopbackPort(gatewayTarget);
  const preferredRustOrigin = (env.XUANYU_GATEWAY_RUST_ORIGIN?.trim() || 'http://127.0.0.1:8090').replace(/\/$/, '');
  const preferredRustPort = loopbackPort(preferredRustOrigin);
  // Single unified backend mode (xuanyu-cloud on 18090 or legacy dev port 8091):
  // no separate gateway (8092) or Rust (8090) autostart.
  const singleCloudBackend = (preferredGatewayPort === 8091 || preferredGatewayPort === 18090)
    && env.XUANYU_LOCAL_BACKEND_MODE !== 'legacy-gateway';
  const apiTarget = env.XUANYU_API_TARGET?.trim();
  const fallbackEnabled = !['0', 'false', 'off', 'no'].includes(String(env.XUANYU_PORT_FALLBACK ?? '').trim().toLowerCase());
  const fallbackRange = Number.isInteger(Number(env.XUANYU_PORT_FALLBACK_RANGE)) && Number(env.XUANYU_PORT_FALLBACK_RANGE) >= 0
    ? Number(env.XUANYU_PORT_FALLBACK_RANGE)
    : 20;
  // A same-origin browser URL can still proxy to a remote API. SQLite discovery
  // can trigger device-data migration, so check the effective proxy destination.
  const storageTarget = targetFor('/api/v1/health', proxy);
  const storageGatewayConfigured = Boolean(
    (apiTarget || env.XUANYU_GATEWAY_TARGET?.trim() || env.XUANYU_LOCAL_BACKEND_MODE === 'legacy-gateway') &&
    storageTarget && isLoopbackHttpTarget(storageTarget),
  );
  const enabled = preferredGatewayPort && !singleCloudBackend && process.platform === 'win32' &&
    env.XUANYU_WEB_AUTOSTART !== '0' && !apiTarget && preferredRustPort && preferredRustPort !== preferredGatewayPort;

  function attach(server, options) {
    const listener = server.httpServer;
    if (!listener || options.https ||
        (options.host && !loopbackHosts.includes(options.host))) return;
    const report = (error, detail) => {
      if (error) server.config.logger.warn('[xuanyu] ' + error.message);
      else server.config.logger.info('[xuanyu] ' + detail);
    };
    const configuredGatewayOrigin = gatewayTarget.replace(/\/$/, '');
    const primaryServices = ['xuanyu-cloud'];

    let activeGatewayOrigin = configuredGatewayOrigin;
    let activeRustOrigin = preferredRustOrigin;
    let activeRustPort = preferredRustPort;
    let activeGatewayPort = preferredGatewayPort;

    async function refreshSingleBackendOrigin(force = false) {
      if (force || activeGatewayOrigin === configuredGatewayOrigin) {
        const direct = await probe(configuredGatewayOrigin, '/healthz', cloudHealth);
        if (direct === 'ready') {
          activeGatewayOrigin = configuredGatewayOrigin;
          return { origin: activeGatewayOrigin, health: 'ready' };
        }
        const discovered = await discoverHealthyEndpoint(workspace, primaryServices[0], configuredGatewayOrigin, {
          services: primaryServices,
        });
        if (discovered?.origin) {
          if (discovered.origin !== activeGatewayOrigin) {
            report(null, `discovered drifted backend endpoint ${discovered.service} at ${discovered.origin}`);
          }
          activeGatewayOrigin = discovered.origin;
          return { origin: activeGatewayOrigin, health: 'ready' };
        }
        if (direct !== 'invalid' && direct !== 'absent') {
          return { origin: configuredGatewayOrigin, health: direct };
        }
        activeGatewayOrigin = configuredGatewayOrigin;
        return { origin: configuredGatewayOrigin, health: direct };
      }
      // Re-verify cached drifted origin first; if gone, re-discover.
      const cached = await probe(activeGatewayOrigin, '/healthz', cloudHealth);
      if (cached === 'ready') return { origin: activeGatewayOrigin, health: 'ready' };
      const discovered = await discoverHealthyEndpoint(workspace, primaryServices[0], configuredGatewayOrigin, {
        services: primaryServices,
      });
      if (discovered?.origin) {
        if (discovered.origin !== activeGatewayOrigin) {
          report(null, `re-routed drifted backend endpoint to ${discovered.origin}`);
        }
        activeGatewayOrigin = discovered.origin;
        return { origin: activeGatewayOrigin, health: 'ready' };
      }
      activeGatewayOrigin = configuredGatewayOrigin;
      const fallbackProbe = await probe(configuredGatewayOrigin, '/healthz', cloudHealth);
      return { origin: configuredGatewayOrigin, health: fallbackProbe };
    }

    const cloudOnly = singleCloudBackend && createServiceKeeper(
      async () => (await refreshSingleBackendOrigin(false)).health,
      undefined,
      { readyFor: 1500, retryAfter: 1000, startupTimeout: 2000, onError: report },
    );

    const rust = enabled && createServiceKeeper(
      async () => {
        const currentHealth = await probe(activeRustOrigin, '/health/ready', rustHealth);
        if (currentHealth === 'ready' || currentHealth === 'waiting') return currentHealth;
        const discovered = await discoverHealthyEndpoint(workspace, 'rust', preferredRustOrigin);
        if (discovered?.origin) {
          activeRustOrigin = discovered.origin;
          activeRustPort = loopbackPort(discovered.origin) ?? activeRustPort;
          return 'ready';
        }
        return currentHealth; // 'absent' or 'invalid' (foreign occupied port)
      },
      async () => {
        const executable = latestRustService(workspace);
        if (!executable) throw new Error('请先运行 scripts/build-rust-service.ps1 构建本地计算服务。');
        let chosenPort = activeRustPort;
        const currentHealth = await probe(activeRustOrigin, '/health/ready', rustHealth);
        if (currentHealth === 'invalid') {
          if (!fallbackEnabled) throw new Error(`端口 ${chosenPort} 已被其他进程占用`);
          const nextPort = await findAvailablePort(preferredRustPort, {
            fallback: true,
            range: fallbackRange,
            allowEphemeral: true,
            exclude: new Set([activeGatewayPort]),
          });
          if (!nextPort) throw new Error(`找不到可用于 Rust 服务的空闲端口（起始 ${preferredRustPort}）`);
          chosenPort = nextPort;
          activeRustPort = chosenPort;
          activeRustOrigin = `http://127.0.0.1:${chosenPort}`;
          report(null, `port ${preferredRustPort} is held by another app; starting xuanyu-service on ${activeRustOrigin}`);
        }
        const data = path.resolve(workspace, env.XUANYU_DATA_DIR?.trim() || '.data');
        const temporary = path.join(data, '.tmp');
        mkdirSync(temporary, { recursive: true });
        return launch(workspace, chosenPort, executable, [], {
          ...env,
          XUANYU_RUST_ADDR: '127.0.0.1:' + chosenPort,
          XUANYU_DATA_DIR: data,
          XUANYU_ENDPOINT_FILE: env.XUANYU_ENDPOINT_FILE?.trim() || endpointFilePath(workspace, 'rust'),
          XUANYU_XUANSHI_DATA_DIR: env.XUANYU_XUANSHI_DATA_DIR || path.join(workspace, 'rust/xuanyu-core/resources/xuanshi'),
          TEMP: temporary, TMP: temporary,
        }, report);
      },
      { startupTimeout: 30000, fallbackOnInvalid: fallbackEnabled, onError: report },
    );

    const gateway = enabled && createServiceKeeper(
      async () => {
        const currentHealth = await gatewayHealth(activeGatewayOrigin);
        if (currentHealth === 'ready') return 'ready';
        const discovered = await discoverHealthyEndpoint(workspace, 'gateway', configuredGatewayOrigin);
        if (discovered?.origin) {
          activeGatewayOrigin = discovered.origin;
          activeGatewayPort = loopbackPort(discovered.origin) ?? activeGatewayPort;
          return 'ready';
        }
        return currentHealth;
      },
      async () => {
        let chosenPort = activeGatewayPort;
        const currentHealth = await gatewayHealth(activeGatewayOrigin);
        if (currentHealth === 'invalid') {
          if (!fallbackEnabled) throw new Error(`端口 ${chosenPort} 已被其他进程占用`);
          const nextPort = await findAvailablePort(preferredGatewayPort, {
            fallback: true,
            range: fallbackRange,
            allowEphemeral: true,
            exclude: new Set([activeRustPort]),
          });
          if (!nextPort) throw new Error(`找不到可用于本地网关的空闲端口（起始 ${preferredGatewayPort}）`);
          chosenPort = nextPort;
          activeGatewayPort = chosenPort;
          activeGatewayOrigin = `http://127.0.0.1:${chosenPort}`;
          report(null, `port ${preferredGatewayPort} is held by another app; starting backend gateway on ${activeGatewayOrigin}`);
        }
        const discoveredRust = await discoverHealthyEndpoint(workspace, 'rust', activeRustOrigin);
        if (discoveredRust?.origin) {
          activeRustOrigin = discoveredRust.origin;
          activeRustPort = loopbackPort(discoveredRust.origin) ?? activeRustPort;
        }
        return launch(workspace, chosenPort, process.execPath, [path.join(workspace, 'backend/gateway/main.mjs')], {
          ...env,
          XUANYU_GATEWAY_PORT: String(chosenPort),
          XUANYU_GATEWAY_RUST_ORIGIN: activeRustOrigin,
          XUANYU_ENDPOINT_FILE: endpointFilePath(workspace, 'gateway'),
        }, report);
      },
      { fallbackOnInvalid: fallbackEnabled, onError: report },
    );

    const probeThroughGateway = () => probe(activeGatewayOrigin, '/api/v1/health/ready', (status, data) =>
      status === 502 && data?.code === 'BACKEND_UNAVAILABLE' ? 'missing-upstream' : rustHealth(status, data));
    let forceUpstreamRefresh = false;
    const readyThroughGateway = gateway && rust && createServiceKeeper(
      async () => {
        const force = forceUpstreamRefresh;
        forceUpstreamRefresh = false;
        if (!await gateway.ensure({ force })) return 'invalid';
        const health = await probeThroughGateway();
        if (health !== 'missing-upstream') return health;
        if (!await rust.ensure({ force: true })) return 'invalid';
        const recovered = await probeThroughGateway();
        return recovered === 'missing-upstream' ? 'invalid' : recovered;
      },
      undefined,
      { startupTimeout: 36000, onError: report },
    );

    listener.once('listening', () => {
      if (readyThroughGateway && loopbackHosts.includes(listener.address()?.address)) void readyThroughGateway.ensure();
    });
    listener.once('close', () => {
      if (cloudOnly) cloudOnly.close();
      if (readyThroughGateway) readyThroughGateway.close();
      if (gateway) gateway.close();
      if (rust) rust.close();
    });

    server.middlewares.use(async (request, response, next) => {
      const address = listener.address();
      const url = request.url ?? '';
      const [pathname, query = ''] = url.split('?', 2);
      const searchParams = new URLSearchParams(query);
      const isHealth = pathname === localHealthPath && request.method === 'GET';
      const isStorageCheck = isHealth && searchParams.get('storage') === '1';
      if (!address || !loopbackHosts.includes(address.address)) return next();
      if (!isStorageCheck && !preferredGatewayPort) return next();
      if (!isHealth && targetFor(url, proxy) !== gatewayTarget) return next();
      const isOAuthCallback = isLocalOAuthCallback(request.method, pathname, request.headers, address.port);
      if (!isOAuthCallback && !sameOrigin(request.headers, address.port))
        return reply(response, 403, { code: 'ORIGIN_FORBIDDEN', message: '请求来源未获允许' });
      if (isHealth) {
        if (isStorageCheck && !storageGatewayConfigured)
          return reply(response, 404, { code: 'LOCAL_BACKEND_UNMANAGED' });
        if (isStorageCheck && (!readyThroughGateway || storageTarget !== gatewayTarget))
          return reply(response, 200, { service: 'xuanyu-local-backend', status: 'unmanaged' });
        const healthKeeper = cloudOnly || readyThroughGateway;
        if (!healthKeeper) return reply(response, 404, { code: 'LOCAL_BACKEND_UNMANAGED' });
        const force = searchParams.get('force') === '1';
        if (force && readyThroughGateway) forceUpstreamRefresh = true;
        const checking = healthKeeper.ensure({ force });
        if (searchParams.get('wait') === '1') await checking;
        if (!response.destroyed) return reply(response, 200, { service: 'xuanyu-local-backend', status: healthKeeper.state });
        return;
      }
      // Cross-origin input was rejected above. On this hop Vite is a trusted
      // local server, so another preview port needs no new backend CORS rule.
      // Model transport and browser OAuth start/finish retain their exact origin checks.
      const preserveOrigin = pathname === '/api/v1/model-transport' || pathname.startsWith('/api/v1/auth/oauth/');
      if (!preserveOrigin) delete request.headers.origin;
      if (singleCloudBackend) {
        await refreshSingleBackendOrigin(false);
        if (activeGatewayOrigin !== configuredGatewayOrigin) {
          if (shouldBypassV2Proxy(request, pathname, activeGatewayOrigin)) {
            if (!response.destroyed) next();
            return;
          }
          await forwardLoopbackHttp(request, response, activeGatewayOrigin, async () => {
            const refreshed = await refreshSingleBackendOrigin(true);
            return refreshed.health === 'ready' ? refreshed.origin : null;
          });
          return;
        }
        if (!response.destroyed) next();
        return;
      }
      const optional = pathname.startsWith('/api/v2') || pathname.startsWith('/predict') ||
        pathname.startsWith('/api/v1/techniques') || cloudPath(pathname);
      const keeper = optional ? gateway : readyThroughGateway;
      if (keeper && !await keeper.ensure()) {
        if (!response.destroyed) reply(response, 503, {
          code: 'LOCAL_BACKEND_UNAVAILABLE',
          message: optional ? '本机网关未就绪，请重试。' : '本地计算服务未就绪，请重试。',
        });
        return;
      }
      if (activeGatewayOrigin !== configuredGatewayOrigin) {
        if (shouldBypassV2Proxy(request, pathname, activeGatewayOrigin)) {
          if (!response.destroyed) next();
          return;
        }
        await forwardLoopbackHttp(request, response, activeGatewayOrigin, async () => {
          const discovered = await discoverHealthyEndpoint(workspace, 'gateway', configuredGatewayOrigin);
          if (discovered?.origin) activeGatewayOrigin = discovered.origin;
          return discovered?.origin ?? null;
        });
        return;
      }
      if (!response.destroyed) next();
    });
  }

  return {
    name: 'xuanyu-local-backend',
    configureServer(server) { attach(server, server.config.server); },
    configurePreviewServer(server) { attach(server, server.config.preview); },
  };
}
