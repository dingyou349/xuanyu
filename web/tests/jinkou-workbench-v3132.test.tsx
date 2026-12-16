import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { JinKouBoard } from "../src/renderers/jinkou/JinKouBoard";
import { sanitizeCalculateBody } from "../src/platform/calculateContractParams";
import { calculateChartNative } from "../src/platform/tauriBridge";
import { loadTechniqueSnapshot } from "../src/ai/techniqueSnapshots";

const invoke = vi.hoisted(() => vi.fn());
vi.mock("@tauri-apps/api/core", () => ({ invoke }));
vi.mock("../src/components/time/TimePlaceControls", async importOriginal => {
  const original = await importOriginal<typeof import("../src/components/time/TimePlaceControls")>();
  return { ...original, TimePlaceControls: ({label,value,onChange,onApply}:any) => <>
    <button type="button" onClick={() => onChange({
      ...value, date:"1990-01-02", time:"13:00:00", latitude:51.5, longitude:-0.12, zone:"+00:00", cityName:"伦敦"
    }, "edit")}>{label === "金口诀" ? "选择测试课时" : "选择测试出生时间"}</button>
    {label === "金口诀" && <button type="button" onClick={() => onChange({
      ...value, date:"2001-02-03", time:"13:14:15", latitude:51.5, longitude:-0.12, zone:"+00:00", cityName:"伦敦"
    }, "location")}>提交测试地点</button>}
    {label !== "金口诀" && <button type="button" onClick={() => onApply?.(value)}>确认测试出生时间</button>}
  </> };
});
const params = {date:"1990-01-01",time:"12:00:00",zone:"+08:00",latitude:30,longitude:120,
  gender:"male", cityName:"测试", options:{difen:"auto",yuejiang:"auto",zhanshi:"auto",timeBasis:"direct",
    after23NewDay:true,lateZiHourUseNextDay:true}};
const result = {difen:"午",yuejiang:"丑",zhanshi:"午",ganzhi:{year:"己巳",month:"丙子",day:"丙寅",time:"甲午"},
  rows:[{label:"人元",ganZhi:"甲",content:"甲",element:"木",power:"旺",isYong:true},
    {label:"贵神",ganZhi:"丙寅",content:"寅",element:"木",power:"相"},
    {label:"将神",ganZhi:"丁卯",content:"卯",element:"木",power:"相"},
    {label:"地分",ganZhi:"午",content:"午",element:"火",power:"休"}]};
afterEach(() => { delete (window as any).__TAURI_INTERNALS__; delete (window as any).__TAURI__; vi.clearAllMocks(); });

const choose = async (label: string, option: string) => {
  fireEvent.click(screen.getByRole("combobox", { name: label }));
  const item = await screen.findByRole("option", { name: option });
  fireEvent.pointerDown(item, { pointerType: "mouse" });
  fireEvent.click(item);
};

