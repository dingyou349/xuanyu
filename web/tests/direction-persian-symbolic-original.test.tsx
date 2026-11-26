import {chooseSelectValue} from './helpers/select';
import {describe,it,expect} from "vitest";
import React from "react";
import {render,screen,fireEvent} from "@testing-library/react";
import {originalPersianDirection,buildPersianHits} from "../src/direction/persianSymbolicOriginal";
import {AstroPersianOriginalPanel} from "../src/direction/AstroPersianOriginalPanel";
const sample={
 params:{date:"2000-01-01",time:"12:00:00"},result:{
 chart:{objects:[
 {id:"Sun",lon:359.6},{id:"Moon",lon:4.5},
 {id:"Mercury",lon:65},{id:"North Node",lon:90},
 {id:"South Node",lon:270}
 ],angles:[{id:"Asc",lon:18},{id:"MC",lon:292}]}
}};
const args={age:1,rate:"persian" as const,direction:"direct" as const,orb:1,nodeRetrograde:false};
describe("波斯象征向运·Windows original symbolicdir.py 9–94",()=>{
 it("原版三个年弧以及顺逆方向：只移动对象不移动宫头四轴",()=>{
  const direct=originalPersianDirection(sample,args)!;
  expect(direct.arc).toBe(1);
  expect(direct.objects.find(x=>x.id==="Sun")?.lon).toBeCloseTo(.6);
  expect(direct.axes.find((x:any)=>x.id==="Asc")?.lon).toBe(18);
  const converse=originalPersianDirection(sample,{...args,direction:"converse"})!;
  expect(converse.arc).toBe(-1);
  expect(converse.objects.find(x=>x.id==="Sun")?.lon).toBeCloseTo(358.6);
  const prof=originalPersianDirection(sample,{...args,rate:"prophected"})!;
  expect(prof.arc).toBe(30);
  const naibod=originalPersianDirection(sample,{...args,rate:"naibod"})!;
  expect(naibod.arc).toBeCloseTo(.9856473,9);
 });
 it("修复原版0度跨越合相、135与225补角，交点单独逆移",()=>{
  const d=originalPersianDirection(sample,args)!;
  const sun=d.aspects.find(x=>x.directId==="Sun")?.objects||[];
  expect(sun.some(x=>x.natalId==="Sun"&&x.aspect===0)).toBe(false);
  const d2=originalPersianDirection(sample,{...args,age:.7})!;
  expect(d2.aspects.find(x=>x.directId==="Sun")?.objects.some(x=>
   x.natalId==="Sun"&&x.aspect===0)).toBe(true);
  const reverse=originalPersianDirection(sample,{...args,nodeRetrograde:true})!;
  expect(reverse.objects.find(x=>x.id==="North Node")?.lon).toBe(89);
  expect(reverse.objects.find(x=>x.id==="South Node")?.lon).toBe(269);
 });
 it("移动端源输入无真实本命盘则拒绝伪造返回",()=>{
  expect(originalPersianDirection({},args)).toBeNull();
  render(<AstroPersianOriginalPanel chart={sample}/>);
  expect(screen.getByLabelText("波斯向运完整象征方向")).toBeTruthy();
  fireEvent.change(screen.getByLabelText("波斯向运目标年龄"),{target:{value:"1"}});
  chooseSelectValue("波斯向运年弧口径","naibod");
  chooseSelectValue("波斯向运方向","converse");
  // 向运盘改由后端 `persianchart`（= 参考端 `/predict/persianchart`）产出；本测试环境没有原生桥，
  // 面板必须显式拒绝而不是用前端算一遍顶上 —— 否则就是第二个真值源。
  expect(screen.getByRole("status").textContent).toContain("不能从固定大中小年限表模拟");
  expect(screen.queryByText(/0.985647°/)).toBeNull();
 });
});

describe("波斯向运应期年表 · 原版 AstroPersianDirected.js buildPersianHits",()=>{
 it('独立公元前纪元与负年份输入生成同一应期日期',()=>{
  const bce={...sample,params:{date:'0300/04/09',time:'12:00:00',ad:-1}};
  const signed={...sample,params:{date:'-0300/04/09',time:'12:00:00',ad:1}};
  const plus={...sample,params:{birth:'+0300-04-09 12:00:00',ad:-1}};
  const options={rateKey:'persian' as const,maxYears:90,direction:'direct' as const};
  const bceHit=buildPersianHits(bce,options).find(h=>h.promittor==='Sun'&&h.significator==='Moon'&&h.aspect===0);
  const signedHit=buildPersianHits(signed,options).find(h=>h.promittor==='Sun'&&h.significator==='Moon'&&h.aspect===0);
  expect(bceHit?.date).toBe(signedHit?.date);
  expect(buildPersianHits(plus,options).find(h=>h.promittor==='Sun'&&h.significator==='Moon'&&h.aspect===0)?.date).toBe(signedHit?.date);
  expect(bceHit?.date).toMatch(/^-/);
 });
 it("七政以 0/60/90/120/180 触及本命星体，年龄为 (targetLon-p)/rate 且按上限截断",()=>{
  // 手算：Sun 359.6° → Moon 4.5°，cap=200，rate=1°/年
  // a=0:+4.9;  a=60:+64.9;  a=90:+94.9;  a=120:+124.9;  a=180:+184.9（反向补角 304.9 超出上限）
  const hits=buildPersianHits(sample,{rateKey:"persian",maxYears:200,direction:"direct"});
  const ages=hits.filter(h=>h.promittor==="Sun"&&h.significator==="Moon").map(h=>h.age);
  expect(ages).toEqual([4.9,64.9,94.9,124.9,184.9]);
  expect(hits.every(h=>h.age<=200)).toBe(true);
  expect(hits.every(h=>[0,60,90,120,180].includes(h.aspect))).toBe(true);
  expect(hits.map(h=>h.age)).toEqual([...hits.map(h=>h.age)].sort((a,b)=>a-b));
  // 出生 2000-01-01：4.9 年后日期按 365.2421904 天/年
  const first=hits.find(h=>h.promittor==="Sun"&&h.significator==="Moon"&&h.age===4.9)!;
  expect(first.date).toMatch(/^2004-\d{2}-\d{2}$/);
 });
 it("速率>1°/年时按 arc+360k 逐周取应期（Prophected 多周）",()=>{
  const hits=buildPersianHits(sample,{rateKey:"prophected",maxYears:200,direction:"direct"});
  const sunMoon=hits.filter(h=>h.promittor==="Sun"&&h.significator==="Moon"&&h.aspect===0).map(h=>h.age);
  expect(sunMoon.length).toBeGreaterThan(5);
  // 首周 = 4.9/30 ≈ 0.16，之后每周 +12 年
  expect(sunMoon[0]).toBeCloseTo(0.16,2);
  expect(sunMoon[1]-sunMoon[0]).toBeCloseTo(12,1);
 });
 it("方向反向与上限都会改变应期集合；无真实星体则返回空表",()=>{
  const direct=buildPersianHits(sample,{rateKey:"persian",maxYears:90,direction:"direct"});
  const converse=buildPersianHits(sample,{rateKey:"persian",maxYears:90,direction:"converse"});
  // 顺向与反向给出不同的年龄集合（弧方向相反）
  expect(converse.map(h=>h.age)).not.toEqual(direct.map(h=>h.age));
  expect(buildPersianHits({}, {rateKey:"persian",maxYears:90,direction:"direct"})).toEqual([]);
  const capped=buildPersianHits(sample,{rateKey:"persian",maxYears:50,direction:"direct"});
  expect(capped.every(h=>h.age<=50)).toBe(true);
 });
});
