import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CanvasFloatControls } from "../src/components/workbench/CanvasFloatControls";
import { usePanZoomViewport } from "../src/hooks/usePanZoomViewport";

function PanZoomHarness({
  onNow,
  onQuickAsk,
  showScale = false,
}: {
  onNow?: () => void;
  onQuickAsk?: () => void;
  showScale?: boolean;
}) {
  const { viewportRef, contentRef, zoomed, scale, resetView, viewportEvents } = usePanZoomViewport(true, "test-board");
  return (
    <div style={{ position: "relative", width: 320, height: 320 }}>
      <div
        data-testid="pz-viewport"
        ref={viewportRef}
        tabIndex={0}
        {...viewportEvents}
      >
        <div data-testid="pz-content" ref={contentRef}>
          <span data-testid="pz-scale">{scale.toFixed(2)}</span>
        </div>
      </div>
      <CanvasFloatControls
        zoomed={zoomed}
        scale={showScale ? scale : undefined}
        onResetZoom={() => resetView(true)}
        onNow={onNow}
        onQuickAsk={onQuickAsk}
      />
    </div>
  );
}

function setupGeometry(viewport: HTMLElement, content: HTMLElement, width = 320, height = 320) {
  Object.defineProperties(viewport, {
    clientWidth: { configurable: true, value: width },
    clientHeight: { configurable: true, value: height },
  });
  Object.defineProperties(content, {
    offsetWidth: { configurable: true, value: width },
    offsetHeight: { configurable: true, value: height },
  });
  vi.spyOn(viewport, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, width, height));
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("usePanZoomViewport & CanvasFloatControls", () => {
  it("supports adaptive touch-action, two-finger pinch zoom anchored at midpoint, two-finger pan, and rubber-band snap-back", () => {
    const view = render(<PanZoomHarness onNow={vi.fn()} onQuickAsk={vi.fn()} />);
    const viewport = screen.getByTestId("pz-viewport");
    const content = screen.getByTestId("pz-content");
    setupGeometry(viewport, content);

    // At 1x single-finger allows normal vertical scrolling
    expect(viewport.style.touchAction).toBe("pan-y");
    expect(screen.queryByRole("button", { name: "回正" })).toBeNull();

    // Two-finger pinch down at distance 100 centered at (200, 160) -> offset (+40, 0) from center (160, 160)
    fireEvent.pointerDown(viewport, { pointerId: 1, pointerType: "touch", isPrimary: true, clientX: 150, clientY: 160 });
    fireEvent.pointerDown(viewport, { pointerId: 2, pointerType: "touch", isPrimary: false, clientX: 250, clientY: 160 });
    expect(viewport).toHaveAttribute("data-pinching", "true");
    expect(viewport.style.touchAction).toBe("none");

    // Spread fingers to distance 200 (2x zoom) and pan midpoint +20px X -> (220, 160)
    fireEvent.pointerMove(viewport, { pointerId: 1, pointerType: "touch", clientX: 120, clientY: 160 });
    fireEvent.pointerMove(viewport, { pointerId: 2, pointerType: "touch", clientX: 320, clientY: 160 });

    expect(viewport).toHaveAttribute("data-zoomed", "true");
    expect(Number(screen.getByTestId("pz-scale").textContent)).toBeCloseTo(2, 1);
    expect(content.style.transform).toContain("scale(2)");
    // Midpoint moved +20 while scaling 2x around +40 -> requested x = 60 - 40*2 = -20
    expect(content.style.transform).toContain("translate3d(-20px, 0px, 0px)");

    // Release pinch
    fireEvent.pointerUp(viewport, { pointerId: 2, pointerType: "touch", clientX: 320, clientY: 160 });
    fireEvent.pointerUp(viewport, { pointerId: 1, pointerType: "touch", clientX: 120, clientY: 160 });
    expect(viewport).not.toHaveAttribute("data-pinching");
    expect(viewport.style.touchAction).toBe("none");

    // Drag way past boundary to trigger rubber-band damping, then snap back within clamped limit on release
    // Limit at 2x on 320px box = (640 - 320)/2 + 4 = 164px
    fireEvent.pointerDown(viewport, { pointerId: 3, pointerType: "touch", isPrimary: true, clientX: 160, clientY: 160 });
    fireEvent.pointerMove(viewport, { pointerId: 3, pointerType: "touch", clientX: 500, clientY: 160 });
    const elasticMatch = /translate3d\(([-\d.]+)px,/.exec(content.style.transform)!;
    const elasticX = Number(elasticMatch[1]);
    expect(elasticX).toBeGreaterThan(164);
    expect(elasticX).toBeLessThan(320);

    fireEvent.pointerUp(viewport, { pointerId: 3, pointerType: "touch", clientX: 500, clientY: 160 });
    const settledMatch = /translate3d\(([-\d.]+)px,/.exec(content.style.transform)!;
    expect(Number(settledMatch[1])).toBeCloseTo(164, 1);

    // Click 回正 capsule to return cleanly to 1x
    const resetBtn = screen.getByRole("button", { name: "回正" });
    expect(resetBtn).toBeVisible();
    fireEvent.click(resetBtn);
    expect(viewport).not.toHaveAttribute("data-zoomed");
    expect(viewport.style.touchAction).toBe("pan-y");
    expect(content.style.transform).toBe("");
    view.unmount();
  });

  it("toggles 1x <-> 2x centered on double-tap and skips animation under prefers-reduced-motion", () => {
    let reduced = false;
    vi.stubGlobal("matchMedia", (q: string) => ({
      media: q,
      matches: reduced && q === "(prefers-reduced-motion: reduce)",
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    const nowSpy = vi.spyOn(Date, "now");
    let clock = 1000;
    nowSpy.mockImplementation(() => clock);

    const view = render(<PanZoomHarness />);
    const viewport = screen.getByTestId("pz-viewport");
    const content = screen.getByTestId("pz-content");
    setupGeometry(viewport, content);

    // Double-tap at (220, 120) -> anchor (+60, -40)
    fireEvent.pointerDown(viewport, { pointerId: 1, pointerType: "touch", clientX: 220, clientY: 120 });
    fireEvent.pointerUp(viewport, { pointerId: 1, pointerType: "touch", clientX: 220, clientY: 120 });
    clock = 1150;
    fireEvent.pointerDown(viewport, { pointerId: 1, pointerType: "touch", clientX: 220, clientY: 120 });
    fireEvent.pointerUp(viewport, { pointerId: 1, pointerType: "touch", clientX: 220, clientY: 120 });

    expect(viewport).toHaveAttribute("data-zoomed", "true");
    expect(content).toHaveAttribute("data-zoom-animating", "true");
    expect(content.style.transform).toBe("translate3d(-60px, 40px, 0px) scale(2)");

    // Second double-tap toggles back to 1x with reduced motion jumping immediately
    reduced = true;
    clock = 1600;
    fireEvent.pointerDown(viewport, { pointerId: 2, pointerType: "touch", clientX: 220, clientY: 120 });
    fireEvent.pointerUp(viewport, { pointerId: 2, pointerType: "touch", clientX: 220, clientY: 120 });
    clock = 1750;
    fireEvent.pointerDown(viewport, { pointerId: 2, pointerType: "touch", clientX: 220, clientY: 120 });
    fireEvent.pointerUp(viewport, { pointerId: 2, pointerType: "touch", clientX: 220, clientY: 120 });

    expect(viewport).not.toHaveAttribute("data-zoomed");
    expect(content).not.toHaveAttribute("data-zoom-animating");
    expect(content.style.transform).toBe("");
    view.unmount();
  });

  it("renders [data-canvas-glass] corner capsule with 此刻 and ✦ 问此盘 slots", () => {
    const onNow = vi.fn();
    const onQuickAsk = vi.fn();
    render(<PanZoomHarness onNow={onNow} onQuickAsk={onQuickAsk} />);
    const toolbar = screen.getByRole("toolbar", { name: "画布快捷控制" });
    expect(toolbar).toHaveAttribute("data-canvas-glass", "dense");
    fireEvent.click(screen.getByRole("button", { name: "此刻" }));
    fireEvent.click(screen.getByRole("button", { name: /问此盘/ }));
    expect(onNow).toHaveBeenCalledOnce();
    expect(onQuickAsk).toHaveBeenCalledOnce();
  });

  it("smart double-tap zooms mild pinch (<1.75x) up to 2x at anchor, resets >=1.75x, and shows zoom percentage in reset pill", () => {
    const nowSpy = vi.spyOn(Date, "now");
    let clock = 2000;
    nowSpy.mockImplementation(() => clock);

    const view = render(<PanZoomHarness showScale />);
    const viewport = screen.getByTestId("pz-viewport");
    const content = screen.getByTestId("pz-content");
    setupGeometry(viewport, content);

    // Mild two-finger pinch to 1.2x (dist 100 -> 120)
    fireEvent.pointerDown(viewport, { pointerId: 1, pointerType: "touch", clientX: 110, clientY: 160 });
    fireEvent.pointerDown(viewport, { pointerId: 2, pointerType: "touch", clientX: 210, clientY: 160 });
    fireEvent.pointerMove(viewport, { pointerId: 1, pointerType: "touch", clientX: 100, clientY: 160 });
    fireEvent.pointerMove(viewport, { pointerId: 2, pointerType: "touch", clientX: 220, clientY: 160 });
    fireEvent.pointerUp(viewport, { pointerId: 2, pointerType: "touch", clientX: 220, clientY: 160 });
    fireEvent.pointerUp(viewport, { pointerId: 1, pointerType: "touch", clientX: 100, clientY: 160 });

    expect(Number(screen.getByTestId("pz-scale").textContent)).toBeCloseTo(1.2, 1);
    const mildResetBtn = screen.getByRole("button", { name: "回正" });
    expect(mildResetBtn).toHaveTextContent("120% · 回正");

    // Double-tap while at 1.2x (<1.75x) smartly zooms up to 2.0x instead of collapsing to 1x
    clock = 2400;
    fireEvent.pointerDown(viewport, { pointerId: 3, pointerType: "touch", clientX: 200, clientY: 160 });
    fireEvent.pointerUp(viewport, { pointerId: 3, pointerType: "touch", clientX: 200, clientY: 160 });
    clock = 2520;
    fireEvent.pointerDown(viewport, { pointerId: 3, pointerType: "touch", clientX: 200, clientY: 160 });
    fireEvent.pointerUp(viewport, { pointerId: 3, pointerType: "touch", clientX: 200, clientY: 160 });

    expect(Number(screen.getByTestId("pz-scale").textContent)).toBeCloseTo(2, 1);
    expect(screen.getByRole("button", { name: "回正" })).toHaveTextContent("200% · 回正");

    // Second double-tap at >=1.75x resets cleanly to 1x
    clock = 3000;
    fireEvent.pointerDown(viewport, { pointerId: 4, pointerType: "touch", clientX: 200, clientY: 160 });
    fireEvent.pointerUp(viewport, { pointerId: 4, pointerType: "touch", clientX: 200, clientY: 160 });
    clock = 3120;
    fireEvent.pointerDown(viewport, { pointerId: 4, pointerType: "touch", clientX: 200, clientY: 160 });
    fireEvent.pointerUp(viewport, { pointerId: 4, pointerType: "touch", clientX: 200, clientY: 160 });

    expect(viewport).not.toHaveAttribute("data-zoomed");
    expect(screen.queryByRole("button", { name: "回正" })).toBeNull();
    view.unmount();
  });
});
