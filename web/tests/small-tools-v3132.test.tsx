import React from "react";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Solar } from "lunar-javascript";
import { chooseSelectElementValue, chooseSelectOption } from "./helpers/select";
import { DateTool, HorizonTool } from "../src/tools/SmallToolBasics";
import { addCivilDays, calculateHorizon, convertCelestialCoordinates, differenceCivilDays } from "../src/tools/smallToolMath";
import { evaluateSmallCalculator } from "../src/tools/smallToolCalculator";
import { findBaziCandidates, BaziPatternTool } from "../src/tools/BaziTools";
import SmallToolsDialog from "../src/tools/SmallToolsDialog";
import { buildLocalBaziResult } from "../src/platform/zeri/baziLunarLocal.js";

afterEach(() => { cleanup(); localStorage.clear(); vi.useRealTimers(); vi.restoreAllMocks(); });

describe("小工具计算", () => {
  it("按民用历法跨格里历改革和公元前后计算日期", () => {
    expect(addCivilDays("1582-10-04", 1)).toBe("1582-10-15");
    expect(addCivilDays("0001-01-01", -1)).toBe("-0001-12-31");
    expect(differenceCivilDays("1582-10-04", "1582-10-15")).toBe(1);
    expect(() => addCivilDays("1582-10-10", 1)).toThrow();
  });

  it("黄赤坐标往返并计算参考子午线位置", () => {
    const celestial = convertCelestialCoordinates(90, 0, "ecliptic");
    expect(celestial.lon).toBeCloseTo(90, 8);
    expect(celestial.lat).toBeCloseTo(23.44, 8);
    const roundtrip = convertCelestialCoordinates(celestial.lon, celestial.lat, "equatorial");
    expect(roundtrip.lon).toBeCloseTo(90, 8);
    expect(roundtrip.lat).toBeCloseTo(0, 8);
    const horizon = calculateHorizon({ date: "2000-01-01", time: "12:00:00", zone: "+00:00", latitude: 0, longitude: 0,
      coordLon: 280.46061837, coordLat: 0, type: "equatorial" });
    expect(horizon.altitudeTrue).toBeCloseTo(90, 4);
    expect(() => calculateHorizon({ date: "2000-01-01", time: "12:00", zone: "+14:30", latitude: 0, longitude: 0,
      coordLon: 0, coordLat: 0, type: "equatorial" })).toThrow();
  });

  it("解析变量、运算优先级和函数，同时拒绝非法输入", () => {
    expect(evaluateSmallCalculator("-2^2 + 2^3^2 + sin(pi/2) + b", "a=2\nb=a+3")).toBe(514);
    expect(evaluateSmallCalculator("2^-2 + 3!", "")).toBe(6.25);
    expect(() => evaluateSmallCalculator("1/0", "")).toThrow();
    expect(() => evaluateSmallCalculator("window.alert(1)", "")).toThrow();
  });

  it("反查能向未来搜索并由八字引擎核验候选", async () => {
    const p = { date: "2044-05-13", time: "08:30:00", zone: "+08:00", lon: "120e00", lat: "0n00", timeAlg: 1, gender: 1,
      after23NewDay: 1, lateZiHourUseNextDay: 1 };
    const c = buildLocalBaziResult(p).bazi.fourColumns;
    const want = { year: c.year.ganzi, month: c.month.ganzi, day: c.day.ganzi, time: c.time.ganzi };
    const result = await findBaziCandidates(want, 2044, "future", 1);
    expect(result).toContain("2044-05-13 08:30");
    expect(Solar.fromYmdHms(2044, 5, 13, 8, 30, 0).getLunar().getYearInGanZhiExact()).toBe(want.year);
  });

  it("23 点换日但时干取今日时，能反查对应的晚子时", async () => {
    localStorage.setItem("globalSetup", JSON.stringify({ dayBoundary: "after23", lateZiHourMode: "today" }));
    const params = { date: "2044-05-13", time: "23:30:00", zone: "+08:00", lon: "120e00", lat: "0n00", timeAlg: 1, gender: 1,
      after23NewDay: 1, lateZiHourUseNextDay: 0 };
    const c = buildLocalBaziResult(params).bazi.fourColumns;
    const result = await findBaziCandidates({ year: c.year.ganzi, month: c.month.ganzi, day: c.day.ganzi, time: c.time.ganzi }, 2044, "future", 1);
    expect(result).toContain("2044-05-13 23:30");
  });
});

