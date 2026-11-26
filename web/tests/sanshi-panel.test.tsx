import React from "react";
import { beforeEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { readFileSync } from "node:fs";
import path from "node:path";
import { SanShiUnitedPanel, splitSanshiSections } from "../src/renderers/sanshi/SanShiUnitedPanel";
import { collectMountedAiSnapshots, __resetAiSnapshots } from "../src/ai/snapshotRegistry";

/**
 * 三式合一移动端盘面 · 真实值 / 未取数 / AI 快照。
 *
 * 断言所用的「真实值」全部取自 web/tests/fixtures/sanshi-original-source-oracle.json：
 *  · 星历盘输入 = cases.pairs[*].expected.timespace.chart（原版 astropy 真盘，非本仓造数）；
 *  · 期望串 = buildSanShiUnitedSnapshotText 的 panel 口径金标（与 compute.ts 逐行同序装配）。
 * 面板只被喂这些真实数据，不得出现任何示例/估算值。
 */
const oracle: any = JSON.parse(
  readFileSync(path.resolve(process.cwd(), "tests/fixtures/sanshi-original-source-oracle.json"), "utf8"),
);
const PANEL_CASE = oracle.cases.find((c: any) => c.fn === "buildSanShiUnitedSnapshotText" && c.args[0].panel === true && c.args[0].panelIndex === 0);
const PANEL_SNAPSHOT: string = PANEL_CASE.expected;
const CHART = oracle.charts["rel0-ts"];
const DATE = PANEL_CASE.args[0].date as string;
const TIME = PANEL_CASE.args[0].time as string;
// 金标生成时使用 24 点换日；显式恢复该口径。未给经度时太阳时不能回显钟表时。
const PANEL_OPTIONS = { timeAlg: 1, after23NewDay: 0, lateZiHourUseNextDay: 1 };
const PANEL_WITHOUT_SOLAR = PANEL_SNAPSHOT
  .replace(/^真太阳时：.*$/m, "真太阳时：未取数")
  .replace(/^时间算法：.*$/m, "时间算法：直接时间");

/** 金标快照里的真实值行（逐行取自原版输出，不手写数值）。 */
function goldenLine(prefix: string): string {
  const line = PANEL_SNAPSHOT.split("\n").find((l) => l.startsWith(`${prefix}：`));
  if (!line) throw Error(`金标缺 ${prefix} 行`);
  return line;
}

beforeEach(() => {
  __resetAiSnapshots();
});

describe("合参段切分（【段名】整行口径）", () => {
  it("按整行【段名】切段，内联【】与段外前导行不误切", () => {
    const sections = splitSanshiSections("前导行\n【起盘信息】\n农历：丙午年九月初八\n\n【概览】\n局数：阴遁六局上元\n括注【内联】仍在段内");
    expect(sections.map((s) => s.name)).toEqual(["起盘信息", "概览"]);
    expect(sections[0].body).toContain("农历：丙午年九月初八");
    expect(sections[1].body).toContain("局数：阴遁六局上元");
    expect(sections[1].body).toContain("括注【内联】仍在段内");
    expect(splitSanshiSections("")).toEqual([]);
    expect(splitSanshiSections(null as any)).toEqual([]);
  });

  it("原版金标快照段名与面板切分一致（34 段全覆盖）", () => {
    const golden = Array.from(PANEL_SNAPSHOT.matchAll(/^【(.+?)】$/gm)).map((m: any) => m[1]);
    expect(splitSanshiSections(PANEL_SNAPSHOT).map((s) => s.name)).toEqual(golden);
    expect(golden.length).toBeGreaterThanOrEqual(30);
  });
});

describe("三式合一盘面 · 真实值", () => {
  it("有星历盘：三盘（遁甲/太乙/六壬）与合参段按原版金标渲染", async () => {
    const { container } = render(<SanShiUnitedPanel chart={CHART} dateStr={DATE} timeStr={TIME} zone="+08:00" />);
    const text = (): string => container.textContent || "";

    // 起盘信息（四柱/月将为真值，取自金标【起盘信息】段）
    expect(screen.getByLabelText("三式合一盘面")).toBeVisible();
    expect(screen.getByLabelText("四柱")).toHaveTextContent("丙午");
    expect(text()).toContain(goldenLine("月将").replace("月将：", ""));

    // 遁甲：局数/值符/值使（金标【概览】段真值）
    expect(text()).toContain(goldenLine("局数").replace("局数：", ""));
    expect(text()).toContain(goldenLine("值符").replace("值符：", ""));
    expect(text()).toContain(goldenLine("值使").replace("值使：", ""));

    // 六壬：金标【大六壬】段一课与三传真值
    const groups = screen.getByRole("tablist", { name: "三式信息分类" });
    fireEvent.click(within(groups).getByRole("tab", { name: "六壬" }));
    fireEvent.click(within(screen.getByRole("tablist", { name: "六壬分论" })).getByRole("tab", { name: "概览" }));
    expect(screen.getByRole("region", { name: "三式分论·大六壬" })).toHaveTextContent(goldenLine("一课").replace("一课：", ""));

    // 合参正文按分类显示，不再一次展开所有段落。
    fireEvent.click(within(groups).getByRole("tab", { name: "太乙" }));
    expect(screen.getByRole("region", { name: "三式分论·太乙" })).toHaveTextContent("時計太乙");

    // 有星历盘即不应出现外圈未取数
    expect(text()).not.toContain("星盘外圈（无星历盘");
  });

  it("AI 快照 sanshi.united：文本含原版合参段全文与未取数清单", async () => {
    render(<SanShiUnitedPanel chart={{ ...CHART, params: { options: PANEL_OPTIONS } }} dateStr={DATE} timeStr={TIME} zone="+08:00" question="问事进展" />);
    await waitFor(() => expect(collectMountedAiSnapshots().map((s) => s.id)).toContain("sanshi.united"));
    const snap = collectMountedAiSnapshots().find((s) => s.id === "sanshi.united")!;
    expect(snap.title).toContain("三式合一");
    expect(snap.text).toContain("占问：问事进展");
    expect(snap.text).toContain(PANEL_WITHOUT_SOLAR);
  });

  it("无星历盘：月将退中气过宫（历法规则）并显式标注外圈未取数", () => {
    const { container } = render(<SanShiUnitedPanel dateStr={DATE} timeStr={TIME} />);
    const text = container.textContent || "";
    expect(text).toContain("中气过宫");
    expect(text).toContain("未取数");
    expect(text).toContain("星盘外圈（无星历盘：星曜/人事宫位未取数）");
    // 三盘仍如实渲染（遁甲局数为原版引擎真值，不因缺盘而替换成示例值）
    expect(text).toContain(goldenLine("局数").replace("局数：", ""));
  });

  it("工作台的三式结果信封不冒充星历盘，仍按中气过宫排出三盘", () => {
    const { container } = render(<SanShiUnitedPanel
      chart={{ kind: "sanshi", params: { date: DATE, time: TIME, gender: "male" }, result: { engine: "sanshi-original-source" } }}
      dateStr={DATE} timeStr={TIME}
    />);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(container.textContent).toContain("中气过宫");
    expect(container.textContent).toContain(goldenLine("局数").replace("局数：", ""));
  });

  it("工作台完整占星信封与原始星历盘产生相同合参段", async () => {
    render(<SanShiUnitedPanel chart={{ kind: "astrology", params: { options: PANEL_OPTIONS }, result: { chart: CHART } }} dateStr={DATE} timeStr={TIME} zone="+08:00" />);
    expect(screen.queryByRole("alert")).toBeNull();
    await waitFor(() => expect(collectMountedAiSnapshots().find(s => s.id === "sanshi.united")?.text).toContain(PANEL_WITHOUT_SOLAR));
  });

  it("缺起局时刻：显式未取数，不产出任何盘面", () => {
    const { container } = render(<SanShiUnitedPanel chart={CHART} />);
    const text = container.textContent || "";
    expect(text).toContain("未取数");
    expect(text).toContain("三式合一需要「起局时刻」");
    expect(text).not.toContain("遁甲 · 九宫");
    expect(collectMountedAiSnapshots()).toHaveLength(0);
  });
});

