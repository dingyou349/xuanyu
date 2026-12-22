import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  api,
  getSession,
  getSessionPersistenceMode,
  setPreferredSessionPersistence,
  setSession,
} from "../src/api";
import { resolveAccessTokenExpiryMs, resolveRefreshTokenExpiryMs, startSessionKeepalive } from "../src/auth/sessionKeepalive";
import { AuthModal } from "../src/components/AuthModal";
import { TopBarAccountMenu } from "../src/shell/TopBarAccountMenu";
import type { Session } from "../src/types";

function makeJwt(expUnixSeconds: number): string {
  const header = btoa(JSON.stringify({ alg: "HS256", typ: "JWT" })).replace(/=/g, "");
  const payload = btoa(JSON.stringify({ sub: "u-1", exp: expUnixSeconds })).replace(/=/g, "");
  return `${header}.${payload}.sig`;
}

function makeSession(overrides: Partial<Session> = {}): Session {
  const nowSec = Math.floor(Date.now() / 1000);
  return {
    accessToken: makeJwt(nowSec + 900),
    refreshToken: makeJwt(nowSec + 90 * 86400),
    expiresIn: 900,
    user: {
      id: "30390980",
      email: "user@example.com",
      username: "xuanyu_user",
      displayName: "定攸",
      role: "USER",
      status: "ACTIVE",
    },
    ...overrides,
  };
}

