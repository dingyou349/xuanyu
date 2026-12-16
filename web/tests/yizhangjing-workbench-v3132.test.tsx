import React, { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { IDBFactory } from "fake-indexeddb";
import { createArchiveRepository } from "../src/archive/repository";
import { loadTechniqueSnapshot, removeTechniqueSnapshot } from "../src/ai/techniqueSnapshots";
import { YiZhangJingPanel } from "../src/renderers/yizhangjing/YiZhangJingPanel";

vi.mock("../src/components/time/TimePlaceControls", () => ({
  parseCoordinateDegrees: (value: unknown) => typeof value === "number" ? value : undefined,
  TimePlaceControls: ({ value, onChange, onApply, showLocation }: any) => <div>
    <span data-testid="一掌经地点显示">{String(showLocation)}</span>
    <button onClick={() => onChange({ ...value, date: "1990-01-02" }, "edit")}>修改一掌经时间</button>
    <button onClick={() => onApply ? onApply(value) : onChange(value, "confirm")}>确定时地</button>
  </div>,
}));

const chart = {
  kind: "yizhangjing", name: "测试盘", coreVersion: "test", calculatedAt: "2026-01-01T00:00:00Z",
  params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120, gender: "male" },
  result: {},
};
const repo = () => createArchiveRepository({ indexedDB: new IDBFactory() });
const center = () => screen.getByTestId("yizhangjing-center");
const choose = async (label: string, value: string) => {
  fireEvent.click(screen.getByRole("combobox", { name: label }));
  const option = await screen.findByRole("option", { name: value });
  fireEvent.pointerDown(option, { pointerType: "mouse" });
  fireEvent.click(option);
};

beforeEach(() => {
  localStorage.removeItem("xuanyu.yizhangjing.settings.v1");
  localStorage.removeItem("horosa.sidebar.collapse.v1");
  removeTechniqueSnapshot("yizhangjing");
});
afterEach(() => {
  removeTechniqueSnapshot("yizhangjing");
  vi.unstubAllGlobals();
});

