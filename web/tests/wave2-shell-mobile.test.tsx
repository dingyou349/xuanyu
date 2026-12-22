import fs from "node:fs";
import path from "node:path";
import { useRef, useState } from "react";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useVisualViewportOffset } from "../src/mobile/useVisualViewportOffset";
import { useSwipePager } from "../src/mobile/useSwipePager";
import { useScrollDockTuck } from "../src/mobile/useScrollDockTuck";
import { useEdgeBackSwipe } from "../src/hooks/useEdgeBackSwipe";
import { AppShell } from "../src/shell/AppShell";
import { PrecisionTopRail } from "../src/shell/PrecisionTopRail";
import { MoreSheet } from "../src/shell/MoreSheet";
import { TopBarActions, type TopBarActionsProps } from "../src/shell/TopBarActions";
import { LingShuCommandPalette } from "../src/shell/LingShuCommandPalette";

const webSrc = path.resolve(import.meta.dirname, "../src");

class MockVisualViewport extends EventTarget {
  width: number;
  height: number;
  offsetTop: number;
  offsetLeft = 0;
  pageLeft = 0;
  pageTop = 0;
  scale = 1;

  constructor(width: number, height: number, offsetTop: number) {
    super();
    this.width = width;
    this.height = height;
    this.offsetTop = offsetTop;
  }
}

function makeTopBarProps(overrides: Partial<TopBarActionsProps> = {}): TopBarActionsProps {
  return {
    kindLabel: "四柱八字",
    isDesktop: true,
    isDark: true,
    paperTone: "xuan",
    onToggleTheme: vi.fn(),
    onPaperToneChange: vi.fn(),
    onSelectAppearance: vi.fn(),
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
    shareUrl: "",
    signedIn: true,
    displayName: "玄友",
    onOpenProfile: vi.fn(),
    onSignIn: vi.fn(),
    onSignOut: vi.fn(),
    ...overrides,
  };
}

function stubCompactMatchMedia(reducedMotion = false) {
  vi.stubGlobal("matchMedia", (query: string) => ({
    media: query,
    matches:
      query === "(max-width: 1023px)" ||
      query === "(max-width: 767px)" ||
      (reducedMotion && query.includes("prefers-reduced-motion")),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: () => true,
  }));
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.documentElement.style.removeProperty("--xy-kb-inset");
  document.documentElement.style.removeProperty("--drawer-keyboard-inset");
  document.documentElement.style.removeProperty("--xy-overlay-inset-bottom");
  document.documentElement.removeAttribute("data-mobile-keyboard");
});

describe("Wave 2: useVisualViewportOffset", () => {
  function ViewportHarness({ enabled }: { enabled: boolean }) {
    const open = useVisualViewportOffset(enabled);
    return <div data-testid="kb-state">{open ? "open" : "closed"}</div>;
  }

  it("subtracts vv.offsetTop and writes unified inset variables without floating gaps", () => {
    vi.stubGlobal("innerHeight", 844);
    const vv = new MockVisualViewport(390, 500, 128);
    vi.stubGlobal("visualViewport", vv);

    render(<ViewportHarness enabled />);

    expect(screen.getByTestId("kb-state")).toHaveTextContent("open");
    // 844 - 500 - 128 = 216px
    expect(document.documentElement.style.getPropertyValue("--xy-kb-inset")).toBe("216px");
    expect(document.documentElement.style.getPropertyValue("--drawer-keyboard-inset")).toBe("216px");
    expect(document.documentElement.style.getPropertyValue("--xy-overlay-inset-bottom")).toBe("216px");
    expect(document.documentElement.getAttribute("data-mobile-keyboard")).toBe("open");

    // Heavy iOS pan: viewportShrink=344 >= 120 stays open, bottomInset=84px
    act(() => {
      vv.offsetTop = 260;
      vv.dispatchEvent(new Event("scroll"));
    });
    expect(screen.getByTestId("kb-state")).toHaveTextContent("open");
    expect(document.documentElement.style.getPropertyValue("--xy-kb-inset")).toBe("84px");
    expect(document.documentElement.style.getPropertyValue("--drawer-keyboard-inset")).toBe("84px");
    expect(document.documentElement.style.getPropertyValue("--xy-overlay-inset-bottom")).toBe("84px");

    // Keyboard dismisses -> resets all unified vars to 0px
    act(() => {
      vv.height = 844;
      vv.offsetTop = 0;
      vv.dispatchEvent(new Event("resize"));
    });
    expect(screen.getByTestId("kb-state")).toHaveTextContent("closed");
    expect(document.documentElement.style.getPropertyValue("--xy-kb-inset")).toBe("0px");
    expect(document.documentElement.style.getPropertyValue("--drawer-keyboard-inset")).toBe("0px");
    expect(document.documentElement.style.getPropertyValue("--xy-overlay-inset-bottom")).toBe("0px");
    expect(document.documentElement.hasAttribute("data-mobile-keyboard")).toBe(false);
  });
});

