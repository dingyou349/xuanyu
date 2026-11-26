import React from "react";
import {describe,it,expect} from "vitest";
import {render,screen,fireEvent} from "@testing-library/react";
import {compareQimenOriginalWithNative,QIMEN_SOURCE_SECTION_TITLES}
 from "../src/platform/qimen/qimenNativeSnapshotDiff";
import {QiMenNinePalaceBoard} from "../src/renderers/QiMenNinePalaceBoard";
import {currentQimenReferenceCase,qimenReferenceCases,qimenReferenceDigest} from "./helpers/qimenReference";

const real=qimenReferenceCases.cases.filter((x:any)=>x.inputs.options.paiPanType<5);
const source=(x:any)=>x.snapshot as string;

describe("奇门完整版16章节Rust候选与未修改Windows源码逐字段开发诊断（不声称Rust已通过）",()=>{
 it("1650份全文每章节只定位真正的标题行，不能错认奇门演卦里的内嵌引用",()=>{
  expect(real).toHaveLength(1650);
  const titles=[...QIMEN_SOURCE_SECTION_TITLES];
  for(const c of real){
   const t=source(c);
   expect(t).toContain("门方演卦：见[八宫详解]");
   const self=compareQimenOriginalWithNative(t,t);
   expect(self.identical).toBe(true);
   expect(self.sections).toHaveLength(16);
   expect(self.sections.map(s=>s.title)).toEqual(titles);
   expect(self.sections.every(s=>s.status==="一致"&&s.firstMismatch===-1)).toBe(true);
  }
 });
 it("八宫判词仅改一个字，应准确定位到真正八宫详解而非前文的内嵌标签",()=>{
  const t=source(real[0]);
  const modified=t.replace("十干克应（天","十干克应（地");
  expect(modified).not.toBe(t);
  const diff=compareQimenOriginalWithNative(t,modified);
  expect(diff.identical).toBe(false);
  expect(diff.firstDifferentTitle).toBe("[八宫详解]");
  expect(diff.sections.filter(x=>x.status==="不一致")).toHaveLength(1);
  const changed=diff.sections.find(x=>x.status==="不一致")!;
  expect(changed.firstMismatch).toBeGreaterThan(0);
  expect(changed.sourceContext).toContain("天");
  expect(changed.nativeContext).toContain("地");
 });
 it("内嵌章节标题文字变化只能归类前一章节，不可误判该章节缺失",()=>{
  const t=source(real[0]);
  const modified=t.replace("见[八宫详解]各宫","见[八宫明细]各宫");
  const diff=compareQimenOriginalWithNative(t,modified);
  expect(diff.firstDifferentTitle).toBe("[奇门演卦]");
  expect(diff.sections.find(x=>x.title==="[八宫详解]")?.status).toBe("一致");
 });
 it("整章缺失应显式报告，不得错误地将其它章节拼为已通过",()=>{
  const t=source(real[0]);
  const modified=t.replace("\n[八宫克应]\n","\n[八宫克应已丢失]\n");
  const diff=compareQimenOriginalWithNative(t,modified);
  expect(diff.identical).toBe(false);
  expect(diff.sections.find(s=>s.title==="[八宫克应]")?.status).toBe("缺失");
 });
 it("不展示开发期候选逐段诊断，正式源全文仍保留",()=>{
  const c=real[0];
  const altered=source(c).replace("十干克应（天","十干克应（地");
  const {pan,expected}=currentQimenReferenceCase(c);
  const result={nativeOriginalSource:true,pan,ninePalaces:pan.cells,
   selected:{干支:"真正源四柱"},snapshotPendingGoldenVerification:true,
   snapshotNativePendingValidation:{entireOriginalSnapshot:altered}};
  render(<QiMenNinePalaceBoard chart={{kind:"qimen",result,
   params:{date:c.inputs.date,time:c.inputs.time,options:c.inputs.options}} as any}/>);
  expect(screen.queryByRole("button",{name:"检查待验Rust全文与实时源全文差异"})).toBeNull();
  fireEvent.click(screen.getByRole("button",{name:"展开全盘文字"}));
  const text=screen.getByLabelText("奇门全盘完整文字").textContent||"";
  expect(qimenReferenceDigest(text)).toBe(expected.text);
 });
});
