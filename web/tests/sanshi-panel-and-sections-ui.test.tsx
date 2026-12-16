import React from "react";
import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import {
  SanShiUnitedPanel,
  SANSHI_DEEP_TABS,
  SANSHI_PROMOTED_SECTIONS,
  pickSanshiPromotedSections,
  splitSanshiSections,
} from "../src/renderers/sanshi/SanShiUnitedPanel";
import { __resetAiSnapshots, collectMountedAiSnapshots } from "../src/ai/snapshotRegistry";
import { computeSanshiUnited } from "../src/platform/sanshi/compute";
import { calculateZiweiFull } from "../src/platform/ziwei/ziweiCalculation";
import { buildSanShiZiweiSihuaSnapshotLines } from "../src/platform/sanshi/sanShiZiWeiSihuaSlice.js";
import { chooseSelectOption } from "./helpers/select";

const oracle: any = JSON.parse(
  readFileSync(path.resolve(process.cwd(), "tests/fixtures/sanshi-original-source-oracle.json"), "utf8"),
);
const PANEL_CASE = oracle.cases.find(
  (c: any) => c.fn === "buildSanShiUnitedSnapshotText" && c.args[0].panel === true && c.args[0].panelIndex === 0,
);
const PANEL_SNAPSHOT: string = PANEL_CASE.expected;
const CHART = oracle.charts["rel0-ts"];
const DATE = PANEL_CASE.args[0].date as string;
const TIME = PANEL_CASE.args[0].time as string;
const PANEL_OPTIONS = { timeAlg: 1, after23NewDay: 0, lateZiHourUseNextDay: 1 };
const PANEL_WITHOUT_SOLAR = PANEL_SNAPSHOT
  .replace(/^真太阳时：.*$/m, "真太阳时：未取数")
  .replace(/^时间算法：.*$/m, "时间算法：直接时间");

function goldenLine(prefix: string): string {
  const line = PANEL_SNAPSHOT.split("\n").find((l) => l.startsWith(`${prefix}：`));
  if (!line) throw Error(`金标缺 ${prefix} 行`);
  return line;
}

function goldenSectionBody(name: string): string {
  const lines = PANEL_SNAPSHOT.split("\n");
  const at = lines.findIndex((line) => line.trim() === `【${name}】`);
  if (at < 0) throw Error(`金标缺【${name}】段`);
  const first = lines[at + 1];
  if (!first) throw Error(`金标【${name}】段无正文`);
  return first.trim();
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

    expect(screen.getByLabelText("三式合一盘面")).toBeVisible();
    expect(screen.getByLabelText("四柱")).toHaveTextContent("丙午");
    expect(text()).toContain(goldenLine("月将").replace("月将：", ""));

    expect(text()).toContain(goldenLine("局数").replace("局数：", ""));
    expect(text()).toContain(goldenLine("值符").replace("值符：", ""));
    expect(text()).toContain(goldenLine("值使").replace("值使：", ""));

    const groups = screen.getByRole("tablist", { name: "三式信息分类" });
    fireEvent.click(within(groups).getByRole("tab", { name: "六壬" }));
    fireEvent.click(within(screen.getByRole("tablist", { name: "六壬分论" })).getByRole("tab", { name: "概览" }));
    expect(screen.getByRole("region", { name: "三式分论·大六壬" })).toHaveTextContent(goldenLine("一课").replace("一课：", ""));

    fireEvent.click(within(groups).getByRole("tab", { name: "太乙" }));
    expect(screen.getByRole("region", { name: "三式分论·太乙" })).toHaveTextContent("時計太乙");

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
    expect(text).toContain("暂无数据");
    expect(text).toContain("星盘外圈（无星历盘：星曜/人事宫位未取数）");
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
    await waitFor(() => expect(collectMountedAiSnapshots().find((s) => s.id === "sanshi.united")?.text).toContain(PANEL_WITHOUT_SOLAR));
  });

  it("缺起局时刻：显式未取数，不产出任何盘面", () => {
    const { container } = render(<SanShiUnitedPanel chart={CHART} />);
    const text = container.textContent || "";
    expect(text).toContain("暂无数据");
    expect(text).toContain("三式合一需要「起局时刻」");
    expect(text).not.toContain("遁甲 · 九宫");
    expect(collectMountedAiSnapshots()).toHaveLength(0);
  });
});

