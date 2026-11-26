import React from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AstroSettingsSidebar, DEFAULT_ASTRO_SETTINGS } from "../src/renderers/AstroSettingsSidebar";

const params = { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120,
  hsys: 1, zodiacal: 0, orbs: { Sun: 11 }, orbScale: 1.2, options: { orbs: { Sun: 11 }, orbScale: 1.2 } };
const chart = { kind: "astrology", params };
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe("逐星相位容许度", () => {
  it("编辑和套用古典表只是草稿，应用后重算保留时地并传递修改值", () => {
    const onRecalculate = vi.fn(), onUpdateSettings = vi.fn();
    render(<AstroSettingsSidebar chartData={chart} settings={{ ...DEFAULT_ASTRO_SETTINGS, orbs: params.orbs, orbScale: 1.2 }}
      onRecalculate={onRecalculate} onUpdateSettings={onUpdateSettings} />);
    fireEvent.click(screen.getByRole("button", { name: "容许度设置" }));
    const dialog = within(screen.getByRole("dialog", { name: "相位容许度" }));
    expect(dialog.getByRole("spinbutton", { name: "太阳容许度" })).toHaveValue(11);
    fireEvent.click(dialog.getByRole("button", { name: "套用 moiety 表" }));
    expect(dialog.getByRole("spinbutton", { name: "金星容许度" })).toHaveValue(7);
    fireEvent.change(dialog.getByRole("spinbutton", { name: "太阳容许度" }), { target: { value: "10" } });
    fireEvent.change(dialog.getByRole("spinbutton", { name: "整体缩放" }), { target: { value: "1.5" } });
    expect(onRecalculate).not.toHaveBeenCalled();
    expect(onUpdateSettings).not.toHaveBeenCalled();
    fireEvent.click(dialog.getByRole("button", { name: "应用并排盘" }));
    expect(onRecalculate).toHaveBeenCalledTimes(1);
    expect(onRecalculate.mock.lastCall?.[0]).toMatchObject({ date: params.date, time: params.time,
      latitude: 30, longitude: 120, zone: "+08:00", orbs: { Sun: 10, Venus: 7 }, orbScale: 1.5,
      options: { orbs: { Sun: 10, Venus: 7 }, orbScale: 1.5 } });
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
    expect(onRecalculate.mock.lastCall?.[0]).toMatchObject({ orbs: null, orbScale: null,
      options: { orbs: null, orbScale: null } });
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
