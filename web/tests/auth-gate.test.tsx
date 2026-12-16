import { afterEach, it, expect, vi } from "vitest";
import { act, render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { StrictMode, useState } from "react";
import { webcrypto } from "node:crypto";
import App from "../src/App";
import { getSession, setSession } from "../src/api";
import { deliverOAuthReturnToOpener } from "../src/auth/oauthReturnChannel";
import { AuthModal } from "../src/components/AuthModal";
import { ProfileIdentity } from "../src/pages/profile/ProfileIdentity";
import { getActiveProfile } from "../src/profile/profileManager";
import type { Session } from "../src/types";

const createFakeTab = () => ({ closed: false, location: { href: "about:blank", replace: vi.fn() }, close: vi.fn() } as unknown as Window);

const launch = vi.hoisted(() => ({
  openOAuthAuthorization: vi.fn(async (_provider: string, _url: string, _tab?: Window) => true),
  navigateSameTabOAuthAuthorization: vi.fn((_provider: string, _url: string) => false),
  reserveOAuthAuthorizationTab: vi.fn<() => Window | null>(() => ({ closed: false, location: { href: "about:blank", replace: vi.fn() }, close: vi.fn() } as unknown as Window)),
  reserveDesktopOAuthReturn: vi.fn<(token: string) => Promise<{ port: number; token: string } | undefined>>(async () => undefined),
  takeDesktopOAuthReturn: vi.fn<(token: string) => Promise<[string, string] | null>>(async () => null),
  cancelDesktopOAuthReturn: vi.fn(async (_token: string) => {}),
}));
const { openOAuthAuthorization } = launch;
vi.mock("../src/auth/openOAuthAuthorization", async (original) => ({ ...await original<object>(), ...launch }));

const ATTEMPT_ID = "22222222-2222-4222-8222-222222222222";
const RETURN_TICKET = "T".repeat(43);

const account = (id: string): Session => ({
  user: { id, email: `${id}@example.test`, displayName: id, role: "USER", status: "ACTIVE" },
  accessToken: `synthetic-access-${id}`, refreshToken: `synthetic-refresh-${id}`, expiresIn: 900,
});
const authorizationUrl = "https://github.com/login/oauth/authorize?client_id=synthetic&state=state-only";
const qqAuthorizationUrl = "https://graph.qq.com/oauth2.0/authorize?client_id=1234&state=fixture";
const linuxDoAuthorizationUrl = "https://connect.linux.do/oauth2/authorize?client_id=fixture&state=fixture";

afterEach(() => {
  setSession(null);
  openOAuthAuthorization.mockReset().mockResolvedValue(true);
  launch.navigateSameTabOAuthAuthorization.mockReset().mockReturnValue(false);
  launch.reserveOAuthAuthorizationTab.mockReset().mockImplementation(() => createFakeTab());
  launch.reserveDesktopOAuthReturn.mockReset().mockResolvedValue(undefined);
  launch.takeDesktopOAuthReturn.mockReset().mockResolvedValue(null);
  launch.cancelDesktopOAuthReturn.mockClear();
  window.sessionStorage.clear();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function oauthFetch(
  handler: (path: string, init: RequestInit) => Response | Promise<Response>,
  avatarRead?: (init: RequestInit) => Response,
  email?: (path: string, init: RequestInit) => Response,
) {
  vi.stubGlobal("crypto", webcrypto);
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    if (avatarRead && url.endsWith("/api/v1/me/avatar?discordAvatar=1&qqAvatar=1&linuxdoAvatar=1")) return avatarRead(init);
    const emailStart = url.indexOf("/auth/email/");
    if (email && emailStart >= 0) return email(url.slice(emailStart), init);
    const start = url.indexOf("/auth/oauth/");
    return start < 0 ? new Response(null, { status: 404 }) : handler(url.slice(start), init);
  });
}

function openLogin(authenticated = vi.fn()) {
  return render(<StrictMode><AuthModal auth="login" onClose={vi.fn()} onAuthenticated={authenticated} onToggleMode={vi.fn()} /></StrictMode>);
}

it("Google 登录通过同源弹窗回传 returnTicket 自动完成，全程无确认码、无 Cookie", async () => {
  const authenticated = vi.fn();
  const next = account("google-user");
  const paths: string[] = [];
  oauthFetch((path, init) => {
    paths.push(path);
    expect(init.credentials).toBe("omit");
    expect(new Headers(init.headers).has("Authorization")).toBe(false);
    if (path === "/auth/oauth/providers") {
      return Response.json({ providers: ["github", "google"], githubLinked: false, googleLinked: false });
    }
    if (path === "/auth/oauth/google/start") {
      expect(JSON.parse(String(init.body))).toEqual({
        intent: "login",
        challenge: expect.stringMatching(/^[\w-]{43}$/),
        webReturnUrl: `${window.location.origin}/`,
      });
      return Response.json({
        attemptId: ATTEMPT_ID, expiresIn: 300,
        authorizationUrl: "https://accounts.google.com/o/oauth2/v2/auth?state=fixture",
      });
    }
    expect(path).toBe("/auth/oauth/google/finish");
    const body = JSON.parse(String(init.body));
    expect(body.attemptId).toBe(ATTEMPT_ID);
    return Response.json(body.returnTicket === RETURN_TICKET
      ? { status: "signed-in", session: next }
      : { status: "pending" });
  });
  openLogin(authenticated);
  expect(await screen.findByRole("button", { name: "使用 GitHub 登录" })).toBeEnabled();
  fireEvent.click(screen.getByRole("button", { name: "使用 Google 登录" }));
  expect(await screen.findByText(/请在新打开的 Google 页面完成确认/)).toBeInTheDocument();
  expect(screen.queryByLabelText(/确认码/)).toBeNull();

  const acked = await deliverOAuthReturnToOpener({ provider: "google", attemptId: ATTEMPT_ID, returnTicket: RETURN_TICKET });
  expect(acked).toBe(true);
  await waitFor(() => expect(authenticated).toHaveBeenCalledExactlyOnceWith(next, "login"));
  expect(screen.queryByLabelText(/确认码/)).toBeNull();
  expect(paths).toEqual(["/auth/oauth/providers", "/auth/oauth/google/start", "/auth/oauth/google/finish", "/auth/oauth/google/finish"]);
});

it("跨浏览器一键确认后原窗口自动完成 Google 登录，无需输入确认码", async () => {
  const authenticated = vi.fn();
  const next = account("google-approved-user");
  let approved!: (response: Response) => void;
  oauthFetch((path, init) => {
    expect(init.credentials).toBe("omit");
    expect(new Headers(init.headers).has("Authorization")).toBe(false);
    if (path === "/auth/oauth/providers") {
      return Response.json({ providers: ["google"], githubLinked: false, googleLinked: false });
    }
    if (path === "/auth/oauth/google/start") {
      return Response.json({
        attemptId: ATTEMPT_ID, expiresIn: 300,
        authorizationUrl: "https://accounts.google.com/o/oauth2/v2/auth?state=fixture",
      });
    }
    expect(path).toBe("/auth/oauth/google/finish");
    expect(JSON.parse(String(init.body))).toEqual({ attemptId: ATTEMPT_ID, verifier: expect.stringMatching(/^[\w-]{43}$/) });
    return new Promise(resolve => { approved = resolve; });
  });
  openLogin(authenticated);
  fireEvent.click(await screen.findByRole("button", { name: "使用 Google 登录" }));
  expect(await screen.findByText(/请在新打开的 Google 页面完成确认/)).toBeInTheDocument();
  expect(screen.queryByLabelText(/确认码/)).toBeNull();
  await act(async () => approved(Response.json({ status: "signed-in", session: next })));
  expect(authenticated).toHaveBeenCalledExactlyOnceWith(next, "login");
  expect(screen.queryByLabelText(/确认码/)).toBeNull();
});

it.each([
  ["github", "GitHub", authorizationUrl],
  ["discord", "Discord", "https://discord.com/oauth2/authorize?state=fixture"],
  ["qq", "QQ", qqAuthorizationUrl],
  ["linuxdo", "LINUX DO", linuxDoAuthorizationUrl],
])("全渠道通过同源回传自动完成 %s 登录（零 Cookie / 零确认码）", async (provider, label, url) => {
  const authenticated = vi.fn();
  const next = account(provider + "-browser-user");
  oauthFetch((path, init) => {
    expect(init.credentials).toBe("omit");
    expect(new Headers(init.headers).has("Authorization")).toBe(false);
    if (path.endsWith("/providers")) return Response.json({ providers: [provider], githubLinked: false });
    if (path.endsWith("/start")) return Response.json({ attemptId: ATTEMPT_ID, expiresIn: 300, authorizationUrl: url });
    const body = JSON.parse(String(init.body));
    return Response.json(body.returnTicket === RETURN_TICKET ? { status: "signed-in", session: next } : { status: "pending" });
  });
  openLogin(authenticated);
  fireEvent.click(await screen.findByRole("button", { name: "使用 " + label + " 登录" }));
  await screen.findByText(new RegExp(`请在新打开的 ${label} 页面完成确认`));
  const acked = await deliverOAuthReturnToOpener({ provider: provider as "github" | "discord" | "qq" | "linuxdo", attemptId: ATTEMPT_ID, returnTicket: RETURN_TICKET });
  expect(acked).toBe(true);
  await waitFor(() => expect(authenticated).toHaveBeenCalledExactlyOnceWith(next, "login"));
  expect(screen.queryByLabelText(/确认码/)).toBeNull();
});

it.each([
  ["github", "GitHub", authorizationUrl],
  ["qq", "QQ", qqAuthorizationUrl],
  ["linuxdo", "LINUX DO", linuxDoAuthorizationUrl],
])("桌面用本机回环 43 位 returnTicket 自动完成 %s 登录，全程无确认码", async (provider, label, url) => {
  const authenticated = vi.fn();
  const next = account("desktop-browser-user");
  const finish = vi.fn();
  launch.reserveOAuthAuthorizationTab.mockReturnValue(null);
  launch.reserveDesktopOAuthReturn.mockImplementationOnce(async token => ({ token, port: 49153 }));
  launch.takeDesktopOAuthReturn.mockResolvedValueOnce(null).mockResolvedValueOnce([ATTEMPT_ID, RETURN_TICKET]);
  oauthFetch((path, init) => {
    expect(init.credentials).toBe("omit");
    if (path.endsWith("/providers")) return Response.json({ providers: [provider], githubLinked: false, desktopOAuthReturn: true });
    const input = JSON.parse(String(init.body));
    if (path.endsWith("/start")) {
      expect(input).toMatchObject({ intent: "login", desktopReturn: { port: 49153, token: expect.stringMatching(/^[\w-]{43}$/) } });
      expect(input.webReturnUrl).toBeUndefined();
      return Response.json({ attemptId: ATTEMPT_ID, expiresIn: 300, authorizationUrl: url });
    }
    finish(input);
    return Response.json(input.returnTicket === RETURN_TICKET
      ? { status: "signed-in", session: next } : { status: "pending" });
  });
  openLogin(authenticated);
  fireEvent.click(await screen.findByRole("button", { name: `使用 ${label} 登录` }));
  await waitFor(() => expect(finish).toHaveBeenCalledTimes(1));
  expect(screen.queryByLabelText(/确认码/)).toBeNull();
  expect(screen.getByRole("status")).toHaveTextContent(`请在新打开的 ${label} 页面完成确认`);
  await waitFor(() => expect(authenticated).toHaveBeenCalledExactlyOnceWith(next, "login"), { timeout: 6000 });
  expect(finish.mock.calls[1]?.[0]).toMatchObject({ attemptId: ATTEMPT_ID, returnTicket: RETURN_TICKET });
  expect(launch.cancelDesktopOAuthReturn).toHaveBeenCalledWith(launch.reserveDesktopOAuthReturn.mock.calls[0]?.[0]);
});

it.each([
  ["qq", "QQ", qqAuthorizationUrl],
  ["linuxdo", "LINUX DO", linuxDoAuthorizationUrl],
])("从注册入口打开 %s，授权后直接验证邮箱并登录，错误验证码可重试", async (provider, label, url) => {
  const authenticated = vi.fn();
  const next = account(provider + "-new-user");
  const proofs: unknown[] = [];
  const delivered = vi.fn();
  oauthFetch((path, init) => {
    expect(init.credentials).toBe("omit");
    if (path.endsWith("/providers")) return Response.json({
      providers: ["github", provider], githubLinked: false, [provider + "Linked"]: false,
    });
    if (path.endsWith("/start")) return Response.json({ attemptId: ATTEMPT_ID, expiresIn: 300, authorizationUrl: url });
    expect(path).toBe(`/auth/oauth/${provider}/finish`);
    const body = JSON.parse(String(init.body));
    expect(body).toMatchObject({ attemptId: ATTEMPT_ID, verifier: expect.stringMatching(/^[\w-]{43}$/) });
    if (body.returnTicket !== RETURN_TICKET) return Response.json({ status: "pending" });
    if (!body.emailRegistration) return Response.json({ status: "email-verification-required" });
    proofs.push(body.emailRegistration);
    return body.emailRegistration.code !== "038271"
      ? Response.json({ code: "EMAIL_CODE_INVALID" }, { status: 400 })
      : Response.json({ status: "signed-in", session: next });
  }, undefined, (path, init) => {
    if (path.endsWith("/status")) return Response.json({ enabled: true, registrationRequiresCode: true });
    expect(path).toBe("/auth/email/code");
    delivered(JSON.parse(String(init.body)));
    return Response.json({ expiresIn: 600, retryAfter: 60 });
  });
  render(<AuthModal auth="register" onClose={vi.fn()} onAuthenticated={authenticated} onToggleMode={vi.fn()} />);
  fireEvent.click(await screen.findByRole("button", { name: `使用 ${label} 登录` }));
  await screen.findByText(new RegExp(`请在新打开的 ${label} 页面完成确认`));
  await deliverOAuthReturnToOpener({ provider: provider as "qq" | "linuxdo", attemptId: ATTEMPT_ID, returnTicket: RETURN_TICKET });
  const submit = await screen.findByRole("button", { name: "验证邮箱并登录" });
  expect(openOAuthAuthorization).toHaveBeenCalledOnce();
  expect(screen.queryByLabelText(/确认码/)).toBeNull();
  expect(screen.getByLabelText("密码", { exact: true })).not.toBeVisible();
  const email = screen.getByRole("textbox", { name: "邮箱" });
  expect(email).toHaveFocus();
  fireEvent.change(email, { target: { value: " MyQQ@Example.Test " } });
  const code = screen.getByRole("textbox", { name: "邮箱验证码" });
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "发送验证码" })); });
  expect(delivered).toHaveBeenCalledExactlyOnceWith({ purpose: "register", email: "myqq@example.test" });
  expect(code).toHaveFocus();
  fireEvent.change(code, { target: { value: "123456" } });
  await act(async () => { fireEvent.click(submit); });
  expect(screen.getByRole("alert")).toHaveTextContent("验证码无效");
  expect(code).toHaveFocus();
  expect(authenticated).not.toHaveBeenCalled();
  fireEvent.change(code, { target: { value: "038271" } });
  await act(async () => { fireEvent.click(submit); });
  expect(proofs).toEqual([{ email: "myqq@example.test", code: "123456" }, { email: "myqq@example.test", code: "038271" }]);
  expect(authenticated).toHaveBeenCalledExactlyOnceWith(next, "register");
});