describe("小工具时间与地点", () => {
  it("日期计算以直接日期字段、年月步进和起点变化重算", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2024-01-31T10:00:00Z"));
    render(<DateTool zone="+00:00" />);
    const start = within(screen.getByRole("group", { name: "起始日期时间编辑器" }));
    const target = within(screen.getByRole("group", { name: "目标日期时间编辑器" }));
    expect(start.queryByRole("combobox", { name: "小时" })).toBeNull();
    expect(target.queryByRole("combobox", { name: "小时" })).toBeNull();
    fireEvent.change(screen.getByLabelText("天数"), { target: { value: "5" } });
    fireEvent.click(screen.getByRole("button", { name: "计算" }));
    expect(target.getByRole("combobox", { name: "月份" })).toHaveAttribute("data-value", "2");
    expect(target.getByRole("combobox", { name: "日期" })).toHaveAttribute("data-value", "5");
    const inspected = screen.getByRole("button", { name: "2024年2月10日" });
    fireEvent.click(inspected);
    expect(inspected).toHaveAttribute("aria-current", "date");
    expect(target.getByRole("combobox", { name: "日期" })).toHaveAttribute("data-value", "5");
    expect(screen.getByLabelText("天数")).toHaveValue(5);

    fireEvent.click(start.getByRole("button", { name: "起始日期时间向后" }));
    expect(start.getByRole("combobox", { name: "日期" })).toHaveAttribute("data-value", "29");
    expect(target.getByRole("combobox", { name: "月份" })).toHaveAttribute("data-value", "3");
    expect(target.getByRole("combobox", { name: "日期" })).toHaveAttribute("data-value", "5");

    fireEvent.click(target.getByRole("button", { name: "目标日期时间向前" }));
    expect(target.getByRole("combobox", { name: "月份" })).toHaveAttribute("data-value", "2");
    expect(screen.getByLabelText("天数")).toHaveValue(24);
    expect(screen.getByRole("combobox", { name: "日期计算方向" })).toHaveAttribute("data-value", "-1");
    const year = start.getByLabelText("年份");
    fireEvent.focus(year);
    fireEvent.change(year, { target: { value: "2025" } });
    fireEvent.click(start.getByRole("button", { name: "确定" }));
    expect(year).toHaveValue(2025);
    expect(target.getByLabelText("年份")).toHaveValue(2025);
  });

  it("地平坐标可修复不完整的旧时刻", () => {
    render(<HorizonTool profile={{ date: "2024-02-04", time: "99:30:00", zone: "+08:00", latitude: 30, longitude: 120 }} />);
    const input = screen.getByLabelText("地平坐标时刻");
    expect(input).toHaveValue("99:30:00");
    fireEvent.change(input, { target: { value: "09:30:00" } });
    expect(within(screen.getByRole("group", { name: "地平坐标时间编辑器" })).getByRole("combobox", { name: "小时" })).toHaveAttribute("data-value", "9");
  });

  it("零纬度初值取消后不继承未确认的地点", () => {
    render(<HorizonTool profile={{ date: "2024-02-04", time: "10:30:00", zone: "+08:00", latitude: 0, longitude: 78 }} />);
    const opener = screen.getByRole("button", { name: "地平坐标选择地点" });
    fireEvent.click(opener);
    let dialog = screen.getByRole("dialog", { name: "经纬度查找" });
    expect(within(dialog).getByText("尚未选择地点")).toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText("手输纬度"), { target: { value: "25.5" } });
    fireEvent.change(within(dialog).getByLabelText("手输经度"), { target: { value: "15.5" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "应用" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "取消" }));
    expect(screen.getByLabelText("观测纬度")).toHaveValue("0");
    fireEvent.click(opener);
    dialog = screen.getByRole("dialog", { name: "经纬度查找" });
    expect(within(dialog).getByText("尚未选择地点")).toBeInTheDocument();
    expect(within(dialog).getByLabelText("手输纬度")).toHaveValue("");
  });

  it("地平坐标直接编辑时地，仅计算时更新结果且不显示时间步进", () => {
    render(<HorizonTool profile={{ date: "2024-02-04", time: "10:30:00", zone: "+08:00", latitude: 30, longitude: 120 }} />);
    const editor = within(screen.getByRole("group", { name: "地平坐标时间编辑器" }));
    expect(editor.getByRole("combobox", { name: "秒" })).toHaveAttribute("data-value", "0");
    expect(screen.queryByRole("group", { name: /时间微调/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "计算" }));
    const before = screen.getByLabelText("地平坐标结果").textContent;
    chooseSelectElementValue(editor.getByRole("combobox", { name: "小时" }), "13");
    expect(screen.getByLabelText("地平坐标结果")).toHaveTextContent(before!);
    fireEvent.click(screen.getByRole("button", { name: "计算" }));
    expect(screen.getByLabelText("地平坐标结果").textContent).not.toBe(before);
    fireEvent.click(screen.getByRole("button", { name: "地平坐标选择地点" }));
    const dialog = screen.getByRole("dialog", { name: "经纬度查找" });
    expect(within(dialog).queryByRole("combobox", { name: "地点时区" })).toBeNull();
    fireEvent.change(within(dialog).getByLabelText("手输经度"), { target: { value: "-75" } });
    fireEvent.change(within(dialog).getByLabelText("手输纬度"), { target: { value: "40" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "应用" }));
    expect(screen.getByLabelText("观测经度")).toHaveValue("120");
    fireEvent.click(within(dialog).getByRole("button", { name: "确定" }));
    expect(screen.getByLabelText("观测经度")).toHaveValue("-75");
    expect(screen.getByLabelText("观测纬度")).toHaveValue("40");
    expect(editor.getByRole("combobox", { name: "时区" })).toHaveAttribute("data-value", "+08:00");
  });
});