describe("一掌经工作台设置", () => {
  it("计算中的时刻仍能继续编辑，并提交新的日期", () => {
    const recalculate = vi.fn();
    render(<YiZhangJingPanel chart={chart} repository={repo()} calculating onRecalculate={recalculate} />);
    expect(screen.getByRole("button", {name:"修改一掌经时间"})).toBeEnabled();
    fireEvent.click(screen.getByRole("button", {name:"修改一掌经时间"}));
    expect(recalculate).toHaveBeenCalledWith(expect.objectContaining({date:"1990-01-02"}));
  });

  it("预设与自定义设置驱动当前盘，时间编辑即时提交并保留算法设置", async () => {
    const recalculate = vi.fn(), workspace = vi.fn();
    render(<YiZhangJingPanel chart={chart} repository={repo()} onRecalculate={recalculate} onWorkspaceOptionsChange={workspace} />);
    await choose("流派预设", "古本正统");
    expect(center()).toHaveTextContent("命宫数至卯");
    expect(center()).toHaveTextContent("古本正统");
    expect(workspace).toHaveBeenLastCalledWith(expect.objectContaining({ mingGongMethod: "shuZhiMao", dayunLength: 10, yizhangjingPresetName: "古本正统" }));

    await choose("星名系统", "B·异名");
    expect(screen.getByRole("combobox", { name: "流派预设" })).toHaveTextContent("自定义");
    expect(center()).toHaveTextContent("自定义");
    fireEvent.click(screen.getByRole("button", { name: "还原「古本正统」" }));
    expect(screen.getByRole("combobox", { name: "星名系统" })).toHaveTextContent("A·主流");
    expect(screen.getByRole("combobox", { name: "流派预设" })).toHaveTextContent("古本正统");
    expect(workspace).toHaveBeenLastCalledWith(expect.objectContaining({ yizhangjingPresetName: "古本正统" }));
    await choose("性别", "女");
    expect(center()).toHaveTextContent("女命");
    expect(workspace).toHaveBeenLastCalledWith(expect.objectContaining({ sex: 0, yizhangjingPresetName: "古本正统" }));
    expect(loadTechniqueSnapshot("yizhangjing")?.content).toContain("流派预设：古本正统");

    fireEvent.click(screen.getByRole("button", { name: "修改一掌经时间" }));
    expect(screen.getByTestId("一掌经地点显示")).toHaveTextContent("false");
    expect(recalculate).toHaveBeenCalledWith(expect.objectContaining({ date: "1990-01-02", gender: "female" }));
    expect(screen.getByRole("button", { name: "存为事盘" })).toBeDisabled();
    expect(screen.getByText(/等待盘面更新/)).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "确定时地" }));
    expect(recalculate).toHaveBeenLastCalledWith(expect.objectContaining({
      date: "1990-01-02", gender: "female", latitude: 30, longitude: 120,
      options: expect.objectContaining({ sex: 0, mingGongMethod: "shuZhiMao", yizhangjingPresetName: "古本正统" }),
    }));
  });

  it("事盘保留当前模型与口径，载入期间锁定当前盘设置并可返回", async () => {
    const store = repo();
    render(<StrictMode><YiZhangJingPanel chart={chart} repository={store} onRecalculate={vi.fn()} /></StrictMode>);
    await choose("流派预设", "古本正统");
    await choose("性别", "女");
    const savedCenter = center().textContent;
    fireEvent.click(screen.getByRole("button", { name: "存为事盘" }));
    await screen.findByText(/已保存事盘/);
    const [summary] = await store.listLocal({ kind: "yizhangjing", recordType: "case" });
    const record: any = await store.getLocal(summary.id);
    expect(record.chart.params.gender).toBe("female");
    expect(record.settings.opts).toMatchObject({ mingGongMethod: "shuZhiMao", yizhangjingPresetName: "古本正统" });
    expect(record.chart.result.model.chart.input.gender).toBe("女");

    await choose("流派预设", "秘传口诀 ★");
    await choose("性别", "男");
    expect(center()).toHaveTextContent("男命");
    await waitFor(() => expect(screen.getByRole("combobox", { name: "已存事盘" })).toHaveTextContent(summary.name));
    fireEvent.click(screen.getByRole("button", { name: "载入事盘" }));
    await screen.findByText(/按档案保存的结果显示，未重算/);
    expect(center().textContent).toBe(savedCenter);
    expect(screen.getByRole("combobox", { name: "流派预设" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "存为事盘" })).toBeDisabled();
    expect(loadTechniqueSnapshot("yizhangjing")?.meta?.restoredRecordId).toBe(summary.id);

    fireEvent.click(screen.getByRole("button", { name: "返回当前盘" }));
    expect(center()).toHaveTextContent("男命");
    expect(screen.getByRole("combobox", { name: "流派预设" })).toBeEnabled();
  });

  it("新来源没有可计算输入时，旧盘 AI 快照不再作为当前结果使用", () => {
    const view = render(<YiZhangJingPanel chart={chart} repository={repo()} onRecalculate={vi.fn()} />);
    expect(loadTechniqueSnapshot("yizhangjing")?.invalidated).not.toBe(true);
    view.rerender(<YiZhangJingPanel chart={{ ...chart, params: { ...chart.params, date: "" } }} repository={repo()} onRecalculate={vi.fn()} />);
    expect(screen.getByTestId("yizhangjing-center")).toHaveTextContent("暂无数据");
    expect(loadTechniqueSnapshot("yizhangjing")?.invalidated).toBe(true);
  });

  it("手机先显示十二宫，参数、事盘和判读保留状态", async () => {
    vi.stubGlobal("matchMedia", (query: string) => ({ media: query, matches: true,
      addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    render(<YiZhangJingPanel chart={chart} repository={repo()} onRecalculate={vi.fn()} />);
    expect(center()).toBeVisible();
    expect(screen.queryByRole("complementary", { name: "一掌经设置" })).toBeNull();
    expect(screen.queryByRole("tablist", { name: "一掌经信息" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "一掌经参数" }));
    let settings = screen.getByRole("dialog", { name: "一掌经参数" });
    await choose("流派预设", "古本正统");
    fireEvent.click(within(settings).getByRole("button", { name: "关闭" }));
    expect(center()).toHaveTextContent("古本正统");
    fireEvent.click(screen.getByRole("button", { name: "一掌经参数" }));
    settings = screen.getByRole("dialog", { name: "一掌经参数" });
    expect(within(settings).getByRole("combobox", { name: "流派预设" })).toHaveTextContent("古本正统");
    fireEvent.click(within(settings).getByRole("button", { name: "关闭" }));
    fireEvent.click(screen.getByRole("button", { name: "一掌经判读" }));
    let details = screen.getByRole("dialog", { name: "一掌经判读" });
    expect(within(details).getByRole("button", { name: "存为事盘" })).toBeEnabled();
    fireEvent.click(within(details).getByRole("tab", { name: "运限" }));
    fireEvent.click(within(details).getByRole("button", { name: "关闭" }));
    fireEvent.click(screen.getByRole("button", { name: "一掌经判读" }));
    details = screen.getByRole("dialog", { name: "一掌经判读" });
    expect(within(details).getByRole("tab", { name: "运限" })).toHaveAttribute("aria-selected", "true");
    fireEvent.click(within(details).getByRole("button", { name: "关闭" }));
    fireEvent.click(screen.getByRole("button", { name: "放大盘面" }));
    expect(screen.getByRole("region", { name: "一掌经盘面横向滚动" })).toHaveClass("is-zoomed");
  });
});
