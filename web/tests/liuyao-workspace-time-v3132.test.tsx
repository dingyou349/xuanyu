import React from "react";
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { writeStudioPinnedSidebar, writeStudioViewMode } from "../src/hooks/useStudioPreferences";
import { stubLiuyaoDesktop } from "./helpers/liuyaoDesktop";
beforeEach(() => { stubLiuyaoDesktop(); });
afterEach(() => { vi.unstubAllGlobals(); });
beforeEach(() => { writeStudioViewMode("liuyao", "pro"); writeStudioPinnedSidebar("liuyao", true); });
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { TechniqueQuickFunctionsProvider } from "../src/components/workbench/TechniqueQuickFunctions";
import { LiuYaoNativeBoard } from "../src/renderers/liuyao/LiuYaoNativeBoard";
import { buildLiuyaoNongli } from "../src/platform/liuyao/nongli";
import { computeLiuyaoCase } from "../src/platform/liuyao/compute";
import { __resetTechniqueSnapshots, loadTechniqueSnapshot, resolveTechniqueSnapshot, saveTechniqueSnapshot } from "../src/ai/techniqueSnapshots";
import { readGuazhanGtSnapshot } from "../src/ai/original/mantic/guazhanGtSnapshot";

vi.mock("../src/components/CityPickerModal", () => ({
  CityPickerModal: ({ onConfirm }: any) => <button type="button" onClick={() => onConfirm({ city:"伦敦", fullName:"伦敦", latitude:51.5, longitude:0, zone:"+00:00" })}>测试地点确定</button>,
}));

const base = { date:"2026-11-06", time:"22:59:00", zone:"+08:00", lon:"116e24", lat:"39n54", timeAlg:1, after23NewDay:1, lateZiHourUseNextDay:1 };
const manual = { castMode:"manual", lines:"1,1,1,0,0,0", moving:"2" };
const timeline = (container: HTMLElement) => container.querySelector(".xy-ly-timeline");