describe("Wave 2: useSwipePager", () => {
  function PagerHarness({ onSelect }: { onSelect: (idx: number) => void }) {
    const ref = useRef<HTMLDivElement>(null);
    const [idx, setIdx] = useState(0);
    const { dragging, dragOffsetPx } = useSwipePager(ref, {
      enabled: true,
      pageCount: 2,
      activeIndex: idx,
      onSelectIndex: (next) => {
        setIdx(next);
        onSelect(next);
      },
    });
    return (
      <div
        ref={ref}
        data-testid="pager"
        data-dragging={dragging ? "true" : "false"}
        data-offset={String(Math.round(dragOffsetPx))}
        data-index={String(idx)}
      />
    );
  }

  it("uses rolling 100ms velocity so slow drags do not falsely flick and mid-drag reversals cancel cleanly", () => {
    let now = 1000;
    vi.spyOn(performance, "now").mockImplementation(() => now);
    const onSelect = vi.fn();
    render(<PagerHarness onSelect={onSelect} />);
    const pager = screen.getByTestId("pager");
    Object.defineProperty(pager, "clientWidth", { value: 390, configurable: true });

    // 1. Slow drag: -60px over 600ms (~ -0.10 px/ms, below 0.26 * 390 = 101.4px and below 0.32 px/ms)
    fireEvent.touchStart(pager, { touches: [{ clientX: 260, clientY: 200 }] });
    for (let step = 1; step <= 6; step++) {
      now += 100;
      fireEvent.touchMove(pager, { touches: [{ clientX: 260 - step * 10, clientY: 200 }] });
    }
    fireEvent.touchEnd(pager);
    expect(onSelect).not.toHaveBeenCalled();

    // 2. Mid-drag reversal: drag left -130px (past threshold), then rapidly reverse right (+45px in 50ms -> +0.90 px/ms)
    now = 3000;
    fireEvent.touchStart(pager, { touches: [{ clientX: 300, clientY: 200 }] });
    now = 3060;
    fireEvent.touchMove(pager, { touches: [{ clientX: 170, clientY: 200 }] });
    now = 3110;
    fireEvent.touchMove(pager, { touches: [{ clientX: 215, clientY: 200 }] });
    fireEvent.touchEnd(pager);
    expect(onSelect).not.toHaveBeenCalled();

    // 3. Fast intentional flick left: -56px in 60ms (~ -0.93 px/ms)
    now = 5000;
    fireEvent.touchStart(pager, { touches: [{ clientX: 260, clientY: 200 }] });
    now = 5020;
    fireEvent.touchMove(pager, { touches: [{ clientX: 240, clientY: 200 }] });
    now = 5060;
    fireEvent.touchMove(pager, { touches: [{ clientX: 204, clientY: 200 }] });
    fireEvent.touchEnd(pager);
    expect(onSelect).toHaveBeenCalledWith(1);
  });

  it("keeps horizontal swipe navigation enabled under prefers-reduced-motion without drag animation", () => {
    stubCompactMatchMedia(true);
    let now = 1000;
    vi.spyOn(performance, "now").mockImplementation(() => now);
    const onSelect = vi.fn();
    render(<PagerHarness onSelect={onSelect} />);
    const pager = screen.getByTestId("pager");
    Object.defineProperty(pager, "clientWidth", { value: 390, configurable: true });

    fireEvent.touchStart(pager, { touches: [{ clientX: 280, clientY: 200 }] });
    now = 1040;
    fireEvent.touchMove(pager, { touches: [{ clientX: 140, clientY: 200 }] });
    // No continuous drag offset under reduced motion
    expect(pager).toHaveAttribute("data-dragging", "false");
    expect(pager).toHaveAttribute("data-offset", "0");

    fireEvent.touchEnd(pager);
    // Still commits page switch cleanly!
    expect(onSelect).toHaveBeenCalledWith(1);
    expect(pager).toHaveAttribute("data-index", "1");
  });
});

