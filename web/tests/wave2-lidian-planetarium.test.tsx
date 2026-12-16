// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import fs from "node:fs";
import path from "node:path";
import React from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import PlanetariumBabylon from "../src/planetarium/PlanetariumBabylon";
import { PlanetariumMain } from "../src/planetarium/PlanetariumMain";
import { LiveArmillaryDial } from "../src/pages/observatory/LiveArmillaryDial";
import { LidianDailyAlmanacSection } from "../src/pages/lidian/LidianDailyAlmanacSection";
import { LidianRootShell } from "../src/pages/lidian/LidianRootShell";
import { LidianSolarTermsCodex } from "../src/pages/lidian/LidianSolarTermsCodex";
import { LidianDailyCuration } from "../src/pages/lidian/LidianDailyCuration";
import * as lidianData from "../src/pages/lidian/lidianData";
import * as huangliDayModule from "../src/platform/calendar/huangliDay.js";
import type { UserProfile } from "../src/profile/profileManager";

vi.mock("../src/planetarium/PlanetariumRenderer", () => ({
  default: class {},
  asterismColor: () => null,
  toSkyVector: () => null,
  toSkyVectorInto: () => null,
}));

const WEB_ROOT = path.resolve(__dirname, "..");
const readSource = (rel: string) => fs.readFileSync(path.join(WEB_ROOT, rel), "utf8");

const TEST_PROFILE: UserProfile = {
  id: "w2-test-1",
  name: "林清晏",
  gender: "female",
  date: "1996-05-18",
  time: "08:30:00",
  zone: "+08:00",
  cityName: "上海",
  longitude: 121.47,
  latitude: 31.23,
  createdAt: 1_700_000_000_000,
  updatedAt: 1_700_000_000_000,
};