describe("用神 / 化解 / 紫微四化 三段独立呈现", () => {
  function openSection(group: string, section?: string) {
    fireEvent.click(within(screen.getByRole("tablist", { name: "三式信息分类" })).getByRole("tab", { name: group }));
    if (section) fireEvent.click(within(screen.getByRole("tablist", { name: `${group}分论` })).getByRole("tab", { name: section }));
  }

  it("有星历盘：用神与化解渲染原版合参段正文（逐字取自【奇门用神分论】/【奇门化解方案】）", () => {
    render(<SanShiUnitedPanel chart={CHART} dateStr={DATE} timeStr={TIME} zone="+08:00" />);
    openSection("遁甲", "用神");
    const yongshen = screen.getByRole("region", { name: "三式分论·奇门用神分论" });
    expect(yongshen.textContent).toContain("奇门用神分论");
    expect(yongshen.textContent).toContain(goldenSectionBody("奇门用神分论"));
    openSection("遁甲", "化解");
    const huajie = screen.getByRole("region", { name: "三式分论·奇门化解方案" });
    expect(huajie.textContent).toContain("奇门化解方案");
    const remedies = PANEL_SNAPSHOT.split("【奇门化解方案】")[1].trim().split("\n");
    const [palace, ...values] = remedies[2].split("|").slice(1, -1).map((cell) => cell.trim());
    const card = within(huajie).getByRole("region", { name: palace });
    for (const value of values) expect(card.textContent).toContain(value);
    openSection("紫微四化");
    expect(screen.getByRole("region", { name: "三式分论·紫微四化" })).toBeTruthy();
  });

  it("紫微四化：宿主未给性别 → 只出生年四化并写明缺性别（真实引擎，不搬别的段冒充）", () => {
    render(<SanShiUnitedPanel chart={CHART} dateStr={DATE} timeStr={TIME} zone="+08:00" />);
    openSection("紫微四化");
    const sihua = screen.getByRole("region", { name: "三式分论·紫微四化" });
    const noGender: any = calculateZiweiFull({ date: DATE, time: TIME });
    const birthLine = buildSanShiZiweiSihuaSnapshotLines(noGender.chart, 0, 0)[0];
    expect(birthLine).toContain("◆ 生年四化");
    expect(sihua.textContent).toContain(birthLine);
    expect(sihua.textContent).not.toContain("◆ 大运四化");
    expect(sihua.textContent).toContain("紫微大运/流年四化（缺性别");
    expect(sihua.textContent).not.toContain(goldenSectionBody("奇门用神分论"));
  });

  it("无星历盘（月将退中气过宫）时遁甲仍在 → 用神/化解仍为真实段；外圈未取数照旧标注", () => {
    const { container } = render(<SanShiUnitedPanel dateStr={DATE} timeStr={TIME} />);
    expect(container.textContent).toContain("中气过宫");
    openSection("遁甲", "用神");
    const yongshen = screen.getByRole("region", { name: "三式分论·奇门用神分论" });
    expect(yongshen.textContent).toContain(goldenSectionBody("奇门用神分论"));
  });

  it("缺起局时刻：不产出任何盘面与三段（整页如实未取数）", () => {
    const { container } = render(<SanShiUnitedPanel chart={CHART} />);
    expect(container.textContent).toContain("三式合一需要「起局时刻」");
    expect(screen.queryByLabelText("三式·用神")).toBeNull();
    expect(screen.queryByLabelText("三式·紫微四化")).toBeNull();
  });
});

