import React from "react";
import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { VedicAshtakavargaPanel } from "../src/renderers/vedic/VedicAshtakavargaPanel";
import moduleResults from "./fixtures/module-results.json";

// 真实 chart result 形状：jyotish.ashtakavarga.kakshya / kakshyaLords / sodhana
// （india_basics.rs::ashtakavarga 539-628：kakshya = 逐曜 12 座 × 8 分曜 0/1 格；
//  sodhana = Trikona/Ekadhipatya 归约后逐座数组）。
const realJyotish = (moduleResults as any).india.jyotish;
const av = realJyotish.ashtakavarga;

describe("VedicAshtakavargaPanel Kakshya 分曜格 / Sodhana 归约（原生真值）", () => {
  it("Kakshya 默认展示原生第一曜逐座逐分曜 0/1 真值", () => {
    render(<VedicAshtakavargaPanel jyotish={realJyotish} />);
    const planets = Object.keys(av.kakshya);
    const lords = av.kakshyaLords;
    const first = planets[0];

    // 分曜切换选项 = 原生 kakshya 的曜集合（不虚增曜）
    expect(screen.getAllByTestId(/^kakshya-opt-/).length).toBe(planets.length);
    // 分曜列表头 = 原生 kakshyaLords
    expect(screen.getAllByTestId(/^kakshya-lord-head-/).length).toBe(lords.length);

    const grid = av.kakshya[first];
    for (let i = 0; i < grid.length; i++) {
      for (let j = 0; j < lords.length; j++) {
        expect(screen.getByTestId(`kakshya-cell-${first}-${i}-${j}`)).toHaveTextContent(
          String(grid[i][j]),
        );
      }
    }
  });

  it("Kakshya 逐曜切换：点击原生曜按钮后只展示该曜真实格", () => {
    render(<VedicAshtakavargaPanel jyotish={realJyotish} />);
    const planets = Object.keys(av.kakshya);
    const first = planets[0];
    const target = planets[planets.length - 1];

    fireEvent.click(screen.getByTestId(`kakshya-opt-${target}`));
    const grid = av.kakshya[target];
    for (let i = 0; i < grid.length; i++) {
      for (let j = 0; j < av.kakshyaLords.length; j++) {
        expect(screen.getByTestId(`kakshya-cell-${target}-${i}-${j}`)).toHaveTextContent(
          String(grid[i][j]),
        );
      }
    }
    // 切换后不再残留其他曜的格
    expect(screen.queryByTestId(`kakshya-cell-${first}-0-0`)).toBeNull();
  });

  it("Sodhana 归约逐座数组与列名来自原生 sodhana / sarvaBySign", () => {
    render(<VedicAshtakavargaPanel jyotish={realJyotish} />);
    const sodhana = av.sodhana;
    const planets = Object.keys(sodhana);
    const cols = sodhana[planets[0]].length;

    // 列名与原生 sarvaBySign 星座一一对应（同序）
    for (let i = 0; i < cols; i++) {
      const head = screen.getByTestId(`sodhana-head-${i}`);
      expect(head).toHaveTextContent(av.sarvaBySign[i].sign);
      expect(head).toHaveTextContent(av.sarvaBySign[i].label);
    }
    for (const planet of planets) {
      const values = sodhana[planet];
      for (let i = 0; i < values.length; i++) {
        expect(screen.getByTestId(`sodhana-cell-${planet}-${i}`)).toHaveTextContent(
          String(values[i]),
        );
      }
    }
  });

  it("kakshya / sodhana 缺失时各自分区显示未取数，不出现任何格子或分数", () => {
    render(
      <VedicAshtakavargaPanel
        jyotish={{ ashtakavarga: { available: true, sarvaBySign: av.sarvaBySign } }}
      />,
    );
    expect(screen.getByTestId("kakshya-section")).toHaveTextContent("未取数");
    expect(screen.getByTestId("sodhana-section")).toHaveTextContent("未取数");
    expect(screen.queryAllByTestId(/^kakshya-opt-/).length).toBe(0);
    expect(screen.queryAllByTestId(/^kakshya-cell-/).length).toBe(0);
    expect(screen.queryAllByTestId(/^sodhana-cell-/).length).toBe(0);
    expect(screen.queryAllByTestId(/^sodhana-head-/).length).toBe(0);
  });

  it("仅有 kakshya 无 kakshyaLords 时同样按未取数处理（无法给定分曜列）", () => {
    render(
      <VedicAshtakavargaPanel
        jyotish={{ ashtakavarga: { available: true, kakshya: av.kakshya } }}
      />,
    );
    expect(screen.getByTestId("kakshya-section")).toHaveTextContent("未取数");
    expect(screen.queryAllByTestId(/^kakshya-cell-/).length).toBe(0);
  });

  it("ashtakavarga 整块缺失时不渲染 kakshya / sodhana 分区", () => {
    render(<VedicAshtakavargaPanel jyotish={{}} />);
    expect(screen.getByRole("status")).toHaveTextContent("未取数");
    expect(screen.queryByTestId("kakshya-section")).toBeNull();
    expect(screen.queryByTestId("sodhana-section")).toBeNull();
  });
});
