import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import * as bridge from "../src/platform/tauriBridge";
import { guolaoFullFixture } from "./fixtures/qizheng-full-v3132-fixture";

import { QiZhengMoiraWheel } from "../src/renderers/qizheng/QiZhengMoiraWheel";
import { QiZhengStudio } from "../src/renderers/qizheng/QiZhengStudio";
import { normalizeQizhengkinContract } from "../src/renderers/qizheng/qizhengNatalNormalize";
import { chooseSelectValue } from "./helpers/select";

afterEach(() => vi.restoreAllMocks());

/**
 * 三个缺口的回归：
 * 1. 宿度制驱动 Moira 宿环/中心命度：今制/古制按 label 精确取 qizheng.mansions；
 *    无对应系统时显式「宿度未取数」，不得固定今制冒充。
 * 2. 流年 transit：契约 options 请求后，真实 qizheng.transit.planets 进入流曜带；
 *    未请求时保持未取数。
 * 3. 缩放后拖拽平移与重置回中（鼠标/触屏 pointer 事件）。
 */

const MANSION_BOUNDARIES = [
  { name: "角木", position: "01辰金36'16" },
  { name: "亢金", position: "25辰金39'23" },
  { name: "氐土", position: "01卯火05'33" },
  { name: "房日", position: "10卯火52'39" },
  { name: "心月", position: "13卯火03'07" },
  { name: "尾火", position: "17卯火24'03" },
  { name: "箕水", position: "25卯火00'41" },
  { name: "斗木", position: "03寅木20'33" },
  { name: "牛金", position: "25寅木33'30" },
  { name: "女土", position: "03丑土42'31" },
  { name: "虚日", position: "15丑土56'01" },
  { name: "危月", position: "26丑土07'17" },
  { name: "室火", position: "22子土39'25" },
  { name: "壁水", position: "15亥木00'10" },
  { name: "奎木", position: "01戌火45'44" },
  { name: "娄金", position: "17戌火07'29" },
  { name: "胃土", position: "03酉金53'03" },
  { name: "昴日", position: "20酉金38'36" },
  { name: "毕月", position: "28酉金19'18" },
  { name: "觜火", position: "11申水58'19" },
  { name: "参水", position: "12申水49'30" },
  { name: "井木", position: "21申水21'23" },
  { name: "鬼金", position: "21未月16'35" },
  { name: "柳土", position: "25未月34'29" },
  { name: "星日", position: "09午日19'46" },
  { name: "张月", position: "15午日49'46" },
  { name: "翼火", position: "03巳水56'11" },
  { name: "轸水", position: "19巳水36'54" },
];

const HOUSES = [
  { index: 0, name: "命宫", branchName: "戌" },
  { index: 1, name: "财帛宫", branchName: "酉" },
  { index: 2, name: "兄弟宫", branchName: "申" },
  { index: 3, name: "田宅宫", branchName: "未" },
  { index: 4, name: "男女宫", branchName: "午" },
  { index: 5, name: "奴仆宫", branchName: "巳" },
  { index: 6, name: "夫妻宫", branchName: "辰" },
  { index: 7, name: "疾厄宫", branchName: "卯" },
  { index: 8, name: "迁移宫", branchName: "寅" },
  { index: 9, name: "官禄宫", branchName: "丑" },
  { index: 10, name: "福德宫", branchName: "子" },
  { index: 11, name: "相貌宫", branchName: "亥" },
];

const PLANETS = [
  { id: "Sun", label: "日", fullName: "太阳", name: "太阳", longitude: 280.4744, retrograde: false, status: "顺行" },
  { id: "Moon", label: "月", fullName: "太阴", name: "太阴", longitude: 328.7886, retrograde: false, status: "顺行" },
];

/** 古制：仅把壁宿起点后移 2°，命度 346.19° 即落入娄金宿，用于证明宿环/命度随制切换。 */
const ANCIENT_BOUNDARIES = MANSION_BOUNDARIES.map((item) =>
  item.name === "壁水" ? { ...item, position: "17亥木00'10" } : item,
);

