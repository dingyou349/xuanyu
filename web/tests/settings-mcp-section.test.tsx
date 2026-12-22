// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type {
  McpApplyPayload,
  McpCheckPayload,
  McpStatusPayload,
} from "../src/platform/desktopMcpBridge";

const bridgeMocks = vi.hoisted(() => ({
  isDesktopMcpSupported: vi.fn<() => boolean>(),
  fetchDesktopMcpStatus: vi.fn(),
  runDesktopMcpCheck: vi.fn(),
  applyDesktopMcpConfig: vi.fn(),
  openDesktopMcpConfigDir: vi.fn(),
  copyToClipboard: vi.fn(),
}));

vi.mock("../src/platform/desktopMcpBridge", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/platform/desktopMcpBridge")>();
  return {
    ...actual,
    isDesktopMcpSupported: bridgeMocks.isDesktopMcpSupported,
    fetchDesktopMcpStatus: bridgeMocks.fetchDesktopMcpStatus,
    runDesktopMcpCheck: bridgeMocks.runDesktopMcpCheck,
    applyDesktopMcpConfig: bridgeMocks.applyDesktopMcpConfig,
    openDesktopMcpConfigDir: bridgeMocks.openDesktopMcpConfigDir,
  };
});

vi.mock("../src/platform/tauriWindowBridge", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/platform/tauriWindowBridge")>();
  return {
    ...actual,
    copyToClipboard: bridgeMocks.copyToClipboard,
  };
});

import { SettingsMcpSection } from "../src/settings/SettingsMcpSection";

function makeDesktopStatus(overrides: Partial<McpStatusPayload> = {}): McpStatusPayload {
  return {
    supported: true,
    binaryReady: true,
    binaryPath: "C:\\Program Files\\玄语\\bin\\xuanyu-mcp.exe",
    version: "0.3.0",
    toolCount: 19,
    readOnly: false,
    isolateData: false,
    sharedDataDir: "C:\\Users\\demo\\AppData\\Roaming\\Xuanyu",
    isolatedDataDir: "C:\\Users\\demo\\AppData\\Roaming\\Xuanyu\\mcp-data",
    summary: {
      total: 4,
      detected: 3,
      configured: 1,
      needsAttention: 1,
    },
    clients: [
      {
        id: "claude-code",
        name: "Claude Code",
        supportsSkill: true,
        detected: true,
        configPath: "C:\\Users\\demo\\.claude.json",
        configExists: true,
        configValid: true,
        configError: null,
        mcpRegistered: true,
        registeredCommand: "C:\\Program Files\\玄语\\bin\\xuanyu-mcp.exe",
        registeredArgs: ["serve"],
        commandExists: true,
        readOnlyEnabled: false,
        isolatedDataDir: false,
        skillPath: "C:\\Users\\demo\\.claude\\skills\\xuanyu-astrology\\SKILL.md",
        skillInstalled: true,
        skillUpToDate: true,
        needsSync: false,
        issues: [],
      },
      {
        id: "claude-desktop",
        name: "Claude Desktop",
        supportsSkill: false,
        detected: false,
        configPath: "C:\\Users\\demo\\AppData\\Roaming\\Claude\\claude_desktop_config.json",
        configExists: false,
        configValid: true,
        configError: null,
        mcpRegistered: false,
        registeredCommand: null,
        registeredArgs: [],
        commandExists: false,
        readOnlyEnabled: false,
        isolatedDataDir: false,
        skillPath: null,
        skillInstalled: false,
        skillUpToDate: false,
        needsSync: false,
        issues: [],
      },
      {
        id: "codex",
        name: "Codex",
        supportsSkill: true,
        detected: true,
        configPath: "C:\\Users\\demo\\.codex\\config.toml",
        configExists: true,
        configValid: true,
        configError: null,
        mcpRegistered: true,
        registeredCommand: "C:\\old\\xuanyu-mcp.exe",
        registeredArgs: ["serve"],
        commandExists: false,
        readOnlyEnabled: false,
        isolatedDataDir: false,
        skillPath: "C:\\Users\\demo\\.codex\\skills\\xuanyu-astrology\\SKILL.md",
        skillInstalled: false,
        skillUpToDate: false,
        needsSync: true,
        issues: ["已配置的程序路径不存在或版本已变动"],
      },
      {
        id: "antigravity",
        name: "Antigravity",
        supportsSkill: true,
        detected: true,
        configPath: "C:\\Users\\demo\\.gemini\\config\\mcp_config.json",
        configExists: true,
        configValid: true,
        configError: null,
        mcpRegistered: false,
        registeredCommand: null,
        registeredArgs: [],
        commandExists: false,
        readOnlyEnabled: false,
        isolatedDataDir: false,
        skillPath: "C:\\Users\\demo\\.gemini\\antigravity\\skills\\xuanyu-astrology\\SKILL.md",
        skillInstalled: false,
        skillUpToDate: false,
        needsSync: false,
        issues: [],
      },
    ],
    snippets: {
      json: '{\n  "mcpServers": { "xuanyu": { "command": "C:\\\\Program Files\\\\玄语\\\\bin\\\\xuanyu-mcp.exe" } }\n}',
      toml: '[mcp_servers.xuanyu]\ncommand = "C:\\\\Program Files\\\\玄语\\\\bin\\\\xuanyu-mcp.exe"\n',
    },
    ...overrides,
  };
}

