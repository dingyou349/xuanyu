import React from "react";
import {afterEach,beforeEach,describe,expect,it,vi} from "vitest";
import {act,cleanup,fireEvent,render,screen,waitFor} from "@testing-library/react";

/**
 * 网页端 /predict/native 真实取数验收。
 *
 * 五个面板在浏览器（非 Tauri）下必须 POST 同源 `/api/v1/predict/native`，
 * endpoint / params 与桌面 universal_backend_rpc 逐字段一致；回包按
 * `{ResultCode, Result, complete*Available}` 生产信封解包，失败显式「未取数」。
 */
vi.mock("../src/platform/tauriBridge",()=>({
 isTauri:vi.fn(()=>false),
 invokeUniversalBackendRpc:vi.fn(),
}));

import {CetianNatalPanel} from "../src/renderers/cetian/CetianNatalPanel";
import {isTauri,invokeUniversalBackendRpc} from "../src/platform/tauriBridge";

const native=vi.mocked(invokeUniversalBackendRpc);
const fetchMock=vi.fn();
const reply=(body:unknown,status=200)=>Promise.resolve({
 ok:status>=200&&status<300,status,json:async()=>body,
} as Response);
const envelope=(Result:unknown,extra:Record<string,unknown>={})=>({
 ResultCode:0,Result,...extra,
});
function posted(call=0){
 const [url,init]=fetchMock.mock.calls[call] as [string,RequestInit];
 return {url,body:JSON.parse(String(init.body)) as Record<string,any>};
}
const palaces=Array.from({length:12},(_,i)=>({
 branch:i,name:["命宮","財帛宮","兄弟宮","田宅宮","男女宮","奴僕宮",
 "妻妾宮","疾厄宮","遷移宮","官祿宮","福德宮","相貌宮"][i],
 stars:[i===0?"紫微":"天庫"],aux_stars:[],da_xian_start:1+i*10,brightness:{}
}));
const fullChart={palaces,lunar_year:2000,lunar_month:2,lunar_day:20,hour_branch:6,
 lunar_year_stem:6,lunar_year_branch:4,ming_gong_branch:0,
 shen_gong_branch:4,ziwei_branch:11,wu_xing_ju:0,method:"book",
 yin_yang:"陽",sihua:{},star_flight:{},active_patterns:[],sanhe_groups:[[0,4,8]],
 solar_term_influence:"立春",missing_sections:[],
 coreChartAvailable:true,completeCetianAvailable:true,fullyCompleteCetianAvailable:true,
 requiresVerifiedLunarBirthInput:true,lunar_input_source:"verified_external",
 lunar_conversion_performed:false,solar_term_source:"input",
 star_order:"reverse",shen_gong_mode:"yizheng",daxian_mode:"yiyu",brightness_school:"yiyu",
 lunar_mode:"sxtwl",is_leap_month:false};
const chart={kind:"cetian-yiyu",name:"策天",params:{},result:{}} as any;

beforeEach(()=>{
 vi.resetAllMocks();
 localStorage.clear();
 vi.mocked(isTauri).mockReturnValue(false);
 vi.stubGlobal("fetch",fetchMock);
});
afterEach(()=>{
 vi.unstubAllGlobals();
});

function fillCetian(){
 for(const [label,value]of [
  ["真实农历年","2000"],["真实农历月","2"],["真实农历日","20"],
  ["真实时辰地支（子=0…亥=11）","6"]
 ])fireEvent.change(screen.getByLabelText(label),{target:{value}});
}

describe("网页 /predict/native · 策天",()=>{
 it("完整命盘经生产信封取数并按真实字段渲染十二宫",async()=>{
  fetchMock.mockImplementation(async()=>reply(envelope(fullChart,{completeCetianAvailable:true})));
  const onComplete=vi.fn();
  render(<CetianNatalPanel onComplete={onComplete} onSourceDirty={()=>{}}/>);
  fillCetian();
  fireEvent.click(screen.getByText("按实测农历起完整命盘并回填断诀"));
  await waitFor(()=>expect(screen.getByLabelText("策天完整命盘")).toBeTruthy());

  const {url,body}=posted();
  expect(url).toBe("/api/v1/predict/native");
  expect(body.endpoint).toBe("mingother/cetian/full-chart");
  expect(body.params).toMatchObject({
   lunar_year:2000,lunar_month:2,lunar_day:20,hour_branch:6,
   method:"book",star_order:"reverse",shen_gong_mode:"yizheng",
   daxian_mode:"yiyu",brightness_school:"yiyu",gender:"男",
  });
  expect(onComplete).toHaveBeenCalledWith(fullChart);
  expect(screen.getByLabelText("策天完整命盘").textContent).toContain("命宫 子");
  expect(screen.getByLabelText("策天十二宫").textContent).toContain("紫微");
  // 网页不得假调桌面 universal 通道
  expect(native).not.toHaveBeenCalled();
 });

 it("HTTP 错误 / ResultCode 非 0 / 缺 Result / 残缺十二宫均 fail-closed",async()=>{
  fetchMock.mockImplementation(async()=>reply({code:"ENGINE_ERROR",message:"Rust 计算进程未启动"},503));
  const {unmount}=render(<CetianNatalPanel onComplete={()=>{}} onSourceDirty={()=>{}}/>);
  fillCetian();
  fireEvent.click(screen.getByText("按实测农历起完整命盘并回填断诀"));
  await waitFor(()=>expect(screen.getByRole("alert").textContent).toContain("Rust 计算进程未启动"));
  expect(screen.getByRole("alert").textContent).toContain("排盘计算暂未完成");
  expect(screen.queryByLabelText("策天完整命盘")).toBeNull();
  unmount();

  fetchMock.mockImplementation(async()=>reply({ResultCode:-2,error:"full-chart 参数被拒绝"}));
  render(<CetianNatalPanel onComplete={()=>{}} onSourceDirty={()=>{}}/>);
  fillCetian();
  fireEvent.click(screen.getByText("按实测农历起完整命盘并回填断诀"));
  await waitFor(()=>expect(screen.getByRole("alert").textContent).toContain("排盘计算暂未完成"));
  expect(screen.getByRole("alert").textContent).toContain("full-chart 参数被拒绝");
  cleanup();

  fetchMock.mockImplementation(async()=>reply({ResultCode:0,completeCetianAvailable:false}));
  render(<CetianNatalPanel onComplete={()=>{}} onSourceDirty={()=>{}}/>);
  fillCetian();
  fireEvent.click(screen.getByText("按实测农历起完整命盘并回填断诀"));
  await waitFor(()=>expect(screen.getByRole("alert").textContent).toContain("排盘计算暂未完成，当前计算服务返回结果不完整"));
  expect(screen.queryByLabelText("策天完整命盘")).toBeNull();
  cleanup();

  // 声称 coreChartAvailable=true 却只给 11 宫：拒绝渲染残缺盘。
  fetchMock.mockImplementation(async()=>reply(envelope({...fullChart,palaces:palaces.slice(0,11)},
   {completeCetianAvailable:true})));
  render(<CetianNatalPanel onComplete={()=>{}} onSourceDirty={()=>{}}/>);
  fillCetian();
  fireEvent.click(screen.getByText("按实测农历起完整命盘并回填断诀"));
  await waitFor(()=>expect(screen.getByRole("alert").textContent).toContain("策天十二宫结果不完整"));
  expect(screen.queryByLabelText("策天完整命盘")).toBeNull();
 });
});
