// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DianjiMobileMoreSheet } from "../src/dianji/DianjiMobileMoreSheet";
import { useDianjiReaderPanels } from "../src/dianji/reader/useDianjiReaderPanels";
import type { DianjiUiState } from "../src/dianji/dianjiState";
import { MobileStudyDrawer } from "../src/shell/MobileStudyDrawer";
import { XuanShiMasterDetailSplit, XuanShiSplitProvider } from "../src/xuanshi/XuanShiMasterDetailSplit";
import { XuanShiMobileSubpageBar } from "../src/xuanshi/XuanShiMobileSubpageBar";

function setViewport(width: number, height: number, search = "") {
  Object.defineProperty(window, "innerWidth", { value: width, writable: true, configurable: true });
  Object.defineProperty(window, "innerHeight", { value: height, writable: true, configurable: true });
  window.history.replaceState(null, "", `/xuanshi${search}`);
  act(() => {
    window.dispatchEvent(new Event("orientationchange"));
  });
}

afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
  vi.restoreAllMocks();
});

describe("iOS 26/27 MobileStudyDrawer, DianJi More Sheet, and XuanShi Adaptive Split", () => {
  it("renders MobileStudyDrawer with unified iOS 26 glass structure, avatar, grouped utils, and borderless pills", () => {
    const onNavigate = vi.fn();
    const onSelectAppearance = vi.fn();
    const { container } = render(
      <MobileStudyDrawer
        open
        page="dianji"
        theme="paper"
        paperTone="xuan"
        onClose={vi.fn()}
        onNavigate={onNavigate}
        onOpenCommandPalette={vi.fn()}
        onSelectAppearance={onSelectAppearance}
        onOpenTools={vi.fn()}
        onOpenHelp={vi.fn()}
        account={<button type="button" className="xy-btn">登录 / 注册</button>}
      />,
    );

    expect(container.querySelector(".xy-mobile-drawer-space-pill")).not.toBeNull();
    expect(container.querySelector(".xy-mobile-drawer-theme-pill-bg")).not.toBeNull();
    expect(container.querySelector(".xy-mobile-drawer-profile-avatar")).not.toBeNull();
    expect(screen.getByRole("button", { name: "开始新问策" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "关闭侧栏" })).toBeInTheDocument();

    for (const space of ["问策", "排盘", "历典", "典籍", "玄学史", "档案"]) {
      expect(screen.getByRole("button", { name: space })).toBeInTheDocument();
    }
    expect(screen.getByRole("button", { name: "典籍" })).toHaveAttribute("aria-current", "page");

    fireEvent.click(screen.getByRole("button", { name: "切换深色主题" }));
    expect(onSelectAppearance).toHaveBeenCalledWith("dark");
  });

  it("renders DianjiMobileMoreSheet with script toggle, offline reading, and sources actions", () => {
    const onChangeScript = vi.fn();
    const onOpenOffline = vi.fn();
    const onOpenAbout = vi.fn();
    const onClose = vi.fn();

    render(
      <DianjiMobileMoreSheet
        open
        onClose={onClose}
        catalog={{
          totals: { books: 186, chapters: 1694, chars: 6620000 },
          categories: [{ name: "八字", count: 15 } as never],
          books: [],
        } as never}
        scriptDisplay="hans"
        onChangeScriptDisplay={onChangeScript}
        offlineStatus={null}
        offlineReady={false}
        offlineBusy={false}
        offlineProgress={null}
        onOpenOffline={onOpenOffline}
        onOpenAbout={onOpenAbout}
      />,
    );

    expect(screen.getByTestId("dianji-mobile-more-sheet")).toBeInTheDocument();
    expect(screen.getByText(/共收录 186 种/)).toBeInTheDocument();

    fireEvent.click(screen.getByText("离线阅读"));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onOpenOffline).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByText("来源与许可"));
    expect(onOpenAbout).toHaveBeenCalledTimes(1);
  });

  it("renders XuanShiMobileSubpageBar capsule strip and 12-subpage BottomSheet drawer", () => {
    const onSelectSubpage = vi.fn();
    const onOpenCompanion = vi.fn();

    render(
      <XuanShiMobileSubpageBar
        subpage="overview"
        readingImmersive={false}
        readingProgress={0.35}
        onSelectSubpage={onSelectSubpage}
        onOpenCompanion={onOpenCompanion}
      />,
    );

    expect(screen.getByTestId("xuanshi-mobile-capsule-strip")).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "总览" })).toHaveAttribute("aria-selected", "true");

    fireEvent.click(screen.getByRole("tab", { name: "玄学万象" }));
    expect(onSelectSubpage).toHaveBeenCalledWith("events");

    fireEvent.click(screen.getByTestId("xuanshi-mobile-all-subpages-btn"));
    expect(screen.getByTestId("xuanshi-mobile-subpage-sheet")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "玄学地图" }));
    expect(onSelectSubpage).toHaveBeenCalledWith("map");

    fireEvent.click(screen.getByTestId("xuanshi-mobile-companion-btn"));
    expect(onOpenCompanion).toHaveBeenCalledTimes(1);
  });

  it("switches XuanShiMasterDetailSplit between mobile push, dual-fold Book split, Tabletop split, and Tri-Fold/Desktop split", () => {
    setViewport(390, 844);
    const { rerender } = render(
      <XuanShiSplitProvider enabled>
        <XuanShiMasterDetailSplit hasDetail master={<div>列表区</div>} detail={<div>详情区</div>} />
      </XuanShiSplitProvider>,
    );
    expect(screen.queryByTestId("xuanshi-master-detail-split")).toBeNull();
    expect(screen.getByText("详情区")).toBeInTheDocument();

    setViewport(760, 820, "?fold_posture=book");
    rerender(
      <XuanShiSplitProvider enabled>
        <XuanShiMasterDetailSplit hasDetail master={<div>列表区</div>} detail={<div>详情区</div>} />
      </XuanShiSplitProvider>,
    );
    expect(screen.getByTestId("xuanshi-master-detail-split")).toHaveAttribute("data-split-orientation", "side-by-side");
    expect(screen.getByText("列表区")).toBeInTheDocument();
    expect(screen.getByText("详情区")).toBeInTheDocument();

    setViewport(760, 820, "?fold_posture=tabletop");
    rerender(
      <XuanShiSplitProvider enabled>
        <XuanShiMasterDetailSplit hasDetail master={<div>列表区</div>} detail={<div>详情区</div>} />
      </XuanShiSplitProvider>,
    );
    expect(screen.getByTestId("xuanshi-master-detail-split")).toHaveAttribute("data-split-orientation", "tabletop");

    setViewport(1120, 740);
    rerender(
      <XuanShiSplitProvider enabled>
        <XuanShiMasterDetailSplit hasDetail master={<div>列表区</div>} detail={<div>详情区</div>} />
      </XuanShiSplitProvider>,
    );
    expect(screen.getByTestId("xuanshi-master-detail-split")).toHaveAttribute("data-split-orientation", "side-by-side");
  });

  it("auto-yields sidebar on mid-fold split, falls back to push when stage is too narrow, and supports full-screen detail expansion", () => {
    const onDetailActiveChange = vi.fn();
    const onOpenSidebarOverlay = vi.fn();

    // 窄折叠竖屏（720px，扣除左侧 70px 图标轨后可用舞台约 626px < 680px）自动降维为全宽推入，不强行挤压双栏
    setViewport(720, 820);
    const { rerender } = render(
      <XuanShiSplitProvider enabled stageWidth={620} onDetailActiveChange={onDetailActiveChange}>
        <XuanShiMasterDetailSplit hasDetail master={<div>人物列表</div>} detail={<div>人物原文详情</div>} detailLabel="人物详情" />
      </XuanShiSplitProvider>,
    );
    expect(screen.queryByTestId("xuanshi-master-detail-split")).toBeNull();
    expect(screen.getByText("人物原文详情")).toBeInTheDocument();
    expect(onDetailActiveChange).toHaveBeenCalledWith(true);

    // 折叠屏展开态（900px，侧栏临时让位后舞台约 800px >= 680px）：显示双栏 + 浮层分馆按钮 + 一键展开全屏按钮
    setViewport(900, 820);
    rerender(
      <XuanShiSplitProvider
        enabled
        stageWidth={800}
        sidebarAutoYielded
        onOpenSidebarOverlay={onOpenSidebarOverlay}
        onDetailActiveChange={onDetailActiveChange}
      >
        <XuanShiMasterDetailSplit hasDetail master={<div>人物列表</div>} detail={<div>人物原文详情</div>} detailLabel="人物详情" />
      </XuanShiSplitProvider>,
    );
    const split = screen.getByTestId("xuanshi-master-detail-split");
    expect(split).toHaveAttribute("data-split-orientation", "side-by-side");
    expect(split).not.toHaveAttribute("data-detail-expanded");

    fireEvent.click(screen.getByTestId("xuanshi-detail-sidebar-overlay-btn"));
    expect(onOpenSidebarOverlay).toHaveBeenCalledTimes(1);

    const expandBtn = screen.getByTestId("xuanshi-detail-expand-toggle");
    fireEvent.click(expandBtn);
    expect(split).toHaveAttribute("data-detail-expanded", "true");
    expect(expandBtn).toHaveAttribute("aria-pressed", "true");

    fireEvent.click(expandBtn);
    expect(split).not.toHaveAttribute("data-detail-expanded");
  });

  it("governs DianJi reader panels across foldable, book, tri-fold, and narrow desktop widths", () => {
    const baseState = { tocOpen: true, toolsOpen: false, inspectorTab: "entities" } as unknown as DianjiUiState;
    const onPatch = vi.fn();
    const setFocusMode = vi.fn();

    // 折叠屏展开态 880×900：目录与研读辅助均走不挤占正文的浮层抽屉，且互斥
    setViewport(880, 900);
    const { result, rerender } = renderHook(
      ({ st }) => useDianjiReaderPanels(st, onPatch, setFocusMode),
      { initialProps: { st: baseState } },
    );
    expect(result.current.useOverlayToolsRail).toBe(true);
    expect(result.current.useOverlayTocRail).toBe(true);
    act(() => result.current.setTocVisible(true));
    expect(result.current.tocVisible).toBe(true);
    act(() => result.current.openInspectorTab("notes"));
    expect(result.current.toolsVisible).toBe(true);
    expect(result.current.tocVisible).toBe(false);
    expect(onPatch).toHaveBeenCalledWith({ inspectorTab: "notes" });

    // 书本态 760×820?fold_posture=book：目录可稳住左屏，辅助栏强制浮层不挤压正文
    setViewport(760, 820, "?fold_posture=book");
    rerender({ st: baseState });
    expect(result.current.useOverlayToolsRail).toBe(true);
    expect(result.current.useOverlayTocRail).toBe(false);

    // 三折叠 Mate XT 1120×740：目录常驻，辅助栏走液态玻璃浮层抽屉
    setViewport(1120, 740);
    rerender({ st: baseState });
    expect(result.current.useOverlayToolsRail).toBe(true);
    expect(result.current.useOverlayTocRail).toBe(false);

    // 较窄桌面 1320×900：左右常驻栏互斥，展开辅助栏时自动收起目录栏保正文行宽
    onPatch.mockClear();
    setViewport(1320, 900);
    rerender({ st: baseState });
    expect(result.current.useOverlayToolsRail).toBe(false);
    expect(result.current.useOverlayTocRail).toBe(false);
    act(() => result.current.openInspectorTab("entities"));
    expect(onPatch).toHaveBeenCalledWith({ inspectorTab: "entities", toolsOpen: true, tocOpen: false });

    // 宽桌面 1440×900：左右栏允许并存
    onPatch.mockClear();
    setViewport(1440, 900);
    rerender({ st: baseState });
    act(() => result.current.openInspectorTab("book"));
    expect(onPatch).toHaveBeenCalledWith({ inspectorTab: "book", toolsOpen: true });
  });

  it("locks foldable & desktop XuanShi split-view and DianJi reader scroll chains without outer scrollbar leaks", () => {
    const readCss = (rel: string) => readFileSync(resolve(process.cwd(), rel), "utf8");
    const foldShellCss = readCss("src/styles/v2/ios27-foldables-shell.css");
    const xuanshiCss = readCss("src/styles/modules/xuanshi/xuanshi.css");
    const splitCss = readCss("src/xuanshi/xuanshi-split-detail.css");
    const adaptiveCss = readCss("src/xuanshi/xuanshi-ios27-adaptive.css");
    const dianjiAdaptiveCss = readCss("src/dianji/dianji-ios27-adaptive.css");
    const mobileStackCss = readCss("src/components/motion/mobile-stack-drilldown.css");

    // 折叠屏 is-fold-rail 锁住玄学史与典籍阅读器的外层滚动，避免出现第三条滚动条
    expect(foldShellCss).toContain(".xy-xuanshi-transition");
    expect(foldShellCss).toContain(".xy-dianji-root--reader");

    // 折叠屏 is-fold-rail 下典籍阅读器正文舞台保持满高 flex 独立垂直滚动，不被 <=1023px 手机流覆盖
    expect(dianjiAdaptiveCss).toContain(".xy-shell-spatial.is-fold-rail .xy-dianji-reader-stage");
    expect(dianjiAdaptiveCss).toMatch(/\.xy-shell-spatial\.is-fold-rail\s+\.xy-dianji-reader-stage\s*\{[^}]*overflow-y:\s*auto/);

    // 手机全屏详情推入时隐藏底层文档滚动槽，避免右侧出现并排双滚动条
    expect(mobileStackCss).toMatch(/:root\[data-mobile-stack-open="true"\]\s*\{[^}]*scrollbar-width:\s*none/);

    // 玄学史嵌入态使用严格 flex 满高传递，同时保留非分栏页在 .xuanshi-stage 内的独立垂直滚动
    expect(foldShellCss).toContain(".xuanshi-stage:not(:has(.xy-xs-split-layout))");
    expect(xuanshiCss).not.toMatch(/\.xy-main\s*>\s*\.xy-xuanshi-transition\s*\{[^}]*overflow-auto/);

    // 分栏舞台整链严格按 flex 100% 分配高度，彻底移除脆弱的 calc(100dvh - 44/56/76px)
    expect(splitCss).toContain(".xuanshi-app .xuanshi-stage:has(.xy-xs-split-layout)");
    expect(splitCss).toContain(".xuanshi-stage-motion:has(.xy-xs-split-layout) > .xy-motion-dir-pane");
    expect(splitCss).toContain("scrollbar-color: var(--xy-xs-sb-thumb) var(--xy-xs-sb-track)");
    expect(splitCss).not.toMatch(/height:\s*calc\(100dvh\s*-\s*(44|56|76)px\)/);
    expect(adaptiveCss).not.toMatch(/height:\s*calc\(100dvh\s*-\s*(44|56|76)px\)/);
  });
});