describe("Wave 2: useScrollDockTuck", () => {
  function TuckHarness({ resetKey = "home" }: { resetKey?: string }) {
    const tucked = useScrollDockTuck(true, resetKey);
    return (
      <div>
        <div data-testid="tuck-state">{tucked ? "tucked" : "shown"}</div>
        <div data-testid="page-scroller" />
        <div role="dialog">
          <div data-testid="dialog-scroller" />
        </div>
        <div data-slot="drawer-popup">
          <div data-testid="drawer-scroller" />
        </div>
        <div data-slot="dialog-popup">
          <div data-testid="popup-scroller" />
        </div>
        <textarea data-testid="textarea-scroller" />
      </div>
    );
  }

  function makeScrollable(el: HTMLElement, initialTop: number) {
    Object.defineProperty(el, "scrollHeight", { value: 1200, configurable: true });
    Object.defineProperty(el, "clientHeight", { value: 500, configurable: true });
    Object.defineProperty(el, "scrollTop", { value: initialTop, writable: true, configurable: true });
  }

  it("initializes prevTop lazily so first scroll-up from 300 to 290 does NOT tuck the dock", () => {
    render(<TuckHarness />);
    const scroller = screen.getByTestId("page-scroller");
    makeScrollable(scroller, 300);

    // First scroll event is upward: 300 -> 290 -> 270
    scroller.scrollTop = 290;
    fireEvent.scroll(scroller);
    expect(screen.getByTestId("tuck-state")).toHaveTextContent("shown");

    scroller.scrollTop = 270;
    fireEvent.scroll(scroller);
    expect(screen.getByTestId("tuck-state")).toHaveTextContent("shown");

    // Now scrolling down >= 20px past 48px DOES tuck
    scroller.scrollTop = 305;
    fireEvent.scroll(scroller);
    expect(screen.getByTestId("tuck-state")).toHaveTextContent("tucked");

    // Scrolling up >= 14px untucks cleanly
    scroller.scrollTop = 285;
    fireEvent.scroll(scroller);
    expect(screen.getByTestId("tuck-state")).toHaveTextContent("shown");
  });

  it("ignores scroll events originating inside dialogs, drawers, dialog-popups, and textareas", () => {
    render(<TuckHarness />);
    for (const id of ["dialog-scroller", "drawer-scroller", "popup-scroller", "textarea-scroller"]) {
      const el = screen.getByTestId(id);
      makeScrollable(el, 100);
      fireEvent.scroll(el);
      el.scrollTop = 260;
      fireEvent.scroll(el);
      expect(screen.getByTestId("tuck-state")).toHaveTextContent("shown");
    }
  });
});

describe("Wave 2: Edge Back Swipe & AppShell Ghost Tab Stops", () => {
  it("slides .xy-shell-main (header + main together) and prevents vertical scroll on horizontal lock", () => {
    stubCompactMatchMedia(false);
    const onEdgeBack = vi.fn();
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
        onEdgeBack={onEdgeBack}
        header={<div data-testid="mock-topbar">TopBar</div>}
      >
        <div>Body</div>
      </AppShell>,
    );

    const shellMain = view.container.querySelector<HTMLElement>(".xy-shell-main")!;
    const main = screen.getByRole("main");
    vi.spyOn(shellMain, "getBoundingClientRect").mockReturnValue({
      x: 0, y: 0, left: 0, top: 0, right: 390, bottom: 844, width: 390, height: 844, toJSON: () => ({}),
    } as DOMRect);

    fireEvent.touchStart(main, { touches: [{ clientX: 12, clientY: 200 }] });
    const moveEvent = new Event("touchmove", { bubbles: true, cancelable: true });
    Object.defineProperty(moveEvent, "touches", { value: [{ clientX: 108, clientY: 202 }] });
    main.dispatchEvent(moveEvent);

    // Header + main wrapper slides coherently (not main alone), and vertical scroll is prevented
    expect(shellMain.getAttribute("data-edge-swiping")).toBe("true");
    expect(shellMain.style.transform).toContain("translate3d(96px");
    expect(main.style.transform).toBe("");
    expect(moveEvent.defaultPrevented).toBe(true);

    fireEvent.touchEnd(main);
    expect(onEdgeBack).toHaveBeenCalledTimes(1);
  });

  it("removes invisible ghost Tab stops from global keyboard Tab order", () => {
    stubCompactMatchMedia(false);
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
        account={<button type="button">登录 / 注册</button>}
      >
        <div>Content</div>
      </AppShell>,
    );

    // Unused 排盘 sr-only alias is completely removed
    expect(view.container.querySelectorAll('button.xy-sr-only[aria-label="排盘"]')).toHaveLength(0);

    // No sr-only button anywhere in AppShell participates in keyboard Tab order
    const srOnlyButtons = view.container.querySelectorAll<HTMLButtonElement>(
      "button.xy-sr-only, .xy-sr-only button",
    );
    for (const btn of srOnlyButtons) {
      expect(btn.tabIndex).toBe(-1);
    }
  });
});

