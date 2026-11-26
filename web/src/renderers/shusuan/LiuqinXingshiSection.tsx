import { Button as ShadcnButton } from "@/components/ui/button";
import {useState} from "react";
import {invokeChartRpc} from "../../platform/tauriBridge";
type Xingshi={input:{pillars:string[]};xianTianBase:number;houTianBase:number;total:number;
 upGua:string;downGua:string;dongYao:number;yaoGz:string;yaoZhi:string;
 missing?:string;tableNo?:number;ganRow?:string;xingshi?:string;xingshiZhi?:string;
 candidates?:{name:string;zhi:string}[];chengShuNote?:string;
 steps:{label:string;detail:string;value:string|number}[]};
type Reading={birthPillars:string[];xingshi:Xingshi;
 completeLiuqinAvailable:false};
type Envelope={ResultCode:number;Result:{school:string;operation:string;
 originalSource:string;completeLiuqinAvailable:false;value:Reading};
 completeShusuanReportAvailable:false};
function obj(v:unknown):Record<string,unknown>{
 return v!==null&&typeof v==="object"&&!Array.isArray(v)?v as Record<string,unknown>:{};
}
function checkedNative(resp:Envelope):Reading{
 const r=obj(resp),outer=obj(r.Result),value=obj(outer.value),reading=obj(value.xingshi);
 const candidate=reading.candidates,steps=reading.steps;
 if(r.ResultCode!==0||r.completeShusuanReportAvailable!==false
   ||outer.school!=="zhengchuan-liuqin"||outer.operation!=="xingshiFromBirth"
   ||outer.completeLiuqinAvailable!==false||outer.originalSource!=="zhengchuanLiuqinLocal.js"
   ||!Array.isArray(value.birthPillars)||value.birthPillars.length!==4
   ||!(value.birthPillars as unknown[]).every(x=>typeof x==="string"&&x.length===2)
   ||!Number.isInteger(reading.total)||!Number.isInteger(reading.dongYao)
   ||typeof reading.yaoGz!=="string"||!Array.isArray(steps)||steps.length<6
   ||!(steps as unknown[]).every(s=>typeof obj(s).label==="string"&&typeof obj(s).detail==="string")
   ||(typeof reading.missing!=="string"&&(!Array.isArray(candidate)||candidate.length<0))
   ||(typeof reading.xingshi==="string"&&(!Array.isArray(candidate)
       ||candidate.length!==1||obj(candidate[0]).name!==reading.xingshi))
   ||(Array.isArray(candidate)&&typeof reading.chengShuNote!=="string")){
    throw new Error("六亲妻姓数据不完整，不显示伪推算");
 }
 return outer.value as Reading;
}
export function LiuqinXingshiSection({params,dateStr,timeStr,gender,zone}:{
 params:Record<string,unknown>;dateStr:string;timeStr:string;gender:"male"|"female";zone:string;
}){
 const [reading,setReading]=useState<Reading|null>(null);
 const [error,setError]=useState("");
 const [busy,setBusy]=useState(false);
 const ready=/^\d{4}-\d{2}-\d{2}$/.test(dateStr)&&
   /^\d{2}:\d{2}(:\d{2})?$/.test(timeStr)&&
   /^[+-](?:0\d|1[0-4]):[0-5]\d$/.test(zone);
 const run=async()=>{
   setReading(null);setError("");
   if(!ready){setError("请填写有效生辰时间及 UTC 时区");return;}
   setBusy(true);
   const birth={date:dateStr,time:timeStr,zone,gender:gender==="female"?0:1,
     timeAlg:params.timeAlg??1,after23NewDay:params.after23NewDay??0,
     lateZiHourUseNextDay:params.lateZiHourUseNextDay??1,
     ...(params.lon!==undefined?{lon:params.lon}:{}),
     ...(params.lat!==undefined?{lat:params.lat}:{}),
     ...(params.gpsLon!==undefined?{gpsLon:params.gpsLon}:{}),
     ...(params.gpsLat!==undefined?{gpsLat:params.gpsLat}:{}),
     ...(params.southMonth!==undefined?{southMonth:params.southMonth}:{}),
     ...(params.dayunPrecision!==undefined?{dayunPrecision:params.dayunPrecision}:{})};
   try {
      const out=await invokeChartRpc<Envelope>("shusuan/zhengchuan-liuqin",{
        params:{operation:"xingshiFromBirth",birth}
      });
      setReading(checkedNative(out));
   }catch(e){setError(e instanceof Error?e.message:String(e));}finally{setBusy(false);}
 };
 const value=reading?.xingshi;
 return <section aria-label="六亲范围秘音妻姓原生" style={{padding:14,borderRadius:14,
  border:"1px solid var(--xq-separator,rgba(128,128,128,.25))"}}>
   <h3>范围秘音 · 断妻姓氏</h3>
   <p>连山卦、六爻纳甲、遁仪两盘与姓氏谱均按本地算法计算；未载阴支遁法和条文号，不会臆补。</p>
   <ShadcnButton unstyled type="button" disabled={!ready||busy} onClick={()=>{void run();}}>
      {busy?"原生计算中":"使用 Rust 原生推算妻姓秘音"}
   </ShadcnButton>
   {error&&<p role="alert">{error}</p>}
   {value&&<div aria-label="六亲妻姓推演结果">
     <p>四柱：{reading?.birthPillars.join("　")}；先天 {value.xianTianBase} · 后天 {value.houTianBase} · 合数 {value.total}</p>
     <p>连山卦：{value.upGua}上{value.downGua}下，动{value.dongYao}爻（{value.yaoGz}）</p>
     {value.missing?<p role="note">未载此格：{value.missing}</p>:
       <p>姓氏谱：{value.xingshi?"唯一候选 "+value.xingshi:
          "未得到唯一候选 "+(value.candidates||[]).map(c=>c.name+"（"+c.zhi+"）").join("、")}</p>}
     <ol>{value.steps.map((st,i)=><li key={i}>{st.label}：{st.detail}；{String(st.value)}</li>)}</ol>
     {value.chengShuNote&&<p role="note">{value.chengShuNote}</p>}
     <p style={{fontSize:12}}>传统术数的姓氏谱候选不构成对真实人物身份、姓氏或婚姻的可靠预测。</p>
   </div>}
 </section>;
}
