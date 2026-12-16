import { describe, expect, it, vi, afterEach } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { AppShell } from "../src/shell/AppShell";
import { PrecisionTopRail } from "../src/shell/PrecisionTopRail";
import {
  getShellScrollContainer,
  getShellScrollTop,
  scrollShellTo,
  setShellScrollTop,
  subscribeShellScroll,
} from "../src/shell/shellScroll";
import { TopBarActions, type TopBarActionsProps } from "../src/shell/TopBarActions";

function makeTopbar(overrides: Partial<TopBarActionsProps> = {}): TopBarActionsProps {
  return {
    kindLabel: "八字",
    isDesktop: false,
    isDark: false,
    paperTone: "xuan",
    onToggleTheme: vi.fn(),
    onPaperToneChange: vi.fn(),
    onNewChart: vi.fn(),
    onRecalculate: vi.fn(),
    onSaveChart: vi.fn(),
    onOpenChartList: vi.fn(),
    onOpenHelp: vi.fn(),
    onOpenSettings: vi.fn(),
    onOpenMembership: vi.fn(),
    onOpenAbout: vi.fn(),
    onExportCopy: vi.fn(),
    onExportFormat: vi.fn(),
    canSave: true,
    canRecalculate: true,
    shareUrl: "https://xuanyu.local/",
    signedIn: false,
    onOpenProfile: vi.fn(),
    onSignIn: vi.fn(),
    onSignOut: vi.fn(),
    ...overrides,
  };
}

