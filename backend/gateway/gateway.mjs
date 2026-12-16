import http from 'node:http';
import zlib from 'node:zlib';
import { publicCloudV2Route } from '../../shared/api/public-cloud-v2.mjs';
import { isPlainLoopbackHttpOrigin } from '../../scripts/lib/runtime-endpoints.mjs';

const DEFAULT_ORIGINS = 'http://127.0.0.1:5173,http://localhost:5173';
const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]']);
const METHODS = ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'];
const ALLOWED_HEADERS = ['accept', 'authorization', 'content-type', 'x-request-id', 'x-xuanyu-model-transport'];
const EXPOSED_HEADERS = ['x-xuanyu-api-version', 'x-xuanyu-contract-version', 'x-xuanyu-engine-version',
  'x-xuanyu-token-mode', 'x-request-id', 'x-response-time-ms', 'x-xuanyu-transport-not-sent'];
const HOP_HEADERS = new Set(['connection', 'keep-alive', 'proxy-authenticate', 'proxy-authorization',
  'te', 'trailer', 'transfer-encoding', 'upgrade']);

function originOf(raw, label, upstream = false) {
  let url;
  try { url = new URL(raw); } catch { throw new Error(`${label} must be a valid loopback origin`); }
  if (!LOOPBACK_HOSTS.has(url.hostname.toLowerCase()) || url.username || url.password || url.search || url.hash ||
      url.pathname !== '/' || !['http:', ...(upstream ? [] : ['https:'])].includes(url.protocol)) {
    throw new Error(`${label} must be a plain ${upstream ? 'HTTP loopback' : 'loopback'} origin`);
  }
  if (!upstream && raw !== url.origin) throw new Error(`${label} must be a canonical origin`);
  return url.origin;
}

export function loadGatewayConfig(env = process.env) {
  const rawPort = (env.XUANYU_GATEWAY_PORT ?? '8092').trim();
  if (!/^\d+$/.test(rawPort) || Number(rawPort) < 1 || Number(rawPort) > 65535) throw new Error('Invalid gateway port');
  const allowedOrigins = (env.XUANYU_GATEWAY_ALLOWED_ORIGINS ?? DEFAULT_ORIGINS).split(',').map(value => value.trim());
  if (allowedOrigins.some(value => !value)) throw new Error('Invalid allowed origin');
  return {
    port: Number(rawPort),
    rustOrigin: originOf(env.XUANYU_GATEWAY_RUST_ORIGIN ?? 'http://127.0.0.1:8090', 'Rust origin', true),
    cloudOrigin: originOf(env.XUANYU_GATEWAY_ACCOUNT_ORIGIN ?? 'http://127.0.0.1:8091', 'Account origin', true),
    predictOrigin: originOf(env.XUANYU_GATEWAY_PREDICT_ORIGIN ?? 'http://127.0.0.1:19089', 'Legacy predict origin', true),
    skillOrigin: env.XUANYU_GATEWAY_SKILL_ORIGIN?.trim()
      ? originOf(env.XUANYU_GATEWAY_SKILL_ORIGIN.trim(), 'Skill origin', true) : null,
    allowedOrigins: [...new Set(allowedOrigins.map(value => originOf(value, 'Allowed origin')))],
  };
}

function isLocalHost(value) {
  return typeof value === 'string' && /^(?:127\.0\.0\.1|localhost|\[::1\])(?::\d{1,5})?$/i.test(value);
}

function requestPath(value) {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//')) return null;
  const rawPath = value.split('?', 1)[0];
  if (rawPath.includes('\\') || /%(?:2f|5c|2e)/i.test(rawPath) || rawPath.includes('//') ||
      rawPath.split('/').some(segment => segment === '.' || segment === '..')) return null;
  return rawPath;
}

export function cloudPath(path) {
  const prefix = value => path === value || path.startsWith(`${value}/`);
  if (prefix('/api/v1/charts/calculate')) return false;
  return ['/api/v1/auth', '/api/v1/me', '/api/v1/ai', '/api/v1/charts', '/api/v1/products',
    '/api/v1/orders', '/api/v1/payments', '/api/v1/admin', '/api/v1/pc-source'].some(prefix);
}

function cleanHeaders(headers, request = false) {
  const connected = String(headers.connection ?? '').split(',').map(value => value.trim().toLowerCase());
  const out = {};
  for (const [key, value] of Object.entries(headers)) {
    const lower = key.toLowerCase();
    if (value === undefined || HOP_HEADERS.has(lower) || connected.includes(lower) ||
        (request && (['host', 'origin', 'cookie', 'forwarded'].includes(lower) || lower.startsWith('x-forwarded-'))) ||
        (!request && lower.startsWith('access-control-'))) continue;
    out[lower] = value;
  }
  return out;
}

function json(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}

function probe(origin, path) {
  return new Promise(resolve => {
    const url = new URL(origin);
    const req = http.request({ hostname: url.hostname.replace(/^\[|\]$/g, ''), port: url.port || 80, path, method: 'GET' }, res => {
      res.resume();
      resolve(res.statusCode >= 200 && res.statusCode < 300);
    });
    req.setTimeout(1500, () => req.destroy());
    req.on('error', () => resolve(false));
    req.end();
  });
}