it("用 Discord 登录时打开专属授权页，并在同源回传后自动登录", async () => {
  const authenticated = vi.fn();
  const next = account("discord-user");
  const discordAuthorization = "https://discord.com/oauth2/authorize?client_id=123&state=fixture";
  const paths: string[] = [];
  oauthFetch((path, init) => {
    paths.push(path);
    expect(init.credentials).toBe("omit");
    expect(new Headers(init.headers).has("Authorization")).toBe(false);
    if (path === "/auth/oauth/providers") {
      return Response.json({ providers: ["discord"], githubLinked: false, discordLinked: false });
    }
    if (path === "/auth/oauth/discord/start") {
      expect(JSON.parse(String(init.body))).toEqual({
        intent: "login",
        challenge: expect.stringMatching(/^[\w-]{43}$/),
        webReturnUrl: `${window.location.origin}/`,
      });
      return Response.json({ attemptId: ATTEMPT_ID, expiresIn: 300, authorizationUrl: discordAuthorization });
    }
    expect(path).toBe("/auth/oauth/discord/finish");
    const body = JSON.parse(String(init.body));
    expect(body).toMatchObject({ attemptId: ATTEMPT_ID, verifier: expect.stringMatching(/^[\w-]{43}$/) });
    return Response.json(body.returnTicket === RETURN_TICKET
      ? { status: "signed-in", session: next } : { status: "pending" });
  });
  openLogin(authenticated);
  fireEvent.click(await screen.findByRole("button", { name: "使用 Discord 登录" }));
  await screen.findByText(/请在新打开的 Discord 页面完成确认/);
  expect(openOAuthAuthorization).toHaveBeenCalledOnce();
  await deliverOAuthReturnToOpener({ provider: "discord", attemptId: ATTEMPT_ID, returnTicket: RETURN_TICKET });
  await waitFor(() => expect(authenticated).toHaveBeenCalledExactlyOnceWith(next, "login"));
  expect(paths).toEqual(["/auth/oauth/providers", "/auth/oauth/discord/start", "/auth/oauth/discord/finish", "/auth/oauth/discord/finish"]);
});

