import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { AstroInfoDeck } from "../src/renderers/astro/AstroInfoDeck";

const chart = {
  kind: "astrology",
  name: "笔记页测试",
  params: { date: "2000-01-01", time: "12:00:00", zone: "+08:00" },
  result: {
    chart: {
      objects: [
        { id: "Sun", lon: 15, sign: "Aries", signlon: 15 },
        { id: "Moon", lon: 90, sign: "Cancer", signlon: 0 },
      ],
      houses: [],
    },
  },
} as any;

describe("占星信息甲板 · 笔记页签", () => {
  it("页签与参考端同序（信息/相位/行星/古典/可能性/格局/埃及）+ 笔记与批注分字段存储", () => {
    render(<AstroInfoDeck chartData={chart} />);
    const tabs = screen.getAllByRole("tab").map((tab) => tab.textContent?.trim());
    // 参考端 AstroChartMain 右栏 7 档，顺序逐字一致；其后是本端自有的解读/笔记/批注
    expect(tabs.slice(0, 7)).toEqual(["信息", "相位", "行星", "古典", "可能性", "格局", "埃及"]);
    for (const name of ["信息", "相位", "行星", "古典", "可能性", "格局", "埃及", "解读", "笔记", "批注"]) {
      expect(tabs).toContain(name);
    }
    fireEvent.click(screen.getByRole("tab", { name: "笔记" }));
    expect(screen.getByLabelText("命盘笔记区块")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "批注" }));
    expect(screen.getByLabelText("命盘批注区块")).toBeInTheDocument();
  });
});
