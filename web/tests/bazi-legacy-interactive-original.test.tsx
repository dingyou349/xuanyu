import React from "react";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import {describe,it,expect} from "vitest";
import {render,screen,fireEvent} from "@testing-library/react";
import {chooseOpenValue,chooseSelectValue,openSelect} from "./helpers/select";
import {getLegacyZhangSheng,LEGACY_ZS_STEMS,LEGACY_ZS_BRANCHES,LEGACY_ZS_TYPES}
  from "../src/renderers/baziLegacyZhangShengSource";
import {BaZiLegacyGuaPanel,BaZiLegacyZhangShengPanel,BaZiLegacyGodsPanel}
  from "../src/renderers/BaZiLegacyInteractivePanels";
import {BaZiLegacyInfoPanel} from "../src/renderers/BaZiLegacyOriginal";
import {BaZiLegacyRelationsPanel,legacyOriginalRelationItems} from "../src/renderers/BaZiLegacyRelationsOriginal";
import {DEFAULT_BAZI_OPT} from "../src/renderers/baziSettings/baziSettingsConstants";

const original = JSON.parse(readFileSync(resolve(process.cwd(),"src-tauri/test-data/bazi-ui-oracle.json"),"utf8"));
function sourceNode(index:number,seen=new Map<number,any>()):any {
  if(seen.has(index))return seen.get(index);
  const node=original.nodes[index];
  if(Object.prototype.hasOwnProperty.call(node,"atom"))return node.atom;
  const v:any=node.array?[]:{};seen.set(index,v);
  if(node.array)for(const child of node.array)v.push(sourceNode(child,seen));
  else for(const [key,child] of node.object)v[key]=sourceNode(child,seen);
  return v;
}
const baseline=sourceNode(original.cases.find((c:any)=>c.id==="baseline").expectedRef).bazi;
const four=baseline.fourColumns;
const opt={...DEFAULT_BAZI_OPT,uiMode:"legacy" as const};

