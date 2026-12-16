import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { VedicStudio } from "../src/renderers/vedic/VedicStudio";
import { VedicSettingsSidebar } from "../src/renderers/vedic/VedicSettingsSidebar";
import moduleResults from "./fixtures/module-results.json";
import { chooseSelectOption } from "./helpers/select";
import { TechniqueQuickFunctionsProvider } from "../src/components/workbench/TechniqueQuickFunctions";

beforeEach(() => { localStorage.clear(); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); localStorage.clear(); });
const chart = { kind: "india", params: { date: "2003-11-28", time: "16:30:25", indiaChartStyle: "south" } };
async function closeWithEscape() { fireEvent.keyDown(document.activeElement!, { key: "Escape" }); }

describe("印度占星玻璃窗口", () => {
  it("手机参数抽屉支持焦点恢复，并保留南北印切换", async () => {
    vi.stubGlobal("matchMedia", (query: string) => ({ media: query, matches: query === "(max-width: 767px)", addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    render(<VedicStudio chart={chart} result={(moduleResults as any).india} />);
    const trigger = screen.getByRole("button", { name: "参数" });
    trigger.focus();
    fireEvent.click(trigger);
    let dialog = await screen.findByRole("dialog", { name: "印占设置" });
    await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));
    await closeWithEscape();
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "印占设置" })).not.toBeInTheDocument());
    expect(trigger).toHaveFocus();

    fireEvent.click(trigger);
    dialog = await screen.findByRole("dialog", { name: "印占设置" });
    fireEvent.click(within(dialog).getByRole("radio", { name: "北印" }));
    await closeWithEscape();
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "印占设置" })).not.toBeInTheDocument());
    fireEvent.click(trigger);
    dialog = await screen.findByRole("dialog", { name: "印占设置" });
    expect(within(dialog).getByRole("radio", { name: "北印" })).toHaveAttribute("aria-checked", "true");
    await closeWithEscape();
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "印占设置" })).not.toBeInTheDocument());
  });

  it("印度占星仅有 AI 快捷项时收起整条快捷栏", () => {
    render(<TechniqueQuickFunctionsProvider kind="india" onOpenAi={vi.fn()}><VedicStudio chart={chart} result={(moduleResults as any).india} /></TechniqueQuickFunctionsProvider>);
    expect(screen.queryByRole("group", { name: "印度占星快捷功能" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "AI助手" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "快捷功能 ★" })).toBeNull();
  });

  it("地点窗口可键盘进入，确认选择后回传地点并恢复焦点", async () => {
    const changed = vi.fn();
    render(<VedicSettingsSidebar fields={{ date: "2020-07-01", time: "12:34:56", zone: "+08:00", cityName: "测试城", longitude: 120, latitude: 30 }} onFieldsChange={changed} />);
    const trigger = screen.getByRole("button", { name: "修改地理位置" });
    trigger.focus();
    fireEvent.click(trigger);
    const dialog = await screen.findByRole("dialog", { name: "经纬度查找" });
    await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));
    fireEvent.click(within(dialog).getByRole("option", { name: /北京中国/ }));
    expect(changed).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "确定" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "经纬度查找" })).not.toBeInTheDocument());
    expect(changed).toHaveBeenCalledWith({ cityName: "北京", longitude: 116.4074, latitude: 39.9042, zone: "+08:00" });
    expect(trigger).toHaveFocus();
  });
});

it("印度生产工作区暂存时间编辑，确认后才重算", async () => {
  const recalculate = vi.fn();
  render(<VedicStudio chart={{ ...chart, params: { ...chart.params, zone: "+08:00" } }} result={(moduleResults as any).india} onRecalculate={recalculate} />);
  fireEvent.click(screen.getByRole("button", { name: "印占参数设置" }));
  await screen.findByRole("dialog", { name: "印占设置" });
  fireEvent.click(screen.getByRole("button", { name: "时间" }));
  chooseSelectOption("月份", "2月");
  chooseSelectOption("时区", "-05:00");
  expect(recalculate).not.toHaveBeenCalled();
  fireEvent.keyDown(screen.getByRole("dialog", { name: "印占时间编辑器" }), { key: "Escape" });
  fireEvent.click(screen.getByRole("button", { name: "确定" }));
  expect(recalculate).toHaveBeenCalledTimes(1);
  expect(recalculate).toHaveBeenCalledWith(expect.objectContaining({ date: "2003-02-28", time: "16:30:25", zone: "-05:00" }));
});
