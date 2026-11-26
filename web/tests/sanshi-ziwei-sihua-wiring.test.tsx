import React from "react";
import { beforeEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { readFileSync } from "node:fs";
import path from "node:path";
import { computeSanshiUnited } from "../src/platform/sanshi/compute";
import { calculateZiweiFull } from "../src/platform/ziwei/ziweiCalculation";
import { buildSanShiZiweiSihuaSnapshotLines } from "../src/platform/sanshi/sanShiZiWeiSihuaSlice.js";
import { SanShiUnitedPanel } from "../src/renderers/sanshi/SanShiUnitedPanel";
import { __resetAiSnapshots, collectMountedAiSnapshots } from "../src/ai/snapshotRegistry";
import { chooseSelectOption } from "./helpers/select";

/**
 * 紫微四化段（原版 SanShiZiWeiSihua 叠加盘）真接线：
 *  · compute 层用本地 TS 紫微引擎 calculateZiweiFull 按起课时刻现排盘，产出 ziweiSihua 入参，
 *    再交原版 buildSanShiUnitedSnapshotText 产【紫微四化】段（段内容来自 vendored 逐字切片）；
 *  · 大运顺逆依赖性别：缺性别 → 只出生年四化（剔除 houses[].direction），绝不按默认性别推大运。
 */
const DATE = "1990-06-15";
const TIME = "10:30:00";

beforeEach(() => {
  __resetAiSnapshots();
});

describe("三式合一 · 紫微四化段真接线（compute 层）", () => {
  it("有性别：本地紫微引擎现排盘 → 快照含【紫微四化】的生年/大运/流年三行真实四化", () => {
    const res: any = computeSanshiUnited({ date: DATE, time: TIME, gender: "male" });
    expect(res.ziweiSihua).toBeTruthy();
    expect(res.ziweiSihua.chart.houses.length).toBe(12);
    expect(Array.isArray(res.ziweiSihua.chart.houses[0].direction)).toBe(true);
    expect(res.snapshot).toContain("\n【紫微四化】\n");
    expect(res.snapshot).toContain("◆ 生年四化（庚）：");
    expect(res.snapshot).toContain("◆ 大运四化");
    expect(res.snapshot).toContain("◆ 流年四化");
    expect(res.unavailable.join("；")).not.toContain("紫微");
  });

  it("快照里的紫微四化段与本地紫微引擎独立算出的段逐字一致（证明走真实引擎，非手写文案）", () => {
    const res: any = computeSanshiUnited({ date: DATE, time: TIME, gender: "male" });
    const independent: any = calculateZiweiFull({ date: DATE, time: TIME, gender: "male" });
    const lines = buildSanShiZiweiSihuaSnapshotLines(independent.chart, 0, 0);
    expect(lines.length).toBeGreaterThanOrEqual(3);
    for (const line of lines) expect(res.snapshot).toContain(line);
  });

  it("紫微四化跟起课时间算法与时区，直接时间和真太阳时跨时辰时分别按实际时辰安星", () => {
    const params = { date: DATE, time: "09:10:00", zone: "+09:00", lon: 120, lat: 30, gender: "male" };
    const civil = computeSanshiUnited({ ...params, options: { timeAlg: 1 } });
    const solar = computeSanshiUnited({ ...params, options: { timeAlg: 0 } });
    const expected = calculateZiweiFull({ ...params, timeAlg: 0 });
    expect(civil.ziweiSihua?.chart.birth).toBe(`${DATE} 09:10:00`);
    expect(solar.ziweiSihua?.chart.birth).toBe(expected.chart.birth);
    expect(solar.ziweiSihua?.chart.lifeHouseIndex).not.toBe(civil.ziweiSihua?.chart.lifeHouseIndex);
  });

  it("缺性别：只出生年四化，不推大运/流年，并在 unavailable 说明缺什么", () => {
    const res: any = computeSanshiUnited({ date: DATE, time: TIME });
    expect(res.snapshot).toContain("◆ 生年四化（庚）：");
    expect(res.snapshot).not.toContain("◆ 大运四化");
    expect(res.snapshot).not.toContain("◆ 流年四化");
    expect(res.ziweiSihua.chart.houses[0].direction).toBeNull();
    expect(res.unavailable.some((item: string) => item.indexOf("紫微大运/流年四化（缺性别") === 0)).toBe(true);
  });

  it("性别可从宿主 chart.params.gender 取（三式宿主不另开性别开关）", () => {
    const res: any = computeSanshiUnited({
      date: PANEL_DATE, time: PANEL_TIME, chart: { ...CHART, params: { gender: "female" } },
    });
    const independent: any = calculateZiweiFull({ date: PANEL_DATE, time: PANEL_TIME, gender: "female" });
    const lines = buildSanShiZiweiSihuaSnapshotLines(independent.chart, 0, 0);
    expect(Array.isArray(res.ziweiSihua.chart.houses[0].direction)).toBe(true);
    for (const line of lines) expect(res.snapshot).toContain(line);
  });

  it("无起局时刻：不产紫微四化段（整页仍如实未取数）", () => {
    const res: any = computeSanshiUnited({ time: TIME, gender: "male" });
    expect(res.ok).toBe(false);
    expect(res.snapshot).toBe("");
  });
});

const oracle: any = JSON.parse(
  readFileSync(path.resolve(process.cwd(), "tests/fixtures/sanshi-original-source-oracle.json"), "utf8"),
);
const PANEL_CASE = oracle.cases.find(
  (item: any) => item.fn === "buildSanShiUnitedSnapshotText" && item.args[0].panel === true && item.args[0].panelIndex === 0,
);
const CHART = oracle.charts["rel0-ts"];
const PANEL_DATE = PANEL_CASE.args[0].date as string;
const PANEL_TIME = PANEL_CASE.args[0].time as string;

describe("三式合一 · 紫微四化面板呈现", () => {
  it("有性别：面板【三式·紫微四化】直接显示本地紫微引擎算出的真实四化正文，不再写未取数/未接线", () => {
    const chart = { ...CHART, params: { gender: "male" } } as any;
    render(<SanShiUnitedPanel chart={chart} dateStr={PANEL_DATE} timeStr={PANEL_TIME} zone="+08:00" />);
    fireEvent.click(within(screen.getByRole("tablist", { name: "三式信息分类" })).getByRole("tab", { name: "紫微四化" }));
    const sihua = screen.getByRole("region", { name: "三式分论·紫微四化" });
    const independent: any = calculateZiweiFull({ date: PANEL_DATE, time: PANEL_TIME, gender: "male" });
    const lines = buildSanShiZiweiSihuaSnapshotLines(independent.chart, 0, 0);
    expect(lines.length).toBeGreaterThanOrEqual(3);
    for (const line of lines) {
      const fields = line.startsWith("◆") ? line.split("：")[1].split("；") : [line];
      for (const field of fields) expect(sihua.textContent).toContain(field);
    }
    expect(sihua.textContent).toContain("四化随当前紫微流派");
    expect(sihua.textContent).not.toContain("未取数");
    expect(sihua.textContent).not.toContain("未接线");
  });

  it("缺性别：面板仍显示生年四化正文 + 明确写出缺性别（不静默略过）", () => {
    render(<SanShiUnitedPanel chart={CHART} dateStr={PANEL_DATE} timeStr={PANEL_TIME} zone="+08:00" />);
    fireEvent.click(within(screen.getByRole("tablist", { name: "三式信息分类" })).getByRole("tab", { name: "紫微四化" }));
    const sihua = screen.getByRole("region", { name: "三式分论·紫微四化" });
    const noGender: any = calculateZiweiFull({ date: PANEL_DATE, time: PANEL_TIME });
    const birthLine = buildSanShiZiweiSihuaSnapshotLines(noGender.chart, 0, 0)[0];
    expect(birthLine).toContain("◆ 生年四化");
    expect(sihua.textContent).toContain(birthLine);
    expect(sihua.textContent).not.toContain("◆ 大运四化");
    expect(sihua.textContent).toContain("紫微大运/流年四化（缺性别");
  });

  it("切换大运会重置流年，判读与 AI 文本同步使用所选运年", () => {
    const chart = { ...CHART, params: { gender: "male" } } as any;
    render(<SanShiUnitedPanel chart={chart} dateStr={PANEL_DATE} timeStr={PANEL_TIME} zone="+08:00" />);
    fireEvent.click(within(screen.getByRole("tablist", { name: "三式信息分类" })).getByRole("tab", { name: "紫微四化" }));
    const daxian = screen.getByRole("combobox", { name: "三式四化大运" });
    fireEvent.click(daxian);
    const second = screen.getAllByRole("option")[1].textContent!;
    fireEvent.keyDown(daxian, { key: "Escape" });
    chooseSelectOption("三式四化大运", second);
    const year = screen.getByRole("combobox", { name: "三式四化流年" });
    fireEvent.click(year);
    const selected = screen.getAllByRole("option")[2].textContent!;
    fireEvent.keyDown(year, { key: "Escape" });
    chooseSelectOption("三式四化流年", selected);
    const independent = calculateZiweiFull({ date: PANEL_DATE, time: PANEL_TIME, zone: "+08:00", gender: "male" });
    const lines = buildSanShiZiweiSihuaSnapshotLines(independent.chart, 1, 2);
    expect(collectMountedAiSnapshots().find(item => item.id === "sanshi.united")?.text).toContain(lines[2]);
    expect(screen.getByRole("region", { name: "流年四化" })).toHaveTextContent(selected.replace(/\s+/g, " "));
  });
});
