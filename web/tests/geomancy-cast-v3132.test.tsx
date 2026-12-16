import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, act } from "@testing-library/react";
import { GeoMancySettings } from "../src/renderers/geomancy/GeomancySettings";
import { GeoMancyBoard } from "../src/renderers/geomancy/GeomancyBoard";
import { __resetTechniqueSnapshots, resolveTechniqueSnapshot } from "../src/ai/techniqueSnapshots";
import { sanitizeCalculateBody } from "../src/platform/calculateContractParams";

vi.mock("../src/components/shared", async (original) => {
  const actual = await original<typeof import("../src/components/shared")>();
  return { ...actual, FieldSelect: ({ label, ariaLabel, value, options, onChange, disabled }: any) =>
    <label>{label}<select aria-label={ariaLabel || label} value={value} disabled={disabled} onChange={event => onChange(event.target.value)}>
      {options.map((option: any) => <option key={option.value} value={option.value} disabled={option.disabled}>{option.label}</option>)}
    </select></label> };
});
vi.mock("../src/renderers/shared/DivinationTimeField", () => ({ DivinationTimeField: ({onCommit}: any) =>
  <div><button type="button" aria-label="测试设置时间" onClick={() => onCommit({date:"2026-11-06",time:"14:08:39",zone:"+08:00"})}>设置时间</button>
    <button type="button" aria-label="测试再次设置时间" onClick={() => onCommit({date:"2026-11-06",time:"14:12:39",zone:"+08:00"})}>再次设置时间</button></div> }));
vi.mock("../src/components/CityPickerModal", () => ({ CityPickerModal: ({onConfirm}: any) =>
  <button type="button" onClick={() => onConfirm({city:"伦敦",fullName:"伦敦",latitude:51.5,longitude:-0.12,zone:"+00:00"})}>选择伦敦</button> }));

const numbers = "1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16";
const fig = { nameZh:"道路", nameEn:"Via", dots:[1,1,1,1] };
const recordedSeed = `tr1-${"40".repeat(192)}`;
const reading = (method="manual", seed: string | number = 19900101) => ({
  seed, question:"测试", profileId:"european_classical", questionType:"custom", primaryHouse:1,
  figures16:Array.from({length:16},()=>fig),
  settings:{ cast_method:method, cast_numbers:method === "numbers" ? numbers.split(" ").map(Number) : null,
    direction:"LTR", mark_style:"dots", reconciler:true },
});
const chart = (r=reading()) => ({kind:"geomancy", name:"测试", params:{date:"1990-01-01",time:"12:00:00",zone:"+08:00",
  latitude:31.2,longitude:121.4,cityName:"上海",options:{seed:r.seed,question:"测试",...(r.settings.cast_method === "numbers" ? {castMethod:"numbers",castNumbers:numbers} : {})}},result:{reading:r}} as any);
afterEach(() => { cleanup(); __resetTechniqueSnapshots(); vi.restoreAllMocks(); vi.useRealTimers(); });

