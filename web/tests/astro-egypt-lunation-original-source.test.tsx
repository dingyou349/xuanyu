import {describe,it,expect} from "vitest";
import React from "react";
import {render,screen,fireEvent,within} from "@testing-library/react";
import {AstroEgyptDecanPanel} from "../src/renderers/astroEgypt/AstroEgyptDecanPanel";
import {AstroLunationPhasePanel} from "../src/direction/AstroLunationPhasePanel";
import {DIRECTION_TECHNIQUES} from "../src/direction/directionConstants";
import {AstroInfoDeck} from "../src/renderers/astro/AstroInfoDeck";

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
  // 笔记由结果区既有 ChartNotePanel（notes 字段）承担。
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
describe("埃及E6/E9 36 旬像与赫尔墨斯护符",()=>{
 it("36旬像与护符明细按原典行点击显示，属实与未核分开",()=>{
  render(<AstroEgyptDecanPanel chartData={sourceChart}/>);
  fireEvent.click(screen.getByRole("button",{name:"查看第12旬古籍旬像"}));
  expect(screen.getByLabelText("埃及古籍旬像详情").textContent).toContain("绿碧玉");
  fireEvent.click(screen.getByRole("button",{name:"查看第1旬古籍旬像"}));
  expect(screen.getByLabelText("埃及古籍旬像详情").textContent).toContain("待核");
 });
});
describe("星运月相",()=>{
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