it.each([
  ["discord", "Discord", false], ["discord", "Discord", true],
  ["linuxdo", "LINUX DO", false], ["linuxdo", "LINUX DO", true],
])("按 %s 绑定状态显示账号入口（%s 已绑定 %s）", async (provider, label, linked) => {
  const session = account(provider + "-link");
  setSession(session);
  oauthFetch((path, init) => {
    expect(path).toBe("/auth/oauth/providers");
    expect(new Headers(init.headers).get("Authorization")).toBe(`Bearer ${session.accessToken}`);
    return Response.json({ providers: [provider], githubLinked: false, [provider + "Linked"]: linked });
  });
  render(<ProfileIdentity session={session} activeProfile={getActiveProfile()} busy={false} onLogin={vi.fn()} onLogout={vi.fn()} />);
  if (linked) {
    expect(await screen.findByText(`${label} 已绑定`)).toBeVisible();
    expect(screen.queryByRole("button", { name: `绑定 ${label}` })).not.toBeInTheDocument();
  } else {
    fireEvent.click(await screen.findByRole("button", { name: `绑定 ${label}` }));
    const form = within(screen.getByRole("dialog", { name: `绑定 ${label}` }));
    await waitFor(() => expect(form.getByLabelText("当前账号密码")).toHaveFocus());
  }
});

it("原生壳提供 Discord 系统浏览器授权入口", async () => {
  vi.stubGlobal("XuanyuNative", { postMessage: vi.fn() });
  oauthFetch(() => Response.json({ providers: ["github", "discord"], githubLinked: false, discordLinked: false }));
  openLogin();
  expect(await screen.findByRole("button", { name: "使用 GitHub 登录" })).toBeEnabled();
  expect(screen.getByRole("button", { name: "使用 Discord 登录" })).toBeEnabled();
});

function emailAuthFetch(handler: (path: string, init: RequestInit) => Response | Promise<Response>) {
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    const start = url.indexOf("/auth/");
    return start >= 0 && !url.includes("/oauth/") ? handler(url.slice(start), init) : new Response(null, { status: 404 });
  });
}

const mailStatus = { enabled: true, registrationRequiresCode: true };

it.each([true, false, undefined] as const)("首次设置自定义用户名时无需旧密码并提示展示用途（hasPassword=%s）", async (hasPassword) => {
  const session = account("new-username");
  setSession(session);
  emailAuthFetch((path, init) => {
    if (path.endsWith("/status")) {
      return Response.json({ ...mailStatus, usernameEnabled: false, canManageUsername: true, hasPassword, canChangePassword: true });
    }
    expect(path).toBe("/auth/username");
    expect(JSON.parse(String(init.body))).toEqual({ username: "star_walker" });
    return Response.json({ user: { ...session.user, username: "star_walker" } });
  });
  render(<ProfileIdentity session={session} activeProfile={getActiveProfile()} busy={false} onLogin={vi.fn()} onLogout={vi.fn()} />);
  fireEvent.click(await screen.findByRole("button", { name: "设置用户名" }));
  const dialog = within(screen.getByRole("dialog", { name: "设置用户名" }));
  expect(dialog.getByText(/设置专属的自定义用户名/)).toBeVisible();
  expect(dialog.queryByLabelText("当前账号密码")).toBeNull();
  fireEvent.change(dialog.getByLabelText("用户名", { exact: true }), { target: { value: "star_walker" } });
  fireEvent.click(dialog.getByRole("button", { name: "确认设置用户名" }));
  expect(await screen.findByText("自定义用户名 @star_walker 已保存。")).toBeVisible();
  expect(getSession()?.user.username).toBe("star_walker");
});

it("邮箱验证码登录使用匿名请求，支持粘贴验证码并按发送回执限制重发", async () => {
  const authenticated = vi.fn();
  const payloads: unknown[] = [];
  const session = account("signed-in");
  setSession(account("another-account"));
  emailAuthFetch((path, init) => {
    expect(new Headers(init.headers).has("Authorization")).toBe(false);
    if (path.endsWith("/status")) return Response.json(mailStatus);
    payloads.push(JSON.parse(String(init.body)));
    if (path.endsWith("/code")) return Response.json({ expiresIn: 600, retryAfter: 60 });
    expect(path).toBe("/auth/email/complete");
    return Response.json(session);
  });
  openLogin(authenticated);
  expect(screen.getByLabelText("密码", { exact: true })).toBeVisible();
  fireEvent.click(await screen.findByRole("tab", { name: "验证码登录" }));
  const email = screen.getByLabelText("邮箱", { exact: true });
  const send = screen.getByRole("button", { name: "发送验证码" });
  fireEvent.click(send);
  expect(payloads).toEqual([]);
  fireEvent.change(email, { target: { value: " Signed-In@Example.Test " } });

  vi.useFakeTimers();
  await act(async () => { fireEvent.click(send); });
  expect(screen.getByRole("button", { name: /60 秒/ })).toBeDisabled();
  expect(screen.getByRole("status")).toHaveTextContent("垃圾邮件");
  const code = screen.getByLabelText("邮箱验证码");
  expect(code).toHaveFocus();
  expect(code).toHaveAttribute("autocomplete", "one-time-code");
  expect(code).toHaveAttribute("inputmode", "numeric");
  await act(async () => { await vi.advanceTimersByTimeAsync(59_000); });
  expect(screen.getByRole("button", { name: /1 秒/ })).toBeDisabled();
  await act(async () => { await vi.advanceTimersByTimeAsync(1_000); });
  expect(screen.getByRole("button", { name: "重新发送验证码" })).toBeEnabled();
  fireEvent.change(code, { target: { value: "012 345" } });
  expect(code).toHaveValue("012345");
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "登录" })); });
  expect(payloads).toEqual([
    { purpose: "login", email: "signed-in@example.test" },
    { purpose: "login", email: "signed-in@example.test", code: "012345" },
  ]);
  expect(authenticated).toHaveBeenCalledExactlyOnceWith(session, "login");
});

it("服务器重发限制和验证码错误都可原地恢复，切换登录方式保留同一邮箱的重发时间", async () => {
  emailAuthFetch((path) => {
    if (path.endsWith("/status")) return Response.json(mailStatus);
    if (path.endsWith("/code")) return Response.json({ code: "EMAIL_CODE_COOLDOWN" }, {
      status: 429, headers: { "Retry-After": "12" },
    });
    return Response.json({ code: "EMAIL_CODE_INVALID" }, { status: 400 });
  });
  openLogin();
  fireEvent.click(await screen.findByRole("tab", { name: "验证码登录" }));
  fireEvent.change(screen.getByLabelText("邮箱", { exact: true }), { target: { value: "a@example.test" } });
  vi.useFakeTimers();
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "发送验证码" })); });
  expect(screen.getByRole("button", { name: /12 秒/ })).toBeDisabled();
  fireEvent.click(screen.getByRole("tab", { name: "密码登录" }));
  fireEvent.click(screen.getByRole("tab", { name: "验证码登录" }));
  expect(screen.getByRole("button", { name: /12 秒/ })).toBeDisabled();
  const code = screen.getByLabelText("邮箱验证码");
  fireEvent.change(code, { target: { value: "123456" } });
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "登录" })); });
  expect(screen.getByRole("alert")).toHaveTextContent(/验证码.*无效或已过期/);
  expect(code).toHaveFocus();
  expect(code).toHaveValue("123456");
  expect(code).toHaveAttribute("aria-invalid", "true");
  fireEvent.change(code, { target: { value: "654321" } });
  expect(screen.queryByRole("alert")).toBeNull();
});

