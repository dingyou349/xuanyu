import {chooseSelectValue} from './helpers/select';
import {describe,it,expect,vi,afterEach,beforeEach} from "vitest";
import React from "react";
import {render,screen,fireEvent,within} from "@testing-library/react";
import {
 buildDecennialTimeline,getDecennialOrder,resolveDecennialStartPlanet,
 DECENNIAL_HEPHAISTIO_DAY_TABLE,DECENNIAL_PLANET_BASE_MONTHS,
 DECENNIAL_TRADITIONAL_PLANETS
} from "../src/direction/decennialsOriginalSource";
import {AstroDecennialsOriginalPanel} from "../src/direction/AstroDecennialsOriginalPanel";
import { TestDirectionBoard as AstroDirectBoard } from './support/directionRadixFixture';

/**
 * Independent Windows-original outputs: ran
 * Horosa-Web.../astrostudyui/src/utils/decennials.js (SHA256
 * 7900f8cab7307b767986eb9252b20fc3e554d5eb71deb8df7e1fae3d201ce5d0),
 * NOT the port, through direct original-source JavaScript evaluation with
 * fixed-zone moment interface. Retain raw L1/L2/L3/L4 dates and exact minute
 * offsets, including Hephaistio tables which deliberately don't sum to parent.
 */
const objects=[["Sun",15],["Moon",100],["Mercury",25],["Venus",220],
 ["Mars",65],["Jupiter",180],["Saturn",290]].map(([id,lon])=>({id,lon}));
