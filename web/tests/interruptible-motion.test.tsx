import React, { useRef } from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { domAnimation, LazyMotion } from "motion/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createInterruptibleScalar,
  evaluateSpring,
  GestureVelocityTracker,
  sampleSpringKeyframes,
  solveSpringDurationMs,
} from "../src/design/interruptibleMotion";
import { IOS_SHEET_SPRING, STUDY_DRAWER_SPRING } from "../src/design/motion";
import { runViewTransition } from "../src/design/viewTransition";
import { MotionCollapse, MotionDockedRail, MotionSideDrawer } from "../src/components/motion/MotionPrimitives";
import { MobileStackDrillDown } from "../src/components/motion/MobileStackDrillDown";
import { useEdgeBackSwipe } from "../src/hooks/useEdgeBackSwipe";
import { usePageMotion } from "../src/hooks/usePageMotion";
import { MobileStudyDrawer } from "../src/shell/MobileStudyDrawer";
import { RouteTransitionVeil } from "../src/shell/RouteTransitionVeil";
import { registerPendingRouteChunk, resetPendingRouteChunksForTest } from "../src/shell/routeTransitionBus";
import { XuanShiMasterDetailSplit, XuanShiSplitProvider } from "../src/xuanshi/XuanShiMasterDetailSplit";

interface ControllableAnimation {
  cancel: ReturnType<typeof vi.fn>;
  currentTime: number;
  finish: () => void;
  onfinish: (() => void) | null;
}

function createAnimationController(): ControllableAnimation {
  const anim: ControllableAnimation = {
    cancel: vi.fn(),
    currentTime: 0,
    onfinish: null,
    finish() {
      anim.onfinish?.();
    },
  };
  return anim;
}

function stubMatchMedia({ compact = true, reduced = false } = {}) {
  vi.stubGlobal("matchMedia", (q: string) => ({
    media: q,
    matches: q.includes("prefers-reduced-motion: reduce")
      ? reduced
      : q.includes("max-width: 1023px")
        ? compact
        : false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: () => true,
  }));
}

function createTouchEvent(type: string, x: number, y: number): Event {
  const evt = new Event(type, { bubbles: true, cancelable: true });
  Object.defineProperty(evt, "touches", {
    value: type === "touchend" || type === "touchcancel" ? [] : [{ clientX: x, clientY: y }],
  });
  return evt;
}

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(document, "startViewTransition");
  delete document.documentElement.dataset.vtActive;
  delete document.documentElement.dataset.vtType;
  delete document.documentElement.dataset.vtRetarget;
  delete document.documentElement.dataset.mobileStackOpen;
  delete document.documentElement.dataset.mobileStackDragging;
  delete document.documentElement.dataset.drawerOpen;
  delete document.documentElement.dataset.drawerDragging;
  document.documentElement.style.removeProperty("--xy-mobile-stack-depth");
  document.documentElement.style.removeProperty("--xy-drawer-depth");
  resetPendingRouteChunksForTest();
});

