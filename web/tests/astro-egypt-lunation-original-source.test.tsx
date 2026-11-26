import {describe,it,expect} from "vitest";
import React from "react";
import {render,screen,fireEvent,within} from "@testing-library/react";
import {EGYPT_DECANS,egyptDecans,egyptNatalDecans,ancientDecan,greekDecan} from "../src/renderers/astroEgypt/EgyptDecanSource";
import {egyptStarClock,egyptIsopsephy,egyptPythmen,egyptPetosirisRemainder,egyptPetosirisVerdict} from "../src/renderers/astroEgypt/EgyptClockNumbersOriginal";
import {EGYPT_CALENDAR_ANCHORS,egyptBirthCivilJD,egyptCivilFromJD,egyptSothicPosition,egyptGregorianJD,egyptJulianCalendarJDN} from "../src/renderers/astroEgypt/EgyptCivilCalendarOriginal";
import {DECAN_IMAGES,egyptDecanImageAt,egyptTalisman} from "../src/renderers/astroEgypt/EgyptDecanImagesOriginal";
import {AstroEgyptDecanPanel} from "../src/renderers/astroEgypt/AstroEgyptDecanPanel";
import {buildLunationPhases,phaseAtAge,PROG_ELONG_RATE,PHASES_8,computeLunationPhase} from "../src/direction/lunationPhaseOriginal";
import {AstroLunationPhasePanel} from "../src/direction/AstroLunationPhasePanel";
import {DIRECTION_TECHNIQUES} from "../src/direction/directionConstants";
import {AstroInfoDeck} from "../src/renderers/AstroInfoDeck";
import lunationV313Oracle from './fixtures/lunation-v313-oracle.json';

