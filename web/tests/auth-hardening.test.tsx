import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import {
  getSession,
  getSessionGeneration,
  logoutAllSessions,
  setSession,
  subscribeSession,
} from "../src/api";
import { AuthModal } from "../src/components/AuthModal";
import { ProfileIdentity } from "../src/pages/profile/ProfileIdentity";
import type { UserProfile } from "../src/profile/profileManager";
import type { Session } from "../src/types";

const sampleSession = (overrides?: Partial<Session["user"]>): Session => ({
  accessToken: "acc-1",
  refreshToken: "ref-1",
  expiresIn: 900,
  user: {
    id: "u-1",
    email: "user@example.com",
    username: "taipei_user",
    displayName: "测试用户",
    role: "USER",
    status: "ACTIVE",
    ...overrides,
  },
});

const sampleProfile: UserProfile = {
  id: "p-1",
  name: "主档案",
  date: "1992-06-15",
  time: "10:30:00",
  zone: "+08:00",
  latitude: 25.033,
  longitude: 121.565,
  gender: "male",
  createdAt: 1735689600000,
  updatedAt: 1735689600000,
};

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  setSession(null);
});

afterEach(() => {
  setSession(null);
  delete (window as { turnstile?: unknown }).turnstile;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("session persistence, migration, and cross-tab sync", () => {
  it("persists to localStorage, migrates legacy sessionStorage, and falls back to memory when storage throws", () => {
    const legacy = sampleSession({ id: "u-legacy" });
    sessionStorage.setItem("xuanyu.session", JSON.stringify(legacy));
    expect(localStorage.getItem("xuanyu.session")).toBeNull();

    const migrated = getSession();
    expect(migrated?.user.id).toBe("u-legacy");
    expect(localStorage.getItem("xuanyu.session")).not.toBeNull();
    expect(sessionStorage.getItem("xuanyu.session")).toBeNull();

    setSession(null);
    expect(localStorage.getItem("xuanyu.session")).toBeNull();

    // Restricted WebView where both storages throw SecurityError.
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new DOMException("blocked", "SecurityError");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("blocked", "SecurityError");
    });
    vi.spyOn(Storage.prototype, "removeItem").mockImplementation(() => {
      throw new DOMException("blocked", "SecurityError");
    });

    const restricted = sampleSession({ id: "u-mem" });
    setSession(restricted);
    expect(getSession()?.user.id).toBe("u-mem");
    setSession(null);
    expect(getSession()).toBeNull();
  });

  it("syncs external cross-tab sign-out via storage event and supports logout-all", async () => {
    const initial = sampleSession();
    setSession(initial);
    const changes: number[] = [];
    const unsubscribe = subscribeSession(() => changes.push(getSessionGeneration()));
    const beforeGen = getSessionGeneration();

    localStorage.removeItem("xuanyu.session");
    window.dispatchEvent(new StorageEvent("storage", {
      key: "xuanyu.session",
      oldValue: JSON.stringify(initial),
      newValue: null,
      storageArea: localStorage,
    }));

    expect(getSession()).toBeNull();
    expect(getSessionGeneration()).toBeGreaterThan(beforeGen);
    expect(changes.length).toBeGreaterThan(0);
    unsubscribe();

    // Verify logoutAllSessions hits POST /api/v1/auth/logout-all and clears storage.
    setSession(initial);
    const calls: Array<{ url: string; method?: string; auth?: string | null }> = [];
    vi.stubGlobal("fetch", async (input: string | URL, init?: RequestInit) => {
      calls.push({
        url: String(input),
        method: init?.method,
        auth: new Headers(init?.headers).get("Authorization"),
      });
      return Response.json({ revokedCount: 2 });
    });

    await logoutAllSessions();
    expect(calls).toContainEqual({
      url: expect.stringMatching(/\/api\/v1\/auth\/logout-all$/),
      method: "POST",
      auth: "Bearer acc-1",
    });
    expect(getSession()).toBeNull();
    expect(localStorage.getItem("xuanyu.session")).toBeNull();
  });
});

