import { chooseSelectValue, openSelect } from "./helpers/select";
import React from "react";
import { describe, expect, it } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { CalendarAlmanacBoard } from "../src/renderers/calendar/CalendarAlmanacBoard";
import { buildHuangliDay } from "../src/platform/calendar/huangliDay.js";
import { buildMonthCalendar } from "../src/platform/calendar/monthCalendar";
import { buildYearAuspicious } from "../src/platform/calendar/yearAuspicious.js";
import { qimenDieShuDay } from "../src/platform/calendar/tongshu/qimenDieShu.js";
import { donggongDay } from "../src/platform/calendar/tongshu/donggong.js";

/**
 * 老黄历/通书/年度榜工作台：所有内容来自黄历源码（金标见 parity 套件）。
 */
describe("老黄历与通书择日", () => {
  const chart = { kind: "calendar", params: { date: "2026-06-21" } };

  it("渲染真实日课：建除、星宿、宜忌、时辰吉凶", async () => {
    render(<CalendarAlmanacBoard chart={chart} />);
    const expected: any = buildHuangliDay(2026, 6, 21, 12);
    expect((await screen.findAllByText(/建除/)).length).toBeGreaterThan(0);
    expect(document.body.textContent).toContain(expected.jianchu.name);
    expect(document.body.textContent).toContain(expected.xiu.name);
    for (const yi of expected.yi.slice(0, 3)) {
      expect(document.body.textContent).toContain(yi);
    }
    const table = screen.getByRole("table", { name: "时辰吉凶" });
    expect(table.querySelectorAll("tbody tr")).toHaveLength(expected.times.length);
    expect(document.body.textContent).toContain(expected.lunar.jieqi);
  });

  it("通书择日：奇门叠数结果来自参考引擎", async () => {
    render(<CalendarAlmanacBoard chart={chart} />);
    fireEvent.click(screen.getByRole("tab", { name: "通书择日" }));
    chooseSelectValue("通书择日法", "qimen");
    const expected: any = qimenDieShuDay({ y: 2026, m: 6, d: 21 });
    expect(await screen.findByText(new RegExp(`${expected.dayGZ}日 · 吉时`))).toBeVisible();
    expect(screen.getByRole("table").querySelector("tbody tr")).toHaveTextContent(expected.rows[0].shi);
    expect(screen.queryByText(/"dayGZ"/)).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "奇门叠数（裴晋公·唐） · 2026-06-21" })).toBeTruthy();
  });

  it("年度吉凶榜：按事项列出评分", async () => {
    render(<CalendarAlmanacBoard chart={chart} />);
    fireEvent.click(screen.getByRole("button", { name: "年度吉日榜" }));
    const board: any = buildYearAuspicious(2026, {});
    const first = board.marriage.list[0];
    const table = await screen.findByRole("table", { name: "年度吉凶榜" });
    await waitFor(() => expect(table.querySelectorAll("tbody tr").length).toBeGreaterThan(0));
    expect(document.body.textContent).toContain(first.ymd);
    expect(document.body.textContent).toContain(String(first.score));
  });
});