function proxy(req, res, origin, resolveNextOrigin) {
  let bufferedBody;
  const method = String(req.method ?? 'GET').toUpperCase();
  const bodyless = method === 'GET' || method === 'HEAD' || method === 'OPTIONS';
  const contentLength = Number(req.headers['content-length'] ?? '');
  const canBufferSmallRetry = !bodyless && Number.isFinite(contentLength) && contentLength >= 0 && contentLength <= 256 * 1024;
  let bufferedPromise;
  if (canBufferSmallRetry) {
    bufferedPromise = (async () => {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      bufferedBody = Buffer.concat(chunks);
      return bufferedBody;
    })();
  }

  const sendTo = (targetOrigin, allowRetry) => {
    if (!isPlainLoopbackHttpOrigin(targetOrigin)) {
      if (!res.headersSent && !res.destroyed) json(res, 502, { code: 'BACKEND_UNAVAILABLE', message: '后端服务暂不可用' });
      return;
    }
    const target = new URL(targetOrigin);
    const headers = cleanHeaders(req.headers, true);
    // The local model endpoint independently validates this browser origin.
    // createGateway has already rejected any origin outside its allowlist.
    if (requestPath(req.url) === '/api/v1/model-transport' && req.headers.origin) headers.origin = req.headers.origin;
    const acceptsGzip = req.method !== 'HEAD' && /\bgzip\b/i.test(String(req.headers['accept-encoding'] ?? ''));
    const upstream = http.request({
      hostname: target.hostname.replace(/^\[|\]$/g, ''), port: target.port || 80,
      method: req.method, path: req.url, headers,
    }, incoming => {
      const resHeaders = cleanHeaders(incoming.headers);
      const vary = String(resHeaders.vary ?? '').split(',').map(value => value.trim()).filter(Boolean);
      if (!vary.some(value => value.toLowerCase() === 'origin')) vary.push('Origin');
      const contentType = String(resHeaders['content-type'] ?? '').toLowerCase();
      const respLen = Number(resHeaders['content-length'] ?? 0);
      const shouldCompress = acceptsGzip
        && (incoming.statusCode || 502) === 200
        && !resHeaders['content-encoding']
        && respLen >= 4096
        && !contentType.startsWith('text/event-stream')
        && (contentType.startsWith('application/json') || contentType.startsWith('text/'));
      if (shouldCompress) {
        delete resHeaders['content-length'];
        resHeaders['content-encoding'] = 'gzip';
        if (!vary.some(value => value.toLowerCase() === 'accept-encoding')) vary.push('Accept-Encoding');
      }
      resHeaders.vary = vary.join(', ');
      res.writeHead(incoming.statusCode || 502, resHeaders);
      incoming.on('aborted', () => res.destroy());
      incoming.on('error', () => res.destroy());
      if (shouldCompress) {
        const gzip = zlib.createGzip({ level: 4 });
        gzip.on('error', () => res.destroy());
        incoming.pipe(gzip).pipe(res);
      } else {
        incoming.pipe(res);
      }
    });
    upstream.on('error', async error => {
      if (allowRetry && error?.code === 'ECONNREFUSED' && !res.headersSent && !res.destroyed &&
          (bodyless || bufferedBody !== undefined) && typeof resolveNextOrigin === 'function') {
        try {
          const nextOrigin = await resolveNextOrigin(targetOrigin);
          if (nextOrigin && nextOrigin !== targetOrigin) {
            sendTo(nextOrigin, false);
            return;
          }
        } catch { /* fall through to 502 */ }
      }
      if (!res.headersSent && !res.destroyed) json(res, 502, { code: 'BACKEND_UNAVAILABLE', message: '后端服务暂不可用' });
      else if (!res.destroyed) res.destroy();
    });
    req.on('aborted', () => upstream.destroy());
    req.on('error', () => upstream.destroy());
    res.on('close', () => { if (!res.writableFinished) upstream.destroy(); });
    if (bufferedBody !== undefined) {
      upstream.end(bufferedBody);
    } else if (bodyless) {
      upstream.end();
    } else if (bufferedPromise) {
      bufferedPromise.then(buf => upstream.end(buf), () => upstream.destroy());
    } else {
      req.pipe(upstream);
    }
  };

  if (bufferedPromise) {
    bufferedPromise.then(() => sendTo(origin, true), () => {
      if (!res.headersSent && !res.destroyed) json(res, 400, { code: 'INVALID_BODY', message: '请求体读取失败' });
    });
    return;
  }
  sendTo(origin, true);
}

