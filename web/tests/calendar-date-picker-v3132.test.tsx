import { chooseSelectOption, chooseSelectValue, openSelect } from "./helpers/select";
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { Solar } from "lunar-javascript";
import { collectMountedAiSnapshots, __resetAiSnapshots } from "../src/ai/snapshotRegistry";
import { __resetTechniqueSnapshots, loadTechniqueSnapshot } from "../src/ai/techniqueSnapshots";
import { CalendarAlmanacBoard } from "../src/renderers/calendar/CalendarAlmanacBoard";
import { civilJdnOfYmd } from "../src/platform/calendar/civilCalendar";
import { civilWutuDay, civilWutuMonth } from "../src/platform/calendar/civilTongshu.js";
import { wutuForDate, wutuMonth } from "../src/platform/calendar/tongshu/wutu.js";

function showDay(date: string) {
  const grid = screen.getByRole("grid", { name: "老黄历月历" });
  expect(within(grid).getByRole("gridcell", { name: date }).getAttribute("aria-selected")).toBe("true");
  expect(screen.getByLabelText("当日日课").textContent).toContain(date);
  expect(collectMountedAiSnapshots().find((item) => item.id === "calendar.huangli")?.text).toContain(date);
}

describe("3.13.2 黄历日期选择", () => {
  beforeEach(() => { __resetAiSnapshots(); __resetTechniqueSnapshots(); localStorage.removeItem("xuanyu.calendar.tongshu"); });
  afterEach(() => vi.useRealTimers());

  it("黄历按月和年调整日期，并按时区返回此刻", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-18T18:10:00Z"));
    render(<CalendarAlmanacBoard chart={{ kind: "calendar", params: { date: "2024-01-31", zone: "+08:00" } }} />);
    fireEvent.click(screen.getByRole("button", { name: "黄历时间向后" }));
    showDay("2024-02-29");
    chooseSelectOption("黄历时间步长", "一年");
    fireEvent.click(screen.getByRole("button", { name: "黄历时间向前" }));
    showDay("2023-02-28");
    fireEvent.click(screen.getByRole("button", { name: "黄历此刻" }));
    showDay("2026-11-19");
  });

  it("通书日期步进可按天跨越改历缺日", () => {
    render(<CalendarAlmanacBoard chart={{ kind: "calendar", params: { date: "1582-10-04" } }} />);
    fireEvent.click(screen.getByRole("tab", { name: "通书择日" }));
    fireEvent.click(screen.getByRole("button", { name: "黄历时间向后" }));
    expect(screen.getByRole("combobox", { name: "黄历日" })).toHaveAttribute("data-value", "15");
    const step = openSelect("黄历时间步长");
    expect(screen.getByRole("option", { name: "一天" })).toBeTruthy();
    expect(screen.getByRole("option", { name: "一月" })).toBeTruthy();
    expect(screen.getByRole("option", { name: "一年" })).toBeTruthy();
    expect(screen.queryByRole("option", { name: "一小时" })).toBeNull();
    fireEvent.keyDown(step, { key: "Escape" });
  });

  it("选择同月日期和跨月日期时，网格、日课及快照同步", () => {
    render(<CalendarAlmanacBoard chart={{ kind: "calendar", params: { date: "2026-03-02" } }} />);
    chooseSelectValue("黄历日", "4");
    showDay("2026-03-04");
    chooseSelectValue("黄历月", "7");
    chooseSelectValue("黄历日", "19");
    showDay("2026-07-19");
  });

  it.each([[2025, 28], [2024, 29]])("%i 年从一月末切换到二月时选中月末", (year, last) => {
    render(<CalendarAlmanacBoard chart={{ kind: "calendar", params: { date: `${year}-01-31` } }} />);
    chooseSelectValue("黄历月", "2");
    expect(screen.getByRole("combobox", { name: "黄历日" }).getAttribute("data-value")).toBe(String(last));
    showDay(`${year}-02-${last}`);
    const daySelect = openSelect("黄历日");
    expect(screen.queryByRole("option", { name: "31" })).toBeNull();
    fireEvent.keyDown(daySelect, { key: "Escape" });
  });

  it("年份输入在失焦或回车后提交，闰日随新年份收口", () => {
    render(<CalendarAlmanacBoard chart={{ kind: "calendar", params: { date: "2024-02-29" } }} />);
    const year = screen.getByLabelText("黄历年");
    fireEvent.change(year, { target: { value: "2025" } });
    showDay("2024-02-29");
    fireEvent.blur(year);
    expect(screen.getByRole("combobox", { name: "黄历日" }).getAttribute("data-value")).toBe("28");
    showDay("2025-02-28");
    fireEvent.change(year, { target: { value: "2028" } });
    fireEvent.keyDown(year, { key: "Enter" });
    showDay("2028-02-28");
    openSelect("黄历日");
    expect(screen.getByRole("option", { name: "29" })).toBeTruthy();
  });

  it("月历前后翻月沿用民用历的闰日和改历缺日", () => {
    const { unmount } = render(<CalendarAlmanacBoard chart={{ kind: "calendar", params: { date: "1500-01-31" } }} />);
    fireEvent.click(screen.getByRole("button", { name: "下月" }));
    showDay("1500-02-29");
    unmount();
    render(<CalendarAlmanacBoard chart={{ kind: "calendar", params: { date: "1582-09-10" } }} />);
    fireEvent.click(screen.getByRole("button", { name: "下月" }));
    showDay("1582-10-15");
  });

  it("乌兔值星计算使用儒略历闰日，且现代日期保持原版结果", () => {
    expect(civilJdnOfYmd(200, 3, 3) - civilJdnOfYmd(200, 2, 20)).toBe(12);
    expect(wutuForDate({ y: 200, m: 3, d: 3 }).star).toBe("太阳");
    expect(civilWutuDay({ year: 200, month: 3, day: 3 }).star).toBe("水星");
    expect(civilWutuDay({ year: 2026, month: 6, day: 21 })).toEqual(wutuForDate({ y: 2026, m: 6, d: 21 }));
    expect(civilWutuMonth({ year: 2026, month: 6, day: 21 })).toEqual(wutuMonth({ y: 2026, m: 6, d: 21 }));
    render(<CalendarAlmanacBoard chart={{ kind: "calendar", params: { date: "0200-03-03" } }} />);
    showDay("0200-03-03");
    const grid = screen.getByRole("grid", { name: "老黄历月历" });
    expect(within(grid).getByRole("gridcell", { name: "0200-03-03" }).textContent).toContain("水星");
    expect(loadTechniqueSnapshot("calendar-huangli")?.content).toContain("乌兔九星：水星");
  });

  it("通书董公逐日与改历月份使用相同的有效日期", () => {
    render(<CalendarAlmanacBoard chart={{ kind: "calendar", params: { date: "1582-10-15" } }} />);
    fireEvent.click(screen.getByRole("tab", { name: "通书择日" }));
    chooseSelectValue("通书择日法", "donggong");
    const month = screen.getByLabelText("董公本月逐日");
    expect(within(month).getAllByRole("button")).toHaveLength(21);
    expect(within(month).getByRole("button", { name: "董公 1582-10-04" })).toBeTruthy();
    expect(within(month).queryByRole("button", { name: "董公 1582-10-10" })).toBeNull();
    fireEvent.click(within(month).getByRole("button", { name: "董公 1582-10-20" }));
    expect(screen.getByRole("combobox", { name: "黄历日" }).getAttribute("data-value")).toBe("20");
    expect(within(month).getByRole("button", { name: "董公 1582-10-20" }).getAttribute("aria-pressed")).toBe("true");
    const snapshot = loadTechniqueSnapshot("calendar-tongshu")?.content || "";
    expect(snapshot).toContain("[本月逐日表]");
    expect(snapshot).toMatch(/(?:^|\n) 4日 /);
    expect(snapshot).toMatch(/(?:^|\n)15日 /);
    expect(snapshot).not.toMatch(/(?:^|\n)10日 /);
  });

  it("乌兔逐月连续排星，闰月换朔及改历缺日仍保留真日期", () => {
    const solarByDate = vi.spyOn(Solar, "fromYmd");
    try {
      const regular = civilWutuMonth({ year: 2023, month: 3, day: 21 });
      const leap = civilWutuMonth({ year: 2023, month: 3, day: 22 });
      expect([regular.shuoGZ, leap.shuoGZ]).toEqual(["己酉", "己卯"]);
      expect(regular.rows.at(-1)).toMatchObject({ ymd: "2023-03-21", dayInMonth: 30, star: "太阴" });
      expect(leap.rows[0]).toMatchObject({ ymd: "2023-03-22", dayInMonth: 1, star: "水星" });
      const reform = civilWutuMonth({ year: 1582, month: 10, day: 15 });
      const before = reform.rows.findIndex((row: { ymd: string }) => row.ymd === "1582-10-04");
      expect(reform.rows.slice(before, before + 2)).toMatchObject([
        { ymd: "1582-10-04", dayInMonth: 18, star: "金星" },
        { ymd: "1582-10-15", dayInMonth: 19, star: "罗喉" },
      ]);
      expect(solarByDate.mock.calls).toEqual([[2023, 3, 21], [2023, 3, 22], [1582, 10, 15]]);
    } finally {
      solarByDate.mockRestore();
    }
  });

  it("早期年份翻月时保留选中日与四位年份", () => {
    render(<CalendarAlmanacBoard chart={{ kind: "calendar", params: { date: "0099-12-31" } }} />);
    showDay("0099-12-31");
    fireEvent.click(screen.getByRole("button", { name: "下月" }));
    showDay("0100-01-31");
  });

  it("纪元交界时，公元 1 年初的农历年份仍按公元前显示", () => {
    render(<CalendarAlmanacBoard chart={{ kind: "calendar", params: { date: "0001-01-01" } }} />);
    showDay("0001-01-01");
    expect(screen.getByLabelText("当日日课").textContent).toContain("公元前一年");
    expect(loadTechniqueSnapshot("calendar-huangli")?.content).toContain("公元前一年");
  });

  it.each([
    { date: "0300/04/09", ad: -1 },
    { date: "+0300-04-09", options: { ad: -1 } },
  ])("读取独立纪元选项 $date 时恢复公元前年份", (params) => {
    render(<CalendarAlmanacBoard chart={{ kind: "calendar", params }} />);
    showDay("-0300-04-09");
  });

  it("公元前通书奇门结果与选中日及保存快照一致", () => {
    render(<CalendarAlmanacBoard chart={{ kind: "calendar", params: { date: "-0001-12-30" } }} />);
    const dayGz = Solar.fromYmdHms(0, 12, 30, 12, 0, 0).getLunar().getDayInGanZhi();
    fireEvent.click(screen.getByRole("tab", { name: "通书择日" }));
    chooseSelectValue("通书择日法", "qimen");
    expect(screen.getByLabelText("奇门叠数十二时辰").textContent).toContain(`${dayGz}日`);
    expect(loadTechniqueSnapshot("calendar-tongshu")?.content).toContain(`日干支：${dayGz}`);
  });

  it("公元前天元乌兔的逐日表可选且与快照同源", () => {
    render(<CalendarAlmanacBoard chart={{ kind: "calendar", params: { date: "-0001-12-30" } }} />);
    const grid = screen.getByRole("grid", { name: "老黄历月历" });
    const star = within(grid).getByRole("gridcell", { name: "-0001-12-30" }).querySelector(".calendar-p4-cell-meta")?.lastElementChild?.textContent?.replace(/[☀☾]/g, "");
    fireEvent.click(screen.getByRole("tab", { name: "通书择日" }));
    chooseSelectValue("通书择日法", "wutu");
    expect(screen.getByLabelText("天元乌兔").textContent).toContain(`本日值星${star}`);
    expect(loadTechniqueSnapshot("calendar-tongshu")?.content).toContain(`乌兔值星：${star}`);
    const table = screen.getByRole("table", { name: "乌兔逐日值星" });
    const rows = within(table).getAllByRole("row").slice(1);
    const selected = rows.findIndex((row) => within(row).getByRole("button").getAttribute("aria-pressed") === "true");
    expect(selected).toBeGreaterThanOrEqual(0);
    const next = rows[selected + 1] || rows[selected - 1];
    fireEvent.click(next);
    expect(within(next).getByRole("button").getAttribute("aria-pressed")).toBe("true");
  });

  it("公元前三垣列宿的日期可回填", () => {
    render(<CalendarAlmanacBoard chart={{ kind: "calendar", params: { date: "-0001-12-30" } }} />);
    fireEvent.click(screen.getByRole("tab", { name: "通书择日" }));
    chooseSelectValue("通书择日法", "sanyuanliexiu");
    const section = screen.getByLabelText("三垣列宿");
    const point = within(section).getAllByRole("button").find((button) => button.textContent?.includes("-0001-"));
    expect(point).toBeTruthy();
    const date = point!.textContent!.match(/-0001-\d{2}-\d{2}/)![0];
    fireEvent.click(point!);
    expect((screen.getByLabelText("黄历年") as HTMLInputElement).value).toBe("-1");
    expect(loadTechniqueSnapshot("calendar-tongshu")?.content).toContain(`用事日期：${date}`);
  });

  it("公元前年度榜日期可以跳回同一日课", () => {
    render(<CalendarAlmanacBoard chart={{ kind: "calendar", params: { date: "-0001-12-30" } }} />);
    fireEvent.click(screen.getByRole("button", { name: "年度吉日榜" }));
    const table = screen.getByRole("table", { name: "年度吉凶榜" });
    const row = within(table).getAllByRole("row")[1];
    const date = row.textContent?.match(/-0001-\d{2}-\d{2}/)?.[0];
    expect(date).toBeTruthy();
    fireEvent.click(row);
    showDay(date!);
  }, 30000);

  it("公元前年度榜的独立快照与页面日期和评分一致", () => {
    render(<CalendarAlmanacBoard chart={{ kind: "calendar", params: { date: "-0001-12-30" } }} />);
    fireEvent.click(screen.getByRole("button", { name: "年度吉日榜" }));
    const table = screen.getByRole("table", { name: "年度吉凶榜" });
    const row = within(table).getAllByRole("row")[1];
    const date = row.textContent?.match(/-0001-\d{2}-\d{2}/)?.[0];
    const score = within(row).getAllByRole("cell")[6].textContent?.trim();
    expect(date).toBeTruthy();
    expect(loadTechniqueSnapshot("calendar-huangli")?.content).toContain(`${date}(${score})`);
    fireEvent.click(row);
    expect(loadTechniqueSnapshot("calendar-huangli")?.content).toContain(`${date}(${score})`);
  }, 30000);

  it("公元前农历网格选日与详情采用同一历史纪年", () => {
    render(<CalendarAlmanacBoard chart={{ kind: "nongli", params: { date: "-0300-04-09" } }} />);
    const grid = screen.getByRole("grid", { name: "农历整月网格" });
    fireEvent.click(within(grid).getByRole("gridcell", { name: "-0300-04-10" }));
    const detail = screen.getByLabelText("选中日农历详情").textContent;
    expect(detail).toContain("-0300-04-10");
    expect(detail).toContain(Solar.fromYmdHms(-299, 4, 10, 12, 0, 0).getLunar().getDayInGanZhi());
    expect(detail).not.toContain("undefined");
    expect(collectMountedAiSnapshots().find((item) => item.id === "calendar.nongli")?.text).toContain("-0300-04-10");
  });

  it("公元前日期可从输入恢复并通过月历选择", () => {
    render(<CalendarAlmanacBoard chart={{ kind: "calendar", params: { date: "-0001-12-30" } }} />);
    const grid = screen.getByRole("grid", { name: "老黄历月历" });
    showDay("-0001-12-30");
    const dayGz = Solar.fromYmdHms(0, 12, 30, 12, 0, 0).getLunar().getDayInGanZhi();
    expect(screen.getByLabelText("当日日课").textContent).toContain(dayGz);
    expect(screen.getByLabelText("当日日课").textContent).toContain("公元前一年");
    const star = within(grid).getByRole("gridcell", { name: "-0001-12-30" }).querySelector(".calendar-p4-cell-meta")?.lastElementChild?.textContent?.replace(/[☀☾]/g, "");
    expect(star).toBeTruthy();
    expect(loadTechniqueSnapshot("calendar-huangli")?.content).toContain(`乌兔九星：${star}`);
    fireEvent.click(within(grid).getByRole("gridcell", { name: "-0001-12-31" }));
    showDay("-0001-12-31");
    fireEvent.click(screen.getByRole("button", { name: "下月" }));
    expect(within(screen.getByRole("grid", { name: "老黄历月历" })).getByRole("gridcell", { name: "0001-01-31" }).getAttribute("aria-selected")).toBe("true");
  });
});
