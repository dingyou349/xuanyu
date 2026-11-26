import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { GeoMancyBoard } from "../src/renderers/mantic/GeoMancyBoard";

vi.mock("../src/components/xq-ui", async (original) => {
  const actual = await original<typeof import("../src/components/xq-ui")>();
  return { ...actual, XQSelect: ({ label, value, options, onChange, disabled }: any) =>
    <label>{label}<select aria-label={label} value={value} disabled={disabled} onChange={(event) => onChange(event.target.value)}>
      {options.map((option: any) => <option key={option.value} value={option.value} disabled={option.disabled}>{option.label}</option>)}
    </select></label> };
});

vi.mock("../src/renderers/horary/DivinationTimeField", () => ({ DivinationTimeField: ({onCommit}: any) =>
  <button type="button" aria-label="历史测试修改时间" onClick={() => onCommit({date:"2026-11-06",time:"14:12:39",zone:"+08:00"})}>修改时间</button> }));

const key = "horosaGeomancyHistory";
const numbers = "9007199254740993 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16";
const figure = { nameZh: "道路", nameEn: "Via", dots: [1, 1, 1, 1] };
function chart(seed: number, options: Record<string, any> = {}) {
  const method = options.castMethod || "manual";
  const result = { reading: {
    seed, question: options.question || "当前问题", questionType: options.questionType || "custom",
    questionTypeZh: "自订问题", primaryHouse: options.quesitedHouse || 1, profileId: options.tradition || "european_classical",
    readingScope: options.readingScope || "L3", zodiacSystem: options.zodiacSystem || "classical",
    judge: figure, ascendantFigure: figure, figures16: Array.from({ length: 16 }, () => figure),
    settings: { cast_method: method, direction: options.direction || "LTR", mark_style: "dots", reconciler: true,
      asc_source: options.ascSource || "h1_figure", house_system: options.houseSystem || "whole_sign", house_projection: options.houseProjection || "sequential" },
  } };
  return { kind: "geomancy", params: { date:"1990-01-01", time:"12:00:00", zone:"+08:00",
    latitude:30, longitude:120, cityName:"杭州", options: { seed, ...options } }, result };
}
function historyTab() { fireEvent.click(screen.getByRole("tab", { name:"历史" })); }
function stored(): any[] { return JSON.parse(localStorage.getItem(key) || "[]"); }

beforeEach(() => { localStorage.clear(); });
afterEach(() => { cleanup(); localStorage.clear(); vi.restoreAllMocks(); vi.useRealTimers(); });

