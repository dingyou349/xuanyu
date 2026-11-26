import { lookup as systemLookup } from 'node:dns/promises';
import { request as httpRequest } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { BlockList, isIP } from 'node:net';
import { Readable } from 'node:stream';
import { MODEL_DETAILS_QUERY } from './modelCatalog.js';

type Family = 4 | 6;
type Address = { address: string; family: Family };
export interface PinnedProviderRequest extends Address {
  url: URL;
  servername?: string;
  init: RequestInit;
}
type Lookup = (hostname: string) => Promise<Address[]>;
type Connect = (request: PinnedProviderRequest) => Promise<Response>;
const unavailable = () => new Error('Provider network unavailable');

const privateHttpV4 = new BlockList();
const privateHttpV6 = new BlockList();
const blocked = new BlockList();
for (const [address, bits] of [['10.0.0.0', 8], ['127.0.0.0', 8], ['172.16.0.0', 12], ['192.168.0.0', 16]] as const) {
  privateHttpV4.addSubnet(address, bits, 'ipv4');
  blocked.addSubnet(address, bits, 'ipv4');
}
privateHttpV6.addAddress('::1', 'ipv6');
privateHttpV6.addSubnet('fc00::', 7, 'ipv6');
for (const [address, bits] of [
  ['0.0.0.0', 8], ['100.64.0.0', 10], ['169.254.0.0', 16], ['192.0.0.0', 24], ['192.0.2.0', 24],
  ['192.88.99.0', 24], ['198.18.0.0', 15],
  ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4],
] as const) blocked.addSubnet(address, bits, 'ipv4');
for (const [address, bits] of [['2001::', 23], ['2001:db8::', 32], ['2002::', 16], ['3fff::', 20]] as const)
  blocked.addSubnet(address, bits, 'ipv6');
const globalV6 = new BlockList();
globalV6.addSubnet('2000::', 3, 'ipv6');

function safeAddress(value: Address): boolean {
  const family = isIP(value.address);
  if (family !== value.family) return false;
  if (family === 4) return !blocked.check(value.address, 'ipv4');
  return family === 6 && globalV6.check(value.address, 'ipv6') && !blocked.check(value.address, 'ipv6');
}
function parseUrl(value: string, allowCatalogQuery = false): URL {
  if (typeof value !== 'string' || value.length > 2048 || /[\x00-\x20\x7f\\]/.test(value)) throw unavailable();
  let parsed: URL;
  try { parsed = new URL(value); } catch { throw unavailable(); }
  if ((parsed.protocol !== 'https:' && parsed.protocol !== 'http:') || !parsed.hostname || parsed.username || parsed.password || value.includes('#') ||
      (value.includes('?') && !(allowCatalogQuery && parsed.search === MODEL_DETAILS_QUERY))) throw unavailable();
  return parsed;
}

/** Canonical complete address; retaining a credential requires exactly this value to match. */
export function normalizeProviderBase(value: string): string {
  const parsed = parseUrl(value);
  return parsed.href.replace(/\/+$/, '');
}

async function lookupDefault(hostname: string): Promise<Address[]> {
  const result = await systemLookup(hostname, { all: true, verbatim: true });
  return result.map(row => ({ address: row.address, family: row.family as Family }));
}

async function lookupWithAbort(lookup: Lookup, hostname: string, signal?: AbortSignal | null): Promise<Address[]> {
  if (!signal) return lookup(hostname);
  if (signal.aborted) throw unavailable();
  return await new Promise<Address[]>((resolve, reject) => {
    const abort = () => reject(unavailable());
    signal.addEventListener('abort', abort, { once: true });
    if (signal.aborted) abort();
    Promise.resolve().then(() => lookup(hostname)).then(resolve, reject).finally(() => signal.removeEventListener('abort', abort));
  });
}

