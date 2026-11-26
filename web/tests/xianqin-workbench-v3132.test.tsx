import React from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { XianQinWorkbench } from "../src/renderers/xianqin/XianQinWorkbench";
import { chooseSelectValue } from "./helpers/select";

const native = vi.hoisted(() => vi.fn());
vi.mock("../src/platform/tauriBridge", () => ({ invokeUniversalBackendRpc: native }));
vi.mock("../src/renderers/xianqin/XianQinCaseArchive", () => ({ XianQinCaseArchive: () => <div>事盘存档</div> }));
const branches = "子丑寅卯辰巳午未申酉戌亥";
const chart = (date = "1990-01-01") => ({ kind: "xianqin", name: "测试", params: { date, time: "12:00:00", zone: "+08:00", gender: "male", latitude: 39.9, longitude: 116.4, options: {} }, result: {} } as any);
const response = (marker: string) => ({ ResultCode: 0, Result: {
  dateStr: marker, timeStr: "12:00:00", lunar: { year: 1989, month: 12, day: 5 },
  palaceCards: Array.from(branches, (branch, index) => ({ name: `第${index}宫`, branch, stars: [`命星：${marker}${index}`] })),
  xianqin: { stars: { ming_xing: marker, shen_xing: "身星甲", tai_xing: "胎星乙" }, basic_info: { san_yuan: "上元" }, palaces: { tai_gong: { branch: "寅" }, shen_gong: { branch: "辰" } } },
  sections: [{ title: "起盘", rows: [{ label: "性别", value: marker }] }, { title: "十二宫", rows: [{ label: "命宫", value: marker }] },
    { title: "三星·元辰", rows: [{ label: "命星", value: marker }] }, { title: "吞啖合战", rows: [{ label: "命与身", value: marker }] },
    { title: "大限", rows: [{ label: "起运", value: marker }] }], snapshot: `真实快照 ${marker}`,
} });
function deferred() { let resolve!: (value: any) => void; const promise = new Promise<any>(r => { resolve = r; }); return { promise, resolve }; }
beforeEach(() => { native.mockReset(); localStorage.clear(); });
afterEach(() => vi.unstubAllGlobals());

