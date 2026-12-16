import { afterEach, expect, it, vi } from "vitest";
import { api, finishOAuth, getOAuthStatus, getSession, logout, setSession, startOAuth } from "../src/api";
import type { Session } from "../src/types";

const account = (id: string): Session => ({
  accessToken: `access-${id}`,
  refreshToken: `refresh-${id}`,
  expiresIn: 900,
  user: {
    id,
    email: `${id}@xuanyu.test`,
    displayName: id,
    role: "USER",
    status: "ACTIVE",
  },
});
const a = account("A"),
  b = account("B");
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}
afterEach(() => {
  setSession(null);
  vi.unstubAllGlobals();
});

it.each([true, false])(
  "旧刷新%s在退出后不能恢复会话或重放请求",
  async (success) => {
    setSession(a);
    const refresh = deferred<Response>(),
      entered = deferred<void>();
    const operations: string[] = [];
    const revocations: (string | null)[] = [];
    vi.stubGlobal("fetch", async (input: string, init: RequestInit) => {
      if (input.endsWith("/auth/refresh")) {
        entered.resolve();
        return refresh.promise;
      }
      if (input.endsWith("/auth/logout")) {
        revocations.push(new Headers(init.headers).get("Authorization"));
        return new Response(null, { status: 204 });
      }
      operations.push(
        new Headers(init.headers).get("Authorization") || "anonymous",
      );
      return Response.json({ message: "expired" }, { status: 401 });
    });
    const result = api("/orders").then(
      () => "success",
      () => "rejected",
    );
    await entered.promise;
    await logout();
    refresh.resolve(
      success
        ? Response.json({ ...a, accessToken: "renewed-A" })
        : Response.json({ message: "revoked" }, { status: 401 }),
    );
    expect(await result).toBe("rejected");
    expect(getSession()).toBeNull();
    expect(operations).toEqual(["Bearer access-A"]);
    expect(revocations).toEqual(success ? ["Bearer access-A", "Bearer renewed-A"] : ["Bearer access-A"]);
  },
);

it.each([true, false])(
  "旧刷新%s不能覆盖新登录或把旧操作作为B重放",
  async (success) => {
    setSession(a);
    const refresh = deferred<Response>(),
      entered = deferred<void>();
    const operations: string[] = [];
    vi.stubGlobal("fetch", async (input: string, init: RequestInit) => {
      if (input.endsWith("/auth/refresh")) {
        entered.resolve();
        return refresh.promise;
      }
      const token = new Headers(init.headers).get("Authorization")!;
      operations.push(token);
      return token === "Bearer access-A"
        ? Response.json({}, { status: 401 })
        : Response.json([]);
    });
    const result = api("/orders").then(
      () => "success",
      () => "rejected",
    );
    await entered.promise;
    setSession(b);
    refresh.resolve(
      success
        ? Response.json({ ...a, accessToken: "renewed-A" })
        : Response.json({ message: "revoked" }, { status: 401 }),
    );
    expect(await result).toBe("rejected");
    expect(getSession()?.user.id).toBe("B");
    expect(operations).toEqual(["Bearer access-A"]);
  },
);

it("退出立即移除本地会话且延迟退出响应不清除B", async () => {
  setSession(a);
  const response = deferred<Response>();
  vi.stubGlobal("fetch", () => response.promise);
  const pending = logout();
  expect(getSession()).toBeNull();
  setSession(b);
  response.resolve(new Response(null, { status: 204 }));
  await pending;
  expect(getSession()?.user.id).toBe("B");
});

it("退出时仍可注销只剩刷新凭据的账号，且不会恢复会话", async () => {
  setSession(a);
  const revocations: (string | null)[] = [];
  vi.stubGlobal("fetch", async (input: string, init: RequestInit) => {
    const header = new Headers(init.headers);
    if (input.endsWith("/auth/refresh")) {
      expect(JSON.parse(String(init.body))).toEqual({ refreshToken: a.refreshToken });
      expect(header.get("Authorization")).toBeNull();
      return Response.json({ ...a, accessToken: "renewed-A", refreshToken: "rotated-A" });
    }
    revocations.push(header.get("Authorization"));
    expect(header.get("Content-Type")).toBeNull();
    return header.get("Authorization") === "Bearer access-A"
      ? Response.json({ code: "UNAUTHORIZED" }, { status: 401 })
      : new Response(null, { status: 204 });
  });
  await logout();
  expect(getSession()).toBeNull();
  expect(revocations).toEqual(["Bearer access-A", "Bearer renewed-A"]);
});

