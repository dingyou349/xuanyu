import {chooseSelectValue} from './helpers/select';
import React from "react";
import {afterEach,beforeEach,describe,expect,it,vi} from "vitest";
import {fireEvent,render,screen,waitFor} from "@testing-library/react";
import {PrimaryDirSpherePanel} from "../src/direction/techniquePanels";
import {readPdSession,writePdSession} from "../src/direction/pdSettingsSession";
import {readPrimaryEvent} from "../src/direction/primaryEventSelection";
import {clearDirectionCalculationCacheSource,setDirectionCalculationCacheSource} from "../src/direction/directionCalculationCache";

const native=vi.hoisted(()=>({tauri:true,invoke:vi.fn()}));
vi.mock("../src/platform/tauriBridge",()=>({
 isTauri:()=>native.tauri,
 invokeUniversalBackendRpc:native.invoke,
}));

const chart={
 params:{date:"2000/01/01",time:"12:00:00",zone:"+08:00",latitude:39.9,longitude:116.4},
 result:{chart:{objects:[{id:"Sun",lon:280},{id:"Moon",lon:154}]}} ,
};
const params={date:"2000/01/01",time:"12:00:00",zone:"+08:00",latitude:"39.9",longitude:"116.4"};
const sky={
 frame:{armc:276.9509203972028,phi:39.9,eps:23.442362123789202,epsMean:23.440580404912346,
  jd:2447892.6666666665,pdMethod:"core_alchabitius",pdType:0,pdTimeKey:"Ptolemy"},
 points:{
  "N_Asc_0":{lon:11.823856520568034,lat:33.2516168952549,ra:355.7445226019077,decl:34.83607986935127,raZ:10.872329238317846,declZ:4.675377675485135,kind:"angle"},
  "N_MC_0":{lon:276.38214038055395,lat:33.2516168952549,ra:275.41524483143604,decl:9.930936042018857,raZ:276.9508275916507,declZ:-23.28671259490493,kind:"angle"},
  "N_Jupiter_0":{lon:95.19365033765915,lat:-0.11779759643045594,ra:95.65288591148565,decl:23.220921024513473,raZ:96.1,declZ:23.6,kind:"planet"},
  "S_Neptune_90":{lon:110,lat:0,ra:112,decl:21,raZ:112,declZ:21,kind:"aspect"},
 },
 circles:{"N_Asc_0":{type:"horizon-east"},"N_MC_0":{type:"meridian"}},
 rows:[
  {i:0,arc:0.1202187830573962,prom:"S_Neptune_90",sig:"N_Asc_0",cat:"Z",date:"1990-02-14 01:06:59"},
  {i:686,arc:-99.88882066627833,prom:"D_North Node_120",sig:"N_Jupiter_0",cat:"Z",date:"2089-11-21 14:04:08"},
 ],
};

beforeEach(()=>{
 native.invoke.mockReset().mockResolvedValue(sky);
 sessionStorage.clear();
 localStorage.clear();
});
afterEach(clearDirectionCalculationCacheSource);

