import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

const mocks = vi.hoisted(() => ({ list: vi.fn(), get: vi.fn(), recalculate: vi.fn() }));
vi.mock("../src/archive/repository", () => ({ archiveRepository: { listLocal: mocks.list, getLocal: mocks.get } }));
vi.mock("../src/profile/profileManager", () => ({ getStoredProfiles: () => [] }));
import { RelativePairSelector } from "../src/renderers/relative/RelativePairSelector";

const chart = { name: "旧甲", params: {
  date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 26, longitude: 119, gender: "male", hsys: 1,
  options: { secondName: "旧乙", secondDate: "1987-03-15", secondTime: "12:00:00", secondZone: "+08:00", secondLatitude: 26, secondLongitude: 119, secondGender: "female" },
} } as any;
const saved = (name: string, date: string, lat: number, lon: number, gender: string) => ({
  recordType: "chart", name, chart: { name, kind: "astrology", params: { date, time: "06:30:00", zone: "+05:30", latitude: lat, longitude: lon, gender, cityName: "测试地点" }, result: {} },
});
beforeEach(() => {
  vi.clearAllMocks();
  mocks.list.mockResolvedValue([{ id: "a", name: "新甲", recordType: "chart", chart: {} }, { id: "b", name: "新乙", recordType: "chart", chart: {} }]);
  mocks.get.mockImplementation(async (id: string) => id === "a" ? saved("新甲", "1975-01-02", -33.5, 151.2, "female") : saved("新乙", "1980-04-05", 35.2, -118.5, "male"));
});
afterEach(cleanup);

