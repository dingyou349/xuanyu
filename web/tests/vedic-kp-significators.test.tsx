import React from "react";
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { VedicKpTimingPanel } from "../src/renderers/vedic/VedicKpTimingPanel";
import moduleResults from "./fixtures/module-results.json";

// 真实 chart result 形状：jyotish.kp.significators
// （india_kp_muhurta.rs::significators 299-359：A=宿主所属宫+其自宫，B=所居宫，
//  C=自宫，D=以本星为宿主之星所居宫+自宫；ranked=A→B→C→D 去重优先序）。
const realJyotish = (moduleResults as any).india.jyotish;
const sig = realJyotish.kp.significators;

describe("VedicKpTimingPanel KP 宫位指示星 Significators（原生 A/B/C/D 真值）", () => {
  it("逐曜 A/B/C/D/ranked 宫位序列均来自原生 significators", () => {
    render(<VedicKpTimingPanel jyotish={realJyotish} />);
    const planets = Object.keys(sig);
    expect(screen.getAllByTestId(/^sig-row-/).length).toBe(planets.length);

    for (const planet of planets) {
      const tiers = sig[planet];
      for (const tier of ["A", "B", "C", "D", "ranked"] as const) {
        const cell = screen.getByTestId(`sig-cell-${planet}-${tier}`);
        const values = tiers[tier];
        if (values.length === 0) {
          // 原生空数组 = 该级无宫位（真实空集），不得当作未取数，也不得补造
          expect(cell).toHaveTextContent("（无）");
          expect(cell).not.toHaveTextContent("未取数");
        } else {
          for (const house of values) {
            expect(cell).toHaveTextContent(String(house));
          }
        }
      }
    }
    // 具体样例：Sun 的 A 级 = 原生数组
    expect(screen.getByTestId("sig-cell-Sun-A")).toHaveTextContent(
      sig.Sun.A.map((h: number) => String(h)).join("、"),
    );
  });

  it("significators 缺失时分区显示未取数，不出现任何指示星行", () => {
    render(<VedicKpTimingPanel jyotish={{ kp: { kpLevels: realJyotish.kp.kpLevels } }} />);
    expect(screen.getByTestId("sig-section")).toHaveTextContent("未取数");
    expect(screen.queryAllByTestId(/^sig-row-/).length).toBe(0);
    expect(screen.queryAllByTestId(/^sig-cell-/).length).toBe(0);
  });

  it("部分取数：只有部分曜的指示星时，只渲染原生提供的曜", () => {
    render(
      <VedicKpTimingPanel jyotish={{ kp: { significators: { Sun: sig.Sun } } }} />,
    );
    expect(screen.getAllByTestId(/^sig-row-/).length).toBe(1);
    expect(screen.getByTestId("sig-row-Sun")).toHaveTextContent("太阳");
    expect(screen.getByTestId("sig-cell-Sun-D")).toHaveTextContent(
      sig.Sun.D.map((h: number) => String(h)).join("、"),
    );
    expect(screen.queryByTestId("sig-row-Moon")).toBeNull();
  });
});
