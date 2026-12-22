import { useState } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { domMax, LazyMotion, MotionConfig } from "motion/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  MotionCollapse,
  MotionContentSwap,
  MotionDockedRail,
  MotionOverlaySheet,
  MotionSharedPill,
  MotionSideDrawer,
} from "../src/components/motion/MotionPrimitives";
import {
  STUDY_CONTENT_EASE,
  STUDY_DRAWER_SPRING,
  STUDY_PANEL_SPRING,
  STUDY_PILL_SPRING,
} from "../src/design/motion";
import { QuietStudySidebar } from "../src/shell/QuietStudySidebar";

function wrapMotion(ui: React.ReactElement) {
  return (
    <LazyMotion features={domMax}>
      <MotionConfig reducedMotion="never">{ui}</MotionConfig>
    </LazyMotion>
  );
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.style.overflow = "";
  document.body.style.paddingRight = "";
});

describe("MotionPrimitives — Apple Study critical-damping motion system", () => {
  it("defines critically-damped Apple Study springs with zero rubbery bounce", () => {
    for (const spring of [STUDY_DRAWER_SPRING, STUDY_PANEL_SPRING, STUDY_PILL_SPRING]) {
      expect(spring.zeta).toBeGreaterThanOrEqual(0.9);
      expect(spring.zeta).toBeLessThanOrEqual(1);
      expect(spring.omega).toBeGreaterThanOrEqual(18);
      expect(spring.stiffness).toBeCloseTo(spring.omega * spring.omega * spring.mass, 1);
      expect(spring.damping).toBeCloseTo(2 * spring.zeta * spring.omega * spring.mass, 1);
    }
    expect(STUDY_CONTENT_EASE).toEqual([0.22, 1, 0.36, 1]);
  });

  it("MotionSideDrawer portals left/right drawers, locks scroll, and dismisses via backdrop or Escape", async () => {
    const onClose = vi.fn();
    const { rerender } = render(
      wrapMotion(
        <MotionSideDrawer
          open
          side="left"
          width="min(82vw, 340px)"
          ariaLabel="古籍目录"
          testId="test-side-drawer"
          onClose={onClose}
        >
          <div>目录内容</div>
        </MotionSideDrawer>,
      ),
    );

    const dialog = screen.getByTestId("test-side-drawer");
    expect(dialog).toHaveAttribute("role", "dialog");
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(dialog).toHaveClass("xy-motion-drawer-panel--left");
    expect(dialog.style.width).toBe("min(82vw, 340px)");
    expect(document.body.style.overflow).toBe("hidden");

    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);

    const backdrop = document.querySelector(".xy-motion-drawer-backdrop") as HTMLElement;
    expect(backdrop).not.toBeNull();
    fireEvent.click(backdrop);
    expect(onClose).toHaveBeenCalledTimes(2);

    rerender(
      wrapMotion(
        <MotionSideDrawer
          open={false}
          side="left"
          ariaLabel="古籍目录"
          testId="test-side-drawer"
          onClose={onClose}
        >
          <div>目录内容</div>
        </MotionSideDrawer>,
      ),
    );
    await waitFor(() => {
      expect(screen.queryByTestId("test-side-drawer")).not.toBeInTheDocument();
    });
    expect(document.body.style.overflow).toBe("");
  });

  it("MotionDockedRail preserves fixed inner rail width to avoid text squishing on desktop", async () => {
    const { rerender } = render(
      wrapMotion(
        <MotionDockedRail open width={256} side="left">
          <nav>卷目列表</nav>
        </MotionDockedRail>,
      ),
    );

    const inner = document.querySelector(".xy-motion-rail-inner") as HTMLElement;
    expect(inner).not.toBeNull();
    expect(inner.style.width).toBe("256px");
    expect(screen.getByText("卷目列表")).toBeInTheDocument();

    rerender(
      wrapMotion(
        <MotionDockedRail open={false} width={256} side="left">
          <nav>卷目列表</nav>
        </MotionDockedRail>,
      ),
    );
    await waitFor(() => {
      expect(screen.queryByText("卷目列表")).not.toBeInTheDocument();
    });
  });

  it("MotionOverlaySheet opens as modal dialog and handles Escape dismissal", async () => {
    const onClose = vi.fn();
    render(
      wrapMotion(
        <MotionOverlaySheet open ariaLabel="典史全库搜索" testId="test-overlay" onClose={onClose}>
          <input aria-label="关键词" />
        </MotionOverlaySheet>,
      ),
    );

    expect(screen.getByTestId("test-overlay")).toHaveAttribute("role", "dialog");
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("MotionCollapse expands and collapses accordion content cleanly", async () => {
    function Harness() {
      const [open, setOpen] = useState(false);
      return (
        <div>
          <button type="button" onClick={() => setOpen((v) => !v)}>
            切换纪元
          </button>
          <MotionCollapse open={open}>
            <p>轴心时代内容</p>
          </MotionCollapse>
        </div>
      );
    }

    render(wrapMotion(<Harness />));
    expect(screen.queryByText("轴心时代内容")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "切换纪元" }));
    expect(screen.getByText("轴心时代内容")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "切换纪元" }));
    await waitFor(() => {
      expect(screen.queryByText("轴心时代内容")).not.toBeInTheDocument();
    });
  });

  it("MotionSharedPill and MotionContentSwap render accessible layers across variants", () => {
    const { container } = render(
      wrapMotion(
        <div>
          <button type="button" className="relative">
            <MotionSharedPill layoutId="test-pill" variant="dock" />
            <span>书房</span>
          </button>
          <MotionContentSwap contentKey="ch-1">
            <article>章节正文</article>
          </MotionContentSwap>
        </div>,
      ),
    );

    const pill = container.querySelector(".xy-motion-pill-dock");
    expect(pill).not.toBeNull();
    expect(pill).toHaveAttribute("aria-hidden", "true");
    expect(screen.getByText("章节正文")).toBeInTheDocument();
  });

  it("QuietStudySidebar renders shared sliding pill on active space and toggles reopen button", async () => {
    const onNavigate = vi.fn();
    const onToggleCollapse = vi.fn();
    const { container, rerender } = render(
      wrapMotion(
        <QuietStudySidebar
          page="dianji"
          collapsed={false}
          onToggleCollapse={onToggleCollapse}
          onNavigate={onNavigate}
          onSelectAppearance={vi.fn()}
        />,
      ),
    );

    const activeNav = screen.getByRole("button", { name: "典籍" });
    expect(activeNav).toHaveAttribute("aria-current", "page");
    expect(activeNav.querySelector(".xy-study-nav-pill-bg")).not.toBeNull();
    expect(container.querySelector(".xy-study-theme-pill-bg")).not.toBeNull();

    rerender(
      wrapMotion(
        <QuietStudySidebar
          page="home"
          collapsed
          onToggleCollapse={onToggleCollapse}
          onNavigate={onNavigate}
          onSelectAppearance={vi.fn()}
        />,
      ),
    );
    expect(screen.getByRole("button", { name: "展开侧边栏" })).toBeInTheDocument();
  });
});
