import fs from "node:fs";
import path from "node:path";
import { useState } from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { domAnimation, LazyMotion, MotionConfig } from "motion/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { runViewTransition } from "../src/design/viewTransition";
import { LiquidTabIndicator, measureIndicatorBox } from "../src/components/ui/liquid-tab-indicator";
import { SegmentedControl } from "../src/components/ui/segmented-control";
import { Dialog, DialogContent, DialogFooter, DialogTitle } from "../src/components/ui/dialog";
import { Drawer, DrawerContent, DrawerTitle } from "../src/components/ui/drawer";
import { ToastProvider, ToastViewport } from "../src/components/ui/toast";
import { AppModal, BottomSheet, SlideDrawer } from "../src/components/ui/adaptive-dialog";
import { GlassFormDialog } from "../src/components/GlassFormDialog";
import { useBodyScrollLock } from "../src/hooks/useBodyScrollLock";
import { ResponsiveWorkbench } from "../src/components/workbench/ResponsiveWorkbench";
import { WorkbenchVisibility } from "../src/components/shared/WorkbenchVisibility";
import { TechniqueVisibility } from "../src/pages/technique/TechniqueVisibility";

const webSrc = path.resolve(import.meta.dirname, "../src");

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(document, "startViewTransition");
  Reflect.deleteProperty(window, "matchMedia");
  delete document.documentElement.dataset.vtType;
  delete document.documentElement.dataset.shellStack;
  document.documentElement.style.removeProperty("--xy-scrim-top");
  document.documentElement.style.removeProperty("--xy-scrollbar-compensation");
  document.documentElement.style.overscrollBehavior = "";
  document.body.style.overflow = "";
  document.body.style.paddingRight = "";
});

