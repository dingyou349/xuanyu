// @vitest-environment jsdom
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MotionConfig } from "motion/react";
import { rubberBandPull } from "../src/components/ui/useDrawerElasticity";
import { IosLargeTitleHeader } from "../src/components/shared/IosLargeTitleHeader";
import { Switch } from "../src/components/ui/switch";
import { Slider } from "../src/components/ui/slider";
import { armSharedMorphOrigin, consumeSharedElementZoom } from "../src/design/sharedElementMorph";
import { IosSwipeActionRow } from "../src/components/motion/IosSwipeActionRow";
import { IosContextMenuCard } from "../src/components/motion/IosContextMenuCard";
import { AppToastProvider, useAppToast } from "../src/components/shared/ToastHost";
import { boundedFloatingPosition, readVisualViewportBounds } from "../src/components/shared/floatingPosition";
import { applyFoldViewportToDocument, computeFoldViewportState } from "../src/design/foldableLayout";

function mockMatchMedia(matcher: (query: string) => boolean) {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    configurable: true,
    value: vi.fn((query: string) => ({
      matches: matcher(query),
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

function setRect(el: Element, rect: Partial<DOMRect>) {
  const full: DOMRect = {
    left: rect.left ?? 0,
    top: rect.top ?? 0,
    width: rect.width ?? 200,
    height: rect.height ?? 56,
    right: (rect.left ?? 0) + (rect.width ?? 200),
    bottom: (rect.top ?? 0) + (rect.height ?? 56),
    x: rect.left ?? 0,
    y: rect.top ?? 0,
    toJSON: () => ({}),
  };
  vi.spyOn(el, "getBoundingClientRect").mockReturnValue(full);
}

describe("iOS 27 polish suite (Phases 1-3)", () => {
  beforeEach(() => {
    mockMatchMedia(() => false);
    delete document.documentElement.dataset.iosLargeTitle;
    delete document.documentElement.dataset.viewportWide;
    delete document.documentElement.dataset.viewportNarrow;
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("applies bounded rubber-band damping for Drawer top overpull", () => {
    expect(rubberBandPull(0)).toBe(0);
    expect(rubberBandPull(-12)).toBe(0);
    const mild = rubberBandPull(24);
    const strong = rubberBandPull(160);
    expect(mild).toBeGreaterThan(0);
    expect(strong).toBeGreaterThan(mild);
    expect(strong).toBeLessThan(36);
  });

  it("mounts IosLargeTitleHeader and root flag exclusively below 840px", () => {
    mockMatchMedia((q) => q.includes("max-width: 839px"));
    const { unmount } = render(<IosLargeTitleHeader title="典籍" subtitle="186 种" />);
    expect(document.documentElement.dataset.iosLargeTitle).toBe("true");
    expect(screen.getByText("典籍")).toBeTruthy();
    unmount();
    expect(document.documentElement.dataset.iosLargeTitle).toBeUndefined();

    mockMatchMedia(() => false);
    const desktop = render(<IosLargeTitleHeader title="典籍" />);
    expect(desktop.container.firstChild).toBeNull();
    expect(document.documentElement.dataset.iosLargeTitle).toBeUndefined();
  });

  it("flips Switch when dragged horizontally past midpoint and keeps value when pulled short", () => {
    const onCheckedChange = vi.fn();
    render(
      <MotionConfig reducedMotion="always">
        <Switch aria-label="深色模式" checked={false} onCheckedChange={onCheckedChange} />
      </MotionConfig>,
    );
    const toggle = screen.getByRole("switch", { name: "深色模式" });

    // 短距离轻拉未过中点：松手不翻面
    fireEvent.pointerDown(toggle, { clientX: 100, pointerId: 1 });
    fireEvent.pointerMove(window, { clientX: 105, pointerId: 1 });
    fireEvent.pointerUp(window, { clientX: 105, pointerId: 1 });
    expect(onCheckedChange).not.toHaveBeenCalled();

    // 横向拖过中点：松手触发翻面
    fireEvent.pointerDown(toggle, { clientX: 100, pointerId: 2 });
    fireEvent.pointerMove(window, { clientX: 122, pointerId: 2 });
    fireEvent.pointerUp(window, { clientX: 122, pointerId: 2 });
    expect(onCheckedChange).toHaveBeenCalledTimes(1);
    expect(onCheckedChange.mock.calls[0]?.[0]).toBe(true);
  });

  it("shows floating readout capsule and boundary rubber-band on Slider overpull", () => {
    const { container } = render(
      <MotionConfig reducedMotion="always">
        <Slider defaultValue={50} min={0} max={100} thumbLabel="字号" formatValue={(v) => `${v}px`} />
      </MotionConfig>,
    );
    const control = container.querySelector<HTMLElement>('[data-slot="slider-control"]');
    const track = container.querySelector<HTMLElement>('[data-slot="slider-track"]');
    expect(control).toBeTruthy();
    expect(track).toBeTruthy();
    setRect(control!, { left: 100, top: 10, width: 200, height: 32 });
    setRect(track!, { left: 100, top: 20, width: 200, height: 6 });

    fireEvent.pointerDown(control!, { clientX: 200, pointerId: 1 });
    const bubble = container.querySelector<HTMLElement>('[data-slot="slider-value-bubble"]');
    expect(bubble).toBeTruthy();
    expect(bubble?.textContent).toMatch(/^\d+px$/);

    // 向左拖出 0% 边界触发橡皮筋过拉
    fireEvent.pointerMove(window, { clientX: 60, pointerId: 1 });
    expect(control?.dataset.overpull).toBe("true");
    expect(control?.style.getPropertyValue("--xy-slider-origin")).toBe("left center");

    // 减少动态偏好下松手瞬间回收气泡并归零过拉
    mockMatchMedia((q) => q.includes("prefers-reduced-motion: reduce"));
    fireEvent.pointerUp(window, { clientX: 60, pointerId: 1 });
    expect(container.querySelector('[data-slot="slider-value-bubble"]')).toBeNull();
    expect(control?.dataset.overpull).toBeUndefined();
  });

  it("arms and consumes shared-element WAAPI FLIP zoom once and respects reduced motion", () => {
    const src = document.createElement("button");
    const dst = document.createElement("section");
    document.body.append(src, dst);
    setRect(src, { left: 40, top: 600, width: 120, height: 48 });
    setRect(dst, { left: 120, top: 80, width: 540, height: 420 });

    const animateSpy = vi.fn(() => ({ cancel: vi.fn() }) as unknown as Animation);
    Object.defineProperty(dst, "animate", { value: animateSpy, configurable: true });

    armSharedMorphOrigin(src, ".xy-cmd-dialog");
    expect(consumeSharedElementZoom(dst, ".xy-other")).toBeNull();
    const anim = consumeSharedElementZoom(dst, ".xy-cmd-dialog");
    expect(anim).toBeTruthy();
    expect(animateSpy).toHaveBeenCalledTimes(1);
    // 已消费后再次调用不会重复播放
    expect(consumeSharedElementZoom(dst, ".xy-cmd-dialog")).toBeNull();

    // prefers-reduced-motion 下跳过动画
    mockMatchMedia((q) => q.includes("prefers-reduced-motion: reduce"));
    armSharedMorphOrigin(src, ".xy-cmd-dialog");
    expect(consumeSharedElementZoom(dst, ".xy-cmd-dialog")).toBeNull();

    src.remove();
    dst.remove();
  });

  it("reveals right-to-left swipe action tray without interfering with right swipe", () => {
    mockMatchMedia((q) => q.includes("prefers-reduced-motion: reduce"));
    const onDelete = vi.fn();
    const { container } = render(
      <IosSwipeActionRow
        actions={[{ id: "del", label: "删除", tone: "danger", onAction: onDelete }]}
      >
        <div>测试记录行</div>
      </IosSwipeActionRow>,
    );
    const row = container.querySelector<HTMLElement>("[data-swipe-open]");
    const surface = screen.getByText("测试记录行").parentElement!;
    expect(row?.dataset.swipeOpen).toBe("false");

    // 向右拉不打开左滑托盘（避让左边缘返回手势）
    fireEvent.pointerDown(surface, { clientX: 80, clientY: 20, pointerType: "touch", button: 0 });
    fireEvent.pointerMove(window, { clientX: 160, clientY: 20 });
    fireEvent.pointerUp(window, { clientX: 160, clientY: 20 });
    expect(row?.dataset.swipeOpen).toBe("false");

    // 从右向左拉出操作托盘
    fireEvent.pointerDown(surface, { clientX: 240, clientY: 20, pointerType: "touch", button: 0 });
    fireEvent.pointerMove(window, { clientX: 160, clientY: 20 });
    fireEvent.pointerUp(window, { clientX: 160, clientY: 20 });
    expect(row?.dataset.swipeOpen).toBe("true");

    fireEvent.click(screen.getByRole("button", { name: "删除" }));
    expect(onDelete).toHaveBeenCalledTimes(1);
    expect(row?.dataset.swipeOpen).toBe("false");
  });

  it("opens lifted Liquid Glass context menu on right-click and closes on action or Escape", () => {
    mockMatchMedia((q) => q.includes("prefers-reduced-motion: reduce"));
    const onOpen = vi.fn();
    render(
      <IosContextMenuCard
        title="《渊海子平》"
        subtitle="宋 · 徐子平"
        actions={[{ id: "open", label: "立即翻阅", onSelect: onOpen }]}
      >
        <div data-testid="book-card">书封卡片</div>
      </IosContextMenuCard>,
    );
    const host = screen.getByTestId("book-card").parentElement!;
    setRect(host, { left: 40, top: 120, width: 200, height: 240 });

    fireEvent.contextMenu(host);
    const menu = screen.getByRole("menu", { name: "《渊海子平》 快捷菜单" });
    expect(menu).toBeTruthy();

    fireEvent.click(screen.getByRole("menuitem", { name: "立即翻阅" }));
    expect(onOpen).toHaveBeenCalledTimes(1);

    // 再次打开并按 Escape 关闭
    fireEvent.contextMenu(host);
    expect(screen.getByRole("menu", { name: "《渊海子平》 快捷菜单" })).toBeTruthy();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("menu", { name: "《渊海子平》 快捷菜单" })).toBeNull();
  });

  it("stacks multiple toasts with depth and expands stack on pointer enter", () => {
    function Trigger() {
      const toast = useAppToast();
      return (
        <button
          type="button"
          onClick={() => {
            toast("第一条提示", "info");
            toast("第二条提示", "success");
          }}
        >
          触发双提示
        </button>
      );
    }

    render(
      <AppToastProvider duration={8000}>
        <Trigger />
      </AppToastProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "触发双提示" }));
    const deck = document.querySelector<HTMLElement>("[data-toast-stacked]");
    expect(deck?.dataset.toastStacked).toBe("true");
    expect(deck?.dataset.toastExpanded).toBe("false");

    fireEvent.mouseEnter(deck!);
    expect(deck?.dataset.toastExpanded).toBe("true");
  });

  it("reads live visualViewport bounds and clamps floating popovers inside visible area", () => {
    const originalVV = window.visualViewport;
    Object.defineProperty(window, "visualViewport", {
      configurable: true,
      value: { offsetLeft: 10, offsetTop: 20, width: 390, height: 500 },
    });
    const vp = readVisualViewportBounds();
    expect(vp).toEqual({ left: 10, top: 20, width: 390, height: 500, right: 400, bottom: 520 });

    const pos = boundedFloatingPosition(
      { left: 320, right: 380, top: 470, bottom: 505 },
      { width: 220, height: 140 },
      vp,
      { margin: 12, flipX: true, flipY: true },
    );
    expect(pos.left).toBeGreaterThanOrEqual(vp.left + 12);
    expect(pos.left + 220).toBeLessThanOrEqual(vp.right - 12);
    expect(pos.top).toBeGreaterThanOrEqual(vp.top + 12);
    expect(pos.top + 140).toBeLessThanOrEqual(vp.bottom - 12);

    Object.defineProperty(window, "visualViewport", { configurable: true, value: originalVV });
  });

  it("tags ultra-wide and ultra-narrow viewport datasets for content-aware polish", () => {
    applyFoldViewportToDocument(computeFoldViewportState({ width: 1920, height: 1080 }));
    expect(document.documentElement.dataset.viewportWide).toBe("ultra");
    expect(document.documentElement.dataset.viewportNarrow).toBeUndefined();

    applyFoldViewportToDocument(computeFoldViewportState({ width: 360, height: 740 }));
    expect(document.documentElement.dataset.viewportWide).toBeUndefined();
    expect(document.documentElement.dataset.viewportNarrow).toBe("compact");

    applyFoldViewportToDocument(computeFoldViewportState({ width: 1280, height: 800 }));
    expect(document.documentElement.dataset.viewportWide).toBeUndefined();
    expect(document.documentElement.dataset.viewportNarrow).toBeUndefined();
  });
});
