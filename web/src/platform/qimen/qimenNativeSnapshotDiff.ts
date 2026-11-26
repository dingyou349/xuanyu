/**
 * Non-production audit of Qimen full Rust text candidate.
 * Both sides must come from the SAME freshly computed pan. "source" is
 * buildDunJiaSnapshotText(pan); "native" is the opt-in Rust preview.
 *
 * This module diagnoses mismatches only. It never rewrites or certifies
 * the production snapshot and never accepts fixture answers at runtime.
 */
export const QIMEN_SOURCE_SECTION_TITLES=[
 "[起盘信息]","[全局速览]","[盘面要素]","[奇门演卦]",
 "[八宫详解]","[八宫克应]","[九宫方盘]","[旺相休囚死·月令能量]",
 "[六害总览]","[化解方案]","[八门化气大阵]","[用神分论]",
 "[财富七要]","[事业七要]","[恋爱姻缘]","[孤辰寡宿]"
] as const;

export type QimenTextSectionDifference={
 title:string;status:"一致"|"不一致"|"缺失"|"章节顺序异常";
 sourceLength:number;nativeLength:number;firstMismatch:number;
 sourceContext:string;nativeContext:string;
};
export type QimenFullSnapshotDiff={
 identical:boolean;
 sourceLength:number;nativeLength:number;
 sections:QimenTextSectionDifference[];
 firstDifferentTitle?:string;
};
function boundaries(source:string,titles:readonly string[]):Array<{title:string,start:number,end:number}>{
 // A section title may also appear inside doctrinal prose, e.g.
 // "门方演卦：见[八宫详解]..." before the ACTUAL [八宫详解] heading.
 // Only treat an entire physical line as the section boundary.
 const starts=titles.map(title=>{
  if(source.startsWith(title+"\n"))return 0;
  const found=source.indexOf("\n"+title+"\n");
  return found<0?-1:found+1;
 });
 return titles.map((title,i)=>{
  const start=starts[i];
  const end=i===titles.length-1?source.length:starts[i+1];
  return {title,start,end};
 });
}
const context=(s:string,point:number)=>{
 if(point<0)return "";
 // Do not slice between UTF-16 surrogate halves.
 const start=Math.max(0,point-24),end=Math.min(s.length,point+24);
 return JSON.stringify(s.slice(start,end));
};
export function compareQimenOriginalWithNative(
 source:string,native:string,
 titles:readonly string[]=QIMEN_SOURCE_SECTION_TITLES
):QimenFullSnapshotDiff{
 const original=boundaries(source,titles),candidate=boundaries(native,titles);
 const sections:QimenTextSectionDifference[]=original.map((a,i)=>{
  const b=candidate[i];
  if(a.start<0||b.start<0)return {
   title:a.title,status:"缺失",sourceLength:a.start<0?0:a.end-a.start,
   nativeLength:b.start<0?0:b.end-b.start,firstMismatch:0,
   sourceContext:context(source,Math.max(a.start,0)),
   nativeContext:context(native,Math.max(b.start,0))
  };
  if(a.end<=a.start||b.end<=b.start)return{
   title:a.title,status:"章节顺序异常",sourceLength:0,nativeLength:0,
   firstMismatch:0,sourceContext:context(source,a.start),nativeContext:context(native,b.start)
  };
  const x=source.slice(a.start,a.end),y=native.slice(b.start,b.end);
  let k=0;
  while(k<Math.min(x.length,y.length)&&x[k]===y[k])k++;
  const same=k===x.length&&k===y.length;
  return {title:a.title,status:same?"一致":"不一致",
   sourceLength:x.length,nativeLength:y.length,
   firstMismatch:same?-1:k,
   sourceContext:same?"":context(x,k),
   nativeContext:same?"":context(y,k)};
 });
 const first=sections.find(x=>x.status!=="一致");
 return {identical:source===native&&sections.every(x=>x.status==="一致"),
  sourceLength:source.length,nativeLength:native.length,
  sections,firstDifferentTitle:first?.title};
}
