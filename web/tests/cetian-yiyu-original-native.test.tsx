import React from "react";
import {describe,it,expect,beforeEach,afterEach,vi} from "vitest";
import {fireEvent,render,screen,waitFor} from "@testing-library/react";
import {CetianYiYuPanel} from "../src/renderers/CetianYiYuPanel";
import {isTauri,invokeUniversalBackendRpc} from "../src/platform/tauriBridge";
vi.mock("../src/platform/tauriBridge",()=>({isTauri:vi.fn(),invokeUniversalBackendRpc:vi.fn()}));
afterEach(()=>{vi.unstubAllGlobals()});
beforeEach(()=>{
 vi.resetAllMocks();
 vi.mocked(isTauri).mockReturnValue(true);
 vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({
  ResultCode:0,Result:{ganzhi:"甲子",wuxing:"金"},completeCetianAvailable:false
 } as any);
});
const chart={kind:"cetian-yiyu",name:"策天",params:{},result:{}} as any;
describe("11 项策天飞星真实 Rust 计算 UI",()=>{
 it("本命纳音手工干支计算调用原生 RPC",async()=>{
  render(<CetianYiYuPanel chart={chart}/>);
  fireEvent.change(screen.getByLabelText("出生年干（甲=0…癸=9）"),{target:{value:"0"}});
  fireEvent.change(screen.getByLabelText("出生年支（子=0…亥=11）"),{target:{value:"0"}});
  fireEvent.click(screen.getByText("执行规则实算"));
  await waitFor(()=>expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("mingother/cetian/yiyu",{
   method:"compute_nayin",year_stem:0,year_branch:0
  }));
  expect(screen.getByLabelText("策天原生输出").textContent).toContain("甲子");
 });
 it("未输入真实干支拒绝计算",()=>{
  render(<CetianYiYuPanel chart={chart}/>);
  fireEvent.click(screen.getByText("执行规则实算"));
  expect(screen.getByRole("alert").textContent).toContain("不可留空");
  expect(invokeUniversalBackendRpc).not.toHaveBeenCalled();
 });
 it("选运限但没有真实十二宫时拒绝自动伪造",()=>{
  render(<CetianYiYuPanel chart={chart}/>);
  fireEvent.change(screen.getByLabelText("策天子功能"),{target:{value:"compute_yunxian"}});
  for(const [label,value] of [
   ["命宫地支（0–11）","0"],["身宫地支（0–11）","6"],
   ["出生年支（子=0…亥=11）","0"],["起限地支（0–11）","0"]
  ]){fireEvent.change(screen.getByLabelText(label),{target:{value}})}
  fireEvent.click(screen.getByText("执行规则实算"));
  expect(screen.getByRole("alert").textContent).toContain("真实十二宫");
  expect(invokeUniversalBackendRpc).not.toHaveBeenCalled();
 });
 it("网页本地服务异常时显式未取数，不生成模拟命盘",async()=>{
  vi.mocked(isTauri).mockReturnValue(false);
  vi.stubGlobal("fetch",vi.fn().mockResolvedValue({
   ok:false,status:503,json:async()=>({code:"UNAVAILABLE",message:"引擎未启动"})
  }));
  render(<CetianYiYuPanel chart={chart}/>);
  fireEvent.change(screen.getByLabelText("出生年干（甲=0…癸=9）"),{target:{value:"0"}});
  fireEvent.change(screen.getByLabelText("出生年支（子=0…亥=11）"),{target:{value:"0"}});
  fireEvent.click(screen.getByText("执行规则实算"));
  await waitFor(()=>expect(screen.getByRole("alert").textContent).toContain("未取数"));
  expect(screen.getByRole("alert").textContent).toContain("引擎未启动");
  expect(screen.queryByLabelText("策天原生输出")).toBeNull();
  expect(invokeUniversalBackendRpc).not.toHaveBeenCalled();
 });
 it("真实参数双法切换源方法",async()=>{
  render(<CetianYiYuPanel chart={chart}/>);
  fireEvent.change(screen.getByLabelText("策天子功能"),{target:{value:"compute_zayao"}});
  for(const [label,value] of [
   ["出生年干（甲=0…癸=9）","3"],["出生年支（子=0…亥=11）","3"],
   ["实际农历月（1–12）","8"],["实际农历日（1–30）","12"],
   ["时支（子=0…亥=11）","4"],["身宫地支（0–11）","9"]
  ]){fireEvent.change(screen.getByLabelText(label),{target:{value}})}
  fireEvent.change(screen.getByLabelText("天罗起法"),{target:{value:"zhongtian"}});
  fireEvent.click(screen.getByText("执行规则实算"));
  await waitFor(()=>expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("mingother/cetian/yiyu",
   expect.objectContaining({method:"compute_zayao",tianluo_mode:"zhongtian",lunar_month:8,lunar_day:12})));
 });
});
