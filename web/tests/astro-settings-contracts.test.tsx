import React, { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { renderWorkspace } from "./helpers/render-workspace";
import { chooseOpenOption, chooseSelectOption, openSelect } from "./helpers/select";
import { AstroSettingsSidebar, DEFAULT_ASTRO_SETTINGS } from "../src/renderers/astro/AstroSettingsSidebar";
import { AstroInfoDeck, formatHouseSystemName } from "../src/renderers/astro/AstroInfoDeck";
import { ResultPanel } from "../src/ResultPanel";
import { chartParams, natalClassicalParams } from "../src/renderers/astroClassical/AstroExtraCommon.jsx";
import { __resetClassicalGlobalsCacheForTest, CLASSICAL_GLOBALS_STORAGE_KEY } from "../src/renderers/astroClassical/classicalChartGlobals.js";
import { CHART_DISPLAY_KEY } from "../src/renderers/astroSettings/chartDisplayStore";
import { ASTRO_FULL_HOUSE_SYSTEMS, ASTRO_SIDEREAL_AYANAMSA_KEYS } from "../src/renderers/astroSettings/astroOriginalSettingsOptions";
import {
  SCHOOL_PRESETS, SCHOOL_PRESET_OPTIONS, SCHOOL_PRESET_DEFAULT, SCHOOL_PRESET_CUSTOM,
  presetOf, normalizeSchoolPreset, currentSchoolPreset,
} from "../src/renderers/astroSettings/astroSchoolPresets";

const BIRTH_1990 = { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120 };
const SAMPLE_CHART = {
  kind: "astrology",
  params: { date: "2000-01-01", time: "12:00:00", latitude: 39.9, longitude: 116.4, zone: "+08:00", hsys: 1, zodiacal: 0 },
  result: { chart: { objects: [] } },
};
const STORAGE_KEYS = [CHART_DISPLAY_KEY, "aspects", CLASSICAL_GLOBALS_STORAGE_KEY, "horosa.astro.customAyanamsa.v1"];

afterEach(() => {
  cleanup();
  for (const key of STORAGE_KEYS) localStorage.removeItem(key);
  __resetClassicalGlobalsCacheForTest();
  vi.clearAllMocks();
});

describe("逐星相位容许度", () => {
  const params = { ...BIRTH_1990, hsys: 1, zodiacal: 0, orbs: { Sun: 11 }, orbScale: 1.2, options: { orbs: { Sun: 11 }, orbScale: 1.2 } };
  const chart = { kind: "astrology", params };

  it("编辑和套用古典表只是草稿，应用后重算保留时地并传递修改值", () => {
    const onRecalculate = vi.fn(), onUpdateSettings = vi.fn();
    render(<AstroSettingsSidebar chartData={chart} settings={{ ...DEFAULT_ASTRO_SETTINGS, orbs: params.orbs, orbScale: 1.2 }}
      onRecalculate={onRecalculate} onUpdateSettings={onUpdateSettings} />);
    fireEvent.click(screen.getByRole("button", { name: "容许度设置" }));
    const dialog = within(screen.getByRole("dialog", { name: "相位容许度" }));
    expect(dialog.getByRole("spinbutton", { name: "太阳容许度" })).toHaveValue(11);
    fireEvent.click(dialog.getByRole("button", { name: "套用古典半径表" }));
    expect(dialog.getByRole("spinbutton", { name: "金星容许度" })).toHaveValue(7);
    fireEvent.change(dialog.getByRole("spinbutton", { name: "太阳容许度" }), { target: { value: "10" } });
    fireEvent.change(dialog.getByRole("spinbutton", { name: "整体缩放" }), { target: { value: "1.5" } });
    expect(onRecalculate).not.toHaveBeenCalled();
    expect(onUpdateSettings).not.toHaveBeenCalled();
    fireEvent.click(dialog.getByRole("button", { name: "应用并排盘" }));
    expect(onRecalculate).toHaveBeenCalledTimes(1);
    expect(onRecalculate.mock.lastCall?.[0]).toMatchObject({
      date: params.date, time: params.time, latitude: 30, longitude: 120, zone: "+08:00",
      orbs: { Sun: 10, Venus: 7 }, orbScale: 1.5, options: { orbs: { Sun: 10, Venus: 7 }, orbScale: 1.5 },
    });
    expect(onUpdateSettings).toHaveBeenCalledWith(expect.objectContaining({ orbs: { Sun: 10, Venus: 7 }, orbScale: 1.5 }));
  });

  it("取消不改变盘面；恢复默认清除旧的两层覆盖并重算", () => {
    const onRecalculate = vi.fn();
    render(<AstroSettingsSidebar chartData={chart} settings={{ ...DEFAULT_ASTRO_SETTINGS, orbs: params.orbs, orbScale: 1.2 }}
      onRecalculate={onRecalculate} />);
    fireEvent.click(screen.getByRole("button", { name: "容许度设置" }));
    fireEvent.change(screen.getByRole("spinbutton", { name: "金星容许度" }), { target: { value: "4" } });
    fireEvent.click(screen.getByRole("button", { name: "取消" }));
    expect(onRecalculate).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "容许度设置" }));
    expect(screen.getByRole("spinbutton", { name: "金星容许度" })).toHaveValue(8);
    fireEvent.click(screen.getByRole("button", { name: "恢复默认" }));
    expect(onRecalculate.mock.lastCall?.[0]).toMatchObject({ orbs: null, orbScale: null, options: { orbs: null, orbScale: null } });
  });

  it("缩放滑块可用键盘调整草稿，修复无效输入后再应用", () => {
    const onRecalculate = vi.fn();
    render(<AstroSettingsSidebar chartData={chart} settings={{ ...DEFAULT_ASTRO_SETTINGS, orbScale: 1.2 }} onRecalculate={onRecalculate} />);
    fireEvent.click(screen.getByRole("button", { name: "容许度设置" }));
    const slider = screen.getByRole("slider", { name: "整体缩放滑块" });
    fireEvent.keyDown(slider, { key: "ArrowRight" });
    expect(screen.getByRole("spinbutton", { name: "整体缩放" })).toHaveValue(1.3);
    fireEvent.change(screen.getByRole("spinbutton", { name: "整体缩放" }), { target: { value: "" } });
    expect(screen.getByRole("button", { name: "应用并排盘" })).toBeDisabled();
    fireEvent.keyDown(slider, { key: "ArrowRight" });
    expect(screen.getByRole("spinbutton", { name: "整体缩放" })).toHaveValue(1.1);
    fireEvent.click(screen.getByRole("button", { name: "应用并排盘" }));
    expect(onRecalculate.mock.lastCall?.[0]).toMatchObject({ orbScale: 1.1 });
  });

  it("拒绝空值或越界，不把无效参数送往排盘", () => {
    const onRecalculate = vi.fn();
    render(<AstroSettingsSidebar chartData={chart} settings={DEFAULT_ASTRO_SETTINGS} onRecalculate={onRecalculate} />);
    fireEvent.click(screen.getByRole("button", { name: "容许度设置" }));
    fireEvent.change(screen.getByRole("spinbutton", { name: "太阳容许度" }), { target: { value: "31" } });
    expect(screen.getByRole("button", { name: "应用并排盘" })).toBeDisabled();
    expect(onRecalculate).not.toHaveBeenCalled();
  });
});