it("切换邮箱清除已填验证码，原邮箱的回执按实际时间过期", async () => {
  emailAuthFetch((path) => path.endsWith("/status")
    ? Response.json(mailStatus) : Response.json({ expiresIn: 600, retryAfter: 60 }));
  openLogin();
  fireEvent.click(await screen.findByRole("tab", { name: "验证码登录" }));
  const email = screen.getByLabelText("邮箱", { exact: true });
  const code = screen.getByLabelText("邮箱验证码");
  fireEvent.change(email, { target: { value: "a@example.test" } });
  vi.useFakeTimers();
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "发送验证码" })); });
  fireEvent.change(code, { target: { value: "321654" } });
  fireEvent.change(email, { target: { value: "b@example.test" } });
  expect(code).toHaveValue("");
  expect(screen.queryByRole("status")).toBeNull();
  expect(screen.getByRole("button", { name: "发送验证码" })).toBeEnabled();
  await act(async () => { await vi.advanceTimersByTimeAsync(600_000); });
  fireEvent.change(email, { target: { value: "a@example.test" } });
  expect(screen.getByRole("status")).toHaveTextContent("验证码已过期");
  expect(screen.getByRole("button", { name: "重新发送验证码" })).toBeEnabled();
});

it("需要验证的注册提交昵称和验证码并登录", async () => {
  const authenticated = vi.fn();
  const requests: unknown[] = [];
  const session = account("new-account");
  emailAuthFetch((path, init) => {
    if (path.endsWith("/status")) return Response.json(mailStatus);
    const body = JSON.parse(String(init.body));
    requests.push([path, body]);
    if (path.endsWith("/code")) return Response.json({ expiresIn: 600, retryAfter: 60 });
    return Response.json(session);
  });
  render(<AuthModal auth="register" onClose={vi.fn()} onAuthenticated={authenticated} onToggleMode={vi.fn()} />);
  const code = await screen.findByLabelText("邮箱验证码");
  fireEvent.change(screen.getByLabelText("昵称（选填）"), { target: { value: "新用户" } });
  fireEvent.change(screen.getByLabelText("邮箱", { exact: true }), { target: { value: "new-account@example.test" } });
  fireEvent.change(screen.getByLabelText("密码", { exact: true }), { target: { value: "synthetic-password" } });
  fireEvent.change(screen.getByLabelText("确认密码"), { target: { value: "synthetic-password" } });
  fireEvent.click(screen.getByRole("button", { name: "发送验证码" }));
  await screen.findByRole("status");
  fireEvent.change(code, { target: { value: "314159" } });
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "注册并登录" })); });
  expect(requests).toEqual([
    ["/auth/email/code", { purpose: "register", email: "new-account@example.test" }],
    ["/auth/email/complete", { purpose: "register", email: "new-account@example.test", code: "314159", displayName: "新用户", password: "synthetic-password" }],
  ]);
  expect(authenticated).toHaveBeenCalledExactlyOnceWith(session, "register");
});

it("在发注册验证码前说明已有账号的登录路径，并保留邮箱", async () => {
  const mailRequest = vi.fn();
  emailAuthFetch((path) => {
    if (path.endsWith("/status")) return Response.json(mailStatus);
    mailRequest(path);
    return Response.json({ expiresIn: 600, retryAfter: 60 });
  });
  function Form() {
    const [mode, setMode] = useState<"login" | "register">("register");
    return <AuthModal auth={mode} onClose={() => {}} onAuthenticated={() => {}} onToggleMode={setMode} />;
  }
  render(<Form />);
  const send = await screen.findByRole("button", { name: "发送验证码" });
  const existing = screen.getByRole("button", { name: "已有账号？去登录" });
  expect(screen.getByText("注册验证码只发送给尚未注册的邮箱。")).toBeVisible();
  expect(existing.compareDocumentPosition(send) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  fireEvent.change(screen.getByLabelText("邮箱", { exact: true }), { target: { value: "prior@example.test" } });
  fireEvent.click(existing);
  expect(screen.getByRole("heading", { name: "欢迎回来" })).toBeVisible();
  expect(screen.getByLabelText("邮箱", { exact: true })).toHaveValue("prior@example.test");
  expect(mailRequest).not.toHaveBeenCalled();
});

it("LINUX DO 验证邮箱之前可切换到已有账号登录，已填地址随表单带回", async () => {
  const mailRequest = vi.fn();
  oauthFetch((path) => {
    if (path.endsWith("/providers")) return Response.json({ providers: ["linuxdo"], githubLinked: false, oauthBrowserOrigin: window.location.origin });
    if (path.endsWith("/start")) return Response.json({ attemptId: "existing-account", expiresIn: 300, authorizationUrl: linuxDoAuthorizationUrl });
    return Response.json({ status: "email-verification-required" });
  }, undefined, (path) => {
    if (path.endsWith("/status")) return Response.json(mailStatus);
    mailRequest(path);
    return Response.json({ expiresIn: 600, retryAfter: 60 });
  });
  openLogin();
  fireEvent.click(await screen.findByRole("button", { name: "使用 LINUX DO 登录" }));
  const verify = await screen.findByRole("button", { name: "验证邮箱并登录" });
  const existing = screen.getByRole("button", { name: "已有账号？去登录" });
  expect(screen.getByText("登录后可在「档案」中绑定 LINUX DO。")).toBeVisible();
  fireEvent.change(screen.getByRole("textbox", { name: "邮箱" }), { target: { value: "prior@example.test" } });
  fireEvent.click(existing);
  expect(verify).not.toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "欢迎回来" })).toBeVisible();
  expect(screen.getByLabelText("邮箱", { exact: true })).toHaveValue("prior@example.test");
  expect(screen.getByLabelText("密码", { exact: true })).toHaveFocus();
  expect(mailRequest).not.toHaveBeenCalled();
});

it("注册窗口也可以通过受支持的第三方授权直接创建会话", async () => {
  const authenticated = vi.fn();
  const next = account("new-github-account");
  const mailRequest = vi.fn();
  oauthFetch((path) => {
    if (path.endsWith("/providers")) return Response.json({
      providers: ["github", "google", "discord"], githubLinked: false, oauthBrowserOrigin: window.location.origin,
    });
    if (path.endsWith("/start")) return Response.json({ attemptId: "direct-signup", expiresIn: 300, authorizationUrl });
    return Response.json({ status: "signed-in", session: next });
  }, undefined, (path) => {
    if (path.endsWith("/status")) return Response.json(mailStatus);
    mailRequest(path);
    return Response.json({ expiresIn: 600, retryAfter: 60 });
  });
  render(<AuthModal auth="register" onClose={vi.fn()} onAuthenticated={authenticated} onToggleMode={vi.fn()} />);
  const github = await screen.findByRole("button", { name: "使用 GitHub 登录" });
  expect(screen.getByRole("button", { name: "使用 Google 登录" })).toBeEnabled();
  expect(screen.getByRole("button", { name: "使用 Discord 登录" })).toBeEnabled();
  fireEvent.click(github);
  await waitFor(() => expect(authenticated).toHaveBeenCalledExactlyOnceWith(next, "register"));
  expect(mailRequest).not.toHaveBeenCalled();
});

