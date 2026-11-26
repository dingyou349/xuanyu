import React from "react";
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { VedicPanchangaPanel } from "../src/renderers/vedic/VedicPanchangaPanel";
import moduleResults from "./fixtures/module-results.json";

// 真实 chart result 形状：panchanga.nakshatra.detail
// （india_basics.rs::rich_nakshatra 240-253 + 静态 NAKSHATRA_RICH 表 883 行；
//  属性键：varna/gana/yoniAnimal/deity/activity/facing/windDir/element/gender/
//  purushartha/gunas/bodyPart/symbol/sanskrit/labelCn/rangeStart/rangeEnd/lord）。
const realJyotish = (moduleResults as any).india.jyotish;
const detail = realJyotish.panchanga.nakshatra.detail;

describe("VedicPanchangaPanel 月宿属性（原生 detail 表真值接线）", () => {
  it("逐属性渲染原生 detail：种姓/品性/兽相/神格/性向/元素等", () => {
    render(<VedicPanchangaPanel jyotish={realJyotish} />);
    for (const key of [
      "sanskrit",
      "labelCn",
      "varna",
      "gana",
      "yoniAnimal",
      "deity",
      "activity",
      "facing",
      "windDir",
      "element",
      "gender",
      "purushartha",
      "gunas",
      "bodyPart",
      "symbol",
      "lord",
      "rangeStart",
      "rangeEnd",
    ] as const) {
      expect(screen.getByTestId(`nak-detail-${key}`)).toHaveTextContent(String(detail[key]));
    }
    // 具体样例（fixture 月宿 Dhanishta / 虚）
    expect(screen.getByTestId("nak-detail-varna")).toHaveTextContent("奴僕");
    expect(screen.getByTestId("nak-detail-gana")).toHaveTextContent("鬼");
    expect(screen.getByTestId("nak-detail-yoniAnimal")).toHaveTextContent("狮");
  });

  it("detail 缺失时属性表显示未取数，且不出现任何属性行", () => {
    render(
      <VedicPanchangaPanel
        jyotish={{
          panchanga: {
            ...realJyotish.panchanga,
            nakshatra: { index: 23, name: "Dhanishta", label: "虚", pada: 4, lord: "Mars" },
          },
        }}
      />,
    );
    expect(screen.getByTestId("nak-detail-status")).toHaveTextContent("未取数");
    expect(screen.queryAllByTestId(/^nak-detail-/).length).toBe(1); // 只剩状态节点自身
    expect(screen.queryByTestId("nak-detail-varna")).toBeNull();
    // 基础月宿行仍照常渲染真值
    expect(screen.getByTestId("panchanga-nakshatra")).toHaveTextContent("Dhanishta");
  });

  it("属性个别键缺失时逐行显示未取数，不补造该属性", () => {
    render(
      <VedicPanchangaPanel
        jyotish={{
          panchanga: {
            ...realJyotish.panchanga,
            nakshatra: {
              ...realJyotish.panchanga.nakshatra,
              detail: { varna: "婆罗门", gana: "人" },
            },
          },
        }}
      />,
    );
    expect(screen.getByTestId("nak-detail-varna")).toHaveTextContent("婆罗门");
    expect(screen.getByTestId("nak-detail-gana")).toHaveTextContent("人");
    expect(screen.getByTestId("nak-detail-yoniAnimal")).toHaveTextContent("未取数");
    expect(screen.getByTestId("nak-detail-deity")).toHaveTextContent("未取数");
    expect(screen.getByTestId("nak-detail-deity")).not.toHaveTextContent("Vasus");
  });
});
