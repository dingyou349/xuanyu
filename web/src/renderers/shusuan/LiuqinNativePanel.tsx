import { Input as ShadcnInput } from "@/components/ui/input";
import { Button as ShadcnButton } from "@/components/ui/button";
import {useState} from "react";
import {invokeChartRpc} from "../../platform/tauriBridge";
import {LiuqinXingshiSection} from "./LiuqinXingshiSection";
type ChartProps={params?:unknown;result?:unknown};
type Dun={palaceGz:string;xunShou:string;k:number;ganUsed:string;p0:number;p:number;dunGan:string;hitGz:string;zhi:string;shengxiao:string;ganNote:string};
type Item={gong:string;gz:string;dun:Dun};
type SourceResult={birthPillars:string[];lunarMonth:number;isLeapMonth:boolean;
 shengxiao:{mingGong:string;mingGz:string;gongs:{ming:string;spouse:string;parent:string};
 items:{spouse:Item;parent:Item};steps:{label:string;detail:string;value:string}[]}};
type RpcEnvelope={ResultCode:number;Result:{school:string;operation:string;
 value:SourceResult;completeLiuqinAvailable:false;originalSource:string};
 completeShusuanReportAvailable:false};
function obj(x:unknown):Record<string,unknown>{return x!==null&&typeof x==="object"&&!Array.isArray(x)?x as Record<string,unknown>:{};}
function originalNative(r:RpcEnvelope):SourceResult{
 const root=obj(r),out=obj(root.Result),val=obj(out.value),reading=obj(val.shengxiao);
 const items=obj(reading.items),spouse=obj(items.spouse),parent=obj(items.parent);
 const pillars=val.birthPillars;
 const dunOk=(d:unknown)=>{const x=obj(d);return typeof x.shengxiao==="string"&&x.shengxiao.length>0
   &&typeof x.hitGz==="string"&&typeof x.xunShou==="string"
   &&Number.isInteger(x.p0)&&Number.isInteger(x.p);};
 if(root.ResultCode!==0||root.completeShusuanReportAvailable!==false
   ||out.completeLiuqinAvailable!==false||out.school!=="zhengchuan-liuqin"
   ||out.operation!=="shengxiaoFromBirth"||out.originalSource!=="zhengchuanLiuqinLocal.js"
   ||!Array.isArray(pillars)||pillars.length!==4||!pillars.every(x=>typeof x==="string"&&x.length===2)
   ||!Number.isInteger(val.lunarMonth)||Number(val.lunarMonth)<1||Number(val.lunarMonth)>12
   ||typeof reading.mingGong!=="string"||!Array.isArray(reading.steps)
   ||reading.steps.length!==4||!dunOk(spouse.dun)||!dunOk(parent.dun)){
  throw new Error("六亲原生返回结构不完整，不能用伪结果冒充");
 }
 return out.value as SourceResult;
}
function message(e:unknown){return e instanceof Error?e.message:String(e);}
export function LiuqinNativePanel({chart,dateStr,timeStr,gender}:{
 chart:ChartProps;dateStr:string;timeStr:string;gender:"male"|"female";
}){
 const params=obj(chart.params);
 const [zone,setZone]=useState(String(params.zone||"+08:00"));
 const [reading,setReading]=useState<SourceResult|null>(null);
 const [error,setError]=useState("");
 const [busy,setBusy]=useState(false);
 const valid=/^\d{4}-\d{2}-\d{2}$/.test(dateStr)
   &&/^\d{2}:\d{2}(:\d{2})?$/.test(timeStr)
   &&/^[+-](?:0\d|1[0-4]):[0-5]\d$/.test(zone);
 const run=async()=>{
  setReading(null);setError("");
  if(!valid){setError("请填写有效出生日期、时间与 UTC 时区");return;}
  const birth={date:dateStr,time:timeStr,zone,gender:gender==="female"?0:1,
   timeAlg:params.timeAlg??1,
   after23NewDay:params.after23NewDay??0,
   lateZiHourUseNextDay:params.lateZiHourUseNextDay??1,
   ...(params.lon!==undefined?{lon:params.lon}:{}),
   ...(params.lat!==undefined?{lat:params.lat}:{}),
   ...(params.gpsLon!==undefined?{gpsLon:params.gpsLon}:{}),
   ...(params.gpsLat!==undefined?{gpsLat:params.gpsLat}:{}),
   ...(params.southMonth!==undefined?{southMonth:params.southMonth}:{}),
   ...(params.dayunPrecision!==undefined?{dayunPrecision:params.dayunPrecision}:{})};
  setBusy(true);
  try{
   const result=await invokeChartRpc<RpcEnvelope>("shusuan/zhengchuan-liuqin",{
     params:{operation:"shengxiaoFromBirth",birth}
   });
   setReading(originalNative(result));
  }catch(e){setError(message(e));}finally{setBusy(false);}
 };
 return <main className="horosa-kinastro-board" aria-label="六亲正传原生旬遁" style={{padding:16,display:"grid",gap:12,alignContent:"start"}}>
  <section style={{padding:14,borderRadius:14,border:"1px solid var(--xq-separator,rgba(128,128,128,.25))"}}>
   <h2>神数正传 · 六亲生肖旬遁</h2>
   <p>按五虎遁十二宫、命宫、夫妻宫、父母宫及九宫旬遁计算；下方另可原生推算范围秘音妻姓。</p>
   <label>出生 UTC 时区 <ShadcnInput unstyled aria-label="六亲出生时区" value={zone} onChange={e=>{setZone(e.target.value);setReading(null);}}/></label>
   <p>出生：{dateStr} {timeStr}，{gender==="female"?"女":"男"}；四柱和农历月从 Rust 原生八字重新计算。</p>
   <ShadcnButton unstyled type="button" disabled={!valid||busy} onClick={()=>{void run();}}>
     {busy?"原生计算中":"使用 Rust 原生计算六亲生肖"}
   </ShadcnButton>
  </section>
  {error&&<p role="alert">{error}</p>}
  {reading&&<section aria-label="六亲生肖盘"
    style={{padding:14,borderRadius:14,border:"1px solid var(--xq-separator,rgba(128,128,128,.25))"}}>
    <h3>本命生肖旬遁</h3>
    <p>四柱：{reading.birthPillars.join("　")}；农历第 {reading.lunarMonth} 月{reading.isLeapMonth?"（闰月）":""}</p>
    <p>命宫：{reading.shengxiao.mingGong}（{reading.shengxiao.mingGz}）</p>
    {(["spouse","parent"] as const).map(k=>{
      const item=reading.shengxiao.items[k];
      return <div key={k} aria-label={k==="spouse"?"六亲夫妻旬遁":"六亲父母旬遁"}>
       <h4>{k==="spouse"?"夫妻":"父母"}生肖：{item.dun.shengxiao}</h4>
       <p>宫位 {item.gong}（{item.gz}）· 旬首 {item.dun.xunShou} ·
          九宫 {item.dun.p0}→{item.dun.p} · 遁干 {item.dun.dunGan} · 归干支 {item.dun.hitGz}</p>
      </div>;
    })}
    <ol>{reading.shengxiao.steps.map((st,i)=><li key={i}>{st.label}：{st.detail}；{st.value}</li>)}</ol>
    <p style={{fontSize:12}}>这是传统术数规则复刻，不是对现实亲属属相的科学验证。范围秘音妻姓、六亲其他流派仍待对齐。</p>
  </section>}
  <LiuqinXingshiSection key={zone} params={params} dateStr={dateStr} timeStr={timeStr} gender={gender} zone={zone}/>
 </main>;
}