/** Connect directly to the approved IP; never use a proxy, pool, redirect or a second DNS lookup. */
async function connectDefault({ url, address, family, servername, init }: PinnedProviderRequest): Promise<Response> {
  const headers = new Headers(init.headers);
  for (const name of headers.keys()) if (!['authorization', 'content-type', 'accept'].includes(name.toLowerCase())) throw unavailable();
  headers.set('host', url.host);
  const body = init.body;
  if (body !== undefined && body !== null && typeof body !== 'string') throw unavailable();
  const tls = url.protocol === 'https:';
  const send = tls ? httpsRequest : httpRequest;
  return await new Promise<Response>((resolve, reject) => {
    const request = send({
      protocol: url.protocol, hostname: address, family, port: url.port || (tls ? 443 : 80),
      path: `${url.pathname}${url.search}`, method: init.method ?? 'GET', headers: Object.fromEntries(headers.entries()),
      agent: false, ...(tls ? { rejectUnauthorized: true, servername } : {}),
      ...(init.signal ? { signal: init.signal } : {}),
    }, response => {
      try {
        const resultHeaders = new Headers();
        for (const [name, value] of Object.entries(response.headers)) {
          if (Array.isArray(value)) for (const item of value) resultHeaders.append(name, item);
          else if (value !== undefined) resultHeaders.set(name, value);
        }
        const status = response.statusCode ?? 502;
        const responseBody = [204, 205, 304].includes(status) ? null : Readable.toWeb(response) as ReadableStream<Uint8Array>;
        resolve(new Response(responseBody, { status, headers: resultHeaders }));
      } catch { response.destroy(); reject(unavailable()); }
    });
    request.on('error', () => reject(unavailable()));
    if (typeof body === 'string') request.write(body);
    request.end();
  });
}

/** Instance-level injectable DNS and socket boundary for isolated tests; production uses the defaults. */
export function createProviderNetwork(options: { lookup?: Lookup; connect?: Connect; allowedHttpBase?: string } = {}) {
  const lookup = options.lookup ?? lookupDefault, connect = options.connect ?? connectDefault;
  const configuredBase = (options.allowedHttpBase ?? process.env.HOROSA_AI_ALLOWED_HTTP_BASE_URL)?.trim();
  let allowedHttpBase: string | undefined;
  if (configuredBase) {
    try { allowedHttpBase = normalizeProviderBase(configuredBase); } catch { /* Invalid settings grant no additional access. */ }
  }
  async function fetchProvider(input: string | URL | Request, init: RequestInit = {}): Promise<Response> {
    if (!(typeof input === 'string' || input instanceof URL) || init.redirect === 'follow') throw unavailable();
    const method = (init.method ?? 'GET').toUpperCase();
    if (method !== 'GET' && method !== 'POST') throw unavailable();
    const url = parseUrl(String(input), method === 'GET');
    const path = method === 'GET' ? '/models' : '/chat/completions';
    if (!url.pathname.endsWith(path)) throw unavailable();
    if (init.signal?.aborted) throw unavailable();
    const hostname = url.hostname.replace(/^\[|\]$/g, '');
    const literalFamily = isIP(hostname);
    const trustedGateway = url.origin === 'https://127.0.0.1:18092' && url.pathname === `/v1${path}`;
    // An operator may authorize one literal private HTTP base, including its port and prefix.
    const trustedHttp = url.protocol === 'http:' && allowedHttpBase === url.origin + url.pathname.slice(0, -path.length) &&
      (literalFamily === 4 ? privateHttpV4.check(hostname, 'ipv4') : literalFamily === 6 && privateHttpV6.check(hostname, 'ipv6'));
    let addresses: Address[];
    try {
      addresses = literalFamily ? [{ address: hostname, family: literalFamily as Family }] : await lookupWithAbort(lookup, hostname, init.signal);
    } catch { throw unavailable(); }
    if (init.signal?.aborted || !addresses.length || addresses.length > 64 ||
      (!trustedGateway && !trustedHttp && addresses.some(row => !safeAddress(row)))) throw unavailable();
    const chosen = addresses[0]!;
    try { return await connect({ url, ...chosen, ...(!literalFamily && url.protocol === 'https:' ? { servername: hostname } : {}), init: { ...init, method } }); }
    catch { throw unavailable(); }
  }
  return { fetch: fetchProvider };
}
