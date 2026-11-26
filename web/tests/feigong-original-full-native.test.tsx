import React from "react";
import {afterEach,beforeEach,describe,expect,it,vi} from "vitest";
import {fireEvent,render,screen,waitFor} from "@testing-library/react";
import {FeiGongNativePanel} from "../src/renderers/FeiGongNativePanel";
import {isTauri,invokeUniversalBackendRpc} from "../src/platform/tauriBridge";
vi.mock("../src/platform/tauriBridge",()=>({isTauri:vi.fn(),invokeUniversalBackendRpc:vi.fn()}));
const rpc=vi.mocked(invokeUniversalBackendRpc);
const row={
 qiZhi:"午",longGong:9,jianZhi:"申",dayGan:"甲",dayZhi:"子",tianGan:{zhongGong:["戊","癸"]},
 baMen:{menGong:{"休":2},gongMen:{"1":"杜"}},yuanShen:{子:"青龙"},tianXing:{子:"建"}
};
afterEach(()=>{vi.unstubAllGlobals()});
beforeEach(()=>{
 vi.resetAllMocks();localStorage.clear();vi.mocked(isTauri).mockReturnValue(true);
 rpc.mockImplementation(async (method,req)=>{
  expect(method).toBe("cnyibu/feigong-original-native");
  const {family,method:fn,args}=req as any;
  let r:any;
  switch(family+"/"+fn){
   case "ju/resolveQiZhi":r=args[0].mode==="manualNum"?"午":args[0].zhi;break;
   case "ju/buildJu":r={...row,qiZhi:args[0].zhi,dayGan:args[0].dayGan,dayZhi:args[0].dayZhi};break;
   case "ju/mingGong":r={gong:8,adjusted:23,digit:8,flags:[]};break;
   case "ju/liuNian":r=Array.from({length:12},(_,i)=>({age:i+1,zhi:"子",gong:1,shen:"青龙",xing:"建",men:"杜"}));break;
   case "ju/liuYue":r={monthNum:args[0].monthNum,zhi:"寅",gong:8,shen:"天刑",xing:"满",men:"景"};break;
   case "duan/zhuKe":r={zhuGong:9,keGong:1,text:"主客"};break;
   case "duan/yingQi":r={zhongGong:["戊","癸"],shi:"定时",note:"中宫戊癸合"};break;
   case "duan/shiXiangKey":r={hint:"求财看金匮"};break;
   case "duan/xingDuan":r={xing:args[0],alias:args[1]==="yi"?"贵人":"河魁",text:args[1]==="yi"?"异文河魁归属":"正传河魁归属"};break;
   case "duan/gongDuan":r={gong:args[1],gua:"坎",wuxing:"水",gan:["甲"],men:"杜",
    menDuan:{ti:"诸事不利",ge:"只宜逃避"},zhis:[{zhi:"子",shen:"青龙",xing:"建",
     shenDuan:{text:"喜庆"},xingDuan:{text:"建星"},he:"丑",chong:"午"}]};break;
   case "snapshot/buildFeiGongSnapshotText":r="[问事]\n所问:求财\n\n[起局]\n起支:午\n\n[宫位]\n九宫十全";break;
   default:throw Error("unexpected original FeiGong Rust function "+family+"/"+fn);
  }
  return {ResultCode:0,Result:r,completeModuleAvailable:false} as any;
 });
});
describe("飞宫小奇门整技法实算及恢复交互",()=>{
 it("四法起局、中宫双干八门、八宫按钮、宫面神星、流月主客及快照全可见",async()=>{
  render(<FeiGongNativePanel/>);
  fireEvent.change(screen.getByLabelText("飞宫起局方法"),{target:{value:"manualNum"}});
  fireEvent.change(screen.getByLabelText("飞宫抓数"),{target:{value:"7"}});
  fireEvent.change(screen.getByLabelText("飞宫日干"),{target:{value:"甲"}});
  fireEvent.change(screen.getByLabelText("飞宫日支"),{target:{value:"子"}});
  fireEvent.change(screen.getByLabelText("飞宫定命宫年龄"),{target:{value:"26"}});
  fireEvent.change(screen.getByLabelText("飞宫所问事项"),{target:{value:"求财"}});
  fireEvent.click(screen.getByRole("button",{name:"起局与排全盘"}));
  await waitFor(()=>expect(screen.getByLabelText("飞宫小奇门整盘结果")).toBeTruthy());
  const full=screen.getByLabelText("飞宫小奇门整盘结果").textContent||"";
  expect(full).toContain("冻结起局支 午");expect(full).toContain("青龙甲宫 9");
  expect(full).toContain("主宫 9");expect(full).toContain("命宫 8");
  expect(full).toContain("中宫戊癸合");expect(full).toContain("求财看金匮");
  expect(screen.getAllByRole("button",{name:/宫飞宫盘/})).toHaveLength(8);
  fireEvent.click(screen.getByRole("button",{name:"8宫飞宫盘"}));
  expect(screen.getByLabelText("飞宫八门神星宫面解释").textContent).toContain("喜庆");
  expect((screen.getByLabelText("飞宫结构化快照") as HTMLTextAreaElement).value).toContain("[起局]");
  expect(rpc.mock.calls[0][1]).toMatchObject({family:"ju",method:"resolveQiZhi",args:[{mode:"manualNum",num:7}]});
  expect(rpc.mock.calls.some(x=>(x[1] as any).method==="buildFeiGongSnapshotText")).toBe(true);
  await waitFor(()=>expect(localStorage.getItem("horosa.feigong.original.frozen.case.v1")).toContain('"frozenZhi":"午"'));
 });
 it("改变异文、年龄、流月仍保持起局支冻结，源配置传递",async()=>{
  render(<FeiGongNativePanel/>);
  fireEvent.click(screen.getByRole("button",{name:"起局与排全盘"}));
  await waitFor(()=>expect(screen.getByRole("status").textContent).toContain("已完成"));
  fireEvent.change(screen.getByLabelText("飞宫河魁口径"),{target:{value:"yi"}});
  fireEvent.change(screen.getByLabelText("飞宫流月"),{target:{value:"9"}});
  fireEvent.change(screen.getByLabelText("飞宫命宫性别"),{target:{value:"female"}});
  fireEvent.click(screen.getByRole("button",{name:"保持冻结起支·重算论断"}));
  await waitFor(()=>expect(screen.getByLabelText("飞宫命宫流年应期").textContent).toContain("流月 9"));
  expect(rpc.mock.calls.filter(x=>(x[1] as any).method==="resolveQiZhi")).toHaveLength(1);
  const snap=rpc.mock.calls.filter(x=>(x[1] as any).method==="buildFeiGongSnapshotText").at(-1);
  expect(snap?.[1]).toMatchObject({family:"snapshot",args:[{qiZhi:"子"},{koujing:"yi",mingGender:"female",liuYueMonth:9}]});
 });
 it("输入和冻结盘、快照刷新可恢复，不调用JS拟合盘",async()=>{
  const {unmount}=render(<FeiGongNativePanel/>);
  fireEvent.change(screen.getByLabelText("飞宫起局地支"),{target:{value:"卯"}});
  fireEvent.click(screen.getByRole("button",{name:"起局与排全盘"}));
  await waitFor(()=>expect(screen.getByLabelText("飞宫小奇门整盘结果")).toBeTruthy());
  unmount();
  render(<FeiGongNativePanel/>);
  expect((screen.getByLabelText("飞宫起局地支") as HTMLSelectElement).value).toBe("卯");
  expect(screen.getByLabelText("飞宫小奇门整盘结果")).toBeTruthy();
 });
 it("拒绝非法抓数；网页本地服务缺失时显式未取数，不用近似结果兜底",async()=>{
  const {unmount}=render(<FeiGongNativePanel/>);
  fireEvent.change(screen.getByLabelText("飞宫起局方法"),{target:{value:"manualNum"}});
  fireEvent.change(screen.getByLabelText("飞宫抓数"),{target:{value:"-7"}});
  fireEvent.click(screen.getByRole("button",{name:"起局与排全盘"}));
  expect(screen.getByRole("status").textContent).toContain("大于零");
  expect(rpc).not.toHaveBeenCalled();
  unmount();localStorage.clear();
  vi.mocked(isTauri).mockReturnValue(false);
  vi.stubGlobal("fetch",vi.fn().mockRejectedValue(new Error("connect ECONNREFUSED")));
  render(<FeiGongNativePanel/>);
  fireEvent.click(screen.getByRole("button",{name:"起局与排全盘"}));
  await waitFor(()=>expect(screen.getByRole("status").textContent).toContain("未取数"));
  expect(screen.queryByLabelText("飞宫小奇门整盘结果")).toBeNull();
  // 网页走 /predict/native，不冒充桌面 universal 通道
  expect(rpc).not.toHaveBeenCalled();
 });
});
