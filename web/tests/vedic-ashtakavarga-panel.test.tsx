import React from "react";
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { VedicAshtakavargaPanel } from "../src/renderers/vedic/VedicAshtakavargaPanel";
import moduleResults from "./fixtures/module-results.json";

// 真实 chart result 形状：jyotish.ashtakavarga（india_basics.rs::ashtakavarga）
// bhinna = BAV 逐曜 12 座原始分；sarvaBySign = SAV；sodhyaPinda = 归约后 Pinda。
const realJyotish = (moduleResults as any).india.jyotish;

describe("VedicAshtakavargaPanel 八分（BAV 12 座 × 7 曜 + SAV 保留）", () => {
  it("渲染 BAV 逐曜逐座真值（bhinna）", () => {
    const av = realJyotish.ashtakavarga;
    render(<VedicAshtakavargaPanel jyotish={realJyotish} />);
    expect(screen.getByTestId("vedic-ashtakavarga-panel")).toHaveTextContent("Ashtakavarga");

    for (const sign of ["Aries", "Sagittarius", "Pisces"]) {
      const value = av.bhinna.Sun[sign];
      expect(screen.getByTestId(`bav-Sun-${sign}`)).toHaveTextContent(String(value));
    }
    const saturnValue = av.bhinna.Saturn.Aquarius;
    expect(screen.getByTestId("bav-Saturn-Aquarius")).toHaveTextContent(String(saturnValue));
  });

  it("保留 SAV（sarvaBySign）真值与总分", () => {
    const av = realJyotish.ashtakavarga;
    render(<VedicAshtakavargaPanel jyotish={realJyotish} />);
    for (const row of av.sarvaBySign.slice(0, 3)) {
      expect(screen.getByTestId(`sav-${row.sign}`)).toHaveTextContent(String(row.bindu));
      expect(screen.getByTestId(`sav-${row.sign}`)).toHaveTextContent(row.label);
    }
    expect(screen.getByTestId("vedic-ashtakavarga-panel")).toHaveTextContent('总分未取数');
  });

  it("SAV 有缺项时不把缺失星座的分数当作零", () => {
    render(<VedicAshtakavargaPanel jyotish={{ ashtakavarga: { available: true,
      sarvaBySign: [{ sign: 'Aries', label: '白羊', bindu: 29 }, { sign: 'Taurus', label: '金牛' }],
    } }} />);
    const section = screen.getByTestId('sav-section');
    expect(screen.getByTestId('sav-Taurus')).toHaveTextContent('未取数');
    expect(section).not.toHaveTextContent('总分：29');
    expect(section).toHaveTextContent('总分未取数');
  });

  it("Sodhya Pinda（归约后合计）同样取真值", () => {
    const av = realJyotish.ashtakavarga;
    render(<VedicAshtakavargaPanel jyotish={realJyotish} />);
    expect(screen.getByTestId("pinda-Sun")).toHaveTextContent(String(av.sodhyaPinda.Sun.total));
    expect(screen.getByTestId("pinda-Saturn")).toHaveTextContent(String(av.sodhyaPinda.Saturn.total));
  });

  it("available:false 时显示未取数并透出原生 reason，不渲染任何分数", () => {
    render(<VedicAshtakavargaPanel jyotish={{ ashtakavarga: { available: false, reason: "missing_planets" } }} />);
    const root = screen.getByTestId("vedic-ashtakavarga-panel");
    expect(screen.getByRole("status")).toHaveTextContent("未取数");
    expect(root).toHaveTextContent("missing_planets");
    expect(screen.queryByTestId("bav-Sun-Aries")).toBeNull();
    expect(screen.queryByTestId("sav-Aries")).toBeNull();
    expect(root.querySelector(".horosa-india-sav-grid")).toBeNull();
    expect(root.querySelector(".horosa-india-bav-grid")).toBeNull();
  });

  it("ashtakavarga 整块缺失时显示未取数，不出现编造数字", () => {
    render(<VedicAshtakavargaPanel jyotish={{}} />);
    const root = screen.getByTestId("vedic-ashtakavarga-panel");
    expect(screen.getByRole("status")).toHaveTextContent("未取数");
    expect(screen.queryByTestId("bav-Sun-Aries")).toBeNull();
    expect(screen.queryByTestId("pinda-Sun")).toBeNull();
    // 缺失时不渲染任何数据表，也不出现任何分数
    expect(root.querySelectorAll("table").length).toBe(0);
    expect(root.querySelectorAll(".horosa-india-sav-cell").length).toBe(0);
  });

  it("部分取数：只有 SAV 时逐座真值渲染，BAV 区域显示未取数", () => {
    const sav = realJyotish.ashtakavarga.sarvaBySign;
    render(<VedicAshtakavargaPanel jyotish={{ ashtakavarga: { available: true, sarvaBySign: sav } }} />);
    expect(screen.getByTestId(`sav-${sav[0].sign}`)).toHaveTextContent(String(sav[0].bindu));
    const bavSection = screen.getByTestId("bav-section");
    expect(bavSection).toHaveTextContent("未取数");
    expect(screen.queryByTestId("bav-Sun-Aries")).toBeNull();
  });
});