/** 平板/手机档（<1024px）统一使用 shellCompact 断点。 */
function stubCompact() {
  vi.stubGlobal("matchMedia", (query: string) => ({
    media: query,
    matches: query === "(max-width: 1023px)",
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
}

describe("768px–1023px 平板与手机单顶栏边界", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("一级根页只保留 AppShell 的品牌栏，不叠加桌面动作条", () => {
    stubCompact();
    const view = render(
      <AppShell
        page="home"
        onNavigate={vi.fn()}
        onMore={vi.fn()}
        moreOpen={false}
        onCloseMore={vi.fn()}
        showFooter={false}
        header={<TopBarActions {...makeTopbar({ isRootStack: true })} />}
      >
        <div>home</div>
      </AppShell>,
    );
    expect(view.container.querySelector(".xy-mobile-bar")).toBeInTheDocument();
    expect(view.container.querySelector(".xy-topbar-actions")).toBeNull();
    expect(view.container.querySelector(".xy-mobile-topbar")).toBeNull();
    expect(view.container.querySelector(".xy-tabbar")).toBeNull();
    expect(screen.getByRole("button", { name: "打开导航侧栏" })).toBeInTheDocument();
  });

  it("二级推栈页只保留单行沉浸顶栏并隐藏根底栏", () => {
    stubCompact();
    const view = render(
      <AppShell
        page="chart"
        hideBottomBar
        showMobileBar={false}
        onNavigate={vi.fn()}
        onMore={vi.fn()}
        moreOpen={false}
        onCloseMore={vi.fn()}
        showFooter={false}
        header={<TopBarActions {...makeTopbar({ onMobileBack: vi.fn(), onOpenPicker: vi.fn() })} />}
      >
        <div>chart</div>
      </AppShell>,
    );
    expect(view.container.querySelector(".xy-mobile-topbar")).toBeInTheDocument();
    expect(view.container.querySelector(".xy-topbar-actions")).toBeNull();
    expect(view.container.querySelector(".xy-mobile-bar")).toBeNull();
    expect(view.container.querySelector(".xy-tabbar")).toBeNull();
    expect(screen.getByRole("button", { name: "返回" })).toBeInTheDocument();
  });

  it("手机根栏标出当前栏目，跳到正文时保留当前路由", () => {
    stubCompact();
    const originalHash = location.hash;
    history.replaceState(null, "", "#lidian");
    try {
      render(
        <AppShell page="lidian" onNavigate={vi.fn()} onMore={vi.fn()}
          moreOpen={false} onCloseMore={vi.fn()} showFooter={false}>
          <h1>节气通书</h1>
        </AppShell>,
      );
      expect(within(screen.getByRole("banner")).getByText("历典")).toBeVisible();
      fireEvent.click(screen.getByRole("link", { name: "跳到主要内容" }));
      expect(screen.getByRole("main")).toHaveFocus();
      expect(location.hash).toBe("#lidian");
    } finally {
      history.replaceState(null, "", originalHash || location.pathname);
    }
  });

  it("档案一级根页同样渲染统一移动顶栏并显示档案标题", () => {
    stubCompact();
    render(
      <AppShell
        page="profile"
        onNavigate={vi.fn()}
        onMore={vi.fn()}
        moreOpen={false}
        onCloseMore={vi.fn()}
        showFooter={false}
      >
        <div>profile</div>
      </AppShell>,
    );
    expect(within(screen.getByRole("banner")).getByText("档案")).toBeVisible();
  });

  it("1024px 以上仍走桌面动作条，不出现移动沉浸顶栏", () => {
    vi.stubGlobal("matchMedia", () => ({
      media: "",
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    const view = render(<TopBarActions {...makeTopbar({ isDesktop: true })} />);
    expect(view.container.querySelector(".xy-topbar-actions")).toBeInTheDocument();
    expect(view.container.querySelector(".xy-mobile-topbar")).toBeNull();
  });
});

describe("推栈页自带退路", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("天文馆作为推栈页仍渲染返回按钮（根底栏已收起，返回是唯一出口）", () => {
    stubCompact();
    const view = render(
      <AppShell
        page="planetarium"
        hideBottomBar
        showMobileBar={false}
        onNavigate={vi.fn()}
        onMore={vi.fn()}
        moreOpen={false}
        onCloseMore={vi.fn()}
        showFooter={false}
        header={<TopBarActions {...makeTopbar({ onMobileBack: vi.fn(), mobileBackLabel: "返回历典" })} />}
      >
        <div>planetarium</div>
      </AppShell>,
    );
    expect(view.container.querySelector(".xy-mobile-topbar")).toBeInTheDocument();
    expect(view.container.querySelector(".xy-tabbar")).toBeNull();
    expect(screen.getByRole("button", { name: "返回历典" })).toBeInTheDocument();
  });

  it("桌面顶栏在历典子路由显示二级指示，在非历典页保持纯历典标签", () => {
    const view = render(<PrecisionTopRail page="verify" onNavigate={vi.fn()} />);
    const nav = screen.getByRole("navigation", { name: "主导航" });
    const lidianBtn = within(nav).getByRole("button", { name: /历典/ });
    expect(lidianBtn).toHaveAttribute("aria-current", "page");
    expect(lidianBtn).toHaveTextContent("· 验证");

    view.rerender(<PrecisionTopRail page="home" onNavigate={vi.fn()} />);
    const plainLidianBtn = within(nav).getByRole("button", { name: "历典" });
    expect(plainLidianBtn).not.toHaveAttribute("aria-current");
    expect(plainLidianBtn).not.toHaveTextContent("验证");
  });

  it("桌面顶栏通过内层网格包裹三区，避免容器查询自查询失效", () => {
    const view = render(<PrecisionTopRail page="techniques" onNavigate={vi.fn()} />);
    const header = view.container.querySelector("header.xy-precision-rail");
    const inner = header?.querySelector(":scope > .xy-rail-inner");
    expect(inner).toBeInTheDocument();
    expect(inner?.querySelector(":scope > .xy-rail-left")).toBeInTheDocument();
    expect(inner?.querySelector(":scope > .xy-rail-center")).toBeInTheDocument();
    expect(inner?.querySelector(":scope > .xy-rail-right")).toBeInTheDocument();
  });

  it("桌面内部滚动容器就绪时，shellScroll 读写与监听均作用于 .xy-shell-main，并在切至锁定页时清零残留偏移", () => {
    const view = render(
      <div className="xy-shell-spatial">
        <div className="xy-shell-main" style={{ overflowY: "auto" }} />
      </div>,
    );
    const shellMain = view.container.querySelector<HTMLElement>(".xy-shell-main")!;
    const scrollToSpy = vi.fn(({ top }: ScrollToOptions) => {
      if (typeof top === "number") shellMain.scrollTop = top;
    });
    shellMain.scrollTo = scrollToSpy as unknown as HTMLElement["scrollTo"];

    expect(getShellScrollContainer()).toBe(shellMain);
    setShellScrollTop(320);
    expect(getShellScrollTop()).toBe(320);

    const onScroll = vi.fn();
    const unsubscribe = subscribeShellScroll(onScroll, { passive: true });
    fireEvent.scroll(shellMain);
    expect(onScroll).toHaveBeenCalledTimes(1);
    unsubscribe();

    scrollShellTo({ top: 120, behavior: "instant" });
    expect(scrollToSpy).toHaveBeenCalledWith({ top: 120, behavior: "instant" });
    expect(getShellScrollTop()).toBe(120);

    // Switching to an overflow-hidden workspace (e.g. 问策) must clear stale scrollTop.
    shellMain.style.overflowY = "hidden";
    expect(getShellScrollContainer()).toBeNull();
    setShellScrollTop(0);
    expect(shellMain.scrollTop).toBe(0);
  });
});
