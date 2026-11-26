import { describe, expect, it } from "vitest";
import { cleanup, screen } from "@testing-library/react";
import { renderWorkspace } from "./helpers/render-workspace";
import { ModuleResults } from "../src/ModuleResults";

/** 分析盘（analysis）结论字段：金标 analysis b01 的 patterns/almutem/extraLots/fixedStarHits 原值。 */
const result = {
  patterns: [{ type: "stellium_sign", label: "Sign Stellium", sign: "Capricorn", points: ["Sun", "Saturn"] }],
  distribution: { elements: { Fire: 1, Earth: 3 }, modes: { Cardinal: 4 }, hemispheres: { east: 6 } },
  almutem: { winner: "Saturn", totals: { Sun: 19, Saturn: 37 } },
  extraLots: [{ id: "Pars Spirit", label: "Pars Spirit", sign: "Aquarius" }],
  fixedStarHits: [{ star: "Antares", cn: "蝎心心宿二", point: "Mars", orb: 0.1445592948267631 }],
};
const chart = (r: unknown) => ({ kind: "analysis", name: "分析盘", params: {}, result: r } as any);

describe("分析盘 · 结论字段", () => {
  it("格局类型/尊贵主星/阿拉伯点/恒星命中与容许度直接渲染后端原值", async () => {
    await renderWorkspace(<ModuleResults chart={chart(result)} />);
    const block = screen.getByTestId("analysis-conclusion");
    expect(block.textContent).toContain("stellium_sign");
    expect(block.textContent).toContain("Saturn");
    expect(block.textContent).toContain("Aquarius");
    expect(block.textContent).toContain("Antares");
    expect(block.textContent).toContain("0.145"); // orb 四舍五入到 3 位，仍来自后端原值
    cleanup();
  });

  it("无分析结果时显式未取数，不靠通用字段块兜底冒充", async () => {
    await renderWorkspace(<ModuleResults chart={chart({})} />);
    expect(screen.getByTestId("analysis-conclusion")).toBeTruthy();
    expect(screen.getByText(/分析盘结果未取数/)).toBeTruthy();
    cleanup();
  });
});
