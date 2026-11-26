/** Two independent native Swiss natal recalculations for relationship work.
 * Never synthesize the partner from natal longitudes or fixed sample positions. */
import React,{useEffect,useMemo,useState} from "react";
import type {UserProfile} from "../../profile/profileManager";
import {calculateChartNative} from "../../platform/tauriBridge";
import {invokeAstroPredictiveNative} from "../../direction/astroPredictiveNativeRpc";
import {SynastryBoardContent} from "../../renderers/SynastryBoard";
import {useRelativeWorkbenchSettings} from "../../renderers/relative/RelativeSettingsSidebar";
import {partnerFromChartParams,relativeComparisonOptions,relativeScoreParams} from "../../platform/relative/relativeMobile";
type Point={id:string;lon:number;sign?:string};
const KNOWN=new Set(["Sun","Moon","Mercury","Venus","Mars","Jupiter",
 "Saturn","Uranus","Neptune","Pluto","Asc","MC","North Node","South Node","Chiron"]);
export function extractNativePartnerPoints(data:any):Point[]{
 const chart=data?.result?.chart??data?.Result?.chart??data?.chart;
 const points=chart?.objects;
 if(!Array.isArray(points))return [];
 return points.filter((p:any)=>p&&KNOWN.has(p.id)&&
  typeof p.lon==="number"&&Number.isFinite(p.lon))
  .map((p:any)=>({id:p.id,lon:p.lon,sign:p.sign}));
}
function validProfile(profile:UserProfile){
 return /^-?\d{4}-\d{2}-\d{2}$/.test(profile.date||"")
  && /^\d{2}:\d{2}(?::\d{2})?$/.test(profile.time||"")
  && /^[-+]\d{2}:\d{2}$/.test(profile.zone||"")
  && (profile.gender==="male"||profile.gender==="female")
  && Number.isFinite(profile.latitude)&&Math.abs(profile.latitude)<=90
  && Number.isFinite(profile.longitude)&&Math.abs(profile.longitude)<=180
  && Boolean(partnerFromChartParams(profile));
}
export function AstroOriginalSynastryNative({partnerA,partnerB,baseParams}:{
 partnerA:UserProfile;partnerB:UserProfile;baseParams?:Record<string,any>;
}){
 const [natalState,setNatalState]=useState<{key:string;a?:Point[];b?:Point[];error?:string}|null>(null);
 const [scoreState,setScoreState]=useState<{key:string;data?:{score:number;aspects:any[];
   highlights:any[];challenges:any[];raw?:any};error?:string}|null>(null);
 const valid=partnerA.id!==partnerB.id&&validProfile(partnerA)&&validProfile(partnerB);
 // Profile and settings values, not object identities, identify each request.
 const settingsKey=JSON.stringify(baseParams||{});
 const advanced=useMemo(()=>{
  const base=JSON.parse(settingsKey);
  const merged={...(base.options||{}),...base};
  return {hsys:1,zodiacal:0,...relativeComparisonOptions(base),
   orbs:merged.orbs,orbScale:merged.orbScale,tradition:merged.tradition};
 },[settingsKey]);
 const profileFields=(p:UserProfile)=>({id:p.id,name:p.name,gender:p.gender,date:p.date,time:p.time,
  zone:p.zone,latitude:p.latitude,longitude:p.longitude,cityName:p.cityName});
 const baseKey=JSON.stringify([profileFields(partnerA),profileFields(partnerB),settingsKey]);
 const params=useMemo(()=>({
  ...baseParams,...advanced,options:baseParams?.options,
  name:partnerA.name,gender:partnerA.gender,date:partnerA.date,time:partnerA.time,zone:partnerA.zone,
  ad:String(partnerA.date||"").startsWith("-")?-1:1,birth:`${partnerA.date} ${partnerA.time}`,
  latitude:partnerA.latitude,longitude:partnerA.longitude,lat:partnerA.latitude,lon:partnerA.longitude,
  cityName:partnerA.cityName,
  secondName:partnerB.name,secondGender:partnerB.gender,secondDate:partnerB.date,secondTime:partnerB.time,
  secondZone:partnerB.zone,secondAd:String(partnerB.date||"").startsWith("-")?-1:1,
  secondBirth:`${partnerB.date} ${partnerB.time}`,secondLatitude:partnerB.latitude,
  secondLongitude:partnerB.longitude,secondLat:partnerB.latitude,secondLon:partnerB.longitude,
  secondCityName:partnerB.cityName,
 }),[baseKey]);
 // A live pair change keeps this workbench's shared chart settings.
 const relativeSettings=useRelativeWorkbenchSettings({params},{preserveOnPairChange:true});
 const natalOptions={hsys:1,zodiacal:0,...relativeComparisonOptions(relativeSettings.params)};
 const requestKey=JSON.stringify([profileFields(partnerA),profileFields(partnerB),natalOptions,relativeSettings.generation]);
 const scoreKey=JSON.stringify([requestKey,relativeComparisonOptions(relativeSettings.params)]);
 // Never combine old natal positions with a newly selected profile, even for
 // the render before the previous effect's cancellation runs.
 const current=valid&&!relativeSettings.error&&natalState?.key===requestKey?natalState:null;
 const data=current?.a&&current.b?current:null;
 const error=relativeSettings.error||current?.error||"";
 const realScore=data&&!relativeSettings.error&&scoreState?.key===scoreKey?scoreState.data:null;
 const scoreError=data&&!relativeSettings.error&&scoreState?.key===scoreKey?scoreState.error||"":"";
 useEffect(()=>{
  let cancelled=false;
  if(!valid||relativeSettings.error)return()=>{cancelled=true};
  setNatalState({key:requestKey});
  const recalc=async(profile:UserProfile)=>{
   const natal=await calculateChartNative<any>({kind:"astrology",name:profile.name,
    fullAstrology:true,chartDefaults:"relative",
    params:{...natalOptions,date:profile.date,time:profile.time,zone:profile.zone,
     gender:profile.gender,
     birth:`${profile.date} ${profile.time}`,
     latitude:profile.latitude,longitude:profile.longitude,
     lat:profile.latitude,lon:profile.longitude}});
   const points=extractNativePartnerPoints(natal);
   if(!points.some(p=>p.id==="Sun")||!points.some(p=>p.id==="Moon"))
    throw Error(`${profile.name} 的真实原生星盘缺少日月，拒绝展示模拟合盘`);
   return points;
  };
  Promise.all([recalc(partnerA),recalc(partnerB)])
   .then(([a,b])=>{if(!cancelled)setNatalState({key:requestKey,a,b})})
   .catch(e=>{if(!cancelled)setNatalState({key:requestKey,error:e instanceof Error?e.message:String(e)})});
  return()=>{cancelled=true};
 },[requestKey,valid,relativeSettings.error]);
 // Original ChartComp is reconstructed from independently recalculated
 // real natal charts. No fallback to a fixed sample or synthetic aspects.
 useEffect(()=>{
  let cancelled=false;
  if(!data||!valid||relativeSettings.error)return()=>{cancelled=true};
  const pair={a:partnerFromChartParams(partnerA)!,b:partnerFromChartParams(partnerB)!};
  invokeAstroPredictiveNative<{score:number;aspects:any[];highlights:any[];
   challenges:any[];raw?:any}>("astro_predictive_native",{
   method:"relative_score_auto",params:relativeScoreParams(pair,relativeSettings.params)
  }).then(r=>{if(!cancelled)setScoreState({key:scoreKey,data:r})})
   .catch(e=>{if(!cancelled)setScoreState({key:scoreKey,error:String(e)})});
  return()=>{cancelled=true};
 },[data,valid,scoreKey,relativeSettings.error]);
 return <section aria-label="真实双人原生合盘">
  {!valid&&<p role="status">请选择两个不同且出生日期、时间、时区、经纬度及性别均完整的真实档案。</p>}
  {valid&&<div>
    {data&&<p role="status">双方星体分别由原生瑞士星历计算：{partnerA.name}、{partnerB.name}；未使用固定黄经偏移。</p>}
    <SynastryBoardContent chart={{name:partnerA.name,params,result:{inner:{positions:data?.a||[]},outer:{positions:data?.b||[]}}}}
      relativeSettings={relativeSettings} natalPending={data?null:{error}}/>
    {realScore&&<section aria-label="双人关系量化评分">
      <p role="status">双人量化分：<strong>{realScore.score.toFixed(1)} / 100</strong>。
       来自两张独立瑞士星历本命盘、双向精确相位及真实对象权重；
       评分相位 {realScore.aspects.length} 条，支持映点／中点详细核对。</p>
      <details><summary>相位权重明细</summary>
       <table aria-label="真实双人合盘相位权重"><thead>
        <tr><th>相位来源</th><th>相位</th><th>容许度</th><th>贡献</th></tr></thead><tbody>
        {realScore.aspects.map((x:any,i:number)=><tr key={i}>
         <td>{x.a} → {x.b}</td><td>{x.aspect}°</td>
         <td>{Number(x.orb).toFixed(4)}°</td>
         <td>{Number(x.impact).toFixed(4)}</td>
        </tr>)}
       </tbody></table>
      </details>
    </section>}
    {scoreError&&<p role="alert">自动关系评分未通过：{scoreError}；不会使用模拟评分。</p>}
   </div>}
 </section>;
}
