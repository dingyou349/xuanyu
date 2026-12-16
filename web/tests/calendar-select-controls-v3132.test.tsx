import React from "react";
import { beforeEach, expect, it } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { CalendarAlmanacBoard } from "../src/renderers/calendar/CalendarAlmanacBoard";
import { RiziDayPanel } from "../src/renderers/calendar/RiziDayPanel";
import { chooseOpenOption, chooseSelectValue, openSelect } from "./helpers/select";

beforeEach(() => localStorage.removeItem("xuanyu.calendar.tongshu"));

it("通书流派和分组用事使用统一选择控件，并联动盘面和持久设置", () => {
  const view = render(<CalendarAlmanacBoard chart={{ kind: "calendar", params: { date: "2026-06-21" } }} />);
  fireEvent.click(screen.getByRole("tab", { name: "通书择日" }));
  openSelect("通书择日法");
  expect(screen.getAllByRole("option").map((option) => option.getAttribute("data-value"))).toEqual([
    "donggong", "qimen", "sanyuanliexiu", "wutu", "sanyuan",
  ]);
  chooseOpenOption("董公择日");
  chooseSelectValue("通书用事", "出行");
  expect(screen.getByLabelText("董公用事宜忌").textContent).toContain("「出行」");
  chooseSelectValue("通书择日法", "sanyuan");
  chooseSelectValue("通书命主生年", "丙午");
  expect(JSON.parse(localStorage.getItem("xuanyu.calendar.tongshu") || "{}")).toMatchObject({ school: "sanyuan", mingYear: "丙午", event: "出行" });
  view.unmount();
  render(<CalendarAlmanacBoard chart={{ kind: "calendar", params: { date: "2026-06-21" } }} />);
  fireEvent.click(screen.getByRole("tab", { name: "通书择日" }));
  expect(screen.getByRole("combobox", { name: "通书择日法" })).toHaveAttribute("data-value", "sanyuan");
  expect(screen.getByRole("combobox", { name: "通书命主生年" })).toHaveAttribute("data-value", "丙午");
});

it("年度榜事项选择切换到对应真实结果", () => {
  render(<CalendarAlmanacBoard chart={{ kind: "calendar", params: { date: "2026-06-21" } }} />);
  fireEvent.click(screen.getByRole("button", { name: "年度吉日榜" }));
  chooseSelectValue("年度吉凶事项", "travel");
  expect(screen.getByRole("combobox", { name: "年度吉凶事项" })).toHaveAttribute("data-value", "travel");
  expect(screen.getByRole("table", { name: "年度吉凶榜" }).querySelectorAll("tbody tr").length).toBeGreaterThan(0);
});

it("日子馆的事项、榜长与命主性别随统一控件切换", async () => {
  render(<RiziDayPanel defaultYear={2026} defaultPersons={[{ id: "self", role: "self", date: "1990-05-18", time: "12:00:00", gender: 1 }]} />);
  chooseSelectValue("日子馆事项", "travel");
  chooseSelectValue("日子馆榜长", "all");
  fireEvent.click(screen.getByRole("button", { name: "当事人 · 1 位" }));
  chooseSelectValue("本人性别", "0");
  expect(screen.getByRole("combobox", { name: "日子馆事项" })).toHaveAttribute("data-value", "travel");
  expect(screen.getByRole("combobox", { name: "日子馆榜长" })).toHaveAttribute("data-value", "all");
  expect(screen.getByRole("combobox", { name: "本人性别" })).toHaveAttribute("data-value", "0");
  await waitFor(() => expect(screen.getByTestId("rizi-ranking").querySelectorAll("tbody tr").length).toBeGreaterThan(20), { timeout: 10000 });
});