describe("主限天球页接通真实事件时间轴",()=>{
 it("切回时复用同档案的天球几何，仍读取当前主限设置",async()=>{
  const source={...chart,calculationId:'sphere-revisit'};
  setDirectionCalculationCacheSource(source.calculationId);
  const open=()=>render(<PrimaryDirSpherePanel chart={source} chartParams={params}/>);
  const first=open();
  await screen.findByLabelText("主限天球参考坐标");
  first.unmount();
  const same=open();
  await screen.findByLabelText("主限天球参考坐标");
  expect(native.invoke).toHaveBeenCalledTimes(1);
  same.unmount();
  writePdSession(chart.params,{pdYears:150});
  open();
  await screen.findByLabelText("主限天球参考坐标");
  expect(native.invoke).toHaveBeenCalledTimes(2);
  expect(native.invoke.mock.lastCall?.[1].params.pdYears).toBe(150);
 });

 it("显示真实双泳道时间轴与静态原生三维天球",async()=>{
  render(<PrimaryDirSpherePanel chart={chart} chartParams={params}/>);
  expect(await screen.findByLabelText("主限G4双泳道生命时间轴")).toBeTruthy();
  expect(screen.getByLabelText("主限三维球面画布")).toBeTruthy();
  expect(screen.getByRole("button",{name:/主限事件 1 .*海左90°/})).toBeTruthy();
 });

 it('释放或界行设置下说明天球时间轴采用相位事件而非框架事件表',async()=>{
  for(const framework of ['release','bounds']){
   writePdSession(chart.params,{pdFramework:framework});
   const view=render(<PrimaryDirSpherePanel chart={chart} chartParams={params}/>);
   expect(await screen.findByLabelText('主限天球事件来源说明'))
    .toHaveTextContent('相位主限事件');
   expect(screen.getByLabelText('主限天球事件来源说明')).toHaveTextContent('主限法');
   view.unmount();sessionStorage.clear();
  }
 });

 it("点击时间轴事件只写入真实后端行并驱动共享事件选择",async()=>{
  render(<PrimaryDirSpherePanel chart={chart} chartParams={params}/>);
  const event=await screen.findByRole("button",{name:/主限事件 1 .*海左90°/});
  fireEvent.click(event);
  await waitFor(()=>{
   const raw=sessionStorage.getItem("horosa.primary.original.event.v1");
   expect(raw).toBeTruthy();
   const selected=JSON.parse(raw!);
   expect(selected.degree).toBe(0.1202187830573962);
   expect(selected.promittorId).toBe("S_Neptune_90");
   expect(selected.significatorId).toBe("N_Asc_0");
   expect(selected.date).toBe("1990-02-14 01:06:59");
  });
 });

 it("天球响应的南半球读法传到事件标注，动画仍使用物理坐标",async()=>{
  native.invoke.mockResolvedValue({...sky,labelTurn:180});
  render(<PrimaryDirSpherePanel chart={chart} chartParams={params}/>);
  fireEvent.click(await screen.findByRole("button",{name:/主限事件 1 .*海左90°/}));
  expect(await screen.findByLabelText("主限天球事件标注"))
   .toHaveTextContent("λ=290°00′ β=0°00′ · α=112°00′ δ=21°00′");
  expect(screen.getByLabelText("主限三维动画终点及相遇圈残差"))
   .toHaveTextContent("RA 111.879781°");
 });

 it("修改时间轴年限实际重新请求原生天球并更新标尺",async()=>{
  render(<PrimaryDirSpherePanel chart={chart} chartParams={params}/>);
  await screen.findByLabelText("主限年龄轴真实计算上限");
  chooseSelectValue('主限年龄轴真实计算上限','150');
  await waitFor(()=>expect(native.invoke).toHaveBeenCalledWith(
   "astro_predictive_native",expect.objectContaining({
    method:"pd_sky_geometry",params:expect.objectContaining({pdYears:150})
   })));
 });

 it("按主限已应用的相位与自定义界表发出同一真实天球请求",async()=>{
  const customTermsDay=Array.from({length:12},()=>[
   ["jupiter",6],["venus",6],["mercury",6],["mars",6],["saturn",6]]);
  writePdSession(chart.params,{pdTerms:1,termsVariant:4,pdYearDays:1,
   pdaspects:[0,60,90],customTermsDay,customTermsNight:null});
  render(<PrimaryDirSpherePanel chart={chart} chartParams={params}/>);
  await waitFor(()=>expect(native.invoke).toHaveBeenCalledWith(
   "astro_predictive_native",expect.objectContaining({
    method:"pd_sky_geometry",params:expect.objectContaining({
     pdTerms:1,termsVariant:4,pdYearDays:1,pdaspects:[0,60,90],customTermsDay,
     customTermsNight:null})
   })));
 });

 it("本命参数由调用方补充分宫时仍恢复已应用主限设置",async()=>{
  const fullParams={...params,hsys:9};
  writePdSession(fullParams,{pdFrame:"regiomontanus",pdProjection:"regiomontanus",
   pdTerms:1,termsVariant:2,pdaspects:[0,90]});
  render(<PrimaryDirSpherePanel chart={chart} chartParams={fullParams}/>);
  await waitFor(()=>expect(native.invoke).toHaveBeenCalledWith(
   "astro_predictive_native",expect.objectContaining({method:"pd_sky_geometry",
    params:expect.objectContaining({hsys:9,pdFrame:"regiomontanus",
     pdProjection:"regiomontanus",pdTerms:1,termsVariant:2,pdaspects:[0,90]})
   })));
 });

 it("主限法盘应用的方法随事件及天球请求保留，不回落到本命盘旧方法",async()=>{
  const previous={...chart,params:{...chart.params,pdMethod:"core_alchabitius"}};
  writePdSession(params,{pdMethod:"placidus",pdProjection:"placidus",pdFrame:"placidus"});
  render(<PrimaryDirSpherePanel chart={previous} chartParams={params}/>);
  await waitFor(()=>expect(native.invoke).toHaveBeenCalledWith(
   "astro_predictive_native",expect.objectContaining({method:"pd_sky_geometry",
    params:expect.objectContaining({pdMethod:"placidus",pdProjection:"placidus",pdFrame:"placidus"})})));
  fireEvent.click(await screen.findByRole("button",{name:/主限事件 1 .*海左90°/}));
  expect(readPrimaryEvent(params)).toMatchObject({pdOptions:{pdMethod:"placidus"}});
 });

 it("自定义界表选中事件以本命身份读取并使用天球接口返回的点",async()=>{
  const customTermsDay=Array.from({length:12},()=>[
   ["jupiter",6],["venus",6],["mercury",6],["mars",6],["saturn",6]]);
  writePdSession(chart.params,{pdTerms:1,termsVariant:4,
   customTermsDay,customTermsNight:null});
  render(<PrimaryDirSpherePanel chart={chart} chartParams={params}/>);
  fireEvent.click(await screen.findByRole("button",{name:/主限事件 1 .*海左90°/}));
  expect(readPrimaryEvent(params)).toMatchObject({
   degree:0.1202187830573962,pdOptions:{pdTerms:1,termsVariant:4,
    customTermsDay,customTermsNight:null}});
  expect(await screen.findByLabelText("主限三维动画终点及相遇圈残差"))
   .toHaveTextContent("RA 111.879781°");
  expect(native.invoke.mock.calls.some(([,call])=>
   call?.method==="primary_directed_chart")).toBe(false);
 });

 it("界推运事件按原版直接从真实天球点播放，不请求赤经法盘",async()=>{
  writePdSession(chart.params,{pdtype:2});
  native.invoke.mockResolvedValue({...sky,
   points:{...sky.points,"N_Sun_180":{lon:210,lat:0,ra:200,decl:5,
    raZ:200,declZ:5,kind:"aspect"}},
   rows:[{i:0,arc:25,prom:"N_Sun_180",sig:"N_Jupiter_0",cat:"T",
    date:"2025-01-01 12:00:00"}]});
  render(<PrimaryDirSpherePanel chart={chart} chartParams={params}/>);
  fireEvent.click(await screen.findByRole("button",{name:/主限事件 1 .*日180°/}));
  expect(await screen.findByLabelText("主限三维动画终点及相遇圈残差"))
   .toHaveTextContent("RA 175.000000°");
  expect(native.invoke.mock.calls.some(([,call])=>
   call?.method==="primary_directed_chart")).toBe(false);
 });

 it("使用天球响应中该事件应星的位置圈类型及真实采样点",async()=>{
  writePdSession(chart.params,{pdProjection:"horosa_legacy"});
  native.invoke.mockResolvedValue({...sky,
   circles:{...sky.circles,"N_Jupiter_0":{type:"sampled",points:[[
    {ra:90,decl:20},{ra:91,decl:21}]]}},
   rows:[{i:0,arc:15,prom:"S_Neptune_90",sig:"N_Jupiter_0",cat:"Z",
    date:"2015-01-01 12:00:00"}]});
  render(<PrimaryDirSpherePanel chart={chart} chartParams={params}/>);
  fireEvent.click(await screen.findByRole("button",{name:/主限事件 1 .*海左90°/}));
  expect(await screen.findByLabelText("主限位置圈类型"))
   .toHaveTextContent("sampled");
  expect(screen.getByLabelText("主限位置圈类型")).toHaveTextContent("2 个实测采样点");
 });

 it("接口缺失事件点时明确提示，不绘制虚构的运动端点",async()=>{
  const points={...sky.points};delete (points as Partial<typeof sky.points>)["S_Neptune_90"];
  native.invoke.mockResolvedValue({...sky,points});
  render(<PrimaryDirSpherePanel chart={chart} chartParams={params}/>);
  fireEvent.click(await screen.findByRole("button",{name:/主限事件 1 .*海左90°/}));
  const notice=await screen.findByLabelText("主限天球事件点缺失");
  expect(notice).toHaveTextContent(/90度左相位处缺少坐标/);
  expect(notice).not.toHaveTextContent("S_Neptune_90");
  expect(screen.queryByLabelText("主限三维动画终点及相遇圈残差")).toBeNull();
 });

 it("静态球点选星体时选择年表中真实关联行",async()=>{
  render(<PrimaryDirSpherePanel chart={chart} chartParams={params}/>);
  await screen.findByLabelText("主限三维从真实星点选应期");
  chooseSelectValue('主限三维从真实星点选应期','N_Jupiter_0');
  await waitFor(()=>expect(JSON.parse(sessionStorage.getItem(
   "horosa.primary.original.event.v1")||"null")).toMatchObject({
    degree:-99.88882066627833,promittorId:"D_North Node_120",
    significatorId:"N_Jupiter_0"}));
 });

 it("天球扩展勾选应星与迫星后重算，并保留原主限设置",async()=>{
  writePdSession(chart.params,{pdProjection:"regiomontanus",pdaspects:[0,90],
   pdYears:65,pdSignificators:["Spirit"],pdPromissorTypes:[]});
  render(<PrimaryDirSpherePanel chart={chart} chartParams={params}/>);
  fireEvent.click(await screen.findByRole("button",{name:/天球扩展/}));
  fireEvent.click(screen.getByRole("checkbox",{name:"下降 DSC"}));
  await waitFor(()=>expect(native.invoke).toHaveBeenLastCalledWith(
   "astro_predictive_native",expect.objectContaining({method:"pd_sky_geometry",
    params:expect.objectContaining({pdProjection:"regiomontanus",pdYears:65,
     pdaspects:[0,90],pdSignificators:["Spirit","Desc"],pdPromissorTypes:[]})})));
  fireEvent.click(screen.getByRole("checkbox",{name:"宫始点"}));
  await waitFor(()=>expect(native.invoke).toHaveBeenLastCalledWith(
   "astro_predictive_native",expect.objectContaining({method:"pd_sky_geometry",
    params:expect.objectContaining({pdSignificators:["Spirit","Desc"],
     pdPromissorTypes:["cusps"]})})));
  expect(readPdSession(params)).toMatchObject({pdProjection:"regiomontanus",
   pdaspects:[0,90],pdYears:65,pdSignificators:["Spirit","Desc"],
   pdPromissorTypes:["cusps"]});
 });

 it("天球扩展变更撤销旧事件，过期请求结果不能覆盖新请求",async()=>{
  let resolveFirst:(value:typeof sky)=>void=()=>{};
  let resolveSecond:(value:typeof sky)=>void=()=>{};
  native.invoke.mockResolvedValueOnce(sky)
   .mockImplementationOnce(()=>new Promise(resolve=>{resolveFirst=resolve}))
   .mockImplementationOnce(()=>new Promise(resolve=>{resolveSecond=resolve}));
  render(<PrimaryDirSpherePanel chart={chart} chartParams={params}/>);
  fireEvent.click(await screen.findByRole("button",{name:/主限事件 1 .*海左90°/}));
  fireEvent.click(screen.getByRole("button",{name:/天球扩展/}));
  fireEvent.click(screen.getByRole("checkbox",{name:"下降 DSC"}));
  fireEvent.click(screen.getByRole("checkbox",{name:"宫始点"}));
  expect(readPrimaryEvent(params)).toBeNull();
  resolveSecond({...sky,rows:[sky.rows[1]]});
  expect(await screen.findByRole("button",{name:/北交右120°/})).toBeTruthy();
  resolveFirst(sky);
  await waitFor(()=>expect(screen.queryByRole("button",{name:/海左90°/})).toBeNull());
 });

 it("天球扩展面板可关闭、按 Escape 或点击外部收起",async()=>{
  render(<PrimaryDirSpherePanel chart={chart} chartParams={params}/>);
  const trigger=await screen.findByRole("button",{name:/天球扩展/});
  fireEvent.click(trigger);
  fireEvent.click(screen.getByRole("button",{name:"关闭天球扩展"}));
  expect(screen.queryByRole("group",{name:"主限天球应星与迫星扩展"})).toBeNull();
  fireEvent.click(trigger);fireEvent.keyDown(document,{key:"Escape"});
  expect(screen.queryByRole("group",{name:"主限天球应星与迫星扩展"})).toBeNull();
  fireEvent.click(trigger);fireEvent.pointerDown(document.body);
  expect(screen.queryByRole("group",{name:"主限天球应星与迫星扩展"})).toBeNull();
 });

 it("天球请求失败后可重试并恢复真实时间轴",async()=>{
  native.invoke.mockRejectedValueOnce(new Error("服务暂不可用")).mockResolvedValueOnce(sky);
  render(<PrimaryDirSpherePanel chart={chart} chartParams={params}/>);
  expect(await screen.findByRole("alert")).toHaveTextContent("服务暂不可用");
  fireEvent.click(screen.getByRole("button",{name:"重试天球计算"}));
  expect(await screen.findByLabelText("主限G4双泳道生命时间轴")).toBeTruthy();
  expect(screen.queryByRole("alert")).toBeNull();
 });
});