describe("黄历月历、日课和年度榜联动", () => {
  const chart = { kind: "calendar", params: { date: "2026-06-21" } };

  it("老黄历月历：真历法格数 + 逐格日课叠加，点日切换选中日", async () => {
    localStorage.clear();
    render(<CalendarAlmanacBoard chart={chart} />);
    const grid = screen.getByRole("grid", { name: "老黄历月历" });
    const expected = buildMonthCalendar(2026, 6);
    expect(grid.querySelectorAll('[role="gridcell"]:not([data-calendar-outside])')).toHaveLength(expected.days.length);
    const day: any = buildHuangliDay(2026, 6, 21, 12);
    expect(grid.textContent).toContain(day.jianchu.name);
    expect(grid.textContent).toContain(day.xiu.name);
    const day10 = expected.days.find((d: any) => d.date === "2026-06-10")!;
    fireEvent.click(within(grid).getByLabelText(day10.date));
    expect(screen.getByRole("combobox", { name: "黄历日" }).getAttribute("data-value")).toBe("10");
    await waitFor(() => expect(document.body.textContent).toContain("2026-06-10 · 星期"));
  });

  it("年度吉凶榜行点击 → 跳回该日老黄历（pickAuspiciousDay 同义）", async () => {
    localStorage.clear();
    render(<CalendarAlmanacBoard chart={chart} />);
    fireEvent.click(screen.getByRole("button", { name: "年度吉日榜" }));
    const board: any = buildYearAuspicious(2026, {});
    const first = board.marriage.list[0];
    const table = await screen.findByRole("table", { name: "年度吉凶榜" });
    const row = within(table).getByText(first.ymd).closest("tr")!;
    fireEvent.click(row);
    expect(screen.getByRole("tab", { name: "老黄历" })).toHaveAttribute("aria-selected", "true");
    const [yy, mm, dd] = String(first.ymd).split("-").map(Number);
    expect((screen.getByLabelText("黄历年") as HTMLInputElement).value).toBe(String(yy));
    expect(screen.getByRole("combobox", { name: "黄历月" }).getAttribute("data-value")).toBe(String(mm));
    expect(screen.getByRole("combobox", { name: "黄历日" }).getAttribute("data-value")).toBe(String(dd));
  });

  it("农历选中日详情：奇门年卦显示真实卦名，点击展开卦象与卦义", () => {
    localStorage.clear();
    render(<CalendarAlmanacBoard chart={chart} />);
    fireEvent.click(screen.getByRole("tab", { name: "农历" }));
    const detail = screen.getByLabelText("选中日农历详情");
    expect(detail.textContent).toContain("奇门年卦：大畜");
    expect(detail.textContent).not.toContain("未取数（需后端");
    const btn = within(detail).getByRole("button", { name: "奇门年卦：大畜" });
    expect(btn.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(btn);
    expect(btn.getAttribute("aria-expanded")).toBe("true");
    const panel = within(detail).getByLabelText("奇门年卦卦象与卦义");
    expect(panel.textContent).toContain("山天大畜 艮上乾下");
    expect(panel.textContent).toContain("卦辞：利贞");
    expect(within(panel).getByRole("link", { name: "山天大畜 艮上乾下" }).getAttribute("href"))
      .toBe("https://www.guoyi360.com/64gua26/");
  });

  it("老黄历神煞方位：奇门年卦同样显示真实卦名并可展开", () => {
    localStorage.clear();
    render(<CalendarAlmanacBoard chart={chart} />);
    const dayPanel = screen.getByLabelText("当日日课");
    const btn = within(dayPanel).getByRole("button", { name: "奇门年卦：大畜" });
    fireEvent.click(btn);
    expect(within(dayPanel).getByLabelText("奇门年卦卦象与卦义").textContent).toContain("山天大畜 艮上乾下");
  });

  it("奇门年卦年界：公历 1/2 月按农历/节气规则归年", async () => {
    localStorage.clear();
    render(<CalendarAlmanacBoard chart={chart} />);
    fireEvent.click(screen.getByRole("tab", { name: "农历" }));
    const detail = () => screen.getByLabelText("选中日农历详情");
    fireEvent.change(screen.getByLabelText("黄历年"), { target: { value: "2025" } });
    fireEvent.blur(screen.getByLabelText("黄历年"));
    chooseSelectValue("黄历月", "1");
    chooseSelectValue("黄历日", "28");
    await waitFor(() => expect(detail().textContent).toContain("奇门年卦：泰"));
    chooseSelectValue("黄历日", "29");
    await waitFor(() => expect(detail().textContent).toContain("奇门年卦：萃"));
  });

  it("奇门年卦表外年份 fail-closed：显式未取数且不再提后端 /gua/desc", async () => {
    localStorage.clear();
    render(<CalendarAlmanacBoard chart={chart} />);
    fireEvent.click(screen.getByRole("tab", { name: "农历" }));
    fireEvent.change(screen.getByLabelText("黄历年"), { target: { value: "10231" } });
    fireEvent.blur(screen.getByLabelText("黄历年"));
    await waitFor(() => {
      const text = screen.getByLabelText("选中日农历详情").textContent || "";
      expect(text).toContain("奇门年卦：暂无数据（该年不在年卦表 1–10230 内");
      expect(text).not.toContain("/gua/desc");
    });
  });

  it("通书·董公本月逐日：31/30 日真实行、点击换日", () => {
    localStorage.clear();
    render(<CalendarAlmanacBoard chart={chart} />);
    fireEvent.click(screen.getByRole("tab", { name: "通书择日" }));
    chooseSelectValue("通书择日法", "donggong");
    const month = screen.getByLabelText("董公本月逐日");
    const daysInMonth = new Date(2026, 6, 0).getDate();
    expect(month.querySelectorAll("button")).toHaveLength(daysInMonth);
    const expected = donggongDay({ y: 2026, m: 6, d: 10 });
    expect(within(month).getByLabelText("董公 2026-06-10").textContent).toContain(expected.dayGZ);
    fireEvent.click(within(month).getByLabelText("董公 2026-06-10"));
    expect(screen.getByRole("combobox", { name: "黄历日" }).getAttribute("data-value")).toBe("10");
  });

  it("通书·三元玄空：十二时辰全排（此前仅子卯午酉四时辰）", async () => {
    localStorage.clear();
    render(<CalendarAlmanacBoard chart={chart} />);
    fireEvent.click(screen.getByRole("tab", { name: "通书择日" }));
    chooseSelectValue("通书择日法", "sanyuan");
    const table = await screen.findByRole("table", { name: "三元玄空时辰详断" });
    expect(table.querySelectorAll("tbody tr")).toHaveLength(12);
  });

  it("月历通过详情入口定位日课，再定位神煞和时辰", () => {
    render(<CalendarAlmanacBoard chart={chart} />);
    const openDay = screen.getByRole("button", { name: "查看当日日课" });
    fireEvent.click(openDay);
    const day = screen.getByRole("region", { name: "当日日课" });
    expect(day).toHaveFocus();
    expect(screen.getByRole("region", { name: "吉神凶煞" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "查看时辰吉凶" }));
    const hours = screen.getByRole("region", { name: /^时辰吉凶$/ });
    expect(hours).toHaveFocus();
    expect(within(hours).getByRole("table", { name: "时辰吉凶" })).toBeInTheDocument();
    expect(screen.queryByText("交叉校验")).not.toBeInTheDocument();
  });

  it("老黄历月历支持用事吉日高亮筛选并统计命中天数", () => {
    render(<CalendarAlmanacBoard chart={chart} />);
    const filterBar = screen.getByRole("group", { name: "本月用事吉日高亮筛选" });
    fireEvent.click(within(filterBar).getByRole("button", { name: "嫁娶" }));
    expect(within(filterBar).getByRole("status")).toHaveTextContent(/本月宜「嫁娶」共 \d+ 日/);
    const grid = screen.getByRole("grid", { name: "老黄历月历" });
    expect(grid.querySelectorAll(".is-event-good").length).toBeGreaterThan(0);
    fireEvent.click(within(filterBar).getByRole("button", { name: "全部" }));
    expect(grid.querySelectorAll(".is-event-good")).toHaveLength(0);
  });
});