describe("Windows BaZiZhangSheng.js 十二长生 3x15x12 选择及源表",()=>{
  it("三种算法、十天干五纳音及十二地支选项数准确",()=>{
    expect(LEGACY_ZS_TYPES).toEqual(["阳顺阴逆火土同","阴阳同序火土同","阴阳同序水土同"]);
    expect(LEGACY_ZS_STEMS).toHaveLength(15);
    expect(LEGACY_ZS_BRANCHES).toHaveLength(12);
    const {container}=render(<BaZiLegacyZhangShengPanel/>);
    openSelect("十二长生算法");
    expect(screen.getAllByRole("option")).toHaveLength(3);
    chooseOpenValue("0");
    openSelect("天干与纳音五行");
    expect(screen.getAllByRole("option")).toHaveLength(15);
    chooseOpenValue("甲");
    expect(container.querySelectorAll(".horosa-bazi-legacy-zhangsheng-cell")).toHaveLength(12);
  });
  it("3 算法真值测试：乙逆行、戊水土同与纳音五行",()=>{
    // Checked independently with original bazimsg.js ZhangSheng / SuiTuTong maps.
    expect(getLegacyZhangSheng("乙","午",0)).toBe("长生");
    expect(getLegacyZhangSheng("乙","亥",0)).toBe("死");
    expect(getLegacyZhangSheng("乙","亥",1)).toBe("长生");
    expect(getLegacyZhangSheng("戊","寅",1)).toBe("长生");
    expect(getLegacyZhangSheng("戊","申",2)).toBe("长生");
    expect(getLegacyZhangSheng("纳音金","巳",0)).toBe("长生");
    expect(getLegacyZhangSheng("纳音金","巳",2)).toBe("长生");
    expect(getLegacyZhangSheng("错误","子",0)).toBe("");
    expect(getLegacyZhangSheng("甲","错支",1)).toBe("");
    expect(getLegacyZhangSheng("甲","子",4)).toBe("");
  });
  it("切换算法与天干后十二支数值立即重新计算，没有使用命盘缓存",()=>{
    const {container}=render(<BaZiLegacyZhangShengPanel/>);
    const vals=()=>Array.from(container.querySelectorAll(".horosa-bazi-legacy-zhangsheng-cell"))
      .map(x=>x.textContent);
    const initial=vals();
    chooseSelectValue("天干与纳音五行","乙");
    expect(vals()[6]).toBe("午长生");
    expect(vals()).not.toEqual(initial);
    chooseSelectValue("十二长生算法","1");
    expect(vals()[11]).toBe("亥长生");
    chooseSelectValue("天干与纳音五行","纳音金");
    expect(vals()[5]).toBe("巳长生");
  });
});
describe("Windows FourZhuGuaDesc.js 卦释和 Gods.js 神煞独立分区",()=>{
  it("卦释默认日柱本卦，五柱和三类卦型支持切换",()=>{
    const {container}=render(<BaZiLegacyGuaPanel four={four}/>);
    openSelect("选择柱卦");
    expect(screen.getAllByRole("option")).toHaveLength(5);
    chooseOpenValue("day");
    openSelect("选择卦型");
    expect(screen.getAllByRole("option")).toHaveLength(3);
    chooseOpenValue("gua64");
    const panel=container.querySelector(".horosa-bazi-legacy-gua-result")!;
    expect(panel.textContent).toContain(four.day.gua64.name);
    const checkLines=(rec:any)=>{
      const bars=Array.from(container.querySelectorAll(".horosa-bazi-legacy-yao"));
      expect(bars).toHaveLength(6);
      expect(bars.map((el:any)=>el.classList.contains("is-yang")?1:0)).toEqual([...rec.yao].reverse());
    };
    checkLines(four.day.gua64);
    chooseSelectValue("选择柱卦","year");
    expect(panel.textContent).toContain(four.year.gua64.name);
    checkLines(four.year.gua64);
    chooseSelectValue("选择卦型","huGua");
    expect(panel.textContent).toContain(four.year.huGua.name);
    checkLines(four.year.huGua);
    chooseSelectValue("选择卦型","tongGua");
    expect(panel.textContent).toContain(four.year.tongGua.name);
    checkLines(four.year.tongGua);
  });
  it("出生四柱变化后卦释恢复日柱本卦，缺省无卦数据不推断",()=>{
    const {rerender,container}=render(<BaZiLegacyGuaPanel four={four}/>);
    chooseSelectValue("选择柱卦","year");
    rerender(<BaZiLegacyGuaPanel four={{...four,year:{...four.year,ganzi:"辛丑"}}}/>);
    expect(screen.getByRole("combobox",{name:"选择柱卦"})).toHaveAttribute("data-value","day");
    rerender(<BaZiLegacyGuaPanel four={{day:{ganzi:"辛丑"}}}/>);
    expect(container.textContent).toContain("源结果未提供卦象");
  });
  it("神煞整柱/天干/地支/太岁四层各自读取，不把其他层混入",()=>{
    const {container}=render(<BaZiLegacyGodsPanel four={four} opt={opt}/>);
    const year=container.querySelector(".horosa-bazi-legacy-gods section")!;
    expect(year).toBeTruthy();
    const text=year.textContent||"";
    const yearGods=[
      ...(four.year.goodGods||[]),
      ...(four.year.neutralGods||[]),
      ...(four.year.badGods||[]),
    ];
    const stemGods=[...(four.year.stem.goodGods||[]),...(four.year.stem.neutralGods||[]),
      ...(four.year.stem.badGods||[])];
    const taiGods=four.year.branch.taisuiGods||[];
    for(const god of [...yearGods,...stemGods,...taiGods])expect(text).toContain(god);
    if(taiGods.length)expect(text).toContain("太岁：");
  });

  it("天干合冲与地支合拱会刑冲穿破按 Windows 结构分栏",()=>{
    const gan=render(<BaZiLegacyRelationsPanel four={four} dimension="gan"/>);
    expect(Array.from(gan.container.querySelectorAll("section h3")).map(n=>n.textContent))
      .toEqual(["合","冲"]);
    expect(gan.container.textContent).toContain(Object.keys(four.ganHe)[0]);
    const expected=legacyOriginalRelationItems(four.ganCong,"clash");
    if(expected.length)expect(gan.container.textContent).toContain(expected[0]);
    gan.unmount();
    const zhi=render(<BaZiLegacyRelationsPanel four={four} dimension="zhi"/>);
    expect(Array.from(zhi.container.querySelectorAll("section h3")).map(n=>n.textContent))
      .toEqual(["合","拱","会","刑","冲","穿","破"]);
    for(const key of ["ziHe6","ziHe3","ziHui"]){
      const expected=legacyOriginalRelationItems(four[key],"join");
      if(expected.length)expect(zhi.container.textContent).toContain(expected[0]);
    }
    expect(legacyOriginalRelationItems({"甲庚冲":[{cell:"甲",zhu:"年"},{cell:"庚",zhu:"时"},{cell:"庚",zhu:"命"}]},"clash"))
      .toEqual(["甲（年）　冲　庚（时）"]);
    expect(legacyOriginalRelationItems({"空":[],"坏":null},"join")).toHaveLength(0);
  });
  it("神煞关停与右栏切换保留真实来源，展示分区正常",()=>{
    const {rerender,container}=render(<BaZiLegacyInfoPanel bazi={baseline} opt={{...opt,showShenSha:false}}/>);
    fireEvent.click(screen.getByRole("tab",{name:"神煞"}));
    expect(container.querySelector(".horosa-bazi-legacy-gods")).toBeNull();
    rerender(<BaZiLegacyInfoPanel bazi={baseline} opt={{...opt,showShenSha:true}}/>);
    expect(container.querySelectorAll(".horosa-bazi-legacy-gods section").length).toBeGreaterThanOrEqual(4);
    fireEvent.click(screen.getByRole("tab",{name:"十二长生"}));
    expect(screen.getByLabelText("十二长生算法")).toBeTruthy();
    fireEvent.click(screen.getByRole("tab",{name:"卦释"}));
    expect(screen.getByLabelText("选择柱卦")).toBeTruthy();
  });
});
