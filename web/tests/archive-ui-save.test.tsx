import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { createHash, webcrypto } from "node:crypto";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import {
  IDBFactory,
  IDBObjectStore,
  IDBDatabase as FakeDatabase,
} from "fake-indexeddb";
import App from "../src/App";
import { getSession, getSessionGeneration, logout, setSession } from "../src/api";
import { archiveRepository } from "../src/archive/repository";
import { exportBackup } from "../src/archive/backup";
import { SavePanel, type SaveOperation } from "../src/archive/SavePanel";
import type { Chart, Session } from "../src/types";
import type { PcChart } from "../src/pc/contract";
import type { ArchiveRecord } from "../src/archive/types";
import completePc from "../../pc-contract/fixtures/complete-natal.json";
import { a, b, calculate, chart, delayRouteRead, resultAnchor, resultAnchorEl, server, uploads, waitForResultAnchor } from "./helpers/archiveUiHarness";

const openOAuthAuthorization = vi.hoisted(() => vi.fn(async (_provider: string, _url: string) => true));
vi.mock("../src/auth/openOAuthAuthorization", async (original) => ({
  ...await original<object>(), openOAuthAuthorization, reserveOAuthAuthorizationTab: () => null,
}));

it("local save commits, survives logout and reopens offline after component reload", async () => {
  server();
  const view = render(<App />);
  await calculate();
  fireEvent.change(screen.getByLabelText("保存名称"), {
    target: { value: "设备档案" },
  });
  fireEvent.click(screen.getByRole("button", { name: "保存到本地" }));
  const savedNotice = await screen.findByText(/本地已保存/);
  expect(savedNotice.closest(".xy-toast-stack")?.parentElement).toBe(document.body);
  expect(await archiveRepository.listLocal()).toHaveLength(1);
  expect(uploads).toHaveLength(0);
  act(() => {
    setSession(a);
    setSession(null);
  });
  view.unmount();
  vi.stubGlobal("fetch", async () => {
    throw Error("offline");
  });
  window.history.replaceState(null, "", "/#history");
  render(<App />);
  fireEvent.click(await screen.findByRole("button", { name: "查看命盘" }));
  await waitFor(() => expect(document.querySelector(".deck-provenance-tag")).toHaveTextContent(/本地档案/));
  expect(screen.getAllByText("设备档案")[0]).toBeVisible();
});
it("login preserves pending anonymous snapshot and performs no automatic upload", async () => {
  server();
  render(<App />);
  await calculate();
  fireEvent.click(screen.getByRole("button", { name: "保存到云端" }));
  const auth = await screen.findByRole("dialog", { name: "欢迎回来" });
  fireEvent.change(within(auth).getByLabelText("邮箱"), {
    target: { value: a.user.email },
  });
  fireEvent.change(within(auth).getByLabelText("密码"), {
    target: { value: "password123" },
  });
  fireEvent.click(within(auth).getByRole("button", { name: "登录" }));
  await screen.findByText("登录成功");
  expect(uploads).toHaveLength(0);
  expect(resultAnchorEl()).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "保存到云端" }));
  await screen.findByText(/云端已保存/);
  expect(uploads).toHaveLength(1);
  expect(uploads[0]).not.toHaveProperty("id");
  expect(uploads[0].settings).toEqual(chart.settings);
});

