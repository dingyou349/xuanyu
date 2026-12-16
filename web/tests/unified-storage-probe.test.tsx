// @vitest-environment-options {"url":"http://127.0.0.1:5176"}
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const startup = vi.hoisted(() => vi.fn());
vi.mock("../src/platform/localBackendStatus", async (importOriginal) => ({
  ...await importOriginal<typeof import("../src/platform/localBackendStatus")>(),
  readLocalBackendStatus: startup,
}));

beforeEach(() => {
  vi.resetModules();
  startup.mockReset().mockResolvedValue(null);
  vi.stubEnv("MODE", "development");
  window.XUANYU_API_BASE_URL = "http://127.0.0.1:8092";
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({
    coreVersion: "rust-engine", storage: { engine: "sqlite", ready: true, id: "local-db" },
  })));
});

afterEach(() => {
  delete window.XUANYU_API_BASE_URL;
  delete (window as any).XUANYU_LOCAL_SERVICE_URL;
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it.each([
  [{ engine: "sqlite", ready: true, id: "local-db" }, true, "sqlite", "local-db"],
  [{ engine: "sqlite", ready: false }, false, "indexeddb", null],
  [undefined, false, "indexeddb", null],
] as const)("WebAssembly 预览使用同源健康检查选择存储（%j）", async (health, found, mode, identity) => {
  delete window.XUANYU_API_BASE_URL;
  vi.stubEnv("VITE_API_BASE_URL", "");
  vi.stubGlobal("__XUANYU_BROWSER_CALCULATION__", { wasm: { url: "engine/test.wasm" }, ephemeris: [] });
  vi.mocked(fetch).mockImplementation(async (url) => {
    if (url === "/__xuanyu/local-backend?storage=1&wait=1") {
      return Response.json({ service: "xuanyu-local-backend", status: "unmanaged" });
    }
    return Response.json(health ? { coreVersion: "rust-engine", storage: health } : { status: "ok" });
  });
  const storage = await import("../src/storage/serviceStorage");
  expect(await storage.probeLocalStorage()).toBe(found);
  expect(storage.getLocalStorageMode()).toBe(mode);
  expect(storage.getLocalStorageIdentity()).toBe(identity);
  expect(vi.mocked(fetch).mock.calls.map(([url]) => url)).toEqual([
    "/__xuanyu/local-backend?storage=1&wait=1", "/api/v1/health",
  ]);
});

it.each([
  ["Web 静态预览", false, ["/__xuanyu/local-backend?storage=1&wait=1"]],
  ["移动安装包", true, []],
] as const)("%s 在没有本机网关时继续用浏览器存储", async (_label, mobile, requests) => {
  delete window.XUANYU_API_BASE_URL;
  vi.stubEnv("VITE_API_BASE_URL", "");
  vi.stubGlobal("__XUANYU_BROWSER_CALCULATION__", { wasm: { url: "engine/test.wasm" }, ephemeris: [] });
  if (mobile) vi.stubGlobal("XUANYU_NATIVE_DEBUG", false);
  vi.mocked(fetch).mockResolvedValue(Response.json({ code: "LOCAL_BACKEND_UNMANAGED" }, { status: 404 }));
  const storage = await import("../src/storage/serviceStorage");
  expect(await storage.probeLocalStorage()).toBe(false);
  expect(storage.getLocalStorageMode()).toBe("indexeddb");
  expect(vi.mocked(fetch).mock.calls.map(([url]) => url)).toEqual(requests);
});

it("WebAssembly 预览等待受托管 SQLite 恢复后重试", async () => {
  delete window.XUANYU_API_BASE_URL;
  vi.stubEnv("VITE_API_BASE_URL", "");
  vi.stubGlobal("__XUANYU_BROWSER_CALCULATION__", { wasm: { url: "engine/test.wasm" }, ephemeris: [] });
  vi.mocked(fetch)
    .mockResolvedValueOnce(Response.json({ service: "xuanyu-local-backend", status: "unavailable" }))
    .mockResolvedValueOnce(Response.json({ service: "xuanyu-local-backend", status: "ready" }));
  const storage = await import("../src/storage/serviceStorage");
  await expect(storage.probeLocalStorage()).rejects.toThrow("本地计算服务未就绪");
  expect(storage.getLocalStorageMode()).toBe("detecting");
  expect(await storage.probeLocalStorage()).toBe(true);
  expect(storage.getLocalStorageIdentity()).toBe("local-db");
});

it("统一入口无响应时仍可及时使用显式配置的旧本机服务", async () => {
  vi.useFakeTimers();
  (window as any).XUANYU_LOCAL_SERVICE_URL = "http://127.0.0.1:8090";
  vi.mocked(fetch).mockImplementation(async (url) => {
    if (String(url).includes(":8092")) return new Promise<Response>(() => {});
    return Response.json({ coreVersion: "rust-engine", storage: { engine: "sqlite", ready: true, id: "legacy-db" } });
  });
  const storage = await import("../src/storage/serviceStorage");
  const result = storage.probeLocalStorage();
  await vi.advanceTimersByTimeAsync(2500);
  expect(await result).toBe(true);
  expect(storage.getLocalStorageIdentity()).toBe("legacy-db");
  expect(vi.mocked(fetch).mock.calls.map(([url]) => url)).toEqual([
    "http://127.0.0.1:8092/api/v1/health", "http://127.0.0.1:8090/api/v1/health",
  ]);
});

it("本机档案通过配置的统一入口探测，不并行直连 Rust 端口", async () => {
  const storage = await import("../src/storage/serviceStorage");
  expect(await storage.probeLocalStorage()).toBe(true);
  expect(storage.getLocalStorageIdentity()).toBe("local-db");
  expect(vi.mocked(fetch).mock.calls.map(([url]) => url)).toEqual(["http://127.0.0.1:8092/api/v1/health"]);
});

it("Web 托管冷启动超过旧探测窗口时继续等待 SQLite", async () => {
  vi.useFakeTimers();
  let ready!: (status: string) => void;
  startup.mockImplementation(() => new Promise(resolve => { ready = resolve; }));
  const storage = await import("../src/storage/serviceStorage");
  const result = storage.probeLocalStorage();
  await vi.advanceTimersByTimeAsync(5000);
  expect(storage.getLocalStorageMode()).toBe("detecting");
  expect(fetch).not.toHaveBeenCalled();
  ready("ready");
  expect(await result).toBe(true);
  expect(storage.getLocalStorageIdentity()).toBe("local-db");
});

it("Web 托管启动失败后可以重新探测，不把该会话提前锁定到浏览器存储", async () => {
  startup.mockResolvedValueOnce("unavailable").mockResolvedValueOnce("ready");
  const storage = await import("../src/storage/serviceStorage");
  await expect(storage.probeLocalStorage()).rejects.toThrow("本地计算服务未就绪");
  expect(storage.getLocalStorageMode()).toBe("detecting");
  expect(await storage.probeLocalStorage()).toBe(true);
  expect(storage.getLocalStorageMode()).toBe("sqlite");
});