describe("Interruptible physics kernel", () => {
  it("conserves initial position/velocity analytically and settles accurately", () => {
    const start = evaluateSpring(0, 300, 600, IOS_SHEET_SPRING, 0);
    expect(start.value).toBeCloseTo(0, 5);
    expect(start.velocity).toBeCloseTo(600, 3);

    const mid = evaluateSpring(0, 300, 600, IOS_SHEET_SPRING, 0.12);
    expect(mid.value).toBeGreaterThan(50);
    expect(mid.value).toBeLessThan(320);

    const settled = evaluateSpring(0, 300, 600, IOS_SHEET_SPRING, 1.5);
    expect(settled.value).toBeCloseTo(300, 1);
    expect(Math.abs(settled.velocity)).toBeLessThan(2);

    const durationMs = solveSpringDurationMs(0, 200, 400, STUDY_DRAWER_SPRING);
    expect(durationMs).toBeGreaterThanOrEqual(140);
    const frames = sampleSpringKeyframes(0, 200, 400, STUDY_DRAWER_SPRING, durationMs, (v) => ({
      transform: `translate3d(${v.toFixed(1)}px, 0, 0)`,
    }));
    expect(frames[0]?.transform).toBe("translate3d(0.0px, 0, 0)");
    expect(frames[frames.length - 1]?.transform).toBe("translate3d(200.0px, 0, 0)");
  });

  it("measures windowed gesture velocity and zeroes after pause", () => {
    const tracker = new GestureVelocityTracker(100);
    tracker.reset(0, 1000);
    tracker.push(60, 1040);
    tracker.push(120, 1080);
    expect(tracker.velocityPxPerMs(1080)).toBeCloseTo(1.5, 2);
    expect(tracker.velocityPxPerMs(1300)).toBe(0);
  });

  it("grab() mid-flight captures live coordinates and suppresses stale onComplete", () => {
    const el = document.createElement("div");
    const anim = createAnimationController();
    el.animate = vi.fn(() => anim as unknown as Animation);

    const ctrl = createInterruptibleScalar(0);
    const onComplete = vi.fn();

    ctrl.animateTo(320, {
      velocity: 200,
      spring: STUDY_DRAWER_SPRING,
      element: el,
      buildKeyframe: (x) => ({ transform: `translate3d(${x}px, 0, 0)` }),
      onComplete,
    });

    expect(ctrl.isAnimating()).toBe(true);
    anim.currentTime = 90;
    const caught = ctrl.grab();

    expect(anim.cancel).toHaveBeenCalledTimes(1);
    expect(caught.value).toBeGreaterThan(10);
    expect(caught.value).toBeLessThan(320);
    expect(ctrl.isAnimating()).toBe(false);

    // 即使旧动画晚到触发 onfinish，也绝不能回调已作废的 onComplete
    anim.finish();
    expect(onComplete).not.toHaveBeenCalled();
    ctrl.dispose();
  });
});

describe("L1 interruptible shared primitives", () => {
  it("reverses MotionCollapse & MotionDockedRail mid-exit without unmounting", () => {
    stubMatchMedia({ compact: false, reduced: false });
    const view = render(
      <LazyMotion features={domAnimation}>
        <MotionCollapse open={true}>
          <div data-testid="collapse-body">可打断折叠内容</div>
        </MotionCollapse>
        <MotionDockedRail open={true} width={220} side="left">
          <div data-testid="rail-body">可打断侧栏</div>
        </MotionDockedRail>
      </LazyMotion>,
    );

    expect(screen.getByTestId("collapse-body")).toBeTruthy();
    expect(screen.getByTestId("rail-body")).toBeTruthy();

    // 触发关闭进入退场期（尚未结算，节点保持挂载但不可交互）
    view.rerender(
      <LazyMotion features={domAnimation}>
        <MotionCollapse open={false}>
          <div data-testid="collapse-body">可打断折叠内容</div>
        </MotionCollapse>
        <MotionDockedRail open={false} width={220} side="left">
          <div data-testid="rail-body">可打断侧栏</div>
        </MotionDockedRail>
      </LazyMotion>,
    );
    expect(screen.getByTestId("collapse-body")).toBeTruthy();
    expect(screen.getByTestId("collapse-body").parentElement?.getAttribute("aria-hidden")).toBe("true");

    // 退场半途立即再次打开，无缝反转恢复交互态
    view.rerender(
      <LazyMotion features={domAnimation}>
        <MotionCollapse open={true}>
          <div data-testid="collapse-body">可打断折叠内容</div>
        </MotionCollapse>
        <MotionDockedRail open={true} width={220} side="left">
          <div data-testid="rail-body">可打断侧栏</div>
        </MotionDockedRail>
      </LazyMotion>,
    );
    expect(screen.getByTestId("collapse-body").parentElement?.getAttribute("aria-hidden")).toBeNull();
    expect(screen.getByTestId("rail-body").closest(".xy-motion-rail-clip")?.getAttribute("aria-hidden")).toBeNull();
  });

  it("keeps MotionSideDrawer mounted when reopened mid-exit", () => {
    stubMatchMedia({ compact: true, reduced: false });
    const animations: ControllableAnimation[] = [];
    const origAnimate = HTMLElement.prototype.animate;
    HTMLElement.prototype.animate = vi.fn(() => {
      const a = createAnimationController();
      animations.push(a);
      return a as unknown as Animation;
    });

    try {
      const view = render(
        <MotionSideDrawer open={true} side="left" ariaLabel="侧栏" testId="side-drawer" onClose={vi.fn()}>
          <span>抽屉内容</span>
        </MotionSideDrawer>,
      );
      expect(screen.getByTestId("side-drawer")).toBeTruthy();
      expect(animations.length).toBeGreaterThanOrEqual(1);
      // 模拟入场推进到半途后再反切关闭，验证退场飞行启动且 DOM 保持挂载
      animations[animations.length - 1]!.currentTime = 90;

      // 开始关闭
      view.rerender(
        <MotionSideDrawer open={false} side="left" ariaLabel="侧栏" testId="side-drawer" onClose={vi.fn()}>
          <span>抽屉内容</span>
        </MotionSideDrawer>,
      );
      const exitAnim = animations[animations.length - 1]!;
      expect(screen.getByTestId("side-drawer")).toBeTruthy();

      // 退场半途反切打开
      exitAnim.currentTime = 60;
      view.rerender(
        <MotionSideDrawer open={true} side="left" ariaLabel="侧栏" testId="side-drawer" onClose={vi.fn()}>
          <span>抽屉内容</span>
        </MotionSideDrawer>,
      );
      expect(exitAnim.cancel).toHaveBeenCalled();
      // 旧退场动画即使回调也不会卸载抽屉
      act(() => exitAnim.finish());
      expect(screen.getByTestId("side-drawer")).toBeTruthy();
    } finally {
      HTMLElement.prototype.animate = origAnimate;
    }
  });
});

