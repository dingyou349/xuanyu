import { renderWorkspace } from "./helpers/render-workspace";
import { describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { ModuleResults } from "../src/ModuleResults";

/** 地占护盾与占读都来自同一份真实起盘结果。 */
const result = {
  figures: [{ nameZh: "民众", nameEn: "Populus", dots: [0, 0, 0, 0] }],
  reading: {
    figures16: Array.from({ length: 16 }, () => ({ nameZh: "道路", nameEn: "Via", dots: [1, 1, 1, 1] })),
    summary: "道路 · 变动",
  },
  sections: [],
};
const chart = (r: unknown) => ({ kind: "geomancy", name: "地占", params: {}, result: r } as any);

describe("地占 · 独立面板", () => {
  it("图形名与占读来自 result 原值", async () => {
    await renderWorkspace(<ModuleResults chart={chart(result)} />);
    expect(screen.getByText("护盾方盘 · 十六图形")).toBeTruthy();
    expect(screen.getAllByRole("img", { name: "道路点阵" })).toHaveLength(16);
    expect(screen.getAllByText(/道路/).length).toBeGreaterThan(0);
    cleanup();
  });

  it("没有真实护盾时不出示例图形", async () => {
    await renderWorkspace(<ModuleResults chart={chart({})} />);
    expect(screen.getByTestId("geomancy-degrade")).toBeTruthy();
    cleanup();
  });
});