it("第三方未返回已验证邮箱时强制通过邮箱验证码绑定，不提供免邮箱跳过入口", async () => {
  const authenticated = vi.fn();
  const next = account("gh-bound");
  const finish = vi.fn();
  oauthFetch((path, init) => {
    if (path.endsWith("/providers")) return Response.json({ providers: ["github"], githubLinked: false, oauthBrowserOrigin: window.location.origin });
    if (path.endsWith("/start")) return Response.json({ attemptId: "gh-missing-email", expiresIn: 300, authorizationUrl });
    const body = JSON.parse(String(init.body));
    finish(body);
    return body.emailRegistration ? Response.json({ status: "signed-in", session: next }) :
      Response.json({ status: "email-verification-required" });
  }, undefined, (path) => {
    if (path.endsWith("/status")) return Response.json(mailStatus);
    if (path.endsWith("/code")) return Response.json({ expiresIn: 600, retryAfter: 60 });
    return new Response(null, { status: 503 });
  });
  openLogin(authenticated);
  fireEvent.click(await screen.findByRole("button", { name: "使用 GitHub 登录" }));
  expect(await screen.findByRole("heading", { name: "GitHub 绑定邮箱" })).toBeVisible();
  expect(screen.queryByRole("button", { name: "直接登录" })).toBeNull();
  const oauthEmailInput = screen.getAllByLabelText("邮箱", { exact: true }).find((el) => !el.closest("[hidden]"))!;
  fireEvent.change(oauthEmailInput, { target: { value: "gh-new@example.test" } });
  fireEvent.click(screen.getByRole("button", { name: "发送验证码" }));
  await screen.findByRole("status");
  fireEvent.change(screen.getByLabelText("邮箱验证码"), { target: { value: "654321" } });
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "验证邮箱并登录" })); });
  await waitFor(() => expect(authenticated).toHaveBeenCalledExactlyOnceWith(next, "login"));
  expect(finish).toHaveBeenLastCalledWith(expect.objectContaining({
    emailRegistration: { email: "gh-new@example.test", code: "654321" },
  }));
});

it("从我的验证旧账号并预览，明确确认后才合并云档案和登录方式", async () => {
  const source = account("provider-only");
  source.user.email = "";
  const primary = account("primary");
  setSession(source);
  const calls: string[] = [];
  emailAuthFetch((path, init) => {
    if (path.endsWith("/status")) return Response.json({ ...mailStatus, accountMergeAvailable: true });
    calls.push(path);
    if (path.endsWith("/login")) {
      expect(new Headers(init.headers).get("Authorization")).toBeNull();
      expect(JSON.parse(String(init.body))).toEqual({ email: primary.user.email, password: "primary-test-password" });
      return Response.json(primary);
    }
    expect(new Headers(init.headers).get("Authorization")).toBe(`Bearer ${source.accessToken}`);
    const body = JSON.parse(String(init.body));
    expect(body.existingAccessToken).toBe(primary.accessToken);
    if (path.endsWith("/preview")) {
      return Response.json({ email: primary.user.email, archives: 2, providers: ["linuxdo"], confirmation: "1234567890." + "a".repeat(43), expiresIn: 120 });
    }
    expect(body.confirmation).toBe("1234567890." + "a".repeat(43));
    return Response.json({ merged: true });
  });
  render(<ProfileIdentity session={source} activeProfile={getActiveProfile()} busy={false} onLogin={vi.fn()} onLogout={vi.fn()} />);
  fireEvent.click(await screen.findByRole("button", { name: "关联已有邮箱账号" }));
  const dialog = within(screen.getByRole("dialog", { name: "关联已有邮箱账号" }));
  fireEvent.change(dialog.getByLabelText("原账号邮箱"), { target: { value: primary.user.email } });
  fireEvent.change(dialog.getByLabelText("原账号密码"), { target: { value: "primary-test-password" } });
  fireEvent.click(dialog.getByRole("button", { name: "验证并预览合并" }));
  expect(await dialog.findByText("2 份云档案")).toBeVisible();
  expect(dialog.getByText("LINUX DO")).toBeVisible();
  expect(getSession()).toEqual(source);
  expect(calls).toEqual(["/auth/login", "/auth/account/merge/preview"]);
  fireEvent.click(dialog.getByRole("button", { name: "确认合并" }));
  await waitFor(() => expect(getSession()).toEqual(primary));
  expect(calls.at(-1)).toBe("/auth/account/merge/confirm");
});

it("注册能力发现失败后仍可根据服务器要求补填验证码", async () => {
  const authenticated = vi.fn();
  const session = account("registration-recovery");
  emailAuthFetch((path, init) => {
    if (path.endsWith("/status")) return new Response(null, { status: 503 });
    if (path === "/auth/register") return Response.json({ code: "EMAIL_CODE_REQUIRED" }, { status: 400 });
    expect(path).toBe("/auth/email/complete");
    expect(JSON.parse(String(init.body))).toEqual({
      purpose: "register", email: "registration-recovery@example.test", password: "synthetic-password", displayName: "新用户", code: "342193",
    });
    return Response.json(session);
  });
  render(<AuthModal auth="register" onClose={vi.fn()} onAuthenticated={authenticated} onToggleMode={vi.fn()} />);
  fireEvent.change(screen.getByLabelText("邮箱", { exact: true }), { target: { value: "registration-recovery@example.test" } });
  fireEvent.change(screen.getByLabelText("昵称（选填）"), { target: { value: "新用户" } });
  fireEvent.change(screen.getByLabelText("密码", { exact: true }), { target: { value: "synthetic-password" } });
  fireEvent.change(screen.getByLabelText("确认密码"), { target: { value: "synthetic-password" } });
  fireEvent.click(screen.getByRole("button", { name: "注册并登录" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("请发送验证码");
  fireEvent.change(screen.getByLabelText("邮箱验证码"), { target: { value: "342193" } });
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "注册并登录" })); });
  expect(authenticated).toHaveBeenCalledExactlyOnceWith(session, "register");
});

it("忘记密码保留已填邮箱，核对新密码后恢复登录", async () => {
  const authenticated = vi.fn();
  const requests: unknown[] = [];
  const session = account("recover");
  emailAuthFetch((path, init) => {
    if (path.endsWith("/status")) return Response.json(mailStatus);
    requests.push([path, JSON.parse(String(init.body))]);
    return path.endsWith("/code") ? Response.json({ expiresIn: 600, retryAfter: 60 }) : Response.json(session);
  });
  openLogin(authenticated);
  fireEvent.change(screen.getByLabelText("邮箱", { exact: true }), { target: { value: "recover@example.test" } });
  fireEvent.click(await screen.findByRole("button", { name: "忘记密码？" }));
  const dialog = screen.getByRole("dialog", { name: "重置密码" });
  expect(within(dialog).getByLabelText("邮箱", { exact: true })).toHaveValue("recover@example.test");
  fireEvent.click(within(dialog).getByRole("button", { name: "发送验证码" }));
  await within(dialog).findByRole("status");
  fireEvent.change(within(dialog).getByLabelText("邮箱验证码"), { target: { value: "314159" } });
  fireEvent.change(within(dialog).getByLabelText("新密码", { exact: true }), { target: { value: "synthetic-password" } });
  fireEvent.change(within(dialog).getByLabelText("确认新密码"), { target: { value: "synthetic-typo" } });
  const submit = within(dialog).getByRole("button", { name: "重置密码并登录" });
  fireEvent.click(submit);
  expect(within(dialog).getByRole("alert")).toHaveTextContent("两次输入的密码不一致");
  expect(requests).toEqual([["/auth/email/code", { purpose: "reset", email: "recover@example.test" }]]);
  fireEvent.change(within(dialog).getByLabelText("确认新密码"), { target: { value: "synthetic-password" } });
  await act(async () => { fireEvent.click(submit); });
  expect(requests.at(-1)).toEqual(["/auth/email/complete", {
    purpose: "reset", email: "recover@example.test", code: "314159", password: "synthetic-password",
  }]);
  expect(authenticated).toHaveBeenCalledExactlyOnceWith(session, "login");
});

