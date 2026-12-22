import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { domMax, LazyMotion } from "motion/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MobileStackDrillDown } from "../src/components/motion/MobileStackDrillDown";
import { resolveRouteTransitionForRoutes } from "../src/design/viewTransition";
import { resolveDianjiScrollContainer } from "../src/dianji/reader/dianjiReaderUtils";

function MotionProvider({ children }: { children: ReactNode }) {
  return <LazyMotion features={domMax}>{children}</LazyMotion>;
}
import { isPushStackRoute } from "../src/routes/appRoute";
import { spatialModeForPage } from "../src/shell/PrecisionTopRail";
import { XuanShiMasterDetailSplit, XuanShiSplitProvider } from "../src/xuanshi/XuanShiMasterDetailSplit";

function makeTouchEvent(type: string, clientX: number, clientY: number) {
  const ev = new Event(type, { bubbles: true, cancelable: true });
  Object.defineProperty(ev, "touches", {
    value: type === "touchend" || type === "touchcancel" ? [] : [{ clientX, clientY }],
  });
  return ev;
}

describe("MobileStackDrillDown & route transition hierarchy", () => {
  beforeEach(() => {
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query.includes("prefers-reduced-motion"),
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));
    window.history.replaceState({ base: true }, "", "/xuanshi/events");
  });

  afterEach(() => {
    delete document.documentElement.dataset.mobileStackOpen;
    delete document.documentElement.dataset.mobileStackDragging;
    document.documentElement.style.removeProperty("--xy-mobile-stack-depth");
    document.documentElement.style.removeProperty("--xy-mobile-stack-origin-y");
    document.documentElement.style.overscrollBehavior = "";
    document.body.style.overflow = "";
  });

  it("keeps master mounted with inert while detail is open and syncs OS back via popstate", async () => {
    const onClose = vi.fn();
    const { rerender } = render(
      <MotionProvider>
        <MobileStackDrillDown
          open={false}
          detailLabel="事件详情"
          onClose={onClose}
          master={<div data-testid="master-list">列表内容</div>}
          detail={<div data-testid="detail-view">详情正文</div>}
        />
      </MotionProvider>,
    );

    const masterEl = screen.getByTestId("master-list").parentElement!;
    expect(masterEl.hasAttribute("inert")).toBe(false);
    expect(document.documentElement.dataset.mobileStackOpen).toBeUndefined();

    rerender(
      <MotionProvider>
        <MobileStackDrillDown
          open
          detailKey="ev-1"
          detailLabel="事件详情"
          onClose={onClose}
          master={<div data-testid="master-list">列表内容</div>}
          detail={<div data-testid="detail-view">详情正文</div>}
        />
      </MotionProvider>,
    );

    expect(screen.getByTestId("master-list")).toBeInTheDocument();
    expect(masterEl.hasAttribute("inert")).toBe(true);
    expect(screen.getByTestId("xy-mobile-stack-sheet")).toBeInTheDocument();
    expect(document.documentElement.dataset.mobileStackOpen).toBe("true");
    expect(document.documentElement.style.getPropertyValue("--xy-mobile-stack-depth")).toBe("1");
    expect(document.documentElement.style.getPropertyValue("--xy-mobile-stack-origin-y")).toMatch(/^\d+px$/);
    expect(document.documentElement.style.overscrollBehavior).toBe("contain");
    // 绝不修改 body.style.overflow = "hidden"，防止移动端 Chromium 将 window.scrollY 清零
    expect(document.body.style.overflow).not.toBe("hidden");
    expect((window.history.state as { xyMobileStackId?: string })?.xyMobileStackId).toMatch(/^xy-stack-/);

    // 模拟系统/浏览器返回键触发 popstate
    act(() => {
      window.history.replaceState({ base: true }, "", "/xuanshi/events");
      window.dispatchEvent(new PopStateEvent("popstate", { state: { base: true } }));
    });
    expect(onClose).toHaveBeenCalledTimes(1);

    rerender(
      <MotionProvider>
        <MobileStackDrillDown
          open={false}
          detailLabel="事件详情"
          onClose={onClose}
          master={<div data-testid="master-list">列表内容</div>}
          detail={null}
        />
      </MotionProvider>,
    );

    await waitFor(() => {
      expect(screen.queryByTestId("xy-mobile-stack-sheet")).not.toBeInTheDocument();
      expect(masterEl.hasAttribute("inert")).toBe(false);
      expect(document.documentElement.dataset.mobileStackOpen).toBeUndefined();
      expect(document.documentElement.style.getPropertyValue("--xy-mobile-stack-origin-y")).toBe("");
    });
  });

  it("tracks 1:1 left-edge swipe progress and commits or cancels cleanly", async () => {
    const onClose = vi.fn();
    const { rerender } = render(
      <MotionProvider>
        <MobileStackDrillDown
          open
          detailKey="ev-2"
          detailLabel="事件详情"
          onClose={onClose}
          syncHistory={false}
          master={<div>主列表</div>}
          detail={
            <div>
              <div data-testid="detail-body">详情主体</div>
              <div data-testid="ignored-zone" data-edge-swipe-ignore="true">忽略区域</div>
            </div>
          }
        />
      </MotionProvider>,
    );

    const sheet = screen.getByTestId("xy-mobile-stack-sheet");
    Object.defineProperty(sheet, "clientWidth", { value: 390, configurable: true });
    sheet.getBoundingClientRect = () =>
      ({ left: 0, top: 0, right: 390, bottom: 844, width: 390, height: 844, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect;

    // 1. 起手在忽略区不触发
    const ignored = screen.getByTestId("ignored-zone");
    fireEvent(ignored, makeTouchEvent("touchstart", 12, 200));
    fireEvent(ignored, makeTouchEvent("touchmove", 180, 202));
    fireEvent(ignored, makeTouchEvent("touchend", 180, 202));
    expect(onClose).not.toHaveBeenCalled();

    // 2. 低速短距离松手（dx = 36 < 阈值且速度低）自动回弹，不关闭且恢复纵深深度 1
    const body = screen.getByTestId("detail-body");
    const nowSpy = vi.spyOn(performance, "now");
    nowSpy.mockReturnValue(1000);
    fireEvent(body, makeTouchEvent("touchstart", 14, 240));
    nowSpy.mockReturnValue(1400);
    fireEvent(body, makeTouchEvent("touchmove", 50, 241));
    expect(document.documentElement.dataset.mobileStackDragging).toBe("true");
    nowSpy.mockReturnValue(1700);
    fireEvent(body, makeTouchEvent("touchend", 50, 241));
    expect(onClose).not.toHaveBeenCalled();
    expect(document.documentElement.dataset.mobileStackDragging).toBeUndefined();
    expect(document.documentElement.style.getPropertyValue("--xy-mobile-stack-depth")).toBe("1");
    nowSpy.mockRestore();

    // 3. 从左边缘 14px 起手拉动 146px（>= 112px 阈值）实时更新深度并松手提交
    fireEvent(body, makeTouchEvent("touchstart", 14, 240));
    fireEvent(body, makeTouchEvent("touchmove", 80, 242));
    expect(document.documentElement.dataset.mobileStackDragging).toBe("true");
    const midDepth = Number(document.documentElement.style.getPropertyValue("--xy-mobile-stack-depth"));
    expect(midDepth).toBeGreaterThan(0.5);
    expect(midDepth).toBeLessThan(1);

    fireEvent(body, makeTouchEvent("touchmove", 160, 244));
    fireEvent(body, makeTouchEvent("touchend", 160, 244));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(document.documentElement.dataset.mobileStackDragging).toBeUndefined();

    rerender(
      <MotionProvider>
        <MobileStackDrillDown
          open={false}
          detailKey="ev-2"
          detailLabel="事件详情"
          onClose={onClose}
          syncHistory={false}
          master={<div>主列表</div>}
          detail={null}
        />
      </MotionProvider>,
    );
    await waitFor(() => {
      expect(screen.queryByTestId("xy-mobile-stack-sheet")).not.toBeInTheDocument();
      expect(document.documentElement.dataset.mobileStackOpen).toBeUndefined();
    });
  });

  it("targets .xy-mobile-stack-scroll inside mobile stack instead of clobbering window.scrollY", () => {
    const stackScroll = document.createElement("div");
    stackScroll.className = "xy-mobile-stack-scroll";
    const stage = document.createElement("section");
    stackScroll.appendChild(stage);
    document.body.appendChild(stackScroll);
    try {
      expect(resolveDianjiScrollContainer(stage, true)).toBe(stackScroll);
      expect(resolveDianjiScrollContainer(stage, false)).toBe(stackScroll);
      const standaloneStage = document.createElement("section");
      expect(resolveDianjiScrollContainer(standaloneStage, true)).toBeNull();
      expect(resolveDianjiScrollContainer(standaloneStage, false)).toBe(standaloneStage);
    } finally {
      stackScroll.remove();
    }
  });

  it("wires XuanShiMasterDetailSplit on phone portrait into MobileStackDrillDown", () => {
    Object.defineProperty(window, "innerWidth", { value: 390, configurable: true });
    Object.defineProperty(window, "innerHeight", { value: 844, configurable: true });
    const onCloseDetail = vi.fn();

    render(
      <MotionProvider>
        <XuanShiSplitProvider enabled>
          <XuanShiMasterDetailSplit
            hasDetail
            detailKey="item-1"
            detailLabel="事件详情"
            onCloseDetail={onCloseDetail}
            master={<div data-testid="xs-master">玄学列表</div>}
            detail={<div data-testid="xs-detail">玄学详情</div>}
          />
        </XuanShiSplitProvider>
      </MotionProvider>,
    );

    expect(screen.queryByTestId("xuanshi-master-detail-split")).toBeNull();
    expect(screen.getByTestId("xy-mobile-stack-drilldown")).toBeInTheDocument();
    expect(screen.getByTestId("xs-master")).toBeInTheDocument();
    expect(screen.getByTestId("xs-detail")).toBeInTheDocument();
  });

  it("distinguishes hierarchical push/pop drill-downs from peer space tab switches", () => {
    const resolve = (
      prev: Parameters<typeof resolveRouteTransitionForRoutes>[0],
      next: Parameters<typeof resolveRouteTransitionForRoutes>[1],
    ) => resolveRouteTransitionForRoutes(prev, next, spatialModeForPage(prev.page), spatialModeForPage(next.page));

    // 父 → 子钻入 / 返回
    expect(resolve({ page: "techniques", step: "input" }, { page: "chart", step: "result" })).toBe("push");
    expect(resolve({ page: "home", step: "input" }, { page: "chart", step: "result" })).toBe("push");
    expect(resolve({ page: "chart", step: "result" }, { page: "techniques", step: "input" })).toBe("pop");
    expect(resolve({ page: "chart", step: "input", menu: "astro" }, { page: "chart", step: "result", menu: "astro" })).toBe("push");
    expect(resolve({ page: "chart", step: "result", menu: "astro" }, { page: "chart", step: "input", menu: "astro" })).toBe("pop");
    expect(resolve({ page: "chart", step: "result", menu: "astro" }, { page: "chart", step: "result", menu: "bazi" })).toBe("technique-swap");

    expect(resolve({ page: "lidian", step: "input" }, { page: "lidian", step: "input", subtab: "astrodata" })).toBe("push");
    expect(resolve({ page: "lidian", step: "input", subtab: "astrodata" }, { page: "lidian", step: "input" })).toBe("pop");
    expect(resolve({ page: "lidian", step: "input" }, { page: "lidian", step: "input", subtab: "verify" })).toBe("push");
    expect(resolve({ page: "lidian", step: "input" }, { page: "lidian", step: "input", subtab: "planetarium" })).toBeUndefined();

    expect(resolve({ page: "profile", step: "input" }, { page: "member", step: "input" })).toBe("push");
    expect(resolve({ page: "member", step: "input" }, { page: "profile", step: "input" })).toBe("pop");
    expect(isPushStackRoute({ page: "member", step: "input" })).toBe(true);
    expect(isPushStackRoute({ page: "payment-return", step: "input" })).toBe(true);

    // 同级一级空间切换：走 tab-forward / tab-backward，绝不误判为 push/pop
    expect(resolve({ page: "home", step: "input" }, { page: "techniques", step: "input" })).toBe("tab-forward");
    expect(resolve({ page: "techniques", step: "input" }, { page: "dianji", step: "input" })).toBe("tab-forward");
    expect(resolve({ page: "dianji", step: "input" }, { page: "xuanshi", step: "input" })).toBe("tab-forward");
    expect(resolve({ page: "xuanshi", step: "input" }, { page: "dianji", step: "input" })).toBe("tab-backward");
    expect(resolve({ page: "profile", step: "input" }, { page: "home", step: "input" })).toBe("tab-backward");
  });
});
