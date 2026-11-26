import React from "react";
import {afterEach,beforeEach,describe,it,expect,vi} from "vitest";
import {render,screen,fireEvent,waitFor} from "@testing-library/react";
import {CetianNatalPanel} from "../src/renderers/CetianNatalPanel";
import {CetianYiYuPanel} from "../src/renderers/CetianYiYuPanel";
import {isTauri,invokeUniversalBackendRpc} from "../src/platform/tauriBridge";
vi.mock("../src/platform/tauriBridge",()=>({isTauri:vi.fn(),invokeUniversalBackendRpc:vi.fn()}));
const palaceNames=["命宮","財帛宮","兄弟宮","田宅宮","男女宮","奴僕宮",
 "妻妾宮","疾厄宮","遷移宮","官祿宮","福德宮","相貌宮"];
const palaces=Array.from({length:12},(_,i)=>({
 index:i,name:palaceNames[i],branch:(9-i+12)%12,
 branch_name:["子","丑","寅","卯","辰","巳","午","未","申","酉","戌","亥"][(9-i+12)%12],
 stem:0,stem_name:"",stars:[i===0?"紫微":"天庫"],aux_stars:i===0?["天刑","天哭"]:[],
 brightness:i===0?{"紫微":"廟"}:{},sihua:i===0?{"紫微":"祿"}:{},
 da_xian:`${1+i*10}~${10+i*10}`,da_xian_start:1+i*10,
 flying_stars:i===0?{"紫微":"午"}:{},patterns:i===0?["紫貴同宮"]:[]
}));
const example={
 year:2000,month:2,day:20,hour:12,minute:0,timezone:8,latitude:30,longitude:120,
 location_name:"测试",julian_day:2451594.6666666665,gender:"男",
 lunar_year:2000,lunar_month:1,lunar_day:16,is_leap_month:false,
 lunar_year_stem:6,lunar_year_branch:4,hour_branch:6,
 ming_gong_branch:9,shen_gong_branch:6,wu_xing_ju:0,ziwei_branch:11,yin_yang:"陽",
 sihua:{} as Record<string,string>,palaces,
 star_flight:{紫微:{from_branch:9,to_branch:3,nature:"帝星飛化，主權貴變動"}},
 solar_term_influence:"立春",sanhe_groups:[[0,4,8],[1,5,9],[2,6,10],[3,7,11]],
 active_patterns:[{name:"紫貴同宮",stars:["紫微","天貴"],meaning:"帝座逢貴，大吉大利，權貴雙全",palace_branch:9}],
 method:"book",lunar_mode:"sxtwl",star_order:"reverse",shen_gong_mode:"yizheng",
 daxian_mode:"yiyu",brightness_school:"yiyu",
 completeCetianAvailable:true,coreChartAvailable:true,
 requiresVerifiedLunarBirthInput:true,lunar_input_source:"verified_external",
 lunar_conversion_performed:false,solar_term_source:"input",missing_sections:[],
 hour_branch_name:"午時(11-13)",wu_xing_ju_name:"",lunar_month_name:"正月",
 lunar_day_name:"十六",lunar_year_ganzhi:"庚辰"
};
afterEach(()=>{vi.unstubAllGlobals()});
beforeEach(()=>{
 vi.resetAllMocks();
 vi.mocked(isTauri).mockReturnValue(true);
 vi.mocked(invokeUniversalBackendRpc).mockImplementation(async(method)=>{
  if(method==="mingother/cetian/full-chart")
   return {ResultCode:0,Result:example,completeCetianAvailable:true} as any;
  return {ResultCode:0,Result:{daxian:[]},completeCetianAvailable:false} as any;
 });
});
function fill(){
 for(const [label,value]of [
  ["真实农历年","2000"],["真实农历月","1"],["真实农历日","16"],
  ["真实时辰地支（子=0…亥=11）","6"]
 ]){
  fireEvent.change(screen.getByLabelText(label),{target:{value}});
 }
}
describe("策天完整命盘真实 UI 通道",()=>{
 it("本书法真实农历连入 Rust 完整命盘并显示十二宫/四化/大限/格局",async()=>{
  const onComplete=vi.fn();
  render(<CetianNatalPanel onComplete={onComplete} onSourceDirty={()=>{}}/>);
  fill();
  fireEvent.change(screen.getByLabelText("策天节气"),{target:{value:"立春"}});
  fireEvent.click(screen.getByText("按实测农历起完整命盘并回填断诀"));
  await waitFor(()=>expect(invokeUniversalBackendRpc).toHaveBeenCalledWith(
   "mingother/cetian/full-chart",expect.objectContaining({
    lunar_year:2000,lunar_month:1,lunar_day:16,hour_branch:6,
    method:"book",star_order:"reverse",shen_gong_mode:"yizheng",
    solar_term:"立春",is_leap_month:false
   })));
  expect(onComplete).toHaveBeenCalledWith(example);
  expect(screen.getByLabelText("策天完整命盘").textContent).toContain("完整命盘已计算");
  expect(screen.getByLabelText("策天十二宫").textContent).toContain("紫微");
  expect(screen.getByLabelText("策天大限").textContent).toContain("1~10");
  expect(screen.getByLabelText("策天古法格局").textContent).toContain("紫貴同宮");
  expect(screen.getByLabelText("策天飞星路线").textContent).toContain("帝星飛化");
 });
 it("缺少真实农历信息时不假设出生资料",()=>{
  render(<CetianNatalPanel onComplete={()=>{}} onSourceDirty={()=>{}}/>);
  fireEvent.click(screen.getByText("按实测农历起完整命盘并回填断诀"));
  expect(screen.getByRole("alert").textContent).toContain("真实数值");
  expect(invokeUniversalBackendRpc).not.toHaveBeenCalled();
 });
 it("网页本地服务不可达时显式未取数，不回退示例十二宫",async()=>{
  vi.mocked(isTauri).mockReturnValue(false);
  vi.stubGlobal("fetch",vi.fn().mockRejectedValue(new Error("connect ECONNREFUSED")));
  render(<CetianNatalPanel onComplete={()=>{}} onSourceDirty={()=>{}}/>);
  fill();
  fireEvent.click(screen.getByText("按实测农历起完整命盘并回填断诀"));
  await waitFor(()=>expect(screen.getByRole("alert").textContent).toContain("未取数"));
  expect(screen.queryByLabelText("策天完整命盘")).toBeNull();
  // 网页走 /predict/native，不冒充桌面 universal 通道
  expect(invokeUniversalBackendRpc).not.toHaveBeenCalled();
 });
 it("kentang旧南派分支与顺布参数真实传递",async()=>{
  render(<CetianNatalPanel onComplete={()=>{}} onSourceDirty={()=>{}}/>);
  fill();
  fireEvent.change(screen.getByLabelText("策天盘法"),{target:{value:"kentang"}});
  fireEvent.change(screen.getByLabelText("策天正曜布法"),{target:{value:"forward"}});
  fireEvent.click(screen.getByText("按实测农历起完整命盘并回填断诀"));
  await waitFor(()=>expect(invokeUniversalBackendRpc).toHaveBeenCalledWith(
   "mingother/cetian/full-chart",expect.objectContaining({method:"kentang",star_order:"forward"})));
 });
 it("缺节气时核心盘仍显示，但节气逐项未取数",async()=>{
  vi.mocked(invokeUniversalBackendRpc).mockResolvedValueOnce({ResultCode:0,completeCetianAvailable:true,
   Result:{...example,solar_term_influence:null,completeCetianAvailable:true,
    fullyCompleteCetianAvailable:false,
    missing_sections:[{section:"solar_term",reason:"未提供已核实节气名或太阳黄经"}]}} as any);
  render(<CetianNatalPanel onComplete={()=>{}} onSourceDirty={()=>{}}/>);
  fill();
  fireEvent.click(screen.getByText("按实测农历起完整命盘并回填断诀"));
  await waitFor(()=>expect(screen.getByLabelText("策天十二宫")).toBeTruthy());
  expect(screen.getByLabelText("策天未取数段").textContent).toContain("solar_term");
  expect(screen.getByLabelText("策天完整命盘").textContent).toContain("未取数");
 });
 it("服务端结构化未取数时只列缺段，不生成十二宫",async()=>{
  vi.mocked(invokeUniversalBackendRpc).mockResolvedValueOnce({ResultCode:0,completeCetianAvailable:false,
   Result:{coreChartAvailable:false,completeCetianAvailable:false,palaces:[],
    missing_sections:[{section:"lunar_date",reason:"缺少已核实的农历年"}]}} as any);
  render(<CetianNatalPanel onComplete={()=>{}} onSourceDirty={()=>{}}/>);
  fill();
  fireEvent.click(screen.getByText("按实测农历起完整命盘并回填断诀"));
  await waitFor(()=>expect(screen.getByLabelText("策天完整命盘").textContent)
   .toContain("核心十二宫未取数"));
  expect(screen.queryByLabelText("策天十二宫")).toBeNull();
  expect(screen.getByLabelText("策天未取数段").textContent).toContain("lunar_date");
 });
 it("新增十二宫可用于既有移语运限原生 RPC 而非固定范例",async()=>{
  const chart={kind:"cetian-yiyu",name:"策天星阙",params:{},result:{}} as any;
  render(<CetianYiYuPanel chart={chart}/>);
  fill();
  fireEvent.change(screen.getByLabelText("策天节气"),{target:{value:"立春"}});
  fireEvent.click(screen.getByText("按实测农历起完整命盘并回填断诀"));
  await waitFor(()=>expect(screen.getByLabelText("策天完整命盘")).toBeTruthy());
  fireEvent.change(screen.getByLabelText("策天子功能"),{target:{value:"compute_yunxian"}});
  fireEvent.click(screen.getByText("执行规则实算"));
  await waitFor(()=>expect(invokeUniversalBackendRpc).toHaveBeenCalledWith(
   "mingother/cetian/yiyu",expect.objectContaining({
    method:"compute_yunxian",year_branch:4,ming_gong_branch:9,
    shen_gong_branch:6,palaces:expect.arrayContaining([expect.objectContaining({name:"命宮"})])
   })));
 });
});