describe("六爻工作台时间地点与当前盘同源", () => {
  beforeEach(() => { __resetTechniqueSnapshots(); });
  afterEach(() => { __resetTechniqueSnapshots(); });

  it("顶部随机快捷项只保存落定卦，蓍草入口生成可重载的六次余数", async () => {
    const save = vi.fn(), saveParams = vi.fn(), update = vi.fn();
    render(<TechniqueQuickFunctionsProvider kind="guazhan" onSave={save}>
      <LiuYaoNativeBoard chart={{params:base}} onSaveParams={saveParams} onWorkspaceChange={update} />
    </TechniqueQuickFunctionsProvider>);
    const quick = within(screen.getByRole("group", { name:"易卦快捷功能" }));
    fireEvent.click(quick.getByRole("button", {name:"再摇一卦"}));
    expect(quick.getByRole("button", {name:"停止随机"})).toBeInTheDocument();
    expect(quick.getByRole("button", {name:"保存"})).toBeDisabled();
    expect(saveParams).toHaveBeenLastCalledWith(null);
    expect(save).not.toHaveBeenCalled();
    fireEvent.click(quick.getByRole("button", {name:"停止随机"}));
    await waitFor(() => expect(quick.getByRole("button", {name:"保存"})).toBeEnabled());
    expect(saveParams.mock.calls.at(-1)?.[0]?.options.liuyaoFrozenCast).toBeTruthy();
    fireEvent.click(quick.getByRole("button", {name:"保存"}));
    expect(save).toHaveBeenCalledOnce();
    fireEvent.click(quick.getByRole("button", {name:"蓍草起卦"}));
    const generated = update.mock.calls.at(-1)?.[0];
    expect(generated.options.castMode).toBe("yarrow");
    const rolls = String(generated.options.yarrowRolls).split(",").map(Number);
    expect(rolls).toHaveLength(6);
    expect(rolls.every(value => Number.isInteger(value) && value >= 0 && value < 16)).toBe(true);
    expect(quick.getByRole("button", {name:"再摇一卦"})).toBeInTheDocument();
    expect(saveParams.mock.calls.at(-1)?.[0]?.options.liuyaoFrozenCast).toBeTruthy();
  });

  it("时间步进按最新时刻重算四柱，同时保留手工卦和快照", async () => {
    const { container } = render(<LiuYaoNativeBoard chart={{params:{...base, options:manual}}} />);
    expect(timeline(container)).toHaveTextContent(/甲申\s*乙亥/);
    fireEvent.click(screen.getByRole("button", {name:"六爻时间向后"}));
    expect(timeline(container)).toHaveTextContent(/乙酉\s*丙子/);
    expect(screen.getAllByText(/地天泰/).length).toBeGreaterThan(0);
    await waitFor(() => expect(resolveTechniqueSnapshot("sixyao")?.content).toContain("2026-11-06 23:03:00"));
    expect(resolveTechniqueSnapshot("sixyao")?.content).toContain("乙酉 丙子");
  });

  it("地点切换保留钟面时刻，按新经度和时区更新，并保留手工卦", async () => {
    const params = {...base, time:"23:05:00", timeAlg:3, options:manual};
    const { container } = render(<LiuYaoNativeBoard chart={{params}} />);
    expect(timeline(container)).toHaveTextContent(/甲申\s*乙亥/);
    fireEvent.click(screen.getByRole("button", {name:"六爻选择地点"}));
    fireEvent.click(screen.getByRole("button", {name:"测试地点确定"}));
    expect(timeline(container)).toHaveTextContent(/乙酉\s*丙子/);
    expect(screen.getByRole("button", { name: "六爻选择地点" })).toHaveTextContent("伦敦");
    expect(screen.getAllByText(/地天泰/).length).toBeGreaterThan(0);
    await waitFor(() => expect(resolveTechniqueSnapshot("sixyao")?.content).toContain("2026-11-06 23:05:00"));
    expect(resolveTechniqueSnapshot("sixyao")?.content).toContain("乙酉 丙子");
  });

  it("改时间后不再使用输入盘携带的旧农历；换盘时还原新盘时间", async () => {
    const oldNongli = buildLiuyaoNongli(base);
    const { container, rerender } = render(<LiuYaoNativeBoard chart={{params:{...base, nongli:oldNongli, options:manual}}} />);
    fireEvent.click(screen.getByRole("button", {name:"六爻时间向后"}));
    expect(timeline(container)).toHaveTextContent(/乙酉\s*丙子/);
    rerender(<LiuYaoNativeBoard chart={{params:{...base, date:"2026-11-07", time:"12:00:00", options:manual}}} />);
    await waitFor(() => expect(resolveTechniqueSnapshot("sixyao")?.content).toContain("2026-11-07 12:00:00"));
  });

  it("切换到无效输入时旧文本与结构化结果不再作为当前 AI 上下文，但内容仍保留", async () => {
    const { rerender } = render(<LiuYaoNativeBoard chart={{params:{...base, options:manual}}} />);
    await waitFor(() => expect(resolveTechniqueSnapshot("sixyao")).not.toBeNull());
    const previous = loadTechniqueSnapshot("sixyao")!.content;
    saveTechniqueSnapshot("liuyao", "另一别名的历史结果");
    expect(readGuazhanGtSnapshot().status).toBe("ready");
    rerender(<LiuYaoNativeBoard chart={{params:{options:manual}}} />);
    await waitFor(() => expect(resolveTechniqueSnapshot("sixyao")).toBeNull());
    expect(loadTechniqueSnapshot("sixyao")).toMatchObject({ invalidated:true, content:previous });
    expect(loadTechniqueSnapshot("liuyao")).toMatchObject({ invalidated:true, content:"另一别名的历史结果" });
    expect(loadTechniqueSnapshot("guazhan-gt")?.invalidated).toBe(true);
    expect(readGuazhanGtSnapshot().status).not.toBe("ready");
    rerender(<LiuYaoNativeBoard chart={{params:{...base, options:manual}}} />);
    await waitFor(() => expect(resolveTechniqueSnapshot("sixyao")?.invalidated).not.toBe(true));
    expect(readGuazhanGtSnapshot().status).toBe("ready");
  });

  it("时间卦随时间重起，连续步进和快捷输入均更新当前结果", async () => {
    render(<LiuYaoNativeBoard chart={{params:base}} />);
    const before = resolveTechniqueSnapshot("sixyao")!.content.match(/本卦：([^（]+)/)?.[1];
    fireEvent.click(screen.getByRole("button", {name:"六爻时间向后"}));
    fireEvent.click(screen.getByRole("button", {name:"六爻时间向后"}));
    await waitFor(() => expect(resolveTechniqueSnapshot("sixyao")?.content).toContain("2026-11-06 23:07:00"));
    const after = resolveTechniqueSnapshot("sixyao")!.content.match(/本卦：([^（]+)/)?.[1];
    expect(after).toBeTruthy();
    expect(after).not.toBe(before);
    fireEvent.doubleClick(screen.getByRole("button", {name:"六爻时间"}));
    fireEvent.change(screen.getByRole("textbox", {name:"六爻快捷时间"}), {target:{value:"20261107120500"}});
    await waitFor(() => expect(resolveTechniqueSnapshot("sixyao")?.content).toContain("2026-11-07 12:05:00"));
  });

  it("切换到时地相同的另一张盘时，不沿用上一张盘的工作台时间", async () => {
    const { rerender } = render(<LiuYaoNativeBoard chart={{id:"first", name:"甲", params:{...base, options:manual}}} />);
    fireEvent.click(screen.getByRole("button", {name:"六爻时间向后"}));
    expect(screen.getByRole("button", {name:"六爻时间"})).toHaveTextContent("23:03:00");
    rerender(<LiuYaoNativeBoard chart={{id:"second", name:"乙", params:{...base, options:manual}}} />);
    expect(screen.getByRole("button", {name:"六爻时间"})).toHaveTextContent("22:59:00");
    await waitFor(() => expect(resolveTechniqueSnapshot("sixyao")?.content).toContain("2026-11-06 22:59:00"));
  });

  it("更新工作台时间地点时把当前起卦和选项传回宿主，重载后仍使用新时地", async () => {
    const recalculate = vi.fn();
    const params = {...base, nongli:buildLiuyaoNongli(base), hourZhi:"亥", options:{...manual, custom:"保留"}};
    const { unmount } = render(<LiuYaoNativeBoard chart={{id:"source", params}} onWorkspaceChange={recalculate} />);
    fireEvent.click(screen.getByRole("button", {name:"六爻时间向后"}));
    expect(recalculate).toHaveBeenCalledTimes(1);
    const update = recalculate.mock.calls[0][0];
    expect(update).toMatchObject({ date:"2026-11-06", time:"23:03:00", zone:"+08:00",
      latitude:39.9, longitude:116.4, lat:39.9, lon:116.4,
      options:{...manual, custom:"保留"} });
    expect(update.nongli).toBeUndefined();
    expect(update.hourZhi).toBeUndefined();
    unmount();
    render(<LiuYaoNativeBoard chart={{id:"reloaded", params:{...params, ...update}}} />);
    expect(screen.getByRole("button", {name:"六爻时间"})).toHaveTextContent("23:03:00");
    await waitFor(() => expect(resolveTechniqueSnapshot("sixyao")?.content).toContain("2026-11-06 23:03:00"));
  });
});


