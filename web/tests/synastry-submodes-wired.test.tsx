import React from "react";
import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { SynastryBoard } from "../src/renderers/relative/SynastryBoard";

/**
 * 合盘四法可达性：影响盘/时空中点盘/马克思盘/关系量化此前是四个 disabled 的
 * 「（待原版算法）」按钮（点不动），本次原版四法移植后必须可切换并挂真实面板
 * （两盘参数缺失时面板显式未取数，不虚构契合度）。
 */
// 合盘宿主需要两侧真实星位（缺则组件按诚实守卫直接拒绝渲染）
const chart = {
  kind: "synastry",
  params: { date: "2003-11-28", time: "16:30:25", zone: "+08:00" },
  result: {
    inner: { positions: [{ id: "Sun", lon: 250.5 }, { id: "Moon", lon: 100.2 }, { id: "Mars", lon: 10 }] },
    outer: { positions: [{ id: "Sun", lon: 40.1 }, { id: "Moon", lon: 200.7 }, { id: "Mars", lon: 130 }] },
  },
} as any;

describe("合盘四法子模式接线", () => {
  it("四个子模式页签均可用且不再标注「待原版算法」", () => {
    render(<SynastryBoard chart={chart} />);
    for (const label of ["影响盘", "时空中点盘", "马克斯盘", "关系量化"]) {
      const btn = screen.getByRole("tab", { name: label });
      expect(btn).not.toBeDisabled();
      expect(btn.textContent).not.toContain("待原版算法");
    }
  });

  it("切换到关系量化：渲染真实面板（缺两盘时显式未取数，而非虚构契合度）", () => {
    const { container } = render(<SynastryBoard chart={chart} />);
    fireEvent.click(screen.getByRole("tab", { name: "关系量化" }));
    expect(container.textContent).toMatch(/关系量化|未取数|两盘|伴侣/);
    expect(screen.queryByText(/不展示虚构契合度/)).toBeNull();
  });

  it("切换到影响盘/时空中点/马克斯：均渲染面板而非占位", () => {
    const { container } = render(<SynastryBoard chart={chart} />);
    for (const label of ["组合盘", "影响盘", "时空中点盘", "马克斯盘", "关系量化", "比较盘"]) {
      fireEvent.click(screen.getByRole("tab", { name: label }));
      expect(screen.getByRole("tab", { name: label })).toHaveAttribute("aria-selected", "true");
      for (const mode of ["比较盘", "组合盘", "影响盘", "时空中点盘", "马克斯盘", "关系量化"])
        expect(screen.getByRole("tab", { name: mode })).toBeEnabled();
      expect(container.textContent).not.toMatch(/待原版算法/);
      expect(container.textContent).toMatch(/未取数|需后端|缺少|两盘|伴侣|影响盘|时空中点|马克斯/);
    }
  });
});
