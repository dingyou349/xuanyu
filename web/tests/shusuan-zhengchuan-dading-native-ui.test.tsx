import {afterEach,beforeEach,describe,expect,it,vi} from "vitest";
import {cleanup,fireEvent,render,screen,waitFor} from "@testing-library/react";
import golden from "../../rust/horosa-shusuan/test-data/shusuan-zhengchuan-dading-year-from-birth-original-oracle.json";
const bridge=vi.hoisted(()=>({invokeChartRpc:vi.fn()}));
vi.mock("../src/platform/tauriBridge",()=>({
 invokeChartRpc:bridge.invokeChartRpc
}));
import {DadingNativeYearPanel} from "../src/renderers/shusuan/DadingNativeYearPanel";
const source=golden.cases.find(x=>x.id===0&&x.targetYear===1997)!;
const noPeriod=golden.cases.find(x=>x.id===0&&x.targetYear===Number(source.params.date.slice(0,4))-1)!;
const chart={kind:"zhengchuan",params:source.params,result:{}};
function originalEnvelope(row:typeof source){
 return {ResultCode:0,Result:{school:"zhengchuan-dading",operation:"yearFromBirth",
    value:{derived:row.expected,birthPillars:row.sourcePillars,
       yearChain:row.sourceYear,fullZhengchuanAvailable:false},
    fullZhengchuanAvailable:false},completeShusuanReportAvailable:false};
}
beforeEach(()=>{
 bridge.invokeChartRpc.mockImplementation(async (action:string,payload:any)=>{
   if(action!=="shusuan/zhengchuan-dading")throw Error("Not actual native Dading RPC");
   const row=golden.cases.find(x=>x.id===0&&x.targetYear===payload?.params?.targetYear);
   if(!row)throw Error("No matching original StarQue true birth/year golden");
   return originalEnvelope(row);
 });
});
afterEach(()=>{cleanup();vi.clearAllMocks();});
describe("神数正传·大定星阙真实出生逐年自动起运",()=>{
 const draw=()=>render(<DadingNativeYearPanel chart={chart}
   dateStr={source.params.date} timeStr={source.params.time} gender="male"/>);
 it("calls native Bazi→DaYun/XiaoYun/SuiJun and displays source original seven steps",async()=>{
    draw();
    expect(screen.getByLabelText("大定出生 UTC 时区")).toHaveProperty("value","+08:00");
    expect(screen.queryByLabelText("大定七位策数步骤")).toBeNull();
    fireEvent.change(screen.getByLabelText("大定目标流年"),{target:{value:"1997"}});
    fireEvent.click(screen.getByRole("button",{name:"使用 Rust 原生推算大定流年"}));
    await waitFor(()=>expect(bridge.invokeChartRpc).toHaveBeenCalledTimes(1));
    expect(bridge.invokeChartRpc).toHaveBeenCalledWith("shusuan/zhengchuan-dading",{
       params:{operation:"yearFromBirth",birth:expect.objectContaining({
         date:"1990-05-18",time:"23:30:00",zone:"+08:00",gender:1,
         timeAlg:1,after23NewDay:0,lateZiHourUseNextDay:0
       }),targetYear:1997}});
    const box=await screen.findByLabelText("大定年度推导");
    expect(box.textContent).toContain(String(source.expected.age));
    expect(box.textContent).toContain(source.expected.xiaoyun!);
    expect(box.textContent).toContain(source.expected.suijun!);
    expect(box.textContent).toContain(source.expected.dayun!);
    expect(box.textContent).toContain(String(source.sourceYear?.r45));
    const step=screen.getByLabelText("大定七位策数步骤");
    for(const x of source.sourceYear!.steps){
      expect(step.textContent).toContain(x.label);
      expect(step.textContent).toContain(x.detail);
    }
 });
 it("out-of-range year does not fabricate DaYun and seven-step reading",async()=>{
    draw();
    fireEvent.change(screen.getByLabelText("大定目标流年"),{target:{value:String(noPeriod.targetYear)}});
    fireEvent.click(screen.getByRole("button",{name:"使用 Rust 原生推算大定流年"}));
    const box=await screen.findByLabelText("大定年度推导");
    expect(box.textContent).toContain("未命中本机小运/大运时间表");
    expect(screen.queryByLabelText("大定七位策数步骤")).toBeNull();
 });
 it("网页环境不设 Tauri 硬门，仍经生产 chart_rpc 通道推算大定流年",async()=>{
    draw();fireEvent.change(screen.getByLabelText("大定目标流年"),{target:{value:"1997"}});
    fireEvent.click(screen.getByRole("button",{name:"使用 Rust 原生推算大定流年"}));
    await waitFor(()=>expect(bridge.invokeChartRpc).toHaveBeenCalledTimes(1));
    expect(bridge.invokeChartRpc).toHaveBeenCalledWith("shusuan/zhengchuan-dading",
      expect.objectContaining({params:expect.objectContaining({operation:"yearFromBirth",targetYear:1997})}));
    expect(await screen.findByLabelText("大定年度推导")).toBeTruthy();
 });
 it("rejects a fabricated successful RPC missing its real seven-position chain",async()=>{
    bridge.invokeChartRpc.mockResolvedValueOnce({...originalEnvelope(source),
      Result:{...originalEnvelope(source).Result,
        value:{...originalEnvelope(source).Result.value,
          yearChain:{steps:[],items:[],r45:1}}}});
    draw();fireEvent.change(screen.getByLabelText("大定目标流年"),{target:{value:"1997"}});
    fireEvent.click(screen.getByRole("button",{name:"使用 Rust 原生推算大定流年"}));
    await waitFor(()=>expect(screen.getByRole("alert").textContent).toContain("结构不完整"));
    expect(screen.queryByLabelText("大定七位策数步骤")).toBeNull();
 });
});
