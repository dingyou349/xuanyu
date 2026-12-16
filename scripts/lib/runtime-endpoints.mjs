/**
 * Shared local runtime endpoint discovery, port conflict detection, and safe port fallback.
 *
 * Security invariants:
 * - Never kills or replaces unknown third-party processes holding a port.
 * - Rejects non-loopback, non-HTTP, credential-bearing, or workspace-mismatched manifests.
 * - Always probes live service health before reusing or routing traffic to any endpoint.
 */
import { randomUUID } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';

export const MANIFEST_SCHEMA = 1;
export const DEFAULT_FALLBACK_RANGE = 20;
const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]', '::1']);
const SERVICE_NAME_RE = /^[a-z0-9-]+$/;

export function normalizeWorkspace(workspace) {
  if (typeof workspace !== 'string' || !workspace.trim()) return '';
  let resolved = path.resolve(workspace.trim()).replace(/[\\/]+$/, '');
  if (process.platform === 'win32') resolved = resolved.toLowerCase();
  return resolved;
}

export function endpointDir(workspace) {
  if (!workspace) throw new Error('workspace is required');
  return path.join(path.resolve(workspace), '.data', 'runtime', 'endpoints');
}

export function endpointFilePath(workspace, service) {
  if (!SERVICE_NAME_RE.test(String(service ?? ''))) {
    throw new Error(`invalid runtime service name: ${service}`);
  }
  return path.join(endpointDir(workspace), `${service}.json`);
}

export function parseToggleEnv(raw, defaultValue = true) {
  if (raw === undefined || raw === null || String(raw).trim() === '') return defaultValue;
  const val = String(raw).trim().toLowerCase();
  if (val === '1' || val === 'true' || val === 'on' || val === 'yes') return true;
  if (val === '0' || val === 'false' || val === 'off' || val === 'no') return false;
  return defaultValue;
}

export function parseFallbackRangeEnv(raw, defaultRange = DEFAULT_FALLBACK_RANGE) {
  if (raw === undefined || raw === null || String(raw).trim() === '') return defaultRange;
  const num = Number(String(raw).trim());
  if (!Number.isInteger(num) || num < 0 || num > 1000) return defaultRange;
  return num;
}

export function isPlainLoopbackHttpOrigin(raw) {
  if (typeof raw !== 'string') return false;
  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'http:') return false;
  if (!LOOPBACK_HOSTS.has(parsed.hostname.toLowerCase())) return false;
  if (parsed.username || parsed.password || parsed.search || parsed.hash || parsed.pathname !== '/') {
    return false;
  }
  if (!parsed.port) return false;
  const portNum = Number(parsed.port);
  return Number.isInteger(portNum) && portNum >= 1 && portNum <= 65535 && raw === parsed.origin;
}

export function isPidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error?.code === 'EPERM';
  }
}

export function validateEndpointRecord(record, { service, workspace } = {}) {
  if (!record || typeof record !== 'object' || Array.isArray(record)) return false;
  if (record.schema !== MANIFEST_SCHEMA) return false;
  if (typeof record.service !== 'string' || !SERVICE_NAME_RE.test(record.service)) return false;
  if (service && record.service !== service) return false;
  if (typeof record.instanceId !== 'string' || !record.instanceId.trim()) return false;
  if (!Number.isInteger(record.pid) || record.pid <= 0) return false;
  if (!Number.isInteger(record.port) || record.port < 0 || record.port > 65535) return false;
  if (record.preferredPort !== undefined && (!Number.isInteger(record.preferredPort) || record.preferredPort < 0 || record.preferredPort > 65535)) {
    return false;
  }
  if (workspace && record.workspace) {
    if (normalizeWorkspace(record.workspace) !== normalizeWorkspace(workspace)) return false;
  }
  const hasOrigin = typeof record.origin === 'string' && record.origin.length > 0;
  const hasUnix = typeof record.unixSocket === 'string' && record.unixSocket.trim().length > 0;
  if (!hasOrigin && !hasUnix) return false;
  if (hasOrigin) {
    if (!isPlainLoopbackHttpOrigin(record.origin)) return false;
    const originPort = Number(new URL(record.origin).port);
    if (originPort !== record.port) return false;
  }
  return true;
}

