import {calculateChartNative} from "../../platform/tauriBridge";
import {invokeAstroPredictiveNative} from "../../direction/astroPredictiveNativeRpc";
import {auxiliaryLabCalculationParams} from "../auxiliary/labCalculationSettings";
import {artsBirthParams} from "../../platform/eastasia/input";
import type {ZhufangSettings} from "../../platform/eastasia/settings";
import type {ZhufangRemote} from "../../platform/zhufang/model";

type Data=Record<string,any>;
const POINTS=["Sun","Earth","North Node","South Node","Moon","Mercury","Venus","Mars","Jupiter","Saturn","Uranus","Neptune","Pluto"];
const CENTERS=["head","ajna","throat","g","heart","spleen","sacral","solar","root"];
const gate=(v:unknown)=>Number.isInteger(v)&&Number(v)>=1&&Number(v)<=64;
const letter=(v:any)=>v&&Number.isInteger(v.index)&&v.index>=1&&v.index<=22&&typeof v.name==='string'&&typeof v.glyph==='string';
const SEVEN=["Sun","Moon","Mercury","Venus","Mars","Jupiter","Saturn"];
export function artsCalculationParams(source:Data):Data {
  const input=artsBirthParams(source);
  if(!input)throw Error("出生时间、时区或地点无效");
  try{return {...auxiliaryLabCalculationParams(input),gender:input.gender};}
  catch(error){throw Error((error instanceof Error?error.message:String(error)).replaceAll("辅盘","出生资料"));}
}
export async function loadEastAsiaNatal(source:Data):Promise<Data>{
  const p=artsCalculationParams(source);
  const result=await calculateChartNative<any>({kind:"astrology",name:"东亚易卦本命",fullAstrology:true,
    params:{...p,latitude:p.lat,longitude:p.lon,gender:p.gender===0?"female":"male"} as any});
  const chart=result?.result?.chart??result?.chart;
  if(!chart||!Array.isArray(chart.objects)||!SEVEN.every(id=>chart.objects.some((point:Data)=>point.id===id&&Number.isFinite(point.lon))))
    throw Error("本命星位不完整，易卦星盘未出");
  // The Rust object array is not display ordered. Keep every row and coordinate,
  // but project the seven classical planets in the reference table/text order.
  return {...chart,objects:[...chart.objects].sort((a:Data,b:Data)=>(SEVEN.indexOf(a.id)<0?99:SEVEN.indexOf(a.id))-(SEVEN.indexOf(b.id)<0?99:SEVEN.indexOf(b.id)))};
}
export function validateZhufangResult(raw:unknown):ZhufangRemote {
  if(!raw||typeof raw!=="object"||!("humanDesign" in raw)||!("spiritNames" in raw))throw Error("诸方计算结果不完整");
  const value=raw as Data,hd=value.humanDesign,sn=value.spiritNames;
  if(hd!==null){
    if(!hd||!Array.isArray(hd.personality)||!Array.isArray(hd.design)||hd.personality.length!==13||hd.design.length!==13
      ||!Array.isArray(hd.channels)||!Array.isArray(hd.defined)||!Array.isArray(hd.profile)||hd.profile.length!==2||!Array.isArray(hd.cross)||hd.cross.length!==4
      ||typeof hd.type!=="string"||typeof hd.authority!=="string"
      ||!Number.isFinite(hd.birthJd)||!Number.isFinite(hd.designJd)||typeof hd.trueNode!=="boolean"
      ||!Number.isInteger(hd.definition)||hd.definition<0||hd.definition>4
      ||hd.profile.some((n:unknown)=>!Number.isInteger(n)||Number(n)<1||Number(n)>6)||hd.cross.some((n:unknown)=>!gate(n))
      ||hd.defined.some((c:unknown)=>!CENTERS.includes(String(c)))
      ||hd.channels.some((c:Data)=>!c||!Array.isArray(c.gates)||c.gates.length!==2||c.gates.some((g:unknown)=>!gate(g))||!Array.isArray(c.centers)||c.centers.length!==2||c.centers.some((p:unknown)=>!CENTERS.includes(String(p))))
      ||hd.personality.some((p:Data,i:number)=>p?.id!==POINTS[i])||hd.design.some((p:Data,i:number)=>p?.id!==POINTS[i])
      ||[...hd.personality,...hd.design].some((p:Data)=>!p||typeof p.id!=="string"||!Number.isFinite(p.lon)||!CENTERS.includes(p.center)||!Number.isInteger(p.gate)||p.gate<1||p.gate>64||!Number.isInteger(p.line)||p.line<1||p.line>6))
      throw Error("人类图点位或图结构不完整");
  }
  if(sn!==null){
    if(!sn||!Array.isArray(sn.ibnEzra)||sn.ibnEzra.length!==5||!Array.isArray(sn.quadrantRows)||sn.quadrantRows.length!==4||!sn.eleventh?.letter
      ||!Number.isFinite(sn.asc)||![1,2,3].includes(sn.quadrant)
      ||sn.ibnEzra.some((p:Data)=>!p||typeof p.id!=="string"||p.lon!==null&&!Number.isFinite(p.lon)||p.letter!==null&&!letter(p.letter))
      ||[sn.eleventh,...sn.quadrantRows].some((p:Data)=>!p||!letter(p.letter)||!SEVEN.includes(p.almuten)||!Number.isFinite(p.score)||!Number.isFinite(p.lon)||!Number.isFinite(p.cusp))
      ||sn.quadrantRows.some((p:Data)=>!Number.isInteger(p.house)||p.house<1||p.house>12))
      throw Error("灵名字母或评分不完整");
  }
  return {humanDesign:hd,spiritNames:sn};
}
export async function loadZhufang(source:Data,settings:ZhufangSettings):Promise<ZhufangRemote>{
  const params={...artsCalculationParams(source),hdTrueNode:settings.hdTrueNode?1:0,spiritQuadrant:settings.spiritQuadrant};
  const raw=await invokeAstroPredictiveNative<unknown>("astro_predictive_native",{method:"zhufang",params});
  const result=validateZhufangResult(raw);
  if(result.humanDesign&&result.humanDesign.trueNode!==settings.hdTrueNode||result.spiritNames&&result.spiritNames.quadrant!==settings.spiritQuadrant)
    throw Error("诸方计算口径与请求不一致");
  return result;
}
