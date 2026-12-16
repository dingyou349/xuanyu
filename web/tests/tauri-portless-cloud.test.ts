import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

describe("Tauri cloud requests", () => {
  beforeEach(() => {
    vi.resetModules();
    window.__TAURI_INTERNALS__ = {};
    delete window.XUANYU_API_BASE_URL;
    vi.stubGlobal("fetch", vi.fn());
  });
  afterEach(() => {
    delete window.__TAURI_INTERNALS__;
    delete window.XUANYU_API_BASE_URL;
    vi.unstubAllGlobals();
  });

  it("reports missing cloud configuration before login or server-model streaming", async () => {
    const { api } = await import("../src/api");
    const { streamChatCompletion } = await import("../src/aiModelService");
    await expect(api("/auth/login", "POST", { email: "a@example.test", password: "x" }))
      .rejects.toThrow(/云.*地址/);
    await expect(streamChatCompletion({ mode: "server", accessToken: "fixture", messages: [], onChunk() {} }))
      .rejects.toThrow(/云.*地址/);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("uses a configured remote HTTPS origin for account requests", async () => {
    window.XUANYU_API_BASE_URL = "https://cloud.example.test";
    vi.mocked(fetch).mockResolvedValue(Response.json({ ok: true }));
    const { api } = await import("../src/api");
    expect(await api("/auth/login", "POST", { email: "a@example.test" })).toEqual({ ok: true });
    expect(fetch).toHaveBeenCalledWith("https://cloud.example.test/api/v1/auth/login", expect.any(Object));
  });
});
