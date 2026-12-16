import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resolveSkeletonLayout } from "../src/components/workbench/techniqueSkeletonLayout";
import { RouteTransitionVeil } from "../src/shell/RouteTransitionVeil";
import {
  registerPendingRouteChunk,
  resetPendingRouteChunksForTest,
} from "../src/shell/routeTransitionBus";

describe("RouteTransitionVeil 五大主栏目星轨缓冲过渡层", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    resetPendingRouteChunksForTest();
  });

  afterEach(() => {
    resetPendingRouteChunksForTest();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("初始挂载不显示缓冲层；在五大主栏目间切换时展示星轨微旋与目标名并在轻快节拍后自动退场", () => {
    const view = render(<RouteTransitionVeil page="home" isDesktop />);
    expect(view.container.querySelector(".xy-route-veil")).toBeNull();

    view.rerender(<RouteTransitionVeil page="techniques" isDesktop />);
    const veil = view.container.querySelector(".xy-route-veil");
    expect(veil).toBeInTheDocument();
    expect(veil).toHaveAttribute("data-phase", "active");
    expect(veil).toHaveAttribute("data-target-mode", "chart");
    expect(veil).toHaveAttribute("data-surface", "desktop");
    expect(view.container.querySelector(".xy-route-label")?.textContent).toBe("排盘");
    expect(view.container.querySelector("[data-route-transition-live]")?.textContent).toContain("正在前往排盘");

    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(view.container.querySelector(".xy-route-veil")).toHaveAttribute("data-phase", "exiting");

    act(() => {
      vi.advanceTimersByTime(240);
    });
    expect(view.container.querySelector(".xy-route-veil")).toBeNull();
    expect(view.container.querySelector("[data-route-transition-live]")?.textContent).toBe("");
  });

  it("同一主栏目内子路由切换（如 历典 -> 典籍 或 排盘大厅 -> 排盘结果）不触发跨栏目遮罩", () => {
    const view = render(<RouteTransitionVeil page="lidian" isDesktop />);
    view.rerender(<RouteTransitionVeil page="dianji" isDesktop />);
    expect(view.container.querySelector(".xy-route-veil")).toBeNull();

    view.rerender(<RouteTransitionVeil page="techniques" isDesktop />);
    expect(view.container.querySelector(".xy-route-veil")).toHaveAttribute("data-target-mode", "chart");

    act(() => {
      vi.advanceTimersByTime(600);
    });
    expect(view.container.querySelector(".xy-route-veil")).toBeNull();

    view.rerender(<RouteTransitionVeil page="chart" isDesktop />);
    expect(view.container.querySelector(".xy-route-veil")).toBeNull();
  });

  it("目标页冷加载分包尚未就绪时自动延展缓冲，分包就绪后平滑退场", () => {
    const view = render(<RouteTransitionVeil page="home" isDesktop />);
    const releaseChunk = registerPendingRouteChunk();

    view.rerender(<RouteTransitionVeil page="community" isDesktop />);
    const veil = view.container.querySelector(".xy-route-veil");
    expect(veil).toHaveAttribute("data-phase", "active");
    expect(veil).toHaveAttribute("data-waiting-chunk", "true");
    expect(view.container.querySelector(".xy-route-label")?.textContent).toBe("星社");

    // Even well past MIN_HOLD_MS (280ms), veil stays active while chunk is pending.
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
      vi.advanceTimersByTime(240);
    });
    expect(view.container.querySelector(".xy-route-veil")).toBeNull();
  });

  it("连续快速点击多个栏目时立即打断旧过渡并更新至最新目标，不发生残留或卡死", () => {
    const view = render(<RouteTransitionVeil page="home" isDesktop={false} />);

    view.rerender(<RouteTransitionVeil page="techniques" isDesktop={false} />);
    expect(view.container.querySelector(".xy-route-label")?.textContent).toBe("排盘");
    expect(view.container.querySelector(".xy-route-veil")).toHaveAttribute("data-surface", "compact");

    act(() => {
      vi.advanceTimersByTime(100);
    });
    view.rerender(<RouteTransitionVeil page="profile" isDesktop={false} />);
    expect(view.container.querySelector(".xy-route-label")?.textContent).toBe("档案");
    expect(view.container.querySelector(".xy-route-veil")).toHaveAttribute("data-phase", "active");

    // 200ms after second switch (300ms after first) must still be active for the second switch.
    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(view.container.querySelector(".xy-route-veil")).toHaveAttribute("data-phase", "active");

    act(() => {
      vi.advanceTimersByTime(120);
    });
    expect(view.container.querySelector(".xy-route-veil")).toHaveAttribute("data-phase", "exiting");

    act(() => {
      vi.advanceTimersByTime(240);
    });
    expect(view.container.querySelector(".xy-route-veil")).toBeNull();
  });

  it("尊重 prefers-reduced-motion 并为星社提供专属 cards 骨架预设", () => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      media: query,
      matches: query === "(prefers-reduced-motion: reduce)",
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    const view = render(<RouteTransitionVeil page="home" isDesktop />);
    view.rerender(<RouteTransitionVeil page="lidian" isDesktop />);
    expect(view.container.querySelector(".xy-route-veil")).toHaveAttribute("data-phase", "active");

    act(() => {
      vi.advanceTimersByTime(110);
    });
    expect(view.container.querySelector(".xy-route-veil")).toHaveAttribute("data-phase", "exiting");

    act(() => {
      vi.advanceTimersByTime(120);
    });
    expect(view.container.querySelector(".xy-route-veil")).toBeNull();

    expect(resolveSkeletonLayout({ page: "community" })).toBe("cards");
  });
});
