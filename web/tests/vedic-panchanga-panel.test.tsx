import React from "react";
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { VedicPanchangaPanel } from "../src/renderers/vedic/VedicPanchangaPanel";
import moduleResults from "./fixtures/module-results.json";

// 真实 chart result 形状：字段名与取值直接来自原生 Rust jyotish.panchanga
// （india_basics.rs::panchanga / rich_nakshatra）。
const realJyotish = (moduleResults as any).india.jyotish;

describe("VedicPanchangaPanel 五支（Rust jyotish.panchanga 真值接线）", () => {
  it("渲染原生 panchanga：tithi / vara / nakshatra(含 pada) / yoga / karana / 日出", () => {
    const pan = realJyotish.panchanga;
    render(<VedicPanchangaPanel jyotish={realJyotish} />);
    const root = screen.getByTestId("vedic-panchanga-panel");

    // Tithi
    expect(root).toHaveTextContent(`${pan.tithi.index}. ${pan.tithi.name}`);
    expect(root).toHaveTextContent(pan.tithi.paksha);
    // Vara
    expect(root).toHaveTextContent(`${pan.vara.label} · ${pan.vara.name}`);
    expect(root).toHaveTextContent(pan.vara.lord.label);
    // 月宿含 pada（Rust nakshatra_from_lon）
    expect(root).toHaveTextContent(
      `${pan.nakshatra.index}. ${pan.nakshatra.name} · ${pan.nakshatra.label}`,
    );
    expect(root).toHaveTextContent(`第 ${pan.nakshatra.pada} pada`);
    expect(root).toHaveTextContent(pan.nakshatra.lord);
    // Yoga / Karana
    expect(root).toHaveTextContent(`${pan.yoga.index}. ${pan.yoga.name}`);
    expect(root).toHaveTextContent(`${pan.karana.index}. ${pan.karana.name}`);
    // 日出时间（Rust panchanga.sunrise）
    expect(screen.getByTestId("panchanga-sunrise")).toHaveTextContent(pan.sunrise);
  });

  it("panchanga 整块缺失时显示「未取数」，且不出现任何编造的五支取值", () => {
    render(<VedicPanchangaPanel jyotish={{}} />);
    const root = screen.getByTestId("vedic-panchanga-panel");
    expect(screen.getByRole("status")).toHaveTextContent("未取数");
    // 未取数状态不得带出任何具体五支值
    expect(root).not.toHaveTextContent("Panchami");
    expect(root).not.toHaveTextContent("Monday");
    expect(root).not.toHaveTextContent("Dhanishta");
    expect(root).not.toHaveTextContent("Siddhi");
    expect(root).not.toHaveTextContent(/\d{2}:\d{2}:\d{2}/);
  });

  it("缺少 jyotish 时同样只显示未取数", () => {
    render(<VedicPanchangaPanel />);
    expect(screen.getByRole("status")).toHaveTextContent("未取数");
  });

  it("部分字段缺失：已有真值照常渲染，缺失项显示未取数，不回退固定值", () => {
    const partial = {
      panchanga: {
        tithi: { index: 5, name: "Panchami", paksha: "Shukla", progress: 0.02618309372146636 },
      },
    };
    render(<VedicPanchangaPanel jyotish={partial} />);
    const root = screen.getByTestId("vedic-panchanga-panel");
    expect(root).toHaveTextContent("5. Panchami");
    expect(screen.getByTestId("panchanga-vara")).toHaveTextContent("未取数");
    expect(screen.getByTestId("panchanga-nakshatra")).toHaveTextContent("未取数");
    expect(screen.getByTestId("panchanga-yoga")).toHaveTextContent("未取数");
    expect(screen.getByTestId("panchanga-karana")).toHaveTextContent("未取数");
    expect(screen.getByTestId("panchanga-sunrise")).toHaveTextContent("未取数");
    // 不得编造任何未提供的值
    expect(root).not.toHaveTextContent("Monday");
    expect(root).not.toHaveTextContent("Dhanishta");
  });
});