const natal=(isDiurnal:boolean,birth="2000-01-01 12:00:00",zone="+08:00")=>({
 params:{birth,zone},chart:{isDiurnal,objects}
});
const oracle=[
 {id:"day zodiacal Valens 360",obj:natal(true),settings:{},
 start:"Sun",order:["Sun","Mercury","Mars","Moon","Jupiter","Venus","Saturn"],
 l1:["2000-01-01","2010-08-06",5572800],
 l2:["2000-01-01","2001-07-24",820800],
 l3:["2000-01-01","2000-03-25",120895],
 l4:["2000-01-01 12:00","2000-01-13 20:46",17806],
 l2last:["2008-02-18","2010-08-06",4276800,5572800],
 l3last:["2001-03-13","2001-07-24",629915,820800],
 l4last:["2000-03-05 22:19","2000-03-25 10:55",92779,120895]
 },
 {id:"night Chaldean Hephaistio 365.25",obj:natal(false),
 settings:{orderType:"chaldean",dayMethod:"hephaistio",calendarType:"calendar_365_25"},
 start:"Moon",order:["Moon","Saturn","Jupiter","Mars","Sun","Venus","Mercury"],
 l1:["2000-01-01","2010-10-01",5572800],
 l2:["2000-01-01","2002-01-31",1080000],
 l3:["2000-01-01","2000-05-30",213120],
 l4:["2000-01-01 12:00","2000-01-30 14:24",41302],
 l2last:["2009-01-31","2010-10-01",4708800,5572800],
 l3last:["2001-10-16","2002-02-14",928800,1100160],
 l4last:["2000-05-07 09:04","2000-05-30 15:48",180078,213120]
 },
 {id:"explicit Saturn leap day half-zone 365.25",obj:natal(true,"1996-02-29 23:45:00","-05:30"),
 settings:{startMode:"Saturn",orderType:"zodiacal",dayMethod:"valens",calendarType:"calendar_365_25"},
 start:"Saturn",order:["Saturn","Sun","Mercury","Mars","Moon","Jupiter","Venus"],
 l1:["1996-02-29","2006-11-30",5572800],
 l2:["1996-02-29","1998-08-31",1296000],
 l3:["1996-02-29","1996-09-29",301395],
 l4:["1996-02-29 23:45","1996-04-19 08:59",70092],
 l2last:["2006-03-31","2006-11-30",5227200,5572800],
 l3last:["1998-07-05","1998-08-31",1215635,1296000],
 l4last:["1996-09-16 04:13","1996-09-29 08:15",282705,301395]
 },
 {id:"night historical +09:30 Hephaistio 360",obj:natal(false,"1980-12-31 00:01:00","+09:30"),
 settings:{orderType:"chaldean",dayMethod:"hephaistio",calendarType:"calendar_360"},
 start:"Moon",order:["Moon","Saturn","Jupiter","Mars","Sun","Venus","Mercury"],
 l1:["1980-12-31","1991-08-06",5572800],
 l2:["1980-12-31","1983-01-20",1080000],
 l3:["1980-12-31","1981-05-28",213120],
 l4:["1980-12-31 00:01","1981-01-28 16:23",41302],
 l2last:["1989-12-14","1991-08-06",4708800,5572800],
 l3last:["1982-10-07","1983-02-03",928800,1100160],
 l4last:["1981-05-05 01:19","1981-05-28 00:01",180078,213120]
 }
] as const;
describe("星运 Valens 十年大运：Windows 四层真实独立金标",()=>{
 for(const entry of oracle){
  it(entry.id+" 金标 L1/L2/L3/L4 首尾及分钟偏移逐字段对拍",()=>{
   const data=buildDecennialTimeline(entry.obj,entry.settings);
   expect(data.resolvedStartPlanet).toBe(entry.start);
   expect(data.baseOrder).toEqual(entry.order);
   expect(data.list).toHaveLength(7);
   const l1=data.list[0],l2=l1.sublevel[0],l3=l2.sublevel[0],l4=l3.sublevel[0];
   const check=(node:any,g:readonly [string,string,number])=>{
    expect(node.startText).toBe(g[0]);expect(node.endText).toBe(g[1]);
    expect(node.endOffsetMinutes).toBe(g[2]);
   };
   check(l1,entry.l1);check(l2,entry.l2);check(l3,entry.l3);check(l4,entry.l4);
   for(const [node,g] of [
    [l1.sublevel.at(-1),entry.l2last],
    [l2.sublevel.at(-1),entry.l3last],
    [l3.sublevel.at(-1),entry.l4last]
   ] as const){
    expect(node).toBeDefined();
    expect(node?.startText).toBe(g[0]);expect(node?.endText).toBe(g[1]);
    expect(node?.startOffsetMinutes).toBe(g[2]);expect(node?.endOffsetMinutes).toBe(g[3]);
   }
   expect(l1.sublevel).toHaveLength(7);expect(l2.sublevel).toHaveLength(7);
   expect(l3.sublevel).toHaveLength(7);expect(l4.sublevel).toHaveLength(0);
   expect(data.list.map((n:any)=>n.planet)).toEqual([
    ...entry.order.slice(0,7)
   ]);
   expect(l1.nominal).toBe("0个月 - 10年9个月");
  });
 }
 it("七行星 129 名义月、Hephaistio 固定原表无暗改，不拿法达星限冒名",()=>{
  expect(DECENNIAL_TRADITIONAL_PLANETS).toEqual([
   "Saturn","Jupiter","Mars","Sun","Venus","Mercury","Moon"]);
  expect(DECENNIAL_TRADITIONAL_PLANETS.reduce(
   (n:string|number,p:any)=>Number(n)+DECENNIAL_PLANET_BASE_MONTHS[p],0)).toBe(129);
  expect(DECENNIAL_HEPHAISTIO_DAY_TABLE.Saturn.Saturn).toBe(210);
  expect(DECENNIAL_HEPHAISTIO_DAY_TABLE.Moon.Moon).toBe(148);
  expect(resolveDecennialStartPlanet(natal(true),"sect_light")).toBe("Sun");
  expect(resolveDecennialStartPlanet(natal(false),"sect_light")).toBe("Moon");
  expect(getDecennialOrder(natal(true),"Sun","zodiacal")).toEqual(oracle[0].order);
  expect(getDecennialOrder(natal(true),"Sun","chaldean")).toEqual([
   "Sun","Venus","Mercury","Moon","Saturn","Jupiter","Mars"]);
 });
 it("无出生时刻返回空表，不伪造金标",()=>{
  const r=buildDecennialTimeline({params:{date:"not-a-date"},chart:{isDiurnal:true,objects}});
  expect(r.list).toHaveLength(0);
  expect(r.baseOrder).toHaveLength(0);
 });
 it("根据当前日期高亮四层而不是假定第一段",()=>{
  vi.useFakeTimers();
  try{
   vi.setSystemTime(new Date("2000-01-06T00:00:00Z"));
   const r=buildDecennialTimeline(natal(true));
   expect(r.list[0].active).toBe(true);
   expect(r.list[0].sublevel[0].active).toBe(true);
   expect(r.list[0].sublevel[0].sublevel[0].active).toBe(true);
   expect(r.list[0].sublevel[0].sublevel[0].sublevel[0].active).toBe(true);
  }finally{vi.useRealTimers();}
 });
 afterEach(()=>{vi.useRealTimers();});
});
describe("星运十年大运真实交互",()=>{
 const wrapChart={
  kind:"astro",params:{birth:"2000-01-01 12:00:00",time:"12:00:00",zone:"+08:00"},
  result:{chart:{isDiurnal:true,objects}}
 };
 beforeEach(()=>localStorage.removeItem('horosa.direction.settings.v1'));
 it("显示真实四级轨道，用户切换全部算法选项后重算及钻取",()=>{
  render(<AstroDecennialsOriginalPanel chart={wrapChart}/>);
  const region=screen.getByLabelText("瓦伦斯十年大运四级系统");
  const tree=within(region).getByRole('tree',{name:'十年大运运期'});
  const first=tree.querySelector('[data-decennial-level="1"]') as HTMLElement;
  const month=first.querySelector('[data-decennial-level="2"]') as HTMLElement;
  fireEvent.click(within(month).getByRole('button',{name:/展开 第2层 第1段/}));
  const day=month.querySelector('[data-decennial-level="3"]') as HTMLElement;
  fireEvent.click(within(day).getByRole('button',{name:/展开 第3层 第1段/}));
  expect(within(region).getAllByText(/2000-01-13 20:46/).length).toBeGreaterThan(0);
  chooseSelectValue('十年大运主星排列','chaldean');
  chooseSelectValue('十年大运起始主星','Saturn');
  chooseSelectValue('十年大运日数算法','hephaistio');
  chooseSelectValue('十年大运历法长度','calendar_365_25');
  expect(within(region).getByLabelText('十年大运日数算法')).toHaveAttribute('data-value','hephaistio');
  expect(within(region).getByRole('tree',{name:'十年大运运期'})).toBeTruthy();
  expect(within(region).getByText('当前实际起运：土星')).toBeTruthy();
 });
 it("星运一级导航实际打开 Valens L1-L4，旧停用占位提示不再出现",async()=>{
  render(<AstroDirectBoard chart={wrapChart}/>);
  fireEvent.click(screen.getAllByTitle("瓦伦斯古典十年大运主辅星")[0]);
  expect(screen.queryByText(/本页原静态年龄表已禁用/)).toBeNull();
  const panel=await screen.findByLabelText("瓦伦斯十年大运四级系统");
  expect(within(panel).getByRole('tree',{name:'十年大运运期'})).toBeTruthy();
  expect(within(panel).getByLabelText("十年大运日数算法")).toBeTruthy();
 });
 it("空命盘拒绝计算，不显示任意模拟表",()=>{
  render(<AstroDecennialsOriginalPanel/>);
  expect(screen.getByText(/没有真实本命星盘/)).toBeTruthy();
  expect(screen.queryByRole('tree',{name:'十年大运运期'})).toBeNull();
 });
});
