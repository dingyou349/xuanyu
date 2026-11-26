import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { __resetAiSnapshots, collectAiSnapshots } from "../src/ai/snapshotRegistry";
import { __resetTechniqueSnapshots, resolveTechniqueSnapshot } from "../src/ai/techniqueSnapshots";
import { personBazi } from "../src/platform/calendar/riziEngine.js";
import * as riziEngine from "../src/platform/calendar/riziEngine.js";
import { RiziDayPanel } from "../src/renderers/calendar/RiziDayPanel";
import { writeGlobalSettings } from "../src/shell/globalSettings";
import { chooseSelectElementValue } from "./helpers/select";

beforeEach(() => { localStorage.clear(); __resetAiSnapshots(); __resetTechniqueSnapshots(); });
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); });

function openPeople() {
  fireEvent.click(screen.getByRole("button", { name: "当事人 · 1 位" }));
}

function expectPersonMoment(role: string, year: number, month: string, day: string, hour: string, minute: string, second: string, zone: string) {
  const person = within(screen.getByRole("group", { name: role }));
  expect(person.getByLabelText("年份")).toHaveValue(year);
  for (const [label, value] of [["月份", month], ["日期", day], ["小时", hour], ["分钟", minute], ["秒", second], ["时区", zone]]) {
    expect(person.getByRole("combobox", { name: label })).toHaveAttribute("data-value", value);
  }
}

it("当事人出生时间直接按年月日时分秒编辑并即时重算", () => {
  const spy = vi.spyOn(riziEngine, "personBazi");
  render(<RiziDayPanel defaultYear={2026} defaultPersons={[{ id: "self", role: "self", date: "2024-02-04", time: "10:30:15", zone: "+08:00", gender: 1 }]} />);
  openPeople();
  const person = screen.getByRole("group", { name: "本人" });
  const month = within(person).getByRole("combobox", { name: "月份" });
  expect(within(person).getByRole("combobox", { name: "日期" })).toBeInTheDocument();
  expect(within(person).getByRole("combobox", { name: "小时" })).toBeInTheDocument();
  expect(within(person).getByRole("combobox", { name: "分钟" })).toBeInTheDocument();
  expect(within(person).getByRole("combobox", { name: "秒" })).toBeInTheDocument();
  chooseSelectElementValue(month, "3");
  expect(spy).toHaveBeenLastCalledWith(expect.objectContaining({ date: "2024-03-04", time: "10:30:15", zone: "+08:00" }));
});

it("不完整档案保留文本修复入口，修复后恢复分栏选择", () => {
  render(<RiziDayPanel defaultYear={2026} defaultPersons={[{ id: "self", role: "self", date: "not-a-date", time: "10:30:00", zone: "+08:00", gender: 1 }]} />);
  openPeople();
  const date = screen.getByLabelText("本人出生日期");
  expect(date).toHaveValue("not-a-date");
  fireEvent.change(date, { target: { value: "2024-02-04" } });
  expect(within(screen.getByRole("group", { name: "本人" })).getByRole("combobox", { name: "月份" })).toHaveAttribute("data-value", "2");
});

it("空出生时刻的旧档案保留原文并可修复", () => {
  render(<RiziDayPanel defaultYear={2026} defaultPersons={[{ id: "self", role: "self", date: "2024-02-04", time: "", zone: "+08:00", gender: 1 }]} />);
  openPeople();
  const input = screen.getByLabelText("本人出生时刻");
  expect(input).toHaveValue("");
  fireEvent.change(input, { target: { value: "09:15:00" } });
  expectPersonMoment("本人", 2024, "2", "4", "9", "15", "0", "+08:00");
});

it("确定会提交仍在输入中的出生年份", () => {
  const spy = vi.spyOn(riziEngine, "personBazi");
  render(<RiziDayPanel defaultYear={2026} defaultPersons={[{ id: "self", role: "self", date: "2024-02-04", time: "10:30:00", zone: "+08:00", gender: 1 }]} />);
  openPeople();
  const person = within(screen.getByRole("group", { name: "本人" }));
  const year = person.getByLabelText("年份");
  fireEvent.focus(year);
  fireEvent.change(year, { target: { value: "2025" } });
  expect(spy).toHaveBeenLastCalledWith(expect.objectContaining({ date: "2024-02-04" }));
  fireEvent.click(person.getByRole("button", { name: /确定$/ }));
  expect(spy).toHaveBeenLastCalledWith(expect.objectContaining({ date: "2025-02-04" }));
});

