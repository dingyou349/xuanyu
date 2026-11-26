import {describe,expect,it,vi,beforeEach} from "vitest";
import React from "react";
import {render,screen,fireEvent,waitFor} from "@testing-library/react";
import {originalTriplicity,originalBalbillus,balbillusChildren,
 MINOR_YEARS,CLASSICAL_PLANETS} from "../src/direction/astroClassicalTimeLordsOriginal";
import {AstroTriplicityOriginalPanel,AstroBalbillusOriginalPanel}
 from "../src/direction/AstroClassicalTimeLordsOriginalPanels";
import {AstroDeclinationOriginalPanel} from "../src/direction/AstroDeclinationOriginalPanel";
import { TestDirectionBoard as AstroDirectBoard } from './support/directionRadixFixture';
import {balbillusV313} from "./fixtures/v313-fixtures";
/** Independent Windows original goldens: executed original JS
 * triplicityRulers.js:23–266 + balbillus.js:22–224 with identical chart. */
const objects=[
 ["Sun",15],["Moon",100],["Saturn",280],["Jupiter",180],
 ["Mars",65],["Venus",220],["Mercury",25]
].map(([id,lon],i)=>({id,lon,house:String(i+1)}));
const sample=(sect:boolean)=>({
 params:{birth:"2000-01-01 12:00:00",date:"2000/01/01",time:"12:00:00",
  zone:"+08:00",lat:"39n54",lon:"116e24"},
 result:{chart:{isDiurnal:sect,objects,angles:[{id:"Asc",lon:90}]}},
});
const native=vi.hoisted(()=>({isNative:false,invoke:vi.fn()}));
vi.mock("../src/platform/tauriBridge",()=>({
 isTauri:()=>native.isNative,invokeUniversalBackendRpc:native.invoke,
}));
beforeEach(()=>{native.isNative=false;native.invoke.mockReset();});
describe("三分主星 Windows 独立金标",()=>{
 const expected=[
  {sect:true,system:"Dorothean",rulers:["Sun","Jupiter","Saturn"],ages:[25,50,75],
   dates:["2024-12-31","2049-12-31","2074-12-31"]},
  {sect:true,system:"Ptolemaic",rulers:["Sun","Jupiter"],ages:[37.5,75],
   dates:["2037-07-02","2074-12-31"]},
  {sect:false,system:"Dorothean",rulers:["Mars","Venus","Moon"],ages:[25,50,75],
   dates:["2024-12-31","2049-12-31","2074-12-31"]},
  {sect:false,system:"Ptolemaic",rulers:["Mars"],ages:[75],
   dates:["2074-12-31"]},
  {sect:false,system:"PtolemaicWaterVariant",rulers:["Mars","Moon"],ages:[37.5,75],
   dates:["2037-07-02","2074-12-31"]}
 ] as const;
 for(const g of expected)it((g.sect?"昼":"夜")+"盘 "+g.system+" 日期与星序",()=>{
   const data=originalTriplicity(sample(g.sect),{
    system:g.system,division:"thirds",lifespan:75
   });
   expect(data).not.toBeNull();
   expect(data!.periods.map(p=>p.ruler)).toEqual(g.rulers);
   expect(data!.periods.map(p=>p.toAge)).toEqual(g.ages);
   expect(data!.periods.map(p=>p.toDate)).toEqual(g.dates);
 });
 it("三分两段及夜盘太阳不是区分光体，缺盘不造数据",()=>{
  const a=originalTriplicity(sample(false),{division:"halves"});
  expect(a?.periods[0]).toMatchObject({ruler:"Mars",fromAge:0,toAge:37.5});
  expect(a?.periods[2]).toMatchObject({ruler:"Moon",fromAge:0,toAge:75});
  expect(originalTriplicity({})).toBeNull();
  render(<AstroTriplicityOriginalPanel chart={sample(false)}/>);
  fireEvent.click(screen.getByRole("radio",{name:"托勒密二主（昼/夜）"}));
  expect(screen.getAllByTestId("triplicity-period")).toHaveLength(1);
  fireEvent.click(screen.getByRole("radio",{name:"托勒密·水象变体"}));
  expect(screen.getAllByTestId("triplicity-period")).toHaveLength(2);
 });
});
describe("巴尔比卢斯独立金标与五级递归",()=>{
 for(const mode of ["nearest","forward"] as const)it(mode+" 黄道序/旺距削减及两层日期、年限",()=>{
  const g=balbillusV313.cases.find(c=>c.chart==='legacy-sample'&&c.opts.mode===mode)!;
  const data=originalBalbillus(sample(true),{startPlanet:"Sun",mode,year:"solar"});
  expect(data?.ctx.order).toEqual(g.order);
  const roots=data!.roots;
  expect(roots.slice(0,3).map(p=>p.startDate)).toEqual(g.roots.slice(0,3).map(p=>p.startDate));
  for(let i=0;i<3;i++)expect(roots[i].durYears).toBeCloseTo(g.roots[i].durYears,8);
  const subs=balbillusChildren(data!.ctx,roots[0]);
  expect(subs.map(p=>p.startDate)).toEqual(g.children[0].map(p=>p.startDate));
  for(let i=0;i<g.children[0].length;i++)expect(subs[i].durYears).toBeCloseTo(g.children[0][i].durYears,8);
 });
 it("七小年总和129，真实五级树可钻取，缺本命拒绝生成",()=>{
  expect(Object.values(MINOR_YEARS).reduce((a,b)=>a+b,0)).toBe(129);
  expect(CLASSICAL_PLANETS).toHaveLength(7);
  const data=originalBalbillus(sample(true))!;
  let nodes=data.roots;
  for(let level=1;level<5;level++){
   nodes=balbillusChildren(data.ctx,nodes[0]);
   expect(nodes.length).toBeGreaterThan(0);
  }
  expect(balbillusChildren(data.ctx,nodes[0])).toHaveLength(0);
  expect(originalBalbillus({})).toBeNull();
  render(<AstroBalbillusOriginalPanel chart={sample(true)}/>);
  const tree=screen.getByRole("tree",{name:"Balbillus 运期"});
  expect(tree.querySelectorAll('[data-balbillus-level="2"]')).toHaveLength(0);
  fireEvent.click(screen.getByRole("button",{name:"展开 第1层 第2段 水星"}));
  expect(tree.querySelectorAll('[data-balbillus-level="2"]').length).toBeGreaterThan(0);
  expect(screen.queryByLabelText("巴尔比卢斯递归层数")).toBeNull();
 });
});
describe("真实赤纬页与一级导航",()=>{
 it("网页端同样请求真实赤纬星历，失败如实上屏且不输出伪造数据",async()=>{
  native.invoke.mockRejectedValueOnce(new Error("本地预测服务不可达"));
  render(<AstroDeclinationOriginalPanel chart={sample(true)}/>);
  expect(await screen.findByRole("alert")).toHaveTextContent("本地预测服务不可达");
  expect(native.invoke).toHaveBeenCalledWith(
   "astro_predictive_native",expect.objectContaining({method:"jaynesprog"}));
  expect(screen.queryAllByRole("table")).toHaveLength(0);
 });
 it("星运一级工作台的 Balbillus 五级入口可达",async()=>{
  render(<AstroDirectBoard chart={sample(true)}/>);
  fireEvent.click(screen.getAllByTitle(/罗马占星家巴尔比卢斯技法/i)[0]);
  expect(await screen.findByLabelText("巴尔比卢斯五级大运")).toBeTruthy();
 });
});