it.each(["login", "register"] as const)("旧版账号服务可继续使用密码入口 %s", async (mode) => {
  const authenticated = vi.fn();
  const session = account("legacy");
  emailAuthFetch((path, init) => {
    if (path.endsWith("/status")) return new Response(null, { status: 404 });
    expect(path).toBe(`/auth/${mode}`);
    expect(JSON.parse(String(init.body))).toEqual({
      email: "legacy@example.test", password: "synthetic-password", ...(mode === "register" ? { displayName: "旧版账户" } : {}),
    });
    return Response.json(session);
  });
  render(<AuthModal auth={mode} onClose={vi.fn()} onAuthenticated={authenticated} onToggleMode={vi.fn()} />);
  await act(async () => {});
  expect(screen.queryByRole("tab", { name: "验证码登录" })).toBeNull();
  expect(screen.queryByLabelText("邮箱验证码")).toBeNull();
  fireEvent.change(screen.getByLabelText("邮箱", { exact: true }), { target: { value: "legacy@example.test" } });
  fireEvent.change(screen.getByLabelText("密码", { exact: true }), { target: { value: "synthetic-password" } });
  if (mode === "register") {
    fireEvent.change(screen.getByLabelText("昵称（选填）"), { target: { value: "旧版账户" } });
    fireEvent.change(screen.getByLabelText("确认密码"), { target: { value: "synthetic-password" } });
  }
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: mode === "register" ? "注册并登录" : "登录" })); });
  expect(authenticated).toHaveBeenCalledExactlyOnceWith(session, mode);
});

it("登录弹窗关闭时取消验证码提交并忽略迟到的会话", async () => {
  const authenticated = vi.fn();
  let deliver!: (response: Response) => void;
  let completionSignal: AbortSignal | null | undefined;
  emailAuthFetch((path, init) => {
    if (path.endsWith("/status")) return Response.json(mailStatus);
    completionSignal = init.signal;
    return new Promise<Response>((resolve) => { deliver = resolve; });
  });
  const view = openLogin(authenticated);
  fireEvent.click(await screen.findByRole("tab", { name: "验证码登录" }));
  fireEvent.change(screen.getByLabelText("邮箱", { exact: true }), { target: { value: "a@example.test" } });
  fireEvent.change(screen.getByLabelText("邮箱验证码"), { target: { value: "123456" } });
  fireEvent.click(screen.getByRole("button", { name: "登录" }));
  expect(completionSignal?.aborted).toBe(false);
  view.unmount();
  await act(async () => deliver(Response.json(account("a"))));
  expect(completionSignal?.aborted).toBe(true);
  expect(authenticated).not.toHaveBeenCalled();
});

it("个人页使用当前会话验证邮箱，成功后更新状态并返回焦点", async () => {
  const session = account("legacy");
  setSession(session);
  const requests: unknown[] = [];
  emailAuthFetch((path, init) => {
    expect(new Headers(init.headers).get("Authorization")).toBe(`Bearer ${session.accessToken}`);
    if (path.endsWith("/status")) return Response.json({ ...mailStatus, emailVerified: false });
    const body = JSON.parse(String(init.body));
    requests.push([path, body]);
    if (!path.endsWith("/code")) return Response.json({ verified: true });
    return body.password === "synthetic-password" ? Response.json({ expiresIn: 600, retryAfter: 60 }) :
      Response.json({ code: "EMAIL_VERIFICATION_PASSWORD_INVALID" }, { status: 403 });
  });
  render(<ProfileIdentity session={session} activeProfile={getActiveProfile()} busy={false} onLogin={vi.fn()} onLogout={vi.fn()} />);
  fireEvent.click(await screen.findByRole("button", { name: "验证邮箱" }));
  const form = within(screen.getByRole("dialog", { name: "验证邮箱" }));
  expect(form.getByText(session.user.email)).toBeVisible();
  const password = form.getByLabelText("当前账号密码");
  const send = form.getByRole("button", { name: "发送验证码" });
  fireEvent.click(send);
  expect(requests).toEqual([]);
  fireEvent.change(password, { target: { value: "wrong-password" } });
  fireEvent.click(send);
  expect(await form.findByRole("alert")).toHaveTextContent("当前账号密码不正确");
  expect(password).toHaveFocus();
  fireEvent.change(password, { target: { value: "synthetic-password" } });
  fireEvent.click(send);
  await form.findByRole("status");
  fireEvent.change(form.getByLabelText("邮箱验证码"), { target: { value: "123456" } });
  fireEvent.click(form.getByRole("button", { name: "确认验证" }));
  expect(await screen.findByText("邮箱已验证")).toHaveFocus();
  expect(screen.queryByRole("dialog", { name: "验证邮箱" })).toBeNull();
  expect(getSession()).toEqual(session);
  expect(requests).toEqual([
    ["/auth/email/code", { purpose: "verify", password: "wrong-password" }],
    ["/auth/email/code", { purpose: "verify", password: "synthetic-password" }],
    ["/auth/email/complete", { purpose: "verify", code: "123456" }],
  ]);
});

it("切换会话时关闭邮箱验证并忽略旧账号的结果", async () => {
  const first = account("a");
  const next = account("b");
  setSession(first);
  let deliver!: (response: Response) => void;
  let completionSignal: AbortSignal | null | undefined;
  emailAuthFetch((path, init) => {
    if (path.endsWith("/status")) return Response.json({ ...mailStatus, emailVerified: false });
    if (path.endsWith("/code")) return Response.json({ expiresIn: 600, retryAfter: 60 });
    completionSignal = init.signal;
    return new Promise<Response>((resolve) => { deliver = resolve; });
  });
  const props = { activeProfile: getActiveProfile(), busy: false, onLogin: vi.fn(), onLogout: vi.fn() };
  const view = render(<ProfileIdentity {...props} session={first} />);
  fireEvent.click(await screen.findByRole("button", { name: "验证邮箱" }));
  fireEvent.change(screen.getByLabelText("当前账号密码"), { target: { value: "synthetic-password" } });
  fireEvent.click(screen.getByRole("button", { name: "发送验证码" }));
  await screen.findByRole("status");
  fireEvent.change(screen.getByLabelText("邮箱验证码"), { target: { value: "123456" } });
  fireEvent.click(screen.getByRole("button", { name: "确认验证" }));
  expect(completionSignal?.aborted).toBe(false);
  await act(async () => { setSession(next); view.rerender(<ProfileIdentity {...props} session={next} />); });
  await act(async () => deliver(Response.json({ verified: true })));
  expect(completionSignal?.aborted).toBe(true);
  expect(screen.queryByRole("dialog", { name: "验证邮箱" })).toBeNull();
  expect(screen.queryByText("邮箱已验证")).toBeNull();
  expect(screen.getByRole("button", { name: "验证邮箱" })).toBeVisible();
});

it("匿名排盘直接计算且不携带身份或写入档案", async () => {
  let calculated = false;
  vi.stubGlobal("fetch", async (input: string) => {
    if (String(input).endsWith("/calculate")) {
      calculated = true;
      return Response.json({
        kind: "astrology",
        name: "匿名结果",
        params: {
          date: "1990-01-01",
          time: "12:00:00",
          zone: "+08:00",
          latitude: 39.9,
          longitude: 116.4,
          gender: "male",
        },
        coreVersion: "fixture",
        result: { planets: [] },
        calculatedAt: "2026-10-02T00:00:00Z",
      });
    }
    return Response.json({ coreConfigured: true });
  });
  window.location.hash = "#chart/input";
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "开始排盘" }));
  expect(await screen.findByText("匿名结果")).toBeVisible();
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(calculated).toBe(true);
});

