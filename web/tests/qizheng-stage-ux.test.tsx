import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import * as bridge from "../src/platform/tauriBridge";
import { guolaoFullFixture } from "./fixtures/qizheng-full-v3132-fixture";
import { EmbeddedPreviewProvider } from "../src/components/workbench/WorkbenchChromeContext";
import { QiZhengStudio } from "../src/renderers/qizheng/QiZhengStudio";

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.removeItem("xuanyu.studio.qizheng.viewMode");
  localStorage.removeItem("xuanyu.studio.qizheng.pinnedSidebar");
});

const SAMPLE_OBJECTS = [
  { id: "Sun", label: "日", lon: 280.4, ra: 281.1, speed: 1.01 },
  { id: "Moon", label: "月", lon: 328.7, ra: 329.5, speed: 12.6 },
  { id: "Mars", label: "火", lon: 249.8, ra: 248.2, speed: 0.72 },
  { id: "Asc", label: "升", lon: 22.3, ra: 20.8 },
];

const SAMPLE_CHART = {
  kind: "qizhengkin",
  name: "我的命盘",
  params: {
    date: "1990-01-01",
    time: "12:00:00",
    zone: "+08:00",
    longitude: 120,
    latitude: 30,
    gender: 1,
    doubingSu28: 4,
  },
};

describe("七政四余盘面视觉、精简工具栏与即时联动验收", () => {
  it("工作台内隐藏盘面四角小字、渲染精密圆盘底框，并通过「盘面详情」浮层承载天文注记", async () => {
    vi.spyOn(bridge, "calculateChartNative").mockResolvedValue({
      result: guolaoFullFixture(SAMPLE_OBJECTS),
    } as any);

    const { container } = render(<QiZhengStudio chart={SAMPLE_CHART} />);
    await waitFor(() => expect(container.querySelector(".xuanyu-guolao-moira-wheel")).toBeTruthy());

    // 1. 精密圆形表盘底与外框存在，且无杂乱四角 SVG 文本
    expect(container.querySelector(".qizheng-dial-disc")).toBeTruthy();
    expect(container.querySelector(".qizheng-dial-bezel")).toBeTruthy();
    expect(container.querySelector(".moira-side-text")).toBeNull();

    // 2. 盘底「盘面详情」浮层可打开、展示真太阳时/经纬/基准并支持 Esc 关闭
    const metaBtn = screen.getByRole("button", { name: "查看盘面详情" });
    expect(metaBtn).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(metaBtn);
    const popover = screen.getByRole("dialog", { name: "盘面天文与口径注记" });
    expect(popover).toBeVisible();
    expect(popover).toHaveTextContent("1990-01-01 12:00:00");
    expect(popover).toHaveTextContent("120.00°E");
    expect(popover).toHaveTextContent("地心计算法");

    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "盘面天文与口径注记" })).toBeNull();
  });

  it("流年条去除手动「应用」改为失焦/回车自动生效，100% 默认态隐藏「重置」放大后出现", async () => {
    const calcSpy = vi.spyOn(bridge, "calculateChartNative").mockResolvedValue({
      result: guolaoFullFixture(SAMPLE_OBJECTS),
    } as any);

    const { container } = render(<QiZhengStudio chart={SAMPLE_CHART} />);
    await waitFor(() => expect(container.querySelector(".xuanyu-guolao-moira-wheel")).toBeTruthy());

    expect(screen.queryByRole("button", { name: "应用流年" })).toBeNull();
    expect(screen.queryByRole("button", { name: "重置缩放并回中" })).toBeNull();

    // 放大后出现重置按钮，点击重置后再次自动隐藏
    fireEvent.click(screen.getByRole("button", { name: "放大星盘" }));
    const resetBtn = screen.getByRole("button", { name: "重置缩放并回中" });
    expect(resetBtn).toBeVisible();
    fireEvent.click(resetBtn);
    expect(screen.queryByRole("button", { name: "重置缩放并回中" })).toBeNull();

    // 流年输入失焦自动生效触发流年重算
    const yearInput = screen.getByRole("spinbutton", { name: "流年年份" });
    fireEvent.change(yearInput, { target: { value: "2030" } });
    fireEvent.blur(yearInput);
    await waitFor(() =>
      expect(
        calcSpy.mock.calls.some(([req]: any[]) => req?.params?.predictive === 1 && String(req?.params?.date).startsWith("2030-")),
      ).toBe(true),
    );
  });

  it("首页内嵌精简模式隐藏重复盘名标题，单列态点击星曜在盘面舞台底部即时浮出唯一释义卡", async () => {
    vi.spyOn(bridge, "calculateChartNative").mockResolvedValue({
      result: guolaoFullFixture(SAMPLE_OBJECTS),
    } as any);

    const origRO = globalThis.ResizeObserver;
    class NarrowResizeObserver {
      private cb: ResizeObserverCallback;
      constructor(cb: ResizeObserverCallback) {
        this.cb = cb;
      }
      observe(target: Element) {
        this.cb([{ target, contentRect: { width: 640, height: 760 } as DOMRectReadOnly } as ResizeObserverEntry], this as any);
      }
      unobserve() {}
      disconnect() {}
    }
    vi.stubGlobal("ResizeObserver", NarrowResizeObserver);

    try {
      const { container } = render(
        <EmbeddedPreviewProvider value={true}>
          <QiZhengStudio chart={SAMPLE_CHART} />
        </EmbeddedPreviewProvider>,
      );
      await waitFor(() => expect(container.querySelector(".xuanyu-guolao-moira-wheel")).toBeTruthy());

      // 内嵌精简态不重复渲染「我的命盘」大标题，且视图切换为紧凑「简明 / 专业」
      expect(container.querySelector(".qizheng-command-title")).toBeNull();
      expect(screen.getByRole("radio", { name: "简明" })).toBeVisible();
      expect(screen.getByRole("radio", { name: "专业" })).toBeVisible();

      // 点击星盘太阳：释义卡直接呈现在 .qizheng-board-stage 内，且全页面唯一
      const sunNode = container.querySelector('[data-qizheng-planet="Sun"]:not([data-qizheng-transit]) .moira-hover-zone') as Element;
      expect(sunNode).toBeTruthy();
      fireEvent.click(sunNode);

      const stage = container.querySelector(".qizheng-board-stage") as HTMLElement;
      expect(within(stage).getByTestId("qizheng-inspector-card")).toBeVisible();
      expect(screen.getAllByTestId("qizheng-inspector-card")).toHaveLength(1);
    } finally {
      vi.stubGlobal("ResizeObserver", origRO);
    }
  });
});
