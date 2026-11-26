import React from "react";
import {describe,it,expect} from "vitest";
import {render,screen} from "@testing-library/react";
import {AstroOriginalPrimaryEvent3DSphere}
 from "../src/direction/AstroOriginalPrimaryEvent3DSphere";
import {
 ORIGINAL_PULSE_MS,ORIGINAL_SCRUB_MS,originalPrimaryPulseEnvelope,
 originalPrimaryPulseEmissive,originalPrimaryPulseLineMix,
 originalPrimaryScrubFraction,originalPrimaryDrawRange,
 originalPromissorSpin
} from "../src/direction/astroPrimarySphereGeometry";
const close=(a:number,b:number)=>expect(a).toBeCloseTo(b,9);
const star={
 id:"FS_Aldebaran_0",role:"promittor" as const,kind:"star",
 natal:{lon:69.01,lat:.34,ra:70.12,decl:21.5,raZ:69.6,declZ:21.4},
 directed:{lon:80.5,lat:.34,ra:82.62,decl:21.5,raZ:82.1,
  declZ:21.4,lonZ:80.5}
};
const moon={
 id:"N_Moon_0",role:"significator" as const,kind:"body",
 natal:{lon:100,lat:2,ra:105,decl:11,raZ:104,declZ:10},
 directed:{lon:112.5,lat:2,ra:117.5,decl:11,raZ:116.5,
  declZ:10,lonZ:111.5}
};
describe("Windows PDSphereEngine真实源执行：应星圈双脉冲和主限弧定位",()=>{
 it("原版PDSphereEngine._pulseSelection逐帧金标：1100ms产生两峰",()=>{
  expect(ORIGINAL_PULSE_MS).toBe(1100);
  const values=[0,137.5,275,412.5,550,687.5,825,962.5,1100]
   .map(originalPrimaryPulseEmissive);
  [1,1.9,2.8,1.9,1,1.9,2.8,1.9,1]
   .forEach((v,i)=>close(values[i],v));
  close(originalPrimaryPulseEnvelope(275),1);
  close(originalPrimaryPulseEnvelope(550),0);
  close(originalPrimaryPulseEnvelope(825),1);
 });
 it("采样折线无emissive通道时按原版颜色白化85%双峰",()=>{
  for(const [time,want] of [
   [0,0],[137.5,.425],[275,.85],[412.5,.425],
   [550,0],[687.5,.425],[825,.85],[962.5,.425],[1100,0]
  ])close(originalPrimaryPulseLineMix(time),want);
 });
 it("原版rotateToRow 600ms三次缓动，12.5度逆轴号序不双翻",()=>{
  expect(ORIGINAL_SCRUB_MS).toBe(600);
  const samples=[0,150,300,450,600]
   .map(ms=>originalPrimaryScrubFraction(0,1,ms)*12.5);
  [0,.78125,6.25,11.71875,12.5]
   .forEach((v,i)=>close(samples[i],v));
  expect(originalPromissorSpin(12.5,"N_MC_0","Z")).toBe(-12.5);
 });
 it("从已有姿态滑向新的真实弧进度，不从零重新播放",()=>{
  close(originalPrimaryScrubFraction(.75,.25,0),.75);
  close(originalPrimaryScrubFraction(.75,.25,300),.5);
  close(originalPrimaryScrubFraction(.75,.25,600),.25);
  close(originalPrimaryScrubFraction(.75,.25,1200),.25);
  close(originalPrimaryScrubFraction(0,1,-1),0);
  close(originalPrimaryScrubFraction(1,0,1000),0);
 });
 it("原版96段动态实线路径：中点49点，终点97点",()=>{
  expect(originalPrimaryDrawRange(.5)).toBe(49);
  expect(originalPrimaryDrawRange(1)).toBe(97);
  expect(originalPrimaryDrawRange(0)).toBe(1);
  expect(originalPrimaryDrawRange(2)).toBe(97);
  expect(originalPrimaryDrawRange(-2)).toBe(1);
 });
 it("选中当前真实主限事件弧定位控件在无WebGL时禁用，不会模拟天文结果",()=>{
  render(<AstroOriginalPrimaryEvent3DSphere
   ramc={112.5} natalRamc={100} latitude={31.23} obliquity={23.44}
   arc={12.5} projection="ptolemy" category="Z"
   significatorId="N_Moon_0" objects={[]} markers={[star,moon]}/>);
  const input=screen.getByLabelText(
   "所选真实主限事件弧进度") as HTMLInputElement;
  expect(input.type).toBe("range");
  expect(input.disabled).toBe(true);
  expect(input.value).toBe("0");
  expect(screen.getByLabelText("主限弧定位百分比").textContent).toBe("0%");
  expect(screen.getByRole("status", {name:"主限三维WebGL不可用原因"})).toHaveTextContent("可查看真实天球坐标数据");
 });
 it("即使未包含有效迫星或应星，也不能允许滑块触发虚假的演算",()=>{
  render(<AstroOriginalPrimaryEvent3DSphere
   ramc={112.5} natalRamc={100} latitude={31.23} obliquity={23.44}
   arc={12.5} projection="ptolemy" category="Z"
   significatorId="N_Moon_0" objects={[]} markers={[moon]}/>);
  expect((screen.getByLabelText(
   "所选真实主限事件弧进度") as HTMLInputElement).disabled).toBe(true);
 });
});
