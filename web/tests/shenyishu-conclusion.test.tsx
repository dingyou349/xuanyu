import { renderWorkspace } from "./helpers/render-workspace";
import { describe, expect, it } from "vitest";
import { cleanup, screen, within } from "@testing-library/react";
import { ModuleResults } from "../src/ModuleResults";

/**
 * 神易数结论字段上屏（真值取自 scripts/conclusion-assertions/expected-all.json 的 shenyishu b01，
 * 原始 payload 见 rust/server-rs/tests/goldens/shenyishu.json.gz）。
 * 只断言后端 result.shenyishu 的原值直出，前端不得重算、不得用示例值兜底。
 */
const PAN = {
  total: 199,
  totalFormula: "年柱 己巳=70 + 月柱 丙子=28 + 日柱 丙寅=10 + 时柱 甲午=91",
  lianshan: "乾",
  guicang: "山",
  pillars: [{ label: "年柱", ganzhi: "己巳", wuxing: "土火", code: 70 }],
  roles: [{ key: "百位", role: "主将", number: 1, gua: "坎", yinyang: "阳" }],
  jixiong: { level: "平", score: 0, detail: "吉凶参半，谨慎行事", reasons: [] },
};
const chart = (result: unknown) => ({ kind: "shenyishu", name: "神易数", params: {}, result } as any);

describe("神易数 · 结论字段", () => {
  it("总合/算式/连山/归藏/吉凶直接渲染后端 result.shenyishu 原值", async () => {
    await renderWorkspace(<ModuleResults chart={chart({ shenyishu: PAN })} />);
    const block = screen.getByTestId("shenyishu-conclusion");
    expect(block.textContent).toContain("199");
    expect(block.textContent).toContain("年柱 己巳=70 + 月柱 丙子=28 + 日柱 丙寅=10 + 时柱 甲午=91");
    expect(block.textContent).toContain("乾");
    expect(block.textContent).toContain("山");
    expect(block.textContent).toContain("吉凶参半，谨慎行事");
    const summary = within(block).getByRole("region", { name: "盘面摘要" });
    expect(summary).toHaveTextContent("199");
    expect(summary).toHaveTextContent("评分 0");
    expect(summary).toHaveTextContent("吉凶参半，谨慎行事");
    expect(within(block).getByRole("region", { name: "四柱与数码" })).toHaveTextContent("数码 70");
    expect(within(block).getByRole("region", { name: "兵占三位" })).toHaveTextContent("主将");
    cleanup();
  });

  it("无 result.shenyishu 段时显式未取数，不补造示例盘", async () => {
    await renderWorkspace(<ModuleResults chart={chart({})} />);
    expect(screen.getByRole("status")).toHaveTextContent("暂无神易数数据，请起盘。");
    expect(screen.queryByTestId("shenyishu-conclusion")).toBeNull();
    cleanup();
  });
});
