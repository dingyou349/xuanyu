import React from "react";
import {describe,it,expect} from "vitest";
import {render,screen,fireEvent} from "@testing-library/react";
import {readFileSync} from "node:fs";
import {gunzipSync} from "node:zlib";
import {resolve} from "node:path";
import {QiMenNinePalaceBoard} from "../src/renderers/QiMenNinePalaceBoard";
import {currentQimenReferenceCase,qimenReferenceCases,qimenReferenceDigest} from "./helpers/qimenReference";

describe("奇门全公开家原版完整盘 + 源全文的真实交互出口",()=>{
 it("由实际盘对象实时组装并显示逐字源全文，而非示例静态断语",()=>{
  const c=qimenReferenceCases.cases.find((x:any)=>x.inputs.options.paiPanType===3);
  expect(c).toBeDefined();
  const {pan,expected}=currentQimenReferenceCase(c);
  const chart:any={kind:"qimen",params:{date:c.inputs.date,time:c.inputs.time,zone:"+08:00",
    options:c.inputs.options},result:{nativeOriginalSource:true,pan,qijuMethod:c.inputs.options.qijuMethod,
    ninePalaces:pan.cells,ju:pan.juText,selected:{干支:pan.ganzhi.year+"年 "+pan.ganzhi.month+"月 "+pan.ganzhi.day+"日 "+pan.ganzhi.time+"时"}}};
  render(<QiMenNinePalaceBoard chart={chart}/>);
  expect(screen.getByRole("button",{name:"展开全盘文字"})).toBeEnabled();
  fireEvent.click(screen.getByRole("button",{name:"展开全盘文字"}));
  const text=screen.getByLabelText("奇门全盘完整文字").textContent||"";
  expect(qimenReferenceDigest(text)).toBe(expected.text);
  expect(text).toContain("[奇门演卦]");
  expect(text).toContain("[用神分论]");
  expect(text).toContain("[恋爱姻缘]");
  expect(text).toContain("[九宫方盘]");
  expect(screen.getByRole("button",{name:"导出奇门全盘完整文字"})).toBeEnabled();
 });
 it("正式五家Rust原生三段文本进入实际全文页面，其他格局说明继续显示",()=>{
  const raw=readFileSync(resolve(process.cwd(),"../rust/horosa-qimen/test-data/qimen-all-families-original-module-oracle.json.gz"));
  const c=JSON.parse(gunzipSync(raw).toString("utf8")).cases.find((x:any)=>
   x.inputs.options.paiPanType===4 && x.expected.keIndex);
  const snap=c.snapshot as string;
  const section=(a:string,b:string)=>snap.slice(snap.indexOf(a),snap.indexOf(b));
  const intro=section("[起盘信息]","[全局速览]").replace(/\n\n$/,"\n[原生Rust片段被采用]\n\n");
  const result={nativeOriginalSource:true,pan:c.expected,ninePalaces:c.expected.cells,
   selected:{干支:"源四柱"},snapshotSectionsEngine:"rust-windows-five-families-source-exact",
   snapshotNativeSections:{intro,elements:section("[盘面要素]","[奇门演卦]"),
    ninePalaceTable:section("[九宫方盘]","[旺相休囚死·月令能量]")}};
  render(<QiMenNinePalaceBoard chart={{kind:"qimen",result,
   params:{date:c.inputs.date,time:c.inputs.time,options:c.inputs.options}} as any}/>);
  fireEvent.click(screen.getByRole("button",{name:"展开全盘文字"}));
  const text=screen.getByLabelText("奇门全盘完整文字").textContent||"";
  expect(text).toContain("[原生Rust片段被采用]");
  expect(text).toContain("[盘面要素]");
  expect(text).toContain("[九宫方盘]");
  expect(text).toContain("[用神分论]");
 });
 it("五家正式原生Rust完整16章节全文优先展示导出，绝不再次从JS格式化覆盖",()=>{
  const raw=readFileSync(resolve(process.cwd(),"../rust/horosa-qimen/test-data/qimen-all-families-original-module-oracle.json.gz"));
  const cases=JSON.parse(gunzipSync(raw).toString("utf8")).cases;
  const c=cases.find((x:any)=>x.inputs.options.paiPanType===2);
  const full=c.snapshot as string;
  const pan=structuredClone(c.expected);
  pan.cells[0].tianGan="源端文本不应被JS改写";
  const result={nativeOriginalSource:true,fullQimenModuleAvailable:true,
   snapshotEngine:"rust-original-windows-five-families",snapshotText:full,
   pan,ninePalaces:pan.cells,selected:{干支:"真实原生四柱"}};
  render(<QiMenNinePalaceBoard chart={{kind:"qimen",result,
    params:{date:c.inputs.date,time:c.inputs.time,options:c.inputs.options}} as any}/>);
  fireEvent.click(screen.getByRole("button",{name:"展开全盘文字"}));
  expect(screen.getByLabelText("奇门全盘完整文字").textContent).toBe(full);
  expect(screen.getByRole("button",{name:"导出奇门全盘完整文字"})).toBeEnabled();
 });
 it("官方标记全Rust而未提供完整源文本时拒绝静默回退JS伪造全文",()=>{
  const raw=readFileSync(resolve(process.cwd(),"../rust/horosa-qimen/test-data/qimen-all-families-original-module-oracle.json.gz"));
  const c=JSON.parse(gunzipSync(raw).toString("utf8")).cases[0];
  render(<QiMenNinePalaceBoard chart={{kind:"qimen",result:{
   nativeOriginalSource:true,fullQimenModuleAvailable:true,snapshotText:"",
   snapshotEngine:"rust-original-windows-five-families",
   pan:c.expected,selected:{干支:"源四柱"}},params:{date:c.inputs.date,time:c.inputs.time}} as any}/>);
  expect(screen.getByRole("button",{name:"展开全盘文字"})).toBeDisabled();
  expect(screen.getByRole("button",{name:"导出奇门全盘完整文字"})).toBeDisabled();
 });

});