describe("自定义岁差参数携带与槽位选择", () => {
  it("carries explicit custom ayanamsa into natal and chart requests", () => {
    const params = { siderealAyanamsa: "user", userAyanT0: 2451545, userAyanDeg: 23.5 };
    expect(natalClassicalParams(params)).toMatchObject({ userAyanT0: 2451545, userAyanDeg: 23.5 });
    expect(chartParams({ params })).toMatchObject({ userAyanT0: 2451545, userAyanDeg: 23.5 });
  });

  it("uses the selected saved custom ayanamsa when the request has no values", () => {
    localStorage.setItem("horosa.astro.customAyanamsa.v1", JSON.stringify({ slots: [{ name: "custom", t0: 2450000, deg: 24 }], current: 0 }));
    expect(natalClassicalParams({ siderealAyanamsa: "user" })).toMatchObject({ userAyanT0: 2450000, userAyanDeg: 24 });
  });

  it("ignores invalid saved slots before selecting a valid custom ayanamsa", () => {
    localStorage.setItem("horosa.astro.customAyanamsa.v1", JSON.stringify({ slots: [null, { name: "custom", t0: 2450000, deg: 24 }], current: 0 }));
    expect(natalClassicalParams({ siderealAyanamsa: "user" })).toMatchObject({ userAyanT0: 2450000, userAyanDeg: 24 });
  });
});

