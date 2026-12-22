import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resolveSkeletonLayout } from "../src/components/workbench/techniqueSkeletonLayout";
import { RouteTransitionVeil } from "../src/shell/RouteTransitionVeil";
import {
  registerPendingRouteChunk,
  resetPendingRouteChunksForTest,
} from "../src/shell/routeTransitionBus";

describe("RouteTransitionVeil 智能按需星轨缓冲过渡层", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    resetPendingRouteChunksForTest();
  });

  afterEach(() => {
    resetPendingRouteChunksForTest();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("初始挂载与热切（目标已就绪无待加载分包）不阻塞屏幕、不强制拉起遮罩，同时保留无障碍播报", () => {
    const view = render(<RouteTransitionVeil page="home" isDesktop />);
    expect(view.container.querySelector(".xy-route-veil")).toBeNull();

    view.rerender(<RouteTransitionVeil page="techniques" isDesktop />);
    expect(view.container.querySelector(".xy-route-veil")).toBeNull();
    expect(view.container.querySelector("[data-route-transition-live]")?.textContent).toContain("正在前往排盘");

    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(view.container.querySelector(".xy-route-veil")).toBeNull();
    expect(view.container.querySelector("[data-route-transition-live]")?.textContent).toBe("");
  });

  it("分包在 120ms 宽限窗口内快速完成加载时，不闪现全屏遮罩", () => {
    const view = render(<RouteTransitionVeil page="home" isDesktop />);
    const releaseChunk = registerPendingRouteChunk();

    view.rerender(<RouteTransitionVeil page="community" isDesktop />);
    expect(view.container.querySelector(".xy-route-veil")).toBeNull();

    act(() => {
      vi.advanceTimersByTime(80);
      releaseChunk();
    });
    expect(view.container.querySelector(".xy-route-veil")).toBeNull();

    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(view.container.querySelector(".xy-route-veil")).toBeNull();
  });

  it("目标页冷加载分包超过 120ms 尚未就绪时显现缓冲层并自动延展，就绪后平滑退场", () => {
    const view = render(<RouteTransitionVeil page="home" isDesktop />);
    const releaseChunk = registerPendingRouteChunk();

    view.rerender(<RouteTransitionVeil page="community" isDesktop />);
    expect(view.container.querySelector(".xy-route-veil")).toBeNull();

    act(() => {
      vi.advanceTimersByTime(130);
    });
    const veil = view.container.querySelector(".xy-route-veil");
    expect(veil).toBeInTheDocument();
    expect(veil).toHaveAttribute("data-phase", "active");
    expect(veil).toHaveAttribute("data-waiting-chunk", "true");
    expect(veil).toHaveAttribute("data-target-mode", "community");
    expect(veil).toHaveAttribute("data-surface", "desktop");
    expect(view.container.querySelector(".xy-route-label")?.textContent).toBe("星社");

    // Stays active while chunk remains pending well past min visible duration.
    act(() => {
      vi.advanceTimersByTime(900);
    });
    expect(view.container.querySelector(".xy-route-veil")).toHaveAttribute("data-phase", "active");
    expect(view.container.querySelector(".xy-route-veil")).toHaveAttribute("data-waiting-chunk", "true");

    act(() => {
      releaseChunk();
    });
    expect(view.container.querySelector(".xy-route-veil")).toHaveAttribute("data-phase", "exiting");

    act(() => {
      vi.advanceTimersByTime(180);
    });
    expect(view.container.querySelector(".xy-route-veil")).toBeNull();
    expect(view.container.querySelector("[data-route-transition-live]")?.textContent).toBe("");
  });

  it("同一主栏目内子路由切换不触发跨栏目缓冲，连续快速切换时立即打断旧过渡", () => {
    const view = render(<RouteTransitionVeil page="lidian" isDesktop={false} />);
    const releaseSlow = registerPendingRouteChunk();

    view.rerender(<RouteTransitionVeil page="planetarium" isDesktop={false} />);
    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(view.container.querySelector(".xy-route-veil")).toBeNull();

    // Switch to another top-level mode while slow chunk is pending -> veil activates after 120ms.
    view.rerender(<RouteTransitionVeil page="techniques" isDesktop={false} />);
    act(() => {
      vi.advanceTimersByTime(130);
    });
    expect(view.container.querySelector(".xy-route-label")?.textContent).toBe("排盘");
    expect(view.container.querySelector(".xy-route-veil")).toHaveAttribute("data-surface", "compact");

    // Interrupt by switching to a ready section (chunk clears) -> immediately drops stale veil.
    releaseSlow();
    view.rerender(<RouteTransitionVeil page="profile" isDesktop={false} />);
    expect(view.container.querySelector(".xy-route-veil")).toBeNull();
  });

  it("尊重 prefers-reduced-motion 并为星社提供专属 cards 骨架预设", () => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      media: query,
      matches: query === "(prefers-reduced-motion: reduce)",
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    const releaseChunk = registerPendingRouteChunk();
    const view = render(<RouteTransitionVeil page="home" isDesktop />);
    view.rerender(<RouteTransitionVeil page="lidian" isDesktop />);

    act(() => {
      vi.advanceTimersByTime(65);
    });
    expect(view.container.querySelector(".xy-route-veil")).toHaveAttribute("data-phase", "active");

    act(() => {
      vi.advanceTimersByTime(90);
      releaseChunk();
    });
    expect(view.container.querySelector(".xy-route-veil")).toHaveAttribute("data-phase", "exiting");

    act(() => {
      vi.advanceTimersByTime(90);
    });
    expect(view.container.querySelector(".xy-route-veil")).toBeNull();

    expect(resolveSkeletonLayout({ page: "community" })).toBe("cards");
  });
});
