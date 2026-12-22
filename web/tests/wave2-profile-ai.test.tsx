import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { setSession } from "../src/api";
import { AccountSecurityControls } from "../src/auth/AccountSecurityControls";
import { DeviceSessionsDialog } from "../src/auth/DeviceSessionsDialog";
import { ProfileSettings } from "../src/pages/profile/ProfileSettings";
import { QuickProfileDrawer } from "../src/profile/QuickProfileDrawer";
import { ZenOracleOpening } from "../src/ai/oracle/ZenOracleOpening";
import { AiChatStreamView } from "../src/ai/AiChatStreamView";
import { useAskMobilePullDown } from "../src/ai/AiAskMobile";
import QuickAskSheet from "../src/ai/QuickAskSheet";
import type { Session } from "../src/types";

const repoRoot = path.resolve(__dirname, "../..");
const readSource = (relPath: string) => fs.readFileSync(path.join(repoRoot, relPath), "utf8");

function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
}

const sampleSession: Session = {
  accessToken: "acc-wave2",
  refreshToken: "ref-wave2",
  expiresIn: 900,
  user: {
    id: "u-wave2",
    email: "wave2@example.com",
    username: "wave2_user",
    displayName: "测试星友",
    role: "USER",
    status: "ACTIVE",
  },
};

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  setSession(null);
});