describe("占星本命参数·原版25分宫制与47岁差制对齐", () => {
  it("每一个原版house index均有可提交参数，原型有25种", () => {
    expect(ASTRO_FULL_HOUSE_SYSTEMS).toHaveLength(25);
    expect(ASTRO_FULL_HOUSE_SYSTEMS.map(x => x.value)).toEqual(Array.from({ length: 25 }, (_, i) => i));
    expect(ASTRO_FULL_HOUSE_SYSTEMS[0]).toMatchObject({ value: 0, label: "Whole Sign" });
    expect(ASTRO_FULL_HOUSE_SYSTEMS[1].value).toBe(1);
    expect(ASTRO_FULL_HOUSE_SYSTEMS[1].label).toContain("Alcabitius");
    expect(ASTRO_FULL_HOUSE_SYSTEMS[4]).toMatchObject({ value: 4, label: "Koch" });
    expect(ASTRO_FULL_HOUSE_SYSTEMS[24]).toMatchObject({ value: 24, label: "Fortuna_Whole" });
    expect(DEFAULT_ASTRO_SETTINGS.hsys).toBe(1);
  });

  it("岁差制47种与Rust Swiss SIDM索引完全一致", () => {
    expect(ASTRO_SIDEREAL_AYANAMSA_KEYS).toHaveLength(47);
    expect(ASTRO_SIDEREAL_AYANAMSA_KEYS[0]).toBe("fagan_bradley");
    expect(ASTRO_SIDEREAL_AYANAMSA_KEYS[1]).toBe("lahiri");
    expect(ASTRO_SIDEREAL_AYANAMSA_KEYS).toContain("true_citra");
    expect(ASTRO_SIDEREAL_AYANAMSA_KEYS).toContain("krishnamurti_vp291");
    expect(DEFAULT_ASTRO_SETTINGS.siderealAyanamsa).toBe("lahiri");
  });

  it("实际操作house制24号可触发真实重排，不仅改UI标签", () => {
    const onRecalculate = vi.fn(), onUpdateSettings = vi.fn();
    render(<AstroSettingsSidebar chartData={SAMPLE_CHART} settings={DEFAULT_ASTRO_SETTINGS} onRecalculate={onRecalculate} onUpdateSettings={onUpdateSettings} />);
    openSelect("分宫制 (House System)");
    expect(screen.getAllByRole("option")).toHaveLength(25);
    chooseOpenOption("Fortuna_Whole");
    expect(onUpdateSettings).toHaveBeenCalledWith(expect.objectContaining({ hsys: 24 }));
    expect(onRecalculate).toHaveBeenCalledWith(expect.objectContaining({ hsys: 24, zodiacal: 0, siderealAyanamsa: "lahiri" }));
  });

  it("自定义岁差缺参数时阻止原生重排，补齐 JD/度数后逐字段传入根参数与 options", () => {
    const onRecalculate = vi.fn(), onUpdateSettings = vi.fn();
    const settings = { ...DEFAULT_ASTRO_SETTINGS, zodiacal: 1, siderealAyanamsa: "user" };
    const view = render(<AstroSettingsSidebar chartData={SAMPLE_CHART} settings={settings} onRecalculate={onRecalculate} onUpdateSettings={onUpdateSettings} />);
    fireEvent.click(screen.getByRole("button", { name: /重算盘面/ }));
    expect(screen.getByRole("alert").textContent).toMatch(/参考历元/);
    expect(onRecalculate).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("自定义岁差参考历元"), { target: { value: "2451545" } });
    fireEvent.change(screen.getByLabelText("自定义岁差基准角度"), { target: { value: "24.5" } });
    view.rerender(<AstroSettingsSidebar chartData={SAMPLE_CHART} settings={{ ...settings, userAyanT0: 2451545, userAyanDeg: 24.5 }}
      onRecalculate={onRecalculate} onUpdateSettings={onUpdateSettings} />);
    fireEvent.click(screen.getByRole("button", { name: /重算盘面/ }));
    expect(onRecalculate).toHaveBeenLastCalledWith(expect.objectContaining({
      zodiacal: 1, siderealAyanamsa: "user", userAyanT0: 2451545, userAyanDeg: 24.5,
      options: expect.objectContaining({ userAyanT0: 2451545, userAyanDeg: 24.5 }),
    }));
  });

  it("已有原生本命的自定义历元与角度会恢复到占星设置，不丢失请求字段", () => {
    const onRecalculate = vi.fn();
    const source = { ...SAMPLE_CHART, params: { ...SAMPLE_CHART.params, zodiacal: 1, siderealAyanamsa: "user", userAyanT0: 2440000.5, userAyanDeg: 22.75 } };
    render(<AstroSettingsSidebar chartData={source} settings={{ ...DEFAULT_ASTRO_SETTINGS, zodiacal: 1, siderealAyanamsa: "user" }} onRecalculate={onRecalculate} />);
    expect((screen.getByLabelText("自定义岁差参考历元") as HTMLInputElement).value).toBe("2440000.5");
    expect((screen.getByLabelText("自定义岁差基准角度") as HTMLInputElement).value).toBe("22.75");
    fireEvent.click(screen.getByRole("button", { name: /重算盘面/ }));
    expect(onRecalculate).toHaveBeenCalledWith(expect.objectContaining({ siderealAyanamsa: "user", userAyanT0: 2440000.5, userAyanDeg: 22.75 }));
  });

  it("恒星黄道提供47 Swiss 制式+1个请求级用户自定义，不倒退为默认Lahiri", () => {
    const onRecalculate = vi.fn(), onUpdateSettings = vi.fn();
    render(<AstroSettingsSidebar chartData={SAMPLE_CHART} settings={{ ...DEFAULT_ASTRO_SETTINGS, zodiacal: 1, siderealAyanamsa: "true_citra" }}
      onRecalculate={onRecalculate} onUpdateSettings={onUpdateSettings} />);
    expect(screen.getByRole("combobox", { name: "恒星岁差制 (Ayanamsa)" })).toHaveTextContent("true citra");
    openSelect("恒星岁差制 (Ayanamsa)");
    expect(screen.getAllByRole("option")).toHaveLength(48);
    chooseOpenOption("krishnamurti vp291");
    expect(onUpdateSettings).toHaveBeenCalledWith(expect.objectContaining({ siderealAyanamsa: "krishnamurti_vp291" }));
    expect(onRecalculate).toHaveBeenCalledWith(expect.objectContaining({ siderealAyanamsa: "krishnamurti_vp291", zodiacal: 1 }));
  });
});