it("当事人可按四分钟调整出生时刻并按各自时区取此刻", () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-11-18T18:10:11Z"));
  render(<RiziDayPanel defaultYear={2026} defaultPersons={[{ id: "self", role: "self", date: "2024-02-04", time: "10:30:00", zone: "+00:00", gender: 1 }]} />);
  openPeople();
  fireEvent.click(screen.getByRole("button", { name: "本人时间向后" }));
  expectPersonMoment("本人", 2024, "2", "4", "10", "34", "0", "+00:00");
  fireEvent.click(within(screen.getByRole("group", { name: "本人" })).getByRole("button", { name: "此刻" }));
  expectPersonMoment("本人", 2026, "11", "18", "18", "10", "11", "+00:00");
});

it("新增当事人从当前时间初始化，而不是空出生时间", () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-11-18T18:10:11Z"));
  render(<RiziDayPanel defaultYear={2026} defaultPersons={[{ id: "self", role: "self", date: "2024-02-04", time: "10:30:00", zone: "+00:00", gender: 1 }]} />);
  openPeople();
  fireEvent.click(screen.getByRole("button", { name: "+ 配偶" }));
  expectPersonMoment("配偶", 2026, "11", "19", "2", "10", "11", "+08:00");
});

it("节气边界的当事人时区随页面选择传给八字和 AI 快照", async () => {
  const birth = { date: "2024-02-04", time: "10:30:00", gender: 1 as const };
  expect(personBazi({ ...birth, zone: "+08:00" }).yearGZ).toBe("癸卯");
  expect(personBazi({ ...birth, zone: "+00:00" }).yearGZ).toBe("甲辰");
  const { unmount } = render(<RiziDayPanel defaultYear={2026} defaultPersons={[{ ...birth, id: "self", role: "self", zone: "+08:00" }]} />);
  openPeople();
  const zone = within(screen.getByRole("group", { name: "本人" })).getByRole("combobox", { name: "时区" });
  await waitFor(() => expect(collectAiSnapshots().find((s) => s.id === "calendar.rizi")?.text).toContain("癸卯年 属兔"));
  chooseSelectElementValue(zone, "+00:00");
  await waitFor(() => expect(collectAiSnapshots().find((s) => s.id === "calendar.rizi")?.text).toContain("甲辰年 属龙"));
  unmount();
  render(<RiziDayPanel defaultYear={2026} defaultPersons={[{ ...birth, id: "self", role: "self", zone: "bad" }]} />);
  expect(screen.getByTestId("rizi-bazi-missing-self")).toHaveTextContent("时区");
  expect(resolveTechniqueSnapshot("rizi")).toBeNull();
  expect(resolveTechniqueSnapshot("calendar-rizi")).toBeNull();
  await waitFor(() => expect(collectAiSnapshots().find((s) => s.id === "calendar.rizi")?.text).toContain("本人八字未取数"));
  expect(collectAiSnapshots().find((s) => s.id === "calendar.rizi")?.text).toContain("该命主不参与评分");
});

it("日界和晚子时设置改变时重新排当事人八字与择日榜", async () => {
  const spy = vi.spyOn(riziEngine, "personBazi");
  const birth = { id: "self", role: "self" as const, date: "2024-02-04", time: "23:30:00", zone: "+08:00", gender: 1 as const };
  render(<RiziDayPanel defaultYear={2026} defaultPersons={[birth]} />);
  await waitFor(() => expect(collectAiSnapshots().find((s) => s.id === "calendar.rizi")).toBeTruthy());
  expect(spy).toHaveBeenLastCalledWith(expect.objectContaining({ after23NewDay: 1, lateZiHourUseNextDay: 1 }));
  act(() => writeGlobalSettings({ dayBoundary: "after24", lateZiHourMode: "today" }));
  expect(resolveTechniqueSnapshot("rizi")).toBeNull();
  await waitFor(() => expect(spy).toHaveBeenLastCalledWith(expect.objectContaining({ after23NewDay: 0, lateZiHourUseNextDay: 0 })));
  await waitFor(() => expect(resolveTechniqueSnapshot("rizi")).toBeTruthy());
  const expected = personBazi({ ...birth, after23NewDay: 0, lateZiHourUseNextDay: 0 });
  expect(resolveTechniqueSnapshot("rizi")?.content).toContain(`日主${expected.dayGan}${expected.dayGanWx}`);
});