describe("演禽工作台", () => {
  it("时间步进即时提交，隐藏地点时仍能编辑时区", () => {
    native.mockResolvedValue(response("当前"));
    const recalculate = vi.fn();
    render(<XianQinWorkbench chart={chart()} onRecalculate={recalculate} />);
    expect(screen.queryByRole("button", {name:"演禽选择地点"})).toBeNull();
    fireEvent.click(screen.getByRole("button", {name:"演禽时间向后"}));
    expect(recalculate).toHaveBeenCalledWith(expect.objectContaining({date:"1990-01-01",time:"12:04:00",zone:"+08:00"}));
    fireEvent.click(screen.getByRole("button", {name:"演禽时间"}));
    chooseSelectValue("时区", "+02:00");
    expect(recalculate).toHaveBeenLastCalledWith(expect.objectContaining({date:"1990-01-01",time:"12:04:00",zone:"+02:00"}));
  });

  it("真实结果驱动十二宫、参考端信息页与演法", async () => {
    native.mockResolvedValue(response("真实命星"));
    render(<XianQinWorkbench chart={chart()} />);
    await screen.findByLabelText("演禽十二宫");
    expect(screen.getAllByTestId("xianqin-palace")).toHaveLength(12);
    expect(screen.getByText("真实命星0")).toBeTruthy();
    expect(native).toHaveBeenCalledWith("mingother/xianqin/main", { date: "1990-01-01", time: "12:00:00", zone: "+08:00", gender: "male" });
    expect(screen.getByRole("combobox", { name: "入式历法" }).getAttribute("data-value")).toBe("autoLunar");
    fireEvent.click(screen.getByRole("tab", { name: "吞啖" }));
    expect(screen.getByText("命与身")).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: "演法" }));
    expect(screen.getByRole("img", { name: "圆形演禽盘" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: "起禽" })).toBeTruthy();
    expect(screen.queryByRole("tab", { name: "择日", selected: true })).toBeNull();
  });

  it("换盘时立即隐藏旧盘，丢弃迟到请求，并支持重试", async () => {
    const first = deferred(), second = deferred();
    native.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise).mockRejectedValueOnce(new Error("服务不可达")).mockResolvedValue(response("重试成功"));
    const view = render(<XianQinWorkbench chart={chart("1990-01-01")} />);
    view.rerender(<XianQinWorkbench chart={chart("1991-01-01")} />);
    await act(async () => second.resolve(response("新盘")));
    expect(await screen.findByText("新盘0")).toBeTruthy();
    await act(async () => first.resolve(response("旧盘")));
    expect(screen.queryByText("旧盘0")).toBeNull();
    view.rerender(<XianQinWorkbench chart={chart("1992-01-01")} />);
    expect(screen.queryByText("新盘0")).toBeNull();
    expect(await screen.findByText(/服务不可达/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "重试主命盘" }));
    expect(await screen.findByText("重试成功0")).toBeTruthy();
  });

  it("性别与中宫设置可选，起盘提交实际输入", async () => {
    native.mockResolvedValue(response("当前"));
    const recalculate = vi.fn(), persist = vi.fn();
    render(<XianQinWorkbench chart={chart()} onRecalculate={recalculate} onWorkspaceOptionsChange={persist} />);
    await screen.findByLabelText("演禽十二宫");
    chooseSelectValue("中宫内容", "clean");
    expect(screen.queryByText("命星：当前")).toBeNull();
    expect(persist).toHaveBeenCalledWith(expect.objectContaining({ xianqinCenterContent: "clean" }));
    chooseSelectValue("性别", "female");
    expect(native).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "起盘" }));
    expect(recalculate).toHaveBeenCalledWith(expect.objectContaining({ date: "1990-01-01", time: "12:00:00", gender: "female" }));
  });

  it("手动农历在起盘后送入真实主盘请求，换盘和重载保留设置", async () => {
    native.mockResolvedValue(response("当前"));
    const recalculate = vi.fn();
    const view = render(<XianQinWorkbench chart={chart()} onRecalculate={recalculate} />);
    await screen.findByLabelText("演禽十二宫");
    chooseSelectValue("入式历法", "manualLunar");
    fireEvent.change(screen.getByRole("spinbutton", { name: "农历年" }), { target: { value: "1991" } });
    fireEvent.change(screen.getByRole("spinbutton", { name: "农历月" }), { target: { value: "4" } });
    fireEvent.change(screen.getByRole("spinbutton", { name: "农历日" }), { target: { value: "16" } });
    expect(native).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "起盘" }));
    expect(recalculate).toHaveBeenCalledWith(expect.objectContaining({
      options: expect.objectContaining({ calendarMode: "manualLunar", lunarYear: 1991, lunarMonth: 4, lunarDay: 16 }),
    }));
    const updated = chart();
    updated.params.options = recalculate.mock.lastCall![0].options;
    view.rerender(<XianQinWorkbench chart={updated} onRecalculate={recalculate} />);
    await waitFor(() => expect(native).toHaveBeenLastCalledWith("mingother/xianqin/main", {
      date: "1990-01-01", time: "12:00:00", zone: "+08:00", gender: "male",
      calendarMode: "manualLunar", lunarYear: 1991, lunarMonth: 4, lunarDay: 16,
    }));
    expect(screen.getByRole("spinbutton", { name: "农历月" })).toHaveValue(4);
  });

  it("阻止无效农历并可切换公历数值入式", async () => {
    native.mockResolvedValue(response("当前"));
    const recalculate = vi.fn();
    const view = render(<XianQinWorkbench chart={chart()} onRecalculate={recalculate} />);
    await screen.findByLabelText("演禽十二宫");
    chooseSelectValue("入式历法", "manualLunar");
    fireEvent.change(screen.getByRole("spinbutton", { name: "农历月" }), { target: { value: "13" } });
    fireEvent.click(screen.getByRole("button", { name: "起盘" }));
    expect(recalculate).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent("农历");
    chooseSelectValue("入式历法", "solarAsLunar");
    fireEvent.click(screen.getByRole("button", { name: "起盘" }));
    expect(recalculate).toHaveBeenCalledWith(expect.objectContaining({ options: expect.objectContaining({ calendarMode: "solarAsLunar" }) }));
    expect(Object.values(recalculate.mock.lastCall![0])).not.toContain(undefined);
    const updated = chart();
    updated.params.options = recalculate.mock.lastCall![0].options;
    view.rerender(<XianQinWorkbench chart={updated} onRecalculate={recalculate} />);
    await waitFor(() => expect(native).toHaveBeenLastCalledWith("mingother/xianqin/main", {
      date: "1990-01-01", time: "12:00:00", zone: "+08:00", gender: "male", calendarMode: "solarAsLunar",
    }));
  });

  it("已保存的手动农历无效时不发送错误请求", () => {
    const invalid = chart();
    invalid.params.options = { calendarMode: "manualLunar", lunarYear: 1991, lunarMonth: 13, lunarDay: 16 };
    render(<XianQinWorkbench chart={invalid} onRecalculate={vi.fn()} />);
    expect(screen.getByRole("status")).toHaveTextContent("手动农历无效");
    expect(native).not.toHaveBeenCalled();
  });

  it("手机以十二宫为主，保留参数和演法操作", async () => {
    vi.stubGlobal("matchMedia", (query: string) => ({ media: query, matches: true,
      addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    native.mockResolvedValue(response("当前"));
    render(<XianQinWorkbench chart={chart()} onRecalculate={vi.fn()} />);
    const grid = await screen.findByLabelText("演禽十二宫");
    expect(grid).toBeVisible();
    expect(screen.queryByRole("complementary", { name: "演禽设置" })).toBeNull();
    expect(screen.queryByRole("complementary", { name: "演禽信息" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "演禽参数" }));
    let settings = screen.getByRole("dialog", { name: "演禽参数" });
    chooseSelectValue("性别", "female");
    fireEvent.click(within(settings).getByRole("button", { name: "关闭" }));
    fireEvent.click(screen.getByRole("button", { name: "演禽参数" }));
    settings = screen.getByRole("dialog", { name: "演禽参数" });
    expect(within(settings).getByRole("combobox", { name: "性别" })).toHaveTextContent("女");
    fireEvent.click(within(settings).getByRole("button", { name: "关闭" }));
    fireEvent.click(screen.getByRole("button", { name: "演禽判读" }));
    let details = screen.getByRole("dialog", { name: "演禽判读" });
    fireEvent.click(within(details).getByRole("tab", { name: "演法" }));
    fireEvent.click(within(details).getByRole("tab", { name: "起禽" }));
    fireEvent.click(within(details).getByRole("button", { name: "关闭" }));
    fireEvent.click(screen.getByRole("button", { name: "演禽判读" }));
    details = screen.getByRole("dialog", { name: "演禽判读" });
    expect(within(details).getByRole("tab", { name: "演法" })).toHaveAttribute("aria-selected", "true");
    expect(within(details).getByRole("tab", { name: "起禽" })).toHaveAttribute("aria-selected", "true");
    fireEvent.click(within(details).getByRole("button", { name: "关闭" }));
    fireEvent.click(screen.getByRole("button", { name: "放大盘面" }));
    expect(grid.parentElement).toHaveClass("is-zoomed");
  });
});