describe("命盘设置的时间与地点控件", () => {
  const chartData = { params: { ...BIRTH_1990, cityName: "测试城市" } };

  it("保留弹层草稿，阻止无效的数字快输，确认后重算", () => {
    const recalculate = vi.fn(), close = vi.fn();
    render(<AstroSettingsSidebar chartData={chartData as any} settings={{ ...DEFAULT_ASTRO_SETTINGS, realtime: false }}
      onRecalculate={recalculate} onCloseDrawer={close} isDrawerMode />);
    const clock = () => screen.getByRole("button", { name: "出生日期与时间" });
    fireEvent.doubleClick(clock());
    const input = screen.getByRole("textbox", { name: "出生快捷时间" });
    fireEvent.change(input, { target: { value: "20010229120000" } });
    expect(screen.getByRole("alert")).toHaveTextContent(/快捷时间无效/);
    expect(recalculate).not.toHaveBeenCalled();
    expect(close).not.toHaveBeenCalled();
    fireEvent.keyDown(input, { key: "Escape" });

    fireEvent.click(clock());
    const editor = within(screen.getByRole("dialog", { name: "出生时间编辑器" }));
    fireEvent.change(editor.getByRole("spinbutton", { name: "年份" }), { target: { value: "2000" } });
    fireEvent.blur(editor.getByRole("spinbutton", { name: "年份" }));
    chooseSelectOption("月份", "2月");
    chooseSelectOption("日期", "29");
    expect(clock()).toHaveTextContent("2000-02-29 12:00:00");
    expect(recalculate).not.toHaveBeenCalled();
    fireEvent.click(editor.getByRole("button", { name: "确定" }));
    expect(recalculate).toHaveBeenCalledOnce();
    expect(recalculate).toHaveBeenLastCalledWith(expect.objectContaining({ date: "2000-02-29", time: "12:00:00" }));
  });

  it("重算结果返回时保留之后编辑的时刻和时区，并在切换命盘时同步", () => {
    const recalculate = vi.fn();
    const view = render(<AstroSettingsSidebar chartData={chartData as any} settings={DEFAULT_ASTRO_SETTINGS} onRecalculate={recalculate} isDrawerMode />);
    const clock = screen.getByRole("button", { name: "出生日期与时间" });
    fireEvent.click(screen.getByRole("button", { name: "前进一个时间步长" }));
    fireEvent.click(clock);
    chooseSelectOption("时区", "-04:00");
    expect(recalculate).toHaveBeenLastCalledWith(expect.objectContaining({ date: "1990-01-01", time: "12:04:00", zone: "-04:00" }));
    const manual = { ...DEFAULT_ASTRO_SETTINGS, realtime: false };
    view.rerender(<AstroSettingsSidebar chartData={chartData as any} settings={manual} onRecalculate={recalculate} isDrawerMode />);
    chooseSelectOption("月份", "5月");
    chooseSelectOption("时区", "+09:00");
    view.rerender(<AstroSettingsSidebar chartData={{ ...chartData, params: { ...chartData.params, time: "12:04:00", zone: "-04:00" } } as any}
      settings={manual} onRecalculate={recalculate} isDrawerMode />);
    expect(clock).toHaveTextContent("1990-05-01 12:04:00");
    expect(screen.getByText("时区 +09:00")).toBeVisible();
    view.rerender(<AstroSettingsSidebar chartData={{ ...chartData, params: { ...chartData.params, date: "1988-03-04", time: "09:15:00" } } as any}
      settings={DEFAULT_ASTRO_SETTINGS} onRecalculate={recalculate} isDrawerMode />);
    expect(clock).toHaveTextContent("1988-03-04 09:15:00");
    expect(screen.getByText("时区 +08:00")).toBeVisible();
  });

  it("手机先显示设置摘要，展开后仍可修改并保留当前值", () => {
    function Settings() {
      const [settings, setSettings] = useState({ ...DEFAULT_ASTRO_SETTINGS, realtime: false });
      return <AstroSettingsSidebar chartData={chartData as any} settings={settings} onUpdateSettings={setSettings} onRecalculate={vi.fn()} isDrawerMode />;
    }
    render(<Settings />);
    const system = screen.getByRole("button", { name: /分制与界道/ });
    expect(system).toHaveAttribute("aria-expanded", "false");
    expect(system).toHaveTextContent(/回归黄道/);
    expect(system).toHaveTextContent(/Alcabitus/);
    expect(screen.queryByRole("combobox", { name: "分宫制 (House System)" })).toBeNull();
    expect(screen.getByRole("button", { name: /星盘样式/ })).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByRole("button", { name: /^显示/ })).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByRole("button", { name: /星曜勾选/ })).toHaveTextContent("19/19");
    fireEvent.click(system);
    expect(system).toHaveAttribute("aria-expanded", "true");
    chooseSelectOption("分宫制 (House System)", "Whole Sign");
    fireEvent.click(system);
    expect(system).toHaveAttribute("aria-expanded", "false");
    expect(system).toHaveTextContent("Whole Sign");
    fireEvent.click(system);
    expect(screen.getByRole("combobox", { name: "分宫制 (House System)" })).toHaveTextContent("Whole Sign");
    fireEvent.click(screen.getByRole("button", { name: /^显示/ }));
    const toggle = within(screen.getByRole("group", { name: "星盘显示快捷项" })).getByRole("button", { name: "显示星体" });
    expect(toggle).toHaveAttribute("data-size", "field");
    expect(toggle).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByRole("button", { name: "重算盘面并应用" })).toHaveAttribute("data-size", "field");
  });

  it("提供明确的名称，并保持步长、时间和地点操作", () => {
    const update = vi.fn(), recalculate = vi.fn();
    render(<AstroSettingsSidebar chartData={chartData as any} settings={DEFAULT_ASTRO_SETTINGS} onUpdateSettings={update} onRecalculate={recalculate} isDrawerMode />);
    const clock = screen.getByRole("button", { name: "出生日期与时间" });
    expect(clock).toHaveTextContent("1990-01-01 12:00:00");
    expect(screen.getByText("时区 +08:00")).toBeVisible();
    chooseSelectOption("时间步长", "一小时");
    expect(update).toHaveBeenCalledWith(expect.objectContaining({ stepSize: "1h" }));
    fireEvent.click(screen.getByRole("button", { name: "后退一个时间步长" }));
    expect(clock).toHaveTextContent("1990-01-01 11:56:00");
    fireEvent.click(screen.getByRole("button", { name: "前进一个时间步长" }));
    expect(clock).toHaveTextContent("1990-01-01 12:00:00");
    fireEvent.click(screen.getByRole("button", { name: "选择地点" }));
    const picker = within(screen.getByRole("dialog", { name: "经纬度查找" }));
    expect(picker.getByLabelText("手输经度")).toHaveValue("120");
    expect(picker.getByLabelText("手输纬度")).toHaveValue("30");
    fireEvent.change(picker.getByLabelText("手输经度"), { target: { value: "121.5" } });
    fireEvent.change(picker.getByLabelText("手输纬度"), { target: { value: "31.2" } });
    fireEvent.click(picker.getByRole("button", { name: "应用" }));
    fireEvent.click(picker.getByRole("button", { name: "确定" }));
    expect(recalculate).toHaveBeenLastCalledWith(expect.objectContaining({ longitude: 121.5, latitude: 31.2 }));
    expect(screen.queryByRole("dialog", { name: "经纬度查找" })).toBeNull();
  });

  it("城市选择保持暂存，取消不改当前地点，确认一次提交坐标和时区", () => {
    const recalculate = vi.fn();
    render(<AstroSettingsSidebar chartData={chartData as any} settings={DEFAULT_ASTRO_SETTINGS} onRecalculate={recalculate} />);
    const choose = () => {
      fireEvent.click(screen.getByRole("button", { name: "选择地点" }));
      const picker = within(screen.getByRole("dialog", { name: "经纬度查找" }));
      fireEvent.click(picker.getByRole("option", { name: /^东京/ }));
      return picker;
    };
    const first = choose();
    expect(recalculate).not.toHaveBeenCalled();
    fireEvent.click(first.getByRole("button", { name: "取消" }));
    expect(screen.getByRole("button", { name: "选择地点" })).toHaveTextContent("测试城市");
    expect(recalculate).not.toHaveBeenCalled();
    fireEvent.click(choose().getByRole("button", { name: "确定" }));
    expect(recalculate).toHaveBeenCalledTimes(1);
    expect(recalculate).toHaveBeenCalledWith(expect.objectContaining({
      cityName: "东京", latitude: 35.6762, longitude: 139.6503, zone: "+09:00", date: "1990-01-01", time: "12:00:00",
    }));
    expect(screen.getByRole("button", { name: "选择地点" })).toHaveTextContent("东京");
  });

  it("手动排盘在地点确认后保留时间草稿，并按该日期推算海外夏令时", () => {
    const recalculate = vi.fn();
    render(<AstroSettingsSidebar chartData={chartData as any} settings={{ ...DEFAULT_ASTRO_SETTINGS, realtime: false }} onRecalculate={recalculate} />);
    const clock = screen.getByRole("button", { name: "出生日期与时间" });
    fireEvent.click(clock);
    chooseSelectOption("月份", "7月");
    fireEvent.keyDown(screen.getByRole("combobox", { name: "月份" }), { key: "Escape" });
    fireEvent.click(screen.getByRole("button", { name: "选择地点" }));
    const picker = within(screen.getByRole("dialog", { name: "经纬度查找" }));
    fireEvent.click(picker.getByRole("option", { name: /^纽约/ }));
    fireEvent.click(picker.getByRole("button", { name: "确定" }));
    expect(recalculate).not.toHaveBeenCalled();
    expect(clock).toHaveTextContent("1990-07-01 12:00:00");
    expect(screen.getByText("时区 -04:00")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "确定" }));
    expect(recalculate).toHaveBeenCalledTimes(1);
    expect(recalculate).toHaveBeenCalledWith(expect.objectContaining({
      cityName: "纽约", latitude: 40.7128, longitude: -74.006, zone: "-04:00", date: "1990-07-01", time: "12:00:00",
    }));
  });
});

