import React from "react";
import {beforeEach,describe,expect,it} from "vitest";
import {fireEvent,render} from "@testing-library/react";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import {collectAiSnapshots,__resetAiSnapshots} from "../src/ai/snapshotRegistry";
import {__resetTechniqueSnapshots} from "../src/ai/techniqueSnapshots";
import {BaZiAppInfoPanel} from "../src/renderers/BaZiAppInfoPanel";
import {ZiWeiStudio} from "../src/components/result/ZiWeiStudio";
import type {Chart} from "../src/types";

/**
 * AI 快照：八字与紫微面板只在取得真实原版结果后注册；
 * 快照字段必须来自源盘真实字段，缺失时明确写「未取数」，绝不补造。
 */

// TRUE original Windows baziLunarLocal.run output (same frozen oracle as parity suite)
const frozen=JSON.parse(readFileSync(resolve(process.cwd(),
 "src-tauri/test-data/bazi-ui-oracle.json"),"utf8"));
function decode(i:number,m=new Map<number,any>()):any{
 if(m.has(i))return m.get(i);const n=frozen.nodes[i];
 if("atom"in n)return n.atom;
 const v:any=n.array?[]:{};m.set(i,v);
 if(n.array)n.array.forEach((j:number)=>v.push(decode(j,m)));
 else n.object.forEach(([key,j]:[string,number])=>v[key]=decode(j,m));
 return v;
}
function caseChart(id:string){
 const c=frozen.cases.find((item:any)=>item.id===id);
 if(!c||typeof c.expectedRef!=="number")throw Error("Missing original Windows case "+id);
 return {kind:"bazi",name:"原典八字",params:c.params,result:decode(c.expectedRef)};
}
const male=caseChart("baseline"),female=caseChart("option-0-0-0-0-0-shufa");

beforeEach(()=>{
  __resetAiSnapshots();
  // 2026-10-18（task-16）：紫微/八字面板现在还会把真实结果写入**持久化模块快照**
  // （saveTechniqueSnapshot，AI 挂载主路径），而 collectAiSnapshots() 会把两者合并。
  // 用例间必须一并清空，否则上个用例落库的文本会串到下一个用例（与断言意图无关）。
  __resetTechniqueSnapshots();
});

describe("八字面板 AI 快照（真实源盘字段）",()=>{
  it("注册四柱/起运/大运/格局/五行等真实字段，卸载即注销",()=>{
    const view=render(<BaZiAppInfoPanel baziResult={male.result.bazi}
      chartName="原典八字" chartParams={male.params}/>);
    const snaps=collectAiSnapshots();
    expect(snaps).toHaveLength(1);
    const snap=snaps[0];
    expect(snap.id).toBe("bazi.natal");
    expect(snap.title).toContain("八字");

    const b=male.result.bazi;
    expect(snap.text).toContain(b.fourColumns.year.ganzi);
    expect(snap.text).toContain(b.fourColumns.month.ganzi);
    expect(snap.text).toContain(b.fourColumns.day.ganzi);
    expect(snap.text).toContain(b.fourColumns.time.ganzi);
    expect(snap.text).toContain(b.directInfo);
    expect(snap.text).toContain(b.directTime);
    expect(snap.text).toContain(b.direction[0].mainDirect.ganzi);
    expect(snap.text).toContain(String(b.direction[0].startYear));
    expect(snap.text).toContain(b.gejuYongShen.geju.name);
    expect(snap.text).toContain(b.wuxingStat.dayMaster.verdict);
    expect(snap.text).toContain(male.params.date);
    expect(snap.text).toContain(male.params.time);
    view.unmount();
    expect(collectAiSnapshots()).toEqual([]);
  });

  it("坤造性别与女命原典四柱不被写成男命",()=>{
    const view=render(<BaZiAppInfoPanel baziResult={female.result.bazi} chartParams={female.params}/>);
    const snap=collectAiSnapshots()[0];
    expect(snap.text).toContain("坤造");
    expect(snap.text).not.toContain("乾造");
    view.unmount();
  });

  it("无 baziResult 时不注册（不得注册空/示例快照）",()=>{
    const view=render(<BaZiAppInfoPanel baziResult={undefined}/>);
    expect(collectAiSnapshots()).toEqual([]);
    view.unmount();
  });

  it("缺少大运/五行等原生字段时明确写未取数，不以前端权重补造结论",()=>{
    const view=render(<BaZiAppInfoPanel baziResult={{fourColumns:male.result.bazi.fourColumns}}/>);
    const snap=collectAiSnapshots()[0];
    expect(snap.text).toContain(male.result.bazi.fourColumns.year.ganzi);
    expect(snap.text).toContain("大运：未取数");
    expect(snap.text).toContain("五行力量：未取数");
    expect(snap.text).toContain("月令格局：未取数");
    view.unmount();
  });
});

