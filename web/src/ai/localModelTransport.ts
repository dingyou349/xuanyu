/** The local service is optional; cloud pages and native apps keep their own transport. */
export interface LocalModelTransportEnvironment {
  pageOrigin: string;
  localServiceOrigin: string | null;
  fetcher: typeof fetch;
  beforeDispatch?: () => void;
}

const TRUSTED_DEV_PAGE_ORIGINS = new Set([
  'http://127.0.0.1:5173',
  'http://localhost:5173',
  'http://127.0.0.1:5174',
  'http://localhost:5174',
  'http://127.0.0.1:4173',
  'http://localhost:4173',
]);

function isLoopbackHttpOrigin(origin: string): boolean {
  try {
    const url = new URL(origin);
    return url.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(url.hostname) &&
      !url.username && !url.password && Boolean(url.port) && url.pathname === '/' && !url.search && !url.hash;
  } catch { return false; }
}

function localTransportUrl(environment: LocalModelTransportEnvironment): string | null {
  if (!TRUSTED_DEV_PAGE_ORIGINS.has(environment.pageOrigin)) return null;
  const origin = environment.localServiceOrigin ?? environment.pageOrigin;
  if (!isLoopbackHttpOrigin(origin)) return null;
  return `${new URL(origin).origin}/api/v1/model-transport`;
}

function abortIfNeeded(signal?: AbortSignal | null): void {
  if (signal?.aborted) throw new DOMException('请求已取消', 'AbortError');
}

/** Select before sending: never repeat a model POST after a transport failure. */
export async function requestCustomModel(url: string, init: RequestInit, environment: LocalModelTransportEnvironment): Promise<Response> {
  function dispatch(destination: string, request: RequestInit) {
    abortIfNeeded(request.signal);
    environment.beforeDispatch?.();
    return environment.fetcher(destination, request);
  }

  const transport = localTransportUrl(environment);
  const isList = init.method === 'GET' && !init.body;
  if (!transport || (!isList && (init.method !== 'POST' || typeof init.body !== 'string'))) return dispatch(url, init);
  let body: unknown;
  if (!isList) {
    try { body = JSON.parse(init.body as string); } catch { return dispatch(url, init); }
    if (!body || typeof body !== 'object' || Array.isArray(body)) return dispatch(url, init);
  }
  abortIfNeeded(init.signal);
  let available = false;
  const probeController = new AbortController();
  const cancelProbe = () => probeController.abort();
  init.signal?.addEventListener('abort', cancelProbe, { once: true });
  const probeTimeout = setTimeout(cancelProbe, 1200);
  try {
    const response = await environment.fetcher(transport, { method: 'GET', signal: probeController.signal,
      credentials: 'omit', cache: 'no-store', redirect: 'error' });
    if (response.ok) {
      const result = await response.json();
      available = result?.service === 'xuanyu-local-model-transport' && result?.version === 1 &&
        (!isList || (Array.isArray(result?.methods) && result.methods.includes('GET')));
    }
  } catch { abortIfNeeded(init.signal); }
  finally { clearTimeout(probeTimeout); init.signal?.removeEventListener('abort', cancelProbe); }
  abortIfNeeded(init.signal);
  if (!available) return dispatch(url, init);
  const headers: Record<string, string> = {};
  new Headers(init.headers).forEach((value, key) => { if (key !== 'content-type') headers[key] = value; });
  const response = await dispatch(transport, {
    method: 'POST', signal: init.signal, credentials: 'omit', cache: 'no-store', redirect: 'error',
    headers: { 'Content-Type': 'application/json', 'X-Xuanyu-Model-Transport': '1' },
    body: JSON.stringify(isList ? { url, method: 'GET', headers } : { url, headers, body }),
  });
  // This marker is emitted only before the local service contacts the target;
  // it never forwards an upstream header with this name.
  if (response.status === 400 && response.headers.get('X-Xuanyu-Transport-Not-Sent') === '1') {
    const rejectReason = response.headers.get('X-Xuanyu-Transport-Reason');
    abortIfNeeded(init.signal);
    try {
      return await dispatch(url, init);
    } catch (directError) {
      abortIfNeeded(init.signal);
      if (rejectReason === 'fake-ip-blocked') {
        throw new Error(
          '检测到本机代理软件的虚拟网卡接管了局域网地址，导致无法连接本地 AI 服务。请将 127.0.0.1 / localhost 加入代理直连白名单，或关闭系统代理 / 虚拟网卡模式后重试。',
          { cause: directError },
        );
      }
      throw directError;
    }
  }
  return response;
}
