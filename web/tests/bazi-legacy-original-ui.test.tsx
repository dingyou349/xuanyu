import React from "react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { chooseSelectValue } from "./helpers/select";
import { BaZiStudio } from "../src/renderers/bazi/BaZiStudio";
import { BaZiLegacyBoard, BaZiLegacyInfoPanel, legacyGanzi, legacyGods, legacyRelationRows } from "../src/renderers/bazi/BaZiLegacyOriginal";
import { DEFAULT_BAZI_OPT } from "../src/renderers/bazi/settings/baziSettingsConstants";

// Directly decoded PC original JS output in frozen bazi-ui-oracle.json.
const original = JSON.parse(readFileSync(resolve(process.cwd(),"src-tauri/test-data/bazi-ui-oracle.json"),"utf8"));
function sourceNode(index: number, seen = new Map<number, any>()): any {
  if (seen.has(index)) return seen.get(index);
  const node = original.nodes[index];
  if (Object.prototype.hasOwnProperty.call(node,"atom")) return node.atom;
  const value: any = node.array ? [] : {};
  seen.set(index,value);
  if (node.array) for(const child of node.array) value.push(sourceNode(child,seen));
  else for (const [key,child] of node.object) value[key] = sourceNode(child,seen);
  return value;
}
const baseline = sourceNode(original.cases.find((x:any)=>x.id==="baseline").expectedRef).bazi;
const opt = {...DEFAULT_BAZI_OPT,uiMode:"legacy" as const};
describe("八字旧星阙界面：Windows BaZiLegacyView.js 源盘核销",()=>{
  it("点击界面样式对应的旧版呈现，主盘和信息栏从现代样式切换",()=>{
    const {container,rerender}=render(<BaZiStudio
      baziResult={baseline} columns={baseline.fourColumns} chartName="原版盘"
      chartParams={{date:"1990-05-18",time:"23:30:00",timeAlg:0}}
      baziChartStyle="fine" setBaziChartStyle={vi.fn()}
      baziOpt={{...DEFAULT_BAZI_OPT}} setBaziOpt={vi.fn()}
      showMobileSettingsDrawer={false} setShowMobileSettingsDrawer={vi.fn()}
    />);
    expect(container.querySelector(".xuanyu-bazi-fine-chart")).toBeTruthy();
    expect(container.querySelector(".xuanyu-bazi-legacy-main")).toBeNull();
    rerender(<BaZiStudio
      baziResult={baseline} columns={baseline.fourColumns} chartName="原版盘"
      chartParams={{date:"1990-05-18",time:"23:30:00",timeAlg:0}}
      baziChartStyle="fine" setBaziChartStyle={vi.fn()}
      baziOpt={opt} setBaziOpt={vi.fn()}
      showMobileSettingsDrawer={false} setShowMobileSettingsDrawer={vi.fn()}
    />);
    expect(screen.getByLabelText("八字旧盘主盘")).toBeTruthy();
    expect(screen.getByLabelText("八字旧盘八信息页签")).toBeTruthy();
    expect(container.querySelector(".xuanyu-bazi-fine-chart")).toBeNull();
    expect(container.querySelector(".xuanyu-bazi-main-flow-slot")).toBeNull();
  });
  it("旧盘四柱与胎命身宫直接对应独立源实际输出；旧天干地支关系精确取源",()=>{
    const {container}=render(<BaZiLegacyBoard bazi={baseline} opt={opt} name="金标人物"/>);
    const cards=Array.from(container.querySelectorAll(".xuanyu-bazi-legacy-pillar"));
    const keys=["year","month","day","time","tai","ming","shen","ming12"];
    expect(cards).toHaveLength(keys.length);
    keys.forEach((key,i)=>{
      const item=baseline.fourColumns[key];
      const gz=key==="ming12"?item?.zhi:legacyGanzi(item);
      expect(cards[i]?.textContent).toContain(gz || "");
    });
    expect(container.querySelectorAll(".xuanyu-bazi-legacy-direction-sections>section")).toHaveLength(baseline.direction.length);
    for (const key of ["ganHe","ziXing","ziHe6"]) {
      expect(JSON.stringify(baseline.fourColumns[key]).length).toBeGreaterThan(2);
    }
    const gan=legacyRelationRows(baseline.fourColumns,"gan");
    expect(gan.find(x=>x.title==="天干合")?.rows.join()).toContain(Object.keys(baseline.fourColumns.ganHe)[0]);
    const zhi=legacyRelationRows(baseline.fourColumns,"zhi");
    expect(zhi.find(x=>x.title==="相刑")?.rows.join()).toContain(Object.keys(baseline.fourColumns.ziXing)[0]);
  });
  it("八个原版页签均可交互，渲染真实源数据而非模板占位",()=>{
    render(<BaZiLegacyInfoPanel bazi={baseline} opt={opt}/>);
    const tabs=within(screen.getByLabelText("八字旧盘八信息页签")).getAllByRole("tab");
    const currentPanel=()=>document.getElementById(tabs.find(t=>t.getAttribute("aria-selected")==="true")!.getAttribute("aria-controls")!)!;
    expect(tabs.map(t=>t.textContent)).toEqual(["行运概略","卦释","十二长生","神煞","大运","小运","天干","地支"]);
    expect(currentPanel().textContent).toContain(legacyGanzi(baseline.direction[0].mainDirect));
    fireEvent.click(screen.getByRole("tab",{name:"卦释"}));
    expect(currentPanel().textContent).toContain(baseline.fourColumns.day.gua64.abrname);
    chooseSelectValue("选择柱卦","year");
    expect(currentPanel().textContent).toContain(baseline.fourColumns.year.gua64.abrname);
    fireEvent.click(screen.getByRole("tab",{name:"十二长生"}));
    expect(currentPanel().textContent).toContain(baseline.fourColumns.year.nayingPhase);
    fireEvent.click(screen.getByRole("tab",{name:"神煞"}));
    expect(currentPanel().textContent).toContain(legacyGods(baseline.fourColumns.year,opt)[0]);
    fireEvent.click(screen.getByRole("tab",{name:"大运"}));
    expect(currentPanel().textContent).toContain(baseline.direction[0].startYear);
    fireEvent.click(screen.getByRole("tab",{name:"小运"}));
    expect(currentPanel().textContent).toContain(baseline.smallDirection[0].year);
    fireEvent.click(screen.getByRole("tab",{name:"天干"}));
    expect(currentPanel().textContent).toContain(Object.keys(baseline.fourColumns.ganHe)[0]);
    fireEvent.click(screen.getByRole("tab",{name:"地支"}));
    expect(currentPanel().textContent).toContain(Object.keys(baseline.fourColumns.ziHe6)[0]);
    expect(screen.getAllByRole("tab").filter(x=>x.getAttribute("aria-selected")==="true")).toHaveLength(1);
  });
  it("旧盘显示开关和神煞源分组只影响显示，不篡改本命或卦释源数据",()=>{
    const {container,rerender}=render(<BaZiLegacyBoard bazi={baseline} opt={{...opt,showShenSha:false,onlyZiGanShen:true}}/>);
    expect(container.querySelector(".xuanyu-bazi-legacy-pillar")?.textContent).not.toContain("神煞");
    expect(container.querySelector(".xuanyu-bazi-legacy-pillar")?.textContent).not.toContain("地支");
    expect(container.querySelector(".xuanyu-bazi-legacy-pillar")?.textContent).toContain(baseline.fourColumns.year.ganziPhase);
    rerender(<BaZiLegacyBoard bazi={baseline} opt={{...opt,showShenSha:true,onlyZiGanShen:false}}/>);
    const first=container.querySelector(".xuanyu-bazi-legacy-pillar");
    expect(first?.textContent).toContain("地支");
    if (legacyGods(baseline.fourColumns.year,opt).length) expect(first?.textContent).toContain("神煞");
  });
  it("旧版空源不捏造运限或卦象",()=>{
    const {container}=render(<BaZiLegacyBoard bazi={{fourColumns:baseline.fourColumns,direction:[]}} opt={opt}/>);
    expect(container.textContent).toContain("暂无大运资料");
    expect(container.textContent).not.toContain("八岁起运");
  });
});
