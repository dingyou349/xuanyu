import { renderWorkspace } from "./helpers/render-workspace";
import { describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { ModuleResults } from "../src/ModuleResults";

/** 太玄结论字段（金标 taixuan b01：guaNumber=3121 / 首 翕 / 玄首判词 / 星宿 軫十度 / 年干支 己巳）。 */
const PAN = {
  guaNumber: 3121,
  gua: { name: "翕", text: "陰來逆變，陽往順化，物退降集。" },
  xuanHead: { number: 58, judgment: "始中休终咎", sequence: "一从二从三违" },
  starLodge: { text: "軫十度" },
  selectedLines: [],
  allLines: [],
};
const result = { taixuan: PAN, ganzhi: { year: "己巳", month: "丙子", day: "丙寅", hour: "甲午" } };
const chart = (r: unknown) => ({ kind: "taixuan", name: "太玄", params: {}, result: r } as any);

describe("太玄 · 结论字段", () => {
  it("太玄数/首名与首辞/玄首判词/星宿/年干支直接渲染后端原值", async () => {
    await renderWorkspace(<ModuleResults chart={chart(result)} />);
    const block = screen.getByRole("main", { name: "太玄盘面" });
    expect(block.textContent).toContain("3121");
    expect(block.textContent).toContain("翕");
    expect(block.textContent).toContain("陰來逆變，陽往順化，物退降集。");
    expect(block.textContent).toContain("始中休终咎");
    expect(block.textContent).toContain("軫十度");
    expect(block.textContent).toContain("己巳");
    cleanup();
  });

  it("无 result.taixuan 段时显式未取数", async () => {
    await renderWorkspace(<ModuleResults chart={chart({})} />);
    expect(screen.getByRole("main", { name: "太玄盘面" })).toHaveTextContent("暂无太玄数据，请起盘");
    cleanup();
  });
});
