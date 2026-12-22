import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  buildTechniqueTrailKey,
  clearRecentTechniques,
  computeWorkbenchHistoryMeta,
  readCurrentOriginPage,
  recordRecentTechnique,
  resolvePushStackBackAction,
  shouldReplacePeerHistory,
} from "../src/routes/workbenchNavigationHistory";
import { MobileBackButton } from "../src/shell/MobileBackButton";
import { TopBarActions } from "../src/shell/TopBarActions";
import type { Route } from "../src/routes/appRoute";

function stubCompactViewport() {
  vi.stubGlobal("matchMedia", (query: string) => ({
    media: query,
    matches: query.includes("max-width: 1023px") || query.includes("max-width: 767px"),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: () => true,
  }));
}

beforeEach(() => {
  clearRecentTechniques();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("workbenchNavigationHistory flat-sibling policy", () => {
  it("replaces peer technique switches while preserving origin root page", () => {
    const fromTechniques: Route = { page: "techniques", step: "input" };
    const bazi: Route = { page: "chart", step: "result", menu: "bazi" };
    const ziwei: Route = { page: "chart", step: "result", menu: "ziwei" };
    const astro: Route = { page: "chart", step: "result", menu: "astrochart" };
    const direction: Route = { page: "chart", step: "result", mode: "direction", menu: "direction" };

    const enterReplace = shouldReplacePeerHistory(fromTechniques, bazi, false);
    expect(enterReplace).toBe(false);
    const meta1 = computeWorkbenchHistoryMeta(fromTechniques, bazi, null, enterReplace);
    expect(meta1).toEqual({ xuanyuCanBack: true, xuanyuOriginPage: "techniques", xuanyuChartDepth: 0 });

    for (const [prev, next] of [
      [bazi, ziwei],
      [ziwei, astro],
      [astro, direction],
    ] as const) {
      expect(shouldReplacePeerHistory(prev, next, false)).toBe(true);
      const nextMeta = computeWorkbenchHistoryMeta(prev, next, meta1, true);
      expect(nextMeta).toEqual({ xuanyuCanBack: true, xuanyuOriginPage: "techniques", xuanyuChartDepth: 0 });
    }

    expect(resolvePushStackBackAction(direction, meta1, 3, "techniques")).toEqual({
      type: "history-back",
    });
  });

  it("remembers home or profile as origin when entering chart from those root pages", () => {
    const fromHome: Route = { page: "home", step: "input" };
    const astro: Route = { page: "chart", step: "result", menu: "astrochart" };
    const meta = computeWorkbenchHistoryMeta(fromHome, astro, null, false);
    expect(meta.xuanyuOriginPage).toBe("home");
    expect(readCurrentOriginPage("chart", meta)).toBe("home");

    const fromHistory: Route = { page: "profile", step: "input", tab: "charts" };
    const bazi: Route = { page: "chart", step: "result", menu: "bazi" };
    const metaProfile = computeWorkbenchHistoryMeta(fromHistory, bazi, null, false);
    expect(metaProfile.xuanyuOriginPage).toBe("profile");
  });

  it("keeps 1-step back for edit-input substep and skips stale result after submitting", () => {
    const astroResult: Route = { page: "chart", step: "result", menu: "astrochart" };
    const astroInput: Route = { page: "chart", step: "input", menu: "astrochart", inputKind: "astrology" };
    const astroResultV2: Route = { page: "chart", step: "result", menu: "astrochart", viewId: "v2" };
    const baseMeta = { xuanyuCanBack: true, xuanyuOriginPage: "home" as const, xuanyuChartDepth: 0 };

    // Entering edit input pushes 1 substep
    const inputReplace = shouldReplacePeerHistory(astroResult, astroInput, false);
    expect(inputReplace).toBe(false);
    const inputMeta = computeWorkbenchHistoryMeta(astroResult, astroInput, baseMeta, inputReplace);
    expect(inputMeta).toEqual({ xuanyuCanBack: true, xuanyuOriginPage: "home", xuanyuChartDepth: 1 });

    // Canceling edit input steps back to chart result
    expect(resolvePushStackBackAction(astroInput, inputMeta, 4, "techniques")).toEqual({
      type: "history-back",
    });

    // Submitting edit input replaces the input entry while keeping depth=1
    const submitReplace = shouldReplacePeerHistory(astroInput, astroResultV2, false);
    expect(submitReplace).toBe(true);
    const submittedMeta = computeWorkbenchHistoryMeta(astroInput, astroResultV2, inputMeta, submitReplace);
    expect(submittedMeta).toEqual({ xuanyuCanBack: true, xuanyuOriginPage: "home", xuanyuChartDepth: 1 });

    // Backing out from submitted result jumps straight over v1 to origin root
    expect(resolvePushStackBackAction(astroResultV2, submittedMeta, 4, "techniques")).toEqual({
      type: "history-go",
      delta: -2,
    });
  });

  it("replaces sibling lidian subpages and preserves modals as pushes", () => {
    const dianji: Route = { page: "lidian", step: "input", subtab: "astrodata" };
    const xuanshi: Route = { page: "lidian", step: "input", subtab: "verify" };
    expect(shouldReplacePeerHistory(dianji, xuanshi, false)).toBe(true);

    const chart: Route = { page: "chart", step: "result", menu: "bazi" };
    const saveModal: Route = { page: "chart", step: "result", menu: "bazi", modal: "save" };
    expect(shouldReplacePeerHistory(chart, saveModal, false)).toBe(false);
  });

  it("falls back to target root page when deep-linked without in-app history", () => {
    const deepChart: Route = { page: "chart", step: "result", menu: "bazi" };
    expect(resolvePushStackBackAction(deepChart, null, 1, "techniques")).toEqual({
      type: "fallback",
      page: "techniques",
    });
  });
});

describe("MobileBackButton long-press history menu & TopBarMobileToolbox primary dock", () => {
  it("handles short tap as direct back and long-press as iOS-style root + recent menu", () => {
    vi.useFakeTimers();
    const onBack = vi.fn();
    const onNavigateSection = vi.fn();
    const onJumpRecentTechnique = vi.fn();

    recordRecentTechnique({
      key: buildTechniqueTrailKey({ kind: "bazi", menu: "bazi" }),
      label: "四柱八字",
      kind: "bazi",
      menu: "bazi",
    });
    recordRecentTechnique({
      key: buildTechniqueTrailKey({ kind: "ziwei", menu: "ziwei" }),
      label: "紫微斗数",
      kind: "ziwei",
      menu: "ziwei",
    });
    const currentKey = buildTechniqueTrailKey({ kind: "astrology", menu: "astrochart" });
    recordRecentTechnique({
      key: currentKey,
      label: "西洋占星",
      kind: "astrology",
      menu: "astrochart",
    });

    render(
      <MobileBackButton
        label="返回"
        originPage="home"
        currentTechniqueKey={currentKey}
        onBack={onBack}
        onNavigateSection={onNavigateSection}
        onJumpRecentTechnique={onJumpRecentTechnique}
      />,
    );

    const backBtn = screen.getByRole("button", { name: "返回" });

    // Short click triggers immediate back
    fireEvent.click(backBtn);
    expect(onBack).toHaveBeenCalledTimes(1);

    // Long press opens menu and suppresses click
    fireEvent.pointerDown(backBtn, { button: 0, clientX: 20, clientY: 20, pointerType: "touch" });
    act(() => {
      vi.advanceTimersByTime(420);
    });
    fireEvent.pointerUp(backBtn);
    fireEvent.click(backBtn);
    expect(onBack).toHaveBeenCalledTimes(1);

    expect(screen.getByRole("menu", { name: "快速返回与最近浏览" })).toBeInTheDocument();
    expect(screen.getByText("来源 · 问策")).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "排盘" })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "紫微斗数" })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "四柱八字" })).toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: "西洋占星" })).toBeNull();

    // Clicking a recent technique jumps directly and closes menu
    fireEvent.click(screen.getByRole("menuitem", { name: "紫微斗数" }));
    expect(onJumpRecentTechnique).toHaveBeenCalledWith(expect.objectContaining({ menu: "ziwei", label: "紫微斗数" }));
    expect(screen.queryByRole("menu", { name: "快速返回与最近浏览" })).toBeNull();

    // Right-click opens menu and tapping another primary section navigates directly
    fireEvent.contextMenu(backBtn);
    expect(screen.getByRole("menu", { name: "快速返回与最近浏览" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("menuitem", { name: "历典" }));
    expect(onNavigateSection).toHaveBeenCalledWith("lidian");
  });

  it("renders 5-section quick dock inside the mobile toolbox and navigates cleanly", () => {
    stubCompactViewport();
    const onNavigateSection = vi.fn();
    const onMobileBack = vi.fn();

    render(
      <TopBarActions
        kindLabel="占星星盘"
        mobilePageLabel="占星星盘"
        mobileOriginPage="techniques"
        onMobileBack={onMobileBack}
        onNavigateSection={onNavigateSection}
        onOpenPicker={vi.fn()}
        isDesktop={false}
        isDark={true}
        paperTone="xuan"
        onToggleTheme={vi.fn()}
        onPaperToneChange={vi.fn()}
        onNewChart={vi.fn()}
        onRecalculate={vi.fn()}
        onSaveChart={vi.fn()}
        onOpenChartList={vi.fn()}
        onOpenHelp={vi.fn()}
        onOpenSettings={vi.fn()}
        onOpenMembership={vi.fn()}
        onOpenAbout={vi.fn()}
        onExportCopy={vi.fn()}
        onExportFormat={vi.fn()}
        canSave={true}
        canRecalculate={true}
        shareUrl="https://xuanyu.app/app/"
        signedIn={false}
        onOpenProfile={vi.fn()}
        onSignIn={vi.fn()}
        onSignOut={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "页面操作" }));
    const dock = screen.getByRole("group", { name: "返回主板块" });
    expect(dock).toBeInTheDocument();

    // Origin section pill ("排盘") pops cleanly via onMobileBack
    fireEvent.click(screen.getByRole("button", { name: "排盘" }));
    expect(onMobileBack).toHaveBeenCalledTimes(1);

    // Reopen and jump directly to a different section ("问策")
    fireEvent.click(screen.getByRole("button", { name: "页面操作" }));
    fireEvent.click(screen.getByRole("button", { name: "问策" }));
    expect(onNavigateSection).toHaveBeenCalledWith("home");
  });
});
