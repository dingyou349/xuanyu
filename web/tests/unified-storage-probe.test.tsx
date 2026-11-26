import { afterEach, beforeEach, expect, it, vi } from "vitest";

const startup = vi.hoisted(() => vi.fn());
vi.mock("../src/platform/localBackendStatus", () => ({ readLocalBackendStatus: startup }));

beforeEach(() => {
  vi.resetModules();
  startup.mockReset().mockResolvedValue(null);
  vi.stubEnv("MODE", "development");
  window.HOROSA_API_BASE_URL = "http://127.0.0.1:8092";
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({
    coreVersion: "rust-engine", storage: { engine: "sqlite", ready: true, id: "local-db" },
  })));
});

afterEach(() => {
  delete window.HOROSA_API_BASE_URL;
  delete (window as any).HOROSA_LOCAL_SERVICE_URL;
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it("统一入口无响应时仍可及时使用显式配置的旧本机服务", async () => {
  vi.useFakeTimers();
  (window as any).HOROSA_LOCAL_SERVICE_URL = "http://127.0.0.1:8090";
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