describe("Wave 1: runViewTransition resilience & focus routing", () => {
  it("calls skipTransition() on concurrent transitions to prevent rapid-tap overlap aborts", async () => {
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      value: vi.fn().mockReturnValue({ matches: false }),
    });

    const skipFirst = vi.fn();
    let resolveFirst!: () => void;
    let resolveSecond!: () => void;
    const firstFinished = new Promise<void>((r) => { resolveFirst = r; });
    const secondFinished = new Promise<void>((r) => { resolveSecond = r; });

    const startViewTransition = vi
      .fn()
      .mockImplementationOnce((cb: () => void) => {
        cb();
        return {
          ready: Promise.resolve(),
          updateCallbackDone: Promise.resolve(),
          finished: firstFinished,
          skipTransition: skipFirst,
        };
      })
      .mockImplementationOnce((cb: () => void) => {
        cb();
        return {
          ready: Promise.resolve(),
          updateCallbackDone: Promise.resolve(),
          finished: secondFinished,
          skipTransition: vi.fn(),
        };
      });

    Object.defineProperty(document, "startViewTransition", {
      configurable: true,
      value: startViewTransition,
    });

    const firstUpdate = vi.fn();
    const secondUpdate = vi.fn();

    runViewTransition(firstUpdate, { type: "theme" });
    expect(skipFirst).not.toHaveBeenCalled();

    runViewTransition(secondUpdate, { type: "theme" });
    expect(skipFirst).toHaveBeenCalledTimes(1);
    expect(firstUpdate).toHaveBeenCalledTimes(1);
    expect(secondUpdate).toHaveBeenCalledTimes(1);

    resolveFirst();
    resolveSecond();
    await Promise.all([firstFinished, secondFinished]);
    await Promise.resolve();
    expect(document.documentElement.dataset.vtType).toBeUndefined();
  });

  it("swallows TimeoutError / AbortError rejections on ready, updateCallbackDone, and finished", async () => {
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      value: vi.fn().mockReturnValue({ matches: false }),
    });

    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown) => {
      unhandled.push(reason);
    };
    process.on("unhandledRejection", onUnhandled);

    const timeoutError = new DOMException(
      "Transition was aborted because of timeout in DOM update",
      "TimeoutError",
    );
    const startViewTransition = vi.fn((cb: () => void) => {
      cb();
      return {
        ready: Promise.reject(timeoutError),
        updateCallbackDone: Promise.reject(timeoutError),
        finished: Promise.reject(timeoutError),
        skipTransition: vi.fn(),
      };
    });

    Object.defineProperty(document, "startViewTransition", {
      configurable: true,
      value: startViewTransition,
    });

    try {
      const update = vi.fn();
      runViewTransition(update, { type: "route" });
      expect(update).toHaveBeenCalledTimes(1);

      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(unhandled).toHaveLength(0);
      expect(document.documentElement.dataset.vtType).toBeUndefined();
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("bypasses startViewTransition under prefers-reduced-motion while running on compact mobile", () => {
    const startViewTransition = vi.fn((cb: () => void) => {
      cb();
      return { finished: Promise.resolve() };
    });
    Object.defineProperty(document, "startViewTransition", {
      configurable: true,
      value: startViewTransition,
    });

    // 1. Reduced motion bypass
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      value: vi.fn((query: string) => ({ matches: query.includes("prefers-reduced-motion") })),
    });
    const reducedUpdate = vi.fn();
    runViewTransition(reducedUpdate, { type: "theme" });
    expect(startViewTransition).not.toHaveBeenCalled();
    expect(reducedUpdate).toHaveBeenCalledTimes(1);

    // 2. Compact mobile route switch uses View Transitions (with pinned glass chrome)
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      value: vi.fn((query: string) => ({ matches: query.includes("1023px") })),
    });
    const mobileRouteUpdate = vi.fn();
    runViewTransition(mobileRouteUpdate, { type: "push" });
    expect(startViewTransition).toHaveBeenCalledTimes(1);
    expect(mobileRouteUpdate).toHaveBeenCalledTimes(1);

    // 3. Lightweight theme transition still runs on mobile when reduced motion is off
    const mobileThemeUpdate = vi.fn();
    runViewTransition(mobileThemeUpdate, { type: "theme" });
    expect(startViewTransition).toHaveBeenCalledTimes(2);
    expect(mobileThemeUpdate).toHaveBeenCalledTimes(1);
  });

  it("routes focus to explicit focusTarget or main heading when focus was lost to document.body", async () => {
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      value: vi.fn().mockReturnValue({ matches: false }),
    });

    let finish!: () => void;
    const finished = new Promise<void>((resolve) => { finish = resolve; });
    Object.defineProperty(document, "startViewTransition", {
      configurable: true,
      value: vi.fn((cb: () => void) => {
        cb();
        return { finished };
      }),
    });

    const view = render(
      <main id="xy-main">
        <h1>观象总览</h1>
        <section id="custom-target">自定义落点</section>
      </main>,
    );

    const heading = screen.getByRole("heading", { name: "观象总览" });
    document.body.focus();

    runViewTransition(() => {}, { type: "route" });
    finish();
    await finished;
    await Promise.resolve();

    expect(heading).toHaveAttribute("tabindex", "-1");
    expect(document.activeElement).toBe(heading);

    // Explicit focusTarget selector also works cleanly on fallback path
    Reflect.deleteProperty(document, "startViewTransition");
    runViewTransition(() => {}, { type: "route", focusTarget: "#custom-target" });
    const customTarget = view.container.querySelector("#custom-target") as HTMLElement;
    expect(customTarget).toHaveAttribute("tabindex", "-1");
    expect(document.activeElement).toBe(customTarget);
  });
});

