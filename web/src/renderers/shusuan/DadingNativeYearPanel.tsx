import { Input as ShadcnInput } from "@/components/ui/input";
import { Button as ShadcnButton } from "@/components/ui/button";
import {useEffect,useState} from "react";
import {registerShuSuanSchoolModel} from "./snapshotModels";
import {dadingModelFromNative} from "../../ai/original/shusuan/adapters-b";
import {invokeChartRpc} from "../../platform/tauriBridge";

type ChartProps={params?:unknown;result?:unknown};
type SourceYear={year?:number;age?:number;dayun?:string;xiaoyun?:string;
  suijun?:string;beforeQiYun?:boolean};
type SourceStep={label:string;detail:string;value:number};
type NativeYear={derived:SourceYear;birthPillars:string[];
  yearChain?:{items:unknown[];sum:number;r45:number;tripled:number;
    r12:number;exhausted:boolean;steps:SourceStep[]}|null;
  fullZhengchuanAvailable:false};
type NativeResult={ResultCode:number;Result:{school:string;operation:string;
  value:NativeYear;fullZhengchuanAvailable:false};
  completeShusuanReportAvailable:false};
const paneStyle={padding:16,borderRadius:14,
 border:"1px solid var(--xq-separator,rgba(128,128,128,.22))",
 background:"var(--xq-secondary-system-background,rgba(80,80,110,.08))"} as const;
