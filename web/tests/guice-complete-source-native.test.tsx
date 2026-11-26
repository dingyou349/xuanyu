import React from "react";
import {afterEach,beforeEach,describe,expect,it,vi} from "vitest";
import {act,render,screen,fireEvent,waitFor} from "@testing-library/react";
import {GuiceCompleteSourcePanel} from "../src/renderers/GuiceCompleteSourcePanel";
import {isTauri,invokeUniversalBackendRpc} from "../src/platform/tauriBridge";
import {__resetTechniqueSnapshots,loadTechniqueSnapshot,resolveTechniqueSnapshot} from "../src/ai/techniqueSnapshots";
// This standalone algorithm panel has no chart identity; inspect its own record,
// while the global resolver must refuse to attach it to an unrelated archive.
const panelSnapshot=()=>{const record=loadTechniqueSnapshot("guice");return record?.invalidated?null:record;};
vi.mock("../src/platform/tauriBridge",()=>({isTauri:vi.fn(),invokeUniversalBackendRpc:vi.fn()}));
const rpc=vi.mocked(invokeUniversalBackendRpc);
const params=()=>rpc.mock.calls.map(x=>x[1] as Record<string,any>);
afterEach(()=>{vi.unstubAllGlobals()});
beforeEach(()=>{
 vi.resetAllMocks();localStorage.clear();__resetTechniqueSnapshots();vi.mocked(isTauri).mockReturnValue(true);
 rpc.mockImplementation(async (op,p)=>{
  const q=p as Record<string,any>;
  if(op==="cnyibu/guice-complete-native"&&q.method==="qiGua"){
   return {ResultCode:0,completeModuleAvailable:false,Result:{
    up:"乾",lo:"坤",dongYao:5,fa:"time",steps:[{label:"动爻",detail:"÷6",value:"5 爻动"}]
   }}as any;
  }
  if(op==="cnyibu/guice-full-pan-native"&&q.method==="buildGuicePan"){
   const x=q.args[0];
   return {ResultCode:0,completeModuleAvailable:false,Result:{
    gua:{...x.gua,name:"天地否"},
    yan:{mode:x.settings.yanshuFa,body:216,value:2595,parts:{kept:2595},
     tiGua:"乾",yongGua:"坤",formula:"真原版策轨公式",siwei:[{wei:"千",gua:"离"},{wei:"百",gua:"坤"}]},
    bian:{bian:{up:"离",lo:"坤"},hu:{shangHu:"艮",xiaHu:"震"}},
    duan:{tiYong:{tiGua:"乾",yongGua:"坤",key:"用生体",duan:"助力"},
     qingZhong:{rows:[{ying:"即应",gua:"坤",key:"用生体",duan:"助力"}],zhongYing:"临终吉利"},
     zhuKe:{zhuSuan:13,keSuan:9,sheng:"主算胜"},
     guaQi:{ti:{qi:"旺"},yong:{qi:"衰"}},kongQue:{quan:"四位皆实"}},
    ying:{label:"心易发微版",recorded:3,total:10,
     items:[{label:"正应",gua:"坤",duan:"助力"},{label:"方应",missing:true,note:"未录"}]},
    shiFang:x.settings.shiFang?{ying:{duan:"方应助力"},shenSha:x.settings.shenSha?{missing:true}:null}:null,
    lishi:{zhiNian:{gua:"鼎"},biGua:{gua:"姤"}},
    dading:x.settings.qiguaShu==="jiuchou"||x.settings.school==="dading"?{value:1984,steps:[
     {label:"卦策数",detail:"真实计算",value:400},
     {label:"六十甲子天地立成定数",detail:"丙申 131",value:729}
    ]}:null,
    settings:x.settings
   }}as any;
  }
  if(op==="cnyibu/guice-full-pan-native"&&q.method==="buildGuiceSnapshotText"){
   return {ResultCode:0,completeModuleAvailable:false,Result:"[占事直断]\n| 项 | 值 |\n\n[三要十应]"}as any;
  }
  throw Error("Unexpected original Rust RPC "+op+"/"+q.method);
 });
});
describe("皇极轨策完整独立技法一次性移植UI",()=>{
 it("冻结起卦→统一原版排盘→快照，显示断法、三要十应、历史结果",async()=>{
  render(<GuiceCompleteSourcePanel/>);
  fireEvent.click(screen.getByRole("button",{name:"起卦 → 演数 → 大定"}));
  await waitFor(()=>expect(screen.getByLabelText("皇极轨策完整演算结果")).toBeTruthy());
  const out=screen.getByLabelText("皇极轨策完整演算结果").textContent||"";
  expect(out).toContain("真原版策轨公式");
  expect(out).toContain("用生体");expect(out).toContain("三要十应");
  expect(out).toContain("鼎");expect(out).toContain("姤");
  expect(screen.getByLabelText("结构化快照文本").getAttribute("readonly")).not.toBeNull();
  expect(params()[0]).toMatchObject({family:"qigua",method:"qiGua",args:["time",{lunarMonth:3,lunarDay:15}]});
  expect(params()[1]).toMatchObject({family:"pan",method:"buildGuicePan",args:[{gua:{up:"乾",lo:"坤",dongYao:5}}]});
  expect(params()[2]).toMatchObject({family:"snapshot",method:"buildGuiceSnapshotText"});
  expect(rpc.mock.calls.map(x=>x[0])).toEqual([
   "cnyibu/guice-complete-native","cnyibu/guice-full-pan-native","cnyibu/guice-full-pan-native"
  ]);
 });
 it("原版报数、轨数、三套十应、神煞时方、双大定数本及手记传入同一盘",async()=>{
  render(<GuiceCompleteSourcePanel/>);
  fireEvent.change(screen.getByLabelText("皇极轨策起卦方法"),{target:{value:"baoshu"}});
  fireEvent.change(screen.getByLabelText("起卦报数"),{target:{value:"48,15"}});
  fireEvent.change(screen.getByLabelText("策数轨数制式"),{target:{value:"gui"}});
  fireEvent.change(screen.getByLabelText("四位配卦系统"),{target:{value:"jiuchou"}});
  fireEvent.change(screen.getByLabelText("大定数版本"),{target:{value:"dading"}});
  fireEvent.change(screen.getByLabelText("十应名目"),{target:{value:"rizhen"}});
  fireEvent.click(screen.getByRole("checkbox",{name:"参时方"}));fireEvent.click(screen.getByRole("checkbox",{name:"参神煞"}));
  fireEvent.change(screen.getByLabelText("所占方位"),{target:{value:"E"}});
  fireEvent.change(screen.getByLabelText("三要十应人工记录"),{target:{value:"fang:来人东方\nri:甲子"}});
  (["丙申","丙申","癸亥","己未"] as const).forEach((val,i)=>fireEvent.change(screen.getByLabelText(["大定年柱","大定月柱","大定日柱","大定时柱"][i]),{target:{value:val}}));
  fireEvent.click(screen.getByRole("button",{name:"起卦 → 演数 → 大定"}));
  await waitFor(()=>expect(screen.getByLabelText("皇极轨策完整演算结果")).toBeTruthy());
  expect(params()[0]).toMatchObject({family:"qigua",method:"qiGua",args:["baoshu",{nums:[48,15]}]});
  expect(params()[1].args[0].settings).toMatchObject({
   yanshuFa:"gui",qiguaShu:"jiuchou",dadingTable:"dading",shiyingSet:"rizhen",shenSha:true,shiFang:true
  });
  expect(params()[1].args[0].shiyingInputs).toEqual({fang:"来人东方",ri:"甲子"});
  expect(screen.getByLabelText("皇极轨策大定四步验算").textContent).toContain("1984");
  expect(screen.getByText(/时方神煞：古籍仅记名目/)).toBeTruthy();
  await waitFor(()=>expect(localStorage.getItem("horosa.guice.original.fullpan.case")).toContain("[占事直断]"));
 });
 it("更改原版设置不会重新起卦，重用冻结本卦；真正更改报数才重新起卦",async()=>{
  render(<GuiceCompleteSourcePanel/>);
  fireEvent.click(screen.getByRole("button",{name:"起卦 → 演数 → 大定"}));
  await waitFor(()=>expect(screen.getByRole("status").textContent).toContain("冻结卦"));
  fireEvent.change(screen.getByLabelText("策数轨数制式"),{target:{value:"gui"}});
  fireEvent.click(screen.getByRole("button",{name:"起卦 → 演数 → 大定"}));
  await waitFor(()=>expect(screen.getByRole("status").textContent).toContain("冻结卦"));
  expect(rpc.mock.calls.filter(x=>(x[1] as any).method==="qiGua")).toHaveLength(1);
  fireEvent.change(screen.getByLabelText("起卦报数"),{target:{value:"11"}});
  fireEvent.click(screen.getByRole("button",{name:"起卦 → 演数 → 大定"}));
  await waitFor(()=>expect(rpc.mock.calls.filter(x=>(x[1] as any).method==="qiGua")).toHaveLength(2));
 });
 it("梅花数系禁用神煞和时方，不产生伪神煞判断",async()=>{
  render(<GuiceCompleteSourcePanel/>);
  fireEvent.change(screen.getByLabelText("皇极数系"),{target:{value:"meihua"}});
  expect(screen.getByRole("checkbox",{name:"参时方"})).toHaveAttribute("aria-disabled","true");
  fireEvent.click(screen.getByRole("button",{name:"起卦 → 演数 → 大定"}));
  await waitFor(()=>expect(screen.getByRole("status").textContent).toContain("冻结卦"));
  expect(params()[1].args[0].settings).toMatchObject({shuXi:"meihua",shiFang:false,shenSha:false});
 });
 it("流派预设自动联动原版各项开关，梅花不会隐藏未录数据",()=>{
  render(<GuiceCompleteSourcePanel/>);
  fireEvent.change(screen.getByLabelText("皇极轨策流派预设"),{target:{value:"meihua"}});
  expect(screen.getByRole("checkbox",{name:"参时方"})).toHaveAttribute("aria-disabled","true");
  expect((screen.getByLabelText("皇极数系") as HTMLSelectElement).value).toBe("meihua");
  fireEvent.change(screen.getByLabelText("皇极轨策流派预设"),{target:{value:"dading"}});
  expect((screen.getByLabelText("四位配卦系统") as HTMLSelectElement).value).toBe("jiuchou");
  expect((screen.getByLabelText("皇极数系") as HTMLSelectElement).value).toBe("zhouyi");
 });
 it("更改单项标自定义，仅恢复偏离前的预设时自动归回",()=>{
  render(<GuiceCompleteSourcePanel/>);
  const school=screen.getByLabelText("皇极轨策流派预设");
  fireEvent.change(school,{target:{value:"meihua"}});
  fireEvent.change(screen.getByLabelText("皇极轨策起卦方法"),{target:{value:"baoshu"}});
  expect(school).toHaveValue("meihua");
  fireEvent.change(screen.getByLabelText("策数轨数制式"),{target:{value:"gui"}});
  expect(school).toHaveValue("custom");
  fireEvent.change(screen.getByLabelText("策数轨数制式"),{target:{value:"ce"}});
  expect(school).toHaveValue("meihua");
  expect(screen.getByLabelText("皇极轨策起卦方法")).toHaveValue("baoshu");
  fireEvent.change(screen.getByLabelText("皇极数系"),{target:{value:"zhouyi"}});
  fireEvent.change(screen.getByLabelText("十应名目"),{target:{value:"xinyifawei"}});
  expect(school).toHaveValue("custom");
 });
 it("梅花数系清除旧档及切换前隐藏的神煞时方选项",()=>{
  const view=render(<GuiceCompleteSourcePanel/>);
  fireEvent.click(screen.getByRole("checkbox",{name:"参时方"}));fireEvent.click(screen.getByRole("checkbox",{name:"参神煞"}));
  fireEvent.change(screen.getByLabelText("皇极数系"),{target:{value:"meihua"}});
  fireEvent.change(screen.getByLabelText("皇极数系"),{target:{value:"zhouyi"}});
  expect(screen.getByRole("checkbox",{name:"参时方"})).not.toBeChecked();
  expect(screen.getByRole("checkbox",{name:"参神煞"})).not.toBeChecked();
  view.unmount();
  const saved=JSON.parse(localStorage.getItem("horosa.guice.original.complete.qiyanshudading")!);
  localStorage.setItem("horosa.guice.original.complete.qiyanshudading",JSON.stringify({...saved,shuXi:"meihua",shenSha:true,shiFang:true}));
  render(<GuiceCompleteSourcePanel/>);
  fireEvent.change(screen.getByLabelText("皇极数系"),{target:{value:"zhouyi"}});
  expect(screen.getByRole("checkbox",{name:"参时方"})).not.toBeChecked();
  expect(screen.getByRole("checkbox",{name:"参神煞"})).not.toBeChecked();
 });
 it("周易数可独立设置神煞，时方关闭时保留选择供之后使用",()=>{
  render(<GuiceCompleteSourcePanel/>);
  const shenSha=screen.getByRole("checkbox",{name:"参神煞"});
  const shiFang=screen.getByRole("checkbox",{name:"参时方"});
  expect(shenSha).not.toHaveAttribute("aria-disabled","true");
  fireEvent.click(shenSha);
  expect(shenSha).toBeChecked();
  fireEvent.click(shiFang);
  fireEvent.click(shiFang);
  expect(shenSha).toBeChecked();
  expect(shenSha).not.toHaveAttribute("aria-disabled","true");
  fireEvent.click(shenSha);
  expect(shenSha).not.toBeChecked();
  expect(screen.getByLabelText("皇极轨策流派预设")).toHaveValue("default");
 });
 it("已有冻结卦改流派时自动重算，不重起卦且不采用未提交起卦输入",async()=>{
  render(<GuiceCompleteSourcePanel/>);
  fireEvent.click(screen.getByRole("button",{name:"起卦 → 演数 → 大定"}));
  await screen.findByLabelText("皇极轨策完整演算结果");
  fireEvent.change(screen.getByLabelText("起卦报数"),{target:{value:"99,88"}});
  fireEvent.change(screen.getByLabelText("策数轨数制式"),{target:{value:"gui"}});
  await waitFor(()=>expect(rpc.mock.calls.filter(x=>(x[1] as any).method==="buildGuicePan")).toHaveLength(2));
  await waitFor(()=>expect(screen.getByText(/轨数 2595/)).toBeTruthy());
  expect(rpc.mock.calls.filter(x=>(x[1] as any).method==="qiGua")).toHaveLength(1);
  const calls=params().filter(x=>x.method==="buildGuicePan");
  expect(calls[1].args[0]).toMatchObject({gua:{up:"乾",lo:"坤",dongYao:5},settings:{yanshuFa:"gui",school:"custom"}});
 });
 it("自定义流派的来源可恢复，改回后仍归位",()=>{
  const view=render(<GuiceCompleteSourcePanel/>);
  fireEvent.change(screen.getByLabelText("皇极轨策流派预设"),{target:{value:"meihua"}});
  fireEvent.change(screen.getByLabelText("策数轨数制式"),{target:{value:"gui"}});
  view.unmount();render(<GuiceCompleteSourcePanel/>);
  expect(screen.getByLabelText("皇极轨策流派预设")).toHaveValue("custom");
  fireEvent.change(screen.getByLabelText("策数轨数制式"),{target:{value:"ce"}});
  expect(screen.getByLabelText("皇极轨策流派预设")).toHaveValue("meihua");
 });
 it("旧档非法设置回退到真实默认值并保留合法流派来源",()=>{
  localStorage.setItem("horosa.guice.original.complete.qiyanshudading",JSON.stringify({
   school:"custom",schoolBase:"meihua",fa:"unknown",yanshuFa:"invalid",qiguaShu:"invalid",
   jiGongMode:"invalid",shuXi:"meihua",dadingTable:"invalid",shiyingSet:"meihua",shenSha:true,shiFang:true
  }));
  render(<GuiceCompleteSourcePanel/>);
  expect(screen.getByLabelText("皇极轨策起卦方法")).toHaveValue("time");
  expect(screen.getByLabelText("策数轨数制式")).toHaveValue("ce");
  expect(screen.getByLabelText("四位配卦系统")).toHaveValue("xiantian");
  expect(screen.getByLabelText("五十寄宫法")).toHaveValue("ganrou");
  expect(screen.getByLabelText("大定数版本")).toHaveValue("xinyifawei");
  expect(screen.getByRole("checkbox",{name:"参神煞"})).not.toBeChecked();
  expect(screen.getByRole("checkbox",{name:"参时方"})).not.toBeChecked();
  fireEvent.change(screen.getByLabelText("策数轨数制式"),{target:{value:"gui"}});
  fireEvent.change(screen.getByLabelText("策数轨数制式"),{target:{value:"ce"}});
  expect(screen.getByLabelText("皇极轨策流派预设")).toHaveValue("meihua");
 });
 it("连续改设置时旧请求不能覆盖新盘与 AI 快照",async()=>{
  const original=rpc.getMockImplementation()!;
  let release!:()=>Promise<void>;
  rpc.mockImplementation(async(op,p)=>{
   const q=p as Record<string,any>;
   if(q.method==="buildGuicePan"&&q.args[0].settings.yanshuFa==="gui"){
    return await new Promise(resolve=>{release=async()=>resolve(await original(op,p));});
   }
   if(q.method==="buildGuiceSnapshotText")return {ResultCode:0,completeModuleAvailable:false,Result:`快照 ${q.args[0].yan.mode}`} as any;
   return await original(op,p);
  });
  render(<GuiceCompleteSourcePanel/>);
  fireEvent.click(screen.getByRole("button",{name:"起卦 → 演数 → 大定"}));
  await waitFor(()=>expect(panelSnapshot()?.content).toBe("快照 ce"));
  fireEvent.change(screen.getByLabelText("策数轨数制式"),{target:{value:"gui"}});
  await waitFor(()=>expect(release).toBeTypeOf("function"));
  expect(panelSnapshot()).toBeNull();
  fireEvent.change(screen.getByLabelText("策数轨数制式"),{target:{value:"ce"}});
  await waitFor(()=>expect(panelSnapshot()?.content).toBe("快照 ce"));
  await act(async()=>{await release();});
  expect(screen.getByText(/策数 2595/)).toBeTruthy();
  expect(panelSnapshot()?.content).toBe("快照 ce");
  expect(rpc.mock.calls.filter(x=>(x[1] as any).method==="qiGua")).toHaveLength(1);
 });
 it("无效大定配置清除旧盘及快照，改回后复用冻结卦恢复",async()=>{
  render(<GuiceCompleteSourcePanel/>);
  fireEvent.click(screen.getByRole("button",{name:"起卦 → 演数 → 大定"}));
  await screen.findByLabelText("皇极轨策完整演算结果");
  expect(panelSnapshot()).not.toBeNull();
  expect(resolveTechniqueSnapshot("guice")).toBeNull();
  fireEvent.change(screen.getByLabelText("四位配卦系统"),{target:{value:"jiuchou"}});
  expect(screen.getByRole("status")).toHaveTextContent("大定四柱");
  expect(screen.queryByLabelText("皇极轨策完整演算结果")).toBeNull();
  expect(panelSnapshot()).toBeNull();
  fireEvent.change(screen.getByLabelText("四位配卦系统"),{target:{value:"xiantian"}});
  await screen.findByLabelText("皇极轨策完整演算结果");
  expect(panelSnapshot()).not.toBeNull();
  expect(rpc.mock.calls.filter(x=>(x[1] as any).method==="qiGua")).toHaveLength(1);
 });
 it("网页本地服务异常时显式未取数，不伪造完整皇极盘",async()=>{
  vi.mocked(isTauri).mockReturnValue(false);
  vi.stubGlobal("fetch",vi.fn().mockResolvedValue({
   ok:false,status:500,json:async()=>({code:"ENGINE_ERROR",message:"皇极引擎不可用"})
  }));
  render(<GuiceCompleteSourcePanel/>);
  fireEvent.click(screen.getByRole("button",{name:"起卦 → 演数 → 大定"}));
  await waitFor(()=>expect(screen.getByRole("status").textContent).toContain("未取数"));
  expect(screen.getByRole("status").textContent).toContain("皇极引擎不可用");
  expect(screen.queryByLabelText("皇极轨策完整演算结果")).toBeNull();
  expect(rpc).not.toHaveBeenCalled();
 });
 it("大定四柱缺失显式拒绝，原版文字错误中止整盘",async()=>{
  render(<GuiceCompleteSourcePanel/>);
  fireEvent.change(screen.getByLabelText("四位配卦系统"),{target:{value:"jiuchou"}});
  fireEvent.change(screen.getByLabelText("大定时柱"),{target:{value:""}});
  fireEvent.click(screen.getByRole("button",{name:"起卦 → 演数 → 大定"}));
  expect(screen.getByRole("status").textContent).toContain("必须分别提供真实");
  expect(rpc).not.toHaveBeenCalled();
 });
 it("原版起卦禁断不发送伪排盘",async()=>{
  rpc.mockImplementation(async()=>({ResultCode:0,completeModuleAvailable:false,Result:{error:"静物不可起卦"}}as any));
  render(<GuiceCompleteSourcePanel/>);
  fireEvent.click(screen.getByRole("button",{name:"起卦 → 演数 → 大定"}));
  await waitFor(()=>expect(screen.getByRole("status").textContent).toContain("静物不可起卦"));
  expect(rpc).toHaveBeenCalledTimes(1);
 });
});
