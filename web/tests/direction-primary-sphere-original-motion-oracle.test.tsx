import React from "react";
import {describe,it,expect} from "vitest";
import {render,screen,fireEvent,cleanup} from "@testing-library/react";
import {
 originalPromissorEq,originalPromissorSpin,originalPlayDuration,
 originalEaseInOutCubic,originalPrimaryArcPath,originalAutoResetSpin,
 spherical,rotateByArc
} from "../src/direction/astroPrimarySphereGeometry";
import {AstroOriginalPrimaryEvent3DSphere} from
 "../src/direction/AstroOriginalPrimaryEvent3DSphere";
const close=(actual:number,want:number)=>expect(actual).toBeCloseTo(want,10);
const star={ra:70.12,decl:21.5,raZ:69.6,declZ:21.4};
const marker={
 id:"FS_Aldebaran_0",role:"promittor" as const,kind:"star",
 natal:{...star,lon:69.01,lat:0.34},
 directed:{ra:82.62,decl:21.5,raZ:82.1,declZ:21.4,
  lon:80.5,lat:0.34,lonZ:80.5}
};
describe("Windows PD sphereMath 原版JS实运行金标：主限3D动画",()=>{
 it("Z/T模式迫星必须用零纬投影，M必须保留真实纬，不能混入本命真实赤纬",()=>{
  expect(originalPromissorEq(star,"Z")).toEqual({ra:69.6,decl:21.4});
  expect(originalPromissorEq(star,"M")).toEqual({ra:70.12,decl:21.5});
  expect(originalPromissorEq(star,"T")).toEqual({ra:69.6,decl:21.4});
  expect(originalPromissorEq({ra:78,decl:-21},"Z"))
   .toEqual({ra:78,decl:-21});
 });
 it("选中恒星3D经纬路径以原版迫星有效赤经为起点，保留运动圈赤纬",()=>{
  for(const cat of ["Z","M"]){
   const start=originalPromissorEq(star,cat);
   const path=originalPrimaryArcPath(start,12.5,"N_Moon_0",cat);
   expect(path).toHaveLength(97);
   const first=spherical(start.ra,start.decl);
   close(path[0].x,first.x);
   close(path[0].y,first.y);
   close(path[0].z,first.z);
   const at=rotateByArc(start,originalPromissorSpin(12.5,"N_Moon_0",cat));
   const end=spherical(at.ra,at.decl);
   close(path[96].x,end.x);
   close(path[96].y,end.y);
   close(path[96].z,end.z);
   expect(path.every(v=>Math.abs(Math.hypot(v.x,v.y,v.z)-1)<1e-10)).toBe(true);
  }
 });
 it("原版主限号序：行星顺向+arc，MC轴和M/T两类-arc，converse不二次翻转",()=>{
  expect([
   originalPromissorSpin(12.5,"N_Moon_0","Z"),
   originalPromissorSpin(12.5,"N_MC_0","Z"),
   originalPromissorSpin(-12.5,"N_Moon_0","M"),
   originalPromissorSpin(12.5,"N_Moon_0","T")
  ]).toEqual([12.5,-12.5,12.5,-12.5]);
  const path=originalPrimaryArcPath(star,-12.5,"N_MC_0","Z");
  const target=spherical(82.62,21.5);
  close(path[96].y,spherical(star.ra,star.decl).y);
  // A negative arc applied to an axis may move to increasing RA.
  close(path[96].x,target.x);
 });
 it("原版长短弧门槛与三次缓动：实际执行源码golden逐数字",()=>{
  expect([12.5,60,60.001].map(originalPlayDuration))
   .toEqual([2500,2500,4000]);
  for(const [progress,want] of [
   [0,0],[0.125,0.0078125],[0.25,0.0625],[0.5,0.5],
   [0.75,0.9375],[0.875,0.9921875],[1,1]
  ] as const)close(originalEaseInOutCubic(progress),want);
  expect(originalEaseInOutCubic(-1)).toBe(0);
  expect(originalEaseInOutCubic(2)).toBe(1);
 });
 it("Windows原版播放后600毫秒保持事件角，900毫秒三次缓动返回本命",()=>{
  for(const spin of [12.5,-23.6]){
   close(originalAutoResetSpin(spin,0),spin);
   close(originalAutoResetSpin(spin,600),spin);
   close(originalAutoResetSpin(spin,825),spin*(1-0.0625));
   close(originalAutoResetSpin(spin,1050),spin*0.5);
   close(originalAutoResetSpin(spin,1275),spin*(1-0.9375));
   close(originalAutoResetSpin(spin,1500),0);
  }
 });
 it("3D自动复位偏好使用原版本地键，控制勾选可持久保存",()=>{
  const key="horosa.pdsphere.autoResetAfterPlay";
  localStorage.setItem(key,"1");
  const {unmount}=render(<AstroOriginalPrimaryEvent3DSphere
   ramc={112.5} natalRamc={100} latitude={31.23} obliquity={23.44}
   arc={-12.5} projection="regiomontanus" category="M"
   significatorId="N_MC_0" objects={[]} markers={[marker]}/>);
  const toggle=screen.getByRole("checkbox",{name:"播放后自动复位"});
  expect(toggle).toBeChecked();
  fireEvent.click(toggle);
  expect(toggle).not.toBeChecked();
  expect(localStorage.getItem(key)).toBe("0");
  unmount();
  localStorage.removeItem(key);
  cleanup();
 });
 it("无WebGL拒绝假画布，仍呈现选中目标位置圈和控制入口",()=>{
  render(<AstroOriginalPrimaryEvent3DSphere
   ramc={112.5} natalRamc={100} latitude={31.23} obliquity={23.44}
   arc={12.5} projection="regiomontanus" category="Z"
   significatorId="N_Moon_0" objects={[]} markers={[marker]}/>);
  expect(screen.getByRole("group",{name:"主限三维控制"})).toBeTruthy();
  expect(screen.getByRole("button",{name:"播放所选主限弧"})).toHaveProperty(
   "disabled",true);
  expect(screen.getAllByRole("status").some(p=>
   /WebGL/.test(p.textContent||""))).toBe(true);
  expect(screen.getByLabelText("主限三维球面画布").querySelector("canvas")).toBeNull();
 });
});