it("无请求体的档案删除认证照常，不要求服务端解析空 JSON", async () => {
  setSession(a);
  vi.stubGlobal("fetch", async (_input: string, init: RequestInit) => {
    expect(init.method).toBe("DELETE");
    expect(new Headers(init.headers).get("Content-Type")).toBeNull();
    expect(new Headers(init.headers).get("Authorization")).toBe("Bearer access-A");
    return new Response(null, { status: 204 });
  });
  await expect(api("/charts/synthetic", "DELETE")).resolves.toBeUndefined();
});

it("并发同账号401共用一次刷新并保持原账号重放", async () => {
  setSession(a);
  const refresh = deferred<Response>(),
    entered = deferred<void>();
  let refreshes = 0;
  const replays: string[] = [];
  vi.stubGlobal("fetch", async (input: string, init: RequestInit) => {
    if (input.endsWith("/auth/refresh")) {
      refreshes++;
      entered.resolve();
      return refresh.promise;
    }
    const token = new Headers(init.headers).get("Authorization");
    if (token === "Bearer access-A") return Response.json({}, { status: 401 });
    replays.push(token!);
    return Response.json({ ok: true });
  });
  const first = api("/orders"),
    second = api("/me/entitlements");
  await entered.promise;
  refresh.resolve(Response.json({ ...a, accessToken: "renewed-A" }));
  await Promise.all([first, second]);
  expect(refreshes).toBe(1);
  expect(replays).toEqual(["Bearer renewed-A", "Bearer renewed-A"]);
});

it("GitHub 绑定状态可用同账号的刷新会话重试", async () => {
  setSession(a);
  const tokens: (string | null)[] = [];
  vi.stubGlobal("fetch", async (input: string, init: RequestInit) => {
    const token = new Headers(init.headers).get("Authorization");
    if (input.endsWith("/auth/refresh")) {
      expect(token).toBeNull();
      return Response.json({ ...a, accessToken: "renewed-A" });
    }
    expect(input.endsWith("/auth/oauth/providers")).toBe(true);
    tokens.push(token);
    return token === "Bearer renewed-A"
      ? Response.json({ providers: ["github"], githubLinked: true })
      : Response.json({ code: "UNAUTHORIZED" }, { status: 401 });
  });
  await expect(getOAuthStatus("link")).resolves.toEqual({
    providers: ["github"],
    linked: { github: true, google: false, discord: false, qq: false, linuxdo: false },
    oauthBrowserOrigin: undefined,
    desktopOAuthReturn: false,
  });
  expect(tokens).toEqual(["Bearer access-A", "Bearer renewed-A"]);
  expect(getSession()?.user.id).toBe("A");
});

it.each(["start", "finish"] as const)("GitHub 绑定 %s 保留原授权请求并用同账号的新令牌重试", async (step) => {
  setSession(a);
  const startInput = { intent: "link" as const, challenge: "fixture-challenge", password: "synthetic-password" };
  const finishInput = { attemptId: "fixture-attempt", verifier: "fixture-verifier", returnTicket: "A".repeat(43) };
  const startResult = { attemptId: "fixture-attempt", authorizationUrl: "https://github.com/login/oauth/authorize", expiresIn: 300 };
  const finishResult = { status: "linked" };
  const sent: (string | null)[] = [];
  vi.stubGlobal("fetch", async (input: string, init: RequestInit) => {
    const token = new Headers(init.headers).get("Authorization");
    if (input.endsWith("/auth/refresh")) {
      expect(token).toBeNull();
      expect(JSON.parse(String(init.body))).toEqual({ refreshToken: a.refreshToken });
      return Response.json({ ...a, accessToken: "renewed-A" });
    }
    expect(input.endsWith(`/auth/oauth/github/${step}`)).toBe(true);
    expect(JSON.parse(String(init.body))).toEqual(step === "start" ? startInput : finishInput);
    sent.push(token);
    return token === "Bearer renewed-A"
      ? Response.json(step === "start" ? startResult : finishResult)
      : Response.json({ code: "UNAUTHORIZED" }, { status: 401 });
  });
  const action = step === "start" ? startOAuth("github", startInput) : finishOAuth("github", "link", finishInput);
  await expect(action).resolves.toEqual(step === "start" ? startResult : finishResult);
  expect(sent).toEqual(["Bearer access-A", "Bearer renewed-A"]);
  expect(getSession()?.user.id).toBe("A");
});

