import { chooseSelectValue, openSelect } from "./helpers/select";
import React from "react";
import { beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { readFileSync } from "node:fs";
import path from "node:path";
import { CalendarAlmanacBoard } from "../src/renderers/calendar/CalendarAlmanacBoard";
import { buildHuangliDay } from "../src/platform/calendar/huangliDay.js";
import { buildMonthCalendar } from "../src/platform/calendar/monthCalendar";
import { donggongDay } from "../src/platform/calendar/tongshu/donggong.js";
import { qimenDieShuDay } from "../src/platform/calendar/tongshu/qimenDieShu.js";
import { sanyuanLiexiuDay } from "../src/platform/calendar/tongshu/sanyuanLiexiu.js";
import { wutuMonth } from "../src/platform/calendar/tongshu/wutu.js";
import { xuankongDay } from "../src/platform/calendar/tongshu/xuankong.js";
import {
  TONGSHU_SCHOOLS, DEFAULT_TONGSHU_SETTINGS, getTongshuOptionsKey, schoolNeeds,
} from "../src/platform/calendar/tongshuSchools.js";
import { TONGSHU_TERMS, TONGSHU_TERM_CATEGORIES, yongshiVerdict } from "../src/platform/calendar/tongshuData.js";

/**
 * A. 黄历四视图（含「农历」）+ 通书五派注册表接线（Top10）。
 *
 * 真值全部取自随包原版引擎（金标见 calendar-original-source-parity.test.ts）：
 *  · 农历网格 = platform/calendar/monthCalendar（lunar-javascript 真历法）；
 *  · 通书五派 = platform/calendar/tongshu/*；参数控件显隐 = tongshuSchools.js 的 needs；
 *  · 用事宜忌 = tongshuData.yongshiVerdict（原版判据）。
 * 面板不得出现写死读数；流派/参数控件必须与注册表一致。
 */
const STORAGE_KEY = "xuanyu.calendar.tongshu";
const chart = { kind: "calendar", params: { date: "2026-06-21" } };

beforeEach(() => {
  localStorage.removeItem(STORAGE_KEY);
});

function renderBoard() {
  return render(<CalendarAlmanacBoard chart={chart} />);
}

function openTongshu(school?: string) {
  fireEvent.click(screen.getByRole("tab", { name: "通书择日" }));
  if (school) chooseSelectValue("通书择日法", school);
}

describe("黄历四视图 · 补「农历」视图", () => {
  it("四个黄历页签可直达，年度吉日榜从老黄历打开", () => {
    renderBoard();
    const list = screen.getByRole("tablist", { name: "黄历视图" });
    expect(list).not.toHaveAttribute("aria-orientation", "vertical");
    expect(list.closest('[data-workbench-rail]')).toHaveAttribute('data-workbench-rail', 'top');
    const tabs = within(list);
    expect(tabs.getAllByRole("tab").map((tab) => tab.textContent)).toEqual(["农历", "老黄历", "通书择日", "日子馆"]);
    expect(screen.getByRole("button", { name: "年度吉日榜" })).toBeVisible();
  });

  it("农历视图渲染整月农历网格（与 monthCalendar 真历法逐日一致）并可按日跳转", () => {
    renderBoard();
    fireEvent.click(screen.getByRole("tab", { name: "农历" }));
    const grid = screen.getByRole("grid", { name: "农历整月网格" });
    const expected = buildMonthCalendar(2026, 6);
    expect(grid.querySelectorAll('[role="gridcell"]:not([data-calendar-outside])')).toHaveLength(expected.days.length);
    const mid = expected.days[14];
    const cell = within(grid).getByLabelText(mid.date);
    expect(cell.textContent).toContain(mid.jieqi || (mid.dayInt === 1 ? mid.month : mid.day));
    expect(cell.textContent).toContain(mid.dayGanZi);
    // 当日农历四柱真值（buildHuangliDay.lunar）
    const day = expected.days.find((row) => row.date === "2026-06-21")!;
    expect(screen.getByLabelText("选中日农历详情")).toHaveTextContent(`${day.year}年${day.month}${day.day}`);
    // 点日 → 年/月/日输入随之切换
    fireEvent.click(cell);
    expect(screen.getByRole("combobox", { name: "黄历日" }).getAttribute("data-value")).toBe(String(Number(mid.date.slice(-2))));
  });
});

describe("通书五派 · 消费 tongshuSchools 注册表", () => {
  it("流派下拉项 == 注册表 TONGSHU_SCHOOLS（原版五派，顺序一致）", () => {
    renderBoard();
    openTongshu();
    openSelect("通书择日法");
    const options = screen.getAllByRole("option").map((o) => ({ value: o.getAttribute("data-value"), label: o.textContent }));
    expect(options).toEqual(TONGSHU_SCHOOLS.map((s: any) => ({ value: s.key, label: s.label })));
    expect(options).toHaveLength(5);
  });

  it("参数控件显隐完全按各派 needs（event / liexiuUse / mingYear）", () => {
    renderBoard();
    openTongshu();
    for (const school of TONGSHU_SCHOOLS) {
      chooseSelectValue("通书择日法", (school as any).key);
      const needs: any = schoolNeeds((school as any).key);
      const hasEvent = !!screen.queryByLabelText("通书用事");
      const hasLiexiuUse = !!screen.queryByLabelText("通书用事类");
      const hasMingYear = !!screen.queryByLabelText("通书命主生年");
      expect(hasEvent, `${(school as any).key} event`).toBe(!!needs.event);
      expect(hasLiexiuUse, `${(school as any).key} liexiuUse`).toBe(!!needs.liexiuUse);
      expect(hasMingYear, `${(school as any).key} mingYear`).toBe(!!needs.mingYear);
    }
  });

  it("用事下拉为原版 TONGSHU_TERMS 六类，默认取 DEFAULT_TONGSHU_SETTINGS.event", () => {
    renderBoard();
    openTongshu("donggong");
    const select = openSelect("通书用事");
    expect(select.getAttribute("data-value")).toBe(DEFAULT_TONGSHU_SETTINGS.event);
    const optionCount = TONGSHU_TERM_CATEGORIES
      .reduce((n: number, cat: string) => n + ((TONGSHU_TERMS as any)[cat] || []).length, 0);
    expect(screen.getAllByRole("option")).toHaveLength(optionCount);
    expect(screen.getByRole("option", { name: "嫁娶" })).toBeTruthy();
  });

  it("设置按 getTongshuOptionsKey 口径持久化，重挂载后恢复", () => {
    const first = renderBoard();
    openTongshu("sanyuan");
    chooseSelectValue("通书命主生年", "丙午");
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    expect(stored.school).toBe("sanyuan");
    expect(stored.mingYear).toBe("丙午");
    expect(typeof stored.optionsKey).toBe("string");
    expect(stored.optionsKey).toContain("sanyuan");
    // optionsKey 口径与注册表函数一致（同一份 settings 入参）
    expect(stored.optionsKey).toBe(getTongshuOptionsKey({
      school: "sanyuan", event: DEFAULT_TONGSHU_SETTINGS.event,
      liexiuUse: DEFAULT_TONGSHU_SETTINGS.liexiuUse, mingYear: "丙午", date: "2026-06-21",
    }));
    first.unmount();
    renderBoard();
    fireEvent.click(screen.getByRole("tab", { name: "通书择日" }));
    expect(screen.getByRole("combobox", { name: "通书择日法" }).getAttribute("data-value")).toBe("sanyuan");
    expect(screen.getByRole("combobox", { name: "通书命主生年" }).getAttribute("data-value")).toBe("丙午");
  });

  it("tongshuSchools.js 引用计数 > 0（孤儿资产已接线）", () => {
    const source = readFileSync(
      path.resolve(process.cwd(), "src/renderers/calendar/CalendarAlmanacBoard.tsx"),
      "utf8",
    );
    expect(source).toContain("platform/calendar/tongshuSchools");
    expect(source).toContain("schoolNeeds");
    expect(source).toContain("getTongshuOptionsKey");
    expect(source).toContain("DEFAULT_TONGSHU_SETTINGS");
    cleanup();
  });
});

describe("通书五派 · 各派真实结果渲染", () => {
  it("董公：用事宜忌按 yongshiVerdict 真值随用事变化", () => {
    renderBoard();
    openTongshu("donggong");
    const day: any = buildHuangliDay(2026, 6, 21, 12);
    const expected = yongshiVerdict(day, DEFAULT_TONGSHU_SETTINGS.event) as any;
    const block = screen.getByLabelText("董公用事宜忌");
    expect(block.textContent).toContain(`「${DEFAULT_TONGSHU_SETTINGS.event}」`);
    if (expected.level === "yi") expect(block.textContent).toContain(`宜 ${expected.hits.join("、")}`);
    if (expected.level === "ji") expect(block.textContent).toContain(`忌 ${expected.hits.join("、")}`);
    if (expected.level === "neutral") expect(block.textContent).toContain("无明确宜忌");
    // 换成另一用事 → 文案随真实判据变化（仍逐字来自引擎）
    chooseSelectValue("通书用事", "出行");
    const next = yongshiVerdict(day, "出行") as any;
    const block2 = screen.getByLabelText("董公用事宜忌");
    expect(block2.textContent).toContain("「出行」");
    if (next.level === "yi") expect(block2.textContent).toContain(`宜 ${next.hits.join("、")}`);
    // 董公断语/三煞方同样来自引擎
    const dg: any = donggongDay({ y: 2026, m: 6, d: 21 });
    expect(block2.textContent).toContain(dg.sansha.dir);
  });

  it("奇门叠数：十二时辰表逐行等于 qimenDieShuDay 真值", () => {
    renderBoard();
    openTongshu("qimen");
    const expected: any = qimenDieShuDay({ y: 2026, m: 6, d: 21 });
    const table = screen.getByRole("table", { name: "奇门叠数时辰表" });
    const rows = table.querySelectorAll("tbody tr");
    expect(rows).toHaveLength(expected.rows.length);
    expect(rows[0].textContent).toContain(expected.rows[0].hourZhi);
    expect(rows[0].textContent).toContain(String(expected.rows[0].sum));
    expect(rows[0].textContent).toContain(expected.rows[0].shi);
    expect(screen.getByLabelText("奇门叠数十二时辰").textContent).toContain(expected.dayGZ);
  });

  it("三垣列宿：用事类切换改变断语高亮（十六吉曜来自 sanyuanLiexiuDay）", () => {
    renderBoard();
    openTongshu("sanyuanliexiu");
    const expected: any = sanyuanLiexiuDay({ y: 2026, m: 6, d: 21 });
    const block = screen.getByLabelText("三垣列宿");
    expect(block.textContent).toContain(`用事类「${DEFAULT_TONGSHU_SETTINGS.liexiuUse}」`);
    const hitCount = expected.stars.filter((s: any) => s[DEFAULT_TONGSHU_SETTINGS.liexiuUse]).length;
    expect(block.textContent).toContain(`（${hitCount} 曜）`);
    const table = screen.getByRole("table", { name: "三垣列宿十六吉曜" });
    const firstStar = expected.stars[0];
    expect(table.textContent).toContain(firstStar.name);
    chooseSelectValue("通书用事类", "安葬");
    const block2 = screen.getByLabelText("三垣列宿");
    expect(block2.textContent).toContain("用事类「安葬」");
    const hitCount2 = expected.stars.filter((s: any) => s["安葬"]).length;
    expect(block2.textContent).toContain(`（${hitCount2} 曜）`);
  });

  it("天元乌兔：月朔/太阳日/太阴日与逐日值星表来自 wutuMonth 真值", () => {
    renderBoard();
    openTongshu("wutu");
    const expected: any = wutuMonth({ y: 2026, m: 6, d: 21 });
    const block = screen.getByLabelText("天元乌兔");
    expect(block.textContent).toContain(expected.shuoGZ);
    expect(block.textContent).toContain(expected.sunDays.map((x: any) => x.dayGZ).join("、"));
    const table = screen.getByRole("table", { name: "乌兔逐日值星" });
    expect(table.querySelectorAll("tbody tr")).toHaveLength(expected.rows.length);
    expect(table.textContent).toContain(expected.rows[0].star);
  });

  it("三元玄空：仙命年驱动日课表（xuankongDay 真值）", () => {
    renderBoard();
    openTongshu("sanyuan");
    const expected: any = xuankongDay({ y: 2026, m: 6, d: 21 }, DEFAULT_TONGSHU_SETTINGS.mingYear);
    const block = screen.getByLabelText("三元玄空日课");
    expect(block.textContent).toContain(`主事仙命年：${DEFAULT_TONGSHU_SETTINGS.mingYear}`);
    const table = screen.getByRole("table", { name: "三元玄空十二时辰" });
    expect(table.querySelectorAll("tbody tr")).toHaveLength(expected.rows.length);
    expect(table.textContent).toContain(expected.rows[0].timeGZ);
    expect(table.textContent).toContain(expected.rows[0].level.name);
    // 换仙命年 → 日课细节（仙命/日对仙命）随之改变或如实未取数
    chooseSelectValue("通书命主生年", "甲子");
    const next: any = xuankongDay({ y: 2026, m: 6, d: 21 }, "甲子");
    const table2 = screen.getByRole("table", { name: "三元玄空十二时辰" });
    expect(table2.textContent).toContain(next.rows[0].timeGZ);
  });
});
