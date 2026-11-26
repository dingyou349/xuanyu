import React from "react";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import {describe,it,expect} from "vitest";
import {render,screen,fireEvent,within} from "@testing-library/react";
import {BaZiLegacyBoard,BaZiLegacyInfoPanel} from "../src/renderers/BaZiLegacyOriginal";
import {BaZiLegacyOverviewPanel,BaZiLegacyMainLuckPanel,BaZiLegacySmallLuckPanel}
  from "../src/renderers/BaZiLegacyLuckPanels";
import {addLegacyDisplayYears,legacyAgeText,legacyBirthMonthDay,legacyStarCharger,
  legacyStemBranchText,legacyGong12GodRows} from "../src/renderers/baziLegacyLuckOriginalSource";
import {DEFAULT_BAZI_OPT} from "../src/renderers/baziSettings/baziSettingsConstants";

const orig=JSON.parse(readFileSync(resolve(process.cwd(),"src-tauri/test-data/bazi-ui-oracle.json"),"utf8"));
function node(index:number,cache=new Map<number,any>()):any {
  if(cache.has(index))return cache.get(index);
  const n=orig.nodes[index];
  if(Object.prototype.hasOwnProperty.call(n,"atom"))return n.atom;
  const result:any=n.array?[]:{};cache.set(index,result);
  if(n.array)for(const i of n.array)result.push(node(i,cache));
  else for(const [key,i] of n.object)result[key]=node(i,cache);
  return result;
}
const bazi=node(orig.cases.find((c:any)=>c.id==="baseline").expectedRef).bazi;
const opt={...DEFAULT_BAZI_OPT,uiMode:"legacy" as const};
describe("行运 MainDirectionSimple/MainDirection/SmallDirection 深度对齐",()=>{
  it("出生月日与大运流年字段直接取黄金盘，未伪造起运",()=>{
    expect(legacyBirthMonthDay(bazi)).toEqual({month:5,day:18});
    expect(bazi.directTime).toBe("1996-06-28 23:30:00");
    const {container}=render(<BaZiLegacyMainLuckPanel bazi={bazi} opt={opt}/>);
    expect(container.textContent).toContain("上运时间：");
    expect(container.textContent).toContain("7岁");
    expect(container.textContent).toContain("1996");
    expect(screen.getByRole("tabpanel").textContent)
      .toContain(bazi.direction[0].mainDirect.ganzi);
    expect(within(screen.getByLabelText("大运选择")).getAllByRole("tab")).toHaveLength(
      Math.min(bazi.direction.length,8)
    );
  });
  it("大运切换后流年取对应十年原始数据、动态年龄与纳音",()=>{
    render(<BaZiLegacyMainLuckPanel bazi={bazi} opt={{...opt,ageStyle:"real"}}/>);
    const tabs=within(screen.getByLabelText("大运选择")).getAllByRole("tab");
    fireEvent.click(tabs[1]);
    expect(tabs[1].getAttribute("aria-selected")).toBe("true");
    const second=bazi.direction[1];
    expect(screen.getByRole("tabpanel").textContent)
      .toContain(second.mainDirect.ganzi);
    const firstYear=second.subDirect[0];
    const yearBtn=screen.getByRole("button",{name:`查看流年 ${firstYear.ganzi} ${second.startYear}年详情`});
    expect(yearBtn.textContent).toContain("16周岁");
    fireEvent.click(yearBtn);
    expect(yearBtn.getAttribute("aria-expanded")).toBe("true");
    const parent=yearBtn.closest(".horosa-bazi-legacy-year-source")!;
    expect(parent.textContent).toContain(firstYear.naying);
    expect(parent.textContent).toContain(firstYear.stem.cell);
    expect(parent.textContent).toContain(firstYear.branch.cell);
    expect(parent.textContent).toContain("值年星宿：");
    fireEvent.click(yearBtn);
    expect(yearBtn.getAttribute("aria-expanded")).toBe("false");
    expect(parent.textContent).not.toContain("值年星宿：");
  });
  it("行运概略每个大运逐年展开，按需星宿且八运分页语义",()=>{
    const {container}=render(<BaZiLegacyOverviewPanel bazi={bazi} opt={opt}/>);
    expect(container.querySelectorAll(".horosa-bazi-legacy-luck-col")).toHaveLength(bazi.direction.length);
    expect(container.querySelectorAll(".horosa-bazi-legacy-year-source")).toHaveLength(
      bazi.direction.reduce((sum:number,d:any)=>sum+d.subDirect.length,0));
    const d=bazi.direction[0];
    const yearBtn=screen.getByRole("button",{name:`查看流年 ${d.subDirect[0].ganzi} ${d.startYear}年详情`});
    expect(yearBtn.textContent).toContain(d.subDirect[0].ganzi);
    expect(container.textContent).not.toContain("值年星宿：");
    fireEvent.click(yearBtn);
    expect(container.textContent).toContain("值年星宿：");
    expect(container.textContent).toContain(d.subDirect[0].stem.cell);
  });
  it("小运流年为两个可独立展开的源柱，前者不显示流年星宿",()=>{
    const {container}=render(<BaZiLegacySmallLuckPanel bazi={bazi} opt={opt}/>);
    expect(container.querySelectorAll(".horosa-bazi-legacy-small-luck-row")).toHaveLength(
      bazi.smallDirection.length);
    const s=bazi.smallDirection[0];
    const smallBtn=screen.getByRole("button",{name:`查看${s.year}小运${s.direct.ganzi}`});
    const yearBtn=screen.getByRole("button",{name:`查看${s.year}流年${s.yearGanzi.ganzi}`});
    expect(smallBtn.textContent).toContain(s.direct.ganzi);
    expect(yearBtn.textContent).toContain(s.yearGanzi.ganzi);
    fireEvent.click(smallBtn);
    expect(smallBtn.closest(".horosa-bazi-legacy-disclosure")?.textContent).toContain(s.direct.naying);
    expect(smallBtn.closest(".horosa-bazi-legacy-disclosure")?.textContent).not.toContain("值年星宿：");
    fireEvent.click(yearBtn);
    expect(yearBtn.closest(".horosa-bazi-legacy-disclosure")?.textContent).toContain("值年星宿：");
    expect(container.querySelector(".horosa-bazi-legacy-small-luck-age")?.textContent).toContain("1岁");
  });
  it("切换右栏八页签激活全交互；空数据保持暂无资料",()=>{
    const {container}=render(<BaZiLegacyInfoPanel bazi={bazi} opt={opt}/>);
    expect(container.querySelector(".horosa-bazi-legacy-luck-overview")).toBeTruthy();
    fireEvent.click(screen.getByRole("tab",{name:"大运"}));
    expect(screen.getByLabelText("大运选择")).toBeTruthy();
    fireEvent.click(screen.getByRole("tab",{name:"小运"}));
    expect(screen.getByLabelText("小运流年双柱")).toBeTruthy();
    const empty=render(<BaZiLegacyOverviewPanel bazi={{direction:[]}}/>);
    expect(empty.container.textContent).toContain("源结果未提供此项数据");
  });
  it("历史年跨公元纪年绝不出现0年，且旧主盘十年表用同一算术",()=>{
    expect(addLegacyDisplayYears(-2,0)).toBe(-2);
    expect(addLegacyDisplayYears(-2,1)).toBe(-1);
    expect(addLegacyDisplayYears(-2,2)).toBe(1);
    expect(addLegacyDisplayYears(-2,3)).toBe(2);
    expect(addLegacyDisplayYears(-1,1)).toBe(1);
    expect(addLegacyDisplayYears(1,-1)).toBe(-1);
    expect(Number.isNaN(addLegacyDisplayYears(0,2))).toBe(true);
    const historical={
      nongli:{},fourColumns:{},direction:[{
        startYear:-2,age:1,
        mainDirect:{ganzi:"甲子"},
        subDirect:[{ganzi:"甲子"},{ganzi:"乙丑"},{ganzi:"丙寅"},{ganzi:"丁卯"}],
      }],
    };
    const {container}=render(<BaZiLegacyBoard bazi={historical} opt={opt}/>);
    const rows=Array.from(container.querySelectorAll(".horosa-bazi-legacy-sub-row"));
    expect(rows.map(row=>row.textContent)).toEqual([
      expect.stringContaining("-2"),expect.stringContaining("-1"),
      expect.stringContaining("1"),expect.stringContaining("2"),
    ]);
    expect(rows.some(row=>row.textContent?.includes("0岁"))).toBe(false);
  });
  it("虚岁/周岁数值口径遵循baziAgeText，十神全称来自原始相对关系",()=>{
    expect(legacyAgeText(1,"real")).toBe("0周岁");
    expect(legacyAgeText(7,"real")).toBe("6周岁");
    expect(legacyAgeText(7,"nominal")).toBe("7岁");
    expect(legacyAgeText(7)).toBe("7周岁");
    expect(legacyAgeText(null,"real")).toBe("");
    expect(legacyStemBranchText({cell:"甲",polar:"Positive",element:"Wood",relative:"伤"}))
      .toBe("阳甲木•伤官");
    expect(legacyStemBranchText(bazi.direction[0].mainDirect.stem))
      .toBe("阳壬水•劫财");
    expect(legacyGong12GodRows(null)).toHaveLength(0);
    expect(legacyGong12GodRows({"运":{"干":{"name":"青龙"},"支":{"name":"朱雀"}}}))
      .toEqual(["大运：青龙，朱雀"]);
  });
  it("星宿按Solar.fromYmd→Lunar.getXiu 计算，尊重已有源结果与错误年",()=>{
    const birth=legacyBirthMonthDay(bazi);
    const star=legacyStarCharger(null,1996,birth.month,birth.day);
    expect(star.name).toBeTruthy();
    expect(star.event).toBeTruthy();
    expect(legacyStarCharger({name:"缓存",event:"原始事件"},1996,birth.month,birth.day))
      .toEqual({name:"缓存",event:"原始事件"});
    expect(legacyStarCharger(null,Number.NaN,5,18)).toEqual({});
    expect(legacyStarCharger(null,0,5,18)).toEqual({});
  });
});
