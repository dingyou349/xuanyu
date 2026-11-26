import React from "react";
import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { VedicPlanetDetailPanel } from "../src/renderers/vedic/VedicPlanetDetailPanel";
import moduleResults from "./fixtures/module-results.json";

// 真实 chart result 形状：shadbalaBphs[planet].vimsopaka[group].perChart
// （india_strengths.rs::vimsopaka_bala 361-388 生成、717-732 挂载；
//  perChart = {"1":{dignity,contribution},"2":...,"60":...}，键为分盘除数）。
const realJyotish = (moduleResults as any).india.jyotish;

// 真实 Rust 输出快照（同一 vimsopaka_bala 契约，dignity 为原生档位键、contribution 为原生权重分）。
// 来源：.data/verification/modules/india-direct.json → jyotish.shadbalaBphs.Sun.vimsopaka.shadvarga.perChart
const REAL_SUN_SHADVARGA_PERCHART = {
  "1": { dignity: "adhimitra", contribution: 3 },
  "2": { dignity: "adhimitra", contribution: 1 },
  "3": { dignity: "adhimitra", contribution: 2 },
  "9": { dignity: "neutral", contribution: 0.8333 },
  "12": { dignity: "adhimitra", contribution: 1 },
  "30": { dignity: "enemy", contribution: 0.0833 },
};

describe("VedicPlanetDetailPanel Vimśopaka 逐分盘明细（perChart 原生真值）", () => {
  it("默认展示原生首个曜与首个分组的分盘清单（键即原生 perChart 键）", () => {
    const perChart = realJyotish.shadbalaBphs.Sun.vimsopaka.shadvarga.perChart;
    const keys = Object.keys(perChart);
    render(<VedicPlanetDetailPanel jyotish={realJyotish} />);

    expect(screen.getAllByTestId(/^vimchart-row-/).length).toBe(keys.length);
    for (const key of keys) {
      const row = screen.getByTestId(`vimchart-row-Sun-shadvarga-${key}`);
      expect(row).toHaveTextContent(`D${key}`);
      // fixture 该分盘未给出 dignity/contribution（null）→ 显示未取数，不补造档位
      expect(row).toHaveTextContent("未取数");
    }
    // 分组与曜选择器均为原生提供的集合
    expect(screen.getAllByTestId(/^vimchart-group-/).length).toBe(
      Object.keys(realJyotish.shadbalaBphs.Sun.vimsopaka).length,
    );
    expect(screen.getAllByTestId(/^vimchart-opt-/).length).toBe(7);
  });

  it("perChart 提供的 dignity/contribution 逐项照实渲染（原生 Rust 输出快照）", () => {
    const shadbala = {
      Sun: {
        vimsopaka: {
          shadvarga: { total: 6.5, max: 20, perChart: REAL_SUN_SHADVARGA_PERCHART },
        },
      },
    };
    render(<VedicPlanetDetailPanel jyotish={{ shadbalaBphs: shadbala }} />);

    expect(screen.getByTestId("vimchart-row-Sun-shadvarga-1")).toHaveTextContent("D1");
    expect(screen.getByTestId("vimchart-row-Sun-shadvarga-1")).toHaveTextContent("adhimitra");
    expect(screen.getByTestId("vimchart-row-Sun-shadvarga-1")).toHaveTextContent("3");
    expect(screen.getByTestId("vimchart-dignity-Sun-shadvarga-9")).toHaveTextContent("neutral");
    expect(screen.getByTestId("vimchart-contribution-Sun-shadvarga-9")).toHaveTextContent("0.8333");
    expect(screen.getByTestId("vimchart-contribution-Sun-shadvarga-30")).toHaveTextContent(
      "0.0833",
    );
    expect(screen.getByTestId("vimchart-row-Sun-shadvarga-30")).toHaveTextContent("enemy");
    expect(screen.getByTestId("vimchart-summary")).toHaveTextContent("6.5");
    expect(screen.getByTestId("vimchart-summary")).toHaveTextContent("20");
  });

  it("分组与曜切换：切到原生其他曜/分组后展示其 perChart", () => {
    render(<VedicPlanetDetailPanel jyotish={realJyotish} />);

    const moonShadvarga = realJyotish.shadbalaBphs.Moon.vimsopaka.shadvarga.perChart;
    fireEvent.click(screen.getByTestId("vimchart-opt-Moon"));
    expect(screen.getAllByTestId(/^vimchart-row-/).length).toBe(
      Object.keys(moonShadvarga).length,
    );
    expect(screen.getByTestId("vimchart-row-Moon-shadvarga-1")).toBeInTheDocument();
    expect(screen.queryByTestId("vimchart-row-Sun-shadvarga-1")).toBeNull();

    const sunShodasavarga = realJyotish.shadbalaBphs.Sun.vimsopaka.shodasavarga.perChart;
    fireEvent.click(screen.getByTestId("vimchart-opt-Sun"));
    fireEvent.click(screen.getByTestId("vimchart-group-shodasavarga"));
    expect(screen.getAllByTestId(/^vimchart-row-/).length).toBe(
      Object.keys(sunShodasavarga).length,
    );
    expect(screen.getByTestId("vimchart-row-Sun-shodasavarga-60")).toHaveTextContent("D60");
  });

  it("vimsopaka 存在但 perChart 缺失时，逐分盘分区显示未取数", () => {
    render(
      <VedicPlanetDetailPanel
        jyotish={{ shadbalaBphs: { Sun: { vimsopaka: { shadvarga: { total: 6.5, max: 20 } } } } }}
      />,
    );
    // 分组总分（真值）照常渲染
    expect(screen.getByTestId("vimsopaka-Sun-shadvarga")).toHaveTextContent("6.5");
    expect(screen.getByTestId("vimchart-section")).toHaveTextContent("未取数");
    expect(screen.queryAllByTestId(/^vimchart-row-/).length).toBe(0);
  });

  it("vimsopaka 整块缺失时，逐分盘分区显示未取数，不编造分盘档位", () => {
    const partial = {
      nakshatras: { Moon: { index: 4, name: "Rohini", label: "毕", lord: "Moon", pada: 2 } },
      shadbalaBphs: { Sun: { totalVirupa: 380 } },
    };
    render(<VedicPlanetDetailPanel jyotish={partial} />);
    expect(screen.getByTestId("vimchart-section")).toHaveTextContent("未取数");
    expect(screen.queryAllByTestId(/^vimchart-row-/).length).toBe(0);
    expect(screen.queryAllByTestId(/^vimchart-opt-/).length).toBe(0);
  });
});
