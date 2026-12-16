import { QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api, apiV2, getSessionGeneration, setSession } from "../src/api";
import { parseServerCatalogPayload } from "../src/ai/serverCatalogQueries";
import { useAiServerCatalog } from "../src/ai/panel/useAiServerCatalog";
import { dianjiBookQueryOptions, dianjiChapterQueryOptions } from "../src/dianji/dianjiQueries";
import { createAppQueryClient, queryKeys } from "../src/platform/queryClient";
import type { Session } from "../src/types";

vi.mock("../src/api", async (original) => ({
  ...(await original<typeof import("../src/api")>()),
  api: vi.fn(),
  apiV2: vi.fn(),
}));

const session: Session = {
  accessToken: "tq-access",
  refreshToken: "tq-refresh",
  expiresIn: 600,
  user: {
    id: "tq-user-1",
    email: "tq@example.test",
    displayName: "TQ User",
    role: "USER",
    status: "ACTIVE",
  },
};

describe("TanStack Query v5 factories & hooks", () => {
  beforeEach(() => {
    localStorage.clear();
    setSession(session);
    vi.mocked(apiV2).mockReset().mockResolvedValue({ mode: "legacy", paused: false } as never);
    vi.mocked(api).mockReset().mockResolvedValue({
      configured: true,
      providerLabel: "Horosa Cloud",
      model: "deepseek-reasoner",
      models: ["deepseek-reasoner", "deepseek-chat", "deepseek-chat"],
    } as never);
  });

  it("parses and validates server catalog payloads deterministically", () => {
    expect(() => parseServerCatalogPayload(null)).toThrow("服务端返回的模型配置无效");
    expect(parseServerCatalogPayload({ configured: false, models: [] })).toMatchObject({
      state: "error",
      models: [],
      message: "服务端模型尚未配置",
    });
    expect(
      parseServerCatalogPayload({ configured: true, model: "m1", models: ["ok", "bad model"] }),
    ).toMatchObject({
      state: "error",
      message: "服务端返回的模型列表无效",
    });
    expect(
      parseServerCatalogPayload({
        configured: true,
        providerLabel: " 星阙云 ",
        model: "m1",
        models: ["m1", "m2", "m1"],
      }),
    ).toEqual({
      state: "ready",
      models: ["m1", "m2"],
      status: { configured: true, providerLabel: "星阙云", model: "m1" },
    });
  });

  it("loads admission & deduplicated server catalog in useAiServerCatalog without explicit QueryClientProvider", async () => {
    const origin = getSessionGeneration();
    const { result } = renderHook(() =>
      useAiServerCatalog({ session, origin, aiMode: "server" }),
    );

    await waitFor(() => expect(result.current.serverCatalogState).toBe("ready"));
    expect(api).toHaveBeenCalledWith("/ai/status?includeModels=1");
    expect(result.current.serverModels).toEqual(["deepseek-reasoner", "deepseek-chat"]);
    expect(result.current.activeServerModel).toBe("deepseek-reasoner");
    expect(result.current.legacyAdmissionAvailable).toBe(true);
    expect(result.current.serverModelUnavailable).toBe(false);

    vi.mocked(api).mockResolvedValueOnce({
      configured: true,
      providerLabel: "Horosa Cloud",
      model: "deepseek-chat",
      models: ["deepseek-chat"],
    } as never);

    act(() => {
      result.current.setServerCatalogRefresh((v) => v + 1);
    });

    await waitFor(() => expect(api).toHaveBeenCalledWith("/ai/status?includeModels=1&refresh=1"));
    await waitFor(() => expect(result.current.activeServerModel).toBe("deepseek-chat"));
  });

  it("retains last published status on refresh error and works under QueryClientProvider", async () => {
    const origin = getSessionGeneration();
    const client = createAppQueryClient({ queries: { retry: false, staleTime: 0, gcTime: 0 } });
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );

    const { result } = renderHook(
      () => useAiServerCatalog({ session, origin, aiMode: "server" }),
      { wrapper },
    );

    await waitFor(() => expect(result.current.serverCatalogState).toBe("ready"));
    expect(result.current.status?.providerLabel).toBe("Horosa Cloud");

    vi.mocked(api).mockRejectedValueOnce(new Error("网络波动"));
    act(() => {
      result.current.setServerCatalogRefresh((v) => v + 1);
    });

    await waitFor(() => expect(result.current.serverCatalogState).toBe("error"));
    expect(result.current.serverCatalog.message).toBe("网络波动");
    expect(result.current.status?.providerLabel).toBe("Horosa Cloud");
  });

  it("builds stable hierarchical query keys for Dianji book & chapter prefetching", () => {
    const bookOpts = dianjiBookQueryOptions("kr3g0042");
    const chOpts = dianjiChapterQueryOptions("kr3g0042", 2, "reading");
    expect(bookOpts.queryKey).toEqual(queryKeys.dianji.book("kr3g0042"));
    expect(chOpts.queryKey).toEqual(queryKeys.dianji.chapter("kr3g0042", 2, "reading"));
    expect(bookOpts.enabled).toBe(true);
    expect(dianjiBookQueryOptions("").enabled).toBe(false);
  });
});
