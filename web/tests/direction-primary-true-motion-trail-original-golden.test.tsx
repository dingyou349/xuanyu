import React from "react";
import {describe,it,expect,beforeEach} from "vitest";
import {render,screen,fireEvent,cleanup} from "@testing-library/react";
import {
 SIDEREAL_ROTATION_DEG_PER_DAY,MEAN_DAILY_MOTION,
 elapsedDaysForArc,properSpeedOfPoint,eclToEqTrue,trueMotionDeltaLon,
 bodySpeedMapOf,formatElapsedHM,sourceTrueMotionEntries,trueMotionPoint,
 appendOriginalTrail,originalTrailGradient,originalTrailFade
} from "../src/direction/astroPrimaryTrueMotion";
import {AstroOriginalPrimaryEvent3DSphere} from
 "../src/direction/AstroOriginalPrimaryEvent3DSphere";
const near=(v:number,w:number)=>expect(v).toBeCloseTo(w,10);
const bodies=[
 {id:"Mercury",lon:24.5,lat:-.12,ra:22.6,decl:8.1,lonspeed:-1.2345},
 {id:"Moon",lon:195.25,lat:5.12,ra:195.2,decl:-1,lonspeed:12.5123},
 {id:"Sun",lon:122.34,lat:0.5,ra:124.72,decl:20.12,lonspeed:.957},
 {id:"Venus",lon:250.12,lat:-2,ra:247,decl:-21}
];
const markers=[
 {id:"A_Mercury_0",role:"promittor" as const,kind:"antiscia",
  natal:{lon:155.5,lat:0,ra:155.3,decl:9.6,raZ:155.3,declZ:9.6},
  directed:{lon:167.5,lat:0,ra:167.3,decl:8,raZ:167.3,declZ:8,lonZ:167.5}},
 {id:"N_Moon_0",role:"significator" as const,kind:"body",
  natal:{lon:195.25,lat:5.12,ra:195.2,decl:-1,
   raZ:194,declZ:-3.2},
  directed:{lon:208,lat:5.12,ra:208,decl:-1,
   raZ:206,declZ:-3.2,lonZ:205.1}}
];
beforeEach(()=>{localStorage.clear();cleanup()});
describe("Windows 原版 pdSphereMath C1真位与WP4尾迹独立源执行金标",()=>{
 it("源代码恒星日转速及顺逆主限弧物理历时精确",()=>{
  near(SIDEREAL_ROTATION_DEG_PER_DAY,360.98564736629);
  near(elapsedDaysForArc(12.5),.03462741549753729);
  near(elapsedDaysForArc(-45),-.12465869579113424);
  expect(formatElapsedHM(elapsedDaysForArc(12.5))).toBe("≈0时50分");
  expect(formatElapsedHM(elapsedDaysForArc(-45))).toBe("前≈3时0分");
 });
 it("真实瞬时lonspeed优先且负号不丢，映点取相反速度，平均兜底诚实",()=>{
  const speed=bodySpeedMapOf({chart:{objects:bodies}});
  expect(speed).toEqual({Mercury:-1.2345,Moon:12.5123,Sun:.957});
  const get=(id:string)=>speed[id];
  near(properSpeedOfPoint("N_Mercury_0","planet",get),-1.2345);
  near(properSpeedOfPoint("A_Mercury_0","antiscia",get),1.2345);
  near(properSpeedOfPoint("N_Moon_0","planet",get),12.5123);
  near(properSpeedOfPoint("N_Venus_0","planet",get),.98565);
  expect(MEAN_DAILY_MOTION["North Node"]).toBeLessThan(0);
  expect(properSpeedOfPoint("FS_Aldebaran_0","star",get)).toBe(0);
  expect(properSpeedOfPoint("LT_Pars Spirit_0","lot",get)).toBe(0);
  expect(properSpeedOfPoint("T_Jupiter_Aries","term",get)).toBe(0);
 });
 it("真黄纬黄道转赤道与原版实运行输出逐数对照",()=>{
  const eq=eclToEqTrue(122.34,.5,23.44);
  near(eq.ra,124.7298849152138);
  near(eq.decl,20.125680231708586);
  near(trueMotionDeltaLon(-1.2345,12.5,1),-.042747544431709784);
  near(trueMotionDeltaLon(13.1764,-45,.5),-.8212764196111506);
  near(trueMotionDeltaLon(-1.2345,12.5,0),0);
  const projected=trueMotionPoint(24.5,-.12,23.44,-1.2345,12.5,1);
  near(projected.ra,eclToEqTrue(24.5-.042747544431709784,-.12,23.44).ra);
 });
 it("复合层应星与迫星去重、瞬时逆行及虚点反速、无速均值声明",()=>{
  const entries=sourceTrueMotionEntries(bodies,{
   id:"A_Mercury_0",kind:"antiscia",lon:155.5,lat:-1.2},"Z");
  const retro=entries.find(e=>e.id==="Mercury")!;
  const mirrored=entries.find(e=>e.id==="A_Mercury_0")!;
  const venus=entries.find(e=>e.id==="Venus")!;
  expect(retro.mu).toBe(-1.2345);
  expect(retro.speedSource).toBe("instant");
  expect(mirrored.mu).toBe(1.2345);
  expect(mirrored.lat).toBe(0);
  expect(venus.speedSource).toBe("mean");
  expect(sourceTrueMotionEntries(bodies,{
   id:"FS_Aldebaran_0",kind:"star",lon:69,lat:.34},"Z")
    .some(e=>e.isProm)).toBe(false);
 });
 it("原版三维N_真实点以planet/node分类时，物理星体真位不会重复计数",()=>{
  for(const kind of ["planet","node","body"]){
   const entries=sourceTrueMotionEntries(bodies,{
    id:"N_Moon_0",kind,lon:195.25,lat:5.12},"M");
   expect(entries.filter(e=>e.id==="Moon")).toHaveLength(0);
   const chosen=entries.filter(e=>e.id==="N_Moon_0");
   expect(chosen).toHaveLength(1);
   expect(chosen[0].isProm).toBe(true);
   expect(chosen[0].mu).toBe(12.5123);
   expect(chosen[0].speedSource).toBe("instant");
  }
  const antiscion=sourceTrueMotionEntries(bodies,{
   id:"A_Mercury_0",kind:"antiscia",lon:155.5,lat:0},"Z");
  expect(antiscion.some(p=>p.id==="Mercury")).toBe(true);
  expect(antiscion.find(p=>p.id==="A_Mercury_0")?.mu).toBe(1.2345);
  // Windows _pd3dKindOf categorizes PD_/PC_ as planet, not antiscia:
  // preserve source UI/source proper-motion metadata in this mode.
  expect(properSpeedOfPoint("PD_Mercury_0","planet",key=>
    key==="Mercury"?-1.2345:undefined)).toBe(-1.2345);
 });
 it("尾迹≤420点、老尾暗新头亮和900ms渐隐原版验收",()=>{
  let points:Array<{x:number;y:number;z:number}>=[];
  for(let i=0;i<425;i++)
   points=appendOriginalTrail(points,{x:i,y:i*.5,z:0});
  expect(points).toHaveLength(420);
  expect(points[0].x).toBe(5);
  expect(points[419].x).toBe(424);
  expect(originalTrailGradient(4)).toEqual([0,1/3,2/3,1]);
  near(originalTrailFade(0),.9);
  near(originalTrailFade(450),.45);
  near(originalTrailFade(900),0);
  expect(appendOriginalTrail(points,{x:NaN,y:0,z:0})).toBe(points);
 });
 it("三维UI默认启用复合运动，可关闭并按原版存储开关，不用模拟Swiss星历",()=>{
  render(<AstroOriginalPrimaryEvent3DSphere
   ramc={112.5} natalRamc={100} latitude={31.2} obliquity={23.44}
   arc={12.5} projection="ptolemy" category="Z"
   significatorId="N_Moon_0" objects={bodies} markers={markers}/>);
  const control=screen.getByRole("checkbox", {name:
   "星体复合运动真位（本命冻结／自行漂移）"});
  expect(control).toBeChecked();
  expect(screen.getByLabelText("主限星体自行历时与漂移").textContent)
   .toContain("一阶可视化估算");
  expect(screen.getByLabelText("主限星体自行历时与漂移").textContent)
   .toContain("本命瞬时速");
  expect(screen.getByLabelText("主限星体自行历时与漂移").textContent)
   .toContain("平均速近似");
  fireEvent.click(control);
  expect(localStorage.getItem("horosa.pdsphere.trueMotion")).toBe("0");
  expect(screen.queryByLabelText("主限星体自行历时与漂移")).toBeNull();
 });
});
