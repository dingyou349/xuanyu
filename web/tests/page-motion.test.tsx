import React, { useRef } from "react";
import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { usePageMotion, type PageMotionMode } from "../src/hooks/usePageMotion";

function MotionFixture({ viewKey, mode }: { viewKey: string; mode?: PageMotionMode }) {
  const ref = useRef<HTMLDivElement>(null);
  usePageMotion(ref, viewKey, mode);
  return <div ref={ref} data-testid="motion-stage">{viewKey}</div>;
}

function stubViewport({ compact, reduced }: { compact: boolean; reduced: boolean }) {
  vi.stubGlobal("matchMedia", (q: string) => ({
    media: q,
    matches: q.includes("max-width: 1023px")
      ? compact
      : q.includes("prefers-reduced-motion: reduce")
        ? reduced
        : false,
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
});

describe("usePageMotion", () => {
  it("runs distinct push / pop / tab transitions on compact viewports", () => {
    stubViewport({ compact: true, reduced: false });
    const animateMock = vi.fn(() => ({ cancel: vi.fn(), finished: Promise.resolve() } as any));

    const view = render(<MotionFixture viewKey="lidian" mode="tab" />);
    const el = screen.getByTestId("motion-stage");
    el.animate = animateMock;
    el.style.setProperty("--xy-primary-nav-motion", "260ms");
    el.style.setProperty("--xy-base", "240ms");
    el.style.setProperty("--xy-fast", "160ms");
    el.style.setProperty("--xy-ease", "cubic-bezier(0.22, 1, 0.36, 1)");

    view.rerender(<MotionFixture viewKey="xuanshi" mode="push" />);
    expect(animateMock).toHaveBeenCalled();
    expect(el.dataset.pageMotion).toBe("push");

    view.rerender(<MotionFixture viewKey="lidian" mode="pop" />);
    expect(el.dataset.pageMotion).toBe("pop");

    view.rerender(<MotionFixture viewKey="home" mode="tab" />);
    expect(el.dataset.pageMotion).toBe("tab");
  });

  it("skips page motion cleanly when prefers-reduced-motion: reduce is set", () => {
    stubViewport({ compact: true, reduced: true });
    const animateMock = vi.fn();

    const view = render(<MotionFixture viewKey="home" mode="tab" />);
    const el = screen.getByTestId("motion-stage");
    el.animate = animateMock;

    view.rerender(<MotionFixture viewKey="xuanshi" mode="push" />);
    expect(animateMock).not.toHaveBeenCalled();
    expect(el.dataset.pageMotion).toBeUndefined();
  });
});