it("GitHub login resumes the pending save only after an explicit new upload click", async () => {
  vi.stubGlobal("crypto", webcrypto);
  server();
  const fallback = window.fetch;
  const authorizationUrl = "https://github.com/login/oauth/authorize?client_id=synthetic&state=state-only";
  let challenge = "";
  let finishes = 0;
  vi.stubGlobal("fetch", async (input: string, init: RequestInit) => {
    if (!input.includes("/auth/oauth/")) return fallback(input, init);
    expect(new Headers(init.headers).get("Authorization")).toBeNull();
    if (input.endsWith("/providers")) return Response.json({ providers: ["github"], githubLinked: false });
    if (input.endsWith("/start")) {
      const body = JSON.parse(String(init.body));
      challenge = body.challenge;
      expect(body).toEqual({ intent: "login", challenge: expect.stringMatching(/^[\w-]{43}$/) });
      return Response.json({ attemptId: "synthetic-attempt", authorizationUrl, expiresIn: 300 });
    }
    finishes++;
    const body = JSON.parse(String(init.body));
    expect(body).toEqual({ attemptId: "synthetic-attempt", verifier: expect.stringMatching(/^[\w-]{43}$/),
      ...(finishes === 1 ? {} : { completionCode: finishes === 2 ? "ABCDEFGHJK24" : "ABCDEFGHJK23" }) });
    expect(createHash("sha256").update(body.verifier).digest("base64url")).toBe(challenge);
    expect(authorizationUrl).not.toContain(body.verifier);
    if (finishes === 1) return Response.json({ status: "confirmation-required" });
    if (finishes === 2) return Response.json({ code: "OAUTH_CONFIRMATION_INVALID" }, { status: 403 });
    return Response.json({ status: "signed-in", session: a });
  });

  render(<App />);
  await calculate();
  fireEvent.click(screen.getByRole("button", { name: "保存到云端" }));
  const auth = within(await screen.findByRole("dialog", { name: "欢迎回来" }));
  fireEvent.click(await auth.findByRole("button", { name: "使用 GitHub 登录" }));
  const code = await auth.findByLabelText("GitHub 授权确认码");
  expect(code).toHaveFocus();
  expect(finishes).toBe(1);
  expect(openOAuthAuthorization).toHaveBeenCalledExactlyOnceWith("github", authorizationUrl);
  expect(getSession()).toBeNull();
  expect(uploads).toHaveLength(0);
  fireEvent.change(code, { target: { value: "abcd-efgh-jk" } });
  fireEvent.click(auth.getByRole("button", { name: "确认授权" }));
  expect(await auth.findByRole("alert")).toHaveTextContent("请输入 12 位确认码");
  expect(finishes).toBe(1);
  fireEvent.change(code, { target: { value: "abcd-efgh-jk24" } });
  fireEvent.click(auth.getByRole("button", { name: "确认授权" }));
  expect(await auth.findByRole("alert")).toHaveTextContent("确认码不正确");
  expect(getSession()).toBeNull();
  expect(uploads).toHaveLength(0);
  fireEvent.change(code, { target: { value: "abcd - efgh jk23" } });
  fireEvent.click(auth.getByRole("button", { name: "确认授权" }));
  await screen.findByText("登录成功");
  expect(finishes).toBe(3);
  expect(getSession()).toEqual(a);
  expect(uploads).toHaveLength(0);
  fireEvent.click(await screen.findByRole("button", { name: "保存到云端" }));
  await screen.findByText(/云端已保存/);
  expect(uploads).toHaveLength(1);
});

it("reports cloud success only after receiving a valid stored archive and retries the same save id", async () => {
  setSession(a);
  server(async (body) => uploads.length === 1
    ? Response.json({})
    : Response.json({ ...body, id: "confirmed", revision: 0 }));
  render(<SavePanel chart={chart} generation={getSessionGeneration()} provenance={{ origin: "anonymous" }}
    operations={[]} onLogin={vi.fn()} onClose={vi.fn()} />);
  const save = screen.getByRole("button", { name: "保存到云端" });
  fireEvent.click(save);
  await screen.findByText(/云端保存失败/);
  expect(screen.queryByText(/云端已保存/)).toBeNull();
  fireEvent.click(save);
  await screen.findByText(/云端已保存/);
  expect(uploads).toHaveLength(2);
  expect(uploads[1].clientSaveId).toBe(uploads[0].clientSaveId);
});