const sourceChart={
  kind:"natal",params:{birth:"2000-01-01 12:00:00",date:"2000-01-01",time:"12:00:00"},
  result:{chart:{objects:[
    {id:"Sun",lon:15,sign:"Aries",signlon:15},
    {id:"Moon",lon:90,sign:"Cancer",signlon:0},
    {id:"Mars",lon:359,sign:"Pisces",signlon:29},
  ],angles:[{id:"Asc",lon:99},{id:"MC",lon:269}]}},
};
describe("占星 PC 七页签入口对齐",()=>{
 it("从占星信息栏的埃及页签（按页签名定位，不依赖索引）打开36旬数据",()=>{
  render(<AstroInfoDeck chartData={sourceChart as any}/>);
  const tabs=screen.getAllByRole("tab").map(x=>x.textContent?.trim());
  // AstroChartMain 右栏共 7 个 TabPane：信息/相位/行星/古典/可能性/格局/埃及（AstroChartMain.js:113-205）。
  // 本仓在此基础上另加「解读」「批注」两页签（解读=已注册原生快照素材；批注=档案 memos[kind]），
  // 笔记由结果区既有 AstroNotePanel（notes 字段）承担。
  // 断言策略：前七页签锁顺序（按页签名，不依赖"第七个"这种索引语义），
  //          新增页签按名字断言存在 → 以后继续补页签时本测试不会因长度变化而红。
  const ORIGINAL_TABS = ["信息","相位","行星","古典","可能性","格局","埃及"];
  expect(tabs.slice(0,ORIGINAL_TABS.length)).toEqual(ORIGINAL_TABS);
  for (const name of ["解读","批注"]) expect(tabs,name).toContain(name);
  expect(tabs).toHaveLength(new Set(tabs).size);
  fireEvent.click(screen.getByRole("tab",{name:"埃及"}));
  expect(screen.getByLabelText("埃及占星三十六旬")).toBeTruthy();
  expect(screen.getByText("Khent-kheru")).toBeTruthy();
 });
});
describe("占星埃及E1 36 旬真实源记录与算法",()=>{
 it("源数据恰好36条，黄金首尾、三命名体系与迦勒底主星与Windows一致",()=>{
  expect(EGYPT_DECANS).toHaveLength(36);
  expect(EGYPT_DECANS[0]).toMatchObject({
   greek:1,ancient:28,egyptName:"Khent-kheru",copticGreek:"Xont-har",
   hermesName:"Chenlachori",face:"Mars",tarotPip:2,tarotTitle:"支配 Dominion"
  });
  expect(EGYPT_DECANS[35]).toMatchObject({greek:36,ancient:27,face:"Mars",tarotPip:10});
  expect(egyptDecans().map(x=>x.number)).toEqual(Array.from({length:36},(_,i)=>i+1));
  expect(egyptDecans("ancient").map(x=>x.number)).toEqual(Array.from({length:36},(_,i)=>i+1));
  expect(egyptDecans("ancient")[0].greek).toBe(10);
  expect(egyptDecans("greek","triplicity").slice(0,3).map(x=>x.ruler))
   .toEqual(["Mars","Sun","Jupiter"]);
  expect(egyptDecans("greek","chaldean","hermes")[0].primaryName).toBe("Chenlachori");
  expect(egyptDecans("greek","chaldean","coptic")[0].primaryName).toBe("Xont-har");
 });
 it("本命 Asc、七行星、中天严格从真实黄经取旬，无对象不伪造",()=>{
  expect(egyptNatalDecans(sourceChart).map(x=>[x.id,x.decan?.greek]))
   .toEqual([["Asc",10],["Sun",2],["Moon",10],["Mars",36],["MC",27]]);
  expect(egyptNatalDecans({result:{chart:{objects:[]}}})).toEqual([]);
  expect(greekDecan(-1)).toBe(36);
  expect(ancientDecan(90)).toBe(1);
 });
 it("埃及页切换名录、旬主星、锚定三个真实计算轴",()=>{
  render(<AstroEgyptDecanPanel chartData={sourceChart}/>);
  // 默认停在原版首个页签「旬名录」：36 旬全名录 + 本命落旬。
  expect(screen.getAllByRole("row").length).toBeGreaterThanOrEqual(37);
  expect(screen.getByText("Khent-kheru")).toBeTruthy();
  fireEvent.change(screen.getByLabelText("埃及旬名录传统"),{target:{value:"hermes"}});
  expect(screen.getByText("Chenlachori")).toBeTruthy();
  fireEvent.change(screen.getByLabelText("埃及旬主星制"),{target:{value:"triplicity"}});
  fireEvent.change(screen.getByLabelText("埃及旬序锚定"),{target:{value:"ancient"}});
  // 星钟已按原版拆为独立页签「星钟」。
  fireEvent.click(screen.getByRole("tab",{name:"星钟"}));
  const first=within(screen.getByRole("table",{name:"36旬夜12时星钟表"})).getAllByRole("row");
  expect(first).toHaveLength(37);
 });
});
describe("占星埃及E4 星钟 E7 数字占真实规则",()=>{
 it("星钟理想对角/过中天公式与原位一一对应，不造墓本观测",()=>{
  expect(egyptStarClock("diagonal",1,12)).toBe(1);
  expect(egyptStarClock("diagonal",1,1)).toBe(12);
  expect(egyptStarClock("transit",1,12)).toBe(7);
  expect(egyptStarClock("transit",36,12)).toBe(6);
 });
 it("希腊数值表：含古字母、尾 sigma；位根和Petosiris双模数一致",()=>{
  expect(egyptIsopsephy("αβςϟϡ")).toBe(1193);
  expect(egyptIsopsephy("αγ")).toBe(4);
  expect(egyptPythmen(1193)).toBe(5);
  expect(egyptPetosirisRemainder(1193,7,29)).toBe(11);
  expect(egyptPetosirisRemainder(1193,7,30)).toBe(0);
  expect(egyptPetosirisVerdict(11,29).label).toBe("生/吉(小)");
 });
});
describe("占星埃及E2 民用历与 Sothic 真值",()=>{
 it("Windows 139年儒略历重合纪元起点、365日含五神诞均逐日同源",()=>{
  const origin=EGYPT_CALENDAR_ANCHORS.ce139.jd;
  expect(origin).toBe(egyptJulianCalendarJDN(139,7,20)-.5);
  expect(egyptCivilFromJD(origin)).toMatchObject({
   year:1,dayOfYear:1,season:"泛滥季",monthName:"Thoth",day:1,isEpagomenal:false});
  expect(egyptCivilFromJD(origin+359)).toMatchObject({dayOfYear:360,monthName:"Mesore",day:30});
  expect(egyptCivilFromJD(origin+360)).toMatchObject({dayOfYear:361,isEpagomenal:true,deity:"Osiris"});
  expect(egyptCivilFromJD(origin+364)).toMatchObject({dayOfYear:365,deity:"Nephthys"});
  expect(egyptCivilFromJD(origin+365)).toMatchObject({year:2,dayOfYear:1});
  expect(egyptCivilFromJD(origin-1)).toMatchObject({year:0,dayOfYear:365});
 });
 it("历法三个锚点各异，JD当地日界取自本命，不给空命盘造日期",()=>{
  expect(EGYPT_CALENDAR_ANCHORS.nabonassar.jd).not.toBe(EGYPT_CALENDAR_ANCHORS.philip.jd);
  expect(egyptBirthCivilJD(sourceChart)).toMatchObject({jd:2451544.5,year:2000,month:1,day:1});
  expect(egyptGregorianJD(2000,1,1)).toBe(2451544.5);
  expect(egyptBirthCivilJD({result:{chart:{}}})).toBeNull();
  const jdchart={result:{chart:{date:{jd:2451545.0,utcoffset:{value:8}}}}};
  expect(egyptBirthCivilJD(jdchart)?.jd).toBe(2451544.5);
  expect(egyptSothicPosition(EGYPT_CALENDAR_ANCHORS.ce139.jd)?.position).toBe(0);
  expect(egyptSothicPosition(EGYPT_CALENDAR_ANCHORS.ce139.jd+365.25)?.julianYears).toBe(1);
 });
});
describe("埃及E6/E9 36 旬像与赫尔墨斯护符",()=>{
 it("古籍原文36旬像不填补缺失所主，仅第12旬宝石有实物考据",()=>{
  expect(DECAN_IMAGES).toHaveLength(36);
  expect(egyptDecanImageAt(1)?.image).toContain("一黑肤男子");
  expect(egyptDecanImageAt(1)?.effect).toContain("主胆气");
  const d=EGYPT_DECANS[11],t=egyptTalisman(d);
  expect(t.secretName).toBe(d.hermesName);
  expect(t.bodyPart).toBe("胸/乳/胃(下段)");
  expect(t.stone).toContain("绿碧玉");
  expect(t.confirmed).toBe(true);
  expect(egyptTalisman(EGYPT_DECANS[0]).stone).toBe("待核");
  expect(egyptTalisman(EGYPT_DECANS[0]).confirmed).toBe(false);
 });
 it("36旬像与护符明细按原典行点击显示，属实与未核分开",()=>{
  render(<AstroEgyptDecanPanel chartData={sourceChart}/>);
  fireEvent.click(screen.getByRole("button",{name:"查看第12旬古籍旬像"}));
  expect(screen.getByLabelText("埃及古籍旬像详情").textContent).toContain("绿碧玉");
  fireEvent.click(screen.getByRole("button",{name:"查看第1旬古籍旬像"}));
  expect(screen.getByLabelText("埃及古籍旬像详情").textContent).toContain("待核");
 });
});
describe("星运月相 source lunationPhase 3.13 星历精算",()=>{
 it("日月差 75°：本命娥眉月，首个上弦边界与原版星历结果一致",()=>{
  const d=buildLunationPhases(sourceChart);
  expect(d.natalElong).toBe(75);
  expect(d.natalPhase?.key).toBe("crescent");
  expect(d.timeline[0]).toMatchObject({age:0,date:"2000-01-01",elong:75,isStart:true});
  expect(d.exact).toBe(true);
  expect(d.timeline[1].age).toBeCloseTo(lunationV313Oracle.cases.find(c=>c.name==='separate-date-time')!.result.timeline[1].age,7);
  expect(d.timeline[1].phase.key).toBe("first");
  expect(phaseAtAge(sourceChart,2)?.key).toBe("first");
  expect(buildLunationPhases(sourceChart,{maxAge:2}).timeline).toHaveLength(2);
  expect(computeLunationPhase(360).key).toBe("new");
  expect(PHASES_8).toHaveLength(8);
  const fallback=buildLunationPhases({...sourceChart,params:{}});
  expect(fallback.exact).toBe(false);
  expect(fallback.timeline[1].age).toBeCloseTo(15/PROG_ELONG_RATE,10);
 });
 it("无本命真源日月黄经不给虚构数据，宫座黄经备选只在规则允许时使用",()=>{
  expect(buildLunationPhases({params:sourceChart.params,result:{chart:{objects:[]}}}).timeline).toEqual([]);
  expect(phaseAtAge({},24)).toBeNull();
  const b={params:{date:"2000-01-01"},result:{chart:{objects:[
   {id:"Sun",sign:"Aries",signlon:15},{id:"Moon",sign:"Cancer",signlon:0}
  ]}}};
  expect(buildLunationPhases(b).natalElong).toBe(75);
 });
 it("月相推运仍独立计算，导航保留 3.13.2 四项技法并新增 3.14 时主轮转",()=>{
  expect(DIRECTION_TECHNIQUES).toHaveLength(33);
  expect(DIRECTION_TECHNIQUES.map(x=>x.key)).toEqual(expect.arrayContaining(["neroman", "bezzafigure", "jayprofection", "michon", "timelords"]));
  expect(DIRECTION_TECHNIQUES.map(x=>x.key)).toContain("lunationphase");
  render(<AstroLunationPhasePanel chart={sourceChart}/>);
  expect(screen.getAllByRole("table")).toHaveLength(2);
  expect(screen.getByText(/本命月相/)).toBeTruthy();
  expect(screen.getByText(/当前推运月相/)).toBeTruthy();
 });
});