describe("long-term session persistence, cross-tab adoption, and auth UI", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    setSession(null);
  });

  afterEach(() => {
    cleanup();
    setSession(null);
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("supports ephemeral public-device mode without writing localStorage", () => {
    setPreferredSessionPersistence("ephemeral");
    const sess = makeSession();
    setSession(sess);

    expect(getSessionPersistenceMode()).toBe("ephemeral");
    expect(localStorage.getItem("xuanyu.session")).toBeNull();
    expect(sessionStorage.getItem("xuanyu.session")).not.toBeNull();
    expect(getSession()?.user.id).toBe(sess.user.id);

    setSession(null);
    expect(sessionStorage.getItem("xuanyu.session")).toBeNull();
    expect(getSessionPersistenceMode()).toBe("persistent");
  });

  it("adopts sibling-tab rotated session instead of wiping login on stale 401 refresh", async () => {
    const initial = makeSession({ accessToken: "old-access", refreshToken: "old-refresh" });
    const siblingRotated = makeSession({ accessToken: "new-access", refreshToken: "new-refresh" });
    setSession(initial);

    let apiCalls = 0;
    vi.stubGlobal("fetch", async (input: string | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith("/auth/refresh")) {
        // Simulate sibling tab completing rotation and writing to localStorage while our request was in flight.
        localStorage.setItem("xuanyu.session", JSON.stringify(siblingRotated));
        return Response.json({ code: "UNAUTHORIZED", message: "revoked" }, { status: 401 });
      }
      apiCalls++;
      const auth = new Headers(init?.headers).get("Authorization");
      if (auth === "Bearer old-access") {
        return Response.json({ code: "UNAUTHORIZED" }, { status: 401 });
      }
      expect(auth).toBe("Bearer new-access");
      return Response.json({ ok: true });
    });

    const data = await api<{ ok: boolean }>("/me");
    expect(data).toEqual({ ok: true });
    expect(apiCalls).toBe(2);
    expect(getSession()?.refreshToken).toBe("new-refresh");
  });

  it("uses Web Locks API when available and skips redundant refresh if sibling already rotated", async () => {
    const initial = makeSession({ accessToken: "lock-old-acc", refreshToken: "lock-old-ref" });
    const siblingRotated = makeSession({ accessToken: "lock-new-acc", refreshToken: "lock-new-ref" });
    setSession(initial);

    let refreshHits = 0;
    let lockName = "";
    Object.defineProperty(navigator, "locks", {
      configurable: true,
      value: {
        request: async (name: string, _opts: unknown, cb: () => Promise<unknown>) => {
          lockName = name;
          // Before entering the exclusive lock, sibling tab already updated localStorage.
          localStorage.setItem("xuanyu.session", JSON.stringify(siblingRotated));
          return cb();
        },
      },
    });

    vi.stubGlobal("fetch", async (input: string | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith("/auth/refresh")) {
        refreshHits++;
        return Response.json(siblingRotated);
      }
      const auth = new Headers(init?.headers).get("Authorization");
      if (auth === "Bearer lock-old-acc") {
        return Response.json({ code: "UNAUTHORIZED" }, { status: 401 });
      }
      expect(auth).toBe("Bearer lock-new-acc");
      return Response.json({ ok: true });
    });

    await expect(api<{ ok: boolean }>("/me")).resolves.toEqual({ ok: true });
    expect(lockName).toBe("xuanyu.auth.refresh");
    expect(refreshHits).toBe(0);
    delete (navigator as { locks?: unknown }).locks;
  });

  it("decodes JWT expiry and silently refreshes near-expiry tokens on resume without dropping on network outage", async () => {
    const nowSec = Math.floor(Date.now() / 1000);
    const soonExpiring = makeSession({
      accessToken: makeJwt(nowSec + 60),
      refreshToken: makeJwt(nowSec + 90 * 86400),
    });
    const renewed = makeSession({
      accessToken: makeJwt(nowSec + 900),
      refreshToken: makeJwt(nowSec + 90 * 86400 + 60),
    });
    setSession(soonExpiring);

    expect(resolveAccessTokenExpiryMs(soonExpiring)).toBe((nowSec + 60) * 1000);
    expect(resolveRefreshTokenExpiryMs(soonExpiring)).toBe((nowSec + 90 * 86400) * 1000);

    let attempt = 0;
    vi.stubGlobal("fetch", async (input: string | URL) => {
      if (String(input).endsWith("/auth/refresh")) {
        attempt++;
        if (attempt === 1) throw new TypeError("network offline");
        return Response.json(renewed);
      }
      return Response.json({});
    });

    const stop = startSessionKeepalive();
    // First resume encounters transient network error -> session must NOT be cleared.
    window.dispatchEvent(new Event("online"));
    await waitFor(() => expect(attempt).toBe(1));
    expect(getSession()?.refreshToken).toBe(soonExpiring.refreshToken);

    // Second resume succeeds -> silently upgrades to renewed session.
    window.dispatchEvent(new Event("online"));
    await waitFor(() => expect(getSession()?.refreshToken).toBe(renewed.refreshToken));
    stop();
  });

  it("renders 6-box OTP, reload-persistent cooldown, password strength meter, and remember-device toggle in AuthModal", async () => {
    vi.stubGlobal("fetch", async (input: string | URL) => {
      const url = String(input);
      if (url.endsWith("/auth/email/status")) {
        return Response.json({ enabled: true, registrationRequiresCode: true });
      }
      if (url.endsWith("/auth/oauth/providers")) {
        return Response.json({ providers: [], githubLinked: false });
      }
      if (url.endsWith("/auth/email/code")) {
        return Response.json({ expiresIn: 600, retryAfter: 60 });
      }
      return Response.json({});
    });

    const { unmount } = render(
      <AuthModal auth="register" onClose={() => {}} onAuthenticated={() => {}} onToggleMode={() => {}} />,
    );

    const emailInput = await screen.findByLabelText("邮箱");
    fireEvent.change(emailInput, { target: { value: "star@xuanyu.app" } });
    fireEvent.click(screen.getByRole("checkbox", { name: "我已阅读并同意" }));

    // Send OTP code -> cooldown starts & persists in sessionStorage.
    fireEvent.click(await screen.findByRole("button", { name: "发送验证码" }));
    expect(await screen.findByRole("button", { name: /\d+ 秒后重发/ })).toBeDisabled();
    expect(screen.getByText("没收到验证码？")).toBeInTheDocument();

    // Password strength meter responds live.
    const pwdInput = screen.getByLabelText("密码");
    fireEvent.change(pwdInput, { target: { value: "weak" } });
    expect(screen.getByText("密码强度：较弱")).toBeVisible();
    fireEvent.change(pwdInput, { target: { value: "Xuanyu@2026!" } });
    expect(screen.getByText("密码强度：很强")).toBeVisible();

    // Unchecking keep-signed-in switches persistence mode to ephemeral.
    const rememberBox = screen.getByRole("checkbox", { name: /在此设备保持登录/ });
    expect(rememberBox).toBeChecked();
    fireEvent.click(rememberBox);
    expect(rememberBox).not.toBeChecked();
    expect(screen.getByText(/公共设备模式/)).toBeVisible();

    // Re-mounting modal preserves the active resend cooldown for the same email.
    unmount();
    render(
      <AuthModal auth="register" onClose={() => {}} onAuthenticated={() => {}} onToggleMode={() => {}} />,
    );
    const emailInput2 = await screen.findByLabelText("邮箱");
    fireEvent.change(emailInput2, { target: { value: "star@xuanyu.app" } });
    expect(await screen.findByRole("button", { name: /\d+ 秒后重发/ })).toBeDisabled();
  });

  it("renders TopBarAccountMenu popover with persistence status, quick actions, and logout confirmation", async () => {
    const sess = makeSession();
    setSession(sess);
    const onNavigateProfile = vi.fn();
    const onNavigateMember = vi.fn();
    const onSignOut = vi.fn();

    vi.stubGlobal("fetch", async (input: string | URL) => {
      const url = String(input);
      if (url.endsWith("/auth/email/status")) {
        return Response.json({ enabled: true, registrationRequiresCode: true, emailVerified: true, activeSessionCount: 3 });
      }
      if (url.includes("/me/avatar")) {
        return Response.json({ source: "default", provider: null, url: null });
      }
      return Response.json({});
    });

    render(
      <TopBarAccountMenu
        session={sess}
        onNavigateProfile={onNavigateProfile}
        onNavigateMember={onNavigateMember}
        onOpenAuth={() => {}}
        onSignOut={onSignOut}
      />,
    );

    const trigger = screen.getByRole("button", { name: "账号菜单：定攸" });
    fireEvent.click(trigger);

    expect(await screen.findByText("本机保持登录")).toBeVisible();
    expect(await screen.findByText("3 台设备在线")).toBeVisible();

    fireEvent.click(screen.getByRole("menuitem", { name: /会员与积分/ }));
    expect(onNavigateMember).toHaveBeenCalledTimes(1);

    fireEvent.click(trigger);
    fireEvent.click(await screen.findByRole("menuitem", { name: /退出登录/ }));
    const confirmDialog = await screen.findByRole("dialog", { name: "退出当前账号" });
    fireEvent.click(within(confirmDialog).getByRole("button", { name: "确认退出" }));
    expect(onSignOut).toHaveBeenCalledTimes(1);
  });
});
