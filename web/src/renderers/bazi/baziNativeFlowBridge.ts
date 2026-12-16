/** On-demand ORIGINAL Bazi Rust calendars, not approximate solar-term lists. */
import {invokeChartRpc,isTauri} from "../../platform/tauriBridge";
import {computeBaziBrowserSourceFlow} from "../../platform/baziOfflineFlowOnDemandOriginal";

export type NativeBaziFlowRow={
 year:number;month?:number;day?:number;date?:string;term?:string;
 ganzi:string;stem?:{cell:string;relative?:string};branch?:{cell:string;relative?:string};naying?:string;
 // 流时（bazi/flow-hours）附加字段：真实时辰序号与旬空。
 hour?:number;hourIdx?:number;xunEmpty?:string;
};
const stems=new Set(["甲","乙","丙","丁","戊","己","庚","辛","壬","癸"]);
const branches=new Set(["子","丑","寅","卯","辰","巳","午","未","申","酉","戌","亥"]);
const validFlowRow=(r:NativeBaziFlowRow)=>typeof r?.ganzi==="string"&&r.ganzi.length===2&&
 stems.has(r.ganzi[0])&&branches.has(r.ganzi[1])&&Number.isInteger(r.year)&&
 Number.isInteger(r.month)&&Number.isInteger(r.day)&&
 (r.month??0)>=1&&(r.month??13)<=12&&(r.day??0)>=1&&(r.day??32)<=31;
export async function fetchBaziNativeFlow(
 kind:"months"|"days"|"hours",
 params:{year:number;month?:number;day?:number;dayGan:string;birthParts?:Record<string,number>}
):Promise<NativeBaziFlowRow[]|null>{
  // Original calendar calculations in both supported runtimes.
  if(!Number.isInteger(params.year)||params.year<1||params.year>9999||
     !stems.has(params.dayGan)||((kind==="days"||kind==="hours")&&
     (!Number.isInteger(params.month)||!params.month||params.month<1||params.month>12)))
    throw Error("八字流运原始年份、月份或日干不合法");
  if(!isTauri()){
    const rows=computeBaziBrowserSourceFlow(kind,params);
    if(rows.some(x=>!validFlowRow(x)))throw Error("八字Web真源流运数据无效");
    return rows;
  }
  const rpc=await invokeChartRpc<{ResultCode:number;Result:NativeBaziFlowRow[];engine:string}>(  "bazi/flow-"+kind,{params}
 );
 if(rpc?.ResultCode!==0||rpc.engine!=="rust-bazi-original-ui"||
    !Array.isArray(rpc.Result)||rpc.Result.some(x=>!validFlowRow(x)))
  throw Error("八字流运数据暂未完整生成，请稍后重试");
 return rpc.Result;
}
import type {
  BaZiFlowBaseRow,
  BaZiFormattedDayRow,
  BaZiFormattedHourRow,
  BaZiFormattedMonthRow,
} from "./baziTypes";

function baseFlowRow(row: NativeBaziFlowRow): BaZiFlowBaseRow {
 const gz = row.ganzi;
 return {
  year: row.year, month: row.month, day: row.day, ganzi: gz,
  stem: row.stem?.cell || gz.charAt(0), branch: row.branch?.cell || gz.charAt(1),
  stemRel: row.stem?.relative || "", branchRel: row.branch?.relative || "",
  naYin: row.naying || "", rawDirect: row,
 };
}
export function formatNativeFlowMonths(rows:NativeBaziFlowRow[]):BaZiFormattedMonthRow[]{
 return rows.map((row,index)=>({
  id:"month-"+row.year+"-"+row.month+"-"+row.day+"-"+index,
  term:row.term||"",dateLabel:row.month+"/"+row.day,date:row.date,
  ...baseFlowRow(row),
 }));
}
const HOUR_BRANCH_LABELS = ["子时","丑时","寅时","卯时","辰时","巳时","午时","未时","申时","酉时","戌时","亥时"];
/** 流时（12 时辰）：标签取真实时支；干支/纳音/旬空/十神全部透传原版行。 */
export function formatNativeFlowHours(rows:NativeBaziFlowRow[]):BaZiFormattedHourRow[]{
 return rows.map((row,index)=>{
  const base=baseFlowRow(row);
  return {id:"hour-"+row.year+"-"+row.month+"-"+row.day+"-"+index,
   label:HOUR_BRANCH_LABELS[index]||`${base.branch}时`,index,hour:row.hour,hourIdx:row.hourIdx,
   xunEmpty:row.xunEmpty||"",...base};
 });
}

export function formatNativeFlowDays(rows:NativeBaziFlowRow[]):BaZiFormattedDayRow[]{
 return rows.map(row=>({
  id:"day-"+row.year+"-"+row.month+"-"+row.day,
  label:row.month+"/"+row.day,date:row.date,...baseFlowRow(row),
 }));
}
