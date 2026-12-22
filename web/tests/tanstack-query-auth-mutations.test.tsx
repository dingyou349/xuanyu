import { QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { setSession } from "../src/api/sessionState";
import * as accountSessionsApi from "../src/auth/accountSessionsApi";
import {
  accountSessionsQueryOptions,
  useAccountSessionsQuery,
  useRevokeAccountSessionMutation,
} from "../src/auth/authQueries";
import { useAuthSession } from "../src/auth/useAuthSession";
import * as communityApi from "../src/pages/community/communityApi";
import { useToggleCommunityResonanceMutation } from "../src/pages/community/communityQueries";
import type { CommunityPost } from "../src/pages/community/communitySeedData";
import { clearPrivateQueryCache, createAppQueryClient, queryKeys } from "../src/platform/queryClient";
import * as xuanshiDataService from "../src/xuanshi/dataService";
import { xuanshiEventsListQueryOptions } from "../src/xuanshi/xuanshiQueries";

function makeWrapper(client = createAppQueryClient({ queries: { retry: false } })) {
  return {
    client,
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  };
}

describe("TanStack Query v5 Auth, Community Optimistic Updates & XuanShi Caching", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    setSession(null);
  });

  it("clears private auth/ai/profile/cloud-archive caches while preserving public dianji/xuanshi caches", () => {
    const client = createAppQueryClient();
    client.setQueryData(queryKeys.auth.sessions(1, "u1"), { sessions: [], total: 0 });
    client.setQueryData(queryKeys.ai.admission(1, "u1", 0), { ok: true });
    client.setQueryData(queryKeys.profile.journalSync(1, "u1"), { status: "synced" });
    client.setQueryData(queryKeys.community.calibrationMine(0), { totalVotes: 3 });
    client.setQueryData(queryKeys.dianji.book("zhouyi"), { title: "周易" });
    client.setQueryData(queryKeys.xuanshi.eventsMeta("正史"), { total: 7921 });

    clearPrivateQueryCache(client);

    expect(client.getQueryData(queryKeys.auth.sessions(1, "u1"))).toBeUndefined();
    expect(client.getQueryData(queryKeys.ai.admission(1, "u1", 0))).toBeUndefined();
    expect(client.getQueryData(queryKeys.profile.journalSync(1, "u1"))).toBeUndefined();
    expect(client.getQueryData(queryKeys.community.calibrationMine(0))).toBeUndefined();
    // Public scholarly caches stay intact across sign-out
    expect(client.getQueryData(queryKeys.dianji.book("zhouyi"))).toEqual({ title: "周易" });
    expect(client.getQueryData(queryKeys.xuanshi.eventsMeta("正史"))).toEqual({ total: 7921 });
  });

  it("optimistically revokes a device session and rolls back cleanly on server failure", async () => {
    setSession({
      user: {
        id: "user-42",
        email: "demo@xuanyu.app",
        displayName: "玄语测试",
        role: "USER",
        status: "ACTIVE",
      },
      accessToken: "tok-a",
      refreshToken: "ref-a",
      expiresIn: 3600,
    });

    const device1: accountSessionsApi.ActiveDeviceSession = {
      id: "sess-current",
      current: true,
      deviceLabel: "Chrome on Windows",
      platform: "desktop",
      authMethod: "email",
      location: "杭州",
      createdAt: "2026-12-01T00:00:00Z",
      lastSeenAt: "2026-12-18T00:00:00Z",
      expiresAt: "2027-03-01T00:00:00Z",
    };
    const device2: accountSessionsApi.ActiveDeviceSession = {
      id: "sess-other",
      current: false,
      deviceLabel: "Safari on iOS",
      platform: "mobile",
      authMethod: "sms",
      location: "上海",
      createdAt: "2026-12-10T00:00:00Z",
      lastSeenAt: "2026-12-17T00:00:00Z",
      expiresAt: "2027-03-10T00:00:00Z",
    };

    vi.spyOn(accountSessionsApi, "listAccountSessions").mockResolvedValue({
      sessions: [device1, device2],
      total: 2,
    });
    vi.spyOn(accountSessionsApi, "revokeAccountSession").mockRejectedValue(new Error("network failed"));

    const { client, wrapper } = makeWrapper();
    const { result } = renderHook(
      () => ({
        auth: useAuthSession(),
        sessions: useAccountSessionsQuery(true),
        revoke: useRevokeAccountSessionMutation(),
      }),
      { wrapper },
    );

    await waitFor(() => expect(result.current.sessions.data?.sessions).toHaveLength(2));
    expect(result.current.auth.authenticated).toBe(true);
    expect(result.current.auth.capabilities.passkeyReady).toBe(false);

    await act(async () => {
      await expect(result.current.revoke.mutateAsync(device2)).rejects.toThrow("network failed");
    });

    const cached = client.getQueryData<{ sessions: accountSessionsApi.ActiveDeviceSession[]; total: number }>(
      accountSessionsQueryOptions(result.current.auth.generation, "user-42").queryKey,
    );
    expect(cached?.sessions.map((s) => s.id)).toEqual(["sess-current", "sess-other"]);
  });

  it("optimistically toggles community resonance and rolls back on error", async () => {
    const { client, wrapper } = makeWrapper();
    const feedKey = queryKeys.community.feed({
      postType: "all",
      technique: "all",
      sort: "latest",
      query: "",
      scope: "all",
    });
    const samplePost: CommunityPost = {
      id: "post-1",
      authorName: "观象者",
      isOfficialSeed: false,
      postType: "case_study",
      techniqueKind: "astrology",
      title: "土星回归案例",
      body: "记录实证过程",
      privacyMode: "masked",
      hasBlindAnswer: false,
      outcomeStatus: "open",
      resonanceCount: 5,
      replyCount: 1,
      viewerReacted: false,
      createdAt: "2026-12-18T00:00:00Z",
      updatedAt: "2026-12-18T00:00:00Z",
    };
    client.setQueryData<CommunityPost[]>(feedKey, [samplePost]);

    let rejectReaction!: (err: Error) => void;
    vi.spyOn(communityApi, "toggleCommunityReaction").mockImplementation(
      () =>
        new Promise((_resolve, reject) => {
          rejectReaction = reject;
        }),
    );

    const { result } = renderHook(() => useToggleCommunityResonanceMutation(), { wrapper });

    let pendingPromise!: Promise<unknown>;
    act(() => {
      pendingPromise = result.current.mutateAsync(samplePost).catch(() => "rolled-back");
    });

    // Immediately reflects optimistic +1 before server responds
    await waitFor(() => {
      const optimistic = client.getQueryData<CommunityPost[]>(feedKey)?.[0];
      expect(optimistic?.viewerReacted).toBe(true);
      expect(optimistic?.resonanceCount).toBe(6);
    });

    // Server fails -> cleanly rolls back to count 5
    await act(async () => {
      rejectReaction(new Error("server unavailable"));
      await pendingPromise;
    });

    const rolledBack = client.getQueryData<CommunityPost[]>(feedKey)?.[0];
    expect(rolledBack?.viewerReacted).toBe(false);
    expect(rolledBack?.resonanceCount).toBe(5);
  });

  it("caches XuanShi events queries across repeated fetches without redundant hits", async () => {
    const spy = vi.spyOn(xuanshiDataService, "fetchEvents").mockResolvedValue({
      items: [],
      total: 7921,
      pages: 397,
      page: 1,
      page_size: 20,
    });
    const client = createAppQueryClient();
    const opts = xuanshiEventsListQueryOptions({ tradition: "正史", page: 1, pageSize: 20 });

    const first = await client.fetchQuery(opts);
    const second = await client.fetchQuery(opts);

    expect(first.total).toBe(7921);
    expect(second.total).toBe(7921);
    expect(spy).toHaveBeenCalledTimes(1);
  });
});
