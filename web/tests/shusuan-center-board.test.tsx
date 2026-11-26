import React from "react";
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { ShuSuanCenterBoard } from "../src/renderers/shusuan/ShuSuanCenterBoard";
import source from "../../rust/horosa-shusuan/test-data/shusuan-canping-source-oracle.json";

/**
 * 严禁造假：ShuSuanCenterBoard 的黑名单门派分支（仅被 ShuSuanBoard 路由屏蔽）里
 * 曾写死 "1221" / 泽天夬 / 初刻 / 大定正传 / 考刻已定 / "0000·安和有泰" /
 * "决断分明，利涉大川" 等假值。死分支与假值一并删除，未接线门派只显示明确未取数状态。
 */
describe("数算中主舞台（ShuSuanCenterBoard）严禁造假契约", () => {
  const baseProps = {
    dateStr: "2003-11-28",
    timeStr: "16:30:25",
    ke: "初刻",
    pillars: [
      { key: "year", label: "年柱", ganzhi: "癸未" },
      { key: "month", label: "月柱", ganzhi: "癸亥" },
      { key: "day", label: "日柱", ganzhi: "甲申" },
      { key: "hour", label: "时柱", ganzhi: "壬申" },
    ],
    shaozi: {},
    full: {},
    tieban: {},
    fendjing: {},
    beiji: {},
    nanji: {},
    chunzi: {},
    canping: {},
    heluo: {},
    zhengchuan: {},
    selectedPalace: "命宮",
    setSelectedPalace: () => {},
  };

  it("源码不再残留被路由屏蔽分支中的固定条文/卦名/刻数假值", () => {
    const src = fs.readFileSync(
      path.resolve(process.cwd(), "src/renderers/shusuan/ShuSuanCenterBoard.tsx"),
      "utf-8"
    );
    for (const banned of ["1221", "泽天夬", "安和有泰", "大定正传", "考刻已定", "决断分明", "初刻"]) {
      expect(src).not.toContain(banned);
    }
  });

  it("未接线门派只显示明确未取数状态，不渲染任何固定盘面", () => {
    const { unmount } = render(<ShuSuanCenterBoard {...baseProps} activeSchool="zhengchuan" />);
    expect(screen.getByRole("status").textContent).toMatch(/未接线|未移植|未取数/);
    for (const fabricated of ["1221", "泽天夬", "大定正传", "考刻已定"]) {
      expect(document.body.textContent).not.toContain(fabricated);
    }
    unmount();

    render(<ShuSuanCenterBoard {...baseProps} activeSchool="shaozi" />);
    expect(screen.getByRole("status").textContent).toMatch(/未接线|未移植|未取数/);
    expect(document.body.textContent).not.toContain("安和有泰");
  });

  it("已接线的参评数分支仍照常渲染原生实算输出", () => {
    const fixture = source.cases[4]!;
    const data = fixture.expected as any;
    render(<ShuSuanCenterBoard {...baseProps} activeSchool="canping" canping={data} />);
    expect(screen.getByText("邵子参评数")).toBeDefined();
    expect(screen.getAllByText(String(data.benming.verses.numShun)).length).toBeGreaterThan(0);
    expect(screen.getAllByText(data.benming.verses.textShun).length).toBeGreaterThan(0);
  });
});
