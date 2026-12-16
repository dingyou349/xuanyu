import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const native = vi.hoisted(() => vi.fn());
vi.mock("@tauri-apps/api/core", () => ({ invoke: native }));

describe("Tauri local storage without a listening service", () => {
  beforeEach(() => {
    vi.resetModules();
    native.mockReset();
    window.__TAURI_INTERNALS__ = {};
    vi.stubGlobal("fetch", vi.fn(() => { throw new Error("local network request is forbidden"); }));
  });

  afterEach(() => {
    delete window.__TAURI_INTERNALS__;
    vi.unstubAllGlobals();
  });

  it("probes the native database once, even when a legacy service URL is configured", async () => {
    (window as any).XUANYU_LOCAL_SERVICE_URL = "http://127.0.0.1:8090";
    native.mockResolvedValue({ status: 200, data: {
      coreVersion: "rust-engine", storage: { engine: "sqlite", ready: true, id: "device-1" },
    } });
    const storage = await import("../src/storage/serviceStorage");
    expect(await storage.probeLocalStorage()).toBe(true);
    expect(storage.getLocalStorageMode()).toBe("sqlite");
    expect(storage.getLocalStorageIdentity()).toBe("device-1");
    expect(native).toHaveBeenCalledTimes(1);
    expect(native).toHaveBeenCalledWith("local_storage_request", expect.objectContaining({
      method: "GET", path: "/health",
    }));
    expect(fetch).not.toHaveBeenCalled();
    delete (window as any).XUANYU_LOCAL_SERVICE_URL;
  });

  it("preserves status and error codes while routing archive and profile operations to IPC", async () => {
    native.mockImplementation(async (_command, args) => args.path.startsWith("/archives")
      ? { status: 200, data: { items: [{ id: "record-1" }], total: 1 } }
      : { status: 409, data: { code: "VERSION_CONFLICT", message: "资料已发生变化" } });
    const { localServiceRequest, ApiError } = await import("../src/api");
    expect(await localServiceRequest("/archives?search=%E5%B7%A5%E4%BD%9C", "GET", undefined, undefined,
      "http://127.0.0.1:8090")).toEqual({ items: [{ id: "record-1" }], total: 1 });
    await expect(localServiceRequest("/profiles/compare-and-swap", "POST", { expected: [], profiles: [] }))
      .rejects.toMatchObject({ name: "ApiError", status: 409, code: "VERSION_CONFLICT" } satisfies Partial<InstanceType<typeof ApiError>>);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("does not silently switch to a different database if the native store fails", async () => {
    native.mockRejectedValue("SQLite 无法打开");
    const storage = await import("../src/storage/serviceStorage");
    await expect(storage.probeLocalStorage()).rejects.toThrow(/SQLite|本机数据库/);
    expect(storage.getLocalStorageMode()).not.toBe("indexeddb");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("honors a cancelled request without invoking the native database", async () => {
    const { localServiceRequest } = await import("../src/api");
    const controller = new AbortController();
    controller.abort();
    await expect(localServiceRequest("/profiles", "GET", undefined, controller.signal)).rejects.toThrow(/取消/);
    expect(native).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("runs the primary-direction public endpoint inside Tauri", async () => {
    native.mockResolvedValue({ status: 200, data: { ResultCode: 0, Result: { pd: [] } } });
    const { publicApi } = await import("../src/api");
    expect(await publicApi("/predict/pd", "POST", { date: "1990-01-01" }))
      .toEqual({ ResultCode: 0, Result: { pd: [] } });
    expect(native).toHaveBeenCalledWith("predict_pd_native", { body: { date: "1990-01-01" } });
    expect(fetch).not.toHaveBeenCalled();
  });
});
