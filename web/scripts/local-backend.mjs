import { spawn } from 'node:child_process';
import { mkdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { cloudPath } from '../../backend/gateway/gateway.mjs';

const localHealthPath = '/__horosa/local-backend';
const loopbackHosts = ['127.0.0.1', 'localhost', '::1', '[::1]'];

export function loopbackPort(target) {
  const port = Number(/^http:\/\/127\.0\.0\.1:(\d{1,5})\/?$/.exec(target)?.[1]);
  return port > 0 && port <= 65535 ? port : null;
}

export function sameOrigin(headers, port) {
  const host = headers.host?.toLowerCase();
  return ['127.0.0.1', 'localhost', '[::1]'].some(name => host === name + ':' + port)
    && (headers.origin === undefined || headers.origin === 'http://' + host)
    && (headers['sec-fetch-site'] === undefined || ['none', 'same-origin'].includes(headers['sec-fetch-site']));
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

function rustHealth(status, data) {
  if (status === 200 && data?.readiness === true && data.ephemeris === 'ready' && data.storage === 'ready') return 'ready';
  if (status === 503 && data?.readiness === false) return 'waiting';
  return 'invalid';
}

async function gatewayHealth(origin) {
  const live = await probe(origin, '/health/live', (status, data) => {
    if (status !== 200 || data?.status !== 'UP') return 'invalid';
    if (data.service === 'horosa-gateway') return 'ready';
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
    const executable = path.join(workspace, 'target', profile, 'horosa-service.exe');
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
  readyFor = 2500, retryAfter = 2000, startupTimeout = 16000, pollEvery = 250, onError = () => {},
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
      if (health === 'invalid') return false;
      state = 'starting';
      if (health === 'absent' && start && !started && !child?.running()) {
        started = true;
        child = start();
      }
      await delay(pollEvery, undefined, { ref: false });
    } while (!closed && Date.now() < deadline);
    return false;
  }

  return {
    get state() { return state; },
    ensure() {
      if (closed) return Promise.resolve(false);
      if (pending) return pending;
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

function reply(response, status, body) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  response.end(JSON.stringify(body));
}

/** Local-only Vite middleware, shared by the dev server and the built preview. */
export function localBackendPlugin(workspace, env, proxy, gatewayTarget) {
  const gatewayPort = loopbackPort(gatewayTarget);
  const rustPort = loopbackPort(env.HOROSA_GATEWAY_RUST_ORIGIN?.trim() || 'http://127.0.0.1:8090');
  const enabled = process.platform === 'win32' && env.HOROSA_WEB_AUTOSTART !== '0' &&
    !env.HOROSA_API_TARGET?.trim() && rustPort && rustPort !== gatewayPort;

  function attach(server, options) {
    const listener = server.httpServer;
    if (!gatewayPort || !listener || options.https ||
        (options.host && !loopbackHosts.includes(options.host))) return;
    const report = (error, detail) => {
      if (error) server.config.logger.warn('[horosa] ' + error.message);
      else server.config.logger.info('[horosa] ' + detail);
    };
    const gatewayOrigin = gatewayTarget.replace(/\/$/, '');
    const rustOrigin = 'http://127.0.0.1:' + rustPort;
    const gateway = enabled && createServiceKeeper(
      () => gatewayHealth(gatewayOrigin),
      () => launch(workspace, gatewayPort, process.execPath, [path.join(workspace, 'backend/gateway/main.mjs')], {
        ...env, HOROSA_GATEWAY_PORT: String(gatewayPort), HOROSA_GATEWAY_RUST_ORIGIN: rustOrigin,
      }, report),
      { onError: report },
    );
    const rust = enabled && createServiceKeeper(
      () => probe(rustOrigin, '/health/ready', rustHealth),
      () => {
        const executable = latestRustService(workspace);
        if (!executable) throw new Error('请先运行 scripts/build-rust-service.ps1 构建本地计算服务。');
        const data = path.resolve(workspace, env.HOROSA_DATA_DIR?.trim() || '.data');
        const temporary = path.join(data, '.tmp');
        mkdirSync(temporary, { recursive: true });
        return launch(workspace, rustPort, executable, [], {
          ...env, HOROSA_RUST_ADDR: '127.0.0.1:' + rustPort, HOROSA_DATA_DIR: data,
          HOROSA_XUANSHI_DATA_DIR: env.HOROSA_XUANSHI_DATA_DIR || path.join(workspace, 'rust/horosa-core/resources/xuanshi'),
          TEMP: temporary, TMP: temporary,
        }, report);
      },
      { onError: report },
    );
    const probeThroughGateway = () => probe(gatewayOrigin, '/api/v1/health/ready', (status, data) =>
      status === 502 && data?.code === 'BACKEND_UNAVAILABLE' ? 'missing-upstream' : rustHealth(status, data));
    const readyThroughGateway = gateway && rust && createServiceKeeper(
      async () => {
        if (!await gateway.ensure()) return 'invalid';
        // Reuse the gateway's actual upstream before considering a launch at
        // the configured port. Readiness must still pass through the Web path.
        const health = await probeThroughGateway();
        if (health !== 'missing-upstream') return health;
        if (!await rust.ensure()) return 'invalid';
        const recovered = await probeThroughGateway();
        return recovered === 'missing-upstream' ? 'invalid' : recovered;
      },
      undefined,
    );

    listener.once('listening', () => {
      if (readyThroughGateway && loopbackHosts.includes(listener.address()?.address)) void readyThroughGateway.ensure();
    });
    listener.once('close', () => {
      if (readyThroughGateway) readyThroughGateway.close();
      if (gateway) gateway.close();
      if (rust) rust.close();
    });

    server.middlewares.use(async (request, response, next) => {
      const address = listener.address();
      const url = request.url ?? '';
      const pathname = url.split('?', 1)[0];
      const isHealth = pathname === localHealthPath && request.method === 'GET';
      if (!address || !loopbackHosts.includes(address.address) ||
          (!isHealth && targetFor(url, proxy) !== gatewayTarget)) return next();
      if (!sameOrigin(request.headers, address.port))
        return reply(response, 403, { code: 'ORIGIN_FORBIDDEN', message: '请求来源未获允许' });
      if (isHealth) {
        if (!readyThroughGateway) return reply(response, 404, { code: 'LOCAL_BACKEND_UNMANAGED' });
        const checking = readyThroughGateway.ensure();
        if (url === localHealthPath + '?wait=1') await checking;
        if (!response.destroyed) return reply(response, 200, { service: 'horosa-local-backend', status: readyThroughGateway.state });
        return;
      }
      // Cross-origin input was rejected above. On this hop Vite is a trusted
      // local server, so another preview port needs no new gateway CORS rule.
      // Model transport retains its separate origin/header checks.
      if (pathname !== '/api/v1/model-transport') delete request.headers.origin;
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
      if (!response.destroyed) next();
    });
  }

  return {
    name: 'horosa-local-backend',
    configureServer(server) { attach(server, server.config.server); },
    configurePreviewServer(server) { attach(server, server.config.preview); },
  };
}