it("shows sign-in errors inside the active dialog and accepts a corrected retry", async () => {
  server();
  const fallback = window.fetch;
  let loginAttempts = 0;
  vi.stubGlobal("fetch", async (input: string, init: RequestInit) => {
    if (!input.endsWith("/auth/login")) return fallback(input, init);
    loginAttempts++;
    if (loginAttempts === 1) return Response.json({ code: "UNAUTHORIZED", message: "账号或凭据无效，请登录" }, { status: 401 });
    return Response.json(a);
  });
  render(<App />);
  await calculate();
  fireEvent.click(screen.getByRole("button", { name: "保存到云端" }));
  const auth = within(await screen.findByRole("dialog", { name: "欢迎回来" }));
  fireEvent.change(auth.getByLabelText("邮箱"), { target: { value: a.user.email } });
  fireEvent.change(auth.getByLabelText("密码"), { target: { value: "bad-pass" } });
  fireEvent.click(auth.getByRole("button", { name: "登录" }));
  expect(await auth.findByRole("alert")).toHaveTextContent("邮箱或密码不正确");
  fireEvent.change(auth.getByLabelText("密码"), { target: { value: "password123" } });
  fireEvent.click(auth.getByRole("button", { name: "登录" }));
  await screen.findByText("登录成功");
  expect(getSession()?.user.id).toBe(a.user.id);
  expect(loginAttempts).toBe(2);
  expect(uploads).toHaveLength(0);
});

it("validates the password confirmation before registration and retains the email after changing modes", async () => {
  server();
  const fallback = window.fetch;
  const sent: unknown[] = [];
  vi.stubGlobal("fetch", async (input: string, init: RequestInit) => {
    if (!input.endsWith("/auth/register")) return fallback(input, init);
    sent.push(JSON.parse(String(init.body)));
    return Response.json(a);
  });
  render(<App />);
  await calculate();
  fireEvent.click(screen.getByRole("button", { name: "保存到云端" }));
  const login = within(await screen.findByRole("dialog", { name: "欢迎回来" }));
  fireEvent.change(login.getByLabelText("邮箱"), { target: { value: "REGISTER@EXAMPLE.TEST" } });
  fireEvent.click(login.getByRole("button", { name: /立即注册/ }));
  const form = within(await screen.findByRole("dialog", { name: "创建你的账号" }));
  expect(form.getByLabelText("邮箱")).toHaveValue("REGISTER@EXAMPLE.TEST");
  fireEvent.change(form.getByLabelText("昵称"), { target: { value: " 合成新账号 " } });
  fireEvent.change(form.getByLabelText("密码"), { target: { value: "password123" } });
  fireEvent.change(form.getByLabelText("确认密码"), { target: { value: "different123" } });
  fireEvent.click(form.getByRole("button", { name: "注册并登录" }));
  expect(await form.findByRole("alert")).toHaveTextContent("两次输入的密码不一致");
  expect(sent).toHaveLength(0);
  fireEvent.change(form.getByLabelText("确认密码"), { target: { value: "password123" } });
  fireEvent.click(form.getByRole("button", { name: "注册并登录" }));
  await screen.findByText("注册成功，已登录");
  expect(sent).toEqual([{ email: "register@example.test", password: "password123", displayName: "合成新账号" }]);
  expect(uploads).toHaveLength(0);
});

