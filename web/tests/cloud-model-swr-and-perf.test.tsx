// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AIPanel } from "../src/AIPanel";
import { ApiError, apiV2, apiV2Stream, applicationApiBase, setSession } from "../src/api";
import { clearAgentChartCache, getCachedOrComputeChart } from "../src/ai/agent/chartResultCache";
import { executeApiV2Stream } from "../src/ai/agent/v2StreamTransport";
import { writeServerCatalogSnapshot } from "../src/ai/serverCatalogCache";
import type { Chart, Session } from "../src/types";

vi.mock("../src/api", async (original) => ({
  ...(await original<typeof import("../src/api")>()),
  apiV2: vi.fn(),
  apiV2Stream: vi.fn(
    async () =>
      new Response('data: {"choices":[{"delta":{"content":"云端秒回测试成功"}}]}\n\ndata: [DONE]\n\n', {
        status: 200,
      }),
  ),
}));

const SESSION: Session = {
  accessToken: "swr-access",
  refreshToken: "swr-refresh",
  expiresIn: 600,
  user: {
    id: "swr-user-1",
    email: "swr@example.test",
    displayName: "SWR测试用户",
    role: "USER",
    status: "ACTIVE",
  },
};

function makeModelItem(id: string, displayName: string, isDefault: boolean) {
  return {
    id,
    displayName,
    description: null,
    available: true,
    supportsChat: true,
    supportsAnalysis: true,
    maxOutputTokens: 8192,
    isDefault,
    freeAllowed: true,
    creditMultiplier: 0,
    freeUnitsRequired: 0,
    freeDailyLimit: 1_000_000,
    freeUsed: 0,
    freeRemaining: 1_000_000,
    bonusUnits: 0,
    benefits: [],
  };
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  clearAgentChartCache();
  vi.mocked(apiV2).mockReset();
  vi.mocked(apiV2Stream)
    .mockReset()
    .mockImplementation(
      async () =>
        new Response('data: {"choices":[{"delta":{"content":"云端秒回测试成功"}}]}\n\ndata: [DONE]\n\n', {
          status: 200,
        }),
    );
});

afterEach(() => {
  cleanup();
  setSession(null);
});

