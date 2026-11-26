import React from "react";
import {describe,expect,it} from "vitest";
import {render,screen} from "@testing-library/react";
import {
 dot,originalDeclCircleGreatIntersect,originalDeclCirclePolylineHit,
 originalPrimaryCircleBasis,originalPrimaryEncounter,
 spherical,type OriginalGreatBasis
} from "../src/direction/astroPrimarySphereGeometry";
import {AstroOriginalPrimaryEvent3DSphere} from
 "../src/direction/AstroOriginalPrimaryEvent3DSphere";
const close=(a:number,b:number)=>expect(a).toBeCloseTo(b,10);
const base:OriginalGreatBasis={u:{x:1,y:0,z:0},w:{x:0,y:1,z:0},
 n:{x:0,y:0,z:1}};
const segs=[
 [{ra:10,decl:-30},{ra:15,decl:-20}],
 [{ra:220,decl:34},{ra:225,decl:40}]
];
const mk=[
 {id:"FS_Aldebaran_0",role:"promittor" as const,kind:"star",
  natal:{lon:69.01,lat:.34,ra:70.12,decl:21.5,
   raZ:69.6,declZ:21.4},
  directed:{lon:80.5,lat:.34,ra:82.62,decl:21.5,
   raZ:82.1,declZ:21.4,lonZ:80.5}},
 {id:"N_Moon_0",role:"significator" as const,kind:"body",
  natal:{lon:95,lat:2.4,ra:100,decl:15,raZ:98,declZ:14},
  directed:{lon:108,lat:2.4,ra:112.5,decl:15,raZ:110.5,
   declZ:14,lonZ:105}}
];
describe("Windows 原版WP-2等赤纬圈与应星位置圈真实相遇JS金标",()=>{
 it("原版源函数赤纬30度与负22.5度解析大圆两交点逐数字",()=>{
  const a=originalDeclCircleGreatIntersect(30,base)!;
  expect(a).toHaveLength(2);
  close(a[0].x,-0.8660254037844387);
  close(a[0].y,.49999999999999994);
  close(a[1].x,.8660254037844387);
  close(a[1].y,.49999999999999983);
  const b=originalDeclCircleGreatIntersect(-22.5,base)!;
  close(b[0].x,-0.9238795325112868);
  close(b[0].y,-.38268343236508967);
  close(b[1].x,.9238795325112867);
  close(b[1].y,-.3826834323650898);
 });
 it("原版切线、赤道整圈重合、赤纬不可解边界原样处理",()=>{
  const tangent=originalDeclCircleGreatIntersect(90,base)!;
  expect(tangent).toHaveLength(2);
  close(tangent[0].y,1);
  close(tangent[1].y,1);
  expect(originalDeclCircleGreatIntersect(0,{
   ...base,w:{x:0,y:0,z:1}})).toBeNull();
  expect(originalDeclCircleGreatIntersect(60,{
   u:{x:Math.sqrt(.96),y:.2,z:0},
   w:{x:0,y:0,z:1},n:{x:0,y:0,z:0}
  })).toBeNull();
  const atEquator=originalDeclCircleGreatIntersect(0,base)!;
  close(atEquator[0].x,-1);close(atEquator[1].x,1);
 });
 it("原版采样折线按全线段最小赤纬偏差选点，不假装精确插值",()=>{
  expect(originalDeclCirclePolylineHit(35,segs)).toEqual({ra:220,decl:34});
  expect(originalDeclCirclePolylineHit(-22,segs)).toEqual({ra:15,decl:-20});
  expect(originalDeclCirclePolylineHit(22,[])).toBeNull();
 });
 it("时圈以应星真赤经求解析相交，且从双解中选距实际落点近的那一个",()=>{
  const encounter=originalPrimaryEncounter("hour-circle",100,31.2,23.44,
   {ra:100,decl:15},{ra:50,decl:30},50,"N_Moon_0","Z")!;
  expect(encounter.method).toBe("analytic");
  close(encounter.declError,0);
  const target=spherical(100,30);
  close(encounter.point.x,target.x);
  close(encounter.point.y,target.y);
  close(encounter.point.z,target.z);
  const basis=originalPrimaryCircleBasis("hour-circle",100,31.2,23.44,
   {ra:100,decl:15})!;
  close(dot(encounter.point,basis.n),0);
 });
 it("Placidus/Topocentric只返回有来源的采样近似，不造解析交点",()=>{
  const found=originalPrimaryEncounter("sampled",100,31.2,23.44,
   {ra:100,decl:15},{ra:50,decl:35.2},12,"N_Moon_0",
   "M",segs)!;
  expect(found.method).toBe("sample-nearest");
  close(found.declError,1.2);
  const p=spherical(220,34);
  close(found.point.x,p.x);close(found.point.y,p.y);close(found.point.z,p.z);
  expect(originalPrimaryEncounter("sampled",100,31.2,23.44,
   {ra:100,decl:15},{ra:50,decl:35.2},12,"N_Moon_0","M")).toBeNull();
 });
 it("渲染层标清解析精确、采样近似和M类无定角连线",()=>{
  render(<AstroOriginalPrimaryEvent3DSphere
   ramc={112.5} natalRamc={100} latitude={31.2} obliquity={23.44}
   arc={12.5} projection="placidus" category="M" significatorId="N_Moon_0"
   objects={[]} markers={mk} sampled={segs}/>);
  const info=screen.getByLabelText("主限相遇点几何验收");
  expect(info.textContent).toContain("采样位置圈最近点");
  expect(info.textContent).toContain("近似");
  expect(info.textContent).toContain("世俗相位只标记相遇环");
 });
 it("数据不够时UI给出无命中提示，不能以黄道相位名义绘制假相遇线",()=>{
  render(<AstroOriginalPrimaryEvent3DSphere
   ramc={112.5} natalRamc={100} latitude={31.2} obliquity={23.44}
   arc={12.5} projection="placidus" category="Z" significatorId="N_Moon_0"
   objects={[]} markers={mk}/>);
  expect(screen.getByLabelText("主限相遇点几何验收").textContent)
   .toContain("未绘制虚拟相遇连线");
 });
});