import React from "react";
import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { AuxiliaryChartBoard } from "../src/renderers/auxiliary/AuxiliaryChartBoard";

/**
 * 辅盘子技法可达性：ACG（占星地图）此前只有「未移植」状态条；
 * 本次移植后该子页必须挂真实 AcgPanel（线数据仍走后端 → 面板 fail-closed 显式未取数，
 * 不本地近似）。其余未移植子页保持如实状态说明。
 */
const chart = { kind: "auxiliary", params: { date: "2003-11-28", time: "16:30:25" }, result: {} } as any;

describe("辅盘 · 占星地图子页接线", () => {
  it("ACG 子页渲染真实 AcgPanel（不再是「尚未迁移」状态条）", async () => {
    const { container } = render(<AuxiliaryChartBoard chart={chart} />);
    fireEvent.click(screen.getByRole("tab", { name: "占星地图" }));
    expect(await screen.findByText(/占星地图（ACG）/)).toBeVisible();
    expect(container.querySelector(".acg-panel")).toBeTruthy();
    expect(screen.queryByText(/ACG 占星地图（线系\/地心日心\/大圆等角\/paran 与底图）尚未迁移/)).toBeNull();
  });

  it("卜卦/骰子/世俗子页同样挂真实面板", () => {
    const { container } = render(<AuxiliaryChartBoard chart={chart} />);
    fireEvent.click(screen.getByRole("tab", { name: "卜卦盘" }));
    expect(container.textContent).toMatch(/卜卦|宫主星|未取数/);
    fireEvent.click(screen.getByRole("tab", { name: "骰子" }));
    expect(container.textContent).toMatch(/骰子|投掷|需后端|未取数/);
    fireEvent.click(screen.getByRole("tab", { name: "世俗盘" }));
    expect(container.textContent).toMatch(/世俗|入宫|未取数|需后端/);
    // 三个子页都不再显示「未移植」状态条
    expect(container.textContent).not.toMatch(/尚未迁移/);
  });

  it("择日盘/巴比伦子页同样挂真实面板（缺后端项显式标注）", () => {
    const { container } = render(<AuxiliaryChartBoard chart={chart} />);
    fireEvent.click(screen.getByRole("tab", { name: "择日盘" }));
    expect(container.textContent).toMatch(/择日|用事|未取数|需后端/);
    fireEvent.click(screen.getByRole("tab", { name: "巴比伦" }));
    expect(container.textContent).toMatch(/巴比伦|微黄道|未取数|需后端/);
    expect(container.textContent).not.toMatch(/尚未迁移/);
  });

  it("量化盘直接显示工作台，缺失真实星位时给出提示", () => {
    render(<AuxiliaryChartBoard chart={{ ...chart, params: {} }} />);
    fireEvent.click(screen.getByRole("tab", { name: "量化盘" }));
    expect(screen.getByRole("tab", { name: "行星中点" })).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: "90°中点盘" }));
    expect(screen.getByText(/没有可用的本命星体位置/)).toBeTruthy();
  });

  it("重新载入量化盘后回到上次选中的工具页", () => {
    const first = render(<AuxiliaryChartBoard chart={chart} variant="quant" />);
    fireEvent.click(screen.getByRole("tab", { name: "六宫框" }));
    first.unmount();

    render(<AuxiliaryChartBoard chart={chart} variant="quant" />);
    expect(screen.getByRole("combobox", { name: "六宫框选择" })).toBeVisible();
  });
});
