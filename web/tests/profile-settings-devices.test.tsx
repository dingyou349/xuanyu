import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getSession, setSession, subscribeSession } from "../src/api";
import { ProfileIdentity } from "../src/pages/profile/ProfileIdentity";
import type { UserProfile } from "../src/profile/profileManager";
import type { Session } from "../src/types";

const sampleProfile: UserProfile = {
  id: "profile-1",
  name: "我的命盘",
  date: "1996-05-12",
  time: "08:30:00",
  zone: "+08:00",
  latitude: 39.9042,
  longitude: 116.4074,
  cityName: "北京",
  isDst: false,
  gender: "male",
  createdAt: 1700000000000,
  updatedAt: 1700000000000,
};

function makeSession(overrides: Partial<Session["user"]> = {}): Session {
  return {
    accessToken: "test-access-token",
    refreshToken: "test-refresh-token",
    expiresIn: 900,
    user: {
      id: "30390980",
      email: "star@example.com",
      username: "star_user",
      displayName: "定攸",
      role: "USER",
      status: "ACTIVE",
      ...overrides,
    },
  };
}

describe("Personal settings single-column layout, display name edit, and device sessions management", () => {
  beforeEach(() => {
    localStorage.clear();
    setSession(null);
  });

  afterEach(() => {
    cleanup();
    setSession(null);
    vi.restoreAllMocks();
  });

  it("removes redundant badges and updates displayName via PATCH /api/v1/me", async () => {
    const initial = makeSession();
    setSession(initial);
    const patchBodies: unknown[] = [];

    vi.stubGlobal("fetch", async (input: string | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith("/auth/email/status")) {
        return Response.json({
          enabled: true,
          registrationRequiresCode: true,
          usernameEnabled: false,
          canManageUsername: true,
          emailVerified: true,
          hasPassword: false,
          canChangePassword: true,
          canChangeEmail: false,
          activeSessionCount: 2,
        });
      }
      if (url.endsWith("/auth/oauth/providers")) {
        return Response.json({
          providers: ["github", "google"],
          githubLinked: true,
          googleLinked: false,
        });
      }
      if (url.endsWith("/me/avatar")) {
        return Response.json({ source: "default", provider: null, url: null });
      }
      if (url.endsWith("/me") && init?.method === "PATCH") {
        const parsed = JSON.parse(String(init.body));
        patchBodies.push(parsed);
        return Response.json({ ...initial.user, displayName: parsed.displayName });
      }
      return Response.json({});
    });

    let current: Session | null = initial;
    const { rerender } = render(
      <ProfileIdentity
        session={current}
        activeProfile={sampleProfile}
        busy={false}
        onLogin={() => {}}
        onLogout={() => {}}
      />,
    );
    const unsub = subscribeSession(() => {
      current = getSession();
      rerender(
        <ProfileIdentity
          session={current}
          activeProfile={sampleProfile}
          busy={false}
          onLogin={() => {}}
          onLogout={() => {}}
        />,
      );
    });

    // Redundant badges are removed; live session count and sectioned cards are shown.
    expect(screen.queryByText(/当前主盘/)).toBeNull();
    expect(screen.queryByText("本地档案常驻")).toBeNull();
    expect(await screen.findByText("当前 2 台设备在线，可单独下线异常设备")).toBeVisible();
    expect(screen.getByRole("region", { name: "账号与安全" })).toBeVisible();
    expect(screen.getByRole("region", { name: "第三方登录绑定" })).toBeVisible();

    // Edit display name.
    fireEvent.click(screen.getByRole("button", { name: "修改显示昵称" }));
    const dialog = within(await screen.findByRole("dialog", { name: "修改显示昵称" }));
    const input = dialog.getByLabelText(/显示昵称/);
    fireEvent.change(input, { target: { value: "   " } });
    fireEvent.click(dialog.getByRole("button", { name: "保存昵称" }));
    expect(await dialog.findByRole("alert")).toHaveTextContent("昵称长度需在 1 至 40 个字符之间");

    fireEvent.change(input, { target: { value: "  观星客  " } });
    fireEvent.click(dialog.getByRole("button", { name: "保存昵称" }));

    expect(await screen.findByText("显示昵称已更新为“观星客”。")).toBeVisible();
    expect(screen.getByRole("heading", { name: "观星客" })).toBeVisible();
    expect(patchBodies).toEqual([{ displayName: "观星客" }]);
    expect(getSession()?.user.displayName).toBe("观星客");
    unsub();
  });

  it("lists active devices, revokes a single device, and revokes all other devices while keeping current session", async () => {
    const initial = makeSession();
    setSession(initial);
    const deletedIds: string[] = [];
    let revokeOthersCalled = false;

    const activeSessions = [
      {
        id: "sess-current",
        current: true,
        deviceLabel: "Windows · Chrome",
        platform: "web",
        authMethod: "github",
        location: "中国 · 浙江 · 杭州",
        createdAt: "2026-12-10T02:00:00Z",
        lastSeenAt: "2026-12-10T04:30:00Z",
        expiresAt: "2027-01-10T02:00:00Z",
      },
      {
        id: "sess-iphone",
        current: false,
        deviceLabel: "iPhone · Safari",
        platform: "mobile",
        authMethod: "email",
        location: "局域网",
        createdAt: "2026-12-09T10:00:00Z",
        lastSeenAt: "2026-12-10T03:00:00Z",
        expiresAt: "2027-01-09T10:00:00Z",
      },
      {
        id: "sess-mac",
        current: false,
        deviceLabel: "macOS · 桌面端",
        platform: "desktop",
        authMethod: "google",
        location: "中国台湾",
        createdAt: "2026-12-08T08:00:00Z",
        lastSeenAt: "2026-12-09T12:00:00Z",
        expiresAt: "2027-01-08T08:00:00Z",
      },
    ];

    vi.stubGlobal("fetch", async (input: string | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith("/auth/email/status")) {
        return Response.json({
          enabled: true,
          registrationRequiresCode: true,
          activeSessionCount: 3,
        });
      }
      if (url.endsWith("/auth/oauth/providers")) {
        return Response.json({ providers: [], githubLinked: false });
      }
      if (url.endsWith("/me/avatar")) {
        return Response.json({ source: "default", provider: null, url: null });
      }
      if (url.endsWith("/auth/sessions") && (!init?.method || init.method === "GET")) {
        return Response.json({ sessions: activeSessions, total: activeSessions.length });
      }
      if (url.includes("/auth/sessions/") && init?.method === "DELETE") {
        const id = url.split("/auth/sessions/")[1];
        deletedIds.push(id);
        return Response.json({ ok: true, revokedCurrent: false });
      }
      if (url.endsWith("/auth/sessions/revoke-others") && init?.method === "POST") {
        revokeOthersCalled = true;
        return Response.json({ ok: true, revokedCount: 1 });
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

    expect(await screen.findByText("当前 3 台设备在线，可单独下线异常设备")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "管理设备" }));

    const dialog = within(await screen.findByRole("dialog", { name: "已登录设备管理" }));
    expect(await dialog.findByText("Windows · Chrome")).toBeVisible();
    expect(dialog.getByText("当前设备")).toBeVisible();
    expect(dialog.getByText(/GitHub 登录 · 中国 · 浙江 · 杭州/)).toBeVisible();
    expect(dialog.getByText(/邮箱登录 · 局域网/)).toBeVisible();
    expect(dialog.getByText(/Google 登录 · 中国台湾/)).toBeVisible();
    expect(dialog.queryByText(/\bIP\b/)).toBeNull();
    expect(dialog.getByText("iPhone · Safari")).toBeVisible();
    expect(dialog.getByText("macOS · 桌面端")).toBeVisible();

    // Revoke iPhone individually.
    fireEvent.click(dialog.getByRole("button", { name: "下线 iPhone · Safari" }));
    await waitFor(() => expect(deletedIds).toEqual(["sess-iphone"]));
    await waitFor(() => expect(dialog.queryByText("iPhone · Safari")).toBeNull());
    expect(dialog.getByText("退出其他设备（1 台）")).toBeVisible();

    // Revoke remaining other device (macOS) with confirmation.
    fireEvent.click(dialog.getByRole("button", { name: "退出其他设备（1 台）" }));
    fireEvent.click(dialog.getByRole("button", { name: "确认退出其他设备" }));
    await waitFor(() => expect(revokeOthersCalled).toBe(true));
    await waitFor(() => expect(dialog.queryByText("macOS · 桌面端")).toBeNull());

    // Current device remains signed in and count updates to 1.
    expect(dialog.getByText("Windows · Chrome")).toBeVisible();
    expect(getSession()).toEqual(initial);
    fireEvent.click(dialog.getByRole("button", { name: "完成" }));
    expect(await screen.findByText("当前 1 台设备在线，可单独下线异常设备")).toBeVisible();
  });
});