function stubMatchMedia(matcher: (query: string) => boolean) {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: matcher(query),
    media: query,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: () => true,
  }));
}

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("Wave 2 — 3D Planetarium @container HUD 架构", () => {
  it("planetarium.css 声明容器查询并彻底清除 184px 魔法偏移与死冲突规则", () => {
    const css = readSource("src/planetarium/planetarium.css");
    expect(css).toMatch(/\.planetarium-stage\s*\{[^}]*container-type:\s*inline-size/s);
    expect(css).toMatch(/\.planetarium-stage\s*\{[^}]*container-name:\s*planetarium/s);
    expect(css).toContain("@container planetarium (max-width: 1120px)");
    expect(css).toContain("@container planetarium (max-width: 860px)");
    expect(css).not.toContain("padding-left: 184px");
    expect(css).not.toContain("padding-left: 174px");
    expect(css).not.toContain("@media (max-width: 1100px)");
    expect(css).not.toContain("grid-template-columns: 300px");
    expect(css).not.toContain("html .xy-planetarium-stage .planetarium-view-switch");
  });

  it("PlanetariumMain 将视图切换器整合进顶部 HUD，且底部读数与状态条严格位于时间轴胶囊上方", () => {
    for (const method of ["componentDidMount", "componentDidUpdate", "componentWillUnmount"]) {
      vi.spyOn(PlanetariumBabylon.prototype as any, method).mockImplementation(() => {});
    }
    vi.spyOn(PlanetariumMain.prototype, "ensureLoaded").mockImplementation(() => {});

    const hostRef = React.createRef<PlanetariumMain>();
    const { container } = render(
      <PlanetariumMain
        ref={hostRef}
        active
        chartParams={{ date: "2026-05-01", time: "21:00:00", latitude: 39.9, longitude: 116.4, zone: "+08:00" }}
      />,
    );
    act(() => {
      hostRef.current!.setState({ LoadedComponent: PlanetariumBabylon });
    });

    const hudTop = container.querySelector(".planetarium-hud-top");
    expect(hudTop).not.toBeNull();
    const viewSwitches = container.querySelectorAll(".planetarium-view-switch");
    expect(viewSwitches).toHaveLength(1);
    expect(hudTop?.contains(viewSwitches[0])).toBe(true);
    expect(hudTop?.querySelector(".planetarium-view-mode-pill")).not.toBeNull();
    expect(hudTop?.querySelector(".xy-obs-compass")).not.toBeNull();

    const hudBottom = container.querySelector(".planetarium-hud-bottom");
    expect(hudBottom).not.toBeNull();
    const bottomMeta = hudBottom?.querySelector(".planetarium-hud-bottom-meta");
    const timeCapsule = hudBottom?.querySelector(".planetarium-time-capsule");
    expect(bottomMeta).not.toBeNull();
    expect(timeCapsule).not.toBeNull();
    expect(bottomMeta?.querySelector(".planetarium-scene-readout-bl")).not.toBeNull();
    // bottomMeta precedes timeCapsule in DOM flex column flow (overlap structurally impossible)
    expect(Boolean(bottomMeta!.compareDocumentPosition(timeCapsule!) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true);
  });
});

describe("Wave 2 — Observatory (#home) 顶栏避让与浑天仪打磨", () => {
  it("onboarding-welcome.css 与 dual-core-observatory.css 为桌面引导卡预留与 stage-bar 等高的顶部避让", () => {
    const onbCss = readSource("src/pages/observatory/onboarding-welcome.css");
    const obsCss = readSource("src/pages/observatory/dual-core-observatory.css");
    expect(onbCss).toContain("var(--xy-obs-stage-bar-clearance, 64px)");
    expect(obsCss).toContain("--xy-obs-stage-bar-clearance: 64px;");
    expect(obsCss).toMatch(/\.xy-obs-shell\[data-stage-mode="dial"\]\s+\.xy-obs-stage-canvas\s*>\s*\.xy-onb-wrap/);
  });

  it("LiveArmillaryDial 去除双重 toReversed() 并在问天象按钮使用上下文无关文案", () => {
    const src = readSource("src/pages/observatory/LiveArmillaryDial.tsx");
    expect(src).not.toContain(".toReversed()");
    expect(src).not.toContain("向左侧灵枢问策");

    render(
      <LiveArmillaryDial
        activeProfile={TEST_PROFILE}
        theme="ink"
        onSelectTechnique={vi.fn()}
        onOpenProfile={vi.fn()}
        onNavigatePage={vi.fn()}
      />,
    );
    const askBtn = screen.getByRole("button", { name: /问天象/ });
    expect(askBtn).toHaveAttribute("title", "结合当前节气天象向灵枢问策");
  });
});

describe("Wave 2 — 历典 Apple Editorial 体验升级", () => {
  it("日期选择器无 text-xs/h-8 退化且移动端 44px 触控与防 iOS 缩放样式齐全", () => {
    const css = readSource("src/pages/lidian/lidian-codex.css");
    expect(css).toContain("font-size: max(16px, 1em)");
    expect(css).toContain("scroll-margin-top: calc(var(--xy-mobile-header-h, 52px) + var(--xy-safe-top, 0px) + 16px)");
    expect(css).toContain("container-name: lidian-almanac");
    expect(css).toContain("@container lidian-terms");
    expect(css).toMatch(/\.xy-lidian-terms-matrix,\s*\.xy-lidian-terms-matrix\.is-all\s*\{\s*display:\s*grid;\s*grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/);

    const { container } = render(<LidianDailyAlmanacSection />);
    const dateInput = screen.getByLabelText("直选日课日期");
    expect(dateInput).toHaveClass("xy-lidian-date-input");
    expect(dateInput.classList.contains("text-xs")).toBe(false);
    expect(dateInput.classList.contains("h-8")).toBe(false);

    const yearGuaBtn = container.querySelector(".xy-lidian-yeargua-trigger");
    if (yearGuaBtn) {
      expect(yearGuaBtn.classList.contains("h-8")).toBe(false);
      expect(yearGuaBtn.className).toContain("max-md:min-h-(--xy-touch)");
    }
    expect(screen.getByRole("button", { name: "前一日" }).className).toContain("max-md:min-h-(--xy-touch)");
    expect(screen.getByRole("button", { name: "次日" }).className).toContain("max-md:min-h-(--xy-touch)");
  });

  it("跨午夜后当日通书自动刷新至次日而不停留在挂载时刻", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 4, 1, 23, 59, 30));

    render(<LidianDailyAlmanacSection />);
    expect(screen.getByLabelText("直选日课日期")).toHaveValue("2026-05-01");

    act(() => {
      vi.advanceTimersByTime(65_000);
    });
    expect(screen.getByLabelText("直选日课日期")).toHaveValue("2026-05-02");
  });

  it("日课计算异常时呈现友好重试兜底而非静默空白，并支持点击重试恢复", () => {
    const spy = vi.spyOn(huangliDayModule, "buildHuangliDay").mockImplementationOnce(() => {
      throw new Error("simulated calendar error");
    });

    render(<LidianDailyAlmanacSection />);
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("当日日课暂时未能载入");

    spy.mockRestore();
    fireEvent.click(within(alert).getByRole("button", { name: /重新载入/ }));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByRole("region", { name: "当日实时日课通书台" })).toBeVisible();
  });

  it("移动端挂载时平滑将当令时辰滚入视野，并遵循 prefers-reduced-motion", () => {
    stubMatchMedia((q) => q.includes("max-width: 1023px") || q.includes("prefers-reduced-motion: reduce"));
    const scrollToSpy = vi.fn();
    Object.defineProperty(HTMLElement.prototype, "scrollTo", {
      configurable: true,
      writable: true,
      value: scrollToSpy,
    });

    const { container } = render(<LidianDailyAlmanacSection />);
    expect(container.querySelector(".xy-almanac-hour-tile.is-now")).not.toBeNull();
    expect(scrollToSpy).toHaveBeenCalledWith(expect.objectContaining({ behavior: "auto" }));
  });

  it("LidianRootShell 无内联不透明背景、无 rounded-none/scroll-mt-14、带滚动监听高亮与 GPU 骨架屏", () => {
    let observerCallback: IntersectionObserverCallback | null = null;
    class MockIntersectionObserver {
      constructor(cb: IntersectionObserverCallback) {
        observerCallback = cb;
      }
      observe = vi.fn();
      disconnect = vi.fn();
      unobserve = vi.fn();
      takeRecords = () => [];
      root = null;
      rootMargin = "";
      thresholds = [];
    }
    vi.stubGlobal("IntersectionObserver", MockIntersectionObserver);

    const { container } = render(<LidianRootShell onSelectTab={vi.fn()} />);
    const root = container.querySelector(".xy-lidian") as HTMLElement;
    expect(root.getAttribute("style")).toBeNull();

    const firstVolumeBtn = container.querySelector(".xy-lidian-entry") as HTMLElement;
    expect(firstVolumeBtn.className).not.toContain("rounded-none");
    expect(container.querySelector(".scroll-mt-14")).toBeNull();
    expect(container.querySelector(".scroll-mt-16")).toBeNull();

    // GPU shimmer height-matched skeleton before curationReady
    expect(container.querySelectorAll('[data-slot="skeleton"]').length).toBeGreaterThanOrEqual(8);
    expect(container.querySelector(".xy-lidian-reading-card.min-h-\\[400px\\]")).not.toBeNull();

    // Scroll-spy highlights active section via IntersectionObserver
    const entriesNavBtn = screen.getByRole("button", { name: /典藏卷目/ });
    const entriesSection = document.getElementById("xy-lidian-entries-section")!;
    act(() => {
      observerCallback?.(
        [{ target: entriesSection, isIntersecting: true } as unknown as IntersectionObserverEntry],
        {} as IntersectionObserver,
      );
    });
    expect(entriesNavBtn).toHaveAttribute("aria-current", "location");
    expect(entriesNavBtn).toHaveClass("is-active");
  });

  it("节气典录与今日一读/吉日筛选采用统一 SegmentedControl + LiquidTabIndicator，且单次滚动无冲突", () => {
    stubMatchMedia((q) => q.includes("max-width: 767px") || q.includes("prefers-reduced-motion: reduce"));
    const scrollIntoViewSpy = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoViewSpy;

    const { container } = render(<LidianSolarTermsCodex />);
    const seasonControl = container.querySelector('[data-slot="segmented-control"]');
    expect(seasonControl).not.toBeNull();
    expect(seasonControl?.querySelector('[data-slot="tab-indicator"]')).not.toBeNull();

    // Keyboard arrow navigation
    const buttons = within(seasonControl as HTMLElement).getAllByRole("button");
    buttons[0].focus();
    fireEvent.keyDown(buttons[0], { key: "ArrowRight" });
    expect(buttons[1]).toHaveFocus();

    // Clicking a solar term triggers at most ONE scrollIntoView (no dual-frame yank) with reduced-motion "auto"
    const termBtn = container.querySelector(".xy-lidian-term-card") as HTMLButtonElement;
    fireEvent.click(termBtn);
    expect(scrollIntoViewSpy).toHaveBeenCalledTimes(1);
    expect(scrollIntoViewSpy).toHaveBeenCalledWith({ behavior: "auto", block: "nearest" });
  });

  it("LidianDailyCuration 在 upcomingDays 为空时传入有效 YYYY-MM-DD 日期而非空字符串", () => {
    vi.spyOn(lidianData, "getUpcomingAuspiciousDaysByPurpose").mockReturnValue([]);
    const onOpenAlmanacDate = vi.fn();

    const { container } = render(<LidianDailyCuration onOpenAlmanacDate={onOpenAlmanacDate} />);
    const segmentedGroups = container.querySelectorAll('[data-slot="segmented-control"]');
    expect(segmentedGroups).toHaveLength(2);
    segmentedGroups.forEach((group) => {
      expect(group.querySelector('[data-slot="tab-indicator"]')).not.toBeNull();
    });

    fireEvent.click(screen.getByRole("button", { name: /更多吉日/ }));
    expect(onOpenAlmanacDate).toHaveBeenCalledTimes(1);
    const [dateArg, hourArg, viewArg] = onOpenAlmanacDate.mock.calls[0];
    expect(dateArg).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(dateArg).not.toBe("");
    expect(hourArg).toBe(12);
    expect(viewArg).toBe("tongshu");
  });
});