describe("地占起卦法与独立时间地点", () => {
  it("外部时间步进合并连续修改，确定立即应用且保留当前盘", () => {
    vi.useFakeTimers();
    const r = reading(), recalculate = vi.fn();
    render(<GeoMancySettings chart={chart(r)} reading={r} onRecalculate={recalculate} />);
    fireEvent.click(screen.getByRole("button", { name:"地占时间向前" }));
    fireEvent.change(screen.getByLabelText("地占时间步长"), { target:{ value:"1h" } });
    fireEvent.click(screen.getByRole("button", { name:"地占时间向后" }));
    expect(recalculate).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name:"确定" }));
    expect(recalculate).toHaveBeenCalledTimes(1);
    expect(recalculate).toHaveBeenLastCalledWith(expect.objectContaining({date:"1990-01-01", time:"12:56:00",
      options:expect.objectContaining({seed:19900101})}));
    act(() => vi.advanceTimersByTime(400));
    expect(recalculate).toHaveBeenCalledTimes(1);
  });

  it("此刻按所选时区更新，并展示地点经纬度", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-06T14:08:39Z"));
    const r = reading(), recalculate = vi.fn();
    render(<GeoMancySettings chart={chart(r)} reading={r} onRecalculate={recalculate} />);
    expect(screen.getByRole("button", {name:"选择地点"})).toHaveTextContent("121°24′E · 31°12′N");
    fireEvent.click(screen.getByRole("button", {name:"此刻"}));
    act(() => vi.advanceTimersByTime(400));
    expect(recalculate).toHaveBeenLastCalledWith(expect.objectContaining({date:"2026-11-06",time:"22:08:39",zone:"+08:00"}));
  });

  it("问题在失焦时随本盘更新；立即起盘时只提交新盘", () => {
    vi.useFakeTimers();
    const r = reading(), recalculate = vi.fn();
    render(<GeoMancySettings chart={chart(r)} reading={r} onRecalculate={recalculate} />);
    const question = screen.getByLabelText("所问");
    fireEvent.change(question, {target:{value:"新的问题"}});
    fireEvent.blur(question);
    act(() => vi.advanceTimersByTime(0));
    expect(recalculate).toHaveBeenCalledTimes(1);
    expect(recalculate).toHaveBeenLastCalledWith(expect.objectContaining({options:expect.objectContaining({seed:19900101, question:"新的问题"})}));
    recalculate.mockClear();
    fireEvent.change(question, {target:{value:"再次修改"}});
    fireEvent.blur(question);
    fireEvent.click(screen.getByRole("button", {name:"起盘"}));
    act(() => vi.advanceTimersByTime(0));
    expect(recalculate).toHaveBeenCalledTimes(1);
    expect(recalculate).toHaveBeenLastCalledWith(expect.objectContaining({options:expect.objectContaining({question:"再次修改"})}));
  });

  it("起卦和传本设置分组可折叠，展开后保留未提交的种子", () => {
    const r = reading(), recalculate = vi.fn();
    render(<GeoMancySettings chart={chart(r)} reading={r} onRecalculate={recalculate} />);
    fireEvent.change(screen.getByLabelText("手工种子"), {target:{value:"42"}});
    const toggle = screen.getByRole("button", {name:"起卦选项"});
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("textbox", {name:"手工种子"})).toBeNull();
    fireEvent.click(toggle);
    expect(screen.getByLabelText("手工种子")).toHaveValue("42");
    expect(recalculate).not.toHaveBeenCalled();
  });

  it("新起盘取得新种子，清除旧报数，并保留所选起卦法", () => {
    vi.spyOn(globalThis.crypto, "getRandomValues").mockImplementation((target: any) => target.fill(64));
    const r=reading("numbers"), current=chart(r), recalculate=vi.fn();
    render(<GeoMancySettings chart={current} reading={r} onRecalculate={recalculate} />);
    fireEvent.change(screen.getByLabelText("起卦法"), {target:{value:"dice"}});
    expect(recalculate).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button",{name:"起盘"}));
    expect(recalculate).toHaveBeenCalledWith(expect.objectContaining({options:expect.objectContaining({
      seed:recordedSeed,castMethod:"dice",castNumbers:undefined,question:"测试"})}));
    const body=sanitizeCalculateBody({kind:"geomancy",params:recalculate.mock.calls[0][0]}) as any;
    expect(body.params.options.castMethod).toBe("dice");
    expect(body.params.options).not.toHaveProperty("castNumbers");
  });

  it("手工零种子及报数可复现；设置重算使用上次成功盘而非未提交的报数草稿", () => {
    const r=reading("numbers"), current=chart(r), recalculate=vi.fn();
    render(<GeoMancySettings chart={current} reading={r} onRecalculate={recalculate} />);
    fireEvent.change(screen.getByLabelText("报数（十六个）"),{target:{value:"2 2 2"}});
    fireEvent.change(screen.getByLabelText("读取范围"),{target:{value:"L4"}});
    expect(recalculate).toHaveBeenLastCalledWith(expect.objectContaining({options:expect.objectContaining({
      seed:19900101,castMethod:"numbers",castNumbers:numbers,readingScope:"L4"})}));
    fireEvent.click(screen.getByRole("button",{name:"起盘"}));
    expect(screen.getByRole("alert")).toHaveTextContent("十六个有效的正整数");
    fireEvent.change(screen.getByLabelText("起卦法"),{target:{value:"manual"}});
    fireEvent.change(screen.getByLabelText("手工种子"),{target:{value:"0"}});
    fireEvent.click(screen.getByRole("button",{name:"起盘"}));
    expect(recalculate).toHaveBeenLastCalledWith(expect.objectContaining({options:expect.objectContaining({seed:0,castMethod:"manual",castNumbers:undefined})}));
  });

  it("时间改变后锁定当前盘重算；时间起卦以选定年月日时分生成种子", () => {
    vi.useFakeTimers();
    const r=reading(), current=chart(r), recalculate=vi.fn();
    render(<GeoMancySettings chart={current} reading={r} onRecalculate={recalculate} />);
    fireEvent.change(screen.getByLabelText("起卦法"),{target:{value:"time_seed"}});
    fireEvent.click(screen.getByRole("button",{name:"测试设置时间"}));
    expect(recalculate).not.toHaveBeenCalled();
    act(()=>vi.advanceTimersByTime(400));
    expect(recalculate).toHaveBeenLastCalledWith(expect.objectContaining({date:"2026-11-06",time:"14:08:39",zone:"+08:00",options:expect.objectContaining({seed:19900101})}));
    fireEvent.click(screen.getByRole("button",{name:"起盘"}));
    expect(recalculate).toHaveBeenLastCalledWith(expect.objectContaining({date:"2026-11-06",options:expect.objectContaining({seed:463577761,castMethod:"time",castNumbers:undefined})}));
  });

  it("地点单独选择并按原种子重算，不改写主档案", () => {
    vi.useFakeTimers();
    const r=reading(), current=chart(r), recalculate=vi.fn();
    render(<GeoMancySettings chart={current} reading={r} onRecalculate={recalculate} />);
    fireEvent.click(screen.getByRole("button",{name:"选择地点"}));
    fireEvent.click(screen.getByRole("button",{name:"选择伦敦"}));
    act(()=>vi.advanceTimersByTime(400));
    expect(recalculate).toHaveBeenLastCalledWith(expect.objectContaining({latitude:51.5,longitude:-0.12,zone:"+00:00",time:"12:00:00",cityName:"伦敦",options:expect.objectContaining({seed:19900101})}));
    expect(current.params.cityName).toBe("上海");
  });

  it("起新盘在途时保留时间编辑，并在新盘到达后按新种子重算最新时间", () => {
    vi.useFakeTimers();
    vi.spyOn(globalThis.crypto, "getRandomValues").mockImplementation((target: any) => target.fill(64));
    const current=chart(), recalculate=vi.fn();
    const view=render(<GeoMancyBoard chart={current} result={current.result} onRecalculate={recalculate} />);
    fireEvent.change(screen.getByLabelText("起卦法"),{target:{value:"dice"}});
    fireEvent.click(screen.getByRole("button",{name:"起盘"}));
    view.rerender(<GeoMancyBoard chart={current} result={current.result} calculating onRecalculate={recalculate} />);
    const nextTime=screen.getByRole("button",{name:"测试再次设置时间"});
    nextTime.focus(); fireEvent.click(nextTime);
    expect(nextTime).toHaveFocus();
    act(()=>vi.advanceTimersByTime(400));
    expect(recalculate).toHaveBeenCalledTimes(1);
    const next=chart(reading("dice",recordedSeed));
    next.params.options.castMethod="dice";
    view.rerender(<GeoMancyBoard chart={next} result={next.result} onRecalculate={recalculate} />);
    expect(recalculate).toHaveBeenCalledTimes(2);
    expect(recalculate).toHaveBeenLastCalledWith(expect.objectContaining({date:"2026-11-06",time:"14:12:39",
      options:expect.objectContaining({seed:recordedSeed,castMethod:"dice"})}));
  });

  it("上一请求先完成时，等待中的时间仍不应作为已完成盘供 AI 使用", () => {
    vi.useFakeTimers();
    const current=chart(), recalculate=vi.fn();
    const view=render(<GeoMancyBoard chart={current} result={current.result} onRecalculate={recalculate} />);
    fireEvent.click(screen.getByRole("button",{name:"起盘"}));
    view.rerender(<GeoMancyBoard chart={current} result={current.result} calculating onRecalculate={recalculate} />);
    fireEvent.click(screen.getByRole("button",{name:"测试再次设置时间"}));
    const next=chart(reading("manual",987));
    view.rerender(<GeoMancyBoard chart={next} result={next.result} onRecalculate={recalculate} />);
    expect(resolveTechniqueSnapshot("geomancy")).toBeNull();
    expect(screen.getByRole("status")).toHaveTextContent("上一盘");
    act(()=>vi.advanceTimersByTime(400));
    expect(recalculate).toHaveBeenLastCalledWith(expect.objectContaining({time:"14:12:39",options:expect.objectContaining({seed:987})}));
    expect(resolveTechniqueSnapshot("geomancy")).toBeNull();
  });

  it("结果已返回但加载状态尚未结束时更改时间，会沿用刚返回的新盘种子", () => {
    vi.useFakeTimers();
    const current=chart(), recalculate=vi.fn();
    const view=render(<GeoMancyBoard chart={current} result={current.result} onRecalculate={recalculate} />);
    fireEvent.click(screen.getByRole("button",{name:"起盘"}));
    view.rerender(<GeoMancyBoard chart={current} result={current.result} calculating onRecalculate={recalculate} />);
    const next=chart(reading("dice",987));
    next.params.options.castMethod="dice";
    view.rerender(<GeoMancyBoard chart={next} result={next.result} calculating onRecalculate={recalculate} />);
    fireEvent.click(screen.getByRole("button",{name:"测试再次设置时间"}));
    act(()=>vi.advanceTimersByTime(400));
    view.rerender(<GeoMancyBoard chart={next} result={next.result} onRecalculate={recalculate} />);
    expect(recalculate).toHaveBeenCalledTimes(2);
    expect(recalculate).toHaveBeenLastCalledWith(expect.objectContaining({time:"14:12:39",
      options:expect.objectContaining({seed:987,castMethod:"dice"})}));
  });

  it.each([100, 400])("新起盘失败且时间在途中更改时，不以旧盘种子冒充成功（结束于 %i 毫秒）", (elapsed) => {
    vi.useFakeTimers();
    vi.spyOn(globalThis.crypto, "getRandomValues").mockImplementation((target: any) => target.fill(64));
    const current=chart(), recalculate=vi.fn();
    const view=render(<GeoMancyBoard chart={current} result={current.result} onRecalculate={recalculate} />);
    fireEvent.change(screen.getByLabelText("起卦法"),{target:{value:"dice"}});
    fireEvent.click(screen.getByRole("button",{name:"起盘"}));
    view.rerender(<GeoMancyBoard chart={current} result={current.result} calculating onRecalculate={recalculate} />);
    fireEvent.click(screen.getByRole("button",{name:"测试再次设置时间"}));
    act(()=>vi.advanceTimersByTime(elapsed));
    view.rerender(<GeoMancyBoard chart={current} result={current.result} onRecalculate={recalculate} />);
    act(()=>vi.advanceTimersByTime(500));
    expect(recalculate).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("status")).toHaveTextContent("上一盘");
    expect(screen.getByRole("alert")).toHaveTextContent("重新起盘");
    expect(resolveTechniqueSnapshot("geomancy")).toBeNull();
    fireEvent.click(screen.getByRole("button",{name:"起盘"}));
    expect(recalculate).toHaveBeenCalledTimes(2);
    expect(recalculate).toHaveBeenLastCalledWith(expect.objectContaining({time:"14:12:39",
      options:expect.objectContaining({seed:recordedSeed,castMethod:"dice"})}));
  });

  it("报数大于 JavaScript 安全整数时重算仍使用原始十进制文本", () => {
    const large = "9007199254740993 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16";
    const r=reading("numbers"), current=chart(r), recalculate=vi.fn();
    r.settings.cast_numbers=large.split(" ").map(Number);
    current.params.options.castNumbers=large;
    render(<GeoMancySettings chart={current} reading={r} onRecalculate={recalculate} />);
    fireEvent.change(screen.getByLabelText("读取范围"),{target:{value:"L4"}});
    expect(recalculate).toHaveBeenLastCalledWith(expect.objectContaining({options:expect.objectContaining({castNumbers:large})}));
  });

  it("新起盘失败时不把上一盘当作新盘供 AI 使用；新结果到达后恢复", () => {
    const current=chart(), recalculate=vi.fn();
    const view=render(<GeoMancyBoard chart={current} result={current.result} onRecalculate={recalculate} />);
    expect(resolveTechniqueSnapshot("geomancy")).toBeTruthy();
    fireEvent.click(screen.getByRole("button",{name:"起盘"}));
    view.rerender(<GeoMancyBoard chart={current} result={current.result} calculating onRecalculate={recalculate} />);
    view.rerender(<GeoMancyBoard chart={current} result={current.result} onRecalculate={recalculate} />);
    expect(screen.getByRole("status")).toHaveTextContent("上一盘");
    expect(resolveTechniqueSnapshot("geomancy")).toBeNull();
    const next=chart(reading("dice",987));
    view.rerender(<GeoMancyBoard chart={next} result={next.result} onRecalculate={recalculate} />);
    expect(resolveTechniqueSnapshot("geomancy")).toBeTruthy();
    expect(screen.queryByRole("status")).toBeNull();
  });
});

