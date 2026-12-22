import { afterEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { getSession, setSession } from "../src/api";
import { OAuthReturnGate } from "../src/auth/OAuthReturnGate";
import {
  consumeOAuthFlashNotice,
  parseOAuthReturnHash,
  savePendingSameTabOAuth,
  subscribeOAuthReturn,
} from "../src/auth/oauthReturnChannel";
import type { Session } from "../src/types";

const ATTEMPT_ID = "33333333-3333-4333-8333-333333333333";
const TICKET = "R".repeat(43);
const VERIFIER = "V".repeat(43);

const sampleSession: Session = {
  user: { id: "54308145", email: "user@example.test", displayName: "玄语测试", role: "USER", status: "ACTIVE" },
  accessToken: "access-token-1",
  refreshToken: "refresh-token-1",
  expiresIn: 900,
};

afterEach(() => {
  setSession(null);
  window.sessionStorage.clear();
  window.history.replaceState(null, "", "/");
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("parseOAuthReturnHash", () => {
  it("parses valid returnTicket and cancelled hashes while rejecting malformed values", () => {
    expect(parseOAuthReturnHash(`#oauth-return=google.${ATTEMPT_ID}.${TICKET}`)).toEqual({
      provider: "google",
      attemptId: ATTEMPT_ID,
      returnTicket: TICKET,
    });
    expect(parseOAuthReturnHash(`#oauth-return=linuxdo.${ATTEMPT_ID}.cancelled`)).toEqual({
      provider: "linuxdo",
      attemptId: ATTEMPT_ID,
      cancelled: true,
    });
    expect(parseOAuthReturnHash("#profile")).toBeNull();
    expect(parseOAuthReturnHash(`#oauth-return=unknown.${ATTEMPT_ID}.${TICKET}`)).toBeNull();
    expect(parseOAuthReturnHash(`#oauth-return=google.not-a-uuid.${TICKET}`)).toBeNull();
    expect(parseOAuthReturnHash(`#oauth-return=google.${ATTEMPT_ID}.23456789ABCD`)).toBeNull();
  });
});

describe("OAuthReturnGate", () => {
  it("hands off returnTicket to same-browser opener tab, strips URL hash, and closes popup", async () => {
    const closeSpy = vi.spyOn(window, "close").mockImplementation(() => {});
    window.history.replaceState(null, "", `/#oauth-return=google.${ATTEMPT_ID}.${TICKET}`);
    const received = vi.fn();
    const unsubscribe = subscribeOAuthReturn(ATTEMPT_ID, received);

    try {
      render(
        <OAuthReturnGate
          payload={{ provider: "google", attemptId: ATTEMPT_ID, returnTicket: TICKET }}
          onDone={vi.fn()}
        />,
      );
      await waitFor(() => expect(received).toHaveBeenCalledExactlyOnceWith({
        provider: "google",
        attemptId: ATTEMPT_ID,
        returnTicket: TICKET,
      }));
      expect(await screen.findByRole("heading", { name: "已完成验证" })).toBeVisible();
      expect(window.location.hash).toBe("");
      expect(closeSpy).toHaveBeenCalled();
    } finally {
      unsubscribe();
    }
  });

  it("finishes same-tab login seamlessly when sessionStorage matches pending attempt", async () => {
    const onDone = vi.fn();
    window.history.replaceState(null, "", `/#oauth-return=github.${ATTEMPT_ID}.${TICKET}`);
    savePendingSameTabOAuth({
      provider: "github",
      intent: "login",
      attemptId: ATTEMPT_ID,
      verifier: VERIFIER,
      deadline: Date.now() + 60_000,
      returnPath: "/profile",
    });

    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      if (url.includes("/auth/email/status")) return Response.json({ enabled: false });
      expect(url).toContain("/api/v1/auth/oauth/github/finish");
      expect(JSON.parse(String(init.body))).toEqual({
        attemptId: ATTEMPT_ID,
        verifier: VERIFIER,
        returnTicket: TICKET,
      });
      return Response.json({ status: "signed-in", session: sampleSession });
    });

    render(
      <OAuthReturnGate
        payload={{ provider: "github", attemptId: ATTEMPT_ID, returnTicket: TICKET }}
        onDone={onDone}
      />,
    );

    await waitFor(() => expect(onDone).toHaveBeenCalledOnce());
    expect(getSession()).toEqual(sampleSession);
    expect(window.location.pathname).toBe("/profile");
  });

  it("finishes same-tab account link seamlessly and saves flash notice", async () => {
    const onDone = vi.fn();
    setSession(sampleSession);
    savePendingSameTabOAuth({
      provider: "google",
      intent: "link",
      attemptId: ATTEMPT_ID,
      verifier: VERIFIER,
      deadline: Date.now() + 60_000,
      returnPath: "/profile",
    });

    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      if (url.includes("/auth/email/status")) return Response.json({ enabled: false });
      if (url.includes("/me/avatar")) return Response.json({ source: "default", url: null, provider: null });
      expect(url).toContain("/api/v1/auth/oauth/google/finish");
      expect(new Headers(init.headers).get("Authorization")).toBe(`Bearer ${sampleSession.accessToken}`);
      expect(JSON.parse(String(init.body))).toEqual({
        attemptId: ATTEMPT_ID,
        verifier: VERIFIER,
        returnTicket: TICKET,
      });
      return Response.json({ status: "linked" });
    });

    render(
      <OAuthReturnGate
        payload={{ provider: "google", attemptId: ATTEMPT_ID, returnTicket: TICKET }}
        onDone={onDone}
      />,
    );

    await waitFor(() => expect(onDone).toHaveBeenCalledOnce());
    expect(consumeOAuthFlashNotice()).toBe("已绑定 Google 登录。");
    expect(window.location.pathname).toBe("/profile");
  });

  it("renders inline email verification on same-tab LINUX DO registration without confirmation code", async () => {
    const onDone = vi.fn();
    savePendingSameTabOAuth({
      provider: "linuxdo",
      intent: "login",
      attemptId: ATTEMPT_ID,
      verifier: VERIFIER,
      deadline: Date.now() + 60_000,
      returnPath: "/home",
    });

    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      if (url.includes("/auth/email/status")) return Response.json({ enabled: true, registrationRequiresCode: true });
      if (url.includes("/auth/email/code")) return Response.json({ expiresIn: 600, retryAfter: 60 });
      expect(url).toContain("/api/v1/auth/oauth/linuxdo/finish");
      const body = JSON.parse(String(init.body));
      expect(body.returnTicket).toBe(TICKET);
      if (!body.emailRegistration) return Response.json({ status: "email-verification-required" });
      expect(body.emailRegistration).toEqual({ email: "new@example.test", code: "654321" });
      return Response.json({ status: "signed-in", session: sampleSession });
    });

    render(
      <OAuthReturnGate
        payload={{ provider: "linuxdo", attemptId: ATTEMPT_ID, returnTicket: TICKET }}
        onDone={onDone}
      />,
    );

    expect(await screen.findByRole("heading", { name: "验证常用邮箱" })).toBeVisible();
    expect(screen.queryByLabelText(/确认码/)).toBeNull();
    fireEvent.change(screen.getByRole("textbox", { name: "邮箱" }), { target: { value: "new@example.test" } });
    fireEvent.click(screen.getByRole("button", { name: "已有验证码？" }));
    fireEvent.change(screen.getByRole("textbox", { name: "邮箱验证码" }), { target: { value: "654321" } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "验证邮箱并登录" }));
    });
    await waitFor(() => expect(onDone).toHaveBeenCalledOnce());
    expect(getSession()).toEqual(sampleSession);
  });

  it("shows 1-click cross-browser approve/cancel card when no opener ACK arrives and calls /approve", async () => {
    const closeSpy = vi.spyOn(window, "close").mockImplementation(() => {});
    const calls: Array<{ url: string; body: unknown }> = [];
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      if (url.includes("/auth/email/status")) return Response.json({ enabled: false });
      calls.push({ url, body: JSON.parse(String(init.body)) });
      return Response.json({ status: "approved" });
    });

    render(
      <OAuthReturnGate
        payload={{ provider: "google", attemptId: ATTEMPT_ID, returnTicket: TICKET }}
        onDone={vi.fn()}
      />,
    );

    const approveBtn = await screen.findByRole("button", { name: "确认继续" }, { timeout: 2500 });
    expect(approveBtn).toHaveFocus();
    expect(screen.getByRole("button", { name: "不是本人，取消" })).toBeVisible();
    expect(screen.queryByLabelText(/确认码/)).toBeNull();
    expect(screen.queryByText(/确认码/)).toBeNull();

    await act(async () => {
      fireEvent.click(approveBtn);
    });

    expect(await screen.findByRole("heading", { name: "已确认" })).toBeVisible();
    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toContain("/api/v1/auth/oauth/google/approve");
    expect(calls[0]?.body).toEqual({
      attemptId: ATTEMPT_ID,
      returnTicket: TICKET,
      action: "approve",
    });
    expect(closeSpy).toHaveBeenCalled();
  });

  it("supports 1-click cross-browser cancellation via /approve cancel", async () => {
    const closeSpy = vi.spyOn(window, "close").mockImplementation(() => {});
    let sentBody: unknown;
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      if (url.includes("/auth/email/status")) return Response.json({ enabled: false });
      sentBody = JSON.parse(String(init.body));
      return Response.json({ status: "cancelled" });
    });

    render(
      <OAuthReturnGate
        payload={{ provider: "discord", attemptId: ATTEMPT_ID, returnTicket: TICKET }}
        onDone={vi.fn()}
      />,
    );

    const cancelBtn = await screen.findByRole("button", { name: "不是本人，取消" }, { timeout: 2500 });
    await act(async () => {
      fireEvent.click(cancelBtn);
    });

    expect(await screen.findByRole("heading", { name: "已取消" })).toBeVisible();
    expect(sentBody).toEqual({
      attemptId: ATTEMPT_ID,
      returnTicket: TICKET,
      action: "cancel",
    });
    expect(closeSpy).toHaveBeenCalled();
  });
});
