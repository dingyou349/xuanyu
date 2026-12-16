import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useState } from "react";
import {
  resetStudioPreferencesForTest,
  studioPinnedSidebarStorageKey,
  studioViewModeStorageKey,
  useStudioPreferences,
  type StudioPreferenceKey,
} from "../src/hooks/useStudioPreferences";
import {
  StudioActionButton,
  StudioCommandBar,
  StudioModeSwitch,
  StudioSegmentedControl,
  StudioToggleChip,
} from "../src/components/workbench/StudioCommandBar";
import { StudioWorkspaceShell } from "../src/components/workbench/StudioWorkspaceShell";
import { StudioInspectorCard } from "../src/components/workbench/StudioInspectorCard";
import { StudioReadingCard, StudioReadingDeck } from "../src/components/workbench/StudioReadingDeck";
import {
  TechniqueQuickFunctions,
  TechniqueQuickFunctionsProvider,
} from "../src/components/workbench/TechniqueQuickFunctions";

function PreferencesHarness({
  studio,
  forcePro,
  forcePinnedSidebar,
}: {
  studio: StudioPreferenceKey;
  forcePro?: boolean;
  forcePinnedSidebar?: boolean;
}) {
  const { viewMode, setViewMode, pinnedSidebar, togglePinnedSidebar } = useStudioPreferences(studio, {
    forcePro,
    forcePinnedSidebar,
  });
  return (
    <div>
      <span data-testid="mode">{viewMode}</span>
      <span data-testid="pinned">{pinnedSidebar ? "1" : "0"}</span>
      <button type="button" onClick={() => setViewMode(viewMode === "plain" ? "pro" : "plain")}>
        toggle-mode
      </button>
      <button type="button" onClick={togglePinnedSidebar}>
        toggle-pin
      </button>
    </div>
  );
}