describe("已成卦时地变更", () => {
  beforeEach(() => { __resetTechniqueSnapshots(); });
  afterEach(() => { __resetTechniqueSnapshots(); });

it.each([
  { mode:"number", options:{castMode:"number", numberValue:"123456"} },
  { mode:"custom", options:{castMode:"custom", upTrigram:0, downTrigram:7, movingLine:0} },
])("$mode 成卦后更改时地不重起动爻，刷新仍保持", async ({options}) => {
  const save = vi.fn();
  const { unmount } = render(<LiuYaoNativeBoard chart={{id:"source", params:{...base, options}}} onWorkspaceChange={save} />);
  const moving = () => resolveTechniqueSnapshot("sixyao")?.content.match(/^动爻：([^；]+)/m)?.[1];
  await waitFor(() => expect(moving()).toBeTruthy());
  const original = moving();
  fireEvent.click(screen.getByRole("button", {name:"六爻时间向后"}));
  await waitFor(() => expect(resolveTechniqueSnapshot("sixyao")?.content).toContain("23:03:00"));
  expect(moving()).toBe(original);
  const saved = save.mock.calls[0][0];
  unmount();
  render(<LiuYaoNativeBoard chart={{id:"reloaded", params:saved}} />);
  await waitFor(() => expect(resolveTechniqueSnapshot("sixyao")?.content).toContain("23:03:00"));
  expect(moving()).toBe(original);
});


it("用户修改报数会丢弃冻结卦，并按当前时刻重起，即使改回原数字", async () => {
  const save = vi.fn();
  const first = render(<LiuYaoNativeBoard chart={{params:{...base, options:{castMode:"number", numberValue:"123456"}}}} onWorkspaceChange={save} />);
  fireEvent.click(screen.getByRole("button", {name:"六爻时间向后"}));
  const saved = save.mock.calls[0][0];
  expect(saved.options.liuyaoFrozenCast).toBeTruthy();
  first.unmount();
  const update = vi.fn();
  render(<LiuYaoNativeBoard chart={{params:saved}} onWorkspaceChange={update} />);
  const number = screen.getByRole("textbox", {name:"六爻报数"});
  fireEvent.change(number, {target:{value:"123457"}});
  expect(update.mock.calls[0][0].options.liuyaoFrozenCast).toBeUndefined();
  fireEvent.change(number, {target:{value:"123456"}});
  expect(update.mock.calls.at(-1)?.[0].options.numberValue).toBe("123456");
  const expected = computeLiuyaoCase({...base, time:"23:03:00", castMode:"number", numberValue:"123456", movingLine:0});
  expect(expected.ok).toBe(true);
  await waitFor(() => expect(resolveTechniqueSnapshot("sixyao")?.content).toMatch(new RegExp(`^动爻：${expected.cast!.moving.join("、")}`, "m")));
});

it("只改起卦输入时同步会话且保留原时地的农历", () => {
  const update = vi.fn();
  const nongli = buildLiuyaoNongli(base);
  render(<LiuYaoNativeBoard chart={{params:{...base, nongli, options:{castMode:"number", numberValue:"123456"}}}} onWorkspaceChange={update} />);
  fireEvent.change(screen.getByRole("textbox", {name:"六爻报数"}), {target:{value:"123457"}});
  expect(update.mock.calls.at(-1)?.[0]).toMatchObject({nongli, options:{castMode:"number", numberValue:"123457"}});
});

it("损坏的冻结卦不作为有效结果，重新输入后可恢复", async () => {
  const update = vi.fn();
  render(<LiuYaoNativeBoard chart={{params:{...base, options:{castMode:"number", numberValue:"123456", liuyaoFrozenCast:"{损坏"}}}} onWorkspaceChange={update} />);
  expect(screen.getAllByText(/已保存卦象无效/).length).toBeGreaterThan(0);
  expect(resolveTechniqueSnapshot("sixyao")).toBeNull();
  fireEvent.change(screen.getByRole("textbox", {name:"六爻报数"}), {target:{value:"123457"}});
  expect(update.mock.calls[0][0].options.liuyaoFrozenCast).toBeUndefined();
  await waitFor(() => expect(resolveTechniqueSnapshot("sixyao")).not.toBeNull());
});
});