describe("Wave 1: LiquidTabIndicator layout-space measurement & SegmentedControl", () => {
  it("measures layout-space offsetLeft/Top/Width/Height immune to CSS transforms on getBoundingClientRect", async () => {
    const rail = document.createElement("div");
    const tabA = document.createElement("button");
    const tabB = document.createElement("button");
    rail.append(tabA, tabB);

    Object.defineProperties(tabA, {
      offsetParent: { value: rail, configurable: true },
      offsetLeft: { value: 4, configurable: true },
      offsetTop: { value: 3, configurable: true },
      offsetWidth: { value: 84, configurable: true },
      offsetHeight: { value: 30, configurable: true },
    });

    // Simulate a distorted getBoundingClientRect() during `:active { scale(0.95) }` + page-push translate!
    const rectSpy = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
      left: 999,
      top: 777,
      width: 60,
      height: 22,
      right: 1059,
      bottom: 799,
      x: 999,
      y: 777,
      toJSON: () => ({}),
    } as DOMRect);

    const measured = measureIndicatorBox(rail, tabA);
    expect(measured).toEqual({ left: 4, top: 3, width: 84, height: 30 });
    expect(rectSpy).not.toHaveBeenCalled();
  });

  it("tracks [aria-selected='true'] and [data-checked] items via layout offsets", async () => {
    function Harness() {
      const [active, setActive] = useState<"a" | "b">("a");
      return (
        <div role="tablist" className="xy-has-tab-indicator" data-testid="rail">
          <button
            type="button"
            role="tab"
            aria-selected={active === "a"}
            data-checked={active === "a" ? "" : undefined}
            onClick={() => setActive("a")}
          >
            简明
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={active === "b"}
            data-checked={active === "b" ? "" : undefined}
            onClick={() => setActive("b")}
          >
            专业
          </button>
          <LiquidTabIndicator />
        </div>
      );
    }

    render(
      <LazyMotion features={domAnimation}>
        <MotionConfig reducedMotion="never">
          <Harness />
        </MotionConfig>
      </LazyMotion>,
    );
    const rail = screen.getByTestId("rail");
    const [tabA, tabB] = screen.getAllByRole("tab");

    Object.defineProperties(tabA, {
      offsetParent: { value: rail, configurable: true },
      offsetLeft: { value: 3, configurable: true },
      offsetTop: { value: 3, configurable: true },
      offsetWidth: { value: 64, configurable: true },
      offsetHeight: { value: 28, configurable: true },
    });
    Object.defineProperties(tabB, {
      offsetParent: { value: rail, configurable: true },
      offsetLeft: { value: 71, configurable: true },
      offsetTop: { value: 3, configurable: true },
      offsetWidth: { value: 76, configurable: true },
      offsetHeight: { value: 28, configurable: true },
    });

    // Trigger measurement after stubbing layout geometry
    fireEvent(window, new Event("resize"));
    const indicator = rail.querySelector<HTMLElement>('[data-slot="tab-indicator"]')!;
    await waitFor(() => {
      expect(indicator.style.transform).toMatch(/translate3d\(3px, 3px, 0(?:px)?\)/);
      expect(indicator.style.width).toBe("64px");
      expect(indicator.style.height).toBe("28px");
    });

    fireEvent.click(tabB);
    await waitFor(() => {
      expect(indicator.style.transform).toMatch(/translate3d\(71px, 3px, 0(?:px)?\)/);
      expect(indicator.style.width).toBe("76px");
      expect(indicator.style.height).toBe("28px");
    });
  });

  it("SegmentedControl size='xs' keeps coarse 44px touch hit expansion and mounts LiquidTabIndicator", () => {
    render(
      <SegmentedControl
        ariaLabel="视图"
        size="xs"
        value="a"
        onValueChange={vi.fn()}
        options={[
          { value: "a", label: "盘面" },
          { value: "b", label: "详解" },
        ]}
      />,
    );
    const group = screen.getByRole("group", { name: "视图" });
    const btn = screen.getByRole("button", { name: "盘面" });
    expect(btn.className).not.toContain("pointer-coarse:after:content-none");
    expect(btn.className).toContain("pointer-coarse:after:min-h-[var(--xy-touch,44px)]");
    expect(group.querySelector('[data-slot="tab-indicator"]')).not.toBeNull();
  });
});