/* ---- 紫微：与 ziwei-studio.test.tsx 相同的最小真实盘数据 ---- */
const mockHouses=[
  {name:"命宫",ganzi:"庚子",isLife:true,direction:[5,14],
   starsMain:[{name:"紫微",starlight:"庙"},{name:"天府",starlight:"庙"}],
   starsAssist:[{name:"左辅"},{name:"右弼"}]},
  {name:"父母宫",ganzi:"辛丑",direction:[15,24],starsMain:[{name:"太阴",starlight:"陷"}]},
  {name:"福德宫",ganzi:"庚寅",direction:[25,34],starsMain:[{name:"贪狼",starlight:"平"}]},
  {name:"田宅宫",ganzi:"辛卯",direction:[35,44],starsMain:[{name:"天同",starlight:"旺"}]},
  {name:"官禄宫",ganzi:"壬辰",direction:[45,54],starsMain:[{name:"武曲",starlight:"庙"}]},
  {name:"交友宫",ganzi:"癸巳",direction:[55,64],starsMain:[{name:"太阳",starlight:"旺"}]},
  {name:"迁移宫",ganzi:"甲午",direction:[65,74],starsMain:[{name:"七杀",starlight:"旺"}]},
  {name:"疾厄宫",ganzi:"乙未",direction:[75,84],starsMain:[{name:"天梁",starlight:"庙"}]},
  {name:"财帛宫",ganzi:"丙申",direction:[85,94],starsMain:[{name:"廉贞",starlight:"平"}]},
  {name:"子女宫",ganzi:"丁酉",direction:[95,104],starsMain:[{name:"巨门",starlight:"庙"}]},
  {name:"夫妻宫",ganzi:"戊戌",direction:[105,114],starsMain:[{name:"天相",starlight:"得"}]},
  {name:"兄弟宫",ganzi:"己亥",direction:[115,124],starsMain:[{name:"天机",starlight:"平"}]},
];
const mockChart:Chart={
  id:"test-ziwei-chart-1",name:"张三的命盘",kind:"ziwei",
  coreVersion:"1.0",calculatedAt:"2026-10-15T00:00:00Z",
  params:{date:"1990-05-15",time:"14:30:00",zone:"+08:00",latitude:39.9042,longitude:116.4074,gender:"male"},
  result:{chart:{
    birth:"1990-05-15 14:30:00",yearGan:"庚",yearZi:"午",gender:"male",yearPolar:"阳",
    wuxingJuText:"金四局",lifeMaster:"破军",bodyMaster:"火星",
    nongli:{year:"庚午",month:"四月",day:"廿一",time:"未"},
    fourPillars:"庚午 辛巳 己未 辛未",
    houses:mockHouses,
    dualAlt:{birth:"1990-05-16 00:10:00",yearGan:"庚",yearZi:"午",gender:"male",
      wuxingJuText:"水二局",lifeMaster:"贪狼",bodyMaster:"天相",houses:mockHouses},
  }},
};

describe("紫微面板 AI 快照（十二宫真实结果）",()=>{
  it("注册命身十二宫、五行局与生年四化等真实字段，卸载即注销",()=>{
    const view=render(<ZiWeiStudio chart={mockChart}/>);
    // 2026-10-18（task-16）：面板现在同时落一条**持久化模块快照**（键 `ziwei`，
    // 字段对齐版）。本用例守的是「注册式快照 ziwei.chart」的内容与注销语义，
    // 故按 id 取，且额外断言持久化快照也带真实字段。
    const snaps=collectAiSnapshots();
    const registered=snaps.filter((item)=>item.id==="ziwei.chart");
    expect(registered).toHaveLength(1);
    const snap=registered[0];
    expect(snap.id).toBe("ziwei.chart");
    expect(snap.title).toContain("紫微");
    expect(snap.text).toContain("张三的命盘");
    expect(snap.text).toContain("金四局");
    expect(snap.text).toContain("庚午 辛巳 己未 辛未");
    expect(snap.text).toContain("庚子");
    expect(snap.text).toContain("紫微(庙)");
    expect(snap.text).toContain("5-14岁");
    expect(snap.text).toContain("【命宫】");
    expect(snap.text).toContain("生年四化（庚）：禄太阳 权武曲 科太阴 忌天同");
    const persisted=snaps.filter((item)=>item.id==="ziwei");
    expect(persisted, "面板应把真实结果落库到 ziwei 键").toHaveLength(1);
    expect(persisted[0].text).toContain("金四局");
    // task-23 起面板优先落**原版逐字版**（原版段名 `[宫位总览]`）；逐字版不可用时才回退
    // 字段对齐版（`[十二宫]`）。两种都必须携带真实宫位数据。
    expect(persisted[0].text).toMatch(/\[宫位总览\]|\[十二宫\]/);
    view.unmount();
    // 注册式快照卸载即注销（持久化模块快照按设计保留，供 AI 跨页挂载）
    expect(collectAiSnapshots().filter((item)=>item.id==="ziwei.chart")).toEqual([]);
  });

  it("切换晚子时次日盘后快照随真实结果重注册",()=>{
    const view=render(<ZiWeiStudio chart={mockChart}/>);
    expect(collectAiSnapshots()[0].text).toContain("金四局");
    fireEvent.click(view.getByText("次日盘"));
    const snap=collectAiSnapshots()[0];
    expect(snap.text).toContain("水二局");
    expect(snap.text).toContain("贪狼");
    view.unmount();
  });

  it("无十二宫结果时不注册",()=>{
    const empty:Chart={...mockChart,result:{chart:{yearGan:"庚",wuxingJuText:"金四局",houses:[]}}};
    const view=render(<ZiWeiStudio chart={empty}/>);
    expect(collectAiSnapshots()).toEqual([]);
    view.unmount();
  });
});