const TRANSIT_PLANETS = [
  {
    name: "太陽",
    longitude: 280.47443215639436,
    longitudeText: "280.47°",
    latitude: 0,
    latitudeText: "0.00°",
    signWestern: "摩羯",
    signChinese: "丑宫(星纪)",
    signDegree: 10.474432156394357,
    signDegreeText: "10.47°",
    element: "日",
    retrograde: false,
    status: "顺行",
    palaceIndex: -1,
    mansionName: "",
    mansionDegree: 0,
    mansionText: "—",
    signElement: "",
    isQidu: false,
    altitude: 0,
    altitudeText: "0.00°",
  },
  {
    name: "太陰",
    longitude: 328.7886,
    longitudeText: "328.79°",
    latitude: 0,
    latitudeText: "0.00°",
    signWestern: "水瓶",
    signChinese: "子宫(玄枵)",
    signDegree: 28.7886,
    signDegreeText: "28.79°",
    element: "月",
    retrograde: false,
    status: "顺行",
    palaceIndex: -1,
    mansionName: "",
    mansionDegree: 0,
    mansionText: "—",
    signElement: "",
    isQidu: false,
    altitude: 0,
    altitudeText: "0.00°",
  },
];

function contractResult(overrides: Record<string, any> = {}) {
  return {
    dateStr: "1990-01-01",
    qizheng: {
      chart: {
        liming: 346.19113593922225,
        ascendant: 15.236447869153542,
        mingGongBranchName: "戌",
      },
      bazi: { year_pillar: "庚午" },
      planets: PLANETS,
      houses: HOUSES,
      shensha: { items: [], branchMap: {} },
      dasha: { periods: [], currentIndex: -1, currentAge: null },
      transit: null,
      mansions: [
        { label: "今制", boundaries: MANSION_BOUNDARIES },
        { label: "古制", boundaries: ANCIENT_BOUNDARIES },
      ],
      ...overrides,
    },
  };
}

function renderWheel(result: any, extraProps: Record<string, any> = {}) {
  return render(
    <QiZhengMoiraWheel
      rootValue={result}
      chart={result?.qizheng?.chart}
      params={{ date: "1990-01-01", time: "12:00:00" }}
      {...extraProps}
    />,
  );
}

describe("七政 · 宿度制驱动 Moira 宿环/命度", () => {
  it("今制与古制按 label 取真实 qizheng.mansions，切换后宿名与入宿度变化", () => {
    const modern = renderWheel(contractResult(), { mansionSystem: "今制" });
    const modernWheel = modern.container.querySelector(".xuanyu-guolao-moira-wheel") as HTMLElement;
    expect(modernWheel.querySelectorAll(".moira-stellar-layer text").length).toBe(28);
    expect(modernWheel.querySelector(".moira-center")?.textContent).toContain("壁水");
    expect(modernWheel.querySelector(".moira-center")?.textContent).toContain("一度");
    modern.unmount();

    const ancient = renderWheel(contractResult(), { mansionSystem: "古制" });
    const ancientWheel = ancient.container.querySelector(".xuanyu-guolao-moira-wheel") as HTMLElement;
    expect(ancientWheel.querySelectorAll(".moira-stellar-layer text").length).toBe(28);
    // 古制壁宿起点后移 → 同一条真实命度 346.19° 落室火（今制为壁水），证明宿环随制切换。
    expect(ancientWheel.querySelector(".moira-center")?.textContent).toContain("室火");
    expect(ancientWheel.querySelector(".moira-center")?.textContent).not.toContain("壁水");
  });

  it("所选宿度制在契约中缺系统时显式宿度暂无数据，不固定回退今制", () => {
    const onlyModern = contractResult({
      mansions: [{ label: "今制", boundaries: MANSION_BOUNDARIES }],
    });
    const { container } = renderWheel(onlyModern, { mansionSystem: "古制" });
    const wheel = container.querySelector(".xuanyu-guolao-moira-wheel") as HTMLElement;
    const missing = Array.from(wheel.querySelectorAll(".moira-missing-label")).map((n) => n.textContent);
    expect(missing).toContain("宿度暂无数据");
    expect(wheel.querySelectorAll(".moira-stellar-layer text:not(.moira-missing-label)").length).toBe(0);
    const center = wheel.querySelector(".moira-center")?.textContent || "";
    expect(center).toContain("暂无数据");
    expect(center).not.toContain("壁水");
  });

  it("契约无对应系统的档位（mansionSystem=null）同样暂无数据；未传 prop 的旧调用沿用今制真值", () => {
    const unsupported = renderWheel(contractResult(), { mansionSystem: null });
    const unsupportedWheel = unsupported.container.querySelector(".xuanyu-guolao-moira-wheel") as HTMLElement;
    expect(unsupportedWheel.querySelector(".moira-stellar-layer")?.textContent).toContain("宿度暂无数据");
    expect(unsupportedWheel.querySelectorAll(".moira-stellar-layer text:not(.moira-missing-label)").length).toBe(0);
    unsupported.unmount();

    const legacy = renderWheel(contractResult());
    const legacyWheel = legacy.container.querySelector(".xuanyu-guolao-moira-wheel") as HTMLElement;
    expect(legacyWheel.querySelectorAll(".moira-stellar-layer text").length).toBe(28);
    expect(legacyWheel.querySelector(".moira-center")?.textContent).toContain("壁水");
  });
});

