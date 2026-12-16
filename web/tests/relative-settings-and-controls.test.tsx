import React, { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor, within } from "@testing-library/react";
import { relativeComparisonOptions, relativeScoreParams } from "../src/platform/relative/relativeMobile";
import { scoreRelativeComp } from "../src/platform/relative/relativeMath";
import { useRelativeWorkbenchSettings } from "../src/renderers/relative/RelativeSettingsSidebar";
import { relativePairIdentity, rememberRelativeOrbs } from "../src/platform/relative/relativeOrbSession";
import { ChartDisplayOptions } from "../src/renderers/astroSettings/ChartDisplayOptions";
import { __resetClassicalGlobalsCacheForTest, CLASSICAL_GLOBALS_STORAGE_KEY } from "../src/renderers/astroClassical/classicalChartGlobals.js";
import { AstroStudio } from "../src/renderers/astro/AstroStudio";
import { DEFAULT_ASTRO_SETTINGS } from "../src/renderers/astro/AstroSettingsSidebar";
import { calculateChartNative } from "../src/platform/tauriBridge";

describe("3.14 比较盘容许度", () => {
  afterEach(() => {
    cleanup();
    localStorage.clear();
  });

  it("将逐星容许度与整体倍率从工作台传给比较盘和评分", () => {
    const params = { options: { orbs: { Venus: 7 }, orbScale: 0.5 }, hsys: 1, zodiacal: 0 };
    const { result } = renderHook(() => useRelativeWorkbenchSettings({ params }));
    expect(result.current.params).toMatchObject({ orbs: { Venus: 7 }, orbScale: 0.5 });
    expect(relativeComparisonOptions(result.current.params)).toMatchObject({ orbs: { Venus: 7 }, orbScale: 0.5 });
    const person = { date: "2000-01-01", time: "12:00:00", zone: "+08:00", latitude: "30n00", longitude: "120e00" };
    expect(relativeScoreParams({ a: person, b: person } as any, result.current.params))
      .toMatchObject({ orbs: { Venus: 7 }, orbScale: 0.5 });
  });

  it("清除覆盖后不会从嵌套参数或重载的会话中恢复旧容许度", () => {
    const params = {
      date: "2000-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120,
      options: {
        secondDate: "1999-01-01", secondTime: "12:00:00", secondZone: "+08:00",
        secondLatitude: 31, secondLongitude: 121, orbs: { Moon: 5 }, orbScale: 2,
      },
    };
    const first = renderHook(() => useRelativeWorkbenchSettings({ params }));
    expect(relativeComparisonOptions(first.result.current.params)).toMatchObject({ orbs: { Moon: 5 }, orbScale: 2 });
    act(() => first.result.current.patch({ orbs: null, orbScale: null }));
    expect(relativeComparisonOptions(first.result.current.params)).not.toHaveProperty("orbs");
    expect(relativeComparisonOptions(first.result.current.params)).not.toHaveProperty("orbScale");
    first.unmount();
    const restored = renderHook(() => useRelativeWorkbenchSettings({ params }));
    expect(relativeComparisonOptions(restored.result.current.params)).not.toHaveProperty("orbs");
    expect(relativeComparisonOptions(restored.result.current.params)).not.toHaveProperty("orbScale");
    expect(relativeComparisonOptions({ options: { orbs: { Moon: 5 }, orbScale: 2 }, orbs: null, orbScale: 1 }))
      .not.toHaveProperty("orbs");
    expect(relativeComparisonOptions({ options: { orbs: { Moon: 5 }, orbScale: 2 }, orbs: null, orbScale: 1 }))
      .not.toHaveProperty("orbScale");
  });

  it("单盘返回时只覆盖原合盘，另一组合仍使用自己的参数", () => {
    const first = {
      date: "2000-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120,
      options: {
        secondDate: "1999-01-01", secondTime: "12:00:00", secondZone: "+08:00",
        secondLatitude: 31, secondLongitude: 121, orbScale: 0.5,
      },
    };
    const second = { ...first, options: { ...first.options, secondDate: "1998-01-01", orbScale: 1.5 } };
    expect(relativePairIdentity(first)).not.toBe(relativePairIdentity(second));
    rememberRelativeOrbs(relativePairIdentity(first), { orbs: { Venus: 7 }, orbScale: 2 });
    const other = renderHook(() => useRelativeWorkbenchSettings({ params: second }));
    expect(relativeComparisonOptions(other.result.current.params)).toMatchObject({ orbScale: 1.5 });
    expect(relativeComparisonOptions(other.result.current.params)).not.toHaveProperty("orbs");
    other.unmount();
  });

  it("按有效跨盘容许度而不是固定一度计算评分衰减", () => {
    const comp = (delta: number, crossOrb?: number) => ({
      crossOrb,
      outToInAsp: [{ id: "Sun", objects: [{ id: "Moon", aspect: 120, delta }] }],
      inToOutAsp: [],
    });
    expect(scoreRelativeComp(comp(0.5)).aspects[0].impact).toBeCloseTo(2);
    expect(scoreRelativeComp(comp(1, 2)).aspects[0].impact).toBeCloseTo(2);
    expect(scoreRelativeComp(comp(1.99, 2)).aspects[0].impact).toBeCloseTo(0.8);
  });
});

