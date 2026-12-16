import { afterEach, expect, it, vi } from "vitest";
import * as transport from "../src/api";
afterEach(() => {
  transport.setSession(null);
  vi.unstubAllGlobals();
});
it("public transport ignores identity change and never refreshes", async () => {
  let done!: (r: Response) => void;
  let headers: Headers | undefined;
  vi.stubGlobal("fetch", (_url: string, init: RequestInit) => {
    headers = new Headers(init.headers);
    return new Promise<Response>((r) => {
      done = r;
    });
  });
  const pending = transport.publicApi("/charts/calculate", "POST", {});
  transport.setSession(null);
  done(Response.json({ name: "public" }));
  expect(await pending).toEqual({ name: "public" });
  expect(headers!.has("Authorization")).toBe(false);
});
it("public transport rejects private and nonmatching routes before dispatch", async () => {
  const fetcher = vi.fn();
  vi.stubGlobal("fetch", fetcher);
  for (const [path, method] of [
    ["/charts", "GET"],
    ["/auth/login", "POST"],
    ["/modules?x=1", "GET"],
    ["/health", "POST"],
    ["/charts/calculate/", "POST"],
  ])
    await expect(transport.publicApi(path, method)).rejects.toThrow(/暂不支持/);
  expect(fetcher).not.toHaveBeenCalled();
});
it("cloud conflict carries status and code", async () => {
  vi.stubGlobal("fetch", async () =>
    Response.json(
      { code: "CHART_CONFLICT", message: "记录已更新" },
      { status: 409 },
    ),
  );
  await expect(transport.api("/charts/a", "PATCH", {})).rejects.toMatchObject({
    status: 409,
    code: "CHART_CONFLICT",
  });
});

it("enforces the same UTF-8 request limit on cloud archive saves and edits", async () => {
  const fetcher = vi.fn(async (_url: string, _init: RequestInit) => Response.json({ ok: true }));
  vi.stubGlobal("fetch", fetcher);
  const limit = 3 * 1024 * 1024;
  const emptyBody = JSON.stringify({ value: "" });
  const room = limit - emptyBody.length;
  const value = "藏".repeat(Math.floor(room / 3)) + "a".repeat(room % 3);
  const oversize = { value: value + "a" };

  for (const [path, method] of [["/charts", "POST"], ["/charts/chart-id", "PATCH"]] as const) {
    await expect(transport.api(path, method, { value })).resolves.toEqual({ ok: true });
    expect(new TextEncoder().encode(String(fetcher.mock.lastCall?.[1].body)).byteLength).toBe(limit);
    const sentRequests = fetcher.mock.calls.length;
    await expect(transport.api(path, method, oversize))
      .rejects.toMatchObject({ status: 413, code: "BODY_TOO_LARGE" });
    expect(fetcher).toHaveBeenCalledTimes(sentRequests);
  }

  await expect(transport.localServiceRequest("/archives", "POST", oversize)).resolves.toEqual({ ok: true });
  expect(fetcher).toHaveBeenCalledTimes(3);
});

it('classifies genuine native fetch rejection separately from a received JSON TypeError', async () => {
  vi.stubGlobal('fetch', async () => { throw new TypeError('failed fetch'); });
  await expect(transport.publicApi('/health')).rejects.toMatchObject({ failure: 'unreachable', message: '无法连接服务，请检查网络后重试' });
  vi.stubGlobal('fetch', async () => ({ status: 200, ok: true, json: async () => { throw new TypeError('decoder'); } }));
  await expect(transport.publicApi('/health')).rejects.toMatchObject({ failure: 'unexpected', message: '无法连接服务，请检查网络后重试' });
  vi.stubGlobal('fetch', async () => new Response('{', { headers: { 'content-type': 'application/json' } }));
  await expect(transport.publicApi('/health')).rejects.toMatchObject({ failure: 'invalid-data', message: '服务返回了无效数据，请重试' });
});
it.each([429,500])('keeps received HTTP %s as an upstream ApiError', async status => {
  vi.stubGlobal('fetch', async () => Response.json({ message: 'upstream' }, { status }));
  await expect(transport.publicApi('/health')).rejects.toMatchObject({ name: 'ApiError', status, message: 'upstream' });
});
it('treats a non-JSON proxy 5xx as unreachable and calculates offline-ported kinds locally', async () => {
  // Vite proxy / 反向代理连不上上游时返回 text/plain 5xx，而不是原生 fetch 拒绝。
  vi.stubGlobal('fetch', async () =>
    new Response('Error: connect ECONNREFUSED 127.0.0.1:8088', {
      status: 500,
      headers: { 'content-type': 'text/plain' },
    }),
  );
  const chart: any = await transport.publicApi('/charts/calculate', 'POST', {
    kind: 'bazi',
    name: '离线',
    params: { date: '1990-01-01', time: '12:00:00', zone: '+08:00', latitude: 30, longitude: 120, gender: 'male' },
  });
  expect(chart.kind).toBe('bazi');
  expect(chart.result).toBeTruthy();
});
it('does not let the offline fallback mask a JSON upstream error', async () => {
  vi.stubGlobal('fetch', async () =>
    Response.json({ code: 'CORE_DOWN', message: '核心计算失败' }, { status: 502 }),
  );
  await expect(
    transport.publicApi('/charts/calculate', 'POST', { kind: 'bazi', name: 'x', params: {} }),
  ).rejects.toMatchObject({ name: 'ApiError', status: 502, code: 'CORE_DOWN' });
});