describe("Wave 2: TopBarActions Hygiene & Theme Order Unification", () => {
  it("TopBarActions never exposes raw userId or https://xuanyu.local/ fallback, and keeps 44px mobile buttons", () => {
    stubCompactMatchMedia(false);
    render(
      <TopBarActions
        {...makeTopBarProps({
          isDesktop: false,
          shareUrl: "",
          workbench: {
            label: "四柱八字",
            profileName: "张三",
            provenance: { origin: "cloud", userId: "usr_secret_9912", generation: 1, id: "rec-1" },
            canAskAi: true,
            canSave: true,
            onSwitchProfile: vi.fn(),
            onAskAi: vi.fn(),
            onSave: vi.fn(),
          },
        })}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "页面操作" }));
    const sheet = screen.getByRole("dialog", { name: "页面操作" });
    expect(within(sheet).getByText("云端同步")).toBeInTheDocument();
    expect(sheet.textContent).not.toContain("usr_secret_9912");

    // Mobile toolbox header buttons must not carry Tailwind 34px overrides
    const switchBtn = within(sheet).getByRole("button", { name: "切换档案" });
    const closeBtn = within(sheet).getByRole("button", { name: "关闭页面操作" });
    expect(switchBtn.className).not.toContain("h-[34px]");
    expect(closeBtn.className).not.toContain("size-[34px]");

    // QR modal with empty shareUrl never renders https://xuanyu.local/
    fireEvent.click(within(sheet).getByRole("button", { name: "页面二维码" }));
    expect(document.body.textContent).not.toContain("xuanyu.local");
  });

  it("unifies canonical theme order (浅色 / 深色 / 跟随系统) with zero 银灰 across PrecisionTopRail, MoreSheet, TopBarActions & CommandPalette", () => {
    window.localStorage.setItem("xuanyu.appearance.mode", "dark");
    // 1. PrecisionTopRail: single swatch pill opening canonical tri-theme popover
    const railView = render(
      <PrecisionTopRail
        page="home"
        theme="ink"
        paperTone="xuan"
        onNavigate={vi.fn()}
        onSelectAppearance={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "外观主题：深色" }));
    const themeGroup = screen.getByRole("group", { name: "外观主题" });
    const railButtons = within(themeGroup).getAllByRole("button");
    expect(railButtons.map((b) => b.querySelector(".xy-theme-swatch-name")?.textContent?.trim())).toEqual([
      "浅色",
      "深色",
      "跟随系统",
    ]);
    expect(document.body.textContent).not.toContain("银灰");
    railView.unmount();

    // 2. MoreSheet: canonical order + zero 银灰
    const moreView = render(
      <MoreSheet
        open
        onClose={vi.fn()}
        activeAppearance="light"
        onSelectAppearance={vi.fn()}
      />,
    );
    const moreGroup = screen.getByRole("radiogroup", { name: "外观主题切换" });
    const moreRadios = within(moreGroup).getAllByRole("radio");
    expect(moreRadios.map((r) => r.querySelector(".xy-more-appearance-label")?.textContent)).toEqual([
      "浅色",
      "深色",
      "跟随系统",
    ]);
    expect(document.body.textContent).not.toContain("银灰");
    moreView.unmount();

    // 3. TopBarActions mobile sheet: canonical order + zero 银灰
    stubCompactMatchMedia(false);
    const topbarView = render(
      <TopBarActions {...makeTopBarProps({ isDesktop: false, isDark: false, paperTone: "snow" })} />,
    );
    fireEvent.click(screen.getByRole("button", { name: "页面操作" }));
    const tbGroup = screen.getByRole("radiogroup", { name: "外观质感切换" });
    const tbRadios = within(tbGroup).getAllByRole("radio");
    expect(tbRadios.map((r) => r.querySelector(".xy-toolbox-appearance-label")?.textContent)).toEqual([
      "浅色",
      "深色",
      "跟随系统",
    ]);
    expect(document.body.textContent).not.toContain("银灰");
    topbarView.unmount();

    // 4. LingShuCommandPalette: data-xy-motion="command-palette" + canonical theme action order + zero 银灰
    const paletteView = render(
      <LingShuCommandPalette
        open
        onClose={vi.fn()}
        activeAppearance="dark"
        onSelectTechnique={vi.fn()}
        onSelectProfile={vi.fn()}
        onNavigatePage={vi.fn()}
        onSelectAppearance={vi.fn()}
        onQuickCastQimen={vi.fn()}
        onOpenTools={vi.fn()}
        onNewChart={vi.fn()}
      />,
    );
    const popup = document.querySelector('[data-slot="dialog-popup"].xy-cmd-dialog');
    expect(popup).not.toBeNull();
    expect(popup).toHaveAttribute("data-xy-motion", "command-palette");
    const themeOptions = screen
      .getAllByRole("option")
      .map((el) => el.querySelector(".xy-cmd-item-title")?.textContent ?? "")
      .filter((t) => t.startsWith("切换") && t.endsWith("外观") || t === "外观跟随系统");
    expect(themeOptions).toEqual(["切换浅色外观", "切换深色外观", "外观跟随系统"]);
    expect(document.body.textContent).not.toContain("银灰");
    paletteView.unmount();
    window.localStorage.removeItem("xuanyu.appearance.mode");
  });
});