describe("Wave 1: Overlay hygiene, scroll lock, and exit animations", () => {
  it("ToastViewport uses z-(--xy-z-notification) instead of hardcoded z-50", () => {
    render(
      <ToastProvider>
        <ToastViewport data-testid="toast-vp" />
      </ToastProvider>,
    );
    const vp = screen.getByTestId("toast-vp");
    expect(vp.className).toContain("z-(--xy-z-notification)");
    expect(vp.className).not.toMatch(/\bz-50\b/);
  });

  it("DialogContent and DialogFooter use Chinese '关闭' labels", () => {
    render(
      <Dialog open>
        <DialogContent>
          <DialogTitle>示例弹窗</DialogTitle>
          <DialogFooter showCloseButton />
        </DialogContent>
      </Dialog>,
    );
    const closeButtons = screen.getAllByRole("button", { name: "关闭" });
    expect(closeButtons).toHaveLength(2);
    expect(screen.queryByRole("button", { name: "Close" })).toBeNull();
  });

  it("DrawerTitle aligns typography with DialogTitle (--xy-font-ui)", () => {
    render(
      <Drawer open>
        <DrawerContent>
          <DrawerTitle>抽屉标题</DrawerTitle>
        </DrawerContent>
      </Drawer>,
    );
    const title = screen.getByText("抽屉标题");
    expect(title.className).toContain("var(--xy-font-ui)");
    expect(title.className).not.toContain("var(--xy-font-display)");
  });

  it("SlideDrawer shows close button when title is omitted (closable=true) and locks body scroll", () => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      media: query,
      matches: query.includes("1024px"),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
    }));
    const onClose = vi.fn();
    const view = render(
      <SlideDrawer open onClose={onClose}>
        <div>无标题抽屉内容</div>
      </SlideDrawer>,
    );

    const closeBtn = screen.getByRole("button", { name: "关闭抽屉" });
    expect(closeBtn).toBeInTheDocument();
    expect(closeBtn).toHaveAttribute("data-solid-glass", "button");
    expect(closeBtn).toHaveAttribute("data-variant", "ghost");
    expect(document.body.style.overflow).toBe("hidden");

    fireEvent.click(closeBtn);
    expect(onClose).toHaveBeenCalledTimes(1);
    view.unmount();
    expect(document.body.style.overflow).toBe("");
  });

  it("GlassFormDialog restores light-dismiss on backdrop click and honors disablePointerDismissal", () => {
    const onClose = vi.fn();
    const view = render(
      <GlassFormDialog titleId="form-t" className="auth-modal" onClose={onClose}>
        <h2 id="form-t">登录</h2>
      </GlassFormDialog>,
    );

    const backdrop = document.querySelector(".glass-form-backdrop") as HTMLElement;
    expect(backdrop).not.toBeNull();
    const popup = document.querySelector(".glass-form-dialog") as HTMLElement;
    expect(popup).not.toHaveAttribute("data-glassy-float");

    fireEvent.click(backdrop);
    expect(onClose).toHaveBeenCalledTimes(1);
    view.unmount();

    // When explicitly locked for dirty-form confirmation, backdrop click does not dismiss
    const lockedClose = vi.fn();
    render(
      <GlassFormDialog titleId="locked-t" className="auth-modal" disablePointerDismissal onClose={lockedClose}>
        <h2 id="locked-t">编辑中</h2>
      </GlassFormDialog>,
    );
    const lockedBackdrop = document.querySelector(".glass-form-backdrop") as HTMLElement;
    fireEvent.click(lockedBackdrop);
    expect(lockedClose).not.toHaveBeenCalled();
  });

  it("BottomSheet uses Base UI Drawer (swipe-sheet motion) and closes via backdrop & Escape", () => {
    const onClose = vi.fn();
    render(
      <BottomSheet open title="快捷抽屉" onClose={onClose}>
        <div>内容</div>
      </BottomSheet>,
    );
    const popup = document.querySelector('[data-slot="drawer-popup"]');
    expect(popup).not.toBeNull();
    expect(popup).toHaveAttribute("data-xy-motion", "swipe-sheet");

    fireEvent.click(screen.getByTestId("xy-sheet-backdrop"));
    expect(onClose).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("useBodyScrollLock compensates desktop scrollbar width and avoids layout shift on release", () => {
    const innerWidthDesc = Object.getOwnPropertyDescriptor(window, "innerWidth");
    const clientWidthDesc = Object.getOwnPropertyDescriptor(document.documentElement, "clientWidth");
    Object.defineProperty(window, "innerWidth", { value: 1200, configurable: true });
    Object.defineProperty(document.documentElement, "clientWidth", { value: 1185, configurable: true });

    function LockHarness({ active }: { active: boolean }) {
      useBodyScrollLock(active);
      return <div>overlay</div>;
    }

    try {
      const view = render(<LockHarness active />);
      expect(document.body.style.overflow).toBe("hidden");
      expect(document.body.style.paddingRight).toBe("15px");
      expect(document.documentElement.style.overscrollBehavior).toBe("contain");
      expect(document.documentElement.style.getPropertyValue("--xy-scrollbar-compensation")).toBe("15px");

      view.rerender(<LockHarness active={false} />);
      expect(document.body.style.overflow).toBe("");
      expect(document.body.style.paddingRight).toBe("");
      expect(document.documentElement.style.overscrollBehavior).toBe("");
      expect(document.documentElement.style.getPropertyValue("--xy-scrollbar-compensation")).toBe("");
    } finally {
      if (innerWidthDesc) Object.defineProperty(window, "innerWidth", innerWidthDesc);
      if (clientWidthDesc) Object.defineProperty(document.documentElement, "clientWidth", clientWidthDesc);
      else Reflect.deleteProperty(document.documentElement, "clientWidth");
    }
  });

  it("AppModal defaults animateExit=true so overlays stay visible while exit animation runs", async () => {
    let finishExit!: () => void;
    const finished = new Promise<void>((resolve) => { finishExit = resolve; });

    const view = render(
      <AppModal open keepMounted title="平滑关闭">
        <div>内容</div>
      </AppModal>,
    );
    const popup = screen.getByRole("dialog", { name: "平滑关闭" });
    const overlay = popup.closest<HTMLElement>(".xy-overlay")!;
    const getAnimations = vi.fn(() => [{ finished } as unknown as Animation]);
    popup.getAnimations = getAnimations;

    view.rerender(
      <AppModal open={false} keepMounted title="平滑关闭">
        <div>内容</div>
      </AppModal>,
    );

    // Must remain visible (not display:none) while CSS exit animation is running
    expect(overlay.style.display).not.toBe("none");
    expect(overlay.style.pointerEvents).toBe("none");
    await waitFor(() => expect(getAnimations).toHaveBeenCalled());

    await act(async () => {
      finishExit();
      await finished;
      await Promise.resolve();
    });
    await waitFor(() => expect(overlay.style.display).toBe("none"));
  });
});

