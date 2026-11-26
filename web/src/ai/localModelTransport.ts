/** The local service is optional; cloud pages and native apps keep their own transport. */
export interface LocalModelTransportEnvironment {
  pageOrigin: string;
  localServiceOrigin: string | null;
  fetcher: typeof fetch;
  beforeDispatch?: () => void;
}

function localTransportUrl(environment: LocalModelTransportEnvironment): string | null {
  if (!['http://127.0.0.1:5173', 'http://localhost:5173'].includes(environment.pageOrigin)) return null;
  const origin = environment.localServiceOrigin ?? environment.pageOrigin;
  try {
    const url = new URL(origin);
    if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost'].includes(url.hostname) ||
        url.username || url.password || !url.port || url.pathname !== '/' || url.search || url.hash) return null;
    return `${url.origin}/api/v1/model-transport`;
  } catch { return null; }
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
      available = result?.service === 'horosa-local-model-transport' && result?.version === 1 &&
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
    headers: { 'Content-Type': 'application/json', 'X-Horosa-Model-Transport': '1' },
    body: JSON.stringify(isList ? { url, method: 'GET', headers } : { url, headers, body }),
  });
  // This marker is emitted only before the local service contacts the target;
  // it never forwards an upstream header with this name.
  if (response.status === 400 && response.headers.get('X-Horosa-Transport-Not-Sent') === '1') {
    abortIfNeeded(init.signal);
    return dispatch(url, init);
  }
  return response;
}
