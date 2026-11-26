import React from "react";
import {beforeEach,describe,expect,it,vi} from "vitest";
import {render} from "@testing-library/react";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import {collectAiSnapshots,__resetAiSnapshots} from "../src/ai/snapshotRegistry";
import {BaZiLegacyBoard,legacyGanzi,legacyGods} from "../src/renderers/BaZiLegacyOriginal";
import {DEFAULT_BAZI_OPT} from "../src/renderers/baziSettings/baziSettingsConstants";

/**
 * AI 快照：旧星阙八字原版盘（BaZiLegacyView 源盘）。
 * 只序列化面板已渲染的真实字段（四柱/十神/藏干/神煞/大运）；空源不注册。
 */

// 与 bazi-legacy-original-ui.test.tsx 同源：直接解码 PC 原版 JS 冻结输出。
const original=JSON.parse(readFileSync(resolve(process.cwd(),"src-tauri/test-data/bazi-ui-oracle.json"),"utf8"));
function sourceNode(index:number,seen=new Map<number,any>()):any{
  if(seen.has(index))return seen.get(index);
  const node=original.nodes[index];
  if(Object.prototype.hasOwnProperty.call(node,"atom"))return node.atom;
  const value:any=node.array?[]:{};
  seen.set(index,value);
  if(node.array)for(const child of node.array)value.push(sourceNode(child,seen));
  else for(const [key,child] of node.object)value[key]=sourceNode(child,seen);
  return value;
}
const baseline=sourceNode(original.cases.find((x:any)=>x.id==="baseline").expectedRef).bazi;
const opt={...DEFAULT_BAZI_OPT,uiMode:"legacy" as const};

beforeEach(()=>{__resetAiSnapshots();});

describe("八字旧星阙原版盘 AI 快照",()=>{
  it("四柱/十神/藏干/空亡/纳音/神煞/大运真实字段进入快照",()=>{
    const view=render(<BaZiLegacyBoard bazi={baseline} name="金标人物" opt={opt}/>);
    const snaps=collectAiSnapshots();
    expect(snaps).toHaveLength(1);
    const snap=snaps[0];
    expect(snap.id).toBe("bazi.legacy");
    expect(snap.title).toContain("八字");
    expect(snap.text).toContain("金标人物");
    const year=baseline.fourColumns.year;
    expect(snap.text).toContain(legacyGanzi(year));                       // 年柱干支
    expect(snap.text).toContain(legacyGanzi(baseline.fourColumns.day));   // 日柱干支
    expect(snap.text).toContain(year.stem.relative);                      // 天干十神
    expect(snap.text).toContain(year.branch.relative);                    // 地支十神
    expect(snap.text).toContain("丁火·才");                                // 藏干（含十神）
    expect(snap.text).toContain(year.naying);                             // 纳音
    expect(snap.text).toContain(year.xunEmpty);                           // 空亡
    const gods=legacyGods(year,opt);
    expect(gods.length).toBeGreaterThan(0);
    expect(snap.text).toContain(gods[0]);                                 // 神煞
    expect(baseline.direction.length).toBeGreaterThan(0);
    expect(snap.text).toContain(String(baseline.direction[0].startYear)); // 起运年
    expect(snap.text).toContain(legacyGanzi(baseline.direction[0].mainDirect)); // 大运干支
    view.unmount();
    expect(collectAiSnapshots()).toEqual([]);
  });

  it("结果更换为大运缺失的源盘时重注册并写「未取数」；空源不注册",()=>{
    const view=render(<BaZiLegacyBoard bazi={baseline} name="金标人物" opt={opt}/>);
    expect(collectAiSnapshots()).toHaveLength(1);
    view.rerender(<BaZiLegacyBoard bazi={{fourColumns:baseline.fourColumns,direction:[]}} name="金标人物" opt={opt}/>);
    const snap=collectAiSnapshots()[0];
    expect(snap.text).toContain("大运：未取数");
    expect(snap.text).toContain(legacyGanzi(baseline.fourColumns.year));
    view.rerender(<BaZiLegacyBoard bazi={{}} opt={opt}/>);
    expect(collectAiSnapshots()).toEqual([]);
    view.unmount();
  });
});