describe("pickSanshiPromotedSections（纯函数：按原版段名取正文）", () => {
  it("三段都在时全取；段名逐字与 sanshiSnapshotSections 挑段单一一致", () => {
    expect(SANSHI_PROMOTED_SECTIONS.map((s) => s.sectionName)).toEqual(["奇门用神分论", "奇门化解方案", "紫微四化"]);
    const picked = pickSanshiPromotedSections([
      { name: "起盘信息", body: "x" },
      { name: "奇门用神分论", body: "用神：甲木为财" },
      { name: "奇门化解方案", body: "化解：移门避煞" },
      { name: "紫微四化", body: "◆ 生年四化（丙）：化忌廉贞·命宫" },
    ]);
    expect(picked.yongshen?.body).toBe("用神：甲木为财");
    expect(picked.huajie?.body).toBe("化解：移门避煞");
    expect(picked.sihua?.body).toContain("生年四化");
  });

  it("段缺失 → null（UI 侧据此显式未取数，不补造正文）", () => {
    const picked = pickSanshiPromotedSections([{ name: "起盘信息", body: "x" }]);
    expect(picked.yongshen).toBeNull();
    expect(picked.huajie).toBeNull();
    expect(picked.sihua).toBeNull();
  });
});

describe("三式分组信息页签", () => {
  it("按参考端显示五个主分类和对应的太乙分栏", () => {
    render(<SanShiUnitedPanel chart={CHART} dateStr={DATE} timeStr={TIME} zone="+08:00" />);
    const main = screen.getByRole("tablist", { name: "三式信息分类" });
    expect(within(main).getAllByRole("tab").map((tab) => tab.textContent?.trim())).toEqual(["概览", "太乙", "六壬", "遁甲", "紫微四化"]);
    const summary = within(screen.getByRole("region", { name: "局与旬" }));
    const ju = summary.getByText("局数", { exact: true }).parentElement?.querySelector("dd");
    expect(ju).toHaveTextContent(goldenSectionBody("概览").replace("局数：", ""));
    fireEvent.click(within(main).getByRole("tab", { name: "太乙" }));
    expect(within(screen.getByRole("tablist", { name: "太乙分论" })).getAllByRole("tab").map((tab) => tab.textContent?.trim()))
      .toEqual(["概览", "十六宫", "八门", "断法"]);
    const taiyi = screen.getByRole("region", { name: "三式分论·太乙" });
    const counts = /主算：([^\s]+) 客算：([^\s]+) 定算：([^\s]+)/.exec(PANEL_SNAPSHOT)!;
    expect(within(taiyi).getByRole("region", { name: "主客定算" })).toHaveTextContent(`主算${counts[1]}客算${counts[2]}定算${counts[3]}`);
    expect(SANSHI_DEEP_TABS.some((item) => item.key === "taiyi-palaces")).toBe(true);
  });

  it("主分类与分论方向键切换后关联各自的内容面板", async () => {
    render(<SanShiUnitedPanel chart={CHART} dateStr={DATE} timeStr={TIME} zone="+08:00" />);
    const main = screen.getByRole("tablist", { name: "三式信息分类" });
    const overview = within(main).getByRole("tab", { name: "概览" });
    const taiyi = within(main).getByRole("tab", { name: "太乙" });
    const groupPanel = document.getElementById(taiyi.getAttribute("aria-controls") || "");
    expect(groupPanel).toHaveAttribute("role", "tabpanel");
    expect(groupPanel).toHaveAttribute("aria-labelledby", taiyi.id);
    expect(groupPanel).toHaveAttribute("hidden");

    overview.focus();
    fireEvent.keyDown(overview, { key: "ArrowRight" });
    expect(taiyi).toHaveAttribute("aria-selected", "true");
    expect(groupPanel).not.toHaveAttribute("hidden");
    const sublist = screen.getByRole("tablist", { name: "太乙分论" });
    const first = within(sublist).getByRole("tab", { name: "概览" });
    const palaces = within(sublist).getByRole("tab", { name: "十六宫" });
    first.focus();
    fireEvent.keyDown(first, { key: "ArrowRight" });
    expect(palaces).toHaveAttribute("aria-selected", "true");
    const detail = document.getElementById(palaces.getAttribute("aria-controls") || "");
    expect(detail).toHaveAttribute("role", "tabpanel");
    expect(detail).toHaveAttribute("aria-labelledby", palaces.id);
    expect(detail).not.toHaveAttribute("hidden");
    expect(within(detail!).getByRole("region", { name: "三式分论·太乙十六宫" })).toBeInTheDocument();

    fireEvent.click(overview);
    fireEvent.click(taiyi);
    expect(within(screen.getByRole("tablist", { name: "太乙分论" })).getByRole("tab", { name: "十六宫" })).toHaveAttribute("aria-selected", "true");
  });

  it("六壬大格使用原版快照正文", () => {
    render(<SanShiUnitedPanel chart={CHART} dateStr={DATE} timeStr={TIME} zone="+08:00" />);
    fireEvent.click(within(screen.getByRole("tablist", { name: "三式信息分类" })).getByRole("tab", { name: "六壬" }));
    const region = screen.getByRole("region", { name: "三式分论·六壬大格" });
    expect(region.textContent).toContain(goldenSectionBody("六壬大格"));
    fireEvent.click(within(screen.getByRole("tablist", { name: "六壬分论" })).getByRole("tab", { name: "七政" }));
    const table = screen.getByRole("table", { name: "七政" });
    expect(within(table).getAllByRole("columnheader")).toHaveLength(6);
    expect(within(table).getAllByRole("row")).toHaveLength(8);
  });

  it("原版快照缺少八门内容时明确提示", () => {
    render(<SanShiUnitedPanel chart={CHART} dateStr={DATE} timeStr={TIME} zone="+08:00" />);
    fireEvent.click(within(screen.getByRole("tablist", { name: "三式信息分类" })).getByRole("tab", { name: "太乙" }));
    fireEvent.click(within(screen.getByRole("tablist", { name: "太乙分论" })).getByRole("tab", { name: "八门" }));
    expect(screen.getAllByRole("status").some((node) => /暂无数据.*太乙·八门/.test(node.textContent || ""))).toBe(true);
  });

  it("遁甲八宫只展示选中的宫位并可切换", async () => {
    render(<SanShiUnitedPanel chart={CHART} dateStr={DATE} timeStr={TIME} zone="+08:00" />);
    fireEvent.click(within(screen.getByRole("tablist", { name: "三式信息分类" })).getByRole("tab", { name: "遁甲" }));
    const picker = screen.getByRole("radiogroup", { name: "遁甲八宫" });
    const first = within(picker).getByRole("radio", { name: "乾", checked: true });
    expect(screen.getByRole("region", { name: "三式分论·乾宫" })).toHaveTextContent("奇门");
    first.focus();
    fireEvent.keyDown(first, { key: "ArrowRight" });
    await waitFor(() => expect(within(picker).getByRole("radio", { name: "坎", checked: true })).toHaveFocus());
    expect(screen.getByRole("region", { name: "三式分论·坎宫" })).toHaveTextContent("奇门");
    expect(screen.queryByRole("region", { name: "三式分论·乾宫" })).toBeNull();
  });
});

