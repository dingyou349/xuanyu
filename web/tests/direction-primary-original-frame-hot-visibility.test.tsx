import React from "react";
import {describe,it,expect,afterEach} from "vitest";
import {render,screen,fireEvent,cleanup} from "@testing-library/react";
import {AstroOriginalPrimaryEvent3DSphere} from
 "../src/direction/AstroOriginalPrimaryEvent3DSphere";
import {originalPrimaryGroupVisibility,
 ORIGINAL_PD_FRAME_DEFAULTS} from
 "../src/direction/astroPrimaryLayerVisibilityOriginal";
import {originalPrimaryFrameAnnotations,dot,eastOf,northOf,zenithOf} from
 "../src/direction/astroPrimarySphereGeometry";
afterEach(()=>{
 cleanup();
 for(const k of ["horosa.pdsphere.frameLayers",
  "horosa.pdsphere.starfield","horosa.pdsphere.showHouses"])
  localStorage.removeItem(k);
});
/* The frame and starfield visibility switches retain their selected state when the view is rebuilt. */

describe("Windows主限七层框架/宫首/星空/位置圈就地显隐",()=>{
 it("七层默认开启且所有分组键完整（禁用不销毁几何）",()=>{
  expect(originalPrimaryGroupVisibility(
   ORIGINAL_PD_FRAME_DEFAULTS,false,true,true)).toEqual({
   ecliptic:true,eclipticLabels:true,grid:true,equator:true,equatorLabels:true,
   horizon:true,horizonLabels:true,meridian:true,meridianLabels:true,
   primeVertical:true,primeVerticalLabels:true,
   houses:false,houseLabels:false,starfield:true,position:true
  });
 });
 it("标注受对应的圈和总标注开关共同控制",()=>{
  const bare={...ORIGINAL_PD_FRAME_DEFAULTS,labels:false};
  expect(originalPrimaryGroupVisibility(bare,true,true,true))
   .toMatchObject({ecliptic:true,eclipticLabels:false,
    equator:true,equatorLabels:false,horizon:true,horizonLabels:false,
    meridian:true,meridianLabels:false,primeVertical:true,primeVerticalLabels:false,
    houses:true,houseLabels:true,starfield:true,position:true});
  expect(originalPrimaryGroupVisibility({
   ...ORIGINAL_PD_FRAME_DEFAULTS,ecliptic:false},true,false,false))
   .toMatchObject({ecliptic:false,eclipticLabels:false,
    houses:true,houseLabels:true,starfield:false,position:false});
 });
 it("四圈名称、方位和升落浮标处于参考天球的对应位置",()=>{
  const ramc=100,phi=32;
  const labels=originalPrimaryFrameAnnotations(ramc,phi);
  const byName=(text:string)=>labels.find(a=>a.text===text)!;
  expect(labels.map(a=>a.text)).toEqual([
   "天赤道","天顶","东点","北点","地平圈","子午圈","卯酉圈","东 · 升 ↑","↓ 西 · 落"
  ]);
  const zen=zenithOf(ramc,phi),east=eastOf(ramc),north=northOf(ramc,phi)!;
  expect(dot(byName("天顶").point,zen)).toBeCloseTo(1,10);
  expect(dot(byName("东点").point,east)).toBeCloseTo(1,10);
  expect(dot(byName("北点").point,north)).toBeCloseTo(1,10);
  expect(dot(byName("地平圈").point,zen)).toBeCloseTo(0,10);
  expect(dot(byName("子午圈").point,east)).toBeCloseTo(0,10);
  expect(dot(byName("卯酉圈").point,north)).toBeCloseTo(0,10);
  expect(byName("天顶")).toMatchObject({layer:"meridian",mark:true});
  expect(byName("东点")).toMatchObject({layer:"primeVertical",mark:true});
  expect(byName("北点")).toMatchObject({layer:"horizon",mark:true});
  expect(byName("东 · 升 ↑")).toMatchObject({layer:"horizon",beacon:true});
  expect(dot(byName("↓ 西 · 落").point,east)).toBeCloseTo(-1,10);
 });
 it("四圈+网格显隐各自独立，不互相干扰",()=>{
  for(const k of ["grid","equator","horizon","meridian",
   "primeVertical"] as const){
   const flags={...ORIGINAL_PD_FRAME_DEFAULTS,[k]:false};
   const visible=originalPrimaryGroupVisibility(flags,false,true,false);
   expect(visible[k],k).toBe(false);
   if(k!=="grid")expect(visible[`${k}Labels`]).toBe(false);
   for(const other of ["grid","equator","horizon","meridian",
    "primeVertical"] as const)
    if(other!==k)expect(visible[other],other).toBe(true);
  }
 });
 it("真实页面所有框架开关保存与重挂载恢复，不依赖WebGL设备",()=>{
  localStorage.setItem("horosa.pdsphere.frameLayers",
   JSON.stringify(ORIGINAL_PD_FRAME_DEFAULTS));
  const props={ramc:100,natalRamc:90,latitude:31,obliquity:23.44,
   arc:8,projection:"ptolemy",category:"Z",
   significatorId:"N_Moon_0",objects:[],markers:[]};
  const view=render(<AstroOriginalPrimaryEvent3DSphere {...props}/>);
  for(const name of ["主限三维显示赤道网格","主限三维显示子午圈",
   "主限三维显示星座及宫位标签"]){
   const toggle=screen.getByRole("checkbox",{name:name});
   expect(toggle).toBeChecked();
   fireEvent.click(toggle);
   expect(toggle).not.toBeChecked();
  }
  const saved=JSON.parse(localStorage.getItem("horosa.pdsphere.frameLayers")!);
  expect(saved).toMatchObject({grid:false,meridian:false,labels:false});
  const stars=screen.getByRole("checkbox",{name:"主限三维程序化星空"});
  fireEvent.click(stars);expect(localStorage.getItem("horosa.pdsphere.starfield")).toBe("off");
  const houses=screen.getByRole("checkbox",{name:"主限三维显示本命定局宫首"});
  fireEvent.click(houses);
  expect(localStorage.getItem("horosa.pdsphere.showHouses")).toBe("1");
  view.unmount();
  render(<AstroOriginalPrimaryEvent3DSphere {...props}/>);
  expect(screen.getByRole("checkbox",{name:"主限三维显示子午圈"})).not.toBeChecked();
  expect(screen.getByRole("checkbox",{name:"主限三维显示本命定局宫首"})).toBeChecked();
  expect(screen.getByRole("checkbox",{name:"主限三维程序化星空"})).not.toBeChecked();
 });
});
