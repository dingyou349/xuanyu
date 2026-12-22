import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadDianjiState } from "../src/dianji/dianjiState";
import { readProTableDensity } from "../src/hooks/useStudioPreferences";
import { ProfilePage } from "../src/pages/profile/ProfilePage";
import { DEFAULT_PROFILES } from "../src/profile/profileManager";
import { getClassicalChartGlobals } from "../src/renderers/astroClassical/classicalChartGlobals.js";
import { loadTarotRitualPrefs } from "../src/renderers/tarot/tarotRitualPrefs";
import { ChatGptSettingsModal } from "../src/settings/ChatGptSettingsModal";
import { OPEN_UNIFIED_SETTINGS_EVENT } from "../src/settings/settingsEvents";
import { readVoiceSpeed } from "../src/settings/voicePreferences";
import { GlobalSettingsDialog } from "../src/shell/GlobalSettingsDialog";
import { QuietStudySidebar } from "../src/shell/QuietStudySidebar";
import { readReadingScale } from "../src/shell/readingScale";

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("ChatGPT-style Unified Settings Center (All-in-One 8 Categories)", () => {
  it("renders all 8 categories and edits every cross-app preference in place without hub redirect", () => {
    const onSelectAppearance = vi.fn();
    render(
      <ChatGptSettingsModal
        open
        initialTab="general"
        appVersion="0.9.0"
        onSelectAppearance={onSelectAppearance}
        onClose={vi.fn()}
      />,
    );

    const dialog = screen.getByRole("dialog", { name: "设置" });
    const nav = within(dialog).getByRole("tablist", { name: "灵枢设置分类" });
    const tabs = within(nav).getAllByRole("tab");
    expect(tabs.map((t) => t.textContent?.trim())).toEqual([
      "通用",
      "外观与装扮",
      "模型与推演",
      "个性化",
      "语音",
      "排盘与历算",
      "资料与数据",
      "账号与安全",
    ]);

    // 1. General: table density, desktop notifications, language, about
    fireEvent.click(within(dialog).getByRole("button", { name: "紧凑" }));
    expect(readProTableDensity()).toBe("dense");
    expect(within(dialog).getByText("系统桌面通知")).toBeVisible();
    expect(within(dialog).getByText("关于玄语与法律隐私")).toBeVisible();

    // 2. Appearance: appearance mode, reading scale, solar term, tarot altar cloth
    fireEvent.click(within(nav).getByRole("tab", { name: "外观与装扮" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "深色" }));
    expect(onSelectAppearance).toHaveBeenCalledWith("dark");
    fireEvent.click(within(dialog).getByRole("button", { name: "舒朗" }));
    expect(readReadingScale()).toBe("comfortable");
    fireEvent.click(within(dialog).getByRole("button", { name: "檀麻" }));
    expect(loadTarotRitualPrefs().altarCloth).toBe("linen");

    // 3. Model: standalone full advanced panels available directly (zero redirect)
    fireEvent.click(within(nav).getByRole("tab", { name: "模型与推演" }));
    expect(within(dialog).queryByRole("button", { name: "前往问策" })).toBeNull();
    expect(within(dialog).getByText(/进阶选项/)).toBeVisible();

    // 4. Personalization: full personal style, memory, templates & bundles available directly
    fireEvent.click(within(nav).getByRole("tab", { name: "个性化" }));
    expect(within(dialog).queryByRole("button", { name: "前往问策管理" })).toBeNull();
    expect(within(dialog).getByLabelText("搜索模版与组合")).toBeVisible();

    // 5. Speech: persistent reading speed
    fireEvent.click(within(nav).getByRole("tab", { name: "语音" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "1.25x" }));
    expect(readVoiceSpeed()).toBe(1.25);

    // 6. Chart & calendar: dayBoundary + classical sunriseMode + dianji script
    fireEvent.click(within(nav).getByRole("tab", { name: "排盘与历算" }));
    expect(within(dialog).getByTestId("global-settings-dialog")).toBeVisible();
    fireEvent.click(within(dialog).getByRole("radio", { name: "24 点算第二天" }));
    expect(within(dialog).getByTestId("global-settings-summary")).toHaveTextContent("24 点算第二天");
    fireEvent.click(within(dialog).getByRole("button", { name: "视日出（含折射）" }));
    expect(getClassicalChartGlobals().sunriseMode).toBe("apparent");
    fireEvent.click(within(dialog).getByRole("button", { name: "古籍原字" }));
    expect(loadDianjiState().scriptDisplay).toBe("original");

    // 7. Data: stats, export & full materials library directly available
    fireEvent.click(within(nav).getByRole("tab", { name: "资料与数据" }));
    expect(within(dialog).getByText("导出对话备份")).toBeVisible();
    expect(within(dialog).getByText("私藏参考资料与文件夹")).toBeVisible();

    // 8. Account: renders cleanly
    fireEvent.click(within(nav).getByRole("tab", { name: "账号与安全" }));
    expect(within(dialog).getByRole("heading", { name: "账号与安全" })).toBeVisible();
  });

  it("removes redundant 偏好 tab from ProfilePage and routes legacy settings tab request into Unified Settings", () => {
    const events: CustomEvent[] = [];
    const listener = (ev: Event) => events.push(ev as CustomEvent);
    window.addEventListener(OPEN_UNIFIED_SETTINGS_EVENT, listener);
    try {
      render(
        <ProfilePage
          session={null}
          generation={1}
          activeProfile={DEFAULT_PROFILES[0]}
          theme="paper"
          appVersion="0.9.0"
          onLogin={vi.fn()}
          onLogout={async () => {}}
          onOpen={vi.fn()}
          onSave={vi.fn()}
          onOpenProfileModal={vi.fn()}
          onThemeChange={vi.fn()}
          onOpenAbout={vi.fn()}
          onOpenLegal={vi.fn()}
        />,
      );

      expect(screen.queryByRole("tab", { name: "偏好" })).toBeNull();
      expect(screen.getByRole("tab", { name: "关系册" })).toBeVisible();
      expect(screen.getByRole("tab", { name: "命盘库" })).toBeVisible();
      expect(screen.getByRole("tab", { name: "观象手账" })).toBeVisible();
      expect(screen.getByRole("tab", { name: "先贤案例" })).toBeVisible();

      fireEvent.click(screen.getByRole("button", { name: "打开账号与偏好设置" }));
      expect(events).toHaveLength(1);
      expect(events[0].detail?.tab).toBe("account");
    } finally {
      window.removeEventListener(OPEN_UNIFIED_SETTINGS_EVENT, listener);
    }
  });

  it("opens GlobalSettingsDialog directly on 排盘与历算 and exposes 设置 trigger in desktop sidebar", () => {
    const spy = vi.fn();
    window.addEventListener(OPEN_UNIFIED_SETTINGS_EVENT, spy);
    try {
      const { rerender } = render(
        <QuietStudySidebar
          page="home"
          collapsed={false}
          onToggleCollapse={vi.fn()}
          onNavigate={vi.fn()}
        />,
      );

      fireEvent.click(screen.getByRole("button", { name: "打开设置" }));
      expect(spy).toHaveBeenCalledTimes(1);

      rerender(
        <GlobalSettingsDialog open onClose={vi.fn()} activeDomains={["astro-wheel-style"]} activeTechniqueLabel="本命星盘" />,
      );
      expect(screen.getByTestId("global-settings-dialog")).toBeVisible();
      expect(screen.getByRole("tab", { name: "排盘与历算" })).toHaveAttribute("aria-selected", "true");
    } finally {
      window.removeEventListener(OPEN_UNIFIED_SETTINGS_EVENT, spy);
    }
  });
});
