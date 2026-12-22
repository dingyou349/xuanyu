// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setSession } from "../src/api";
import { readAuthLegalConsent, recordAuthLegalConsent } from "../src/auth/authConsentStore";
import { AUTH_LEGAL_VERSION } from "../src/auth/authLegalContent";
import { AuthModal } from "../src/components/AuthModal";
import type { Session } from "../src/types";

const fetchMock = vi.fn<typeof fetch>();

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function sampleSmsSession(): Session {
  return {
    accessToken: "sms-access-consent",
    refreshToken: "sms-refresh-consent",
    expiresIn: 900,
    user: {
      id: "10000099",
      email: "",
      phone: "138****8000",
      displayName: "玄语用户8000",
      role: "USER",
      status: "ACTIVE",
    },
  };
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  setSession(null);
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("AuthModal domestic legal consent & in-app reader", () => {
  it("always starts unchecked on mount even if localStorage has an earlier consent record", async () => {
    recordAuthLegalConsent(AUTH_LEGAL_VERSION);
    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith("/auth/email/status")) {
        return jsonResponse({ enabled: true, registrationRequiresCode: true, smsEnabled: true });
      }
      if (url.endsWith("/auth/oauth/providers")) {
        return jsonResponse({ providers: [], githubLinked: false });
      }
      return jsonResponse({});
    });

    render(
      <AuthModal
        auth="login"
        onClose={vi.fn()}
        onAuthenticated={vi.fn()}
        onToggleMode={vi.fn()}
      />,
    );

    await screen.findByRole("tab", { name: "手机验证码" });
    const checkbox = screen.getByRole("checkbox", { name: "我已阅读并同意" });
    expect(checkbox).not.toBeChecked();
  });

  it("intercepts SMS code send and 6-digit auto-submit when unchecked, preserves phone on cancel, and resumes on agree", async () => {
    const calls: Array<{ path: string; body?: unknown }> = [];
    const issued = sampleSmsSession();
    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      const body = typeof init?.body === "string" ? JSON.parse(init.body) : undefined;
      if (url.endsWith("/auth/email/status")) {
        return jsonResponse({ enabled: true, registrationRequiresCode: true, smsEnabled: true });
      }
      if (url.endsWith("/auth/oauth/providers")) {
        return jsonResponse({ providers: [], githubLinked: false });
      }
      if (url.endsWith("/auth/sms/code")) {
        calls.push({ path: "/auth/sms/code", body });
        return jsonResponse({ expiresIn: 300, retryAfter: 60 });
      }
      if (url.endsWith("/auth/sms/complete")) {
        calls.push({ path: "/auth/sms/complete", body });
        return jsonResponse(issued);
      }
      return jsonResponse({}, 404);
    });

    const onAuthenticated = vi.fn();
    render(
      <AuthModal
        auth="login"
        onClose={vi.fn()}
        onAuthenticated={onAuthenticated}
        onToggleMode={vi.fn()}
      />,
    );

    await screen.findByRole("tab", { name: "手机验证码" });
    const phoneInput = screen.getByLabelText("手机号");
    fireEvent.change(phoneInput, { target: { value: "13800138000" } });

    // Clicking "获取验证码" while unchecked pops confirm dialog without firing /auth/sms/code.
    fireEvent.click(screen.getByRole("button", { name: "获取验证码" }));
    const confirmDialog = await screen.findByRole("dialog", { name: "服务协议及隐私保护" });
    expect(calls).toHaveLength(0);

    // Clicking "暂不同意" closes confirm dialog, keeps phone intact, stays in Step 1, and leaves checkbox unchecked.
    fireEvent.click(within(confirmDialog).getByRole("button", { name: "暂不同意" }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: "服务协议及隐私保护" })).toBeNull();
    });
    expect(phoneInput).toHaveValue("13800138000");
    expect(screen.getByRole("checkbox", { name: "我已阅读并同意" })).not.toBeChecked();
    expect(screen.queryByLabelText("短信验证码")).toBeNull();
    expect(calls).toHaveLength(0);

    // Re-clicking "获取验证码" pops confirm dialog -> clicking "同意并继续" records consent, sends code, and slides into Step 2.
    fireEvent.click(screen.getByRole("button", { name: "获取验证码" }));
    const confirmDialog2 = await screen.findByRole("dialog", { name: "服务协议及隐私保护" });
    fireEvent.click(within(confirmDialog2).getByRole("button", { name: "同意并继续" }));

    const codeInput = await screen.findByLabelText("短信验证码");
    expect(calls).toEqual([
      { path: "/auth/sms/code", body: { purpose: "login", phone: "13800138000" } },
    ]);
    const saved = readAuthLegalConsent();
    expect(saved?.version).toBe(AUTH_LEGAL_VERSION);
    expect(typeof saved?.agreedAt).toBe("string");

    // Entering 6 digits in Step 2 auto-completes login immediately.
    fireEvent.change(codeInput, { target: { value: "123456" } });
    await waitFor(() => {
      expect(onAuthenticated).toHaveBeenCalledWith(issued, "login");
    });
    expect(calls).toEqual([
      { path: "/auth/sms/code", body: { purpose: "login", phone: "13800138000" } },
      { path: "/auth/sms/complete", body: { purpose: "login", phone: "13800138000", code: "123456" } },
    ]);
  });

  it("opens in-app terms & privacy reader over AuthModal, switches tabs, shows Aliyun SMS notice, and agrees from reader", async () => {
    const calls: string[] = [];
    const issued = sampleSmsSession();
    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith("/auth/email/status")) {
        return jsonResponse({ enabled: true, registrationRequiresCode: true, smsEnabled: true });
      }
      if (url.endsWith("/auth/oauth/providers")) {
        return jsonResponse({ providers: ["github"], githubLinked: false });
      }
      if (url.endsWith("/auth/sms/code")) {
        calls.push("/auth/sms/code");
        return jsonResponse({ expiresIn: 300, retryAfter: 60 });
      }
      if (url.endsWith("/auth/sms/complete")) {
        calls.push("/auth/sms/complete");
        return jsonResponse(issued);
      }
      return jsonResponse({});
    });

    const onClose = vi.fn();
    const onAuthenticated = vi.fn();
    render(
      <AuthModal
        auth="login"
        onClose={onClose}
        onAuthenticated={onAuthenticated}
        onToggleMode={vi.fn()}
      />,
    );

    await screen.findByRole("tab", { name: "手机验证码" });
    fireEvent.change(screen.getByLabelText("手机号"), { target: { value: "13800138000" } });

    // Open terms reader directly from the checkbox link.
    fireEvent.click(screen.getByRole("button", { name: "《用户协议》" }));
    const reader = await screen.findByRole("dialog", { name: "玄语用户服务协议" });
    expect(within(reader).getByText(/传统文化研学与非专业建议免责/)).toBeVisible();

    // Switch to Privacy Policy tab inside the same reader and verify Aliyun SMS disclosure.
    fireEvent.click(within(reader).getByRole("tab", { name: "隐私政策" }));
    expect(await screen.findByRole("heading", { name: "玄语隐私保护政策" })).toBeVisible();
    expect(screen.getByText(/阿里云计算有限公司（号码认证服务）/)).toBeVisible();

    // Closing the reader preserves AuthModal & typed phone number.
    fireEvent.click(within(reader).getByRole("button", { name: "关闭" }));
    await waitFor(() => {
      expect(screen.queryByRole("heading", { name: "玄语隐私保护政策" })).toBeNull();
    });
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByLabelText("手机号")).toHaveValue("13800138000");

    // Trigger confirm sheet via "获取验证码", verify backdrop click closes ONLY confirm sheet (not AuthModal).
    fireEvent.click(screen.getByRole("button", { name: "获取验证码" }));
    await screen.findByRole("dialog", { name: "服务协议及隐私保护" });
    const confirmBackdrop = document.querySelector(".xy-legal-confirm-backdrop");
    expect(confirmBackdrop).not.toBeNull();
    fireEvent.click(confirmBackdrop!);
    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: "服务协议及隐私保护" })).toBeNull();
    });
    expect(onClose).not.toHaveBeenCalled();

    // Re-trigger confirm sheet, open privacy from confirm sheet, then agree inside reader -> sends code & slides to Step 2.
    fireEvent.click(screen.getByRole("button", { name: "获取验证码" }));
    const confirmSheet = await screen.findByRole("dialog", { name: "服务协议及隐私保护" });
    fireEvent.click(within(confirmSheet).getByRole("button", { name: "《隐私政策》" }));
    const privacyReader = await screen.findByRole("dialog", { name: "玄语隐私保护政策" });
    fireEvent.click(within(privacyReader).getByRole("button", { name: "我已阅读并同意" }));

    const codeInput = await screen.findByLabelText("短信验证码");
    fireEvent.change(codeInput, { target: { value: "654321" } });

    await waitFor(() => {
      expect(onAuthenticated).toHaveBeenCalledWith(issued, "login");
    });
    expect(calls).toEqual(["/auth/sms/code", "/auth/sms/complete"]);
  });

  it("gates OAuth login until consent is accepted and does not block forgot password flow", async () => {
    const calls: string[] = [];
    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith("/auth/email/status")) {
        return jsonResponse({ enabled: true, registrationRequiresCode: true, smsEnabled: false });
      }
      if (url.endsWith("/auth/oauth/providers")) {
        return jsonResponse({ providers: ["github"], githubLinked: false });
      }
      if (url.endsWith("/auth/oauth/github/start")) {
        calls.push("/auth/oauth/github/start");
        return jsonResponse({ code: "OAUTH_DISABLED", message: "blocked in test" }, 400);
      }
      if (url.endsWith("/auth/email/code")) {
        calls.push("/auth/email/code");
        return jsonResponse({ expiresIn: 600, retryAfter: 60 });
      }
      return jsonResponse({});
    });

    render(
      <AuthModal
        auth="login"
        onClose={vi.fn()}
        onAuthenticated={vi.fn()}
        onToggleMode={vi.fn()}
      />,
    );

    const ghBtn = await screen.findByRole("button", { name: "使用 GitHub 登录" });
    fireEvent.click(ghBtn);
    const confirmSheet = await screen.findByRole("dialog", { name: "服务协议及隐私保护" });
    expect(calls).toEqual([]);
    fireEvent.click(within(confirmSheet).getByRole("button", { name: "暂不同意" }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: "服务协议及隐私保护" })).toBeNull();
    });

    // Switch to Forgot Password -> legal checkbox hides and sending reset code is NOT gated.
    fireEvent.click(screen.getByRole("button", { name: "忘记密码？" }));
    expect(screen.queryByRole("checkbox", { name: "我已阅读并同意" })).toBeNull();
    fireEvent.change(screen.getByLabelText("邮箱"), { target: { value: "reset@example.com" } });
    fireEvent.click(screen.getByRole("button", { name: "发送验证码" }));
    await waitFor(() => {
      expect(calls).toEqual(["/auth/email/code"]);
    });
  });
});