describe("地占历史与回放", () => {
  it("成功盘写入本机历史；同一盘重算更新首条，新盘另存，报数区别和大整数不丢失", () => {
    const recalculate = vi.fn(), initial = chart(0, {castMethod:"numbers", castNumbers:numbers, question:"原问题", direction:"RTL"});
    const view = render(<GeoMancyBoard chart={initial} result={initial.result} onRecalculate={recalculate} />);
    expect(stored()).toHaveLength(1);
    expect(stored()[0]).toMatchObject({ seed:0, castMethod:"numbers", question:"原问题", granular:{direction:"RTL"} });
    expect(stored()[0].castNumbers[0]).toBe("9007199254740993");
    const changed = chart(0, {castMethod:"numbers", castNumbers:numbers, question:"已改问题", direction:"LTR"});
    view.rerender(<GeoMancyBoard chart={changed} result={changed.result} onRecalculate={recalculate} />);
    expect(stored()).toHaveLength(1);
    expect(stored()[0]).toMatchObject({ question:"已改问题", granular:{direction:"LTR"} });
    const other = chart(0, {castMethod:"numbers", castNumbers:numbers.replace("9007199254740993", "9007199254740995"), question:"另一盘"});
    view.rerender(<GeoMancyBoard chart={other} result={other.result} onRecalculate={recalculate} />);
    expect(stored()).toHaveLength(2);
    historyTab();
    expect(screen.getByRole("button", {name:/另一盘/})).toBeEnabled();
    expect(screen.getByRole("button", {name:/已改问题/})).toBeEnabled();
  });

  it("回放参考格式的报数与传本覆盖，清空当前旧覆盖，成功后同步起卦控件", () => {
    localStorage.setItem(key, JSON.stringify([{ question:"历史问题", questionType:"health", questionTypeZh:"健康与疾病", quesitedHouse:6,
      judge:"道路", seed:0, tradition:"arabic_raml", readingScope:"L4", zodiacSystem:"planetary",
      granular:{direction:"RTL", wrapHouses:false, ascSource:"judge_figure"}, turnTo:null, castMethod:"numbers", castNumbers:numbers.split(" "), planetaryChart:false }]));
    const recalculate = vi.fn(), current = chart(42, {castMethod:"dice", reconciler:false, direction:"LTR"});
    const view = render(<GeoMancyBoard chart={current} result={current.result} onRecalculate={recalculate} />);
    historyTab();
    fireEvent.click(screen.getByRole("button", {name:/历史问题/}));
    expect(recalculate).toHaveBeenLastCalledWith(expect.objectContaining({ date:"1990-01-01", time:"12:00:00", zone:"+08:00",
      latitude:30, longitude:120, cityName:"杭州", options:expect.objectContaining({ seed:0, question:"历史问题", questionType:"health", quesitedHouse:6,
        tradition:"arabic_raml", readingScope:"L4", zodiacSystem:"planetary", direction:"RTL", wrapHouses:false, ascSource:"judge_figure",
        reconciler:undefined, castMethod:"numbers", castNumbers:numbers }) }));
    view.rerender(<GeoMancyBoard chart={current} result={current.result} onRecalculate={recalculate} calculating />);
    const restored = chart(0, {castMethod:"numbers", castNumbers:numbers, question:"历史问题", questionType:"health", quesitedHouse:6, tradition:"arabic_raml", readingScope:"L4", zodiacSystem:"planetary", direction:"RTL", wrapHouses:false, ascSource:"judge_figure"});
    view.rerender(<GeoMancyBoard chart={restored} result={restored.result} onRecalculate={recalculate} />);
    expect(screen.getByLabelText("起卦法")).toHaveValue("numbers");
    expect(screen.getByLabelText("手工种子")).toHaveValue("0");
    expect(screen.getByLabelText("报数（十六个）")).toHaveValue(numbers);
    expect(screen.getByLabelText("所问")).toHaveValue("历史问题");
  });

  it("重算失败不会记下旧结果，保留重试，成功返回后才记录", () => {
    localStorage.setItem(key, JSON.stringify([{question:"历史盘",seed:7,castMethod:"manual",granular:{},turnTo:null}]));
    const recalculate = vi.fn(), current = chart(42);
    const view = render(<GeoMancyBoard chart={current} result={current.result} onRecalculate={recalculate} />);
    historyTab(); fireEvent.click(screen.getByRole("button", {name:/历史盘/}));
    view.rerender(<GeoMancyBoard chart={current} result={current.result} calculating onRecalculate={recalculate} />);
    view.rerender(<GeoMancyBoard chart={current} result={current.result} onRecalculate={recalculate} />);
    expect(stored()).toHaveLength(2);
    expect(stored()[0].seed).toBe(42);
    fireEvent.click(screen.getByRole("button", {name:/历史盘/}));
    expect(recalculate).toHaveBeenCalledTimes(2);
    const next = chart(7, {question:"历史盘",castMethod:"manual"});
    view.rerender(<GeoMancyBoard chart={next} result={next.result} onRecalculate={recalculate} />);
    expect(stored()[0]).toMatchObject({seed:7,question:"历史盘"});
  });

  it("回放返回不相符的盘时，不保存或暴露旧盘，可以重试", async () => {
    const { resolveTechniqueSnapshot } = await import("../src/ai/techniqueSnapshots");
    localStorage.setItem(key, JSON.stringify([{question:"目标盘",seed:7,castMethod:"manual",granular:{},turnTo:null}]));
    const current = chart(42), recalculate = vi.fn();
    const view = render(<GeoMancyBoard chart={current} result={current.result} onRecalculate={recalculate} />);
    historyTab(); fireEvent.click(screen.getByRole("button", {name:/目标盘/}));
    view.rerender(<GeoMancyBoard chart={current} result={current.result} calculating onRecalculate={recalculate} />);
    const wrong = chart(8, {question:"别的盘",castMethod:"manual"});
    view.rerender(<GeoMancyBoard chart={wrong} result={wrong.result} onRecalculate={recalculate} />);
    expect(stored().map(row => row.seed)).toEqual([42,7]);
    expect(resolveTechniqueSnapshot("geomancy")).toBeNull();
    fireEvent.click(screen.getByRole("button", {name:/目标盘/}));
    const correct = chart(7, {question:"目标盘",castMethod:"manual"});
    view.rerender(<GeoMancyBoard chart={correct} result={correct.result} onRecalculate={recalculate} />);
    expect(stored()[0]).toMatchObject({seed:7,question:"目标盘"});
    expect(resolveTechniqueSnapshot("geomancy")).toBeTruthy();
  });

  it("缺少当前时地时不可回放", () => {
    localStorage.setItem(key, JSON.stringify([{question:"历史盘",seed:7,castMethod:"manual",granular:{},turnTo:null}]));
    const current = chart(42), recalculate = vi.fn();
    delete (current.params as any).latitude;
    render(<GeoMancyBoard chart={current} result={current.result} onRecalculate={recalculate} />);
    historyTab();
    const row = screen.getByRole("button", {name:/历史盘/});
    expect(row).toBeDisabled();
    expect(within(row).getByText(/当前盘的时间或地点/)).toBeTruthy();
    expect(recalculate).not.toHaveBeenCalled();
  });

  it("回放途中更改时间，等待回放成功后沿用其来源完成重算", () => {
    vi.useFakeTimers();
    localStorage.setItem(key, JSON.stringify([{question:"报数历史",seed:0,castMethod:"numbers",castNumbers:numbers.split(" "),granular:{},turnTo:null}]));
    const current = chart(42, {castMethod:"dice"}), recalculate = vi.fn();
    const view = render(<GeoMancyBoard chart={current} result={current.result} onRecalculate={recalculate} />);
    historyTab(); fireEvent.click(screen.getByRole("button", {name:/报数历史/}));
    view.rerender(<GeoMancyBoard chart={current} result={current.result} calculating onRecalculate={recalculate} />);
    fireEvent.click(screen.getByRole("button", {name:"历史测试修改时间"}));
    act(() => vi.advanceTimersByTime(400));
    const restored = chart(0, {...recalculate.mock.calls[0][0].options});
    view.rerender(<GeoMancyBoard chart={restored} result={restored.result} onRecalculate={recalculate} />);
    expect(recalculate).toHaveBeenCalledTimes(2);
    expect(recalculate).toHaveBeenLastCalledWith(expect.objectContaining({date:"2026-11-06",time:"14:12:39", options:expect.objectContaining({seed:0,castMethod:"numbers",castNumbers:numbers,question:"报数历史"})}));
    expect(stored().map(row => row.seed)).toEqual([42,0]);
    const shifted = chart(0, {...recalculate.mock.calls[1][0].options});
    shifted.params.date="2026-11-06"; shifted.params.time="14:12:39";
    view.rerender(<GeoMancyBoard chart={shifted} result={shifted.result} onRecalculate={recalculate} />);
    expect(screen.getByLabelText("起卦法")).toHaveValue("numbers");
    expect(screen.getByLabelText("手工种子")).toHaveValue("0");
    expect(stored()[0]).toMatchObject({seed:0,question:"报数历史"});
    vi.useRealTimers();
  });

  it("不覆盖损坏的历史，也不伪装写入成功；已有不支持的回放选项保持原文", () => {
    localStorage.setItem(key, "{坏数据");
    const current = chart(5);
    const view = render(<GeoMancyBoard chart={current} result={current.result} onRecalculate={vi.fn()} />);
    expect(localStorage.getItem(key)).toBe("{坏数据");
    historyTab();
    expect(screen.getByText(/历史数据损坏/)).toBeTruthy();
    cleanup();
    const old = {question:"无效转宫历史",seed:5,castMethod:"manual",granular:{},turnTo:13};
    const ambiguous = {question:"不明行星盘",seed:4,castMethod:"manual",granular:{},turnTo:null,planetaryChart:"true"};
    localStorage.setItem(key, JSON.stringify([old, ambiguous]));
    render(<GeoMancyBoard chart={current} result={current.result} onRecalculate={vi.fn()} />);
    historyTab();
    const row = screen.getByRole("button", {name:/无效转宫历史/});
    expect(row).toBeDisabled();
    expect(within(row).getByText(/转宫无效/)).toBeTruthy();
    expect(stored()).toContainEqual(old);
    expect(screen.getByRole("button", {name:/不明行星盘/})).toBeDisabled();
    expect(stored()).toContainEqual(ambiguous);
    view.unmount();
  });

  it("存储不可写时提示未保存；显示最近三十条但保留旧条目", () => {
    const older = Array.from({length:31}, (_, i) => ({question:`旧盘${i}`,seed:i + 1,castMethod:"manual",granular:{},turnTo:null}));
    localStorage.setItem(key, JSON.stringify(older));
    const current = chart(100), recalculate = vi.fn();
    const originalSet = Storage.prototype.setItem;
    const set = vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, name, value) {
      if (name === key) throw new DOMException("full", "QuotaExceededError");
      return Reflect.apply(originalSet, this, [name, value]);
    });
    const view = render(<GeoMancyBoard chart={current} result={current.result} onRecalculate={recalculate} />);
    historyTab();
    expect(screen.getByText(/历史未保存/)).toBeTruthy();
    expect(stored()).toEqual(older);
    set.mockRestore(); view.unmount();
    render(<GeoMancyBoard chart={current} result={current.result} onRecalculate={recalculate} />);
    historyTab();
    expect(stored()).toHaveLength(32);
    expect(stored().at(-1)).toEqual(older.at(-1));
    expect(screen.queryByRole("button", {name:/旧盘30/})).toBeNull();
  });
});
