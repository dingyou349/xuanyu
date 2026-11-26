import {beforeEach,afterEach,describe,it,expect,vi} from "vitest";
import {cleanup,fireEvent,render,screen,waitFor} from "@testing-library/react";
import natal from "../../rust/horosa-shusuan/test-data/shusuan-zhengchuan-liuqin-birth-source-oracle.json";
const bridge=vi.hoisted(()=>({invokeChartRpc:vi.fn()}));
vi.mock("../src/platform/tauriBridge",()=>({
 invokeChartRpc:bridge.invokeChartRpc
}));
import {LiuqinNativePanel} from "../src/renderers/shusuan/LiuqinNativePanel";
const sample=natal.cases[0]!;
const chart={params:sample.birth,result:{}};
const payload={ResultCode:0,Result:{school:"zhengchuan-liuqin",operation:"shengxiaoFromBirth",
 completeLiuqinAvailable:false,originalSource:"zhengchuanLiuqinLocal.js",
 value:{birthPillars:sample.birthPillars,lunarMonth:sample.lunarMonth,
 isLeapMonth:sample.isLeapMonth,shengxiao:sample.expected}},
 completeShusuanReportAvailable:false};
const draw=()=>render(<LiuqinNativePanel chart={chart} dateStr={sample.birth.date}
 timeStr={sample.birth.time} gender="male"/>);
beforeEach(()=>{bridge.invokeChartRpc.mockResolvedValue(payload);});
afterEach(()=>{cleanup();vi.resetAllMocks();});
describe("神数正传六亲生肖源原版界面",()=>{
 it("requests real Rust natal Bazi and renders two exact source xun-dun kin",async()=>{
   draw();
   expect(screen.queryByLabelText("六亲生肖盘")).toBeNull();
   fireEvent.click(screen.getByRole("button",{name:"使用 Rust 原生计算六亲生肖"}));
   await waitFor(()=>expect(bridge.invokeChartRpc).toHaveBeenCalledWith("shusuan/zhengchuan-liuqin",{
      params:{operation:"shengxiaoFromBirth",birth:expect.objectContaining({
        date:sample.birth.date,time:sample.birth.time,zone:sample.birth.zone,gender:1,
        timeAlg:sample.birth.timeAlg,after23NewDay:sample.birth.after23NewDay
      })}
   }));
   const out=await screen.findByLabelText("六亲生肖盘");
   expect(out.textContent).toContain(sample.expected.mingGong);
   expect(out.textContent).toContain(sample.expected.items.spouse.dun.shengxiao);
   expect(out.textContent).toContain(sample.expected.items.parent.dun.shengxiao);
   expect(out.textContent).toContain(sample.expected.items.spouse.dun.hitGz);
   expect(out.textContent).toContain(sample.expected.items.parent.dun.hitGz);
   for(const item of sample.expected.steps){
      expect(out.textContent).toContain(item.label);
   }
 });
 it("rejects fake complete source objects without genuine XunDun fields",async()=>{
   bridge.invokeChartRpc.mockResolvedValueOnce({...payload,Result:{...payload.Result,
      value:{...payload.Result.value,shengxiao:{...payload.Result.value.shengxiao,
        items:{...sample.expected.items,spouse:{...sample.expected.items.spouse,dun:{}}}}}}});
   draw();fireEvent.click(screen.getByRole("button",{name:"使用 Rust 原生计算六亲生肖"}));
   await waitFor(()=>expect(screen.getByRole("alert").textContent).toContain("结构不完整"));
   expect(screen.queryByLabelText("六亲生肖盘")).toBeNull();
 });
 it("网页环境不设 Tauri 硬门，仍经生产 chart_rpc 通道取原生六亲",async()=>{
   draw();fireEvent.click(screen.getByRole("button",{name:"使用 Rust 原生计算六亲生肖"}));
   await waitFor(()=>expect(bridge.invokeChartRpc).toHaveBeenCalledTimes(1));
   expect(bridge.invokeChartRpc).toHaveBeenCalledWith("shusuan/zhengchuan-liuqin",
     expect.objectContaining({params:expect.objectContaining({operation:"shengxiaoFromBirth"})}));
   expect(await screen.findByLabelText("六亲生肖盘")).toBeTruthy();
 });
});