describe("金口诀工作台", () => {
  it("选择起课地点立即提交所选时地，出生资料仍需单独确认", () => {
    const recalculate = vi.fn();
    const sync = vi.fn();
    render(<JinKouBoard chartParams={params} result={result} sourceChart={{kind:"jinkou",params,result}}
      onRecalculate={recalculate} onWorkspaceOptionsChange={sync}/>);
    fireEvent.click(screen.getByRole("button", { name:"提交测试地点" }));
    expect(recalculate).toHaveBeenCalledWith(expect.objectContaining({date:"2001-02-03",time:"13:14:15",
      zone:"+00:00",latitude:51.5,longitude:-0.12,cityName:"伦敦"}));
    recalculate.mockClear();
    fireEvent.click(screen.getByRole("button", { name:"选择测试出生时间" }));
    expect(recalculate).not.toHaveBeenCalled();
    expect(sync.mock.calls.some(([options]: any[]) => Boolean(options.jinkouBirth))).toBe(false);
    fireEvent.click(screen.getByRole("button", { name:"确认测试出生时间" }));
    expect(sync).toHaveBeenCalledWith(expect.objectContaining({ jinkouBirth: expect.stringContaining("1990-01-02") }));
  });

  it("上一课仍在计算时可以继续调整起课时间，提交新的时地", () => {
    const recalculate = vi.fn();
    render(<JinKouBoard chartParams={params} result={result} sourceChart={{kind:"jinkou",params,result}}
      calculating onRecalculate={recalculate} />);
    expect(screen.getByRole("button", {name:"提交测试地点"})).toBeEnabled();
    fireEvent.click(screen.getByRole("button", {name:"提交测试地点"}));
    expect(recalculate).toHaveBeenCalledWith(expect.objectContaining({date:"2001-02-03",zone:"+00:00"}));
  });

  it("提交独立时地、自动和手动分支与时间口径；旧课快照不被草稿重新标记", async () => {
    const recalculate = vi.fn();
    const chart = {kind:"jinkou",params,result};
    render(<JinKouBoard chartParams={params} result={result} sourceChart={chart} onRecalculate={recalculate}/>);
    const snapshot = loadTechniqueSnapshot("jinkou")!.content;
    fireEvent.click(screen.getByRole("button",{name:"选择测试课时"}));
    await choose("金口诀地分", "午");
    await choose("金口诀月将", "亥");
    await choose("金口诀时间基准", "真太阳时");
    await choose("金口诀日界", "0 时换日");
    expect(screen.getByText("参数已变更，当前显示上一课。")).toBeInTheDocument();
    expect(loadTechniqueSnapshot("jinkou")!.content).toBe(snapshot);
    fireEvent.click(screen.getByRole("button",{name:"起课"}));
    const submitted = recalculate.mock.calls[0][0];
    expect(submitted).toMatchObject({technique:"jinkou",date:"1990-01-02",time:"13:00:00",zone:"+00:00",
      latitude:51.5,longitude:-0.12,cityName:"伦敦",options:{difen:"午",yuejiang:"亥",zhanshi:"auto",
        timeBasis:"trueSolar",after23NewDay:false,lateZiHourUseNextDay:true}});
    const clean:any = sanitizeCalculateBody({kind:"jinkou",name:"test",params:submitted});
    expect(clean.params.options).toEqual({ difen:"午", yuejiang:"亥", zhanshi:"auto", timeBasis:"trueSolar",
      after23NewDay:false, lateZiHourUseNextDay:true });
    expect(submitted.options).toHaveProperty("topicKey");
    expect(clean.params.options).not.toHaveProperty("topicKey");
  });
  it("切换来源盘时丢弃前一课草稿", async () => {
    const first={kind:"jinkou",params,result};
    const recalculate=vi.fn();
    const view=render(<JinKouBoard chartParams={params} result={result} sourceChart={first} onRecalculate={recalculate}/>);
    await choose("金口诀地分", "辰");
    const nextParams={...params,date:"2001-02-03",options:{...params.options,difen:"子"}};
    view.rerender(<JinKouBoard chartParams={nextParams} result={result} sourceChart={{kind:"jinkou",params:nextParams,result}} onRecalculate={recalculate}/>);
    expect(screen.getByRole("combobox", { name:"金口诀地分" })).toHaveTextContent("子");
    expect(screen.queryByText("参数已变更，当前显示上一课。")).not.toBeInTheDocument();
  });
  it("恢复同课时保留专题和当前信息页签，新的课不会继承它们", async () => {
    const sync = vi.fn();
    const first = {kind:"jinkou",params,result};
    const view = render(<JinKouBoard chartParams={params} result={result} sourceChart={first}
      onRecalculate={vi.fn()} onWorkspaceOptionsChange={sync}/>);
    await choose("专题", "寻天罡 · 失物");
    fireEvent.click(screen.getByRole("tab", {name:"专题"}));
    const selected = sync.mock.calls.at(-1)?.[0];
    expect(selected).toMatchObject({topicKey:"xuntiangang", jinkouInfoTab:"topic"});
    view.unmount();
    const restoredParams = {...params, options:{...params.options,...selected}};
    const restored = render(<JinKouBoard chartParams={restoredParams} result={result}
      sourceChart={{kind:"jinkou",params:restoredParams,result}} onRecalculate={vi.fn()}/>);
    expect(screen.getByRole("combobox", {name:"专题"})).toHaveTextContent("寻天罡");
    expect(screen.getByRole("tab", {name:"专题"})).toHaveAttribute("aria-selected", "true");
    restored.rerender(<JinKouBoard chartParams={params} result={result} sourceChart={first} onRecalculate={vi.fn()}/>);
    expect(screen.getByRole("combobox", {name:"专题"})).toHaveTextContent("不用");
    expect(screen.getByRole("tab", {name:"概览"})).toHaveAttribute("aria-selected", "true");
  });
  it("Tauri 工作台使用相同的契约", async () => {
    (window as any).__TAURI_INTERNALS__={};
    invoke.mockImplementation(async (_command:string,body:any)=>({...body,result}));
    const response:any=await calculateChartNative({kind:"jinkou",name:"test",params});
    expect(invoke).toHaveBeenCalledWith("calculate_contract_chart",expect.objectContaining({kind:"jinkou",
      params:expect.objectContaining({options:params.options})}));
    expect(response.params.cityName).toBe("测试");
  });
});