describe("Cloud model SWR bootstrap, guest public models, and preference healing", () => {
  it("hydrates cached cloud model on frame 0 without offline flash and refreshes /ai/mode & /ai/models in parallel", async () => {
    setSession(SESSION);
    writeServerCatalogSnapshot(SESSION.user.id, {
      admission: {
        mode: "commerce",
        paused: false,
        unlimited: true,
        defaultModel: "grok-4.7",
        publicModels: [
          { id: "grok-4.7", displayName: "Grok 4.7", isDefault: true, available: true, supportsChat: true },
        ],
      },
      commercePage: {
        items: [makeModelItem("grok-4.7", "Grok 4.7", true)],
        nextCursor: null,
        bonusUnits: 0,
      },
    });

    let resolveMode!: (val: unknown) => void;
    let resolveModels!: (val: unknown) => void;
    const requestedPaths: string[] = [];

    vi.mocked(apiV2).mockImplementation((path) => {
      requestedPaths.push(path);
      if (path === "/ai/mode") {
        return new Promise((resolve) => {
          resolveMode = resolve;
        }) as never;
      }
      if (path === "/ai/models?limit=100") {
        return new Promise((resolve) => {
          resolveModels = resolve;
        }) as never;
      }
      throw new Error(`Unexpected v2 path: ${path}`);
    });

    render(<AIPanel session={SESSION} currentChart={null} />);

    // Frame 0: cached model displays immediately with zero "离线真盘速览" flash.
    const trigger = screen.getByRole("button", { name: "切换推演模型" });
    expect(trigger).toHaveTextContent("Grok 4.7");
    expect(trigger).not.toHaveTextContent("离线真盘速览");

    // Both /ai/mode and /ai/models fire in parallel without waiting for /ai/mode to finish first.
    await waitFor(() => {
      expect(requestedPaths).toContain("/ai/mode");
      expect(requestedPaths).toContain("/ai/models?limit=100");
    });

    // Background revalidation publishes a second model seamlessly.
    await act(async () => {
      resolveMode({ mode: "commerce", paused: false, unlimited: true, defaultModel: "grok-4.7" });
      resolveModels({
        items: [
          makeModelItem("grok-4.7", "Grok 4.7", true),
          makeModelItem("deepseek-r1", "DeepSeek R1", false),
        ],
        nextCursor: null,
        bonusUnits: 0,
      });
    });

    fireEvent.click(trigger);
    expect(await screen.findByRole("button", { name: "DeepSeek R1" })).toBeInTheDocument();
  });

  it("exposes public cloud models to guests in unlimited mode and sends chosen model", async () => {
    setSession(null);
    vi.mocked(apiV2).mockImplementation(async (path) => {
      if (path === "/ai/mode") {
        return {
          mode: "commerce",
          paused: false,
          unlimited: true,
          defaultModel: "grok-4.7",
          publicModels: [
            { id: "grok-4.7", displayName: "Grok 4.7", isDefault: true, available: true, supportsChat: true },
            { id: "qwen-max", displayName: "通义千问 Max", isDefault: false, available: true, supportsChat: true },
          ],
          guestTrial: { enabled: true, dailyLimit: 1_000_000, requireTurnstile: false },
        } as never;
      }
      throw new Error(`Unexpected v2 path: ${path}`);
    });

    render(<AIPanel session={null} currentChart={null} />);
    const trigger = screen.getByRole("button", { name: "切换推演模型" });
    await waitFor(() => expect(trigger).toHaveTextContent("Grok 4.7"));

    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole("button", { name: "通义千问 Max" }));
    expect(trigger).toHaveTextContent("通义千问 Max");

    fireEvent.change(screen.getByRole("textbox", { name: "输入研判问题" }), {
      target: { value: "访客切换模型测试" },
    });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "发送消息" })));

    await waitFor(() =>
      expect(apiV2Stream).toHaveBeenCalledWith(
        "/ai/agent/turn",
        expect.objectContaining({
          model: "qwen-max",
        }),
        expect.objectContaining({
          trial: expect.objectContaining({ device: expect.any(String) }),
        }),
      ),
    );
  });

  it("auto-heals removed saved server model preference back to current default", async () => {
    setSession(SESSION);
    const prefKey = `xuanyu.ai.server-model.v1:${applicationApiBase}:${SESSION.user.id}`;
    localStorage.setItem(prefKey, "retired-old-model");

    vi.mocked(apiV2).mockImplementation(async (path) => {
      if (path === "/ai/mode") {
        return { mode: "commerce", paused: false, unlimited: true, defaultModel: "grok-4.7" } as never;
      }
      if (path === "/ai/models?limit=100") {
        return {
          items: [makeModelItem("grok-4.7", "Grok 4.7", true)],
          nextCursor: null,
          bonusUnits: 0,
        } as never;
      }
      throw new Error(`Unexpected v2 path: ${path}`);
    });

    render(<AIPanel session={SESSION} currentChart={null} />);
    const trigger = screen.getByRole("button", { name: "切换推演模型" });
    await waitFor(() => expect(trigger).toHaveTextContent("Grok 4.7"));
    await waitFor(() => expect(localStorage.getItem(prefKey)).toBeNull());
  });
});