describe("三式合一 · 紫微四化段真接线（compute 层）", () => {
  const Z_DATE = "1990-06-15";
  const Z_TIME = "10:30:00";

  it("有性别：本地紫微引擎现排盘 → 快照含【紫微四化】的生年/大运/流年三行真实四化", () => {
    const res: any = computeSanshiUnited({ date: Z_DATE, time: Z_TIME, gender: "male" });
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
    const res: any = computeSanshiUnited({ date: Z_DATE, time: Z_TIME, gender: "male" });
    const independent: any = calculateZiweiFull({ date: Z_DATE, time: Z_TIME, gender: "male" });
    const lines = buildSanShiZiweiSihuaSnapshotLines(independent.chart, 0, 0);
    expect(lines.length).toBeGreaterThanOrEqual(3);
    for (const line of lines) expect(res.snapshot).toContain(line);
  });

  it("紫微四化跟起课时间算法与时区，直接时间和真太阳时跨时辰时分别按实际时辰安星", () => {
    const params = { date: Z_DATE, time: "09:10:00", zone: "+09:00", lon: 120, lat: 30, gender: "male" };
    const civil = computeSanshiUnited({ ...params, options: { timeAlg: 1 } });
    const solar = computeSanshiUnited({ ...params, options: { timeAlg: 0 } });
    const expected = calculateZiweiFull({ ...params, timeAlg: 0 });
    expect(civil.ziweiSihua?.chart.birth).toBe(`${Z_DATE} 09:10:00`);
    expect(solar.ziweiSihua?.chart.birth).toBe(expected.chart.birth);
    expect(solar.ziweiSihua?.chart.lifeHouseIndex).not.toBe(civil.ziweiSihua?.chart.lifeHouseIndex);
  });

  it("缺性别：只出生年四化，不推大运/流年，并在 unavailable 说明缺什么", () => {
    const res: any = computeSanshiUnited({ date: Z_DATE, time: Z_TIME });
    expect(res.snapshot).toContain("◆ 生年四化（庚）：");
    expect(res.snapshot).not.toContain("◆ 大运四化");
    expect(res.snapshot).not.toContain("◆ 流年四化");
    expect(res.ziweiSihua.chart.houses[0].direction).toBeNull();
    expect(res.unavailable.some((item: string) => item.indexOf("紫微大运/流年四化（缺性别") === 0)).toBe(true);
  });

  it("性别可从宿主 chart.params.gender 取（三式宿主不另开性别开关）", () => {
    const res: any = computeSanshiUnited({ date: DATE, time: TIME, chart: { ...CHART, params: { gender: "female" } } });
    const independent: any = calculateZiweiFull({ date: DATE, time: TIME, gender: "female" });
    const lines = buildSanShiZiweiSihuaSnapshotLines(independent.chart, 0, 0);
    expect(Array.isArray(res.ziweiSihua.chart.houses[0].direction)).toBe(true);
    for (const line of lines) expect(res.snapshot).toContain(line);
  });

  it("无起局时刻：不产紫微四化段（整页仍如实未取数）", () => {
    const res: any = computeSanshiUnited({ time: Z_TIME, gender: "male" });
    expect(res.ok).toBe(false);
    expect(res.snapshot).toBe("");
  });
});

