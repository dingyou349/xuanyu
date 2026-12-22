// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setSession } from "../src/api";
import { AccountSecurityControls } from "../src/auth/AccountSecurityControls";
import { AuthModal } from "../src/components/AuthModal";
import type { Session } from "../src/types";

const fetchMock = vi.fn<typeof fetch>();

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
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

describe("SMS authentication UI", () => {
  it("defaults AuthModal to phone SMS tab and auto-verifies & logs in once 6 digits are entered without extra click", async () => {
    const issued: Session = {
      accessToken: "sms-access-1",
      refreshToken: "sms-refresh-1",
      expiresIn: 900,
      user: {
        id: "10000001",
        email: "",
        phone: "138****8000",
        displayName: "玄语用户8000",
        role: "USER",
        status: "ACTIVE",
      },
    };
    const calls: Array<{ path: string; body?: unknown }> = [];
    fetchMock.mockImplementation(async (input, init) => {
      const url = typeof input === "string" ? input : input.toString();
      const body = typeof init?.body === "string" ? JSON.parse(init.body) : undefined;
      if (url.endsWith("/auth/email/status")) {
        return jsonResponse({ enabled: true, registrationRequiresCode: true, smsEnabled: true });
      }
      if (url.endsWith("/auth/oauth/providers")) {
        return jsonResponse({ githubLinked: false, providers: [] });
      }
      if (url.endsWith("/auth/sms/code")) {
        calls.push({ path: "/auth/sms/code", body });
        return jsonResponse({ expiresIn: 300, retryAfter: 60 });
      }
      if (url.endsWith("/auth/sms/complete")) {
        calls.push({ path: "/auth/sms/complete", body });
        return jsonResponse(issued);
      }
      return jsonResponse({ code: "NOT_FOUND", message: "not found" }, 404);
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

    const smsTab = await screen.findByRole("tab", { name: "手机验证码" });
    expect(smsTab.getAttribute("aria-selected")).toBe("true");
    expect(screen.getByRole("tab", { name: "密码登录" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: "邮箱验证码" })).toBeTruthy();
    // 6-digit OTP input is hidden in Step 1 until user requests a code.
    expect(screen.queryByLabelText("短信验证码")).toBeNull();

    fireEvent.change(screen.getByLabelText("手机号"), { target: { value: "138 0013 8000" } });
    const legalCheckbox = screen.getByRole("checkbox", { name: "我已阅读并同意" });
    expect(legalCheckbox).not.toBeChecked();
    fireEvent.click(legalCheckbox);
    fireEvent.click(screen.getByRole("button", { name: "获取验证码" }));

    await waitFor(() => {
      expect(calls[0]).toEqual({ path: "/auth/sms/code", body: { purpose: "login", phone: "13800138000" } });
    });

    // Transitions cleanly into focused Step 2 with masked target and hides top tabs.
    expect(await screen.findByRole("heading", { name: "输入短信验证码" })).toBeVisible();
    expect(screen.getByText("+86 138****8000")).toBeVisible();
    expect(screen.queryByRole("tab", { name: "密码登录" })).toBeNull();

    // Entering the 6-digit code should automatically verify and complete login without clicking the submit button.
    fireEvent.change(screen.getByLabelText("短信验证码"), { target: { value: "123456" } });

    await waitFor(() => {
      expect(onAuthenticated).toHaveBeenCalledWith(issued, "login");
    });
    expect(calls).toHaveLength(2);
    expect(calls[1]).toEqual({
      path: "/auth/sms/complete",
      body: { purpose: "login", phone: "13800138000", code: "123456" },
    });
  });

  it("shows error without looping on invalid auto-submitted code, then auto-submits when corrected", async () => {
    const issued: Session = {
      accessToken: "sms-access-2",
      refreshToken: "sms-refresh-2",
      expiresIn: 900,
      user: {
        id: "10000002",
        email: "",
        phone: "138****8001",
        displayName: "玄语用户8001",
        role: "USER",
        status: "ACTIVE",
      },
    };
    const completeCodes: string[] = [];
    fetchMock.mockImplementation(async (input, init) => {
      const url = typeof input === "string" ? input : input.toString();
      const body = typeof init?.body === "string" ? JSON.parse(init.body) : undefined;
      if (url.endsWith("/auth/email/status")) {
        return jsonResponse({ enabled: true, registrationRequiresCode: true, smsEnabled: true });
      }
      if (url.endsWith("/auth/oauth/providers")) {
        return jsonResponse({ githubLinked: false, providers: [] });
      }
      if (url.endsWith("/auth/sms/code")) {
        return jsonResponse({ expiresIn: 300, retryAfter: 60 });
      }
      if (url.endsWith("/auth/sms/complete")) {
        completeCodes.push(body.code);
        if (body.code === "000000") {
          return jsonResponse({ code: "SMS_CODE_INVALID", message: "短信验证码无效或已过期" }, 400);
        }
        return jsonResponse(issued);
      }
      return jsonResponse({ code: "NOT_FOUND", message: "not found" }, 404);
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
    fireEvent.click(screen.getByRole("checkbox", { name: "我已阅读并同意" }));
    fireEvent.change(screen.getByLabelText("手机号"), { target: { value: "13800138001" } });
    fireEvent.click(screen.getByRole("button", { name: "获取验证码" }));

    const codeInput = await screen.findByLabelText("短信验证码");
    fireEvent.change(codeInput, { target: { value: "000000" } });

    await screen.findByRole("alert");
    expect(completeCodes).toEqual(["000000"]);
    expect(onAuthenticated).not.toHaveBeenCalled();
    expect(codeInput).toHaveValue("000000");
    expect(screen.getByRole("button", { name: "清空重输" })).toBeVisible();

    // Backspace then type the corrected 6th digit -> auto-submits once and succeeds
    fireEvent.change(codeInput, { target: { value: "00000" } });
    fireEvent.change(codeInput, { target: { value: "000009" } });

    await waitFor(() => {
      expect(onAuthenticated).toHaveBeenCalledWith(issued, "login");
    });
    expect(completeCodes).toEqual(["000000", "000009"]);
  });

  it("supports returning from Step 2 to edit phone, direct-entry during cooldown, and one-click clear on error", async () => {
    let sendCount = 0;
    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith("/auth/email/status")) {
        return jsonResponse({ enabled: true, registrationRequiresCode: true, smsEnabled: true });
      }
      if (url.endsWith("/auth/oauth/providers")) {
        return jsonResponse({ githubLinked: false, providers: [] });
      }
      if (url.endsWith("/auth/sms/code")) {
        sendCount += 1;
        return jsonResponse({ expiresIn: 300, retryAfter: 60 });
      }
      if (url.endsWith("/auth/sms/complete")) {
        return jsonResponse({ code: "SMS_CODE_INVALID", message: "短信验证码无效或已过期" }, 400);
      }
      return jsonResponse({}, 404);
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
    fireEvent.click(screen.getByRole("checkbox", { name: "我已阅读并同意" }));
    fireEvent.change(screen.getByLabelText("手机号"), { target: { value: "13800138009" } });
    fireEvent.click(screen.getByRole("button", { name: "获取验证码" }));

    expect(await screen.findByRole("heading", { name: "输入短信验证码" })).toBeVisible();
    expect(sendCount).toBe(1);

    // Return to Step 1 -> phone preserved and cooldown direct-entry link is shown.
    fireEvent.click(screen.getByRole("button", { name: "修改手机号" }));
    expect(await screen.findByLabelText("手机号")).toHaveValue("13800138009");
    const directLink = screen.getByRole("button", { name: "已收到验证码？直接输入" });
    fireEvent.click(directLink);
    expect(await screen.findByRole("heading", { name: "输入短信验证码" })).toBeVisible();
    expect(sendCount).toBe(1);

    // Invalid code keeps value and exposes "清空重输" button which resets all 6 digits cleanly.
    const codeInput = screen.getByLabelText("短信验证码");
    fireEvent.change(codeInput, { target: { value: "111111" } });
    await screen.findByRole("alert");
    fireEvent.click(screen.getByRole("button", { name: "清空重输" }));
    expect(codeInput).toHaveValue("");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("auto-submits phone binding in AccountSecurityControls when 6 digits are entered", async () => {
    const initialSession: Session = {
      accessToken: "acc-1",
      refreshToken: "ref-1",
      expiresIn: 900,
      user: {
        id: "20000002",
        email: "member@example.com",
        displayName: "Member",
        role: "USER",
        status: "ACTIVE",
      },
    };
    setSession(initialSession);

    const boundSession: Session = {
      ...initialSession,
      accessToken: "acc-2",
      refreshToken: "ref-2",
      user: { ...initialSession.user, phone: "139****9000" },
    };

    const requests: Array<{ path: string; body?: unknown }> = [];
    fetchMock.mockImplementation(async (input, init) => {
      const url = typeof input === "string" ? input : input.toString();
      const body = typeof init?.body === "string" ? JSON.parse(init.body) : undefined;
      if (url.endsWith("/auth/email/status")) {
        return jsonResponse({
          enabled: true,
          registrationRequiresCode: true,
          smsEnabled: true,
          canChangePhone: true,
          hasPassword: true,
          canChangePassword: true,
          canChangeEmail: true,
          emailVerified: true,
        });
      }
      if (url.endsWith("/auth/sms/code")) {
        requests.push({ path: "/auth/sms/code", body });
        return jsonResponse({ expiresIn: 300, retryAfter: 60 });
      }
      if (url.endsWith("/auth/sms/complete")) {
        requests.push({ path: "/auth/sms/complete", body });
        return jsonResponse(boundSession);
      }
      return jsonResponse({ code: "NOT_FOUND", message: "not found" }, 404);
    });

    const onNotice = vi.fn();
    render(
      <AccountSecurityControls
        userId="20000002"
        email="member@example.com"
        username=""
        phone=""
        role="USER"
        disabled={false}
        onNotice={onNotice}
      />,
    );

    const bindBtn = await screen.findByRole("button", { name: "绑定手机" });
    fireEvent.click(bindBtn);

    // 6-box SMS code input stays collapsed until user requests the code.
    expect(screen.queryByLabelText("短信验证码")).toBeNull();
    fireEvent.change(screen.getByLabelText("手机号"), { target: { value: "13900139000" } });
    fireEvent.click(screen.getByRole("button", { name: "获取验证码" }));

    await waitFor(() => {
      expect(requests[0]).toEqual({ path: "/auth/sms/code", body: { purpose: "bind-phone", phone: "13900139000" } });
    });

    // Auto-submits on the 6th digit without clicking "确认绑定手机号"
    fireEvent.change(await screen.findByLabelText("短信验证码"), { target: { value: "654321" } });

    await waitFor(() => {
      expect(onNotice).toHaveBeenCalledWith(expect.stringContaining("手机号已绑定成功"));
    });
    expect(requests[1]).toEqual({
      path: "/auth/sms/complete",
      body: { purpose: "bind-phone", phone: "13900139000", code: "654321" },
    });
  });
});
