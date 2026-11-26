import { renderWorkspace } from "./helpers/render-workspace";
import { describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { ModuleResults } from "../src/ModuleResults";

/** 皇极经世（wangji）结论字段：金标 wangji b01 的 result.raw 原值。 */
const RAW = {
  日期: "1989-01-01 12:00",
  干支: ["戊辰", "甲子", "辛酉", "甲午", "甲子"],
  會: 7,
  運: 192,
  世: 2301,
  運卦動爻: 6,
  世卦動爻: 4,
  正卦: "大過",
  運卦: "姤",
  世卦: "巽",
  旬卦: "小畜",
  年卦: "訟",
};
const result = {
  raw: RAW,
  lunarDate: { text: "一九八九年十二月五日" },
  solarTerm: "冬至",
  sections: [{ title: "元会运世", rows: [{ label: "运", value: "192（12/30）" }, { label: "世", value: "2301（9/12）" }] }],
  classics: { selectedKey: "huangji_jingshi_shu", sections: [{ level: 2, title: "提要", content: "臣等谨案" }] },
};
const chart = (r: unknown) => ({ kind: "wangji", name: "皇极经世", params: {}, result: r } as any);

describe("皇极经世 · 结论字段", () => {
  it("五柱干支/正卦運卦世卦/元会运世数字直接渲染 result.raw 原值", async () => {
    await renderWorkspace(<ModuleResults chart={chart(result)} />);
    const block = screen.getByTestId("wangji-conclusion");
    expect(block.textContent).toContain("戊辰");
    expect(block.textContent).toContain("甲子");
    expect(block.textContent).toContain("辛酉");
    expect(block.textContent).toContain("甲午");
    expect(block.textContent).toContain("大過");
    expect(block.textContent).toContain("姤");
    expect(block.textContent).toContain("巽");
    expect(block.textContent).toContain("7");
    expect(block.textContent).toContain("12");
    expect(block.textContent).toContain("9");
    expect(screen.getByRole("tabpanel", { name: "概览" })).toHaveTextContent("192（12/30）");
    expect(screen.getByRole("tabpanel", { name: "概览" })).toHaveTextContent("2301（9/12）");
    cleanup();
  });

  it("经典分栏仍显示（原 inline 分支迁移后不丢）", async () => {
    await renderWorkspace(<ModuleResults chart={chart(result)} />);
    fireEvent.click(within(screen.getByRole("tablist", { name: "皇极信息" })).getByRole("tab", { name: "经典" }));
    expect(screen.getByRole("tabpanel", { name: "经典" })).toHaveTextContent("臣等谨案");
    cleanup();
  });

  it("无 result.raw 时显式未取数，不显示示例卦", async () => {
    await renderWorkspace(<ModuleResults chart={chart({})} />);
    expect(screen.getByRole("main", { name: "皇极经世盘面" })).toHaveTextContent("当前没有皇极经世结果，请起盘");
    expect(screen.queryByTestId("wangji-conclusion")).toBeNull();
    cleanup();
  });
});