describe("合盘恢复设置渲染隔离", () => {
  function ReaderToggle() {
    const [show, setShow] = useState(false);
    return <>
      <button onClick={() => setShow(true)}>读取设置</button>
      {show && <ChartDisplayOptions />}
    </>;
  }

  function Harness() {
    const settings = useRelativeWorkbenchSettings({ params: {} });
    return <><output aria-label="当前界限制">{String(settings.values.termsVariant)}</output><ReaderToggle /></>;
  }

  afterEach(() => { cleanup(); localStorage.clear(); __resetClassicalGlobalsCacheForTest(); vi.restoreAllMocks(); });

  it("外部恢复设置后，读取组件不会在渲染时更新合盘，同时同步新值", async () => {
    localStorage.clear();
    __resetClassicalGlobalsCacheForTest();
    let now = 10000;
    vi.spyOn(Date, "now").mockImplementation(() => now);
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    render(<Harness />);
    expect(screen.getByLabelText("当前界限制")).toHaveTextContent("0");
    localStorage.setItem(CLASSICAL_GLOBALS_STORAGE_KEY, JSON.stringify({ termsVariant: 1 }));
    now += 2000;
    fireEvent.click(screen.getByRole("button", { name: "读取设置" }));
    await waitFor(() => expect(screen.getByLabelText("当前界限制")).toHaveTextContent("1"));
    expect(errors.mock.calls.flat().join(" ")).not.toMatch(/Cannot update a component/);
  });
});

describe("单盘多盘跨工作台控制", () => {
  afterEach(() => {
    cleanup();
    localStorage.clear();
  });

  it("单盘工作台的多盘控制触发跨工作台导航", () => {
    localStorage.clear();
    const openMulti = vi.fn(), update = vi.fn();
    const chart = {
      kind: "astrology", name: "测试",
      params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120 },
      result: { chart: { objects: [{ id: "Sun", lon: 10 }], houses: [] } },
    } as any;
    const settings = { ...DEFAULT_ASTRO_SETTINGS, orbs: { Venus: 7 }, orbScale: 2 };
    render(<AstroStudio chart={chart} astroSettings={settings} setAstroSettings={update}
      onOpenMulti={openMulti} showMobileSettingsDrawer={true} setShowMobileSettingsDrawer={vi.fn()}
      astroWorkspaceDims={{ panelHeight: 600, wheelSize: 500, wheelWidth: 516 }} shown={[{ name: "Sun", longitude: 10 }]}
      planetSymbols={{ Sun: "☉" }} names={{ Sun: "太阳" }} />);
    const drawer = screen.getByRole("dialog", { name: "命盘参数设置抽屉" });
    fireEvent.click(within(drawer).getByRole("radio", { name: "多盘" }));
    expect(openMulti).toHaveBeenCalledTimes(1);
    expect(openMulti).toHaveBeenCalledWith(expect.objectContaining({ orbs: { Venus: 7 }, orbScale: 2 }));
    expect(update).not.toHaveBeenCalled();
  });
});

describe("关系派生盘原生桥接口径", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("关系派生盘通过关系口径请求完整结果", async () => {
    const fetchMock = vi.fn(async () => Response.json({
      response: {
        ResultCode: 0,
        Result: {
          params: { zodiacal: "Tropical" },
          chart: { objects: [{ id: "Sun", lon: 1 }], houses: [{ id: "House1", lon: 2 }] },
        },
      },
    }));
    vi.stubGlobal("fetch", fetchMock);
    const result = await calculateChartNative({
      kind: "astrology", name: "本命盘", fullAstrology: true, chartDefaults: "relative",
      params: {
        date: "1988-08-08", time: "00:00:00", zone: "+08:00",
        latitude: 26 + 4 / 60, longitude: 119 + 19 / 60, zodiacal: 0,
      },
    });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toContain("/api/v1/pc/operations");
    expect(JSON.parse(String(init.body))).toMatchObject({
      operation: "astro.relative.chart",
      params: { lat: "26n04", lon: "119e19" },
    });
    expect((result as { result: { chart: { objects: Array<{ id: string }> } } }).result.chart.objects[0].id).toBe("Sun");
  });
});