it("GitHub 拒绝打开后保留弹窗，且关闭时丢弃进行中的授权", async () => {
  const authenticated = vi.fn();
  let providerReads = 0;
  let deliverFinish!: (response: Response) => void;
  let finishSignal: AbortSignal | null | undefined;
  oauthFetch((path, init) => {
    if (path.endsWith("/providers")) {
      providerReads++;
      return Response.json({ providers: ["github"], githubLinked: false });
    }
    if (path.endsWith("/start")) return Response.json({ attemptId: ATTEMPT_ID, authorizationUrl, expiresIn: 300 });
    finishSignal = init.signal;
    return new Promise<Response>((resolve) => { deliverFinish = resolve; });
  });
  openOAuthAuthorization.mockResolvedValueOnce(false);
  const login = openLogin(authenticated);
  fireEvent.click(await screen.findByRole("button", { name: "使用 GitHub 登录" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("无法打开浏览器");
  expect(openOAuthAuthorization).toHaveBeenCalledOnce();
  expect(finishSignal).toBeUndefined();
  expect(providerReads).toBe(1);

  fireEvent.click(screen.getByRole("button", { name: "重试打开授权页" }));
  await screen.findByText(/请在新打开的 GitHub 页面完成确认/);
  expect(finishSignal?.aborted).toBe(false);
  login.unmount();
  await act(async () => deliverFinish(Response.json({ status: "signed-in", session: account("A") })));
  expect(finishSignal?.aborted).toBe(true);
  expect(authenticated).not.toHaveBeenCalled();
});

it("点击 GitHub 图标按钮即保留标签页，并在账号服务响应后直接跳转", async () => {
  const tab = createFakeTab();
  launch.reserveOAuthAuthorizationTab.mockReturnValue(tab);
  let deliverStart!: (value: Response) => void;
  const started = new Promise<Response>(resolve => { deliverStart = resolve; });
  oauthFetch(path => {
    if (path.endsWith("/providers")) return Response.json({ providers: ["github"], githubLinked: false });
    if (path.endsWith("/start")) return started;
    return Response.json({ status: "pending" });
  });
  openLogin();
  const button = await screen.findByRole("button", { name: "使用 GitHub 登录" });
  expect(button.querySelector('svg[aria-hidden="true"]')).toBeInTheDocument();
  fireEvent.click(button);
  expect(launch.reserveOAuthAuthorizationTab).toHaveBeenCalledOnce();
  expect(openOAuthAuthorization).not.toHaveBeenCalled();
  await act(async () => deliverStart(Response.json({ attemptId: ATTEMPT_ID, authorizationUrl, expiresIn: 300 })));
  expect(openOAuthAuthorization).toHaveBeenCalledExactlyOnceWith("github", authorizationUrl, tab);
  expect(screen.getByRole("status")).toHaveFocus();
  expect(screen.queryByLabelText(/确认码/)).toBeNull();
});

it("GitHub 授权在持续 pending 时按时到期并停止轮询", async () => {
  let markStart!: () => void;
  const starting = new Promise<void>((resolve) => { markStart = resolve; });
  let finishes = 0;
  let markFirstPoll!: () => void;
  const firstPoll = new Promise<void>((resolve) => { markFirstPoll = resolve; });
  oauthFetch((path) => {
    if (path.endsWith("/providers")) return Response.json({ providers: ["github"], githubLinked: false });
    if (path.endsWith("/start")) {
      markStart();
      return Response.json({ attemptId: ATTEMPT_ID, authorizationUrl, expiresIn: 5 });
    }
    finishes++;
    if (finishes === 1) markFirstPoll();
    return Response.json({ status: "pending" });
  });
  openLogin();
  const start = await screen.findByRole("button", { name: "使用 GitHub 登录" });
  vi.useFakeTimers();
  await act(async () => { fireEvent.click(start); await starting; await firstPoll; });
  expect(finishes).toBe(1);
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "再次打开授权页" })); });
  await act(async () => { await vi.advanceTimersByTimeAsync(2499); });
  expect(finishes).toBe(1);
  await act(async () => { await vi.advanceTimersByTimeAsync(1); });
  expect(finishes).toBe(2);
  expect(screen.queryByLabelText(/确认码/)).toBeNull();
  await act(async () => { await vi.advanceTimersByTimeAsync(2500); });
  expect(screen.getByRole("alert")).toHaveTextContent("授权已过期");
  expect(screen.getByRole("button", { name: "使用 GitHub 登录" })).toHaveFocus();
  await act(async () => { await vi.advanceTimersByTimeAsync(5000); });
  expect(finishes).toBe(2);
});

it("弹窗拦截时自动写入 sessionStorage 并触发同页跳转", async () => {
  launch.reserveOAuthAuthorizationTab.mockReturnValue(null);
  launch.navigateSameTabOAuthAuthorization.mockReturnValue(true);
  oauthFetch((path, init) => {
    if (path.endsWith("/providers")) return Response.json({ providers: ["github"], githubLinked: false });
    if (path.endsWith("/start")) {
      expect(JSON.parse(String(init.body))).toMatchObject({ intent: "login", webReturnUrl: `${window.location.origin}/` });
      return Response.json({ attemptId: ATTEMPT_ID, authorizationUrl, expiresIn: 300 });
    }
    throw new Error("should not poll when redirecting same tab");
  });
  openLogin();
  fireEvent.click(await screen.findByRole("button", { name: "使用 GitHub 登录" }));
  await waitFor(() => expect(launch.navigateSameTabOAuthAuthorization).toHaveBeenCalledExactlyOnceWith("github", authorizationUrl));
  const stored = JSON.parse(window.sessionStorage.getItem("xuanyu_oauth_pending_v1") ?? "null");
  expect(stored).toMatchObject({ provider: "github", intent: "login", attemptId: ATTEMPT_ID });
});

it("第三方首次注册使用临时邮箱时提示改用常用邮箱", async () => {
  const authenticated = vi.fn();
  oauthFetch((path, init) => {
    if (path.endsWith("/providers")) return Response.json({ providers: ["github"], githubLinked: false });
    if (path.endsWith("/start")) return Response.json({ attemptId: ATTEMPT_ID, authorizationUrl, expiresIn: 300 });
    if (!JSON.parse(String(init.body)).returnTicket) return Response.json({ status: "pending" });
    return Response.json({ code: "EMAIL_DISPOSABLE", message: "暂不支持临时邮箱，请换用常用邮箱。" }, { status: 400 });
  });
  openLogin(authenticated);
  fireEvent.click(await screen.findByRole("button", { name: "使用 GitHub 登录" }));
  await screen.findByText(/请在新打开的 GitHub 页面完成确认/);
  await deliverOAuthReturnToOpener({ provider: "github", attemptId: ATTEMPT_ID, returnTicket: RETURN_TICKET });
  expect(await screen.findByRole("alert")).toHaveTextContent("请先用常用邮箱注册玄语，再在「我的」中绑定 GitHub");
  expect(authenticated).not.toHaveBeenCalled();
});

it("取消 GitHub 授权后忽略迟到的登录回执", async () => {
  const authenticated = vi.fn();
  let deliver!: (value: Response) => void;
  let finishSignal: AbortSignal | null | undefined;
  oauthFetch((path, init) => {
    if (path.endsWith("/providers")) return Response.json({ providers: ["github"], githubLinked: false });
    if (path.endsWith("/start")) return Response.json({ attemptId: ATTEMPT_ID, authorizationUrl, expiresIn: 300 });
    finishSignal = init.signal;
    return new Promise<Response>((resolve) => { deliver = resolve; });
  });
  openLogin(authenticated);
  fireEvent.click(await screen.findByRole("button", { name: "使用 GitHub 登录" }));
  await screen.findByText(/请在新打开的 GitHub 页面完成确认/);
  expect(finishSignal?.aborted).toBe(false);
  fireEvent.click(screen.getByRole("button", { name: "取消授权" }));
  await act(async () => deliver(Response.json({ status: "signed-in", session: account("A") })));
  expect(finishSignal?.aborted).toBe(true);
  expect(screen.getByRole("button", { name: "使用 GitHub 登录" })).toHaveFocus();
  expect(authenticated).not.toHaveBeenCalled();
});