it("does not sign in when the dialog was dismissed while the request was pending", async () => {
  server();
  const fallback = window.fetch;
  let deliver: (result: Response) => void = () => {};
  let signal: AbortSignal | null | undefined;
  vi.stubGlobal("fetch", async (input: string, init: RequestInit) => {
    if (!input.endsWith("/auth/login")) return fallback(input, init);
    signal = init.signal;
    return await new Promise<Response>((resolve) => { deliver = resolve; });
  });
  render(<App />);
  await calculate();
  fireEvent.click(screen.getByRole("button", { name: "保存到云端" }));
  const auth = within(await screen.findByRole("dialog", { name: "欢迎回来" }));
  fireEvent.change(auth.getByLabelText("邮箱"), { target: { value: a.user.email } });
  fireEvent.change(auth.getByLabelText("密码"), { target: { value: "password123" } });
  fireEvent.click(auth.getByRole("button", { name: "登录" }));
  await waitFor(() => expect(signal).toBeDefined());
  fireEvent.click(auth.getByRole("button", { name: "关闭登录" }));
  await waitFor(() => expect(screen.queryByRole("dialog", { name: "欢迎回来" })).toBeNull());
  await act(async () => deliver(Response.json(a)));
  expect(signal?.aborted).toBe(true);
  expect(getSession()).toBeNull();
  expect(screen.queryByText("登录成功")).toBeNull();
  expect(uploads).toHaveLength(0);
});
it("quota error has no false committed success", async () => {
  server();
  render(<App />);
  await calculate();
  vi.spyOn(IDBObjectStore.prototype, "put").mockImplementation(() => {
    throw new DOMException("full", "QuotaExceededError");
  });
  fireEvent.click(screen.getByRole("button", { name: "保存到本地" }));
  await screen.findByText(/空间不足/);
  expect(screen.queryByText(/本地已保存/)).toBeNull();
  expect(await archiveRepository.listLocal()).toHaveLength(0);
});
it("identical failed cloud retry reuses UUID while edited snapshot gets new UUID", async () => {
  setSession(a);
  server(async () => Response.json({ message: "暂不可用" }, { status: 503 }));
  render(<App />);
  await calculate();
  fireEvent.click(screen.getByRole("button", { name: "保存到云端" }));
  await screen.findByText(/暂不可用/);
  fireEvent.click(screen.getByRole("button", { name: "保存到云端" }));
  await waitFor(() => expect(uploads).toHaveLength(2));
  expect(uploads[1].clientSaveId).toBe(uploads[0].clientSaveId);
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "保存到云端" })).toBeEnabled(),
  );
  fireEvent.change(screen.getByLabelText("保存备注"), {
    target: { value: "changed" },
  });
  fireEvent.click(screen.getByRole("button", { name: "保存到云端" }));
  await waitFor(() => expect(uploads).toHaveLength(3));
  expect(uploads[2].clientSaveId).not.toBe(uploads[0].clientSaveId);
  expect(uploads[0].notes).toBe("");
});
it("simultaneous save reports local commit independently of cloud failure", async () => {
  setSession(a);
  server(async () =>
    Response.json({ message: "云端暂不可用" }, { status: 503 }),
  );
  render(<App />);
  await calculate();
  fireEvent.click(screen.getByRole("button", { name: "同时保存" }));
  await screen.findByText(/本地已保存/);
  await screen.findByText(/云端暂不可用/);
  expect(await archiveRepository.listLocal()).toHaveLength(1);
});
it("simultaneous save keeps an oversized cloud archive on the device", async () => {
  setSession(a);
  server();
  const largeChart = { ...chart, result: { details: "藏".repeat(1024 * 1024) } };
  render(<SavePanel chart={largeChart} generation={getSessionGeneration()} provenance={{ origin: "anonymous" }}
    operations={[]} onLogin={() => {}} onClose={() => {}} />);

  fireEvent.click(screen.getByRole("button", { name: "同时保存" }));
  await screen.findByText(/本地已保存/);
  await screen.findByText(/档案超过云端单条大小限制/);
  expect(await archiveRepository.listLocal()).toHaveLength(1);
  expect(uploads).toHaveLength(0);
});
it("identity switch during local commit cannot upload as the new account", async () => {
  setSession(a);
  server();
  render(<App />);
  await calculate();
  const original = IDBObjectStore.prototype.put;
  let switched = false;
  vi.spyOn(IDBObjectStore.prototype, "put").mockImplementation(function (
    this: IDBObjectStore,
    ...args: Parameters<IDBObjectStore["put"]>
  ) {
    if (!switched) {
      switched = true;
      act(() => setSession(b));
    }
    return original.apply(this, args);
  });
  fireEvent.click(screen.getByRole("button", { name: "同时保存" }));
  await screen.findByText(/本地已保存/);
  expect(uploads).toHaveLength(0);
  expect(await archiveRepository.listLocal()).toHaveLength(1);
});
it("browser back closes auth then save before changing page and restores result", async () => {
  server();
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "开始排盘" }));
  await waitForResultAnchor();
  fireEvent.click(screen.getByRole("button", { name: "保存" }));
  fireEvent.click(screen.getByRole("button", { name: "保存到云端" }));
  act(() => window.history.back());
  await waitFor(() =>
    expect(screen.queryByRole("dialog", { name: "欢迎回来" })).toBeNull(),
  );
  expect(screen.getByRole("dialog", { name: "保存档案" })).toBeVisible();
  act(() => window.history.back());
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(resultAnchorEl()).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "命盘" }));
  await screen.findByRole("heading", { name: "命盘档案" });
  act(() => window.history.back());
  await waitForResultAnchor();
});
