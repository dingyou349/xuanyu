import React, { useRef } from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useEdgeBackSwipe } from "../src/hooks/useEdgeBackSwipe";
import { AppShell } from "../src/shell/AppShell";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

function EdgeSwipeFixture({
  enabled = true,
  onBack,
}: {
  enabled?: boolean;
  onBack: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEdgeBackSwipe(ref, { enabled, onBack, edgeWidth: 32, triggerDistance: 84 });

  return (
    <div
      ref={ref}
      data-testid="swipe-host"
      style={{ width: 390, height: 600 }}
    >
      <div data-testid="ignore-zone" data-edge-swipe-ignore="true">ignored</div>
      <div data-testid="zoomed-wheel" data-zoomed="true">zoomed</div>
      <div data-testid="h-scroller" style={{ width: 200, overflowX: "auto" }}>
        wide content
      </div>
    </div>
  );
}

function mockRect(el: Element) {
  vi.spyOn(el, "getBoundingClientRect").mockReturnValue({
    x: 0,
    y: 0,
    left: 0,
    top: 0,
    right: 390,
    bottom: 600,
    width: 390,
    height: 600,
    toJSON: () => ({}),
  } as DOMRect);
}

describe("useEdgeBackSwipe", () => {
  it("triggers onBack when swiping horizontally from left 32px edge past threshold", () => {
    const onBack = vi.fn();
    render(<EdgeSwipeFixture onBack={onBack} />);
    const host = screen.getByTestId("swipe-host");
    mockRect(host);

    fireEvent.touchStart(host, { touches: [{ clientX: 14, clientY: 180 }] });
    fireEvent.touchMove(host, { touches: [{ clientX: 40, clientY: 182 }] });
    fireEvent.touchMove(host, { touches: [{ clientX: 112, clientY: 184 }] });
    expect(host.style.transform).toContain("translate3d(98px");

    fireEvent.touchEnd(host);
    expect(onBack).toHaveBeenCalledTimes(1);
    expect(host.style.transform).toBe("");
  });

  it("ignores touches starting beyond 32px or vertical scrolls", () => {
    const onBack = vi.fn();
    render(<EdgeSwipeFixture onBack={onBack} />);
    const host = screen.getByTestId("swipe-host");
    mockRect(host);

    fireEvent.touchStart(host, { touches: [{ clientX: 60, clientY: 200 }] });
    fireEvent.touchMove(host, { touches: [{ clientX: 180, clientY: 202 }] });
    fireEvent.touchEnd(host);
    expect(onBack).not.toHaveBeenCalled();

    fireEvent.touchStart(host, { touches: [{ clientX: 12, clientY: 200 }] });
    fireEvent.touchMove(host, { touches: [{ clientX: 16, clientY: 245 }] });
    fireEvent.touchMove(host, { touches: [{ clientX: 120, clientY: 250 }] });
    fireEvent.touchEnd(host);
    expect(onBack).not.toHaveBeenCalled();
  });

  it("ignores gestures inside data-edge-swipe-ignore, zoomed charts, and active horizontal scrollers", () => {
    const onBack = vi.fn();
    render(<EdgeSwipeFixture onBack={onBack} />);
    const host = screen.getByTestId("swipe-host");
    mockRect(host);

    for (const id of ["ignore-zone", "zoomed-wheel"]) {
      const target = screen.getByTestId(id);
      fireEvent.touchStart(target, { touches: [{ clientX: 10, clientY: 100 }] });
      fireEvent.touchMove(target, { touches: [{ clientX: 120, clientY: 100 }] });
      fireEvent.touchEnd(target);
    }

    const scroller = screen.getByTestId("h-scroller");
    Object.defineProperty(scroller, "scrollWidth", { value: 600 });
    Object.defineProperty(scroller, "clientWidth", { value: 200 });
    Object.defineProperty(scroller, "scrollLeft", { value: 24 });
    fireEvent.touchStart(scroller, { touches: [{ clientX: 10, clientY: 100 }] });
    fireEvent.touchMove(scroller, { touches: [{ clientX: 120, clientY: 100 }] });
    fireEvent.touchEnd(scroller);

    expect(onBack).not.toHaveBeenCalled();
  });

  it("commits via release velocity, cancels after pause, and slides out before onBack when animate exists", () => {
    let now = 1000;
    vi.spyOn(performance, "now").mockImplementation(() => now);
    const onBack = vi.fn();
    render(<EdgeSwipeFixture onBack={onBack} />);
    const host = screen.getByTestId("swipe-host");
    mockRect(host);

    // 停顿超过 120ms 且未达 84px 阈值时取消返回，不触发 onBack
    fireEvent.touchStart(host, { touches: [{ clientX: 12, clientY: 180 }] });
    now = 1020;
    fireEvent.touchMove(host, { touches: [{ clientX: 30, clientY: 180 }] });
    now = 1060;
    fireEvent.touchMove(host, { touches: [{ clientX: 60, clientY: 180 }] });
    expect(host.getAttribute("data-edge-swiping")).toBe("true");
    now = 1260;
    fireEvent.touchEnd(host);
    expect(onBack).not.toHaveBeenCalled();

    // 末段快速轻扫（48px / 30ms = 1.6 px/ms >= 0.35）触发 animate 滑出后调用 onBack
    let finishAnim: (() => void) | null = null;
    const animateSpy = vi.fn(() => ({
      cancel: vi.fn(),
      set onfinish(cb: (() => void) | null) {
        finishAnim = cb;
      },
    })) as unknown as typeof host.animate;
    host.animate = animateSpy;

    now = 2000;
    fireEvent.touchStart(host, { touches: [{ clientX: 10, clientY: 180 }] });
    now = 2020;
    fireEvent.touchMove(host, { touches: [{ clientX: 28, clientY: 180 }] });
    now = 2050;
    fireEvent.touchMove(host, { touches: [{ clientX: 58, clientY: 180 }] });
    fireEvent.touchEnd(host);

    expect(animateSpy).toHaveBeenCalledTimes(1);
    expect(onBack).not.toHaveBeenCalled();
    act(() => {
      finishAnim?.();
    });
    expect(onBack).toHaveBeenCalledTimes(1);
    expect(host.getAttribute("data-edge-swiping")).toBeNull();
  });

  it("respects prefers-reduced-motion by skipping slide transform and animate", () => {
    vi.stubGlobal("matchMedia", (q: string) => ({
      matches: q.includes("prefers-reduced-motion"),
      media: q,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: () => true,
    }));
    const onBack = vi.fn();
    render(<EdgeSwipeFixture onBack={onBack} />);
    const host = screen.getByTestId("swipe-host");
    mockRect(host);
    const animateSpy = vi.fn();
    host.animate = animateSpy as unknown as typeof host.animate;

    fireEvent.touchStart(host, { touches: [{ clientX: 12, clientY: 180 }] });
    fireEvent.touchMove(host, { touches: [{ clientX: 112, clientY: 180 }] });
    expect(host.getAttribute("data-edge-swiping")).toBe("true");
    expect(host.style.transform).toBe("");

    fireEvent.touchEnd(host);
    expect(animateSpy).not.toHaveBeenCalled();
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it("renders left-edge back affordance in AppShell push-stack compact mode and tracks progress", () => {
    vi.stubGlobal("matchMedia", (q: string) => ({
      matches: q === "(max-width: 1023px)" || q === "(max-width: 767px)",
      media: q,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: () => true,
    }));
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
      >
        <div>chart</div>
      </AppShell>,
    );
    const main = screen.getByRole("main");
    mockRect(main);
    const indicator = view.container.querySelector(".xy-edge-back-indicator");
    expect(indicator).toBeInTheDocument();
    expect(indicator).toHaveAttribute("data-active", "false");

    fireEvent.touchStart(main, { touches: [{ clientX: 12, clientY: 180 }] });
    fireEvent.touchMove(main, { touches: [{ clientX: 112, clientY: 182 }] });
    expect(indicator).toHaveAttribute("data-active", "true");
    expect(indicator).toHaveAttribute("data-ready", "true");

    fireEvent.touchEnd(main);
    expect(onEdgeBack).toHaveBeenCalledTimes(1);
  });
});
