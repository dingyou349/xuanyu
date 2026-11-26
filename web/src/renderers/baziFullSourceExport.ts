/**
 * Full lossless SOURCE PAN export. Human-readable source sections are followed
 * by the entire official Rust/Windows field tree, preserving nested gods,
 * fengye, minggong, calendar, smallDirection and every flow. This is not a
 * guess or a synthesized interpretation.
 */
import {baziOriginalContextLines,baziOriginalLuckLines,baziRealResult}
 from "./baziOriginalContext";
export function buildBaZiFullSourceText(args:{
 name?:string;params?:Record<string,any>;result:any
}):string{
 const b=baziRealResult(args.result);
 if(!b?.fourColumns?.day)throw Error("当前八字缺少原生四柱，无法导出完整原典盘");
 const date=args.params?.date||b.nongli?.clockTime||b.nongli?.birth||"未提供";
 const lines=[
  "八字排盘 · 原典计算结果全文",
  "命盘："+(args.name||"未命名"),
  "生辰："+date+(args.params?.time?" "+args.params.time:""),
  "时区："+(args.params?.zone||"未提供"),
  "【八字四柱、辅助宫位、五行格局与命理分析】",
  ...baziOriginalContextLines(b),
  "【原版真实交运和大运列表】",
  ...baziOriginalLuckLines(b),
  "【原生排盘全部字段｜逐字段无损JSON】",
  JSON.stringify({
   params:args.params||{},bazi:b
  },null,2)
 ];
 return lines.join("\n");
}
export function baziExportFileName(name:string|undefined,date:string|undefined):string{
 const safe=(s:string)=>s.replace(/[\\/:*?"<>|\u0000-\u001f]/g,"_").slice(0,80);
 return "八字原典-"+safe(name||"命盘")+"-"+safe(date||"无日期")+".txt";
}
