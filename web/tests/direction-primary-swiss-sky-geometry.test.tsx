import React from "react";
import {beforeEach,describe,expect,it,vi} from "vitest";
import {fireEvent,render,screen,within} from "@testing-library/react";
import {PrimaryDirSpherePanel} from "../src/direction/techniquePanels";
import { TestDirectionBoard as AstroDirectBoard } from './support/directionRadixFixture';
const native=vi.hoisted(()=>({tauri:true,invoke:vi.fn()}));
vi.mock("../src/platform/tauriBridge",()=>({isTauri:()=>native.tauri,invokeUniversalBackendRpc:native.invoke}));
const chart={
 params:{date:"2000/01/01",time:"12:00:00",zone:"+08:00",latitude:39.9,longitude:116.4},
 result:{chart:{objects:[{id:"Sun",lon:280},{id:"Moon",lon:154}]}},
};
const params={date:"2000/01/01",time:"12:00:00",zone:"+08:00",latitude:"39.9",longitude:"116.4"};
/** 金标 b01-pd_sky_geometry 的真值片段（frame 8 键 + 7 个点 + circles + rows 首末行）。 */
const sky={
 frame:{armc:276.9509203972028,phi:39.9,eps:23.442362123789202,epsMean:23.440580404912346,
  jd:2447892.6666666665,pdMethod:"core_alchabitius",pdType:0,pdTimeKey:"Ptolemy"},
 points:{
  "N_Asc_0":{lon:11.823856520568034,lat:33.2516168952549,ra:355.7445226019077,
   decl:34.83607986935127,raZ:10.872329238317846,declZ:4.675377675485135,kind:"angle"},
  "N_MC_0":{lon:276.38214038055395,lat:33.2516168952549,ra:275.41524483143604,
   decl:9.930936042018857,raZ:276.9508275916507,declZ:-23.28671259490493,kind:"angle"},
  "N_Vertex_0":{lon:184.98831017987447,lat:0,ra:183.1,decl:-2.5,raZ:184.2,declZ:-3.1,kind:"vertex"},
  "N_North Node_0":{lon:316.86334323207967,lat:0,ra:316.1,decl:-19.4,raZ:316.5,declZ:-19.9,kind:"node"},
  "N_Pars Fortuna_0":{lon:60.13805364522557,lat:0,ra:61.2,decl:23.1,raZ:61.6,declZ:23.5,kind:"lot"},
  "N_Jupiter_0":{lon:95.19365033765915,lat:-0.11779759643045594,ra:95.65288591148565,
   decl:23.220921024513473,raZ:96.1,declZ:23.6,kind:"planet"},
  "S_Jupiter_90":{lon:185.19365033765916,lat:-0.11779759643045594,ra:184.72036691852364,
   decl:-1.9,raZ:185.1,declZ:-2.063640661802005,kind:"aspect"},
 },
 circles:{"N_Asc_0":{type:"horizon-east"},"N_MC_0":{type:"meridian"},
  "N_Vertex_0":{type:"prime-vertical"},"N_Jupiter_0":{type:"hour-circle"}},
 rows:[
  {i:0,arc:0.1202187830573962,prom:"S_Neptune_90",sig:"N_Asc_0",cat:"Z",date:"1990-02-14 01:06:59"},
  {i:686,arc:-99.88882066627833,prom:"D_North Node_120",sig:"N_Jupiter_0",cat:"Z",date:"2089-11-21 14:04:08"},
 ],
};
beforeEach(()=>{native.tauri=true;native.invoke.mockReset().mockResolvedValue(sky);});
/* The horizon display choice updates the accessible control and the underlying rendered projection. */