describe("Authoritative chart LRU cache and ref-counted in-flight deduplication", () => {
  it("deduplicates concurrent identical requests and survives partial waiter abort", async () => {
    let computeCount = 0;
    let resolveChart!: (chart: Chart) => void;
    let sharedAborted = false;

    const fakeCompute = (signal: AbortSignal) => {
      computeCount += 1;
      signal.addEventListener("abort", () => {
        sharedAborted = true;
      });
      return new Promise<Chart>((resolve) => {
        resolveChart = resolve;
      });
    };

    const precomputeAbort = new AbortController();
    const turnAbort = new AbortController();
    const params = { date: "1994-06-18", time: "10:30:00", zone: "+08:00" };

    const p1 = getCachedOrComputeChart("bazi", "林清晏", params, precomputeAbort.signal, fakeCompute);
    const p2 = getCachedOrComputeChart("bazi", "林清晏", params, turnAbort.signal, fakeCompute);

    expect(computeCount).toBe(1);

    // Precompute aborts, but turn is still waiting -> shared compute must NOT abort!
    precomputeAbort.abort();
    await expect(p1).rejects.toThrow();
    expect(sharedAborted).toBe(false);

    const expectedChart = {
      kind: "bazi",
      name: "林清晏",
      params,
      result: { dayMaster: "丙" },
      calculatedAt: "2026-12-17T00:00:00Z",
    } as unknown as Chart;
    resolveChart(expectedChart);

    const chartFromTurn = await p2;
    expect(chartFromTurn).toBe(expectedChart);

    // Subsequent call hits LRU cache with 0 extra computations.
    const chartFromCache = await getCachedOrComputeChart("bazi", "林清晏", params, undefined, fakeCompute);
    expect(chartFromCache).toBe(expectedChart);
    expect(computeCount).toBe(1);
  });
});

describe("Cloud connection stability: guest stale-if-error & pre-stream transient 502/503 retry", () => {
  it("keeps guest cloud model active without offline fallback when background /ai/mode refresh transiently 502s", async () => {
    setSession(null);
    writeServerCatalogSnapshot(null, {
      admission: {
        mode: "commerce",
        paused: false,
        unlimited: true,
        defaultModel: "grok-4.7",
        publicModels: [
          { id: "grok-4.7", displayName: "Grok 4.7", isDefault: true, available: true, supportsChat: true },
        ],
        guestTrial: { enabled: true, dailyLimit: 1_000_000, requireTurnstile: false },
      },
    });

    vi.mocked(apiV2).mockRejectedValue(new ApiError("网关暂时波动", 502, "BAD_GATEWAY"));

    render(<AIPanel session={null} currentChart={null} />);

    // Even after background revalidation fails with 502, cached guest cloud admission holds (no offline fallback).
    await waitFor(() => {
      expect(vi.mocked(apiV2)).toHaveBeenCalledWith("/ai/mode", "GET", undefined, expect.anything());
    });
    const trigger = screen.getByRole("button", { name: "切换推演模型" });
    expect(trigger).toHaveTextContent("Grok 4.7");
    expect(trigger).not.toHaveTextContent("离线真盘速览");
  });

  it("retries transient pre-stream 502 once and does not retry explicit maintenance 503", async () => {
    let calls = 0;
    const baseDeps = {
      getSession: () => null,
      setSession: vi.fn(),
      getSessionGeneration: () => 1,
      requireCurrent: vi.fn(),
      requireApplicationApiBase: () => "/api/v1",
      refreshSession: vi.fn(),
      createApiError: (msg: string, status: number, code?: string, retryAfter?: number) =>
        new ApiError(msg, status, code, retryAfter),
      createTransportError: (msg: string) => new Error(msg),
    };

    const okRes = await executeApiV2Stream(
      "/ai/agent/turn",
      { messages: [] },
      { retryTransient: true },
      {
        ...baseDeps,
        apiFetch: async () => {
          calls += 1;
          if (calls === 1) {
            return new Response(JSON.stringify({ message: "上游网关暂时不可用" }), { status: 502 });
          }
          return new Response('data: [DONE]\n\n', { status: 200 });
        },
      },
    );
    expect(okRes.status).toBe(200);
    expect(calls).toBe(2);

    // Explicit maintenance pause 503 must NOT retry.
    let maintCalls = 0;
    await expect(
      executeApiV2Stream(
        "/ai/agent/turn",
        { messages: [] },
        { retryTransient: true },
        {
          ...baseDeps,
          apiFetch: async () => {
            maintCalls += 1;
            return new Response(JSON.stringify({ message: "平台 AI 服务当前维护暂停，请稍后再试" }), { status: 503 });
          },
        },
      ),
    ).rejects.toThrow(/维护暂停/);
    expect(maintCalls).toBe(1);
  });
});