afterEach(() => {
  setSession(null);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("Wave 2 AGENTS.md copy hygiene across Profile, Auth & AI", () => {
  const scrubbedFiles = [
    "web/src/auth/AccountSecurityControls.tsx",
    "web/src/auth/useOAuth.ts",
    "web/src/pages/profile/ProfilePage.tsx",
    "web/src/pages/profile/ProfileSettings.tsx",
    "web/src/ai/AiPromptComposer.tsx",
    "web/src/ai/AiConversationHistory.tsx",
    "web/src/settings/ChatGptSettingsModal.tsx",
    "web/src/settings/SettingsGeneralSection.tsx",
    "web/src/settings/SettingsAppearanceSection.tsx",
    "web/src/settings/SettingsModelSection.tsx",
    "web/src/settings/SettingsPersonalizationSection.tsx",
    "web/src/settings/SettingsSpeechSection.tsx",
    "web/src/settings/SettingsChartSection.tsx",
    "web/src/settings/SettingsChartExtras.tsx",
    "web/src/settings/SettingsDataSection.tsx",
    "web/src/settings/SettingsAccountSection.tsx",
    "web/src/ai/hub/AgentHubDialogs.tsx",
    "web/src/ai/QuickAskSheet.tsx",
    "web/src/ai/AiBundlePanel.tsx",
    "web/src/ai/AiCustomConfigModal.tsx",
    "web/src/ai/AiDoctorDialog.tsx",
    "web/src/ai/AiModelRoutesPanel.tsx",
    "web/src/ai/AiExternalProposalPanel.tsx",
    "web/src/ai/AiSubscriptionPlansPanel.tsx",
    "web/src/AIPanel.tsx",
  ];

  it("contains zero forbidden 您/接口/凭据/引擎 terms in touched UI strings", () => {
    for (const file of scrubbedFiles) {
      const code = stripComments(readSource(file));
      expect(code, `${file} should not contain 您`).not.toMatch(/您/);
      expect(code, `${file} should not contain 接口`).not.toMatch(/接口/);
      expect(code, `${file} should not contain 凭据`).not.toMatch(/凭据/);
      expect(code, `${file} should not contain 引擎`).not.toMatch(/引擎/);
    }
  });
});

describe("Wave 2 Profile, Account & Device Management upgrades", () => {
  it("ProfileSettings uses canonical 松墨 / 宣纸 / 素白 order without 银灰 or segment solid-glass bleed", () => {
    render(
      <ProfileSettings
        theme="ink"
        onThemeChange={vi.fn()}
        version="test"
        onOpenAbout={vi.fn()}
        onOpenLegal={vi.fn()}
      />,
    );
    const group = screen.getByRole("radiogroup", { name: "主题选择" });
    const radios = within(group).getAllByRole("radio");
    expect(radios.map((r) => r.textContent)).toEqual([
      expect.stringContaining("松墨"),
      expect.stringContaining("宣纸"),
      expect.stringContaining("素白"),
    ]);
    for (const radio of radios) {
      expect(radio.textContent).not.toMatch(/银灰/);
      expect(radio.getAttribute("data-solid-glass")).not.toBe("segment");
    }
  });

  it("AccountSecurityControls scrubs 凭据 and removes duplicate 退出全部设备 button outside dialog", () => {
    setSession(sampleSession);
    render(
      <AccountSecurityControls
        userId={sampleSession.user.id}
        email={sampleSession.user.email}
        username={sampleSession.user.username ?? ""}
        role={sampleSession.user.role}
        disabled={false}
        sharedStatus={{
          generation: 1,
          loaded: true,
          status: {
            enabled: true,
            registrationRequiresCode: true,
            usernameEnabled: true,
            canManageUsername: true,
            hasPassword: true,
            canChangePassword: true,
            canChangeEmail: true,
            activeSessionCount: 2,
          },
        }}
      />,
    );
    expect(screen.getByText("管理登录方式、账号身份与在线设备")).toBeVisible();
    expect(screen.getByRole("button", { name: "管理设备" })).toBeVisible();
    expect(screen.queryByRole("button", { name: "退出全部设备" })).toBeNull();
  });

  it("DeviceSessionsDialog uses ResponsiveDialog, SVG close icon, GPU Skeleton loading, and single scroll", async () => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: query === "(max-width: 767px)",
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    const deferred: { resolve: ((res: Response) => void) | null } = { resolve: null };
    vi.stubGlobal(
      "fetch",
      () =>
        new Promise<Response>((resolve) => {
          deferred.resolve = resolve;
        }),
    );
    setSession(sampleSession);

    render(<DeviceSessionsDialog onClose={vi.fn()} />);

    const dialog = screen.getByRole("dialog", { name: "已登录设备管理" });
    expect(dialog).toHaveAttribute("data-presentation", "drawer");

    const closeBtn = within(dialog).getByRole("button", { name: "关闭已登录设备管理" });
    expect(closeBtn.textContent).not.toContain("×");
    expect(closeBtn.querySelector("svg")).not.toBeNull();

    expect(dialog.querySelectorAll('[data-slot="skeleton"]').length).toBeGreaterThan(0);

    deferred.resolve?.(
      Response.json({
        total: 2,
        sessions: [
          {
            id: "s-1",
            current: true,
            deviceLabel: "Safari · iPhone",
            platform: "mobile",
            authMethod: "email",
            location: "上海",
            createdAt: "2026-04-01T08:00:00Z",
            lastSeenAt: "2026-04-01T09:00:00Z",
            expiresAt: "2026-05-01T08:00:00Z",
          },
          {
            id: "s-2",
            current: false,
            deviceLabel: "Chrome · macOS",
            platform: "desktop",
            authMethod: "github",
            location: "北京",
            createdAt: "2026-03-30T08:00:00Z",
            lastSeenAt: "2026-04-01T07:00:00Z",
            expiresAt: "2026-05-01T08:00:00Z",
          },
        ],
      }),
    );

    expect(await within(dialog).findByText("Safari · iPhone")).toBeVisible();
    expect(within(dialog).getByRole("button", { name: "退出全部设备" })).toBeVisible();
    expect(within(dialog).getByRole("button", { name: /退出其他设备/ })).toBeVisible();
    expect(within(dialog).getByRole("button", { name: "完成" })).toBeVisible();
  });

  it("QuickProfileDrawer focuses search input on open and keeps touch-safe buttons", async () => {
    render(
      <QuickProfileDrawer
        isOpen
        onClose={vi.fn()}
        onSelectProfile={vi.fn()}
        onCreateNew={vi.fn()}
        onManage={vi.fn()}
      />,
    );
    const search = screen.getByRole("searchbox", { name: "搜索档案" });
    await waitFor(() => expect(search).toHaveFocus());
    expect(screen.getByRole("button", { name: "新建档案" }).className).not.toMatch(/h-\[30px\]/);
    expect(screen.getByRole("button", { name: "关闭档案选择" }).className).not.toMatch(/size-\[34px\]/);
    expect(screen.getByRole("button", { name: "管理档案" }).className).not.toMatch(/h-\[38px\]/);
  });
});

describe("Wave 2 AI 问策 ergonomics, ZenOracleOpening & QuickAskSheet", () => {
  it("ZenOracleOpening routes profile pill to QuickProfileDrawer instead of onboarding and hides desktop shortcut hint on touch", async () => {
    window.history.replaceState(null, "", "/home");
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: false,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));

    const onSelectPrompt = vi.fn();
    render(
      <ZenOracleOpening
        composerSlot={<div />}
        prompts={[{ key: "p1", tag: "流年", title: "近期流年运势", prompt: "看近期流年" }]}
        onSelectPrompt={onSelectPrompt}
        onDirectSendPrompt={vi.fn()}
      />,
    );

    const promptBtn = screen.getByRole("button", { name: /近期流年运势/ });
    expect(promptBtn.getAttribute("title")).toBeNull();

    const profileBtn = screen.getByRole("button", { name: /当前.*档案/ });
    fireEvent.click(profileBtn);

    const drawer = await screen.findByRole("dialog", { name: "切换档案" });
    expect(drawer).toBeVisible();
  });

  it("QuickAskSheet uses unified 灵枢问策 name and provides direct custom-model config CTA when unconfigured", async () => {
    localStorage.setItem("xuanyu.ai.mode", "custom");
    const onOpenCustomConfig = vi.fn();

    render(
      <QuickAskSheet
        open
        onClose={vi.fn()}
        onExpandFullScreen={vi.fn()}
        contextKind="chart"
        contextLabel="示例命盘"
        onOpenCustomConfig={onOpenCustomConfig}
      />,
    );

    expect(screen.getByText("灵枢问策")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "核心格局如何看？" }));

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("尚未配置自定义模型服务");
    expect(alert.textContent).not.toContain("接口");

    const cta = within(alert).getByRole("button", { name: "配置自定义模型" });
    fireEvent.click(cta);
    expect(onOpenCustomConfig).toHaveBeenCalledOnce();
  });

  it("AiChatStreamView handles clipboard rejection safely without unhandled rejection", async () => {
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: vi.fn().mockRejectedValue(new Error("denied")) },
      configurable: true,
    });
    render(
      <AiChatStreamView
        chatMessages={[{ id: "m-1", role: "assistant", content: "推演结论", createdAt: 1 }]}
        isStreaming={false}
        streamingText=""
        streamingReasoning=""
      />,
    );
    const copyBtn = screen.getByRole("button", { name: "复制全文" });
    expect(() => fireEvent.click(copyBtn)).not.toThrow();
  });

  it("useAskMobilePullDown tracks rubber-band drag progress and opens history on release past threshold", () => {
    const onPull = vi.fn();
    function PullHarness() {
      const handlers = useAskMobilePullDown(true, onPull);
      return (
        <section data-testid="pull-host" {...handlers}>
          <div className="ai-messages-scroll-area" />
        </section>
      );
    }
    render(<PullHarness />);
    const host = screen.getByTestId("pull-host");

    fireEvent.touchStart(host, { touches: [{ clientX: 120, clientY: 100 }] });
    fireEvent.touchMove(host, { touches: [{ clientX: 120, clientY: 140 }] });
    expect(host.dataset.pullState).toBe("pulling");
    expect(Number.parseFloat(host.style.getPropertyValue("--wm-pull-offset"))).toBeGreaterThan(0);
    expect(onPull).not.toHaveBeenCalled();

    fireEvent.touchMove(host, { touches: [{ clientX: 120, clientY: 180 }] });
    expect(host.dataset.pullState).toBe("ready");
    expect(onPull).not.toHaveBeenCalled();

    fireEvent.touchEnd(host);
    expect(onPull).toHaveBeenCalledOnce();
    expect(host.dataset.pullState).toBeUndefined();
  });
});

describe("Wave 2 Marketing Site (site/) alignment & motion contracts", () => {
  it("keeps site CSS boundary clean, avoids overwriting generated tokens, avoids localStorage pollution, and pauses SVG hero rings", () => {
    const siteMain = readSource("site/src/main.tsx");
    expect(siteMain).not.toMatch(/\.\.\/\.\.\/web\/src\//);
    expect(siteMain).toContain('./styles/motion.css');

    const siteTokens = readSource("site/src/styles/tokens.css");
    expect(siteTokens).not.toMatch(/--xy-bg\s*:/);
    expect(siteTokens).not.toMatch(/--xy-accent\s*:/);

    const showcase = readSource("site/src/components/landing/WorkbenchShowcase.tsx");
    expect(showcase).not.toContain('localStorage.setItem("xuanyu-theme"');
    expect(showcase).not.toContain("切换松墨主题");
    expect(showcase).toContain("postMessage");
    expect(showcase).toContain(".inert");

    const celestial = readSource("site/src/components/landing/CelestialField.tsx");
    const heroCss = readSource("site/src/components/landing/LandingHero.css");
    expect(celestial).toContain("data-celestial-paused");
    expect(heroCss).toContain("animation-play-state: paused");
  });
});