it("GitHub 绑定需确认当前密码并在同源回传后自动完成，保留当前会话", async () => {
  const session = account("A");
  setSession(session);
  const sent: string[] = [];
  const avatarUrl = "https://avatars.githubusercontent.com/u/102?v=4";
  let linked = false;
  oauthFetch((path, init) => {
    expect(new Headers(init.headers).get("Authorization")).toBe(`Bearer ${session.accessToken}`);
    if (path.endsWith("/providers")) return Response.json({ providers: ["github"], githubLinked: false });
    sent.push(path);
    if (path.endsWith("/start")) {
      expect(JSON.parse(String(init.body))).toEqual({
        intent: "link",
        password: "synthetic-password",
        challenge: expect.any(String),
        webReturnUrl: `${window.location.origin}/`,
      });
      if (sent.length === 1) return Response.json({ code: "OAUTH_LINK_PASSWORD_INVALID" }, { status: 403 });
      return Response.json({ attemptId: ATTEMPT_ID, authorizationUrl, expiresIn: 300 });
    }
    const proof = JSON.parse(String(init.body));
    expect(proof).toEqual({
      attemptId: ATTEMPT_ID,
      verifier: expect.stringMatching(/^[\w-]{43}$/),
      ...(proof.returnTicket ? { returnTicket: RETURN_TICKET } : {}),
    });
    if (!proof.returnTicket) return Response.json({ status: "pending" });
    linked = true;
    return Response.json({ status: "linked" });
  }, init => {
    expect(new Headers(init.headers).get("Authorization")).toBe(`Bearer ${session.accessToken}`);
    return Response.json(linked
      ? { source: "github", url: avatarUrl, provider: "github" }
      : { source: "default", url: null, provider: null });
  });
  render(<ProfileIdentity session={session} activeProfile={getActiveProfile()} busy={false} onLogin={vi.fn()} onLogout={vi.fn()} />);
  const linkButton = await screen.findByRole("button", { name: "绑定 GitHub" });
  const avatar = screen.getByRole("button", { name: "更改头像" });
  expect(avatar.querySelector("img")).toBeNull();
  expect(sent).toEqual([]);
  fireEvent.click(linkButton);
  const form = within(await screen.findByRole("dialog", { name: "绑定 GitHub" }));
  expect(sent).toEqual([]);
  fireEvent.change(form.getByLabelText("当前账号密码"), { target: { value: "synthetic-password" } });
  fireEvent.click(form.getByRole("button", { name: "确认绑定" }));
  expect(await form.findByRole("alert")).toHaveTextContent("当前账号密码不正确");
  expect(getSession()).toEqual(session);
  fireEvent.change(form.getByLabelText("当前账号密码"), { target: { value: "synthetic-password" } });
  fireEvent.click(form.getByRole("button", { name: "确认绑定" }));
  await form.findByText(/请在新打开的 GitHub 页面完成确认/);
  expect(form.queryByLabelText(/确认码/)).toBeNull();
  expect(screen.queryByText("GitHub 已绑定")).toBeNull();
  await deliverOAuthReturnToOpener({ provider: "github", attemptId: ATTEMPT_ID, returnTicket: RETURN_TICKET });
  expect(await screen.findByText("GitHub 已绑定")).toHaveFocus();
  await waitFor(() => expect(avatar.querySelector("img")).toHaveAttribute("src", avatarUrl));
  expect(getSession()).toEqual(session);
  expect(sent).toEqual([
    "/auth/oauth/github/start", "/auth/oauth/github/start", "/auth/oauth/github/finish", "/auth/oauth/github/finish",
  ]);
});

it("切换账号立即取消原 GitHub 绑定，忽略迟到的回执", async () => {
  const first = account("A"), next = account("B");
  setSession(first);
  let deliverFinish!: (result: Response) => void;
  let finishSignal: AbortSignal | null | undefined;
  oauthFetch((path, init) => {
    const token = new Headers(init.headers).get("Authorization");
    if (path.endsWith("/providers")) return Response.json({ providers: ["github"], githubLinked: false });
    expect(token).toBe(`Bearer ${first.accessToken}`);
    if (path.endsWith("/start")) return Response.json({ attemptId: ATTEMPT_ID, authorizationUrl, expiresIn: 300 });
    const proof = JSON.parse(String(init.body));
    if (!proof.returnTicket) return Response.json({ status: "pending" });
    expect(proof.returnTicket).toBe(RETURN_TICKET);
    finishSignal = init.signal;
    return new Promise<Response>((resolve) => { deliverFinish = resolve; });
  });
  const props = { activeProfile: getActiveProfile(), busy: false, onLogin: vi.fn(), onLogout: vi.fn() };
  const view = render(<ProfileIdentity {...props} session={first} />);
  fireEvent.click(await screen.findByRole("button", { name: "绑定 GitHub" }));
  const form = within(await screen.findByRole("dialog", { name: "绑定 GitHub" }));
  fireEvent.change(form.getByLabelText("当前账号密码"), { target: { value: "synthetic-password" } });
  fireEvent.click(form.getByRole("button", { name: "确认绑定" }));
  await form.findByText(/请在新打开的 GitHub 页面完成确认/);
  await deliverOAuthReturnToOpener({ provider: "github", attemptId: ATTEMPT_ID, returnTicket: RETURN_TICKET });
  await waitFor(() => expect(finishSignal?.aborted).toBe(false));
  act(() => { setSession(next); view.rerender(<ProfileIdentity {...props} session={next} />); });
  await act(async () => deliverFinish(Response.json({ status: "linked" })));
  expect(finishSignal?.aborted).toBe(true);
  expect(screen.queryByRole("dialog", { name: "绑定 GitHub" })).toBeNull();
  expect(screen.queryByText("GitHub 已绑定")).toBeNull();
  expect(getSession()).toEqual(next);
});

it("仅通过邮箱注册与登录（昵称选填），并在个人页展示 8 位用户 ID 与自定义用户名管理", async () => {
  const authenticated = vi.fn();
  const created = account("48291036");
  created.user.id = "48291036";
  created.user.email = "star@example.test";
  created.user.username = "star_walker";
  created.user.displayName = "观星客";
  const calls: Array<[string, unknown]> = [];
  emailAuthFetch((path, init) => {
    if (path.endsWith("/status")) {
      return Response.json({
        enabled: false,
        registrationRequiresCode: false,
        usernameEnabled: false,
        hasPassword: true,
        canChangePassword: true,
        canChangeEmail: false,
        canManageUsername: true,
      });
    }
    const body = init.body ? JSON.parse(String(init.body)) : undefined;
    calls.push([path, body]);
    if (path === "/auth/register") return Response.json(created);
    if (path === "/auth/login") return Response.json(created);
    if (path === "/auth/username") {
      return Response.json({ user: { ...created.user, username: (body as { username: string }).username } });
    }
    return Response.json({ ok: true });
  });

  // 1. Register mode is email-only (no username tab) and displayName is optional.
  const regView = render(<AuthModal auth="register" onClose={vi.fn()} onAuthenticated={authenticated} onToggleMode={vi.fn()} />);
  expect(await screen.findByLabelText("邮箱", { exact: true })).toBeVisible();
  expect(screen.queryByRole("tab", { name: "用户名注册" })).toBeNull();
  fireEvent.change(screen.getByLabelText("邮箱", { exact: true }), { target: { value: "star@example.test" } });
  fireEvent.change(screen.getByLabelText("密码", { exact: true }), { target: { value: "synthetic-password" } });
  fireEvent.change(screen.getByLabelText("确认密码"), { target: { value: "synthetic-password" } });
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "注册并登录" })); });
  expect(calls[0]).toEqual(["/auth/register", { email: "star@example.test", password: "synthetic-password" }]);
  expect(authenticated).toHaveBeenCalledExactlyOnceWith(created, "register");
  regView.unmount();

  // 2. Login mode is email-only.
  const loginView = render(<AuthModal auth="login" onClose={vi.fn()} onAuthenticated={authenticated} onToggleMode={vi.fn()} />);
  const emailInput = await screen.findByLabelText("邮箱", { exact: true });
  expect(screen.queryByLabelText("用户名或邮箱")).toBeNull();
  fireEvent.change(emailInput, { target: { value: "star@example.test" } });
  fireEvent.change(screen.getByLabelText("密码", { exact: true }), { target: { value: "synthetic-password" } });
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "登录" })); });
  expect(calls[1]).toEqual(["/auth/login", { email: "star@example.test", password: "synthetic-password" }]);
  loginView.unmount();

  // 3. Profile displays 8-digit user ID and custom @username management even when usernameEnabled=false.
  setSession(created);
  render(<ProfileIdentity session={created} activeProfile={getActiveProfile()} busy={false} onLogin={vi.fn()} onLogout={vi.fn()} />);
  expect(await screen.findByRole("button", { name: "修改用户名" })).toBeVisible();
  expect(screen.getByText("ID: 48291036")).toBeVisible();
  expect(screen.getByText("@star_walker · star@example.test")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "修改用户名" }));
  const dlg = within(screen.getByRole("dialog", { name: "修改用户名" }));
  fireEvent.change(dlg.getByLabelText("新用户名"), { target: { value: "nova_walker" } });
  fireEvent.change(dlg.getByLabelText("当前账号密码"), { target: { value: "synthetic-password" } });
  await act(async () => { fireEvent.click(dlg.getByRole("button", { name: "确认修改用户名" })); });
  expect(calls[2]).toEqual(["/auth/username", { username: "nova_walker", currentPassword: "synthetic-password" }]);
  expect(getSession()?.user.username).toBe("nova_walker");
});