describe("占星流派预设表与下拉联动", () => {
  describe("流派预设表（原版 schoolPresets.js 逐字移植）", () => {
    it("六档 + 自定，首项 Brennan、末项自定", () => {
      expect(SCHOOL_PRESET_OPTIONS.map((o) => o.label)).toEqual(["Brennan", "Valens", "Ptolemy", "Dykes", "Houlding", "Zoller", "自定"]);
      expect(SCHOOL_PRESET_OPTIONS[0].value).toBe("brennan");
      expect(SCHOOL_PRESET_OPTIONS[SCHOOL_PRESET_OPTIONS.length - 1].value).toBe("custom");
      expect(SCHOOL_PRESET_DEFAULT).toBe("brennan");
    });

    it("各档八维取值与原版全等（锚定零回归）", () => {
      expect(SCHOOL_PRESETS.brennan).toMatchObject({
        zodiac: "tropical", hsys: 1, termsVariant: 0, tripSystem: "Dorothean",
        lotReversal: 1, sectBuffer: "geo", aspectModel: "whole", lotsDocReverse: 0,
      });
      expect(SCHOOL_PRESETS.valens.hsys).toBe(0);
      expect(SCHOOL_PRESETS.dykes).toMatchObject({ hsys: 0, aspectModel: "degree" });
      expect(SCHOOL_PRESETS.ptolemy).toMatchObject({
        hsys: 9, termsVariant: 1, tripSystem: "Ptolemaic", lotReversal: 0, sectBuffer: "ptolemy5", aspectModel: "degree", lotsDocReverse: 1,
      });
      expect(SCHOOL_PRESETS.houlding).toMatchObject({ hsys: 2, termsVariant: 1, aspectModel: "degree" });
      expect(SCHOOL_PRESETS.zoller).toMatchObject({ hsys: 1, aspectModel: "degree" });
    });

    it("presetOf：缺省维度补默认 → brennan；未知档 → brennan；aspectModel 区分 brennan/zoller", () => {
      expect(presetOf({ zodiac: "tropical", hsys: 1 })).toBe("brennan");
      expect(presetOf({ zodiac: "tropical", hsys: 1, aspectModel: "degree" })).toBe("zoller");
      expect(presetOf({ zodiac: "tropical", hsys: 0, aspectModel: "degree" })).toBe("dykes");
      expect(normalizeSchoolPreset("unknown")).toBe("brennan");
      expect(normalizeSchoolPreset(undefined)).toBe("brennan");
      expect(normalizeSchoolPreset(SCHOOL_PRESET_CUSTOM)).toBe(SCHOOL_PRESET_CUSTOM);
    });

    it("currentSchoolPreset：默认设置 → brennan；手动改宫制 → 自定", () => {
      expect(currentSchoolPreset(DEFAULT_ASTRO_SETTINGS)).toBe("brennan");
      expect(currentSchoolPreset({ ...DEFAULT_ASTRO_SETTINGS, hsys: 3 })).toBe(SCHOOL_PRESET_CUSTOM);
    });

    it("实际逐星容许度决定相位口径：默认、完整 moiety 或自定义", () => {
      const base = { hsys: 1, zodiacal: 0 };
      expect(currentSchoolPreset({ ...base, orbs: {} })).toBe("brennan");
      expect(currentSchoolPreset({ ...base, orbs: { Sun: 15, Venus: 8 } })).toBe("brennan");
      expect(currentSchoolPreset({ ...base, aspectModel: "whole", orbs: { Venus: 7 } })).toBe("zoller");
      expect(currentSchoolPreset({ ...base, orbs: { Venus: 6 } })).toBe("custom");
      expect(currentSchoolPreset({ ...base, orbs: { Venus: 7, Sun: 16 } })).toBe("custom");
    });
  });

  describe("流派预设下拉 · 同位渲染与选档落地", () => {
    it("下拉在「分制与界道」内、界道取值之前渲染，默认回显 Brennan", async () => {
      render(<AstroSettingsSidebar chartData={SAMPLE_CHART} settings={DEFAULT_ASTRO_SETTINGS} />);
      const select = screen.getByRole("combobox", { name: "流派预设" });
      expect(select).toHaveTextContent("Brennan");
      fireEvent.click(select);
      await screen.findByRole("option", { name: "Brennan" });
      expect(screen.getAllByRole("option")).toHaveLength(7);
    });

    it("选「Ptolemy」一次性写入八维并触发原生重算", async () => {
      const onRecalculate = vi.fn(), onUpdateSettings = vi.fn();
      render(<AstroSettingsSidebar chartData={SAMPLE_CHART} settings={DEFAULT_ASTRO_SETTINGS} onRecalculate={onRecalculate} onUpdateSettings={onUpdateSettings} />);
      fireEvent.click(screen.getByRole("combobox", { name: "流派预设" }));
      const ptolemy = await screen.findByRole("option", { name: "Ptolemy" });
      fireEvent.pointerDown(ptolemy, { pointerType: "mouse" });
      fireEvent.click(ptolemy);
      expect(onUpdateSettings).toHaveBeenCalledWith(expect.objectContaining({
        schoolPreset: "ptolemy", zodiacal: 0, hsys: 9, termsVariant: 1, triplicity: "Ptolemaic",
        lotReversal: 0, sectBuffer: "ptolemy5", lotsDocReverse: 1, aspectModel: "degree",
      }));
      expect(onRecalculate).toHaveBeenCalledWith(expect.objectContaining({
        hsys: 9, zodiacal: 0, termsVariant: 1, triplicity: "Ptolemaic", lotReversal: 0, sectBuffer: "ptolemy5", lotsDocReverse: 1,
      }));
    });

    it("选「自定」不做动作（派生显示态，无对应取值）", async () => {
      const onUpdateSettings = vi.fn();
      render(<AstroSettingsSidebar chartData={SAMPLE_CHART} settings={DEFAULT_ASTRO_SETTINGS} onUpdateSettings={onUpdateSettings} />);
      const select = screen.getByRole("combobox", { name: "流派预设" });
      expect(select).toHaveTextContent("Brennan");
      fireEvent.click(select);
      const custom = await screen.findByRole("option", { name: "自定" });
      fireEvent.pointerDown(custom, { pointerType: "mouse" });
      fireEvent.click(custom);
      expect(onUpdateSettings).not.toHaveBeenCalled();
    });

    it("手动改宫制后回显「自定」（与预设档偏离）", () => {
      render(<AstroSettingsSidebar chartData={SAMPLE_CHART} settings={{ ...DEFAULT_ASTRO_SETTINGS, hsys: 2 }} />);
      expect(screen.getByRole("combobox", { name: "流派预设" })).toHaveTextContent("自定");
    });

    it("非实时模式下选档仅写入设置、不重算", async () => {
      const onRecalculate = vi.fn(), onUpdateSettings = vi.fn();
      render(<AstroSettingsSidebar chartData={SAMPLE_CHART} settings={{ ...DEFAULT_ASTRO_SETTINGS, realtime: false }}
        onRecalculate={onRecalculate} onUpdateSettings={onUpdateSettings} />);
      fireEvent.click(screen.getByRole("combobox", { name: "流派预设" }));
      const valens = await screen.findByRole("option", { name: "Valens" });
      fireEvent.pointerDown(valens, { pointerType: "mouse" });
      fireEvent.click(valens);
      expect(onUpdateSettings).toHaveBeenCalledWith(expect.objectContaining({ schoolPreset: "valens" }));
      expect(onRecalculate).not.toHaveBeenCalled();
    });
  });
});