describe("三式合一 · 紫微四化面板呈现", () => {
  it("有性别：面板【三式·紫微四化】直接显示本地紫微引擎算出的真实四化正文，不再写未取数/未接线", () => {
    const chart = { ...CHART, params: { gender: "male" } } as any;
    render(<SanShiUnitedPanel chart={chart} dateStr={DATE} timeStr={TIME} zone="+08:00" />);
    fireEvent.click(within(screen.getByRole("tablist", { name: "三式信息分类" })).getByRole("tab", { name: "紫微四化" }));
    const sihua = screen.getByRole("region", { name: "三式分论·紫微四化" });
    const independent: any = calculateZiweiFull({ date: DATE, time: TIME, gender: "male" });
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
    render(<SanShiUnitedPanel chart={CHART} dateStr={DATE} timeStr={TIME} zone="+08:00" />);
    fireEvent.click(within(screen.getByRole("tablist", { name: "三式信息分类" })).getByRole("tab", { name: "紫微四化" }));
    const sihua = screen.getByRole("region", { name: "三式分论·紫微四化" });
    const noGender: any = calculateZiweiFull({ date: DATE, time: TIME });
    const birthLine = buildSanShiZiweiSihuaSnapshotLines(noGender.chart, 0, 0)[0];
    expect(birthLine).toContain("◆ 生年四化");
    expect(sihua.textContent).toContain(birthLine);
    expect(sihua.textContent).not.toContain("◆ 大运四化");
    expect(sihua.textContent).toContain("紫微大运/流年四化（缺性别");
  });

  it("切换大运会重置流年，判读与 AI 文本同步使用所选运年", () => {
    const chart = { ...CHART, params: { gender: "male" } } as any;
    render(<SanShiUnitedPanel chart={chart} dateStr={DATE} timeStr={TIME} zone="+08:00" />);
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
    const independent = calculateZiweiFull({ date: DATE, time: TIME, zone: "+08:00", gender: "male" });
    const lines = buildSanShiZiweiSihuaSnapshotLines(independent.chart, 1, 2);
    expect(collectMountedAiSnapshots().find((item) => item.id === "sanshi.united")?.text).toContain(lines[2]);
    expect(screen.getByRole("region", { name: "流年四化" })).toHaveTextContent(selected.replace(/\s+/g, " "));
  });
});
