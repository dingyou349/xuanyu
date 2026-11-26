import React from "react";
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { VedicKpTimingPanel } from "../src/renderers/vedic/VedicKpTimingPanel";
import moduleResults from "./fixtures/module-results.json";

// 真实 chart result 形状：jyotish.kp（india_kp_muhurta.rs::compute_kp）与
// jyotish.muhurta（compute_muhurta 的 sunrise/sunset/rahuKalam/yamaganda/gulika）。
const realJyotish = (moduleResults as any).india.jyotish;

describe("VedicKpTimingPanel KP 择时 / 副星（只显示 Rust 真值）", () => {
  it("KP 子主星层级来自 kp.kpLevels（Nak/Sub/Prati/Sook/Praana/Deha 按实际提供）", () => {
    const kp = realJyotish.kp;
    render(<VedicKpTimingPanel jyotish={realJyotish} />);
    const sunRow = screen.getByTestId("kp-level-Sun");
    for (const level of ["Nak", "Sub", "Prati", "Sook", "Praana", "Deha"]) {
      expect(sunRow).toHaveTextContent(kp.kpLevels.Sun[level]);
    }
    expect(screen.getByTestId("kp-level-Asc")).toHaveTextContent(kp.kpLevels.Asc.Praana);
    expect(screen.getByTestId("kp-level-North Node")).toHaveTextContent(kp.kpLevels["North Node"].Nak);
  });

  it("当令星 RP 来自 kp.rulingPlanets 五项 + set", () => {
    const rp = realJyotish.kp.rulingPlanets;
    render(<VedicKpTimingPanel jyotish={realJyotish} />);
    for (const key of ["lagnaSignLord", "lagnaNakLord", "moonSignLord", "moonNakLord", "weekdayLord"]) {
      expect(screen.getByTestId(`rp-${key}`)).toHaveTextContent(rp[key]);
    }
    const setRow = screen.getByTestId("rp-set");
    for (const lord of rp.set) {
      expect(setRow).toHaveTextContent(lord);
    }
  });

  it("日出/日落/Rahu Kalam/Yamaganda/Gulika 来自 muhurta 真值", () => {
    const muh = realJyotish.muhurta;
    render(<VedicKpTimingPanel jyotish={realJyotish} />);
    expect(screen.getByTestId("kp-window-sunrise")).toHaveTextContent(muh.sunrise);
    expect(screen.getByTestId("kp-window-sunset")).toHaveTextContent(muh.sunset);
    for (const key of ["rahuKalam", "yamaganda", "gulika"] as const) {
      const row = screen.getByTestId(`kp-window-${key}`);
      expect(row).toHaveTextContent(muh[key].start);
      expect(row).toHaveTextContent(muh[key].end);
    }
  });

  it("宫头 KP 子主星来自 kp.cuspalSubLords（按原生行数）", () => {
    const cusps = realJyotish.kp.cuspalSubLords;
    render(<VedicKpTimingPanel jyotish={realJyotish} />);
    expect(screen.getAllByTestId(/^cusp-\d+$/).length).toBe(cusps.length);
    expect(screen.getByTestId("cusp-1")).toHaveTextContent(cusps[0].subLord);
    expect(screen.getByTestId("cusp-1")).toHaveTextContent(cusps[0].starLord);
  });

  it("kp / muhurta 缺失时各分区显示未取数，不出现编造时刻", () => {
    render(<VedicKpTimingPanel jyotish={{}} />);
    const statuses = screen.getAllByRole("status");
    expect(statuses.length).toBeGreaterThanOrEqual(3);
    statuses.forEach((node) => expect(node).toHaveTextContent("未取数"));
    expect(screen.queryByTestId("kp-level-Sun")).toBeNull();
    expect(screen.queryByTestId("rp-lagnaSignLord")).toBeNull();
    expect(screen.queryByTestId("kp-window-sunrise")).toBeNull();
    expect(screen.queryByTestId("cusp-1")).toBeNull();
    expect(screen.getByTestId("vedic-kp-timing-panel")).not.toHaveTextContent(/\d{1,2}:\d{2}/);
  });

  it("部分取数：有 kp 无 muhurta 时，层级/RP 照常渲染，择时窗口显示未取数", () => {
    const kp = realJyotish.kp;
    render(<VedicKpTimingPanel jyotish={{ kp }} />);
    expect(screen.getByTestId("kp-level-Sun")).toHaveTextContent(kp.kpLevels.Sun.Sub);
    expect(screen.getByTestId("rp-lagnaSignLord")).toHaveTextContent(kp.rulingPlanets.lagnaSignLord);
    expect(screen.getByTestId("kp-windows-section")).toHaveTextContent("未取数");
    expect(screen.queryByTestId("kp-window-sunrise")).toBeNull();
  });

  it("muhurta 存在但个别窗口缺失：已有真值照常渲染，缺项显示未取数", () => {
    const muh = realJyotish.muhurta;
    render(
      <VedicKpTimingPanel jyotish={{ muhurta: { sunrise: muh.sunrise, rahuKalam: muh.rahuKalam } }} />,
    );
    expect(screen.getByTestId("kp-window-sunrise")).toHaveTextContent(muh.sunrise);
    expect(screen.getByTestId("kp-window-rahuKalam")).toHaveTextContent(muh.rahuKalam.start);
    expect(screen.getByTestId("kp-window-rahuKalam")).toHaveTextContent(muh.rahuKalam.end);
    expect(screen.getByTestId("kp-window-sunset")).toHaveTextContent("未取数");
    expect(screen.getByTestId("kp-window-yamaganda")).toHaveTextContent("未取数");
    expect(screen.getByTestId("kp-window-gulika")).toHaveTextContent("未取数");
    expect(screen.getByTestId("kp-levels-section")).toHaveTextContent("未取数");
    expect(screen.queryByTestId("kp-level-Sun")).toBeNull();
  });
});
