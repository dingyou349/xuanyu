import React from "react";
import { describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, fireEvent, waitFor } from "@testing-library/react";

// 面板本体（IndexedDB/BSC5/Rust 端点）由 planetarium-layers.test.tsx 覆盖；
// 本测试只验入口接线：默认 3D 场景、可切到七图层天图并透传观测参数、可切回。
vi.mock("../src/renderers/planetarium/PlanetariumLayersPanel", () => ({
  PlanetariumLayersPanel: (props: any) => (
    <div
      data-testid="layers-panel"
      data-date={props.chartParams && props.chartParams.date}
      data-time={props.chartParams && props.chartParams.time}
      data-lat={String(props.chartParams && props.chartParams.latitude)}
      data-hsys={String(props.chartParams && props.chartParams.hsys)}
      data-active={String(props.active)}
      data-theme={String(props.theme)}
    />
  ),
}));

import { PlanetariumMain } from "../src/planetarium/PlanetariumMain";

/**
 * 天文馆七图层面板入口：原版七层（地平/赤道/黄道/星座区间/宫位/宿区间/北斗）默认开，
 * 移动端此前无数据。面板（2D 天图 + 真实 Rust 数据 + AI 快照 planetarium.sky）必须在
 * 天文馆模块内可达：默认仍是原版 3D 场景，另给「七图层天图」切换。
 */
describe("天文馆 · 七图层天图入口", () => {
  it("三维尚未载入时切换，仍使用 fields 中的真实时间、地点和宫制", async () => {
    cleanup();
    const load = vi.spyOn(PlanetariumMain.prototype, "ensureLoaded").mockImplementation(() => {});
    render(<PlanetariumMain active fields={{
      date: { value: "2001-02-03" }, time: { value: "04:05:06" },
      zone: { value: "+09:00" }, lat: { value: 35.68 }, lon: { value: 139.76 }, hsys: { value: 2 },
    }} />);
    fireEvent.click(screen.getByRole("radio", { name: /七图层/ }));
    const panel = screen.getByTestId("layers-panel");
    expect(panel.getAttribute("data-date")).toBe("2001-02-03");
    expect(panel.getAttribute("data-time")).toBe("04:05:06");
    expect(panel.getAttribute("data-lat")).toBe("35.68");
    expect(panel.getAttribute("data-hsys")).toBe("2");
    load.mockRestore();
  });

  it("默认 3D 场景；切到七图层天图渲染数据面板（透传观测参数），可切回", async () => {
    cleanup();
    render(
      <PlanetariumMain
        active={true}
        chartParams={{
          date: "2026-10-17",
          time: "12:00:00",
          latitude: 39.9,
          longitude: 116.4,
          zone: "+08:00",
        }}
        theme="obsidian"
      />,
    );
    // 默认：3D 场景加载态，无 2D 面板
    expect(screen.queryByTestId("layers-panel")).toBeNull();
    expect(screen.getByText(/3D 真实星空天文馆/)).toBeTruthy();

    const scene = screen.getByRole("radio", { name: /3D 星空/, checked: true });
    scene.focus(); fireEvent.keyDown(scene, { key: "ArrowRight" });
    await waitFor(() => expect(screen.getByRole("radio", { name: /七图层/, checked: true })).toHaveFocus());
    const panel = screen.getByTestId("layers-panel");
    expect(panel.getAttribute("data-date")).toBe("2026-10-17");
    expect(panel.getAttribute("data-lat")).toBe("39.9");
    expect(panel.getAttribute("data-active")).toBe("true");
    expect(panel.getAttribute("data-theme")).toBe("obsidian");
    // 切到 2D 后不再渲染 3D 加载态
    expect(screen.queryByText(/3D 真实星空天文馆/)).toBeNull();

    fireEvent.click(screen.getByRole("radio", { name: /3D 星空/ }));
    expect(screen.queryByTestId("layers-panel")).toBeNull();
    expect(screen.getByText(/3D 真实星空天文馆/)).toBeTruthy();
  });
});