describe("星盘默认分宫制 (Alcabitius) 与命盘设置独立滚动 & 移动端抽屉弹窗测试套件", () => {
  const mockAstroChart: any = {
    coreVersion: "1.0.0", calculatedAt: "2024-06-15T12:00:00Z", kind: "astrology", name: "测试星盘-阿尔卡比特制",
    params: { date: "2024-06-15", time: "12:00:00", cityName: "北京", latitude: 39.9, longitude: 116.4, zone: "+08:00", hsys: 1 },
    result: {
      aspects: { normalAsp: { Sun: { Exact: [{ id: "Moon", asp: 90 }] } } },
      chart: {
        isDiurnal: true,
        houses: Array.from({ length: 12 }, (_, i) => ({ id: `House${i + 1}`, house: i + 1, lon: i * 30 + 15, sign: "Aries" })),
        objects: [
          { id: "Sun", name: "Sun", lon: 84.5, signlon: 24.5, house: 3 },
          { id: "Moon", name: "Moon", lon: 175.2, signlon: 25.2, house: 6 },
          { id: "Asc", name: "Asc", lon: 15.0, signlon: 15.0, house: 1 },
          { id: "MC", name: "MC", lon: 105.0, signlon: 15.0, house: 10 },
        ],
      },
    },
  };

  describe("1. 默认分宫制规范为 Alcabitius (hsys: 1)", () => {
    it("DEFAULT_ASTRO_SETTINGS 中 hsys 默认为 1 (Alcabitius)", () => {
      expect(DEFAULT_ASTRO_SETTINGS.hsys).toBe(1);
    });

    it("AstroInfoDeck formatHouseSystemName 将 1 映射为 Alcabitus", () => {
      expect(formatHouseSystemName(1)).toBe("Alcabitus");
      expect(formatHouseSystemName(undefined)).toBe("Alcabitus");
    });

    it("AstroSettingsSidebar 渲染时分宫制下拉框默认选中 Alcabitius", () => {
      render(<AstroSettingsSidebar chartData={mockAstroChart} settings={DEFAULT_ASTRO_SETTINGS} />);
      expect(screen.getByRole("combobox", { name: "分宫制 (House System)" })).toHaveTextContent(/Alcabitius/i);
    });
  });

  describe("2. PC 端命盘设置侧边栏结构与防挤压配置", () => {
    it("侧边栏完整渲染四大功能折叠区与重算触发器", () => {
      const handleRecalc = vi.fn();
      render(<AstroSettingsSidebar chartData={mockAstroChart} settings={DEFAULT_ASTRO_SETTINGS} onRecalculate={handleRecalc} />);
      for (const label of ["分制与界道", "星盘样式", "显示", "时间", "地点"]) expect(screen.getByText(label)).toBeTruthy();
      expect(screen.getByText(/星曜勾选/)).toBeTruthy();
      const recalcBtn = screen.getByRole("button", { name: /重算盘面/i });
      expect(recalcBtn).toBeTruthy();
      fireEvent.click(recalcBtn);
      expect(handleRecalc).toHaveBeenCalledTimes(1);
    });

    it("支持实时切换参数并触发 updateSetting 回调", () => {
      const handleUpdateSettings = vi.fn();
      render(<AstroSettingsSidebar chartData={mockAstroChart} settings={DEFAULT_ASTRO_SETTINGS} onUpdateSettings={handleUpdateSettings} />);
      chooseSelectOption("分宫制 (House System)", "Whole Sign");
      expect(handleUpdateSettings).toHaveBeenCalledWith(expect.objectContaining({ hsys: 0 }));
    });
  });

  describe("3. 移动端抽屉弹窗 (Bottom Sheet Modal Drawer) 交互模式", () => {
    it("当 isDrawerMode=true 时侧边栏包含专属类名及完成/应用按钮", () => {
      const handleCloseDrawer = vi.fn(), handleRecalc = vi.fn();
      const { container } = render(<AstroSettingsSidebar chartData={mockAstroChart} settings={DEFAULT_ASTRO_SETTINGS}
        isDrawerMode onCloseDrawer={handleCloseDrawer} onRecalculate={handleRecalc} />);
      expect(container.querySelector(".pc-astro-settings-sidebar")?.classList.contains("is-drawer-mode")).toBe(true);
      const drawerApplyBtn = screen.getByRole("button", { name: /重算盘面并应用/i });
      const doneBtn = screen.getByRole("button", { name: "完成" });
      expect(drawerApplyBtn).toBeTruthy();
      expect(doneBtn).toBeTruthy();
      fireEvent.click(doneBtn);
      expect(handleCloseDrawer).toHaveBeenCalledTimes(1);
      fireEvent.click(drawerApplyBtn);
      expect(handleRecalc).toHaveBeenCalled();
      expect(handleCloseDrawer).toHaveBeenCalledTimes(2);
    });

    it("ResultPanel 在星盘模式下展示移动端设置入口并可通过抽屉控制命盘参数", async () => {
      await renderWorkspace(<ResultPanel chart={mockAstroChart} onRecalculate={vi.fn()} onSave={vi.fn()} />);
      const drawerTriggerBtns = screen.getAllByRole("button", { name: /命盘参数/i });
      expect(drawerTriggerBtns.length).toBeGreaterThanOrEqual(1);
      expect(screen.queryByRole("dialog", { name: "命盘参数设置抽屉" })).toBeNull();
      fireEvent.click(drawerTriggerBtns[0]);
      const drawerDialog = screen.getByRole("dialog", { name: "命盘参数设置抽屉" });
      expect(drawerDialog).toBeTruthy();
      expect(within(drawerDialog).getByRole("heading", { name: "命盘参数设置" })).toBeTruthy();
      fireEvent.click(screen.getByRole("button", { name: "关闭抽屉" }));
      expect(screen.queryByRole("dialog", { name: "命盘参数设置抽屉" })).toBeNull();
    });

    it("单盘设置显示与实际排盘一致的黄道、岁差制和宫制", async () => {
      await renderWorkspace(<ResultPanel chart={{ ...mockAstroChart, params: { ...mockAstroChart.params, hsys: 0, zodiacal: 1, siderealAyanamsa: "fagan_bradley" } }} onSave={vi.fn()} />);
      fireEvent.click(screen.getByRole("button", { name: "命盘参数" }));
      expect(screen.getByRole("combobox", { name: "黄道系统" })).toHaveTextContent(/恒星/);
      expect(screen.getByRole("combobox", { name: "恒星岁差制 (Ayanamsa)" })).toHaveTextContent("fagan bradley");
      expect(screen.getByRole("combobox", { name: "分宫制 (House System)" })).toHaveTextContent("Whole Sign");
    });

    it("盘面入口和侧栏共用星盘设置，显示选项立即改变盘面", async () => {
      const onRecalculate = vi.fn();
      const { container } = await renderWorkspace(<ResultPanel chart={mockAstroChart} onSave={vi.fn()} onRecalculate={onRecalculate} />);
      fireEvent.click(screen.getByRole("button", { name: "星盘设置" }));
      const dialog = () => screen.getByRole("dialog", { name: "星盘设置" });
      const sections = within(dialog()).getByRole("group", { name: "星盘设置分区" });
      expect(within(sections).getByRole("button", { name: "样式" })).toHaveAttribute("aria-pressed", "true");
      const aspectTab = within(sections).getByRole("button", { name: "相位" });
      fireEvent.click(aspectTab);
      expect(aspectTab).toHaveAttribute("aria-pressed", "true");
      expect(within(dialog()).getByRole("heading", { name: "相位类型" })).toBeVisible();
      fireEvent.click(within(sections).getByRole("button", { name: "样式" }));
      expect(container.querySelector('[data-degree-tick="outer"]')).toBeNull();
      fireEvent.click(within(dialog()).getByRole("checkbox", { name: "外刻度线" }));
      expect(container.querySelector('[data-degree-tick="outer"]')).toBeInTheDocument();
      fireEvent.click(within(dialog()).getByRole("button", { name: "关闭抽屉" }));
      fireEvent.click(screen.getByRole("button", { name: "命盘参数" }));
      fireEvent.click(screen.getByRole("button", { name: "显示与样式" }));
      expect(within(dialog()).getByRole("checkbox", { name: "外刻度线" })).toBeChecked();
      expect(onRecalculate).not.toHaveBeenCalled();
    });

    it("允许清空相位选择，只过滤实际盘面的相位线", async () => {
      localStorage.setItem("aspects", JSON.stringify(["Asp90"]));
      const onRecalculate = vi.fn();
      const { container } = await renderWorkspace(<ResultPanel chart={mockAstroChart} onSave={vi.fn()} onRecalculate={onRecalculate} />);
      const aspect = () => container.querySelector('[data-single-aspect="Sun:Moon:90"]');
      expect(aspect()).toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: "相位设置" }));
      const dialog = screen.getByRole("dialog", { name: "相位设置" });
      const square = within(dialog).getByRole("checkbox", { name: /90/ });
      const aspectSwitch = within(dialog).getByRole("switch", { name: "相位线" });
      fireEvent.click(aspectSwitch);
      expect(aspect()).toBeNull();
      expect(square).toBeChecked();
      expect(within(dialog).getByText("1 / 6 已选")).toBeInTheDocument();
      fireEvent.click(aspectSwitch);
      expect(aspect()).toBeInTheDocument();
      fireEvent.click(square);
      expect(square).not.toBeChecked();
      expect(within(dialog).getByText("0 / 6 已选")).toBeInTheDocument();
      expect(localStorage.getItem("aspects")).toBe("[]");
      expect(aspect()).toBeNull();
      fireEvent.click(square);
      expect(aspect()).toBeInTheDocument();
      expect(onRecalculate).not.toHaveBeenCalled();
    });

    it("侧栏将相位类型和容许度放在盘面显示开关下，类型选择与盘面共用", async () => {
      localStorage.setItem("aspects", JSON.stringify(["Asp90"]));
      const onRecalculate = vi.fn();
      const { container } = await renderWorkspace(<ResultPanel chart={mockAstroChart} onSave={vi.fn()} onRecalculate={onRecalculate} />);
      fireEvent.click(screen.getByRole("button", { name: "命盘参数" }));
      const display = within(within(screen.getByRole("region", { name: "命盘参数设置" })).getByRole("group", { name: "盘面显示设置" }));
      const trigger = display.getByRole("button", { name: "相位类型" });
      expect(trigger).toHaveAttribute("aria-haspopup", "dialog");
      expect(display.getByRole("button", { name: "容许度设置" })).toBeEnabled();
      expect(display.getByRole("checkbox", { name: "相位线" })).toBeChecked();
      fireEvent.click(trigger);
      const square = within(screen.getByRole("dialog", { name: "相位设置" })).getByRole("checkbox", { name: /90/ });
      expect(square).toBeChecked();
      fireEvent.click(square);
      expect(container.querySelector('[data-single-aspect="Sun:Moon:90"]')).toBeNull();
      expect(onRecalculate).not.toHaveBeenCalled();
    });

    it("古典计算保留原出生资料与并行修改，并能恢复平交点默认档", async () => {
      const onRecalculate = vi.fn();
      const chart = { ...mockAstroChart, params: { ...mockAstroChart.params, options: { westNodeType: "mean", sectBuffer: "ptolemy5" } } };
      await renderWorkspace(<ResultPanel chart={chart} onSave={vi.fn()} onRecalculate={onRecalculate} />);
      fireEvent.click(screen.getByRole("button", { name: "星盘设置" }));
      const options = within(screen.getByRole("dialog", { name: "星盘设置" }));
      fireEvent.click(options.getByRole("button", { name: "古典" }));
      fireEvent.click(options.getByRole("radio", { name: "真交点" }));
      expect(onRecalculate).toHaveBeenLastCalledWith(expect.objectContaining({
        date: chart.params.date, time: chart.params.time, latitude: chart.params.latitude,
        westNodeType: "true", options: expect.objectContaining({ westNodeType: "true", sectBuffer: "ptolemy5" }),
      }));
      fireEvent.click(options.getByRole("checkbox", { name: /月亮站心视差修正/ }));
      fireEvent.click(options.getByRole("radio", { name: "平交点" }));
      expect(onRecalculate).toHaveBeenLastCalledWith(expect.objectContaining({
        westNodeType: "mean", topocentricMoon: 1, options: expect.objectContaining({ westNodeType: "mean", topocentricMoon: 1 }),
      }));
      expect(onRecalculate).toHaveBeenCalledTimes(3);
    });
  });
});
