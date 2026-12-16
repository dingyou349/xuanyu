import React from "react";
import {beforeEach,describe,expect,it,vi} from "vitest";
import {fireEvent,render,screen,waitFor} from "@testing-library/react";
import {QiMenSettingsSourceNativePanel} from "../src/renderers/qimen/QiMenSettingsSourceNativePanel";
import {isTauri,invokeUniversalBackendRpc} from "../src/platform/tauriBridge";
vi.mock("../src/platform/tauriBridge",()=>({isTauri:vi.fn(),invokeUniversalBackendRpc:vi.fn()}));
const rpc=vi.mocked(invokeUniversalBackendRpc);
const samples:any[]=["巽","離","坤","震","中","兌","艮","坎","乾"].map((pKey,i)=>({
 pKey,di:"甲乙丙丁戊己庚辛壬"[i],men:"休生伤杜景死惊开"[i%8],tian:"癸",xing:"蓬",shen:i===0?"符":"玄",isZS:i===1,
 isZF:i===0,jiXing:false,ruMu:false,menPo:false,isKong:false,isMa:false,pm:{number:i+1,name:pKey},interaction:null
}));
const sourcePan={ganzhi:{year:"甲子",month:"乙丑",day:"丙寅",time:"丁卯"},cells:samples.map((x,i)=>({
 palaceNum:i+1,palaceName:x.pKey,isCenter:i===4,tianGan:x.tian,diGan:x.di,door:x.men,tianXing:x.xing}))};
beforeEach(()=>{
 localStorage.clear();vi.resetAllMocks();vi.mocked(isTauri).mockReturnValue(true);
 rpc.mockImplementation(async(action,q)=>{
  expect(action).toBe("dunjia/settings-source-native");
  expect(q).toMatchObject({method:"fullSettingsBatch",args:[expect.anything(),expect.anything(),expect.anything()]});
  const args=(q as any).args;
  expect(args[2].dipanGua["巽"]).toBe("甲");
  return {ResultCode:0,fullQimenModuleAvailable:false,Result:{
   darkGans:{dipan:{"巽":"丙"},zhishi_fei:{"坤":"戊"},zhishi_zhuan:{"艮":"辛"},manpan_fei:{"坎":"甲"}},
   activeDarkGans:{"巽":"丙"},darkBranches:{"巽":"寅"},jiGong:"坤",
   wangShuai:args[0]?{monthBranch:"丑",monthElem:"土",palaces:[{palaceName:"巽",starWangShuai:"休",doorWangShuai:"旺",tianGanWangShuai:"囚",diGanWangShuai:"相",gongWangShuai:"死"}]}:null,
   shuzi:args[1].shuziNumber?{digits:"189",gong:9,gua:"离",direction:"正南"}:null,
   route:{backend:true,local:false,overrides:[],needJieqiSeed:false,seedYears:[2025,2026],seedSignature:"seed:"},
   qiju:{usesJieqi:true,options:[{value:"zhirun",label:"置闰"}],selectValue:"zhirun"}
  }} as any;
 });
});
describe("奇门原版 15 个源函数 Rust 参数工作台",()=>{
 it("实际原始九宫、日时干及下拉设置传 Rust，明细与旺衰出现",async()=>{
  render(<QiMenSettingsSourceNativePanel evaluations={samples} pan={sourcePan}/>);
  fireEvent.click(screen.getByRole("button",{name:"计算暗干与起局参数"}));
  await waitFor(()=>expect(screen.getByLabelText("奇门参数试算结果")).toBeTruthy());
  const args=(rpc.mock.calls[0]?.[1] as any).args;
  expect(args[0]).toEqual(sourcePan);
  expect(args[2]).toMatchObject({yy:"阳",shiGan:"丁",zhishiGong:"离"});
  expect(screen.getByLabelText("奇门暗干明细").textContent).toContain("巽宫暗干：丙");
  expect(screen.getByLabelText("奇门参数试算结果").textContent).toContain("丑·土");
  expect(screen.queryByLabelText("奇门设置完整结构化源结果")).not.toBeInTheDocument();
  expect(screen.getByLabelText("奇门参数试算结果")).not.toHaveTextContent(/路由|节气种子/);
 });
 it("切换盘式、阴阳遁和起局模式后重新计算，旧结果立即失效",async()=>{
  render(<QiMenSettingsSourceNativePanel evaluations={samples} pan={sourcePan}/>);
  fireEvent.click(screen.getByRole("button",{name:"计算暗干与起局参数"}));
  await waitFor(()=>expect(screen.getByLabelText("奇门参数试算结果")).toBeTruthy());
  fireEvent.change(screen.getByLabelText("阴阳遁"),{target:{value:"阴"}});
  fireEvent.change(screen.getByLabelText("暗干法"),{target:{value:"zhishi_zhuan"}});
  fireEvent.change(screen.getByLabelText("盘式"),{target:{value:"飞盘"}});
  fireEvent.change(screen.getByLabelText("排盘家"),{target:{value:"4"}});
  expect(screen.queryByLabelText("奇门参数试算结果")).toBeNull();
  fireEvent.click(screen.getByRole("button",{name:"计算暗干与起局参数"}));
  await waitFor(()=>expect(rpc.mock.calls).toHaveLength(2));
  const args=(rpc.mock.calls[1]?.[1] as any).args;
  expect(args[1]).toMatchObject({paiPanType:4,school:"飞盘",anGanMode:"zhishi_zhuan"});
  expect(args[2].yy).toBe("阴");
 });
 it("网页无 Tauri 时也走真实本地服务；保存/恢复参数不更改盘面",async()=>{
  vi.mocked(isTauri).mockReturnValue(false);
  const {unmount}=render(<QiMenSettingsSourceNativePanel evaluations={samples} pan={sourcePan}/>);
  fireEvent.change(screen.getByLabelText("奇门试算时干"),{target:{value:"乙"}});
  fireEvent.click(screen.getByRole("button",{name:"保存试算参数"}));
  expect(JSON.parse(localStorage.getItem("xuanyu.qimen-settings-source-options.v1")||"{}").shiGan).toBe("乙");
  fireEvent.click(screen.getByRole("button",{name:"计算暗干与起局参数"}));
  await waitFor(()=>expect(screen.getByLabelText("奇门参数试算结果")).toBeTruthy());
  expect(rpc).toHaveBeenCalledTimes(1);
  unmount();
  vi.mocked(isTauri).mockReturnValue(true);
  render(<QiMenSettingsSourceNativePanel evaluations={samples}/>);
  expect((screen.getByLabelText("奇门试算时干") as HTMLInputElement).value).toBe("乙");
  fireEvent.change(screen.getByLabelText("奇门试算时干"),{target:{value:""}});
  fireEvent.click(screen.getByRole("button",{name:"计算暗干与起局参数"}));
  expect(screen.getByRole("status").textContent).toContain("必须提供真实时干");
  expect(rpc).toHaveBeenCalledTimes(1);
 });
});