describe("Shared Studio Workbench Primitives", () => {
  beforeEach(() => {
    resetStudioPreferencesForTest();
  });

  it("migrates legacy per-technique localStorage keys into canonical studio keys", () => {
    localStorage.setItem("xuanyu.astro.experienceMode.v1", "pro");
    localStorage.setItem("xuanyu.astro.pcPinnedSettings.v1", "true");
    localStorage.setItem("xuanyu.bazi.experienceMode", "simple");
    localStorage.setItem("xuanyu:ziwei-view-mode", "pro");
    localStorage.setItem("xuanyu.liureng.pinnedSidebar", "1");

    const astro = render(<PreferencesHarness studio="astro" />);
    expect(screen.getByTestId("mode")).toHaveTextContent("pro");
    expect(screen.getByTestId("pinned")).toHaveTextContent("1");
    expect(localStorage.getItem(studioViewModeStorageKey("astro"))).toBe("pro");
    expect(localStorage.getItem(studioPinnedSidebarStorageKey("astro"))).toBe("1");
    astro.unmount();

    const bazi = render(<PreferencesHarness studio="bazi" />);
    expect(screen.getByTestId("mode")).toHaveTextContent("plain");
    bazi.unmount();

    const ziwei = render(<PreferencesHarness studio="ziwei" />);
    expect(screen.getByTestId("mode")).toHaveTextContent("pro");
    ziwei.unmount();

    const liuren = render(<PreferencesHarness studio="liuren" />);
    expect(screen.getByTestId("pinned")).toHaveTextContent("1");
    liuren.unmount();
  });

  it("locks forcePro without overwriting stored user preference", () => {
    render(<PreferencesHarness studio="vedic" forcePro forcePinnedSidebar />);
    expect(screen.getByTestId("mode")).toHaveTextContent("pro");
    expect(screen.getByTestId("pinned")).toHaveTextContent("1");
    fireEvent.click(screen.getByRole("button", { name: "toggle-mode" }));
    expect(localStorage.getItem(studioViewModeStorageKey("vedic"))).toBeNull();
  });

  it("renders StudioCommandBar with solid mode switch, toggle chips, inline quick functions, and sidebar controls", () => {
    const onSave = vi.fn();
    const onOpenAi = vi.fn();
    function BarHarness() {
      const [mode, setMode] = useState<"plain" | "pro">("plain");
      const [shape, setShape] = useState<"square" | "circle">("square");
      const [tint, setTint] = useState(false);
      const [pinned, setPinned] = useState(false);
      const [drawerOpen, setDrawerOpen] = useState(false);
      return (
        <TechniqueQuickFunctionsProvider kind="liureng-gods" onSave={onSave} onLoad={vi.fn()} onOpenAi={onOpenAi}>
          <StudioCommandBar
            ariaLabel="测试命令栏"
            left={
              <>
                <StudioModeSwitch value={mode} onChange={setMode} ariaLabel="视图模式" />
                <StudioSegmentedControl
                  value={shape}
                  onValueChange={setShape}
                  ariaLabel="盘式"
                  options={[
                    { value: "square", label: "方盘" },
                    { value: "circle", label: "圆盘" },
                  ]}
                />
                <StudioToggleChip pressed={tint} onToggle={() => setTint((v) => !v)} label="五行色" />
              </>
            }
            quickFunctions={
              <TechniqueQuickFunctions
                kind="liureng-gods"
                label="六壬"
                variant="inline"
                save
                actions={[{ label: "起课", onClick: vi.fn() }]}
              />
            }
            actions={<StudioActionButton onClick={vi.fn()}>此刻</StudioActionButton>}
            sidebarControl={{
              canPin: mode === "pro",
              pinned,
              onTogglePin: () => setPinned((v) => !v),
              drawerOpen,
              onOpenDrawer: () => setDrawerOpen(true),
            }}
          />
        </TechniqueQuickFunctionsProvider>
      );
    }

    render(<BarHarness />);
    expect(screen.getByRole("radio", { name: "简明解读" })).toHaveAttribute("aria-checked", "true");
    expect(screen.queryByRole("button", { name: "固定参数栏" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "参数" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("radio", { name: "专业研盘" }));
    expect(screen.getByRole("radio", { name: "专业研盘" })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("button", { name: "固定参数栏" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "五行色" }));
    expect(screen.getByRole("button", { name: "五行色" })).toHaveAttribute("aria-pressed", "true");

    fireEvent.click(screen.getByRole("button", { name: "固定参数栏" }));
    expect(screen.getByRole("button", { name: "收起参数栏" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "参数" })).not.toBeInTheDocument();

    const quickGroup = screen.getByRole("group", { name: "六壬快捷功能" });
    expect(quickGroup).toHaveClass("is-inline");
    fireEvent.click(within(quickGroup).getByRole("button", { name: "保存" }));
    expect(onSave).toHaveBeenCalledOnce();
  });

  it("mounts StudioWorkspaceShell settings exactly once (either pinned sidebar or drawer)", () => {
    const view = render(
      <StudioWorkspaceShell
        pinnedSidebar={true}
        settingsDrawerOpen={true}
        settings={<div data-testid="settings-body">参数表单</div>}
        stage={<div>主盘舞台</div>}
        deck={<div>右栏判读</div>}
      />,
    );
    expect(screen.getAllByTestId("settings-body")).toHaveLength(1);
    expect(screen.getByLabelText("固定参数栏")).toBeInTheDocument();

    view.rerender(
      <StudioWorkspaceShell
        pinnedSidebar={false}
        settingsDrawerOpen={true}
        settings={<div data-testid="settings-body">参数表单</div>}
        stage={<div>主盘舞台</div>}
        deck={<div>右栏判读</div>}
      />,
    );
    expect(screen.getAllByTestId("settings-body")).toHaveLength(1);
    expect(screen.queryByLabelText("固定参数栏")).not.toBeInTheDocument();
  });

  it("renders StudioInspectorCard with Escape dismissal and StudioReadingDeck tabs", () => {
    const onClose = vi.fn();
    const onAsk = vi.fn();
    const onSwitchPro = vi.fn();
    function DeckHarness() {
      const [tab, setTab] = useState<"summary" | "detail">("summary");
      return (
        <>
          <StudioInspectorCard
            testId="inspector-card"
            eyebrow="宫神精判"
            title="太阳"
            subtitle="白羊座 15°"
            badges={[{ label: "入庙", tone: "accent" }]}
            metrics={[{ label: "落宫", value: "第 10 宫" }]}
            onClose={onClose}
            askAi={{ label: "问灵枢详解", onClick: onAsk }}
          >
            <p>核心释义正文</p>
          </StudioInspectorCard>
          <StudioReadingDeck
            tabs={[
              { value: "summary", label: "总览" },
              { value: "detail", label: "详批" },
            ]}
            activeTab={tab}
            onTabChange={setTab}
            proSwitchPrompt={{ text: "查看完整参数", onSwitch: onSwitchPro }}
          >
            <StudioReadingCard title={tab === "summary" ? "命盘速览" : "详批细节"}>
              <p>内容</p>
            </StudioReadingCard>
          </StudioReadingDeck>
        </>
      );
    }

    render(<DeckHarness />);
    expect(screen.getByTestId("inspector-card")).toHaveTextContent("太阳");
    fireEvent.click(screen.getByRole("button", { name: "问灵枢详解" }));
    expect(onAsk).toHaveBeenCalledOnce();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(screen.getByTestId("inspector-card"), { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(2);

    fireEvent.click(screen.getByRole("tab", { name: "详批" }));
    expect(screen.getByText("详批细节")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "切换专业研盘" }));
    expect(onSwitchPro).toHaveBeenCalledOnce();
  });

  it("omits isolated AI助手 quick function row when no other actions or save buttons exist", () => {
    const view = render(
      <TechniqueQuickFunctionsProvider kind="astro" onOpenAi={vi.fn()}>
        <TechniqueQuickFunctions kind="astro" label="占星" variant="inline" actions={[]} />
      </TechniqueQuickFunctionsProvider>,
    );
    expect(view.container.querySelector(".xy-quick-inline-bar")).toBeNull();
    expect(screen.queryByRole("button", { name: "AI助手" })).toBeNull();
  });

  it("defaults pinnedSidebar open on >=1440px wide screens and persists explicit per-studio collapses", () => {
    const originalMatchMedia = window.matchMedia;
    let wideMatches = true;
    const listeners = new Set<(event: MediaQueryListEvent) => void>();
    window.matchMedia = vi.fn((query: string) => ({
      get matches() {
        return query.includes("1440px") ? wideMatches : false;
      },
      media: query,
      onchange: null,
      addEventListener: (_type: string, cb: (event: MediaQueryListEvent) => void) => listeners.add(cb),
      removeEventListener: (_type: string, cb: (event: MediaQueryListEvent) => void) => listeners.delete(cb),
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    })) as unknown as typeof window.matchMedia;

    try {
      const astro = render(<PreferencesHarness studio="astro" />);
      expect(screen.getByTestId("pinned")).toHaveTextContent("1");
      expect(localStorage.getItem(studioPinnedSidebarStorageKey("astro"))).toBeNull();

      // First toggle on wide screen collapses from effective `true` to explicit `"0"`.
      fireEvent.click(screen.getByRole("button", { name: "toggle-pin" }));
      expect(screen.getByTestId("pinned")).toHaveTextContent("0");
      expect(localStorage.getItem(studioPinnedSidebarStorageKey("astro"))).toBe("0");
      astro.unmount();

      // Other untouched studio still opens by default at >=1440px and collapses automatically below 1440px.
      const bazi = render(<PreferencesHarness studio="bazi" />);
      expect(screen.getByTestId("pinned")).toHaveTextContent("1");
      wideMatches = false;
      fireEvent(window, new Event("resize"));
      expect(screen.getByTestId("pinned")).toHaveTextContent("0");
      expect(localStorage.getItem(studioPinnedSidebarStorageKey("bazi"))).toBeNull();

      // Expanding back to >=1440px restores untouched studio to pinned while respecting astro's explicit collapse.
      wideMatches = true;
      fireEvent(window, new Event("resize"));
      expect(screen.getByTestId("pinned")).toHaveTextContent("1");
      bazi.unmount();

      const astroAgain = render(<PreferencesHarness studio="astro" />);
      expect(screen.getByTestId("pinned")).toHaveTextContent("0");
      astroAgain.unmount();
    } finally {
      window.matchMedia = originalMatchMedia;
    }
  });
});
