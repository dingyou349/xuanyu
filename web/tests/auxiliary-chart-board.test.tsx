import { afterEach, beforeEach, describe, it, expect } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { AuxiliaryChartBoard } from "../src/renderers/AuxiliaryChartBoard";

describe("AuxiliaryChartBoard · 辅盘汉堡学派90°转盘与高阶星盘", () => {
  beforeEach(() => { sessionStorage.clear(); localStorage.clear(); });
  afterEach(() => { sessionStorage.clear(); localStorage.clear(); });
  const sampleChart = {
    kind: "germany",
    result: {
      positions: [
        { id: "Sun", lon: 45.0, sign: "Taurus" },
        { id: "Moon", lon: 135.0, sign: "Leo" },
      ],
      midpoints: [{ idA: "Sun", idB: "Moon", lon: 90.0, sign: "Cancer", signlon: 0 }],
      tnp: [{ id: "Cupido", lon: 15.0 }],
    },
  };

  it("渲染顶部四大工具Tab与右侧12子盘导航", () => {
    render(<AuxiliaryChartBoard chart={sampleChart} />);
    expect(screen.getByRole("tabpanel", { name: "行星中点" })).toBeVisible();
    expect(screen.getByText("90°中点盘")).toBeVisible();
    expect(screen.getByText("行星中点")).toBeVisible();
    expect(screen.getByText("图形星历")).toBeVisible();
    expect(screen.getByText("六宫框")).toBeVisible();
    expect(screen.getByText("调波盘")).toBeVisible();
    expect(screen.getByText("龙盘")).toBeVisible();
    expect(screen.getByText("占星地图")).toBeVisible();
  });

  it("图形星历缺少真实本命盘时提示，避免展示示意图", () => {
    render(<AuxiliaryChartBoard chart={sampleChart} />);
    fireEvent.click(screen.getByText("图形星历"));
    expect(screen.getByText("缺少真实本命盘，无法绘制参考线。")).toBeVisible();
  });

  it("支持切换至六宫框与中点树", () => {
    render(<AuxiliaryChartBoard chart={sampleChart} />);
    fireEvent.click(screen.getByText("六宫框"));
    expect(screen.getByRole("combobox", { name: "六宫框选择" })).toBeVisible();
    fireEvent.click(screen.getByText("行星中点"));
    expect(screen.getByRole("group", { name: "太阳 / 月亮" })).toBeVisible();
  });
});