describe("七政 · 契约流年 transit 接线", () => {
  it("normalize 为繁体流曜补 id/label/fullName，真实 transit.planets 进入流曜带", () => {
    const result: any = normalizeQizhengkinContract(contractResult({
      planets: [],
      transit: {
        year: 2026,
        month: 10,
        day: 8,
        hour: 12,
        minute: 0,
        planets: TRANSIT_PLANETS,
      },
    }));
    expect(result.qizheng.transit?.planets?.[0]).toMatchObject({
      id: "Sun",
      label: "日",
      fullName: "太阳",
      longitude: 280.47443215639436,
    });

    const { container } = renderWheel(result);
    const wheel = container.querySelector(".xuanyu-guolao-moira-wheel") as HTMLElement;
    const layers = wheel.querySelector(".moira-planet-layers")?.textContent || "";
    expect(layers).toContain("日");
    expect(layers).toContain("月");
    expect(layers).not.toContain("流年星曜暂无数据");
  });

  it("未请求 transit 时流曜带保持暂无数据", () => {
    const { container } = renderWheel(contractResult({ planets: [] }));
    const wheel = container.querySelector(".xuanyu-guolao-moira-wheel") as HTMLElement;
    const missing = Array.from(wheel.querySelectorAll(".moira-missing-label")).map((n) => n.textContent);
    expect(missing).toContain("流年星曜暂无数据");
  });

  it("Studio 在坚七政参数中选择流时即重算；关闭时显式 none", () => {
    const onRecalculate = vi.fn();
    const year = 2005;
    const initial = contractResult();
    const chart = {
      kind: "qizhengkin",
      params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", longitude: 120, latitude: 30,
        options: { chartStyle: "qizhengkin", qizhengKinTransitDate: "2005-12-11", qizhengKinTransitTime: "07:45:00" } },
      result: initial,
    };
    const view = render(
      <QiZhengStudio chart={chart} result={initial} onRecalculate={onRecalculate} />,
    );

    expect(screen.queryByRole("tab", { name: "流时" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "七政参数设置" }));
    chooseSelectValue("流时", "custom");
    expect(onRecalculate).toHaveBeenCalledTimes(1);
    const firstPatch = onRecalculate.mock.lastCall?.[0];
    expect(firstPatch.options).toMatchObject({
      qizhengKinTransitMode: "custom", qizhengKinTransitDate: "2005-12-11", qizhengKinTransitTime: "07:45:00",
    });

    // 模拟计算返回：取到契约流时才增加结果页签。
    const withTransit = contractResult({
      transit: { year, month: 12, day: 11, hour: 7, minute: 45, planets: TRANSIT_PLANETS },
    });
    const nextChart = {
      ...chart,
      params: { ...chart.params, options: firstPatch.options },
      result: withTransit,
    };
    view.rerender(
      <QiZhengStudio chart={nextChart} result={withTransit} onRecalculate={onRecalculate} />,
    );
    expect(screen.getByRole("tab", { name: "流时", hidden: true })).toBeVisible();
    chooseSelectValue("流时", "none");
    expect(onRecalculate).toHaveBeenCalledTimes(2);
    const offPatch = onRecalculate.mock.lastCall?.[0];
    expect(offPatch.options).toMatchObject({
      qizhengKinTransitMode: "none", qizhengKinTransitDate: "2005-12-11", qizhengKinTransitTime: "07:45:00",
    });
  });
});

