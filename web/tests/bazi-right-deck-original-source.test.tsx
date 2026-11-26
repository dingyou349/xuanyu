import React from "react";
import {render,screen,within} from "@testing-library/react";
import {describe,it,expect} from "vitest";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import {BaZiAppInfoPanel,nayinElOf,nayinRelate} from "../src/renderers/BaZiAppInfoPanel";

// Frozen real Windows source, not a hand-built or mock natal chart.
const source=JSON.parse(readFileSync(resolve(process.cwd(),
 "src-tauri/test-data/bazi-ui-oracle.json"),"utf8"));
function sourceNode(index:number,memo=new Map<number,any>()):any{
 if(memo.has(index))return memo.get(index);
 const n=source.nodes[index];
 if(Object.prototype.hasOwnProperty.call(n,"atom"))return n.atom;
 const val:any=n.array?[]:{};memo.set(index,val);
 if(n.array)for(const child of n.array)val.push(sourceNode(child,memo));
 else for(const [key,child] of n.object)val[key]=sourceNode(child,memo);
 return val;
}
function originalBazi(id:string){
 const c=source.cases.find((v:any)=>v.id===id);
 if(typeof c?.expectedRef!=="number")throw Error("Missing original case "+id);
 return sourceNode(c.expectedRef).bazi;
}
const baseline=originalBazi("baseline");
describe("八字 PC 原版右栏：全源神煞、盲派、纳音、分野及五行权重",()=>{
 it("只合并完全相同的公历时刻，保留不同的钟表时间和真太阳时",()=>{
  const date = "1988-12-03", time = "20:15:00";
  const baziResult = { ...baseline, nongli: { ...baseline.nongli, clockTime: `${date} ${time}`,
    solarTime: `${date} 20:28:49` } };
  const view = render(<BaZiAppInfoPanel baziResult={baziResult} chartParams={{ date, time }} />);
  const overview = view.container.querySelector("#bazi-card-hero") as HTMLElement;
  expect(within(overview).getAllByText(`${date} ${time}`)).toHaveLength(1);
  expect(overview).toHaveTextContent("出生公历");
  expect(overview).toHaveTextContent("真太阳时1988-12-03 20:28:49");
  view.rerender(<BaZiAppInfoPanel baziResult={{ ...baziResult,
    nongli: { ...baziResult.nongli, clockTime: `${date} 21:15:00` } }} chartParams={{ date, time }} />);
  expect(overview).toHaveTextContent("钟表时间1988-12-03 21:15:00");
 });
 it("源分野藏干五行加权与身强身弱优先Rust数据，不按默认JS重算",()=>{
  const b=originalBazi("derived-1-年-common-fenye");
  expect(b.wuxingStat.cangVersion).toBe("fenye");
  render(<BaZiAppInfoPanel baziResult={b} school="zonghe"/>);
  const panel=screen.getByLabelText("八字研学信息甲板");
  expect(within(panel).getByText(/分野加权/)).toBeTruthy();
  for(const s of b.wuxingStat.scores)
    expect(within(panel).getAllByText(String(s.percent)+"%").length).toBeGreaterThan(0);
  expect(within(panel).getByText(b.wuxingStat.dayMaster.verdict)).toBeTruthy();
 });
 it("原版盲派专属四柱主宾、做功线路、废神和说明完整出现",()=>{
  render(<BaZiAppInfoPanel baziResult={baseline} school="mangpai"/>);
  const panel=screen.getByLabelText("八字盲派结构");
  for(const c of baseline.mangpai.cells){
    expect(within(panel).getByText(c.label+"·"+c.role)).toBeTruthy();
    expect(within(panel).getByText(c.gan+c.zhi)).toBeTruthy();
  }
  for(const z of baseline.mangpai.zuogong)
    expect(panel.querySelector('[title="'+z.text+'"]')).toBeTruthy();
  expect(within(panel).getByText("废神："+baseline.mangpai.feishen.join("、"))).toBeTruthy();
  expect(within(panel).getByText(baseline.mangpai.note)).toBeTruthy();
  expect(screen.queryByLabelText("八字纳音古法")).toBeNull();
 });
 it("纳音古法以年柱为纲并准确展示胎元第五柱及生克关系",()=>{
  render(<BaZiAppInfoPanel baziResult={baseline} school="nayin"/>);
  const panel=screen.getByLabelText("八字纳音古法");
  const ordered=["year","month","day","time","tai"].map(k=>baseline.fourColumns[k]);
  expect(within(panel).getByText("以年柱为纲")).toBeTruthy();
  expect(within(panel).getByText("胎元")).toBeTruthy();
  expect(panel.querySelectorAll(".horosa-bazi-nayin-row")).toHaveLength(5);
  for(let i=0;i<ordered.length;i++){
    const p=ordered[i];
    expect(panel.querySelectorAll(".horosa-bazi-nayin-row")[i].textContent)
      .toContain("纳音长生 "+p.nayingPhase);
    const chain=panel.querySelectorAll(".horosa-bazi-nayin-chain-seg")[i];
    expect(chain.textContent).toContain(nayinElOf(p.naying));
    if(i<4)expect(chain.textContent).toContain(
      nayinRelate(nayinElOf(p.naying),nayinElOf(ordered[i+1].naying)));
  }
  expect(screen.queryByLabelText("八字盲派结构")).toBeNull();
 });
 it("月令分野在全部流派常驻，真实余中本气只突出唯一当令区间",()=>{
  for(const school of ["zonghe","mangpai","nayin"]){
    const {unmount}=render(<BaZiAppInfoPanel baziResult={baseline} school={school}/>);
    const panel=screen.getByLabelText("八字月令分野");
    expect(within(panel).getByText("月令司令（分野·"+baseline.fenYe.versionLabel+"）")).toBeTruthy();
    expect(within(panel).getByText(baseline.fenYe.ruler.gan+" 司令")).toBeTruthy();
    expect(panel.querySelectorAll(".horosa-bazi-fenye-seg")).toHaveLength(
      baseline.fenYe.segments.length);
    expect(panel.querySelectorAll(".horosa-bazi-fenye-seg.is-active")).toHaveLength(1);
    unmount();
  }
 });
 it("保留真实原版杂格判词条件，不篡改格局结果",()=>{
  render(<BaZiAppInfoPanel baziResult={baseline} school="geju"/>);
  const za=baseline.gejuYongShen.zaGe[0];
  expect(screen.getByText(za.name)).toBeTruthy();
  expect(screen.getByText(za.cond)).toBeTruthy();
  expect(screen.getByText(za.note)).toBeTruthy();
  expect(screen.getByText(baseline.gejuYongShen.geju.name)).toBeTruthy();
 });

 it("胎元、命宫、身宫、串宫沿用原版source四柱附加宫位，无默认假命宫",()=>{
  render(<BaZiAppInfoPanel baziResult={baseline} school="zonghe"/>);
  const panel=screen.getByLabelText("八字三元宫位");
  for(const [label,key] of [["胎元","tai"],["命宫","ming"],["身宫","shen"],["串宫","ming12"]]){
    const item=baseline.fourColumns[key];
    const expected=label==="串宫"?(item?.zhi||""):
      (item?.ganzi||item?.ganZhi||((item?.stem?.cell||"")+(item?.branch?.cell||"")));
    expect(within(panel).getByText(label)).toBeTruthy();
    if(expected)expect(within(panel).getByText(expected)).toBeTruthy();
  }
 });
 it("原版纳音五行生克映射与未知值拒绝伪造",()=>{
  expect(nayinRelate("木","木")).toBe("比和");
  expect(nayinRelate("木","火")).toBe("我生");
  expect(nayinRelate("木","土")).toBe("我克");
  expect(nayinRelate("火","木")).toBe("生我");
  expect(nayinRelate("土","木")).toBe("克我");
  expect(nayinRelate("木","")).toBe("");
  expect(nayinElOf("海中金")).toBe("金");
 });
});