export function createGateway(options = {}) {
  let rustOrigin = originOf(options.rustOrigin ?? 'http://127.0.0.1:8090', 'Rust origin', true);
  let cloudOrigin = originOf(options.cloudOrigin ?? 'http://127.0.0.1:8091', 'Account origin', true);
  const predictOrigin = originOf(options.predictOrigin ?? 'http://127.0.0.1:19089', 'Legacy predict origin', true);
  const skillOrigin = options.skillOrigin ? originOf(options.skillOrigin, 'Skill origin', true) : null;
  const resolveUpstreamOrigin = typeof options.resolveUpstreamOrigin === 'function' ? options.resolveUpstreamOrigin : null;
  const origins = new Set((options.allowedOrigins ?? DEFAULT_ORIGINS.split(',')).map(value => originOf(value, 'Allowed origin')));
  const revalidate = async (kind, current) => {
    if (!resolveUpstreamOrigin) return null;
    const candidate = await resolveUpstreamOrigin(kind, current);
    if (!candidate) return null;
    try {
      const normalized = originOf(candidate, `${kind} origin`, true);
      if (kind === 'rust') rustOrigin = normalized;
      else if (kind === 'cloud') cloudOrigin = normalized;
      return normalized;
    } catch {
      return null;
    }
  };
  return http.createServer(async (req, res) => {
    const reject = (status, code, message) => { req.resume(); json(res, status, { code, message }); };
    if (!isLocalHost(req.headers.host)) return reject(403, 'HOST_FORBIDDEN', '仅允许本机访问');
    const origin = req.headers.origin;
    res.setHeader('Vary', 'Origin');
    if (origin && !origins.has(origin)) return reject(403, 'ORIGIN_FORBIDDEN', '请求来源未获允许');
    if (origin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Expose-Headers', EXPOSED_HEADERS.join(', '));
    }
    const path = requestPath(req.url);
    if (!path) return reject(400, 'INVALID_PATH', '请求路径无效');
    if (!METHODS.includes(req.method)) return reject(405, 'METHOD_NOT_ALLOWED', '请求方法不受支持');
    const isV2 = path === '/api/v2' || path.startsWith('/api/v2/');
    const routeMethod = req.method === 'OPTIONS' && origin
      ? String(req.headers['access-control-request-method'] ?? '').toUpperCase()
      : req.method;
    const skillPath = path === '/api/v1/techniques' || path.startsWith('/api/v1/techniques/');
    if (skillPath) {
      const expected = path === '/api/v1/techniques/catalog' ? 'GET' : path === '/api/v1/techniques/run' ? 'POST' : null;
      if (!expected) return reject(404, 'NOT_FOUND', '接口不存在');
      if (routeMethod !== expected) return reject(405, 'METHOD_NOT_ALLOWED', '请求方法不受支持');
      if (!skillOrigin) return reject(503, 'SKILL_NOT_CONFIGURED', 'Horosa Skill试点服务尚未配置');
    }
    // Preflight must not make an unregistered route or method appear available.
    if (isV2 && !publicCloudV2Route(routeMethod, path)) return reject(404, 'NOT_FOUND', '接口不存在');
    if (req.method === 'OPTIONS' && origin) {
      const method = String(req.headers['access-control-request-method'] ?? '').toUpperCase();
      const headers = String(req.headers['access-control-request-headers'] ?? '').split(',').map(value => value.trim().toLowerCase()).filter(Boolean);
      if (!METHODS.includes(method) || headers.some(value => !ALLOWED_HEADERS.includes(value)))
        return reject(403, 'PREFLIGHT_FORBIDDEN', '请求方法或请求头未获允许');
      res.writeHead(204, { 'Access-Control-Allow-Methods': METHODS.join(', '),
        'Access-Control-Allow-Headers': ALLOWED_HEADERS.join(', '), 'Access-Control-Max-Age': '600' });
      return res.end();
    }
    if (path === '/health/live' && req.method === 'GET') return json(res, 200, { status: 'UP', service: 'xuanyu-gateway' });
    if (skillPath) return proxy(req, res, skillOrigin);
    if (path === '/health/ready' && req.method === 'GET') {
      let [rust, cloud] = await Promise.all([probe(rustOrigin, '/health/ready'), probe(cloudOrigin, '/healthz')]);
      if (!rust && resolveUpstreamOrigin) {
        const nextRust = await revalidate('rust', rustOrigin);
        if (nextRust) rust = await probe(nextRust, '/health/ready');
      }
      if (!cloud && resolveUpstreamOrigin) {
        const nextCloud = await revalidate('cloud', cloudOrigin);
        if (nextCloud) cloud = await probe(nextCloud, '/healthz');
      }
      if (res.destroyed) return;
      return json(res, rust && cloud ? 200 : 503, { status: rust && cloud ? 'UP' : 'DOWN',
        services: { rust: rust ? 'up' : 'down', cloud: cloud ? 'up' : 'down' } });
    }
    if (path === '/predict' || path.startsWith('/predict/')) return proxy(req, res, predictOrigin);
    if (isV2) return proxy(req, res, cloudOrigin, cur => revalidate('cloud', cur));
    if (path !== '/api/v1' && !path.startsWith('/api/v1/')) return reject(404, 'NOT_FOUND', '接口不存在');
    const targetKind = cloudPath(path) ? 'cloud' : 'rust';
    return proxy(req, res, targetKind === 'cloud' ? cloudOrigin : rustOrigin, cur => revalidate(targetKind, cur));
  });
}