function obj(x:unknown):Record<string,unknown>{
 return x!==null&&typeof x==="object"&&!Array.isArray(x)?x as Record<string,unknown>:{};
}
const gz=/^[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]$/u;
function fullNative(envelope:NativeResult):NativeYear{
 const out=obj(envelope),result=obj(out.Result),value=obj(result.value);
 const derived=obj(value.derived),chain=value.yearChain;
 if(out.ResultCode!==0||out.completeShusuanReportAvailable!==false||
   result.school!=="zhengchuan-dading"||result.operation!=="yearFromBirth"||
   result.fullZhengchuanAvailable!==false||value.fullZhengchuanAvailable!==false||
   !Array.isArray(value.birthPillars)||(value.birthPillars as unknown[]).length!==4||
   !(value.birthPillars as unknown[]).every(v=>typeof v==="string"&&gz.test(v))||
   (chain!==null&&(typeof chain!=="object"||!Array.isArray(obj(chain).steps)||
      !Array.isArray(obj(chain).items)||(obj(chain).items as unknown[]).length!==7))||
   (chain!==null&&!Number.isInteger(derived.age))||
   (derived.beforeQiYun!==undefined&&typeof derived.beforeQiYun!=="boolean")){
    throw new Error("大定原生结果结构不完整，拒绝显示伪命盘");
 }
 return result.value as NativeYear;
}
function explanation(err:unknown){return err instanceof Error?err.message:String(err||"原生运程计算失败");}
export function DadingNativeYearPanel({chart,dateStr,timeStr,gender}:{
 chart:ChartProps;dateStr:string;timeStr:string;gender:"male"|"female";
}){
 const p=obj(chart.params);
 const [zone,setZone]=useState(String(p.zone||"+08:00"));
 const [year,setYear]=useState(String(new Date().getFullYear()));
 const [busy,setBusy]=useState(false),[error,setError]=useState("");
 const [native,setNative]=useState<NativeYear|null>(null);
 // 正传汇总登记（task-25，只搬形状）：NativeYear{derived,birthPillars,yearChain} → 原版包装模型。
 useEffect(() => {
   const model = dadingModelFromNative(native as unknown as Record<string, any>);
   registerShuSuanSchoolModel("dading", model);
   return () => registerShuSuanSchoolModel("dading", null);
 }, [native]);
 const ready=/^\d{4}-\d{2}-\d{2}$/.test(dateStr)&&
  /^\d{2}:\d{2}(:\d{2})?$/.test(timeStr)&&
  /^[+-](0\d|1[0-4]):[0-5]\d$/.test(zone)&&
  /^\d{1,4}$/.test(year)&&Number(year)>=1&&Number(year)<=9999;
 const calculate=async()=>{
   setError("");setNative(null);
   if(!ready){setError("需填写真实出生日期、时间、UTC 时区与公历目标流年");return;}
   const birth={date:dateStr,time:timeStr,zone,gender:gender==="female"?0:1,
     timeAlg:p.timeAlg??1,after23NewDay:p.after23NewDay??0,
     lateZiHourUseNextDay:p.lateZiHourUseNextDay??1,
     ...(p.lon!==undefined?{lon:p.lon}:{}),
     ...(p.lat!==undefined?{lat:p.lat}:{}),
     ...(p.gpsLon!==undefined?{gpsLon:p.gpsLon}:{}),
     ...(p.gpsLat!==undefined?{gpsLat:p.gpsLat}:{}),
     ...(p.southMonth!==undefined?{southMonth:p.southMonth}:{}),
     ...(p.dayunPrecision!==undefined?{dayunPrecision:p.dayunPrecision}:{})};
   setBusy(true);
   try {
     const resp=await invokeChartRpc<NativeResult>("shusuan/zhengchuan-dading",{
       params:{operation:"yearFromBirth",birth,targetYear:Number(year)}
     });
     setNative(fullNative(resp));
   }catch(e){setError(explanation(e));}finally{setBusy(false);}
 };
 const d=native?.derived, chain=native?.yearChain;
 return <main className="horosa-kinastro-board" aria-label="大定神数原生流年"
   style={{padding:16,display:"grid",alignContent:"start",gap:14}}>
   <div style={paneStyle}>
     <h2 style={{marginTop:0}}>神数正传 · 大定本地流年</h2>
     <p>真实八字自动推导虚岁、大运、小运与岁君；使用七位策数，不采用固定命盘。</p>
     <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(145px,1fr))",gap:10}}>
       <label>出生 UTC 时区
         <ShadcnInput unstyled aria-label="大定出生 UTC 时区" value={zone}
           onChange={e=>{setZone(e.target.value);setNative(null);}} />
       </label>
       <label>所推公历流年
         <ShadcnInput unstyled aria-label="大定目标流年" type="number" min={1} max={9999}
           value={year} onChange={e=>{setYear(e.target.value);setNative(null);}}/>
       </label>
     </div>
     <ShadcnButton unstyled type="button" disabled={busy||!ready} onClick={()=>{void calculate();}}
       style={{marginTop:12}}>{busy?"原生计算中":"使用 Rust 原生推算大定流年"}</ShadcnButton>
     <p style={{fontSize:12}}>出生时间 {dateStr} {timeStr}，性别{gender==="female"?"女":"男"}；原有八字时间算法选项继续传入 Rust。</p>
   </div>
   {error&&<p role="alert" style={{color:"var(--xq-system-red)"}}>{error}</p>}
   {native&&<section aria-label="大定年度推导" style={paneStyle}>
      <h3>生辰与所推流年</h3>
      <p>四柱：{native.birthPillars.join("　")}</p>
      {d&&Number.isInteger(d.age)?<>
        <p>流年：{d.year}；虚岁 {d.age}；小运 {d.xiaoyun}；岁君 {d.suijun}</p>
        <p>大运：{d.dayun||"尚未起运（按生月柱回落）"}</p>
      </>:<p>所推年份未命中本机小运/大运时间表，不生成七位策数。</p>}
      {chain&&<div aria-label="大定七位策数步骤">
       <p>七位策积 {chain.sum}；45 余 {chain.r45}；12 余 {chain.r12}；尽期标记 {chain.exhausted?"是":"否"}</p>
       <ol>{chain.steps.map((x,i)=><li key={i}>{x.label}：{x.detail} = {x.value}</li>)}</ol>
      </div>}
      <p style={{fontSize:12}}>本模块仅复刻传统数算规则，并非可用于判断寿命的医学模型。神数正传其他流派仍在对齐。</p>
   </section>}
 </main>;
}
