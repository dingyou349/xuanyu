import {afterEach,beforeEach,describe,expect,it,vi} from "vitest";
import {cleanup,fireEvent,render,screen,waitFor} from "@testing-library/react";
import source from "../../rust/horosa-shusuan/test-data/shusuan-zhengchuan-liuqin-xingshi-birth-source-oracle.json";
const bridge=vi.hoisted(()=>({invokeChartRpc:vi.fn()}));
vi.mock("../src/platform/tauriBridge",()=>({
 invokeChartRpc:bridge.invokeChartRpc
}));
import {LiuqinXingshiSection} from "../src/renderers/shusuan/LiuqinXingshiSection";
type Case=(typeof source.cases)[number];
function response(row:Case){
 return {ResultCode:0,completeShusuanReportAvailable:false,
  Result:{school:"zhengchuan-liuqin",operation:"xingshiFromBirth",
    originalSource:"zhengchuanLiuqinLocal.js",completeLiuqinAvailable:false,
    value:{birthPillars:row.birthPillars,xingshi:row.expected}}};
}
const draw=(row:Case)=>render(<LiuqinXingshiSection params={row.birth}
 dateStr={row.birth.date} timeStr={row.birth.time} gender={row.birth.gender===0?"female":"male"}
 zone={row.birth.zone}/>);
beforeEach(()=>{bridge.invokeChartRpc.mockClear();});
afterEach(()=>{cleanup();vi.resetAllMocks();});
describe("神数正传范围秘音妻姓 Rust 生辰全链",()=>{
 it("shows exact source unique surname with original six-plus algorithm steps",async()=>{
   const row=source.cases[4]!;
   expect(row.expected.xingshi).toBe("金");
   bridge.invokeChartRpc.mockResolvedValueOnce(response(row));
   draw(row);
   fireEvent.click(screen.getByRole("button",{name:"使用 Rust 原生推算妻姓秘音"}));
   await waitFor(()=>expect(bridge.invokeChartRpc).toHaveBeenCalledWith("shusuan/zhengchuan-liuqin",{
      params:{operation:"xingshiFromBirth",birth:expect.objectContaining({
       date:row.birth.date,time:row.birth.time,zone:row.birth.zone,gender:row.birth.gender,
       timeAlg:row.birth.timeAlg
      })}
   }));
   const result=await screen.findByLabelText("六亲妻姓推演结果");
   expect(result.textContent).toContain("唯一候选 金");
   expect(result.textContent).toContain(String(row.expected.total));
   for(const st of row.expected.steps){expect(result.textContent).toContain(st.label);}
   expect(result.textContent).toContain(row.expected.chengShuNote!);
 });
 it("source Yin-branch explicitly remains unsupported, never fabricates surname",async()=>{
   const row=source.cases[0]!;
   expect(row.expected.missing).toBeTruthy();
   bridge.invokeChartRpc.mockResolvedValueOnce(response(row));
   draw(row);fireEvent.click(screen.getByRole("button",{name:"使用 Rust 原生推算妻姓秘音"}));
   const result=await screen.findByLabelText("六亲妻姓推演结果");
   expect(result.textContent).toContain(row.expected.missing!);
   expect(result.textContent).toContain("未载此格");
   expect(result.textContent).not.toContain("唯一候选");
 });
 it("rejects forged output with one alleged surname but zero original candidates",async()=>{
   const row=source.cases[4]!;
   const forged=response(row);
   bridge.invokeChartRpc.mockResolvedValueOnce({...forged,Result:{...forged.Result,
      value:{...forged.Result.value,xingshi:{...row.expected,candidates:[]}}}});
   draw(row);fireEvent.click(screen.getByRole("button",{name:"使用 Rust 原生推算妻姓秘音"}));
   await waitFor(()=>expect(screen.getByRole("alert").textContent).toContain("数据不完整"));
   expect(screen.queryByLabelText("六亲妻姓推演结果")).toBeNull();
 });
 it("网页环境不设 Tauri 硬门，仍经生产 chart_rpc 通道取妻姓秘音",async()=>{
   const row=source.cases[4]!;
   bridge.invokeChartRpc.mockResolvedValueOnce(response(row));
   draw(row);fireEvent.click(screen.getByRole("button",{name:"使用 Rust 原生推算妻姓秘音"}));
   await waitFor(()=>expect(bridge.invokeChartRpc).toHaveBeenCalledTimes(1));
   expect(bridge.invokeChartRpc).toHaveBeenCalledWith("shusuan/zhengchuan-liuqin",
     expect.objectContaining({params:expect.objectContaining({operation:"xingshiFromBirth"})}));
   expect(await screen.findByLabelText("六亲妻姓推演结果")).toBeTruthy();
 });
});