describe("AuthModal hardening", () => {
  it("uses email-only registration with optional nickname and hides username signup tab", async () => {
    const requests: Array<{ url: string; body?: unknown }> = [];
    vi.stubGlobal("fetch", async (input: string | URL, init?: RequestInit) => {
      const url = String(input);
      const body = init?.body ? JSON.parse(String(init.body)) : undefined;
      requests.push({ url, body });
      if (url.endsWith("/auth/email/status")) {
        return Response.json({
          enabled: false,
          registrationRequiresCode: false,
          usernameEnabled: false,
        });
      }
      if (url.endsWith("/auth/oauth/providers")) {
        return Response.json({ providers: [], githubLinked: false });
      }
      if (url.endsWith("/auth/register")) {
        return Response.json(sampleSession({ id: "48291036", email: "minimal@example.com", username: undefined, displayName: "minimal" }));
      }
      return Response.json({});
    });

    const onAuthenticated = vi.fn();
    render(
      <AuthModal
        auth="register"
        onClose={() => {}}
        onAuthenticated={onAuthenticated}
        onToggleMode={() => {}}
      />,
    );

    expect(await screen.findByLabelText("邮箱")).toBeVisible();
    expect(screen.queryByRole("tab", { name: "用户名注册" })).toBeNull();
    expect(screen.getByLabelText("昵称（选填）")).not.toBeRequired();
    expect(screen.queryByRole("button", { name: "发送验证码" })).toBeNull();

    fireEvent.change(screen.getByLabelText("邮箱"), { target: { value: "minimal@example.com" } });
    fireEvent.change(screen.getByLabelText("密码"), { target: { value: "Star2026!" } });
    fireEvent.change(screen.getByLabelText("确认密码"), { target: { value: "Star2026!" } });
    fireEvent.click(screen.getByRole("checkbox", { name: "我已阅读并同意" }));
    fireEvent.click(screen.getByRole("button", { name: "注册并登录" }));

    await waitFor(() => expect(onAuthenticated).toHaveBeenCalledTimes(1));
    const registerCall = requests.find((r) => r.url.endsWith("/auth/register"));
    expect(registerCall?.body).toEqual({
      email: "minimal@example.com",
      password: "Star2026!",
    });
  });

  it("enforces password strength and Turnstile token before posting email /auth/register", async () => {
    let renderedTurnstileCallback: ((token: string) => void) | null = null;
    (window as { turnstile?: unknown }).turnstile = {
      render: (_el: HTMLElement, opts: { callback?: (tok: string) => void }) => {
        renderedTurnstileCallback = opts.callback ?? null;
        return "widget-1";
      },
      remove: () => {},
    };

    const requests: Array<{ url: string; body?: unknown }> = [];
    vi.stubGlobal("fetch", async (input: string | URL, init?: RequestInit) => {
      const url = String(input);
      const body = init?.body ? JSON.parse(String(init.body)) : undefined;
      requests.push({ url, body });
      if (url.endsWith("/auth/email/status")) {
        return Response.json({
          enabled: false,
          registrationRequiresCode: false,
          usernameEnabled: false,
          turnstileRequired: true,
          turnstileSiteKey: "0xtest-site-key",
        });
      }
      if (url.endsWith("/auth/oauth/providers")) {
        return Response.json({ providers: [], githubLinked: false });
      }
      if (url.endsWith("/auth/register")) {
        return Response.json(sampleSession({ id: "81920463", email: "star@example.com" }));
      }
      return Response.json({});
    });

    const onAuthenticated = vi.fn();
    render(
      <AuthModal
        auth="register"
        onClose={() => {}}
        onAuthenticated={onAuthenticated}
        onToggleMode={() => {}}
      />,
    );

    const emailInput = await screen.findByLabelText("邮箱");
    fireEvent.change(emailInput, { target: { value: "star@example.com" } });
    fireEvent.change(screen.getByLabelText("密码"), { target: { value: "12345678" } });
    fireEvent.change(screen.getByLabelText("确认密码"), { target: { value: "12345678" } });
    fireEvent.click(screen.getByRole("button", { name: "注册并登录" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/过于简单/);
    expect(requests.some((r) => r.url.endsWith("/auth/register"))).toBe(false);

    // Fix password, still blocked until Turnstile completes.
    fireEvent.change(screen.getByLabelText("密码"), { target: { value: "Star2026!" } });
    fireEvent.change(screen.getByLabelText("确认密码"), { target: { value: "Star2026!" } });
    fireEvent.click(screen.getByRole("button", { name: "注册并登录" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/人机安全验证/);
    expect(requests.some((r) => r.url.endsWith("/auth/register"))).toBe(false);

    // Complete Turnstile challenge, agree to legal terms, then register succeeds with turnstileToken.
    await waitFor(() => expect(renderedTurnstileCallback).not.toBeNull());
    act(() => { renderedTurnstileCallback?.("cf-turnstile-token-ok"); });
    fireEvent.click(screen.getByRole("checkbox", { name: "我已阅读并同意" }));
    fireEvent.click(screen.getByRole("button", { name: "注册并登录" }));

    await waitFor(() => expect(onAuthenticated).toHaveBeenCalledTimes(1));
    const registerCall = requests.find((r) => r.url.endsWith("/auth/register"));
    expect(registerCall?.body).toMatchObject({
      email: "star@example.com",
      password: "Star2026!",
      turnstileToken: "cf-turnstile-token-ok",
    });
  });

  it("shows email reset guidance on forgot password and renders email send failure as alert", async () => {
    vi.stubGlobal("fetch", async (input: string | URL) => {
      const url = String(input);
      if (url.endsWith("/auth/email/status")) {
        return Response.json({
          enabled: true,
          registrationRequiresCode: true,
          usernameEnabled: false,
        });
      }
      if (url.endsWith("/auth/oauth/providers")) {
        return Response.json({ providers: [], githubLinked: false });
      }
      if (url.endsWith("/auth/email/code")) {
        return Response.json(
          { code: "EMAIL_DELIVERY_UNAVAILABLE", message: "邮件通道暂时不可用" },
          { status: 503 },
        );
      }
      return Response.json({});
    });

    render(
      <AuthModal
        auth="login"
        onClose={() => {}}
        onAuthenticated={() => {}}
        onToggleMode={() => {}}
      />,
    );

    const forgotButton = await screen.findByRole("button", { name: "忘记密码？" });
    fireEvent.click(forgotButton);
    expect(await screen.findByText(/请输入已绑定并验证的邮箱以接收重置验证码/)).toBeVisible();

    fireEvent.change(screen.getByLabelText("邮箱"), { target: { value: "demo@example.com" } });
    fireEvent.click(screen.getByRole("button", { name: "发送验证码" }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("暂时无法发送验证码");

    // Expanding code input manually and editing clears the delivery error.
    fireEvent.click(screen.getByRole("button", { name: "已有验证码？" }));
    fireEvent.change(await screen.findByLabelText("邮箱验证码"), { target: { value: "12" } });
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("ProfileIdentity, AccountSecurityControls, and OAuthAccountLinks", () => {
  it("shows email-bind nudge for username-only users and persists username update notice", async () => {
    const initial = sampleSession({ email: "", username: "solo_user", displayName: "独行者" });
    setSession(initial);

    vi.stubGlobal("fetch", async (input: string | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith("/auth/email/status")) {
        return Response.json({
          enabled: true,
          registrationRequiresCode: true,
          usernameEnabled: true,
          canManageUsername: true,
          emailVerified: false,
          hasPassword: true,
          canChangePassword: true,
          canChangeEmail: true,
        });
      }
      if (url.endsWith("/auth/oauth/providers")) {
        return Response.json({ providers: ["github"], githubLinked: false });
      }
      if (url.endsWith("/auth/username") && init?.method === "POST") {
        return Response.json({ user: { ...initial.user, username: "renamed_user" } });
      }
      if (url.endsWith("/account/avatar")) {
        return Response.json({ source: "default", provider: null, url: null });
      }
      return Response.json({});
    });

    const onSession = vi.fn();
    let latestSession: Session | null = initial;
    const { rerender } = render(
      <ProfileIdentity
        session={latestSession}
        activeProfile={sampleProfile}
        busy={false}
        onLogin={() => {}}
        onLogout={() => {}}
      />,
    );
    const unsub = subscribeSession(() => {
      latestSession = getSession();
      onSession(latestSession);
      rerender(
        <ProfileIdentity
          session={latestSession}
          activeProfile={sampleProfile}
          busy={false}
          onLogin={() => {}}
          onLogout={() => {}}
        />,
      );
    });

    expect(await screen.findByText(/当前为纯用户名账号，建议绑定常用邮箱/)).toBeVisible();

    // Open username dialog and update username.
    fireEvent.click(screen.getByRole("button", { name: "修改用户名" }));
    fireEvent.change(await screen.findByLabelText("新用户名"), { target: { value: "renamed_user" } });
    fireEvent.change(screen.getByLabelText("当前账号密码"), { target: { value: "Pass1234!" } });
    fireEvent.click(screen.getByRole("button", { name: "确认修改用户名" }));

    expect(await screen.findByText(/用户名已修改为 @renamed_user/)).toBeVisible();
    expect(screen.getByText("@renamed_user")).toBeVisible();
    expect(onSession).toHaveBeenCalled();
    unsub();
  });

  it("guards last-credential OAuth unlink and supports passwordless OAuth unlink & link", async () => {
    const oauthOnly = sampleSession({ email: "gh@example.com", username: undefined });
    setSession(oauthOnly);

    const linkedState: Record<string, boolean> = { github: true, google: false, discord: false };
    const requests: Array<{ url: string; method?: string; body?: unknown }> = [];

    vi.stubGlobal("fetch", async (input: string | URL, init?: RequestInit) => {
      const url = String(input);
      const body = init?.body ? JSON.parse(String(init.body)) : undefined;
      requests.push({ url, method: init?.method, body });
      if (url.endsWith("/auth/email/status")) {
        return Response.json({
          enabled: true,
          registrationRequiresCode: true,
          usernameEnabled: true,
          canManageUsername: true,
          emailVerified: true,
          hasPassword: false,
          canChangePassword: true,
          canChangeEmail: true,
        });
      }
      if (url.endsWith("/auth/oauth/providers")) {
        return Response.json({
          providers: ["github", "google", "discord"],
          githubLinked: linkedState.github,
          googleLinked: linkedState.google,
          discordLinked: linkedState.discord,
        });
      }
      if (url.endsWith("/auth/oauth/google") && init?.method === "DELETE") {
        linkedState.google = false;
        return Response.json({ unlinked: true });
      }
      if (url.endsWith("/account/avatar")) {
        return Response.json({ source: "default", provider: null, url: null });
      }
      return Response.json({});
    });

    // Case 1: Only 1 linked provider and no password -> unlink button must be disabled.
    const { unmount } = render(
      <ProfileIdentity
        session={oauthOnly}
        activeProfile={sampleProfile}
        busy={false}
        onLogin={() => {}}
        onLogout={() => {}}
      />,
    );

    const singleUnlink = await screen.findByRole("button", { name: "解绑" });
    expect(singleUnlink).toBeDisabled();
    expect(singleUnlink).toHaveAttribute("title", expect.stringContaining("唯一登录方式"));

    // Passwordless link dialog shows NO password input.
    fireEvent.click(screen.getByRole("button", { name: "绑定 Discord" }));
    expect(await screen.findByText(/当前为无密码账号，将校验近期登录状态直接发起绑定/)).toBeVisible();
    expect(screen.queryByLabelText("当前账号密码")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "取消" }));
    unmount();

    // Case 2: 2 linked providers and no password -> can unlink Google without password.
    linkedState.google = true;
    render(
      <ProfileIdentity
        session={oauthOnly}
        activeProfile={sampleProfile}
        busy={false}
        onLogin={() => {}}
        onLogout={() => {}}
      />,
    );

    const unlinkButtons = await screen.findAllByRole("button", { name: "解绑" });
    expect(unlinkButtons).toHaveLength(2);
    expect(unlinkButtons[1]).not.toBeDisabled();

    fireEvent.click(unlinkButtons[1]);
    expect(await screen.findByRole("heading", { name: "解绑 Google" })).toBeVisible();
    expect(screen.queryByLabelText("当前账号密码")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "确认解绑 Google" }));

    expect(await screen.findByText("已解绑 Google 登录。")).toBeVisible();
    const deleteCall = requests.find((r) => r.url.endsWith("/auth/oauth/google") && r.method === "DELETE");
    expect(deleteCall).toBeDefined();
    expect(deleteCall?.body).toBeUndefined();
  });

  it("revokes all sessions from the logout-all confirmation dialog", async () => {
    const initial = sampleSession();
    setSession(initial);
    let logoutAllCalled = false;

    vi.stubGlobal("fetch", async (input: string | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith("/auth/email/status")) {
        return Response.json({
          enabled: false,
          registrationRequiresCode: false,
          usernameEnabled: true,
          canManageUsername: true,
          hasPassword: true,
          canChangePassword: true,
          canChangeEmail: false,
        });
      }
      if (url.endsWith("/auth/oauth/providers")) {
        return Response.json({ providers: [], githubLinked: false });
      }
      if (url.endsWith("/auth/sessions")) {
        return Response.json({
          total: 1,
          sessions: [
            {
              id: "sess-1",
              current: true,
              deviceLabel: "Chrome · Windows",
              platform: "desktop",
              authMethod: "email",
              location: "",
              createdAt: "2026-04-01T00:00:00Z",
              lastSeenAt: "2026-04-01T00:00:00Z",
              expiresAt: "2026-05-01T00:00:00Z",
            },
          ],
        });
      }
      if (url.endsWith("/auth/logout-all") && init?.method === "POST") {
        logoutAllCalled = true;
        return Response.json({ revokedCount: 3 });
      }
      if (url.endsWith("/account/avatar")) {
        return Response.json({ source: "default", provider: null, url: null });
      }
      return Response.json({});
    });

    render(
      <ProfileIdentity
        session={initial}
        activeProfile={sampleProfile}
        busy={false}
        onLogin={() => {}}
        onLogout={() => {}}
      />,
    );

    fireEvent.click(await screen.findByRole("button", { name: "管理设备" }));
    const devicesDialog = await screen.findByRole("dialog", { name: "已登录设备管理" });
    fireEvent.click(await within(devicesDialog).findByRole("button", { name: "退出全部设备" }));
    expect(await within(devicesDialog).findByRole("region", { name: "确认退出全部设备" })).toBeVisible();
    fireEvent.click(within(devicesDialog).getByRole("button", { name: "确认退出全部设备" }));

    await waitFor(() => expect(logoutAllCalled).toBe(true));
    expect(getSession()).toBeNull();
  });

  it("displays and copies the 8-digit user ID on ProfileIdentity", async () => {
    const initial = sampleSession({ id: "48291036", email: "copy@example.com", username: undefined, displayName: "copy" });
    setSession(initial);
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    vi.stubGlobal("fetch", async (input: string | URL) => {
      const url = String(input);
      if (url.endsWith("/auth/email/status")) {
        return Response.json({
          enabled: false,
          registrationRequiresCode: false,
          usernameEnabled: false,
          canManageUsername: true,
          hasPassword: true,
          canChangePassword: true,
          canChangeEmail: false,
        });
      }
      if (url.endsWith("/auth/oauth/providers")) {
        return Response.json({ providers: [], githubLinked: false });
      }
      if (url.endsWith("/account/avatar")) {
        return Response.json({ source: "default", provider: null, url: null });
      }
      return Response.json({});
    });

    render(
      <ProfileIdentity
        session={initial}
        activeProfile={sampleProfile}
        busy={false}
        onLogin={() => {}}
        onLogout={() => {}}
      />,
    );

    const copyBtn = await screen.findByRole("button", { name: "复制用户 ID 48291036" });
    expect(copyBtn).toHaveTextContent("ID: 48291036");
    fireEvent.click(copyBtn);
    await waitFor(() => expect(writeText).toHaveBeenCalledExactlyOnceWith("48291036"));
    expect(await screen.findByText("已复制")).toBeVisible();
    expect(await screen.findByRole("button", { name: "设置用户名" })).toBeVisible();
  });
});
