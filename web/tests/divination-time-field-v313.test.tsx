import React, { useState } from "react";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DivinationTimeField, type DivinationMoment } from "../src/renderers/horary/DivinationTimeField";
import { TimePlaceControls } from "../src/components/time/TimePlaceControls";
import { chooseSelectOption } from "./helpers/select";

afterEach(cleanup);

function Harness({ changed, initial = { date: "2026-11-03", time: "21:23:43", zone: "+08:00" } }: { changed: (value: DivinationMoment) => void; initial?: DivinationMoment }) {
  const [moment, setMoment] = useState<DivinationMoment>(initial);
  return <DivinationTimeField label="卜卦" value={moment} onCommit={next => { changed(next); setMoment(next); }} />;
}

function chooseWithMouse(name: string) {
  const option = screen.getByRole("option", { name });
  fireEvent.pointerDown(option, { pointerType: "mouse", button: 0 });
  fireEvent.mouseDown(option, { button: 0 });
  fireEvent.pointerUp(option, { pointerType: "mouse", button: 0 });
  fireEvent.mouseUp(option, { button: 0 });
  fireEvent.click(option, { button: 0 });
}

describe("占断时间栏", () => {
  it("独立时区可在弹层编辑，区分草稿、确认、步进与快输", () => {
    const changed = vi.fn();
    function Controls() {
      const [value, setValue] = useState({ date: "2026-11-03", time: "21:23:43", zone: "+08:00", cityName: "测试地点" });
      return <TimePlaceControls label="流年" value={value} showLocation={false}
        onChange={(next, action) => { setValue(next); changed(next, action); }} />;
    }
    render(<Controls />);
    expect(screen.queryByRole("button", { name: "流年选择地点" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "流年时间" }));
    const editor = screen.getByRole("dialog", { name: "流年时间编辑器" });
    chooseSelectOption("时区", "-05:00");
    expect(changed).toHaveBeenLastCalledWith(expect.objectContaining({ time: "21:23:43", zone: "-05:00" }), "edit");
    fireEvent.click(within(editor).getByRole("button", { name: "确定" }));
    expect(changed).toHaveBeenLastCalledWith(expect.objectContaining({ zone: "-05:00" }), "confirm");
    fireEvent.keyDown(editor, { key: "Escape" });
    fireEvent.click(screen.getByRole("button", { name: "流年时间向后" }));
    expect(changed).toHaveBeenLastCalledWith(expect.objectContaining({ time: "21:27:43" }), "step");
    fireEvent.doubleClick(screen.getByRole("button", { name: "流年时间" }));
    fireEvent.change(screen.getByLabelText("流年快捷时间"), { target: { value: "20241103010203" } });
    expect(changed).toHaveBeenLastCalledWith(expect.objectContaining({ date: "2024-11-03", time: "01:02:03", zone: "-05:00" }), "quick");
  });

  it("地点取消时保留退出画面，快速重开不会继承未确认坐标", async () => {
    const changed = vi.fn();
    const value = { date: "2026-11-03", time: "21:23:43", zone: "+08:00", cityName: "" };
    render(<TimePlaceControls label="卜卦" value={value} onChange={changed} />);
    const opener = screen.getByRole("button", { name: "卜卦选择地点" });
    opener.focus(); fireEvent.click(opener);
    const dialog = screen.getByRole("dialog", { name: "经纬度查找" });
    expect(within(dialog).getByText("尚未选择地点")).toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText("手输经度"), { target: { value: "-75" } });
    fireEvent.change(within(dialog).getByLabelText("手输纬度"), { target: { value: "40" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "应用" }));
    let finish!: () => void;
    const finished = new Promise<void>(resolve => { finish = resolve; });
    const getAnimations = vi.fn(() => dialog.hasAttribute("data-ending-style")
      ? [{ effect: { getTiming: () => ({ duration: 240, iterations: 1 }) }, finished }] : []);
    Object.defineProperty(dialog, "getAnimations", { configurable: true, value: getAnimations });
    fireEvent.click(within(dialog).getByRole("button", { name: "取消" }));
    expect(dialog).toBeInTheDocument();
    expect(within(dialog).getByText(/75°0′0″W.*40°0′0″N/)).toBeInTheDocument();
    await waitFor(() => expect(getAnimations).toHaveBeenCalled());
    fireEvent.click(opener);
    expect(screen.getByRole("dialog", { name: "经纬度查找" })).toBe(dialog);
    expect(within(dialog).getByText("尚未选择地点")).toBeInTheDocument();
    expect(within(dialog).getByLabelText("手输纬度")).toHaveValue("");
    await act(async () => { finish(); await Promise.resolve(); });
    expect(screen.getByRole("dialog", { name: "经纬度查找" })).toBe(dialog);
    fireEvent.click(within(dialog).getByRole("button", { name: "取消" }));
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    await waitFor(() => expect(opener).toHaveFocus());
    expect(changed).not.toHaveBeenCalled();
  });

  it("分项选择保持编辑器打开，逐层 Escape 按顺序恢复焦点", async () => {
    const changed = vi.fn(); render(<Harness changed={changed} />);
    fireEvent.click(screen.getByRole("button", { name: "卜卦时间" }));
    const editor = screen.getByRole("dialog", { name: "卜卦时间编辑器" });
    // A real keyboard interaction focuses the trigger before opening the list.
    const month = screen.getByRole("combobox", { name: "月份" });
    month.focus();
    fireEvent.keyDown(month, { key: "ArrowDown" });
    chooseWithMouse("2月");
    expect(changed).toHaveBeenLastCalledWith({ date: "2026-02-03", time: "21:23:43", zone: "+08:00" });
    await waitFor(() => expect(editor).toBeVisible());
    await waitFor(() => expect(month).toHaveFocus());
    const minute = screen.getByRole("combobox", { name: "分钟" });
    minute.focus();
    fireEvent.keyDown(minute, { key: "ArrowDown" });
    fireEvent.keyDown(screen.getByRole("listbox"), { key: "Escape" });
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(editor).toBeVisible();
    await waitFor(() => expect(minute).toHaveFocus());
    // Mixed keyboard and pointer selection is also verified in the real browser fixture.
    // Here the focused minute trigger must close the outer editor on the next Escape.
    fireEvent.keyDown(minute, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "卜卦时间编辑器" })).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("button", { name: "卜卦时间" })).toHaveFocus());
  });

  it("单击分项编辑，修改日期和时区立即提交当地时刻", () => {
    const changed = vi.fn(); render(<Harness changed={changed} />);
    fireEvent.click(screen.getByRole("button", { name: "卜卦时间" }));
    const editor = screen.getByRole("dialog", { name: "卜卦时间编辑器" });
    chooseSelectOption("月份", "2月");
    expect(changed).toHaveBeenLastCalledWith({ date: "2026-02-03", time: "21:23:43", zone: "+08:00" });
    chooseSelectOption("时区", "-05:00");
    expect(changed).toHaveBeenLastCalledWith({ date: "2026-02-03", time: "21:23:43", zone: "-05:00" });
    chooseSelectOption("纪元", "BC");
    expect(changed).toHaveBeenLastCalledWith({ date: "-2026-02-03", time: "21:23:43", zone: "-05:00" });
    chooseSelectOption("秒", "5秒");
    expect(changed).toHaveBeenLastCalledWith({ date: "-2026-02-03", time: "21:23:05", zone: "-05:00" });
    expect(screen.getByRole("dialog", { name: "卜卦时间编辑器" })).toBeInTheDocument();
  });

  it("换月时把不存在的日期调整到该月最后一天", () => {
    const changed = vi.fn();
    render(<Harness changed={changed} initial={{ date: "2025-01-31", time: "00:00:00", zone: "+08:00" }} />);
    fireEvent.click(screen.getByRole("button", { name: "卜卦时间" }));
    chooseSelectOption("月份", "2月");
    expect(changed).toHaveBeenLastCalledWith({ date: "2025-02-28", time: "00:00:00", zone: "+08:00" });
    expect(screen.getByRole("combobox", { name: "日期" })).toHaveTextContent("28");
  });

  it("双击快输支持全角、自动提交、短输入补零和 Esc 取消", () => {
    const changed = vi.fn(); render(<Harness changed={changed} />);
    fireEvent.doubleClick(screen.getByRole("button", { name: "卜卦时间" }));
    fireEvent.change(screen.getByLabelText("卜卦快捷时间"), { target: { value: "２０２４-０２-２９ ０９:０８:０７" } });
    expect(changed).toHaveBeenLastCalledWith({ date: "2024-02-29", time: "09:08:07", zone: "+08:00" });
    fireEvent.doubleClick(screen.getByRole("button", { name: "卜卦时间" }));
    fireEvent.change(screen.getByLabelText("卜卦快捷时间"), { target: { value: "2006" } });
    fireEvent.keyDown(screen.getByLabelText("卜卦快捷时间"), { key: "Enter" });
    expect(changed).toHaveBeenLastCalledWith({ date: "2006-01-01", time: "00:00:00", zone: "+08:00" });
    fireEvent.doubleClick(screen.getByRole("button", { name: "卜卦时间" }));
    fireEvent.change(screen.getByLabelText("卜卦快捷时间"), { target: { value: "2025" } });
    fireEvent.keyDown(screen.getByLabelText("卜卦快捷时间"), { key: "Escape" });
    expect(changed).toHaveBeenCalledTimes(2);
  });

  it("无效日期不提交；年份草稿在失焦后生效，并处理历史日期", () => {
    const changed = vi.fn(); render(<Harness changed={changed} />);
    fireEvent.doubleClick(screen.getByRole("button", { name: "卜卦时间" }));
    fireEvent.change(screen.getByLabelText("卜卦快捷时间"), { target: { value: "20250230010203" } });
    expect(screen.getByRole("alert")).toHaveTextContent("快捷时间无效");
    expect(changed).not.toHaveBeenCalled();
    fireEvent.keyDown(screen.getByLabelText("卜卦快捷时间"), { key: "Escape" });
    fireEvent.click(screen.getByRole("button", { name: "卜卦时间" }));
    const editor = screen.getByRole("dialog", { name: "卜卦时间编辑器" });
    const year = within(editor).getByLabelText("年份");
    fireEvent.change(year, { target: { value: "1582" } });
    expect(changed).not.toHaveBeenCalled();
    fireEvent.blur(year);
    expect(changed).toHaveBeenLastCalledWith({ date: "1582-11-03", time: "21:23:43", zone: "+08:00" });
  });

  it("从年份输入移动到当前编辑器的确定按钮只提交一次", () => {
    const changed = vi.fn();
    render(<DivinationTimeField label="观测" value={{ date: "2026-11-03", time: "21:23:43", zone: "+08:00" }}
      presentation="inline" step="4m" onStepChange={vi.fn()} onShift={vi.fn()} onCommit={changed} />);
    const year = screen.getByRole("spinbutton", { name: "年份" });
    const confirm = screen.getByRole("button", { name: "确定" });
    fireEvent.change(year, { target: { value: "2024" } });
    fireEvent.blur(year, { relatedTarget: confirm });
    fireEvent.click(confirm);
    expect(changed).toHaveBeenCalledExactlyOnceWith({ date: "2024-11-03", time: "21:23:43", zone: "+08:00" });
  });
});