describe("小工具工作台", () => {
  it("选择分栏和关闭后重新打开时保留计算器草稿", async () => {
    const props = { profile: { zone: "+08:00" }, onClose: vi.fn() };
    const { rerender } = render(<SmallToolsDialog {...props} open />);
    const dialog = screen.getByRole("dialog", { name: "小工具" });
    expect(within(dialog).getAllByRole("tab")).toHaveLength(10);
    fireEvent.click(within(dialog).getByRole("tab", { name: "计算器" }));
    fireEvent.change(screen.getByLabelText("表达式"), { target: { value: "2+3" } });
    fireEvent.click(screen.getByRole("button", { name: "计算" }));
    expect(screen.getByRole("status")).toHaveTextContent("5");
    fireEvent.click(within(dialog).getByRole("tab", { name: "纳音五行" }));
    fireEvent.click(within(dialog).getByRole("tab", { name: "计算器" }));
    expect(screen.getByLabelText("表达式")).toHaveValue("2+3");
    rerender(<SmallToolsDialog {...props} open={false} />);
    rerender(<SmallToolsDialog {...props} open />);
    await waitFor(() => expect(screen.getByLabelText("表达式")).toHaveValue("2+3"));
  });

  it("格局只保存到明确查找过的四柱和性别，修改选择后不能误写", () => {
    render(<BaziPatternTool />);
    chooseSelectOption("年柱", "甲子");
    chooseSelectOption("月柱", "丙寅");
    chooseSelectOption("日柱", "甲子");
    chooseSelectOption("时柱", "甲子");
    chooseSelectOption("性别", "男");
    fireEvent.click(screen.getByRole("button", { name: "查找" }));
    fireEvent.change(screen.getByLabelText("格局简要说明"), { target: { value: "测试记录" } });
    fireEvent.click(screen.getByRole("button", { name: "保存到本机" }));
    const key = "baziPattern_local::甲子_丙寅_甲子_甲子::g1";
    expect(JSON.parse(localStorage.getItem(key) || "{}")["格局"]).toBe("测试记录");
    chooseSelectOption("性别", "女");
    expect(screen.getByRole("button", { name: "保存到本机" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "查找" }));
    expect(screen.getByLabelText("格局简要说明")).toHaveValue("");
    chooseSelectOption("性别", "男");
    fireEvent.click(screen.getByRole("button", { name: "查找" }));
    expect(screen.getByLabelText("格局简要说明")).toHaveValue("测试记录");
  });

  it("读取参考端富文本时过滤可执行内容且保留未编辑的原记录", () => {
    const key = "baziPattern_local::甲子_丙寅_甲子_甲子::g1";
    const original = "<p>安全<strong>加粗</strong><script>bad()</script><img src=x onerror=bad()></p>";
    localStorage.setItem(key, JSON.stringify({ "描述": original }));
    render(<BaziPatternTool />);
    chooseSelectOption("年柱", "甲子"); chooseSelectOption("月柱", "丙寅");
    chooseSelectOption("日柱", "甲子"); chooseSelectOption("时柱", "甲子"); chooseSelectOption("性别", "男");
    fireEvent.click(screen.getByRole("button", { name: "查找" }));
    const editor = screen.getByRole("textbox", { name: "描述" });
    expect(editor).toHaveTextContent("安全加粗");
    expect(editor.querySelector("strong")).toBeTruthy();
    expect(editor.querySelector("script, img")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "保存到本机" }));
    expect(JSON.parse(localStorage.getItem(key) || "{}")["描述"]).toBe(original);
  });
});