describe("L2 bidirectional mid-flight gesture catch", () => {
  it("useEdgeBackSwipe catches an in-flight dismiss and cancels onBack when pulled left", () => {
    stubMatchMedia({ compact: true, reduced: false });
    let now = 1000;
    vi.spyOn(performance, "now").mockImplementation(() => now);
    const onBack = vi.fn();

    function Harness() {
      const ref = useRef<HTMLDivElement>(null);
      useEdgeBackSwipe(ref, { enabled: true, onBack, triggerDistance: 84, triggerVelocity: 0.35 });
      return <div ref={ref} data-testid="swipe-host" />;
    }

    render(<Harness />);
    const host = screen.getByTestId("swipe-host");
    Object.defineProperty(host, "clientWidth", { configurable: true, value: 390 });
    host.getBoundingClientRect = () => ({
      left: 0, top: 0, right: 390, bottom: 844, width: 390, height: 844, x: 0, y: 0, toJSON: () => ({}),
    });

    const anims: ControllableAnimation[] = [];
    host.animate = vi.fn(() => {
      const a = createAnimationController();
      anims.push(a);
      return a as unknown as Animation;
    });

    // 1. 从左边缘右滑超阈值并松手 → 启动滑出退场飞行（未落地前不调 onBack）
    act(() => {
      host.dispatchEvent(createTouchEvent("touchstart", 12, 240));
      now += 20;
      host.dispatchEvent(createTouchEvent("touchmove", 150, 242));
      now += 15;
      host.dispatchEvent(createTouchEvent("touchend", 150, 242));
    });
    expect(anims.length).toBe(1);
    expect(onBack).not.toHaveBeenCalled();

    // 2. 退场飞行到一半时，手指中途抓停并往左猛拉回取消返回
    const dismissAnim = anims[0]!;
    dismissAnim.currentTime = 80;
    act(() => {
      now += 80;
      host.dispatchEvent(createTouchEvent("touchstart", 220, 240));
      now += 25;
      host.dispatchEvent(createTouchEvent("touchmove", 120, 240));
      now += 15;
      host.dispatchEvent(createTouchEvent("touchend", 120, 240));
    });

    expect(dismissAnim.cancel).toHaveBeenCalledTimes(1);
    act(() => dismissAnim.finish());
    expect(onBack).not.toHaveBeenCalled();
  });

  it("MobileStackDrillDown cancels dismiss mid-flight when caught and pulled back left", () => {
    stubMatchMedia({ compact: true, reduced: false });
    let now = 2000;
    vi.spyOn(performance, "now").mockImplementation(() => now);
    const onClose = vi.fn();

    render(
      <LazyMotion features={domAnimation}>
        <MobileStackDrillDown
          open={true}
          detailKey="item-1"
          detailLabel="条目详情"
          syncHistory={false}
          onClose={onClose}
          master={<div>目录</div>}
          detail={<div>详情正文</div>}
        />
      </LazyMotion>,
    );

    const sheet = screen.getByTestId("xy-mobile-stack-sheet");
    Object.defineProperty(sheet, "clientWidth", { configurable: true, value: 390 });
    sheet.getBoundingClientRect = () => ({
      left: 0, top: 0, right: 390, bottom: 844, width: 390, height: 844, x: 0, y: 0, toJSON: () => ({}),
    });
    const anims: ControllableAnimation[] = [];
    sheet.animate = vi.fn(() => {
      const a = createAnimationController();
      anims.push(a);
      return a as unknown as Animation;
    });

    // 右滑超距松手进入关闭飞行
    act(() => {
      sheet.dispatchEvent(createTouchEvent("touchstart", 14, 300));
      now += 20;
      document.dispatchEvent(createTouchEvent("touchmove", 170, 302));
      now += 15;
      document.dispatchEvent(createTouchEvent("touchend", 170, 302));
    });
    expect(anims.length).toBe(1);
    expect(onClose).not.toHaveBeenCalled();

    // 在非边缘位置中途一指按停并左拉回弹
    const dismissAnim = anims[0]!;
    dismissAnim.currentTime = 70;
    act(() => {
      now += 70;
      sheet.dispatchEvent(createTouchEvent("touchstart", 240, 300));
      now += 25;
      document.dispatchEvent(createTouchEvent("touchmove", 130, 300));
      now += 15;
      document.dispatchEvent(createTouchEvent("touchend", 130, 300));
    });

    expect(dismissAnim.cancel).toHaveBeenCalledTimes(1);
    act(() => dismissAnim.finish());
    expect(onClose).not.toHaveBeenCalled();
  });

  it("MobileStackDrillDown catches pointer-driven dismiss mid-flight even on the exposed scrim", () => {
    stubMatchMedia({ compact: true, reduced: false });
    let now = 3000;
    vi.spyOn(performance, "now").mockImplementation(() => now);
    const onClose = vi.fn();

    render(
      <LazyMotion features={domAnimation}>
        <MobileStackDrillDown
          open={true}
          detailKey="item-2"
          detailLabel="条目详情"
          syncHistory={false}
          onClose={onClose}
          master={<div>目录</div>}
          detail={<div>详情正文</div>}
        />
      </LazyMotion>,
    );

    const sheet = screen.getByTestId("xy-mobile-stack-sheet");
    const portal = screen.getByTestId("xy-mobile-stack-portal");
    const scrim = portal.querySelector(".xy-mobile-stack-scrim") as HTMLElement;
    Object.defineProperty(sheet, "clientWidth", { configurable: true, value: 390 });
    sheet.getBoundingClientRect = () => ({
      left: 0, top: 0, right: 390, bottom: 844, width: 390, height: 844, x: 0, y: 0, toJSON: () => ({}),
    });
    const anims: ControllableAnimation[] = [];
    sheet.animate = vi.fn(() => {
      const a = createAnimationController();
      anims.push(a);
      return a as unknown as Animation;
    });

    const mkPointer = (type: string, clientX: number, clientY: number) =>
      new MouseEvent(type, { bubbles: true, cancelable: true, clientX, clientY, button: 0 });

    // 1. 指针从左边缘右滑超阈值并松手 → 发起关闭飞行
    act(() => {
      sheet.dispatchEvent(mkPointer("pointerdown", 12, 400));
      now += 25;
      document.dispatchEvent(mkPointer("pointermove", 200, 400));
      now += 20;
      document.dispatchEvent(mkPointer("pointerup", 200, 400));
    });
    expect(anims.length).toBe(1);
    expect(onClose).not.toHaveBeenCalled();

    // 2. 退场飞行到半途时在露出遮罩区按下并左拖 → 立即按停接管并取消关闭
    const dismissAnim = anims[0]!;
    dismissAnim.currentTime = 45;
    act(() => {
      now += 45;
      scrim.dispatchEvent(mkPointer("pointerdown", 220, 400));
      now += 25;
      document.dispatchEvent(mkPointer("pointermove", 80, 400));
      now += 20;
      document.dispatchEvent(mkPointer("pointerup", 80, 400));
    });

    expect(dismissAnim.cancel).toHaveBeenCalledTimes(1);
    act(() => dismissAnim.finish());
    expect(onClose).not.toHaveBeenCalled();
  });

  it("MobileStudyDrawer suppresses synthetic button click after a horizontal drag", () => {
    stubMatchMedia({ compact: true, reduced: false });
    let now = 4000;
    vi.spyOn(performance, "now").mockImplementation(() => now);
    const onNavigate = vi.fn();
    const onClose = vi.fn();

    render(
      <LazyMotion features={domAnimation}>
        <MobileStudyDrawer open={true} page="xuanshi" onClose={onClose} onNavigate={onNavigate} />
      </LazyMotion>,
    );

    const profileBtn = screen.getByRole("button", { name: "档案" });
    const firePointer = (el: HTMLElement, type: string, clientX: number, clientY: number) => {
      const ev = new MouseEvent(type, { bubbles: true, cancelable: true, clientX, clientY, button: 0 });
      Object.defineProperty(ev, "pointerType", { value: "mouse" });
      Object.defineProperty(ev, "pointerId", { value: 1 });
      el.dispatchEvent(ev);
    };

    act(() => {
      firePointer(profileBtn, "pointerdown", 200, 420);
      now += 20;
      firePointer(profileBtn, "pointermove", 130, 420);
      now += 20;
      firePointer(profileBtn, "pointerup", 130, 420);
      // 模拟浏览器在拖拽松手后紧随派发的合成 click
      profileBtn.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
    });

    expect(onNavigate).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("MobileStudyDrawer allows clean button clicks mid-entrance and settles dragging on window pointerup", () => {
    stubMatchMedia({ compact: true, reduced: false });
    let now = 5000;
    vi.spyOn(performance, "now").mockImplementation(() => now);
    const anims: ControllableAnimation[] = [];
    const origAnimate = HTMLElement.prototype.animate;
    HTMLElement.prototype.animate = vi.fn(() => {
      const a = createAnimationController();
      anims.push(a);
      return a as unknown as Animation;
    });

    try {
      const onSelectAppearance = vi.fn();
      const onClose = vi.fn();
      render(
        <LazyMotion features={domAnimation}>
          <MobileStudyDrawer
            open={true}
            page="xuanshi"
            onClose={onClose}
            onNavigate={vi.fn()}
            onSelectAppearance={onSelectAppearance}
          />
        </LazyMotion>,
      );

      // 入场动画尚未完成（currentTime 处于中后段）时直接点「切换浅色主题」按钮，不得吞掉 click
      const enterAnim = anims[anims.length - 1]!;
      enterAnim.currentTime = 180;
      const lightBtn = screen.getByRole("button", { name: "切换浅色主题" });
      const firePtr = (target: EventTarget, type: string, clientX: number, clientY: number) => {
        const ev = new MouseEvent(type, { bubbles: true, cancelable: true, clientX, clientY, button: 0 });
        Object.defineProperty(ev, "pointerType", { value: "mouse" });
        Object.defineProperty(ev, "pointerId", { value: 3 });
        target.dispatchEvent(ev);
      };

      act(() => {
        firePtr(lightBtn, "pointerdown", 120, 740);
        firePtr(window, "pointerup", 120, 740);
        lightBtn.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
      });
      expect(onSelectAppearance).toHaveBeenCalledWith("light");

      // 接着从抽屉内向左拖出视口外，在 window 上释放 pointerup → 必须结算并清理 data-drawer-dragging
      const profileBtn = screen.getByRole("button", { name: "档案" });
      act(() => {
        firePtr(profileBtn, "pointerdown", 180, 420);
        now += 16;
        firePtr(window, "pointermove", 20, 420);
        now += 16;
        firePtr(window, "pointerup", -40, 420);
      });
      const exitAnim = anims[anims.length - 1]!;
      act(() => exitAnim.finish());
      expect(onClose).toHaveBeenCalledTimes(1);
    } finally {
      HTMLElement.prototype.animate = origAnimate;
    }
  });

  it("MobileStudyDrawer keeps top-layer dialog open during exit flight and reverses on reopen", () => {
    stubMatchMedia({ compact: true, reduced: false });
    const anims: ControllableAnimation[] = [];
    const origAnimate = HTMLElement.prototype.animate;
    HTMLElement.prototype.animate = vi.fn(() => {
      const a = createAnimationController();
      anims.push(a);
      return a as unknown as Animation;
    });

    try {
      const onClose = vi.fn();
      const view = render(
        <LazyMotion features={domAnimation}>
          <MobileStudyDrawer open={true} page="home" onClose={onClose} onNavigate={vi.fn()} />
        </LazyMotion>,
      );
      const dialog = document.getElementById("xy-mobile-study-drawer") as HTMLDialogElement;
      expect(dialog.hasAttribute("open")).toBe(true);
      expect(anims.length).toBeGreaterThanOrEqual(1);
      // 模拟入场已推进，随后触发关闭退场弹簧
      anims[anims.length - 1]!.currentTime = 90;

      // 关闭触发退场弹簧，未结束前 dialog 仍保持打开
      view.rerender(
        <LazyMotion features={domAnimation}>
          <MobileStudyDrawer open={false} page="home" onClose={onClose} onNavigate={vi.fn()} />
        </LazyMotion>,
      );
      const exitAnim = anims[anims.length - 1]!;
      expect(dialog.hasAttribute("open")).toBe(true);

      // 退场半途立刻重新打开 → 取消退场，dialog 不关闭
      exitAnim.currentTime = 60;
      view.rerender(
        <LazyMotion features={domAnimation}>
          <MobileStudyDrawer open={true} page="home" onClose={onClose} onNavigate={vi.fn()} />
        </LazyMotion>,
      );
      expect(exitAnim.cancel).toHaveBeenCalled();
      act(() => exitAnim.finish());
      expect(dialog.hasAttribute("open")).toBe(true);
    } finally {
      HTMLElement.prototype.animate = origAnimate;
    }
  });

  it("XuanShiMasterDetailSplit survives live splitCapable viewport switches without hooks errors", () => {
    stubMatchMedia({ compact: false, reduced: false });
    const view = render(
      <LazyMotion features={domAnimation}>
        <XuanShiSplitProvider enabled={true} stageWidth={960}>
          <XuanShiMasterDetailSplit
            hasDetail={true}
            detailKey="rec-1"
            detailLabel="史料详情"
            onCloseDetail={vi.fn()}
            master={<div>目录列表</div>}
            detail={<div>详注正文</div>}
          />
        </XuanShiSplitProvider>
      </LazyMotion>,
    );
    expect(screen.getByTestId("xuanshi-master-detail-split")).toBeTruthy();

    // 动态切到窄屏（splitCapable: true -> false），不能触发 React Rules of Hooks 崩溃
    view.rerender(
      <LazyMotion features={domAnimation}>
        <XuanShiSplitProvider enabled={true} stageWidth={390}>
          <XuanShiMasterDetailSplit
            hasDetail={true}
            detailKey="rec-1"
            detailLabel="史料详情"
            onCloseDetail={vi.fn()}
            master={<div>目录列表</div>}
            detail={<div>详注正文</div>}
          />
        </XuanShiSplitProvider>
      </LazyMotion>,
    );
    expect(screen.getByTestId("xy-mobile-stack-sheet")).toBeTruthy();

    // 切回宽屏双栏（splitCapable: false -> true）
    view.rerender(
      <LazyMotion features={domAnimation}>
        <XuanShiSplitProvider enabled={true} stageWidth={960}>
          <XuanShiMasterDetailSplit
            hasDetail={true}
            detailKey="rec-1"
            detailLabel="史料详情"
            onCloseDetail={vi.fn()}
            master={<div>目录列表</div>}
            detail={<div>详注正文</div>}
          />
        </XuanShiSplitProvider>
      </LazyMotion>,
    );
    expect(screen.getByTestId("xuanshi-master-detail-split")).toBeTruthy();
  });
});

describe("L4 smart hybrid route retargeting & veil interruption", () => {
  it("bypasses second blocking View Transition on rapid route interrupts and arms vtRetarget", async () => {
    stubMatchMedia({ compact: false, reduced: false });
    const skipFirst = vi.fn();
    let resolveFirst!: () => void;
    const firstFinished = new Promise<void>((r) => {
      resolveFirst = r;
    });
    const startViewTransition = vi.fn((cb: () => void) => {
      cb();
      return { finished: firstFinished, skipTransition: skipFirst };
    });
    Object.defineProperty(document, "startViewTransition", { configurable: true, value: startViewTransition });

    const u1 = vi.fn();
    const u2 = vi.fn();
    runViewTransition(u1, { type: "tab-forward" });
    expect(startViewTransition).toHaveBeenCalledTimes(1);

    // 在途打断：直接跳过第一次快照并降级为 DOM 重定位，不再发起第二次阻塞快照
    runViewTransition(u2, { type: "tab-forward" });
    expect(skipFirst).toHaveBeenCalledTimes(1);
    expect(startViewTransition).toHaveBeenCalledTimes(1);
    expect(u2).toHaveBeenCalledTimes(1);
    expect(document.documentElement.dataset.vtRetarget).toBe("tab-forward");

    resolveFirst();
    await firstFinished;
  });

  it("usePageMotion consumes vtRetarget and cancels previous flight on rapid viewKey changes", () => {
    stubMatchMedia({ compact: false, reduced: false });
    document.documentElement.dataset.vtRetarget = "tab-forward";

    function Stage({ viewKey }: { viewKey: string }) {
      const ref = useRef<HTMLDivElement>(null);
      usePageMotion(ref, viewKey, "tab");
      return <div ref={ref} data-testid="page-stage">{viewKey}</div>;
    }

    const view = render(<Stage viewKey="home" />);
    const stage = screen.getByTestId("page-stage");
    const anims: ControllableAnimation[] = [];
    stage.animate = vi.fn(() => {
      const a = createAnimationController();
      anims.push(a);
      return a as unknown as Animation;
    });

    view.rerender(<Stage viewKey="lidian" />);
    expect(document.documentElement.dataset.vtRetarget).toBeUndefined();
    expect(anims.length).toBe(1);

    // 半途再次切页，应立刻取消前一次动画并无缝重定位
    anims[0]!.currentTime = 50;
    document.documentElement.dataset.vtRetarget = "tab-backward";
    view.rerender(<Stage viewKey="dianji" />);
    expect(anims[0]!.cancel).toHaveBeenCalledTimes(1);
    expect(anims.length).toBe(2);
  });

  it("RouteTransitionVeil recovers directly to active if interrupted mid-exit by a pending chunk", async () => {
    vi.useFakeTimers();
    stubMatchMedia({ compact: false, reduced: false });

    const view = render(<RouteTransitionVeil page="home" isDesktop={true} />);
    let releaseChart!: () => void;
    act(() => {
      releaseChart = registerPendingRouteChunk();
    });
    view.rerender(<RouteTransitionVeil page="techniques" isDesktop={true} />);

    act(() => {
      vi.advanceTimersByTime(140);
    });
    const veil = document.querySelector<HTMLElement>(".xy-route-veil");
    expect(veil?.dataset.phase).toBe("active");

    // 切块完成并过了最小展示时间 → 进入 exiting 退场态
    act(() => {
      vi.advanceTimersByTime(200);
      releaseChart();
    });
    expect(document.querySelector<HTMLElement>(".xy-route-veil")?.dataset.phase).toBe("exiting");

    // 退场半途再次切往另一块正在加载的路由 → 无缝拉回 active，不卸载闪断
    let releaseDianji!: () => void;
    act(() => {
      releaseDianji = registerPendingRouteChunk();
    });
    view.rerender(<RouteTransitionVeil page="dianji" isDesktop={true} />);
    expect(document.querySelector<HTMLElement>(".xy-route-veil")?.dataset.phase).toBe("active");
    expect(document.querySelector<HTMLElement>(".xy-route-veil")?.dataset.targetMode).toBe("dianji");

    act(() => {
      vi.advanceTimersByTime(200);
      releaseDianji();
      vi.advanceTimersByTime(200);
    });
    expect(document.querySelector(".xy-route-veil")).toBeNull();
  });
});

// 避免 lint 对未用导入报错
void fireEvent;
void waitFor;
