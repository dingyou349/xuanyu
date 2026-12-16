import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { predictDiceNative } from "../src/platform/dice";
import { fetchTarotCardMeaning } from "../src/platform/tarot/nativeFineGrained";
import { invokeCnyibuNativeRpc } from "../src/renderers/cnyibuNativeRpc";
import { invokeChartRpc } from "../src/platform/tauriBridge";
import { apiRequest } from "../src/platform/contract/api.v1";

describe("统一 API 地址", () => {
  beforeEach(() => {
    delete window.__TAURI_INTERNALS__;
    delete window.__TAURI__;
    window.XUANYU_API_BASE_URL = "https://api.example.test/";
    vi.stubGlobal("fetch", vi.fn(async (_url: string, init?: RequestInit) => {
      const body = init?.body ? JSON.parse(String(init.body)) : {};
      if (body.endpoint === "tarot/card-meaning") {
        return Response.json({ ResultCode: 0, Result: { cardId: 1, meaning: "牌义" } });
      }
      return Response.json({ ResultCode: 0, Result: {}, chart: {} });
    }));
  });

  afterEach(() => {
    delete window.XUANYU_API_BASE_URL;
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("骰子、塔罗与策天请求使用同一个配置的入口", async () => {
    await predictDiceNative({ date: "2000-01-01", time: "12:00", zone: "+08:00", lat: "0", lon: "0", planet: "sun", sign: "aries", house: 1 });
    await fetchTarotCardMeaning({ cardId: 1 });
    await invokeCnyibuNativeRpc("mingother/cetian/full-chart", { method: "get", params: {} });
    expect(vi.mocked(fetch).mock.calls.map(([url]) => url)).toEqual([
      "https://api.example.test/api/v1/predict/dice",
      "https://api.example.test/api/v1/predict/native",
      "https://api.example.test/api/v1/predict/native",
    ]);
  });

  it("没有壳注入地址时，计算入口使用 Vite 配置地址", async () => {
    delete window.XUANYU_API_BASE_URL;
    vi.stubEnv("VITE_API_BASE_URL", "https://gateway.example.test/");
    await invokeChartRpc("qimen", {});
    expect(fetch).toHaveBeenCalledWith("https://gateway.example.test/api/v1/chart-rpc", expect.any(Object));
  });

  it("生成的契约客户端也使用配置的统一入口", async () => {
    await apiRequest("getModules");
    expect(fetch).toHaveBeenCalledWith("https://api.example.test/api/v1/modules", expect.any(Object));
  });
});
