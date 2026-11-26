import { fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { AstroSettingsSidebar, DEFAULT_ASTRO_SETTINGS } from "../src/renderers/AstroSettingsSidebar";
import { chooseSelectOption } from "./helpers/select";

const chartData = {
  params: { date: "1990-01-01", time: "12:00:00", cityName: "测试城市", latitude: 30, longitude: 120, zone: "+08:00" },
};

describe("命盘设置的时间与地点控件", () => {
  it("保留弹层草稿，阻止无效的数字快输，确认后重算", () => {
    const recalculate = vi.fn();
    const close = vi.fn();
    render(<AstroSettingsSidebar chartData={chartData as any}
      settings={{ ...DEFAULT_ASTRO_SETTINGS, realtime: false }} onRecalculate={recalculate}
      onCloseDrawer={close} isDrawerMode />);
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
    const view = render(<AstroSettingsSidebar chartData={chartData as any}
      settings={DEFAULT_ASTRO_SETTINGS} onRecalculate={recalculate} isDrawerMode />);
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
      return <AstroSettingsSidebar chartData={chartData as any} settings={settings}
        onUpdateSettings={setSettings} onRecalculate={vi.fn()} isDrawerMode />;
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
    const quick = within(screen.getByRole("group", { name: "星盘显示快捷项" }));
    const toggle = quick.getByRole("button", { name: "显示星体" });
    expect(toggle).toHaveAttribute("data-size", "field");
    expect(toggle).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByRole("button", { name: "重算盘面并应用" })).toHaveAttribute("data-size", "field");
  });

  it("提供明确的名称，并保持步长、时间和地点操作", () => {
    const update = vi.fn();
    const recalculate = vi.fn();
    render(<AstroSettingsSidebar chartData={chartData as any} settings={DEFAULT_ASTRO_SETTINGS}
      onUpdateSettings={update} onRecalculate={recalculate} isDrawerMode />);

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
      cityName: "东京", latitude: 35.6762, longitude: 139.6503, zone: "+09:00",
      date: "1990-01-01", time: "12:00:00",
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
      cityName: "纽约", latitude: 40.7128, longitude: -74.006, zone: "-04:00",
      date: "1990-07-01", time: "12:00:00",
    }));
  });
});