export function readValidEndpoint(filePath, { service, workspace, checkPid = true } = {}) {
  try {
    if (!existsSync(filePath)) return null;
    const raw = readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw);
    if (!validateEndpointRecord(parsed, { service, workspace })) return null;
    if (checkPid && !isPidAlive(parsed.pid)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function writeEndpointAtomic(filePath, record) {
  if (!validateEndpointRecord(record, {})) {
    throw new Error('refusing to write invalid runtime endpoint manifest');
  }
  const dir = path.dirname(filePath);
  mkdirSync(dir, { recursive: true });
  const tmpPath = path.join(dir, `.${path.basename(filePath)}.${process.pid}.${randomUUID().slice(0, 8)}.tmp`);
  try {
    writeFileSync(tmpPath, JSON.stringify(record, null, 2) + '\n', { encoding: 'utf8', mode: 0o600 });
    renameSync(tmpPath, filePath);
  } catch (error) {
    try { unlinkSync(tmpPath); } catch { /* ignore */ }
    throw error;
  }
}

export function removeEndpointIfOwned(filePath, { instanceId, pid } = {}) {
  if (!filePath || !instanceId) return false;
  try {
    if (!existsSync(filePath)) return false;
    const raw = JSON.parse(readFileSync(filePath, 'utf8'));
    if (raw?.instanceId !== instanceId) return false;
    if (pid !== undefined && raw?.pid !== pid) return false;
    unlinkSync(filePath);
    return true;
  } catch {
    return false;
  }
}

function canListenOnHost(host, port) {
  return new Promise(resolve => {
    const server = net.createServer();
    server.unref();
    let settled = false;
    const finish = ok => {
      if (settled) return;
      settled = true;
      resolve(ok);
    };
    server.once('error', error => {
      if (host === '::1' && (error.code === 'EAFNOSUPPORT' || error.code === 'EADDRNOTAVAIL')) {
        finish(true);
        return;
      }
      finish(false);
    });
    try {
      server.listen({ host, port, exclusive: true, ipv6Only: host === '::1' }, () => {
        server.close(() => finish(true));
      });
    } catch {
      finish(false);
    }
  });
}

export async function isLoopbackPortFree(port) {
  if (!Number.isInteger(port) || port < 1 || port > 65535) return false;
  const v4 = await canListenOnHost('127.0.0.1', port);
  if (!v4) return false;
  return canListenOnHost('::1', port);
}

function allocateEphemeralLoopbackPort(host = '127.0.0.1', exclude = new Set()) {
  return new Promise((resolve, reject) => {
    const tryOnce = attempt => {
      const server = net.createServer();
      server.unref();
      server.once('error', reject);
      server.listen({ host, port: 0, exclusive: true }, () => {
        const addr = server.address();
        const port = typeof addr === 'object' && addr ? addr.port : 0;
        server.close(err => {
          if (err) { reject(err); return; }
          if (exclude.has(port) && attempt < 5) {
            tryOnce(attempt + 1);
            return;
          }
          resolve(port);
        });
      });
    };
    tryOnce(0);
  });
}

export async function findAvailablePort(
  preferredPort,
  { fallback = true, range = DEFAULT_FALLBACK_RANGE, allowEphemeral = true, exclude = new Set() } = {},
) {
  const excluded = exclude instanceof Set ? exclude : new Set(exclude ?? []);
  if (!Number.isInteger(preferredPort) || preferredPort < 1 || preferredPort > 65535) {
    throw new Error(`Invalid preferredPort: ${preferredPort}`);
  }
  if (!excluded.has(preferredPort) && await isLoopbackPortFree(preferredPort)) {
    return preferredPort;
  }
  if (!fallback) return null;

  const maxPort = Math.min(65535, preferredPort + Math.max(0, Number(range) || 0));
  for (let candidate = preferredPort + 1; candidate <= maxPort; candidate++) {
    if (excluded.has(candidate)) continue;
    if (await isLoopbackPortFree(candidate)) return candidate;
  }
  if (!allowEphemeral) return null;
  const eph = await allocateEphemeralLoopbackPort('127.0.0.1', excluded);
  if (!await isLoopbackPortFree(eph)) {
    throw new Error(`ephemeral port ${eph} became busy before acquisition`);
  }
  return eph;
}

function httpGetJson(origin, reqPath, headers = {}, timeoutMs = 1500) {
  return new Promise(resolve => {
    let url;
    try {
      url = new URL(origin);
    } catch {
      resolve({ status: 0, state: 'invalid', data: null });
      return;
    }
    const hostname = url.hostname.replace(/^\[|\]$/g, '');
    const port = Number(url.port) || 80;
    const req = http.request({
      hostname,
      port,
      path: reqPath,
      method: 'GET',
      headers: { Accept: 'application/json', ...headers },
    }, res => {
      const contentType = String(res.headers['content-type'] ?? '');
      const chunks = [];
      let total = 0;
      res.on('data', chunk => {
        total += chunk.length;
        if (total <= 64 * 1024) chunks.push(chunk);
      });
      res.on('end', () => {
        if (!contentType.includes('application/json')) {
          resolve({ status: res.statusCode ?? 0, state: 'invalid', data: null });
          return;
        }
        try {
          const data = JSON.parse(Buffer.concat(chunks).toString('utf8'));
          resolve({ status: res.statusCode ?? 0, state: 'ok', data });
        } catch {
          resolve({ status: res.statusCode ?? 0, state: 'invalid', data: null });
        }
      });
    });
    req.setTimeout(timeoutMs, () => {
      req.destroy(new Error('ETIMEDOUT'));
    });
    req.on('error', error => {
      if (error.code === 'ECONNREFUSED') resolve({ status: 0, state: 'absent', data: null });
      else if (error.message === 'ETIMEDOUT' || error.code === 'ETIMEDOUT') resolve({ status: 0, state: 'waiting', data: null });
      else resolve({ status: 0, state: 'invalid', data: null });
    });
    req.end();
  });
}

export async function probeServiceHealth(service, origin, timeoutMs = 1500) {
  if (!isPlainLoopbackHttpOrigin(origin)) return 'invalid';

  if (service === 'rust') {
    const res = await httpGetJson(origin, '/health/ready', {}, timeoutMs);
    if (res.state !== 'ok') return res.state;
    const d = res.data;
    if (res.status === 200 && d?.readiness === true && d.ephemeris === 'ready' && d.storage === 'ready') return 'ready';
    if (res.status === 503 && d?.readiness === false) return 'waiting';
    return 'invalid';
  }

  if (service === 'gateway') {
    const live = await httpGetJson(origin, '/health/live', {}, timeoutMs);
    if (live.state === 'absent' || live.state === 'waiting') return live.state;
    if (live.state === 'ok' && live.status === 200 && live.data?.status === 'UP') {
      if (live.data.service === 'xuanyu-gateway') return 'ready';
      if (live.data.service !== undefined) return 'invalid';
    }
    const ready = await httpGetJson(origin, '/health/ready', {}, timeoutMs);
    if (ready.state !== 'ok') return ready.state;
    if ((ready.status === 200 || ready.status === 503) &&
        ['up', 'down'].includes(ready.data?.services?.rust) &&
        ['up', 'down'].includes(ready.data?.services?.cloud)) {
      return 'ready';
    }
    return 'invalid';
  }

  if (service === 'xuanyu-cloud') {
    const h = await httpGetJson(origin, '/api/v1/health', {
      Host: 'api.xuanyu.app',
      'CF-Connecting-IP': '127.0.0.1',
    }, timeoutMs);
    if (h.state === 'absent' || h.state === 'waiting') return h.state;
    if (h.state === 'ok' && h.status === 200 && h.data?.status === 'UP' && h.data?.apiVersion === 'v1') {
      return 'ready';
    }
    const hz = await httpGetJson(origin, '/healthz', {}, timeoutMs);
    if (hz.state !== 'ok') return hz.state;
    if (hz.status === 200 && hz.data?.status === 'ok' && typeof hz.data?.go === 'string') return 'ready';
    if (hz.status === 503) return 'waiting';
    return 'invalid';
  }

  return 'invalid';
}

export async function discoverHealthyEndpoint(workspace, service, preferredOrigin, { services } = {}) {
  const candidates = [];
  const checkServices = Array.isArray(services) && services.length > 0 ? services : [service];

  if (preferredOrigin && isPlainLoopbackHttpOrigin(preferredOrigin)) {
    for (const svc of checkServices) {
      if (await probeServiceHealth(svc, preferredOrigin) === 'ready') {
        return { service: svc, origin: preferredOrigin, drifted: false, source: 'preferred' };
      }
    }
  }

  if (workspace) {
    for (const svc of checkServices) {
      const manifest = readValidEndpoint(endpointFilePath(workspace, svc), {
        service: svc,
        workspace,
        checkPid: true,
      });
      if (!manifest?.origin) continue;
      candidates.push({ svc, manifest });
    }
    for (const { svc, manifest } of candidates) {
      if (await probeServiceHealth(svc, manifest.origin) === 'ready') {
        return {
          service: svc,
          origin: manifest.origin,
          port: manifest.port,
          preferredPort: manifest.preferredPort,
          drifted: manifest.origin !== preferredOrigin,
          source: 'manifest',
          manifest,
        };
      }
    }
  }
  return null;
}

export async function resolveOrAllocateEndpoint(
  workspace,
  service,
  preferredPort,
  { replace = false, fallback = true, range = DEFAULT_FALLBACK_RANGE, allowEphemeral = true, exclude = new Set() } = {},
) {
  const preferredOrigin = `http://127.0.0.1:${preferredPort}`;
  const filePath = workspace ? endpointFilePath(workspace, service) : null;
  const manifest = filePath ? readValidEndpoint(filePath, { service, workspace, checkPid: true }) : null;

  if (!replace) {
    if (await probeServiceHealth(service, preferredOrigin) === 'ready') {
      return { action: 'reuse', service, port: preferredPort, origin: preferredOrigin, drifted: false, record: manifest };
    }
    if (manifest?.origin && manifest.origin !== preferredOrigin) {
      if (await probeServiceHealth(service, manifest.origin) === 'ready') {
        return {
          action: 'reuse',
          service,
          port: manifest.port,
          origin: manifest.origin,
          drifted: manifest.port !== preferredPort,
          record: manifest,
        };
      }
    }
  }

  const excluded = exclude instanceof Set ? new Set(exclude) : new Set(exclude ?? []);
  // If preferred port responds to a healthy same service under replace mode, keep it as candidate
  // so run-owned --replace can reclaim only its own port; otherwise skip ports occupied by third-party listeners.
  const port = await findAvailablePort(preferredPort, { fallback, range, allowEphemeral, exclude: excluded });
  if (port === null) {
    throw new Error(`Port ${preferredPort} for ${service} is unavailable and fallback is disabled or exhausted`);
  }
  return {
    action: 'launch',
    service,
    port,
    preferredPort,
    origin: `http://127.0.0.1:${port}`,
    drifted: port !== preferredPort,
    endpointFile: filePath,
  };
}
