import { act, fireEvent, render, screen } from "@testing-library/react";
import { useRef } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  applyFoldViewportToDocument,
  computeFoldViewportState,
  parseFoldPreviewQuery,
} from "../src/design/foldableLayout";
import { useFoldContinuity } from "../src/hooks/useFoldViewport";
import { AppShell } from "../src/shell/AppShell";

function mockViewportWidth(width: number, height = 820) {
  Object.defineProperty(window, "innerWidth", { value: width, configurable: true });
  Object.defineProperty(window, "innerHeight", { value: height, configurable: true });
  vi.stubGlobal("matchMedia", (query: string) => {
    let matches = false;
    const minM = /^\(min-width:\s*(\d+)px\)$/.exec(query.trim());
    const maxM = /^\(max-width:\s*(\d+)px\)$/.exec(query.trim());
    if (minM) matches = width >= Number(minM[1]);
    else if (maxM) matches = width <= Number(maxM[1]);
    return {
      media: query,
      matches,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: () => true,
    };
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("折叠屏双维断点与姿态引擎（HarmonyOS 一多 × Apple Size Class × W3C）", () => {
  it("准确识别 Pura X / iPhone Duo / Mate X / Mate XT / 桌面全矩阵形态", () => {
    const cases = [
      { name: "Pura X 外屏", w: 326, h: 326, widthBp: "sm", aspectBp: "md", form: "cover-square", nav: "mobile-compact", short: true },
      { name: "直板手机", w: 390, h: 844, widthBp: "sm", aspectBp: "lg", form: "phone", nav: "mobile", short: false },
      { name: "Pura X 16:10 阔内屏竖屏", w: 440, h: 707, widthBp: "sm", aspectBp: "lg", form: "phone-wide", nav: "mobile", short: false },
      { name: "iPhone Duo 外屏横屏", w: 594, h: 382, widthBp: "sm", aspectBp: "sm", form: "compact-landscape", nav: "mobile-compact", short: true },
      { name: "Pura X 内屏横屏", w: 707, h: 440, widthBp: "md", aspectBp: "sm", form: "compact-landscape", nav: "rail", short: true },
      { name: "iPhone Duo 内屏竖屏", w: 669, h: 867, widthBp: "md", aspectBp: "lg", form: "fold-inner-portrait", nav: "rail", short: false },
      { name: "Mate X 双折叠展开态", w: 760, h: 820, widthBp: "md", aspectBp: "md", form: "fold-inner-portrait", nav: "rail", short: false },
      { name: "iPhone Duo 内屏横屏", w: 951, h: 585, widthBp: "lg", aspectBp: "sm", form: "fold-inner-landscape", nav: "rail", short: false },
      { name: "Mate XT 三折叠全展开", w: 1120, h: 740, widthBp: "xl", aspectBp: "sm", form: "trifold-wide", nav: "rail-collapsible", short: false },
      { name: "桌面宽屏", w: 1440, h: 900, widthBp: "xxl", aspectBp: "sm", form: "desktop", nav: "sidebar", short: false },
    ] as const;

    for (const item of cases) {
      const state = computeFoldViewportState({ width: item.w, height: item.h });
      expect(state.widthBp, item.name).toBe(item.widthBp);
      expect(state.aspectBp, item.name).toBe(item.aspectBp);
      expect(state.formFactor, item.name).toBe(item.form);
      expect(state.navMode, item.name).toBe(item.nav);
      expect(state.shortViewport, item.name).toBe(item.short);
      expect(state.posture, item.name).toBe("continuous");
    }
  });

  it("支持 W3C viewportSegments 书本态 / 悬停态折痕坐标与 URL 预览参数", () => {
    const book = computeFoldViewportState({
      width: 760,
      height: 820,
      viewportSegments: [
        { left: 0, top: 0, width: 368, height: 820 },
        { left: 392, top: 0, width: 368, height: 820 },
      ],
    });
    expect(book.posture).toBe("book");
    expect(book.segments).toEqual({
      orientation: "horizontal",
      firstSize: 368,
      secondSize: 368,
      hingeSize: 24,
      hingeOffset: 368,
    });

    const tabletop = computeFoldViewportState({
      width: 760,
      height: 820,
      viewportSegments: [
        { left: 0, top: 0, width: 760, height: 396 },
        { left: 0, top: 424, width: 760, height: 396 },
      ],
    });
    expect(tabletop.posture).toBe("tabletop");
    expect(tabletop.segments).toEqual({
      orientation: "vertical",
      firstSize: 396,
      secondSize: 396,
      hingeSize: 28,
      hingeOffset: 396,
    });

    const preview = parseFoldPreviewQuery("?fold_posture=book&fold_hinge=28");
    expect(preview).toEqual({ previewPosture: "book", previewHingePx: 28 });

    applyFoldViewportToDocument(book);
    const root = document.documentElement;
    expect(root.dataset.foldPosture).toBe("book");
    expect(root.dataset.bpW).toBe("md");
    expect(root.dataset.bpH).toBe("md");
    expect(root.style.getPropertyValue("--xy-seg-left-w")).toBe("368px");
    expect(root.style.getPropertyValue("--xy-seg-hinge-w")).toBe("24px");
    expect(root.style.getPropertyValue("--xy-seg-right-w")).toBe("368px");
  });
});

describe("AppShell 折叠屏分层侧轨与展开连续性", () => {
  it("Mate X 双折叠（760×820）挂载 68px 悬浮玻璃图标轨，隐藏移动底栏并支持浮层展开", () => {
    mockViewportWidth(760, 820);
    const view = render(
      <AppShell
        page="techniques"
        onNavigate={vi.fn()}
        onMore={vi.fn()}
        moreOpen={false}
        onCloseMore={vi.fn()}
        showFooter={false}
      >
        <div data-testid="page-body">chart</div>
      </AppShell>,
    );

    const shell = view.container.querySelector(".xy-shell");
    expect(shell).toHaveClass("is-fold-rail", "has-icon-rail");
    expect(view.container.querySelector(".xy-study-rail-slot")).toHaveClass("is-icon-rail");
    expect(view.container.querySelector(".xy-mobile-bar")).toBeNull();
    expect(view.container.querySelector(".xy-ios-dock-wrap")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "展开侧边栏" }));
    expect(view.container.querySelector(".xy-study-rail-slot")).toHaveClass("is-overlay-open");
    expect(view.container.querySelector(".xy-study-rail-scrim")).toBeTruthy();

    fireEvent.click(view.container.querySelector(".xy-study-rail-scrim")!);
    expect(view.container.querySelector(".xy-study-rail-slot")).toHaveClass("is-icon-rail");
    expect(view.container.querySelector(".xy-study-rail-scrim")).toBeNull();
  });

  it("Mate XT 三折叠 / 中等桌面（1120×740）默认图标轨，展开以浮层抽屉覆盖不挤压右侧盘面并支持遮罩或按钮收起", () => {
    mockViewportWidth(1120, 740);
    const view = render(
      <AppShell
        page="techniques"
        sidebarCollapsed
        onToggleSidebar={vi.fn()}
        onNavigate={vi.fn()}
        onMore={vi.fn()}
        moreOpen={false}
        onCloseMore={vi.fn()}
        showFooter={false}
      >
        <div>trifold</div>
      </AppShell>,
    );

    const slot = view.container.querySelector(".xy-study-rail-slot");
    expect(slot).toHaveClass("is-icon-rail");
    expect(slot).not.toHaveClass("is-overlay-open");

    fireEvent.click(screen.getByRole("button", { name: "展开侧边栏" }));
    expect(slot).not.toHaveClass("is-icon-rail");
    expect(slot).toHaveClass("is-overlay-open");
    expect(view.container.querySelector(".xy-study-rail-scrim")).toBeTruthy();
    expect(screen.getByRole("button", { name: "收起侧栏进入纯阅读" })).toBeInTheDocument();

    fireEvent.click(view.container.querySelector(".xy-study-rail-scrim")!);
    expect(slot).toHaveClass("is-icon-rail");
    expect(slot).not.toHaveClass("is-overlay-open");

    fireEvent.click(screen.getByRole("button", { name: "展开侧边栏" }));
    expect(slot).toHaveClass("is-overlay-open");
    fireEvent.click(screen.getByRole("button", { name: "收起侧栏进入纯阅读" }));
    expect(slot).toHaveClass("is-icon-rail");
  });

  it("useFoldContinuity 在折叠态切换时保持滚动进度连续", () => {
    const originalRaf = window.requestAnimationFrame;
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => {
      cb(0);
      return 1;
    });
    try {
      function ScrollDemo({ sig }: { sig: string }) {
        const ref = useRef<HTMLDivElement>(null);
        useFoldContinuity(ref, sig);
        return <div ref={ref} data-testid="scroller" />;
      }

      const view = render(<ScrollDemo sig="sm:phone:continuous" />);
      const scroller = view.getByTestId("scroller");
      Object.defineProperty(scroller, "scrollHeight", { value: 1200, configurable: true });
      Object.defineProperty(scroller, "clientHeight", { value: 400, configurable: true });
      scroller.scrollTop = 400; // 50% progress
      fireEvent.scroll(scroller);

      // Simulate unfolding to wider container with new max scroll = 600
      Object.defineProperty(scroller, "scrollHeight", { value: 1000, configurable: true });
      Object.defineProperty(scroller, "clientHeight", { value: 400, configurable: true });
      act(() => {
        view.rerender(<ScrollDemo sig="md:fold-inner-portrait:continuous" />);
      });
      expect(scroller.scrollTop).toBe(300);
    } finally {
      window.requestAnimationFrame = originalRaf;
    }
  });
});