it("GitHub 授权请求失效时不退出仍有效的账号", async () => {
  setSession(a);
  vi.stubGlobal("fetch", async (input: string) => input.endsWith("/auth/refresh")
    ? Response.json({ ...a, accessToken: "renewed-A" })
    : Response.json({ code: "UNAUTHORIZED" }, { status: 401 }));
  await expect(finishOAuth("github", "link", { attemptId: "stale-attempt", verifier: "fixture-verifier" })).rejects
    .toMatchObject({ status: 401 });
  expect(getSession()?.accessToken).toBe("renewed-A");
});

it("迟到的普通响应不能作为当前账号数据返回", async () => {
  setSession(a);
  const response = deferred<Response>();
  vi.stubGlobal("fetch", () => response.promise);
  const pending = api("/charts").then(
    () => "success",
    () => "rejected",
  );
  setSession(b);
  response.resolve(Response.json([{ name: "A的档案" }]));
  expect(await pending).toBe("rejected");
});

it("同账号旧令牌迟到401复用已轮换会话而不再次使用旧刷新令牌", async () => {
  setSession(a);
  const late = deferred<Response>();
  let refreshes = 0;
  vi.stubGlobal("fetch", async (input: string, init: RequestInit) => {
    const token = new Headers(init.headers).get("Authorization");
    if (input.endsWith("/auth/refresh")) {
      refreshes++;
      return refreshes === 1
        ? Response.json({
            ...a,
            accessToken: "renewed-A",
            refreshToken: "rotated-A",
          })
        : Response.json({ message: "old refresh revoked" }, { status: 401 });
    }
    if (token === "Bearer access-A" && input.endsWith("/late"))
      return late.promise;
    return token === "Bearer access-A"
      ? Response.json({}, { status: 401 })
      : Response.json({ owner: "A" });
  });
  const pending = api("/late").then(
    (v) => v,
    () => "rejected",
  );
  expect(await api("/orders")).toEqual({ owner: "A" });
  late.resolve(Response.json({}, { status: 401 }));
  expect(await pending).toEqual({ owner: "A" });
  expect(refreshes).toBe(1);
  expect(getSession()?.refreshToken).toBe("rotated-A");
});

it.each(["offline", "503", "invalid-data"])("刷新暂时失败 %s 后保留会话，服务恢复即可续用", async (failure) => {
  setSession(a);
  let recovered = false;
  let refreshes = 0;
  vi.stubGlobal("fetch", async (input: string, init: RequestInit) => {
    const headers = new Headers(init.headers);
    if (input.endsWith("/auth/refresh")) {
      refreshes++;
      if (recovered) return Response.json({ ...a, accessToken: "renewed-A", refreshToken: "rotated-A" });
      if (failure === "offline") throw new TypeError("network");
      if (failure === "invalid-data") return new Response("not json");
      return Response.json({ message: "维护" }, { status: 503 });
    }
    return headers.get("Authorization") === "Bearer access-A"
      ? Response.json({}, { status: 401 })
      : Response.json({ owner: "A" });
  });
  await expect(api("/charts/summaries")).rejects.toThrow();
  expect(getSession()).toEqual(a);
  recovered = true;
  await expect(api("/charts/summaries")).resolves.toEqual({ owner: "A" });
  expect(refreshes).toBe(2);
});

it("确认刷新凭据失效后清理当前账号", async () => {
  setSession(a);
  vi.stubGlobal("fetch", async () => Response.json({ message: "已失效" }, { status: 401 }));
  await expect(api("/charts/summaries")).rejects.toThrow("已失效");
  expect(getSession()).toBeNull();
});

it("无法辨认的本地会话以匿名状态加载，账号请求不携带旧凭据也不进入 HTTP 缓存", async () => {
  sessionStorage.setItem("xuanyu.session", JSON.stringify({ accessToken: "stale" }));
  expect(getSession()).toBeNull();
  setSession(a);
  const sent: { path: string; auth: string | null; cache?: RequestCache }[] = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    sent.push({ path: url.split("/api/v1/")[1], auth: new Headers(init.headers).get("Authorization"), cache: init.cache });
    return Response.json(b);
  });
  await api("/auth/register", "POST", { email: "new@example.test", password: "sample-password", displayName: "练习" });
  await api("/me");
  expect(sent).toEqual([
    { path: "auth/register", auth: null, cache: "no-store" },
    { path: "me", auth: "Bearer access-A", cache: "no-store" },
  ]);
});