describe("Wave 1: Workbench & GPU Skeleton CSS contracts", () => {
  it("ResponsiveWorkbench mobile dock carries data-liquid-glass='pill' and shares WorkbenchVisibility with TechniqueVisibility", () => {
    expect(TechniqueVisibility).toBe(WorkbenchVisibility);

    vi.stubGlobal("matchMedia", (query: string) => ({
      media: query,
      matches: query === "(max-width: 767px)",
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));

    const view = render(
      <WorkbenchVisibility.Provider value={true}>
        <ResponsiveWorkbench
          title="星盘"
          className="test-wb"
          settings={<span>参数</span>}
          stage={<span>主盘</span>}
          details={<span>判读</span>}
        />
      </WorkbenchVisibility.Provider>,
    );
    const dock = screen.getByRole("group", { name: "星盘操作" });
    expect(dock).toHaveAttribute("data-liquid-glass", "pill");
    view.unmount();
  });

  it("skeleton stylesheets use Apple SwiftUI GPU breathing, @layer skeleton (zero !important), and clean reduced-motion / HIG guards", () => {
    const skeletonCss = fs.readFileSync(path.join(webSrc, "components/ui/skeleton.css"), "utf8");
    const autoSkelCss = fs.readFileSync(path.join(webSrc, "components/workbench/auto-skeleton.css"), "utf8");
    const techSkelCss = fs.readFileSync(path.join(webSrc, "components/workbench/technique-skeleton.css"), "utf8");
    const inspectorCss = fs.readFileSync(path.join(webSrc, "components/workbench/workbench-inspector.css"), "utf8");
    const scrubberCss = fs.readFileSync(path.join(webSrc, "renderers/astro/chronometer-scrubber.css"), "utf8");

    expect(skeletonCss).toContain("@keyframes xy-skel-breathe");
    expect(skeletonCss).toContain("color-mix(in oklab,");
    expect(skeletonCss).toContain("@media (prefers-reduced-motion: no-preference)");
    expect(skeletonCss).toContain("@media (forced-colors: active)");
    expect(autoSkelCss).toContain("@layer skeleton");
    const autoSkelNoComments = autoSkelCss.replace(/\/\*[\s\S]*?\*\//g, "");
    expect(autoSkelNoComments).not.toContain("!important");
    expect(autoSkelCss).not.toContain('@keyframes xy-skel-shimmer');
    expect(autoSkelCss).not.toContain("background-position");
    expect(techSkelCss).not.toContain("!important");
    expect(techSkelCss).not.toContain("background-position");

    // Reduced-motion & forced-colors guard cleanly opt-in animation only under no-preference
    expect(autoSkelCss).toContain("@media (prefers-reduced-motion: no-preference)");
    expect(autoSkelCss).toContain("@media (prefers-reduced-motion: reduce)");
    expect(autoSkelCss).toContain("@media (forced-colors: active)");

    // Inspector mobile touch target floor & 16px anti-zoom
    expect(inspectorCss).not.toContain("--xy-touch: 38px");
    expect(inspectorCss).not.toContain("font-size: 13.5px");
    expect(inspectorCss).toContain("font-size: max(16px, 1em)");

    // Chronometer scrubber guards :hover inside @media (hover: hover) and (pointer: fine)
    expect(scrubberCss).not.toMatch(/^\.xy-chronometer-step-btn:hover/m);
    expect(scrubberCss).not.toMatch(/^\.xy-chronometer-reset:hover/m);
  });
});
