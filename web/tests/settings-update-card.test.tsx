// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ClientUpdateState } from "../src/platform/clientUpdaterBridge";

const updaterMocks = vi.hoisted(() => ({
  fetchClientUpdateState: vi.fn(),
  checkClientUpdateNow: vi.fn(),
  downloadClientUpdate: vi.fn(),
  installClientUpdate: vi.fn(),
  saveClientUpdatePreferences: vi.fn(),
  subscribeClientUpdateProgress: vi.fn(),
}));

vi.mock("../src/platform/clientUpdaterBridge", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/platform/clientUpdaterBridge")>();
  return {
    ...actual,
    fetchClientUpdateState: updaterMocks.fetchClientUpdateState,
    checkClientUpdateNow: updaterMocks.checkClientUpdateNow,
    downloadClientUpdate: updaterMocks.downloadClientUpdate,
    installClientUpdate: updaterMocks.installClientUpdate,
    saveClientUpdatePreferences: updaterMocks.saveClientUpdatePreferences,
    subscribeClientUpdateProgress: updaterMocks.subscribeClientUpdateProgress,
  };
});

import { SettingsUpdateCard } from "../src/settings/SettingsUpdateCard";
import { SettingsCosmeticSkinPicker } from "../src/settings/SettingsCosmeticSkinPicker";
import { resetCosmeticStoreForTests } from "../src/cosmetics/cosmeticStore";

function makeWindowsState(overrides: Partial<ClientUpdateState> = {}): ClientUpdateState {
  return {
    supported: true,
    platform: "windows",
    configured: true,
    installedViaNsis: true,
    currentVersion: "0.3.0",
    phase: "idle",
    primaryFeedUrl: "https://github.com/dingyou349/xuanyu/releases/latest/download/windows-x64-latest.json",
    mirrorFeedUrls: ["https://xuanyu.app/downloads/windows/x64/latest.json"],
    preferences: {
      autoCheck: true,
      sourceMode: "auto",
      customFeedUrl: "",
      lastCheckedAt: null,
    },
    available: null,
    progress: null,
    error: null,
    ...overrides,
  };
}

describe("SettingsUpdateCard & OSS Cosmetic Skin Picker", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    vi.unstubAllEnvs();
    updaterMocks.subscribeClientUpdateProgress.mockResolvedValue(() => {});
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    cleanup();
  });

  it("renders web guidance card with link to OSS releases when running in browser", async () => {
    updaterMocks.fetchClientUpdateState.mockResolvedValue(
      makeWindowsState({ supported: false, platform: "web", configured: false }),
    );

    render(<SettingsUpdateCard appVersion="0.3.0" />);

    await waitFor(() => {
      expect(screen.getByText("网页端")).toBeTruthy();
    });
    expect(screen.getByRole("button", { name: "开源发布页" })).toBeTruthy();
  });

  it("checks for delta update, shows savings badge, downloads and triggers restart install on Windows", async () => {
    const initial = makeWindowsState();
    const withDelta = makeWindowsState({
      phase: "available",
      available: {
        version: "0.3.1",
        publishedAt: "2026-12-22T08:00:00Z",
        releaseNotes: "- 优化离线排盘速度\n- 修复已知细节",
        installerSizeBytes: 380 * 1024 * 1024,
        fullSizeBytes: 360 * 1024 * 1024,
        canUseDelta: true,
        deltaSizeBytes: 9 * 1024 * 1024,
        savedBytes: 351 * 1024 * 1024,
        savedPercent: 97,
        feedUrl: initial.primaryFeedUrl,
        stagedReady: false,
      },
    });
    const ready = makeWindowsState({
      phase: "ready",
      available: {
        ...withDelta.available!,
        stagedReady: true,
      },
    });

    updaterMocks.fetchClientUpdateState.mockResolvedValue(initial);
    updaterMocks.checkClientUpdateNow.mockResolvedValue(withDelta);
    updaterMocks.downloadClientUpdate.mockResolvedValue(ready);
    updaterMocks.installClientUpdate.mockResolvedValue({ started: true });
    updaterMocks.saveClientUpdatePreferences.mockImplementation(async (patch) =>
      makeWindowsState({
        preferences: { ...initial.preferences, ...patch },
      }),
    );

    render(<SettingsUpdateCard appVersion="0.3.0" />);

    await waitFor(() => {
      expect(screen.getByText("签名验真已启用")).toBeTruthy();
    });

    fireEvent.click(screen.getByRole("button", { name: "检查更新" }));
    await waitFor(() => {
      expect(screen.getByText("发现新版本 v0.3.1")).toBeTruthy();
    });
    expect(screen.getByText(/增量补丁 9\.0 MB · 节省 97%/)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "立即下载更新" }));
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "重启并安装更新" })).toBeTruthy();
    });

    fireEvent.click(screen.getByRole("button", { name: "重启并安装更新" }));
    await waitFor(() => {
      expect(updaterMocks.installClientUpdate).toHaveBeenCalledTimes(1);
    });

    // Toggle update source preferences
    fireEvent.click(screen.getByRole("button", { name: "更新源设置" }));
    fireEvent.click(screen.getByRole("button", { name: "镜像优先" }));
    await waitFor(() => {
      expect(updaterMocks.saveClientUpdatePreferences).toHaveBeenCalledWith({ sourceMode: "mirror" });
    });
  });

  it("unlocks all cosmetic skins for free in OSS edition and equips locally", async () => {
    vi.stubEnv("VITE_XUANYU_EDITION", "oss");
    resetCosmeticStoreForTests();

    render(<SettingsCosmeticSkinPicker />);

    expect(screen.getByText("开源版全部免费可用")).toBeTruthy();
    const dunhuangBtn = screen.getByRole("button", { name: /敦煌金箔/ });
    fireEvent.click(dunhuangBtn);

    await waitFor(() => {
      expect(document.documentElement.getAttribute("data-cosmetic-theme")).toBe("dunhuang-gilt");
    });

    fireEvent.click(screen.getByRole("button", { name: "恢复默认" }));
    await waitFor(() => {
      expect(document.documentElement.getAttribute("data-cosmetic-theme")).toBeNull();
    });
  });
});