it('auto-wakes the local backend and retries india calculation after transient 502/503 or proxy refusal', async () => {
  for (const firstFailure of [
    () => Response.json({ code: 'LOCAL_BACKEND_UNAVAILABLE', message: '本地计算服务未就绪，请重试。' }, { status: 503 }),
    () => Response.json({ code: 'BACKEND_UNAVAILABLE', message: '后端服务暂不可用' }, { status: 502 }),
    () => new Response('Error: connect ECONNREFUSED 127.0.0.1:8092', { status: 502, headers: { 'content-type': 'text/plain' } }),
  ]) {
    let calcAttempts = 0;
    let wakeCalls = 0;
    vi.stubGlobal('fetch', async (url: string) => {
      if (String(url).includes('/__xuanyu/local-backend')) {
        wakeCalls++;
        expect(String(url)).toContain('wait=1');
        expect(String(url)).toContain('force=1');
        return Response.json({ service: 'xuanyu-local-backend', status: 'ready' });
      }
      calcAttempts++;
      if (calcAttempts === 1) return firstFailure();
      return Response.json({ kind: 'india', name: 'Jyotish', result: { chart: {}, jyotish: {} } });
    });

    const chart: any = await transport.publicApi('/charts/calculate', 'POST', {
      kind: 'india',
      name: 'Jyotish',
      params: { date: '1990-01-01', time: '12:00:00', zone: '+08:00', latitude: 30, longitude: 120 },
    });
    expect(chart.kind).toBe('india');
    expect(wakeCalls).toBe(1);
    expect(calcAttempts).toBe(2);
  }
});

it('reports local backend unavailability truthfully for india instead of misleading offline-mode text on localhost', async () => {
  vi.stubGlobal('fetch', async (url: string) => {
    if (String(url).includes('/__xuanyu/local-backend')) {
      return Response.json({ service: 'xuanyu-local-backend', status: 'unavailable' });
    }
    return Response.json({ code: 'LOCAL_BACKEND_UNAVAILABLE', message: '本地计算服务未就绪，请重试。' }, { status: 503 });
  });
  await expect(
    transport.publicApi('/charts/calculate', 'POST', {
      kind: 'india',
      name: 'Jyotish',
      params: { date: '1990-01-01', time: '12:00:00', zone: '+08:00', latitude: 30, longitude: 120 },
    }),
  ).rejects.toMatchObject({ name: 'ApiError', status: 503, code: 'LOCAL_BACKEND_UNAVAILABLE' });

  // When the local loopback host itself is stopped while online, explain local service startup instead of blaming offline mode.
  vi.stubGlobal('fetch', async () => { throw new TypeError('Failed to fetch'); });
  await expect(
    transport.publicApi('/charts/calculate', 'POST', {
      kind: 'india',
      name: 'Jyotish',
      params: { date: '1990-01-01', time: '12:00:00', zone: '+08:00', latitude: 30, longitude: 120 },
    }),
  ).rejects.toThrow(/本地计算服务未启动|pnpm dev:web/);
});

it("skips local calculation backend status probes when browser WASM calculation is active", async () => {
  vi.resetModules();
  delete window.XUANYU_API_BASE_URL;
  vi.stubEnv("VITE_API_BASE_URL", "");
  vi.stubGlobal("__XUANYU_BROWSER_CALCULATION__", { wasm: { url: "engine/test.wasm" }, ephemeris: [] });
  const fetcher = vi.fn(async (url: string) => {
    if (String(url).includes("storage=1")) {
      return Response.json({ service: "xuanyu-local-backend", status: "unmanaged" });
    }
    return Response.json({ service: "xuanyu-local-backend", status: "unavailable" });
  });
  vi.stubGlobal("fetch", fetcher);
  try {
    const statusApi = await import("../src/platform/localBackendStatus");
    expect(await statusApi.readLocalBackendStatus(new AbortController().signal)).toBeNull();
    expect(await statusApi.wakeLocalBackend(new AbortController().signal)).toBeNull();
    expect(fetcher).not.toHaveBeenCalled();

    expect(await statusApi.readBrowserStorageBackendStatus(new AbortController().signal)).toBe("unmanaged");
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(String(fetcher.mock.calls[0]?.[0])).toContain("/__xuanyu/local-backend?storage=1&wait=1");
  } finally {
    vi.unstubAllEnvs();
    vi.resetModules();
  }
});
