/** Capability suite; original regression sections are tracked in scripts/test-maintenance/suite-migrations.json. */
import { describe, expect, it } from "vitest";
import { persianReferenceNatal } from "../src/direction/persianSymbolicOriginal";
import { ORIGINAL_PROGRESSION_DEFAULT_ASPECTS, ORIGINAL_PROGRESSION_ASPECTS, originalProgressionSelection } from "../src/direction/astroProgressionAspectsOriginal";
import { referenceSingleWheelGeometry } from "../src/renderers/astro/astroWheelMath";
import { splitReferenceDegree } from "../src/renderers/astro/astroConstants";

describe("direction-persian-life-mode", () => {
describe('波斯向运本命命度默认口径',()=>{
 const chart={params:{birth:'1990-01-01 12:00:00'},result:{chart:{objects:[
  {id:'LifeMasterDeg74',lon:1,type:'GenericCN'},
  {id:'Asc',lon:15,sign:'Aries',signlon:15,ra:11,su28:'壁',house:'House1'},
  {id:'Moon',lon:70},
 ],houses:[]}}};
 it('缺少命度模式时采用参考端默认上升安命，保留原盘',()=>{
  const actual=persianReferenceNatal(chart);
  expect(actual.result.chart.objects.map((o:any)=>o.id)).toEqual(['Asc','LifeMasterDeg74','Moon']);
  expect(actual.result.chart.objects[1]).toMatchObject({id:'LifeMasterDeg74',type:'GenericCN',lon:15,ra:11,su28:'壁',house:'House1'});
  expect(chart.result.chart.objects[0].lon).toBe(1);
 });
 it('尊重本命盘显式模式，缺少上升点时也不修改',()=>{
  const explicit={...chart,params:{...chart.params,guolaoLifeMode:'cotrans'}};
  expect(persianReferenceNatal(explicit)).toBe(explicit);
  const noAsc={...chart,result:{chart:{objects:[{id:'LifeMasterDeg74',lon:1}]}}};
  expect(persianReferenceNatal(noAsc)).toBe(noAsc);
 });
});
});

describe("direction-original-progression-aspects-parity", () => {
describe("Windows astroextra.py 原版progressions相位参数合同",()=>{
 it("原版五相与缺省1.5°覆盖热带和恒星两套UI",()=>{
  expect(ORIGINAL_PROGRESSION_DEFAULT_ASPECTS).toEqual([0,60,90,120,180]);
  expect(ORIGINAL_PROGRESSION_ASPECTS).toHaveLength(5);
  expect(originalProgressionSelection([0,60,90,120,180],1.5))
   .toEqual({aspects:[0,60,90,120,180],orb:1.5});
 });
 it("只允许真实原版子集，保留确定的顺序与零容许度",()=>{
  expect(originalProgressionSelection([180,0,90],0))
   .toEqual({aspects:[0,90,180],orb:0});
  expect(originalProgressionSelection([60],2.5))
   .toEqual({aspects:[60],orb:2.5});
 });
 it("拒绝空集合/重复/非原版自选度数，避免Python原版空数组回退为全部五相",()=>{
  for(const xs of [[],[0,0],[120,NaN],[-1],[181]]){
   expect(()=>originalProgressionSelection(xs,1.5)).toThrow();
  }
 });
 it("原版额外任意数值相位兼容Python列表语义，支持45°、150°、小数度",()=>{
  expect(originalProgressionSelection([0,90,180],1.5,"30, 45，135、150"))
   .toEqual({aspects:[0,30,45,90,135,150,180],orb:1.5});
  expect(originalProgressionSelection([],1,"22.5")).toEqual({
   aspects:[22.5],orb:1});
  expect(originalProgressionSelection([30],2)).toEqual({
   aspects:[30],orb:2});
  for(const extra of ["-5","181","abc","0x10","NaN","Infinity"]){
   expect(()=>originalProgressionSelection([60],1.5,extra)).toThrow();
  }
  expect(()=>originalProgressionSelection([60],1.5,"60")).toThrow(/重复/);
 });
 it("拒绝非法容许度，不把NaN/无穷当成后端默认1.5",()=>{
  for(const n of [-1,10.001,NaN,Infinity,-Infinity]){
   expect(()=>originalProgressionSelection([0],n)).toThrow();
  }
  expect(originalProgressionSelection([0],10)).toEqual({
   aspects:[0],orb:10});
 });
});
});

describe("direction-return-single-geometry", () => {
describe('返照单盘参考尺寸',()=>{
 it('按绘图区尺寸和界限带计算宫位与相位半径',()=>{
  const scale=800/856;
  const normal=referenceSingleWheelGeometry(856,true,false)!;
  expect(normal.outer).toBeCloseTo(383*scale);
  expect(normal.cuspInner).toBeCloseTo(345*scale);
  expect(normal.houseOuter).toBeCloseTo(184*scale);
  expect(normal.aspect).toBeCloseTo(157*scale);
  const terms=referenceSingleWheelGeometry(856,true,true)!;
  expect(terms.planetOuter).toBeCloseTo(325*scale);
  expect(terms.houseOuter).toBeCloseTo(173*scale);
  expect(terms.aspect).toBeCloseTo(146*scale);
 });
 it('隐藏行星时宫位带贴近宫头或界限带，并按尺寸重新计算',()=>{
  const wide=referenceSingleWheelGeometry(856,false,false)!;
  expect(wide.houseOuter).toBeCloseTo(345*800/856);
  expect(wide.aspect).toBeCloseTo(318*800/856);
  const compact=referenceSingleWheelGeometry(584,false,true)!;
  expect(compact.outer).toBeCloseTo(247*800/584);
  expect(compact.houseOuter).toBeCloseTo(189*800/584);
  expect(compact.aspect).toBeCloseTo(162*800/584);
 });
 it('窄屏使用可读的缩放式布局，未测量时保留既有尺寸',()=>{
  expect(referenceSingleWheelGeometry(308,true,false)).toBeNull();
  expect(referenceSingleWheelGeometry(0,true,false)).toBeNull();
 });
});

it('参考度分按秒四舍五入后截取分钟，并在秒进位时更新度分',()=>{
 expect(splitReferenceDegree(11.229)).toEqual([11,13]);
 expect(splitReferenceDegree(11+59/60+59.6/3600)).toEqual([12,0]);
 expect(splitReferenceDegree(11+59/60+59.4/3600)).toEqual([11,59]);
});
});
