import { act, render, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { executeOpenResult, type OpenResultDeps } from "../src/app/openResultHelper";
import { ResultPanel } from "../src/ResultPanel";
import { DEFAULT_ASTRO_SETTINGS } from "../src/renderers/astro/AstroSettingsSidebar";
import { useAstroChronometer } from "../src/renderers/astro/useAstroChronometer";
import { useAstroStudioFocus } from "../src/renderers/astro/useAstroStudioFocus";
import type { Route } from "../src/routes/appRoute";
import { routeToRouterPath } from "../src/routes/appRoute";
import type { WorkbenchView } from "../src/routes/workbenchSession";
import type { Chart } from "../src/types";

function makeAstroChart(date: string, time = "12:00:00", name = "我的命盘"): Chart {
  return {
    kind: "astrology",
    name,
    coreVersion: "test",
    calculatedAt: `${date}T${time}Z`,
    params: {
      date,
      time,
      zone: "+08:00",
      latitude: 30.25,
      longitude: 120.15,
      cityName: "杭州",
    },
    result: {
      chart: {
        hsys: 1,
        zodiacal: 0,
        objects: [
          { id: "Sun", name: "Sun", lon: 280.5, sign: "Capricorn", house: 10 },
          { id: "Moon", name: "Moon", lon: 318.2, sign: "Aquarius", house: 11 },
        ],
        houses: [{ id: "House1", lon: 10 }],
      },
    },
  };
}

describe("占星时间轴无闪烁原位推演回归验证", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    window.sessionStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("executeOpenResult 原位替换不触发 pushState/滚顶/多余 replaceState，且延迟落盘 sessionStorage", () => {
    const initialChart = makeAstroChart("1990-01-01");
    const route: Route = { page: "chart", step: "result", menu: "astrochart", viewId: "view-stable-1" };
    const initialHash = routeToRouterPath(route);
    window.history.replaceState({ xuanyu: route }, "", initialHash);

    const pushSpy = vi.spyOn(window.history, "pushState");
    const replaceSpy = vi.spyOn(window.history, "replaceState");
    const setItemSpy = vi.spyOn(Storage.prototype, "setItem");

    const mainEl = document.createElement("main");
    mainEl.scrollTop = 280;
    document.body.appendChild(mainEl);

    const currentView: { current: WorkbenchView | null } = {
      current: { chart: initialChart, provenance: { origin: "anonymous" }, profileKey: "p1" },
    };
    const views = { current: new Map<string, WorkbenchView>([["view-stable-1", currentView.current!]]) };
    const show = vi.fn((view: WorkbenchView | null, _preserveResultIdentity?: boolean) => {
      currentView.current = view;
    });
    const push = vi.fn();

    const deps: OpenResultDeps = {
      activeMenu: undefined,
      subtabId: undefined,
      route: { current: route },
      pageScroll: { current: { chart: 280 } },
      aiUsesDirectionSourceRef: { current: false },
      currentView,
      views,
      pendingResultProfile: { current: null },
      homeProjectionRef: { current: null },
      pendingChartFocusRef: { current: null },
      show,
      push,
      setPcChart: vi.fn(),
      setNotice: vi.fn(),
    };

    let prev = initialChart;
    for (const day of ["1990-01-02", "1990-01-03", "1990-01-04"]) {
      const next = makeAstroChart(day);
      executeOpenResult(deps, next, { origin: "anonymous" }, "p1", "p1", prev, { deferSessionPersist: true });
      prev = next;
    }

    expect(push).not.toHaveBeenCalled();
    expect(pushSpy).not.toHaveBeenCalled();
    expect(replaceSpy).not.toHaveBeenCalled();
    expect(show).toHaveBeenCalledTimes(3);
    expect(show.mock.calls.every((call) => call[1] === true)).toBe(true);
    expect(views.current.size).toBe(1);
    expect(mainEl.scrollTop).toBe(280);
    // Streaming frames skip synchronous sessionStorage churn, then flush once on trailing idle
    expect(setItemSpy).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(450);
    });
    expect(setItemSpy).toHaveBeenCalled();

    mainEl.remove();
  });

  it("ResultPanel 在原位重算期间抑制整页骨架屏闪烁，非原位切换仍正常骨化", () => {
    // Use an empty-objects chart to hit the synchronous branch inside .result-structured-stage
    // without triggering lazy AstroStudio Suspense under fake timers.
    const chart: Chart = {
      ...makeAstroChart("1990-01-01"),
      result: { chart: { hsys: 1, zodiacal: 0, objects: [], houses: [] } },
    };
    const { container, rerender } = render(
      <ResultPanel chart={chart} onSave={vi.fn()} calculating inPlaceCalculating />,
    );
    const stage = container.querySelector(".result-structured-stage") as HTMLElement;
    expect(stage).not.toBeNull();

    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(stage).not.toHaveAttribute("data-xy-skeleton");
    expect(stage).not.toHaveAttribute("aria-busy");

    rerender(<ResultPanel chart={chart} onSave={vi.fn()} calculating inPlaceCalculating={false} />);
    act(() => {
      vi.advanceTimersByTime(150);
    });
    expect(stage).toHaveAttribute("data-xy-skeleton", "true");
    expect(stage).toHaveAttribute("aria-busy", "true");

    rerender(<ResultPanel chart={chart} onSave={vi.fn()} calculating inPlaceCalculating />);
    act(() => {
      vi.advanceTimersByTime(150);
    });
    expect(stage).not.toHaveAttribute("data-xy-skeleton");
    expect(stage).not.toHaveAttribute("aria-busy");
  });

  it("useAstroChronometer 连续播放下发原位缓存标记并在隐藏/切后台时自动暂停", () => {
    const chart = makeAstroChart("1990-01-01");
    const onRecalculate = vi.fn();
    const { result, rerender } = renderHook(
      ({ visible }) =>
        useAstroChronometer({
          chart,
          params: chart.params,
          astroSettings: DEFAULT_ASTRO_SETTINGS,
          calculating: false,
          isVisible: visible,
          onRecalculate,
        }),
      { initialProps: { visible: true } },
    );

    act(() => {
      result.current.setIsPlaying(true);
    });
    act(() => {
      vi.advanceTimersByTime(360);
    });

    expect(onRecalculate).toHaveBeenCalledTimes(1);
    expect(onRecalculate.mock.calls[0]![2]).toEqual({
      inPlace: true,
      allowCache: true,
      deferSessionPersist: true,
    });

    // Leaving studio auto-pauses playback
    rerender({ visible: false });
    expect(result.current.isPlaying).toBe(false);

    // Resuming and switching browser tab to hidden also auto-pauses
    rerender({ visible: true });
    act(() => {
      result.current.setIsPlaying(true);
    });
    Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(result.current.isPlaying).toBe(false);
    Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
  });

  it("useAstroStudioFocus 在同盘时间推进期间保留选中星体、读星聚焦与相位高亮，切盘时重置", () => {
    const day1 = makeAstroChart("1990-01-01", "12:00:00", "我的命盘");
    const day2 = makeAstroChart("1990-01-02", "12:00:00", "我的命盘");
    const otherChart = makeAstroChart("1995-05-05", "08:00:00", "另一张命盘");
    const shown = [
      { name: "Sun", lon: 280.5 },
      { name: "Moon", lon: 318.2 },
    ] as any[];

    const { result, rerender } = renderHook(
      ({ currentChart }) =>
        useAstroStudioFocus({
          chart: currentChart,
          shown,
          phone: false,
          isPro: true,
          setSimpleTab: vi.fn(),
        }),
      { initialProps: { currentChart: day1 } },
    );

    act(() => {
      result.current.openReading("Sun");
      result.current.setSelectedAspectPair(["Sun", "Moon"]);
    });
    expect(result.current.readingId).toBe("Sun");
    expect(result.current.selectedPlanetName).toBe("Sun");
    expect(result.current.selectedAspectPair).toEqual(["Sun", "Moon"]);

    // In-place time tick on same chart preserves focus
    rerender({ currentChart: day2 });
    expect(result.current.readingId).toBe("Sun");
    expect(result.current.selectedPlanetName).toBe("Sun");
    expect(result.current.selectedAspectPair).toEqual(["Sun", "Moon"]);

    // Switching to another chart clears stale focus cleanly
    rerender({ currentChart: otherChart });
    expect(result.current.readingId).toBeNull();
    expect(result.current.selectedPlanetName).toBeNull();
    expect(result.current.selectedAspectPair).toBeNull();
  });
});