describe("Wave 2: CSS Contracts (command-palette, precision-rail, mobile-native, technique-navigation)", () => {
  it("enforces Wave 2 CSS motion, layout, anti-zoom, and 44px touch target invariants", () => {
    const cmdCss = fs.readFileSync(path.join(webSrc, "shell/command-palette.css"), "utf8");
    const railCss = fs.readFileSync(path.join(webSrc, "shell/precision-rail.css"), "utf8");
    const mobileNativeCss = fs.readFileSync(path.join(webSrc, "styles/v2/mobile-native.css"), "utf8");
    const techNavCss = fs.readFileSync(path.join(webSrc, "styles/v2/technique-navigation.css"), "utf8");
    const mobileTopbarCss = fs.readFileSync(path.join(webSrc, "shell/mobile-topbar.css"), "utf8");

    // 1. Command palette aligns on scale/translate (no conflicting transform or manual @layer overrides)
    expect(cmdCss).not.toContain("@layer overrides");
    expect(cmdCss).toContain('[data-xy-motion="command-palette"]');
    expect(cmdCss).not.toContain("translate3d(0, -10px, 0)");
    expect(cmdCss).not.toContain("translate3d(0, 28px, 0)");
    expect(mobileNativeCss).toContain('.xy-cmd-dialog[data-xy-motion="command-palette"]');

    // 2. PrecisionTopRail balanced center track & never hides theme labels
    expect(railCss).toContain("grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr)");
    expect(railCss).not.toContain(".xy-rail-theme-label {");

    // 3. mobile-native.css: zero Lidian matrix override, zero double oracle clearance, universal anti-zoom, ::after home-switch hit target
    expect(mobileNativeCss).not.toContain(".xy-lidian-terms-matrix");
    expect(mobileNativeCss).not.toMatch(/\.xy-obs-oracle-pane\s+\.xy-zen-opening\s*\{[^}]*--xy-tabbar-h/);
    expect(mobileNativeCss).toContain("font-size: max(16px, 1em)");
    expect(mobileNativeCss).toContain(".xy-mobile-home-switch-btn::after");

    // 4. mobile-topbar.css adaptive hero grid & export subrow
    expect(mobileTopbarCss).toContain("repeat(auto-fit, minmax(72px, 1fr))");
    expect(mobileTopbarCss).not.toContain("grid-template-columns: repeat(3, minmax(0, 1fr));\n    border-top");

    // 5. technique-navigation.css 44px touch targets on coarse/mobile pointers
    expect(techNavCss).toContain(".mobile-search-input-wrap button.clear-search-btn");
    const pickerResultsCss = fs.readFileSync(path.join(webSrc, "pages/technique/technique-picker-results.css"), "utf8");
    expect(pickerResultsCss).toContain(".xy-picker-close-btn");
    expect(techNavCss).not.toContain("min-height: 36px;\n    min-width: 0;");
  });
});