function makeCheckPayload(status: McpStatusPayload): McpCheckPayload {
  return {
    checkedAt: "2026-12-22T08:00:00.000Z",
    status,
    diagnostics: {
      version: "0.3.0",
      protocolVersion: "2025-03-26",
      binaryReady: true,
      readOnly: false,
      toolCount: 19,
      assets: {
        ephemeris: { ok: true },
        dianji: { ok: true, books: 186 },
        xuanshi: { ok: true, summary: { figures: 112, histories: 24 } },
        astrodata: { ok: true },
        archiveStorage: { ok: true, archivesCount: 5, profilesCount: 2, readOnly: false },
      },
      engineSelfTest: { ok: true, yearGanZi: "庚午", dayGanZi: "庚辰" },
    },
    tools: [
      { name: "bazi_chart", readOnly: true, description: "八字排盘" },
      { name: "archive_save", readOnly: false, description: "保存档案" },
    ],
  };
}

describe("SettingsMcpSection", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    bridgeMocks.copyToClipboard.mockResolvedValue(true);
  });

  afterEach(() => {
    cleanup();
  });

  it("shows desktop-only guide and copyable JSON/TOML snippets on web/mobile", async () => {
    bridgeMocks.isDesktopMcpSupported.mockReturnValue(false);

    render(<SettingsMcpSection />);

    expect(screen.getByText("请使用玄语桌面版一键配置本机 AI 客户端")).toBeTruthy();
    expect(screen.getByText("Claude Code")).toBeTruthy();
    expect(screen.getByText("Antigravity")).toBeTruthy();
    expect(screen.getByText(/"mcpServers"/)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "TOML（Codex）" }));
    expect(screen.getByText(/\[mcp_servers\.xuanyu\]/)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "复制配置" }));
    await waitFor(() => {
      expect(bridgeMocks.copyToClipboard).toHaveBeenCalledWith(expect.stringContaining("[mcp_servers.xuanyu]"));
    });
    expect(screen.getByText("已复制")).toBeTruthy();
  });

  it("loads desktop client status, runs full diagnostics check, installs and safely confirms uninstall all", async () => {
    bridgeMocks.isDesktopMcpSupported.mockReturnValue(true);
    const initialStatus = makeDesktopStatus();
    const syncedStatus = makeDesktopStatus({
      summary: { total: 4, detected: 3, configured: 4, needsAttention: 0 },
      clients: initialStatus.clients?.map((c) => ({
        ...c,
        mcpRegistered: true,
        needsSync: false,
        issues: [],
      })),
    });
    const uninstalledStatus = makeDesktopStatus({
      summary: { total: 4, detected: 3, configured: 0, needsAttention: 0 },
      clients: initialStatus.clients?.map((c) => ({
        ...c,
        mcpRegistered: false,
        skillInstalled: false,
        needsSync: false,
        issues: [],
      })),
    });

    bridgeMocks.fetchDesktopMcpStatus.mockResolvedValue(initialStatus);
    bridgeMocks.runDesktopMcpCheck.mockResolvedValue(makeCheckPayload(initialStatus));
    bridgeMocks.applyDesktopMcpConfig.mockImplementation(async (opts: { action: "install" | "uninstall" }) => {
      const payload: McpApplyPayload = {
        action: opts.action,
        dryRun: false,
        reports: [
          {
            client: "Codex",
            kind: "MCP",
            path: "C:\\Users\\demo\\.codex\\config.toml",
            status: opts.action === "install" ? "updated" : "removed",
            backup: "C:\\Users\\demo\\.codex\\config.toml.bak",
          },
        ],
        status: opts.action === "install" ? syncedStatus : uninstalledStatus,
      };
      return payload;
    });
    bridgeMocks.openDesktopMcpConfigDir.mockResolvedValue({ opened: "C:\\Users\\demo\\.claude.json" });

    render(<SettingsMcpSection />);

    await waitFor(() => {
      expect(bridgeMocks.fetchDesktopMcpStatus).toHaveBeenCalledWith({ readOnly: false, isolateData: false });
    });

    expect(screen.getByText("1 / 4")).toBeTruthy();
    expect(screen.getByText("需同步更新")).toBeTruthy();
    expect(screen.getByText("· 已配置的程序路径不存在或版本已变动")).toBeTruthy();

    // Run full diagnostics check
    fireEvent.click(screen.getByRole("button", { name: "检查配置" }));
    await waitFor(() => {
      expect(bridgeMocks.runDesktopMcpCheck).toHaveBeenCalledTimes(1);
    });
    expect(screen.getByText(/可检索 186 部古籍/)).toBeTruthy();
    expect(screen.getByText(/样例四柱：庚午年 · 庚辰日/)).toBeTruthy();

    // Expand tool list
    fireEvent.click(screen.getByRole("button", { name: /查看开放给外部 AI 的 2 项能力/ }));
    expect(screen.getByText("bazi_chart")).toBeTruthy();
    expect(screen.getByText("archive_save")).toBeTruthy();

    // Toggle read-only switch
    fireEvent.click(screen.getByRole("switch", { name: "只读保护模式" }));
    await waitFor(() => {
      expect(bridgeMocks.fetchDesktopMcpStatus).toHaveBeenLastCalledWith({ readOnly: true, isolateData: false });
    });

    // Click one-click sync all
    fireEvent.click(screen.getByRole("button", { name: "一键全部同步" }));
    await waitFor(() => {
      expect(bridgeMocks.applyDesktopMcpConfig).toHaveBeenCalledWith({
        targets: ["all"],
        action: "install",
        readOnly: true,
        isolateData: false,
      });
    });
    expect(screen.getByText(/已自动备份原文件：C:\\Users\\demo\\\.codex\\config\.toml\.bak/)).toBeTruthy();
    expect(screen.getByText("4 / 4")).toBeTruthy();

    // Open config directory for Claude Code
    const openButtons = screen.getAllByRole("button", { name: "打开目录" });
    fireEvent.click(openButtons[0]!);
    await waitFor(() => {
      expect(bridgeMocks.openDesktopMcpConfigDir).toHaveBeenCalledWith("claude-code");
    });

    // One-click uninstall all requires inline confirmation
    fireEvent.click(screen.getByRole("button", { name: "一键全部卸载" }));
    expect(screen.getByText(/确认要从全部 AI 客户端移除玄语接入项/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "确认卸载" }));

    await waitFor(() => {
      expect(bridgeMocks.applyDesktopMcpConfig).toHaveBeenLastCalledWith({
        targets: ["all"],
        action: "uninstall",
        readOnly: true,
        isolateData: false,
      });
    });
    expect(screen.getByText("0 / 4")).toBeTruthy();
  });
});