describe("主限原版：严格四键天球帧（frame/points/circles/rows）",()=>{
 it("地平投影与星体坐标保留实际读数",async()=>{
  render(<PrimaryDirSpherePanel chart={chart} chartParams={params}/>);
  fireEvent.click(await screen.findByText("地平投影与星体坐标"));
  expect(await screen.findByRole("table",{name:"主限天球原生恒星几何"})).toBeTruthy();
  expect(screen.getByText(/RAMC 276\.9509°/)).toBeTruthy();
  expect(screen.getByText(/平黄赤交角 23\.44058°/)).toBeTruthy();
  expect(screen.getByLabelText("主限天球参考坐标")).not.toHaveTextContent(/pdType|core_alchabitius/);
  expect(screen.getByRole("img",{name:"真实地平投影天球"})).toBeTruthy();
  expect(native.invoke).toHaveBeenCalledWith("astro_predictive_native",{
   method:"pd_sky_geometry",params:expect.objectContaining({
    date:"2000/01/01",lat:"39.9",lon:"116.4",zone:"+08:00"})
  });
 });
 it("主限事件表按后端顺序逐行展示，不重排不重算",async()=>{
  render(<PrimaryDirSpherePanel chart={chart} chartParams={params}/>);
  fireEvent.click(await screen.findByText("地平投影与星体坐标"));
  const table=await screen.findByRole("table",{name:"主限天球事件表"});
  expect(table).toBeTruthy();
  expect(within(table).getByText(/90度左相位处/)).toBeVisible();
  expect(table).not.toHaveTextContent("S_Neptune_90");
  expect(screen.getByText("1990-02-14 01:06:59")).toBeTruthy();
  expect(screen.getByText("-99.888821°")).toBeTruthy();
  expect(screen.getByText(/共 2 条主限事件/)).toBeTruthy();
 });
 it("圈归属表按 circles 显示天球大圈中文名",async()=>{
  render(<PrimaryDirSpherePanel chart={chart} chartParams={params}/>);
  fireEvent.click(await screen.findByText("地平投影与星体坐标"));
  const table=await screen.findByRole("table",{name:"主限天球圈归属"});
  expect(table).toBeTruthy();
  expect(within(table).getByText("地平东")).toBeTruthy();
  expect(within(table).getByText("卯酉圈")).toBeTruthy();
 });
 it("地平投影由 frame.armc/phi 与点赤道坐标换算，可切换地平线下",async()=>{
  render(<PrimaryDirSpherePanel chart={chart} chartParams={params}/>);
  fireEvent.click(await screen.findByText("地平投影与星体坐标"));
  expect(await screen.findByRole("img",{name:"真实地平投影天球"})).toBeTruthy();
  expect(screen.getByText(/真黄赤交角 23\.44236°/)).toBeTruthy();
  const checkbox=screen.getByRole("checkbox",{name:"显示地平线下星体"});
  expect(checkbox).not.toBeChecked();
  fireEvent.click(checkbox);
  expect(checkbox).toBeChecked();
 });
 it("没有真实本命数据时不会生成默认虚构数值",()=>{
  render(<PrimaryDirSpherePanel chartParams={params}/>);
  expect(screen.getByText(/缺少本命真实出生数据/)).toBeTruthy();
  expect(screen.queryByRole("table")).toBeNull();
  expect(native.invoke).not.toHaveBeenCalled();
 });
 it("网页环境同样请求真实天球帧，不输出假主限盘",async()=>{
  native.tauri=false;
  render(<PrimaryDirSpherePanel chart={chart} chartParams={params}/>);
  fireEvent.click(await screen.findByText("地平投影与星体坐标"));
  expect(await screen.findByRole("img",{name:"真实地平投影天球"})).toBeTruthy();
  expect(native.invoke).toHaveBeenCalledWith("astro_predictive_native",
   expect.objectContaining({method:"pd_sky_geometry"}));
 });
 it("星运实际28入口切换主限双圈/天球",async()=>{
  render(<AstroDirectBoard chart={chart}/>);
  fireEvent.click(screen.getAllByTitle(/主限弧投影双圈星盘/)[0]);
  expect(await screen.findByRole("tabpanel",{name:"主限法盘"})).toBeTruthy();
  fireEvent.click(screen.getAllByTitle(/天球与地平赤道3D空间解析/)[0]);
  expect(await screen.findByLabelText("原生主限天球本命地平投影")).toBeTruthy();
 });
});