describe("七政 Moira · 缩放后拖拽平移与重置回中", () => {
  // jsdom 默认不实现 PointerEvent；与 chart3d 交互测试同法用 MouseEvent 承载坐标。
  beforeEach(() => vi.stubGlobal("PointerEvent", MouseEvent));
  afterEach(() => vi.unstubAllGlobals());

  it("放大后 pointer 拖拽改变 translate，重置恢复 scale=1 且回中", async () => {
    vi.spyOn(bridge, "calculateChartNative").mockResolvedValue({ result: guolaoFullFixture() } as any);
    const result = contractResult();
    const chart = {
      kind: "qizhengkin",
      params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", longitude: 120, latitude: 30 },
      result,
    };
    const { container } = render(<QiZhengStudio chart={chart} result={result} />);
    await waitFor(() => expect(container.querySelector(".qizheng-wheel-zoom-container")).toBeTruthy());

    fireEvent.click(screen.getByRole("button", { name: "放大星盘" }));
    fireEvent.click(screen.getByRole("button", { name: "放大星盘" }));
    const zoomBox = container.querySelector(".qizheng-wheel-zoom-container") as HTMLElement;
    expect(zoomBox).toBeTruthy();
    expect(zoomBox.style.transform).toContain("scale(1.2)");

    fireEvent.pointerDown(zoomBox, { pointerId: 1, clientX: 100, clientY: 100, button: 0 });
    fireEvent.pointerMove(zoomBox, { pointerId: 1, clientX: 160, clientY: 140 });
    fireEvent.pointerUp(zoomBox, { pointerId: 1 });
    expect(zoomBox.style.transform).toContain("translate(60px, 40px)");
    expect(zoomBox.style.transform).toContain("scale(1.2)");

    fireEvent.click(screen.getByRole("button", { name: "重置缩放并回中" }));
    expect(zoomBox.style.transform).toMatch(/translate\(0px(?:, 0px)?\)/);
    expect(zoomBox.style.transform).toContain("scale(1)");
  });

  it("未放大时不响应拖拽（避免 375px 页面被误平移）", async () => {
    vi.spyOn(bridge, "calculateChartNative").mockResolvedValue({ result: guolaoFullFixture() } as any);
    const result = contractResult();
    const chart = {
      kind: "qizhengkin",
      params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", longitude: 120, latitude: 30 },
      result,
    };
    const { container } = render(<QiZhengStudio chart={chart} result={result} />);
    await waitFor(() => expect(container.querySelector(".qizheng-wheel-zoom-container")).toBeTruthy());
    const zoomBox = container.querySelector(".qizheng-wheel-zoom-container") as HTMLElement;
    fireEvent.pointerDown(zoomBox, { pointerId: 2, clientX: 100, clientY: 100, button: 0 });
    fireEvent.pointerMove(zoomBox, { pointerId: 2, clientX: 180, clientY: 150 });
    fireEvent.pointerUp(zoomBox, { pointerId: 2 });
    expect(zoomBox.style.transform).toMatch(/translate\(0px(?:, 0px)?\)/);
    expect(zoomBox.style.transform).toContain("scale(1)");
  });
});
