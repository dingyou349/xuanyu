import { chooseSelectOption } from "./helpers/select";
import {afterEach,beforeEach,describe,expect,it,vi} from "vitest";
import {cleanup,fireEvent,render,screen,waitFor} from "@testing-library/react";
import source from "./fixtures/heluo-native-period-original-ui.json";
const bridge=vi.hoisted(()=>({
  invokeChartRpc:vi.fn(),
  copyToClipboard:vi.fn(async()=>true),
}));
vi.mock("../src/platform/tauriBridge",()=>({
  invokeChartRpc:bridge.invokeChartRpc,
  copyToClipboard:bridge.copyToClipboard,
}));
import {HeluoNativePeriodPanel,readHeluoFourPillars} from "../src/renderers/shusuan/HeluoNativePeriodPanel";
import {ShuSuanBoard} from "../src/renderers/ShuSuanBoard";
const golden=source.snapshots;
const base=golden[0]!.request;
const chart={kind:"heluo",params:{
  date:"1804-02-17",time:"08:23:00",fourPillars:base.fourPillars
},result:{}};
const renderNative=()=>render(<HeluoNativePeriodPanel
   chart={chart} dateStr="1804-02-17" gender="male"
   ziShuMode={base.opts.ziShuMode}/>);
const getButton=()=>screen.getByRole("button",{name:"使用 Rust 原生排盘"});
const resolveGolden=(payload:any)=>{
  const period=payload?.params?.period||{};
  const match=golden.find(g=>g.request.period.segmentIndex===period.segmentIndex
    &&g.request.period.yearIndex===period.yearIndex
    &&g.request.period.month===period.month&&g.request.period.day===period.day);
  if(!match)throw new Error("No actual original 星阙 source UI case for "+JSON.stringify(period));
  return match.response;
};
beforeEach(()=>{
  bridge.copyToClipboard.mockResolvedValue(true);
  bridge.invokeChartRpc.mockImplementation(async(_:string,payload:any)=>resolveGolden(payload));
});
afterEach(()=>{cleanup();vi.clearAllMocks();});
describe("河洛理数 native-only embedded dynamic period",()=>{
  it("reads only valid complete four pillars; rejects guessed/calendar-only data",()=>{
    expect(readHeluoFourPillars({params:{fourPillars:base.fourPillars}})).toEqual(base.fourPillars);
    expect(readHeluoFourPillars({params:{date:"2026-02-17"}}))
      .toEqual({year:"",month:"",day:"",hour:""});
    expect(readHeluoFourPillars({params:{fourPillars:{year:"甲丑",month:"甲乙"}}}).year).toBe("");
  });
  it("native request actually receives all settings and renders real source month/day text",async()=>{
    renderNative();
    expect(screen.getByText(/尚无本次参数对应的真实 Rust/)).toBeDefined();
    fireEvent.click(getButton());
    await waitFor(()=>expect(bridge.invokeChartRpc).toHaveBeenCalledTimes(1));
    const [action,args]=bridge.invokeChartRpc.mock.calls[0]!;
    expect(action).toBe("shusuan/heluo-select-period");
    expect(args.params.fourPillars).toEqual(base.fourPillars);
    expect(args.params.opts).toEqual(expect.objectContaining({
       ziShuMode:base.opts.ziShuMode,jiGongMode:"manualSanYuan",
       zhiZunEnabled:true,pureGanKunVariant:"current",
       liuNianStep2:"ying",liuYueMode:"ying"}));
    expect(args.params.period).toEqual({segmentIndex:0,yearIndex:0,month:1,day:1});
    await waitFor(()=>expect(screen.getAllByText(golden[4]!.response.Result.selected.day.gua,{exact:false}).length).toBeGreaterThan(0));
    expect(screen.getByRole("heading",{name:/河洛理数/})).toBeDefined();
    expect(screen.getByText(golden[4]!.response.Result.texts.day.yao.yaoci,{exact:false})).toBeDefined();
  });
  it("changes month/day and invokes native again; does not reuse old reading or verses",async()=>{
    renderNative();fireEvent.click(getButton());
    await waitFor(()=>expect(bridge.invokeChartRpc).toHaveBeenCalledTimes(1));
    chooseSelectOption("流年", /2虚岁 · 1805年/);
    await waitFor(()=>expect(bridge.invokeChartRpc).toHaveBeenCalledTimes(2));
    chooseSelectOption("流月", /^2月/);
    await waitFor(()=>expect(bridge.invokeChartRpc).toHaveBeenCalledTimes(3));
    await waitFor(()=>expect(screen.getByText(golden[1]!.response.Result.texts.day.yao.yaoci,{exact:false})).toBeDefined());
    chooseSelectOption("流日", /^第7日/);
    await waitFor(()=>expect(bridge.invokeChartRpc).toHaveBeenCalledTimes(4));
    expect(bridge.invokeChartRpc.mock.calls[3]![1].params.period)
      .toEqual({segmentIndex:0,yearIndex:1,month:2,day:7});
    await waitFor(()=>expect(screen.getByText(golden[2]!.response.Result.texts.day.yao.yaoci,{exact:false})).toBeDefined());
    chooseSelectOption("条文层级", "流年");
    expect(screen.getByText(golden[2]!.response.Result.texts.year.yao.yaoci,{exact:false})).toBeDefined();
    await waitFor(()=>expect(bridge.invokeChartRpc).toHaveBeenCalledTimes(4));
    expect(screen.getByText(/不会以节录冒充完整报告/)).toBeDefined();
    fireEvent.click(screen.getByRole("button",{name:"复制选定四级卦爻节录"}));
    await waitFor(()=>expect(bridge.copyToClipboard).toHaveBeenCalledWith(
      expect.stringContaining(golden[2]!.response.Result.texts.year.yao.yaoci)));
  });
  it("web environment keeps the production chart_rpc path; invalid four pillars stay disabled",async()=>{
    renderNative();
    fireEvent.click(getButton());
    await waitFor(()=>expect(bridge.invokeChartRpc).toHaveBeenCalledTimes(1));
    expect(bridge.invokeChartRpc.mock.calls[0]![0]).toBe("shusuan/heluo-select-period");
    cleanup();
    render(<HeluoNativePeriodPanel chart={{params:{date:"2003-11-28"}}}
      dateStr="2003-11-28" gender="female" ziShuMode="pair"/>);
    expect(getButton().hasAttribute("disabled")).toBe(true);
    expect(screen.getByText(/自动起盘需要完整出生时刻/)).toBeDefined();
  });
  it("rejects malformed success envelopes instead of displaying fabricated results",async()=>{
    bridge.invokeChartRpc.mockResolvedValueOnce({ResultCode:0,Result:{selected:{},daYun:{all:[]}}});
    renderNative();fireEvent.click(getButton());
    await waitFor(()=>expect(screen.getByRole("alert").textContent).toContain("返回结构不完整"));
    expect(screen.getByText(/尚无本次参数对应的真实 Rust/)).toBeDefined();
  });
  it("ignores a slow obsolete native response after changing a month",async()=>{
    let resolveOld:((value:unknown)=>void)|undefined;
    bridge.invokeChartRpc.mockImplementation(async(_action:string,payload:any)=>{
      const p=payload.params.period;
      if(p.yearIndex===1 && p.month===2){
        return await new Promise(resolve=>{resolveOld=resolve;});
      }
      return resolveGolden(payload);
    });
    renderNative();
    fireEvent.click(getButton());
    await waitFor(()=>expect(bridge.invokeChartRpc).toHaveBeenCalledTimes(1));
    chooseSelectOption("流年", /2虚岁 · 1805年/);
    await waitFor(()=>expect(bridge.invokeChartRpc).toHaveBeenCalledTimes(2));
    chooseSelectOption("流月", /^2月/);
    await waitFor(()=>expect(bridge.invokeChartRpc).toHaveBeenCalledTimes(3));
    chooseSelectOption("流月", /^1月/);
    await waitFor(()=>expect(bridge.invokeChartRpc).toHaveBeenCalledTimes(4));
    await waitFor(()=>expect(screen.getAllByText(
      golden[0]!.response.Result.selected.day.gua,{exact:false}).length).toBeGreaterThan(0));
    resolveOld?.(golden[1]!.response);
    await waitFor(()=>expect(screen.getByRole("combobox",{name:"流月"})).toHaveTextContent(/^1月/));
    expect(screen.getAllByText(golden[0]!.response.Result.selected.day.gua,{exact:false}).length)
      .toBeGreaterThan(0);
  });  it("opens native Heluo panel through the existing nine-technique navigation without new route",()=>{
    render(<ShuSuanBoard chart={{kind:"shaozi",params:chart.params,result:{}}}/>);
    // 邵子神数分支已挂载其真实原生面板；再切河洛理数打开既有九技法导航内的河洛面板
    expect(screen.getByLabelText("邵子神数盘面")).toBeDefined();
    const tab=screen.getByRole("tab",{name:"河洛理数"});
    fireEvent.click(tab);
    expect(screen.getByLabelText("河洛理数原生选运")).toBeDefined();
    expect(screen.queryByRole("status",{name:"数算原生后端状态"})).toBeNull();
    expect(screen.getAllByLabelText("五寄中宫").length).toBe(1);
  });  it("is embedded inside the existing ShuSuanBoard route, not a second workspace",()=>{
    render(<ShuSuanBoard chart={chart}/>);
    expect(screen.getByLabelText("河洛理数原生选运")).toBeDefined();
    expect(screen.getByLabelText("十二大限")).toBeDefined();
    expect(screen.queryByRole("status",{name:"数算原生后端状态"})).toBeNull();
    expect(screen.getByRole("navigation",{name:"数算技法导航"})).toBeDefined();
  });
});