describe("合盘双方档案选择", () => {
  it("键盘关闭查找窗口时保留草稿并将焦点返回入口", async () => {
    render(<RelativePairSelector chart={chart} onRecalculate={mocks.recalculate} />);
    const trigger = screen.getByRole("button", { name: "选择星盘B" });
    trigger.focus();
    fireEvent.click(trigger);
    const dialog = await screen.findByRole("dialog", { name: "星盘查找" });
    await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));
    fireEvent.keyDown(document.activeElement!, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "星盘查找" })).not.toBeInTheDocument());
    expect(trigger).toHaveFocus();
    expect(trigger).toHaveTextContent("旧乙");
    expect(mocks.recalculate).not.toHaveBeenCalled();
  });

  it("命盘单选组支持方向键选择并保留确认语义", async () => {
    render(<RelativePairSelector chart={chart} onRecalculate={mocks.recalculate} />);
    fireEvent.click(screen.getByRole("button", { name: "选择星盘A" }));
    const dialog = await screen.findByRole("dialog", { name: "星盘查找" });
    const group = await within(dialog).findByRole("radiogroup", { name: "选择命盘" });
    const first = await within(group).findByRole("radio", { name: /新甲/ });
    fireEvent.click(first);
    first.focus(); fireEvent.keyDown(first, { key: "ArrowDown" });
    const second = within(group).getByRole("radio", { name: /新乙/ });
    await waitFor(() => expect(second).toHaveFocus());
    expect(second).toBeChecked();
    fireEvent.click(within(dialog).getByRole("button", { name: "确定" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "选择星盘A" })).toHaveTextContent("新乙"));
  });

  it("选择双方后等待排盘，提交真实出生资料并保留原有选项", async () => {
    render(<RelativePairSelector chart={chart} onRecalculate={mocks.recalculate} />);
    expect(screen.getByRole("button", { name: /选择星盘A/ })).toHaveTextContent("旧甲");
    expect(screen.getByRole("button", { name: /选择星盘B/ })).toHaveTextContent("旧乙");
    fireEvent.click(screen.getByRole("button", { name: /选择星盘A/ }));
    const dialog = await screen.findByRole("dialog", { name: "星盘查找" });
    fireEvent.click(await within(dialog).findByRole("radio", { name: /新甲/ }));
    fireEvent.click(within(dialog).getByRole("button", { name: "为星盘B选档" }));
    fireEvent.click(await within(dialog).findByRole("radio", { name: /新乙/ }));
    expect(mocks.get).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "确定" }));
    await waitFor(() => expect(screen.getByRole("button", { name: /选择星盘B/ })).toHaveTextContent("新乙"));
    expect(screen.getByRole("button", { name: /选择星盘A/ })).toHaveTextContent("新甲");
    expect(mocks.recalculate).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "排盘" }));
    expect(mocks.recalculate).toHaveBeenCalledWith(expect.objectContaining({
      date: "1975-01-02", time: "06:30:00", zone: "+05:30", latitude: -33.5, longitude: 151.2, gender: "female", cityName: "测试地点",
      secondName: "新乙", secondDate: "1980-04-05", secondLatitude: 35.2, secondLongitude: -118.5,
      options: expect.objectContaining({ secondName: "新乙", secondDate: "1980-04-05", secondTime: "06:30:00", secondZone: "+05:30", secondLatitude: 35.2, secondLongitude: -118.5, secondGender: "male" }),
    }), "新甲");
  });

  it("取消后忽略迟到的档案读取；无效或事盘不进入双方资料", async () => {
    let finish!: (value: any) => void;
    mocks.get.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }))
      .mockResolvedValueOnce({ ...saved("事件", "1980-04-05", 35, 118, "male"), recordType: "case" });
    render(<RelativePairSelector chart={chart} onRecalculate={mocks.recalculate} />);
    fireEvent.click(screen.getByRole("button", { name: /选择星盘A/ }));
    let dialog = await screen.findByRole("dialog", { name: "星盘查找" });
    fireEvent.click(await within(dialog).findByRole("radio", { name: /新甲/ }));
    fireEvent.click(within(dialog).getByRole("button", { name: "确定" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "取消" }));
    finish(saved("迟到甲", "1975-01-02", 33, 151, "female"));
    await waitFor(() => expect(screen.getByRole("button", { name: /选择星盘A/ })).toHaveTextContent("旧甲"));
    fireEvent.click(screen.getByRole("button", { name: /选择星盘B/ }));
    dialog = await screen.findByRole("dialog", { name: "星盘查找" });
    fireEvent.click(await within(dialog).findByRole("radio", { name: /新乙/ }));
    fireEvent.click(within(dialog).getByRole("button", { name: "确定" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("命盘");
    fireEvent.click(within(dialog).getByRole("button", { name: "取消" }));
    expect(screen.getByRole("button", { name: /选择星盘B/ })).toHaveTextContent("旧乙");
  });

  it("提交新资料时更新出生时刻并保留公元前日期", async () => {
    mocks.get.mockResolvedValueOnce({ ...saved("古人", "0044-03-15", 35, 118, "male"),
      chart: { ...saved("古人", "0044-03-15", 35, 118, "male").chart,
        params: { ...saved("古人", "0044-03-15", 35, 118, "male").chart.params, ad: -1 } } });
    render(<RelativePairSelector chart={{ ...chart, params: { ...chart.params, birth: "1990-01-01 12:00:00" } }} onRecalculate={mocks.recalculate} />);
    fireEvent.click(screen.getByRole("button", { name: "选择星盘A" }));
    const dialog = await screen.findByRole("dialog", { name: "星盘查找" });
    fireEvent.click(await within(dialog).findByRole("radio", { name: /新甲/ }));
    fireEvent.click(within(dialog).getByRole("button", { name: "确定" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "选择星盘A" })).toHaveTextContent("新甲"));
    fireEvent.click(screen.getByRole("button", { name: "排盘" }));
    expect(mocks.recalculate).toHaveBeenCalledWith(expect.objectContaining({ date: "-0044-03-15", ad: -1,
      birth: "-0044-03-15 06:30:00" }), "新甲");
  });
});
