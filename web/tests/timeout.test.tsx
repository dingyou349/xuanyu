import { afterEach, it, expect, vi } from "vitest";
import { api } from "../src/api";
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
it("请求超过45秒时取消并提供可重试错误", async () => {
  vi.useFakeTimers();
  vi.stubGlobal(
    "fetch",
    (_url: string, init: RequestInit) =>
      new Promise((_resolve, reject) =>
        init.signal?.addEventListener("abort", () => reject(Error("aborted"))),
      ),
  );
  const result = api("/health").catch((e) => e.message);
  await vi.advanceTimersByTimeAsync(45000);
  expect(await result).toBe("请求超时，请检查网络后重试");
  vi.useRealTimers();
});
it("收到头部后正文停滞仍在45秒取消", async () => {
  vi.useFakeTimers();
  vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => ({
    status: 200,
    ok: true,
    json: () =>
      new Promise((_resolve, reject) =>
        init.signal?.addEventListener("abort", () =>
          reject(new DOMException("aborted", "AbortError")),
        ),
      ),
  }));
  let settled = false;
  const result = api("/health").catch((e) => {
    settled = true;
    return e.message;
  });
  await vi.advanceTimersByTimeAsync(45000);
  expect(settled).toBe(true);
  expect(await result).toBe("请求超时，请检查网络后重试");
});
it("HTTP200无效JSON不能冒充成功DTO", async () => {
  vi.stubGlobal("fetch", async () => new Response("{broken", { status: 200 }));
  await expect(api("/charts")).rejects.toThrow(/无效数据/);
});
it("正文读取失败显示可重试的网络错误", async () => {
  vi.stubGlobal("fetch", async () => ({
    status: 200,
    ok: true,
    json: async () => {
      throw new TypeError("disconnected");
    },
  }));
  await expect(api("/charts")).rejects.toThrow(/检查网络后重试/);
});
