import React from "react";
import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { ShuSuanBoard } from "../src/renderers/shusuan/ShuSuanBoard";

/**
 * 数算板 · 铁板神数入口：此前非参评（canping）技法一律落到
 * 「尚未取得星阙原版 Rust 实算结果」通用说明——铁板框架层其实可本地实算。
 * 现在铁板页签必须渲染真实框架面板；其余未移植派别保持如实说明。
 */
const chart = {
  kind: "shusuan",
  params: { date: "1985-06-20", time: "08:00:00", zone: "+08:00" },
  result: {
    nativePillars: { year: "乙丑", month: "壬午", day: "丁未", hour: "甲辰" },
  },
} as any;

describe("数算板 · 铁板框架层入口", () => {
  it("铁板页签渲染真实框架层（不再是通用「尚未取得」说明）", () => {
    render(<ShuSuanBoard chart={chart} />);
    fireEvent.click(screen.getByRole("tab", { name: "铁板神数" }));
    expect(screen.getByLabelText("铁板神数框架层")).toBeTruthy();
    expect(screen.getByText(/可复原框架层/)).toBeTruthy();
    expect(screen.queryByText(/尚未取得实算结果/)).toBeNull();
    // 四柱回显（真实输入）
    expect(screen.getByLabelText("铁板神数框架层")).toHaveTextContent("乙丑");
  });

  it("其余派别缺结果时显式未取数，不再声称未移植", () => {
    render(<ShuSuanBoard chart={chart} />);
    fireEvent.click(screen.getByRole("tab", { name: "鬼谷分定经" }));
    expect(screen.getByText(/鬼谷分定经暂无排盘结果/)).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: "蠢子数" }));
    expect(screen.getByText(/未取得蠢子数结果，请/)).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: "神数正传" }));
    expect(screen.getByRole("main", { name: "神数正传盘面" })).toBeVisible();
  });
});
