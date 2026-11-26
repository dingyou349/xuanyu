import { Table as SharedTable } from "@/components/ui/table";
import { TechniqueSkeleton } from "../components/workbench/TechniqueSkeleton";
import { Checkbox } from "@/components/ui/checkbox";
import { Button as ShadcnButton } from "@/components/ui/button";
import React,{useEffect,useMemo,useRef,useState} from "react";
import {ResponsiveWorkbench} from "../components/workbench/ResponsiveWorkbench";
import {useCompactViewport} from "../pages/home/useCompactViewport";
import {invokeAstroPredictiveNative} from "./astroPredictiveNativeRpc";
import {loadDirectionCalculation} from './directionCalculationCache';
import {effectivePdAspectSide} from './pdAspectSide';
import {pdPointOptionParams,supportsPdPointOptions} from './pdPointOptions';
import {effectivePdTradConverse} from './pdTradConverse';
import {effectivePdAspectLatitude} from './pdAspectLatitude';
import {buildVerifiedAstroRadix} from "../renderers/astroOriginalRadixParams";
import {AstroOriginalPrimaryEvent3DSphere} from "./AstroOriginalPrimaryEvent3DSphere";
import type {PrimaryCircleType} from "./astroPrimarySphereGeometry";
import {AstroPrimaryEventTimeline,originalPrimaryBirthMs,originalPrimaryRowAge}
 from "./AstroPrimaryEventTimeline";
import {formatPdRawRow,parsePromittor,parseSignificator,type PdEventRow,type PdQueryParams} from "./primaryDirectionEngine";
import {civilInputMomentWallMs} from "../platform/calendar/civilCalendar";
import {primaryEventPdOptions,primaryNatalKey,PRIMARY_EVENT_CHANGED,
 clearPrimaryEvent,readPrimaryEvent,writePrimaryEvent} from "./primaryEventSelection";
import {originalPrimaryAxisYears,readOriginalPrimaryAxisOverride} from
 "./astroPrimaryTimelineLayout";
import {readOriginalPdSettings} from "./pdOriginalSettings";
import {readPdSession,writePdSession} from "./pdSettingsSession";
import {parsePdCustomTerms,readSavedPdCustomTerms} from "./pdOriginalCustomTerms";
import {PrimaryDateChartPanel} from "./AstroPrimaryDateChartPanel";
import {PD_SIGNIFICATOR_OPTIONS,PD_PROMISSOR_TYPE_OPTIONS} from "./directionConstants";
import {pdExtensionOptionInertReason} from "./pdExtensionOptions";

/** `labelTurn` is present when the reference uses the southern-hemisphere reading. */
interface SkyPoint {lon:number;lat:number;ra:number;decl:number;raZ:number;declZ:number;kind:string;}
interface SkyFrame {armc:number;phi:number;eps:number;epsMean:number;jd:number;
 pdMethod:string;pdType:number;pdTimeKey:string;}
interface SkyRow {i:number;arc:number;prom:string;sig:string;cat:string;date:string;}
interface SkyResult {frame:SkyFrame;points:Record<string,SkyPoint>;
 circles:Record<string,{type:string;points?:Array<Array<{ra:number;decl:number}>>}>;rows:SkyRow[];labelTurn?:number;}
interface Props{chartParams?:any;chart?:any;}
const CN:Record<string,string>={Sun:"太阳",Moon:"月亮",Mercury:"水星",Venus:"金星",Mars:"火星",
 Jupiter:"木星",Saturn:"土星",Uranus:"天王",Neptune:"海王",Pluto:"冥王",
 Asc:"升点",MC:"天顶",Desc:"降点",IC:"天底",Vertex:"宿命点","North Node":"北交",
 "South Node":"南交","Pars Fortuna":"福点"};
const GLYPH:Record<string,string>={Sun:"\u2609",Moon:"\u263d",Mercury:"\u263f",Venus:"\u2640",
 Mars:"\u2642",Jupiter:"\u2643",Saturn:"\u2644",Uranus:"\u2645",Neptune:"\u2646",Pluto:"\u2647",
 Asc:"AC",MC:"MC",Desc:"DC",IC:"IC",Vertex:"Vx"};
const CIRCLE_CN:Record<string,string>={"horizon-east":"地平东","meridian":"子午圈",
 "prime-vertical":"卯酉圈","hour-circle":"时圈","position-circle":"位置圈",
 "ecliptic-meridian":"黄道经圈","sampled":"半弧位置圈"};
const radians=(degree:number)=>degree*Math.PI/180;
const num=(value:any,digits=3)=>Number.isFinite(value)?(value as number).toFixed(digits):"\u2014";
const signed=(degree:number)=>{const x=((degree+180)%360+360)%360;return x-180;};
/** `N_<体>_<相位>` / `S_...` / `D_...`：前缀 S=本体+asp，D=本体-asp，N 为隔离点（0 或 180）。 */
function splitPointId(id:string){
 const m=/^([NSD])_(.+)_([-\d.]+)$/.exec(id);
 return m?{prefix:m[1],body:m[2],asp:Number(m[3])}:{prefix:"N",body:id,asp:0};
}
function useSky({chart,chartParams,axisYearsOverride,settingsRevision=0}:{chart?:any;chartParams?:any;
 axisYearsOverride?:number|null;settingsRevision?:number}){
 const {params,hasBirth}=useMemo(()=>buildVerifiedAstroRadix(chart,chartParams),
  [chart,chartParams]);
 /**
  * 主限配置必须与「主限法」表同源：原版 `AstroPrimaryDirectionChart.js:1050` / `AstroPDSphere`
  * 都把用户选的 `pdProjection/pdFrame/pdTimeKey/pdtype/...` 一起上送；此前这两个面板只送
  * 本命参数，后端只能落默认值 —— 用户在别处选的 PD 方法在这两页静默失效。
  * 这里读同一份「随盘保存的 PD 设置」（`readOriginalPdSettings`，与主限法表同函数）。
  */
 const pd=useMemo(()=>readOriginalPdSettings(chart,chartParams),[chart,chartParams,settingsRevision]);
 const prepared=useMemo(()=>{
  const session=readPdSession(params);
  const source={...(chartParams?.options||{}),...(chartParams||{}),
   ...(chart?.result?.params?.options||{}),...(chart?.result?.params||{}),
   ...(chart?.params?.options||{}),...(chart?.params||{}),...session};
  const q:PdQueryParams={
   ...params,
   date:params.date,time:params.time,zone:params.zone,
   lat:params.lat,lon:params.lon,
   pdMethod:pd.pdMethod,pdProjection:pd.pdProjection,pdGeometry:pd.pdGeometry,pdFrame:pd.pdFrame,
   pdAspectSide:effectivePdAspectSide(pd.pdAspectSide,pd.pdtype,pd.pdFramework,pd.pdProjection,pd.pdFrame),
   pdTradConverse:effectivePdTradConverse(pd.pdTradConverse,pd.pdtype,pd.pdFramework,pd.pdProjection,pd.pdFrame),
   pdPromAspectLat:effectivePdAspectLatitude(pd.pdPromAspectLat,pd.pdtype,pd.pdFramework,pd.pdProjection),
   ...pdPointOptionParams(pd.pdPointOptions,supportsPdPointOptions(pd.pdtype,pd.pdFramework,pd.pdProjection,pd.pdFrame)),
   pdFramework:pd.pdFramework,pdTimeKey:pd.pdTimeKey,pdYearDays:pd.pdYearDays,
   pdSolarArcRegressive:pd.pdSolarArcRegressive?1:0,
   ...(pd.pdTimeKey==="User"&&pd.pdTimeKeyCustom!=null?{pdTimeKeyCustom:pd.pdTimeKeyCustom}:{}),
   pdtype:pd.pdtype,pdDirect:pd.pdDirect?1:0,pdConverse:pd.pdConverse?1:0,
   pdAntiscia:pd.pdAntiscia?1:0,pdTerms:pd.pdTerms?1:0,
   pdParallel:pd.pdParallel?1:0,pdRaptParallel:pd.pdRaptParallel?1:0,
   pdYears:axisYearsOverride??pd.pdYears,pdSignificators:pd.pdSignificators,
   pdPromissorTypes:pd.pdPromissorTypes,termsVariant:pd.termsVariant,
  };
  if(Array.isArray(source.pdaspects))(q as PdQueryParams&{pdaspects:number[]}).pdaspects=source.pdaspects;
  try{
   if((pd.pdTerms||pd.pdFramework==="bounds"||pd.pdtype===2||pd.pdtype===3)&&pd.termsVariant===4){
    const raw=session.customTermsDay!==undefined?
     JSON.stringify({day:session.customTermsDay,night:session.customTermsNight??null}):
     readSavedPdCustomTerms(chart,chartParams);
    const custom=parsePdCustomTerms(raw);
    q.customTermsDay=custom.day;q.customTermsNight=custom.night;
   }
   return {query:q,error:""};
  }catch(e){return {query:null,error:String(e instanceof Error?e.message:e)};}
 },[params,pd,axisYearsOverride,chart,chartParams]);
 const {query}=prepared;
 const sourceId=chart?.calculationId;
 const [sky,setSky]=useState<SkyResult|null>(null),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 useEffect(()=>{
  let cancelled=false;setSky(null);setError(prepared.error);
  if(!hasBirth||!query){setBusy(false);return()=>{cancelled=true};}
  setBusy(true);
  const request={method:"pd_sky_geometry",params:query};
  loadDirectionCalculation(sourceId,'predictive:pd_sky_geometry',request,async()=>{
   const data=await invokeAstroPredictiveNative<SkyResult>("astro_predictive_native",request);
   if(!data?.frame||!data?.points||!data?.circles||!Array.isArray(data.rows)){
    throw Error("主限天球原生响应缺少帧、点池、圈或事件表");
   }
   return data;
  }).then(data=>{
   if(!cancelled)setSky(data);
  })
   .catch(e=>{if(!cancelled)setError(String(e instanceof Error?e.message:e));})
   .finally(()=>{if(!cancelled)setBusy(false);});
  return()=>{cancelled=true};
 },[sourceId,query,prepared.error,hasBirth]);
 return {sky,error,busy,hasBirth,query,natalParams:params};
}
function ErrorState({error,busy,hasBirth,onRetry}:{error:string;busy:boolean;hasBirth:boolean;onRetry:()=>void}){
 return <>
  {!hasBirth&&<p role="status">缺少本命真实出生数据，不能产生主限天球几何。</p>}
  {busy&&<TechniqueSkeleton layout="sky" scope="stage" label="主限天球" action="计算" />}
  {error&&<div role="alert"><p>{error}</p><ShadcnButton unstyled type="button" aria-label="重试天球计算"
   disabled={busy} onClick={onRetry}>重试</ShadcnButton></div>}
 </>;
}
function FrameInfo({sky}:{sky:SkyResult}){
 const f=sky.frame;
 return <p aria-label="主限天球参考坐标">真 RAMC {num(f.armc,4)}° ·
  平黄赤交角 {num(f.epsMean,5)}° · 真黄赤交角 {num(f.eps,5)}° ·
  地理纬度 {num(f.phi,4)}° · 儒略日 {num(f.jd,5)}</p>;
}
/** 点表：`points` 是对象表（99 项），按 id 逐点展示七个真实字段。 */
function PointTable({sky}:{sky:SkyResult}){
 const rows=Object.entries(sky.points);
 return <SharedTable density="compact" containerProps={{"style":{overflow:"auto",maxHeight:400}}} aria-label="主限天球原生恒星几何">
   <thead><tr><th>星体或相位点</th><th>黄经</th><th>黄纬</th>
    <th>赤经 RA</th><th>赤纬 Dec</th><th>RA 黄纬0</th><th>Dec 黄纬0</th></tr></thead>
   <tbody>{rows.map(([id,p])=><tr key={id}>
    <th>{parsePromittor(id).text}</th><td>{num(p.lon,3)}°</td><td>{num(p.lat,3)}°</td>
    <td>{num(p.ra,3)}°</td><td>{num(p.decl,3)}°</td>
    <td>{num(p.raZ,3)}°</td><td>{num(p.declZ,3)}°</td>
   </tr>)}</tbody>
  </SharedTable>
 ;
}
/** 圈表：`circles` 记录每个应星落在哪个天球大圈上（15 项）。 */
function CircleTable({sky}:{sky:SkyResult}){
 const rows=Object.entries(sky.circles);
 if(rows.length===0)return null;
 return <SharedTable density="compact" containerProps={{"style":{overflow:"auto",maxHeight:240}}} aria-label="主限天球圈归属">
   <thead><tr><th>应星</th><th>天球圈</th></tr></thead>
   <tbody>{rows.map(([id,c])=><tr key={id}>
    <th>{parseSignificator(id).glyph}</th><td>{CIRCLE_CN[c?.type]||"—"}</td>
   </tr>)}</tbody>
  </SharedTable>
 ;
}
/** 天球接口原样返回的事件表；本面板不重排不重算。 */
function PrimaryDirectionTable({sky}:{sky:SkyResult}){
 const rows=sky.rows;
 const categoryLabels:Record<string,string>={Z:"黄道",M:"世俗",T:"界"};
 return <>
  <SharedTable containerProps={{"style":{overflow:"auto",maxHeight:360}}} density="compact" aria-label="主限天球事件表">
   <thead><tr><th>序号</th><th>主限弧</th><th>推进星</th><th>应星</th>
    <th>类型</th><th>到期日</th></tr></thead>
   <tbody>{rows.map(r=><tr key={r.i}>
    <td>{r.i}</td><td>{num(r.arc,6)}°</td><td>{parsePromittor(r.prom).text}</td><td>{parseSignificator(r.sig).glyph}</td>
    <td>{categoryLabels[r.cat] || "—"}</td><td>{r.date}</td>
   </tr>)}</tbody>
  </SharedTable>
  <p role="status">共 {rows.length} 条主限事件。</p>
 </>;
}
/** 本命黄经（内圈）与赤经（外圈）双坐标；两者都是响应里的真实值。 */
function DoubleRing({sky}:{sky:SkyResult}){
 const natal=Object.entries(sky.points)
  .map(([id,p])=>({id,...splitPointId(id),point:p}))
  .filter(r=>r.prefix==="N"&&r.asp===0);
 return <svg role="img" aria-label="本命真实黄经与赤经双坐标图" viewBox="0 0 440 440"
  style={{width:"100%",maxWidth:490}}>
  {[170,137,102].map(r=><circle key={r} cx="220" cy="220" r={r} fill="none" stroke="currentColor" strokeOpacity=".28"/>)}
  {Array.from({length:12},(_,i)=>i).map(i=>{
   const a=radians(i*30-90);
   return <line key={i} x1={220+104*Math.cos(a)} y1={220+104*Math.sin(a)}
    x2={220+171*Math.cos(a)} y2={220+171*Math.sin(a)}
    stroke="currentColor" strokeOpacity=".20"/>;
  })}
  {natal.map(r=>{
   const a=radians(r.point.lon-90),x=220+118*Math.cos(a),y=220+118*Math.sin(a);
   return <g key={"n"+r.id}><circle cx={x} cy={y} r="3" fill="currentColor"/>
    <text x={x} y={y-4} textAnchor="middle" fontSize="12" fill="currentColor">{GLYPH[r.body]||"\u2605"}</text></g>;
  })}
  {natal.map(r=>{
   const a=radians(r.point.ra-90),x=220+155*Math.cos(a),y=220+155*Math.sin(a);
   return <g key={"e"+r.id}><circle cx={x} cy={y} r="3" fill="#b18c43"/>
    <text x={x} y={y-5} textAnchor="middle" fontSize="12" fill="#b18c43">{GLYPH[r.body]||"\u2605"}</text></g>;
  })}
  <text x="220" y="213" textAnchor="middle" fill="currentColor" fontSize="12">内圈 黄经</text>
  <text x="220" y="231" textAnchor="middle" fill="#b18c43" fontSize="12">外圈 赤经</text>
  <text x="220" y="247" textAnchor="middle" fill="currentColor" fontSize="10">非主限事件盘</text>
 </svg>;
}
/** 地平投影所需的时角/高度/方位全部由响应里的 frame.armc、frame.phi 与点赤道坐标换算，不引入新数据源。 */
function horizonOf(sky:SkyResult,p:SkyPoint){
 const ha=signed(sky.frame.armc-p.ra);
 const phi=radians(sky.frame.phi),d=radians(p.decl),h=radians(ha);
 const altitude=Math.asin(Math.max(-1,Math.min(1,
  Math.sin(phi)*Math.sin(d)+Math.cos(phi)*Math.cos(d)*Math.cos(h))))*180/Math.PI;
 const cosAlt=Math.cos(radians(altitude));
 const sinAz=-(Math.sin(h)*Math.cos(d))/(Math.abs(cosAlt)>1e-12?cosAlt:1e-12);
 const cosAz=(Math.sin(d)-Math.sin(radians(altitude))*Math.sin(phi))/
  (Math.abs(cosAlt*Math.cos(phi))>1e-12?Math.abs(cosAlt*Math.cos(phi)):1e-12);
 const azimuth=((Math.atan2(sinAz,cosAz)*180/Math.PI)%360+360)%360;
 const cosHa0=-Math.tan(phi)*Math.tan(d);
 const semiArc=cosHa0<=-1?180:cosHa0>=1?0:Math.acos(cosHa0)*180/Math.PI;
 return {hourAngle:ha,altitude,azimuth,diurnalSemiArc:semiArc,aboveHorizon:altitude>=0};
}
function HorizonDome({sky,showBelow}:{sky:SkyResult;showBelow:boolean}){
 const natal=Object.entries(sky.points)
  .map(([id,p])=>({id,...splitPointId(id),point:p}))
  .filter(r=>r.prefix==="N"&&r.asp===0)
  .map(r=>({...r,...horizonOf(sky,r.point)}));
 return <svg role="img" aria-label="真实地平投影天球" viewBox="0 0 440 440"
  style={{width:"100%",maxWidth:490}}>
  <circle cx="220" cy="220" r="173" stroke="currentColor" strokeOpacity=".65" fill="none"/>
  <circle cx="220" cy="220" r="87" stroke="currentColor" strokeOpacity=".25" strokeDasharray="4 5" fill="none"/>
  <line x1="220" y1="35" x2="220" y2="405" stroke="currentColor" strokeOpacity=".2"/>
  <line x1="35" y1="220" x2="405" y2="220" stroke="currentColor" strokeOpacity=".2"/>
  {[["N",220,31],["E",409,222],["S",220,418],["W",31,222]].map(([t,x,y])=>
   <text key={String(t)} x={Number(x)} y={Number(y)} fontSize="14" textAnchor="middle" fill="currentColor">{t}</text>)}
  {natal.filter(p=>showBelow||p.aboveHorizon).map(p=>{
   const dist=173*(90-p.altitude)/90;
   const x=220+dist*Math.sin(radians(p.azimuth)),y=220-dist*Math.cos(radians(p.azimuth));
   return <g key={p.id}><circle cx={x} cy={y} r="4" fill={p.aboveHorizon?"#b18c43":"#7f91a9"}/>
    <text x={x+5} y={y-5} fontSize="13" fill="currentColor">{GLYPH[p.body]||"\u2605"}</text></g>;
  })}
  <text x="220" y="214" textAnchor="middle" fill="currentColor" fontSize="11">天顶 90°</text>
 </svg>;
}

function rowsFromSky(sky:SkyResult,query:PdQueryParams):PdEventRow[]{
 const birthMs=civilInputMomentWallMs(query.birth||`${query.date} ${query.time}`);
 const birth=Number.isFinite(birthMs)?birthMs:null;
 return (Array.isArray(sky.rows)?sky.rows:[]).flatMap((row,index)=>{
  const arc=Number(row.arc);
  if(!Number.isFinite(arc)||typeof row.prom!=="string"||
   typeof row.sig!=="string"||typeof row.date!=="string"||!row.date)return [];
  return [formatPdRawRow([arc,row.prom,row.sig,row.cat||"Z",row.date],
   index+1,birth)];
 });
}

function staticSphereObjects(sky:SkyResult,chart:any){
 const natal=chart?.result?.chart||chart?.chart;
 const natalObjects=Array.isArray(natal?.objects)?natal.objects:[];
 const speeds=new Map<string,number>(natalObjects.flatMap((p:any)=>
  typeof p?.id==="string"&&typeof p?.lonspeed==="number"&&Number.isFinite(p.lonspeed)?
   [[p.id,p.lonspeed] as [string,number]]:[]));
 const sourcePoints=Object.entries(sky.points).filter(([,point])=>
  Number.isFinite(point.ra)&&Number.isFinite(point.decl)).map(([id,point])=>({
   id,kind:point.kind,ra:point.ra,decl:point.decl,raZ:point.raZ,declZ:point.declZ,
  }));
 const objects=Object.entries(sky.points).filter(([id,point])=>
  /^N_/.test(id)&&splitPointId(id).asp===0&&
  Number.isFinite(point.lon)&&Number.isFinite(point.lat)&&
  Number.isFinite(point.ra)&&Number.isFinite(point.decl)).map(([id,point])=>({
   id:splitPointId(id).body,lon:point.lon,lat:point.lat,
   ra:point.ra,decl:point.decl,lonspeed:speeds.get(splitPointId(id).body),
  }));
 return {objects,sourcePoints};
}

function PrimarySphere({sky,query,chart,selectedRow,autoPlayToken,onPickSource,controlsInPortal,controlsTarget}:{
 sky:SkyResult;query:PdQueryParams;chart:any;selectedRow:PdEventRow|null;
 autoPlayToken:number;onPickSource:(id:string)=>boolean;controlsInPortal?:boolean;controlsTarget?:HTMLElement|null}){
 const {objects,sourcePoints}=useMemo(()=>staticSphereObjects(sky,chart),[sky,chart]);
 const markers=useMemo(()=>{
  if(!selectedRow)return [];
  return ([{id:selectedRow.promittorId,role:"promittor" as const},
   {id:selectedRow.significatorId,role:"significator" as const}]).flatMap(item=>{
    const p=sky.points[item.id];
    return p&&[p.lon,p.lat,p.ra,p.decl,p.raZ,p.declZ].every(Number.isFinite)?
     [{...item,kind:p.kind,natal:p}]:[];
   });
 },[sky,selectedRow]);
 const circle=selectedRow?sky.circles[selectedRow.significatorId]:undefined;
 const circleType=(circle&&["horizon-east","meridian","prime-vertical",
  "position-circle","ecliptic-meridian","hour-circle","sampled"].includes(circle.type)?
  circle.type:undefined) as PrimaryCircleType|undefined;
 const sampled=useMemo(()=>Array.isArray(circle?.points)?circle.points
  .filter(Array.isArray).map(segment=>segment.filter(point=>
   Number.isFinite(point?.ra)&&Number.isFinite(point?.decl))):undefined,[circle]);
 const missing=selectedRow?[selectedRow.promittorId,selectedRow.significatorId]
  .filter(id=>!markers.some(marker=>marker.id===id)):[];
 return <div aria-label="主限三维天球">
  <p role="status" className="primary-sky-selected" aria-label="天球所选事件">
   {selectedRow?`${selectedRow.isConverse?"逆向":"顺向"} ${Math.abs(selectedRow.degree).toFixed(4)}° · ${selectedRow.promittorText} → ${selectedRow.significatorText} · ${selectedRow.date}`:
    "点时间轴事件播放；拖动横轴按年龄检索。"}
  </p>
  {missing.length>0&&<p role="status" aria-label="主限天球事件点缺失">
   {missing.map(id=>parsePromittor(id).text).join("、")}缺少坐标，无法显示完整的推进轨迹。</p>}
  {Boolean(sky.labelTurn)&&<p>点表与地平投影显示实际坐标；事件黄经和星座标签按南半球读法显示。</p>}
  <AstroOriginalPrimaryEvent3DSphere
   ramc={sky.frame.armc} natalRamc={sky.frame.armc}
   latitude={sky.frame.phi} obliquity={sky.frame.eps}
   eventObliquity={sky.frame.epsMean} pdFrame={query.pdFrame||"alcabitius"} labelTurn={sky.labelTurn}
   arc={selectedRow?.degree??0} projection={query.pdProjection||"ptolemy"}
   category={selectedRow?.category||"Z"} significatorId={selectedRow?.significatorId||""}
   objects={objects} markers={markers} sampled={sampled} circleType={circleType}
   autoPlayToken={autoPlayToken}
   sourcePoints={sourcePoints} onPickSource={onPickSource} staticMode={!selectedRow}
   controlsInPortal={controlsInPortal} controlsTarget={controlsTarget}/>
 </div>;
}

export function PrimaryDirChartPanel(props:Props){
 return <PrimaryDateChartPanel {...props}/>;
}
function SphereExtensions({query,onChange}:{query:PdQueryParams;
 onChange:(patch:Record<string,string[]>)=>void}){
 const [open,setOpen]=useState(false);
 const root=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  if(!open)return;
  const key=(event:KeyboardEvent)=>{if(event.key==="Escape")setOpen(false);};
  const outside=(event:PointerEvent)=>{
   if(event.target instanceof Node&&!root.current?.contains(event.target))setOpen(false);
  };
  document.addEventListener("keydown",key);
  document.addEventListener("pointerdown",outside);
  return()=>{document.removeEventListener("keydown",key);document.removeEventListener("pointerdown",outside);};
 },[open]);
 const groups=[
  {key:"pdSignificators" as const,title:"应星扩展",options:PD_SIGNIFICATOR_OPTIONS,
   selected:query.pdSignificators||[]},
  {key:"pdPromissorTypes" as const,title:"迫星扩展",options:PD_PROMISSOR_TYPE_OPTIONS,
   selected:query.pdPromissorTypes||[]},
 ];
 const count=groups.reduce((n,group)=>n+group.selected.length,0);
 return <div data-workbench-settings="" className={`primary-sky-extensions${open?" is-open":""}`} ref={root}>
  <ShadcnButton unstyled type="button" aria-label={`天球扩展${count?` ${count}项`:""}`}
   aria-expanded={open} onClick={()=>setOpen(value=>!value)}>
   扩展{count?`·${count}`:""}
  </ShadcnButton>
  {open&&<div className="primary-sky-extensions-panel" role="group" aria-label="主限天球应星与迫星扩展">
   <div className="primary-sky-extensions-title"><strong>主限扩展</strong>
    <ShadcnButton unstyled type="button" aria-label="关闭天球扩展" onClick={()=>setOpen(false)}>关闭</ShadcnButton>
   </div>
   {groups.map(group=><section key={group.key}>
    <div className="primary-sky-extensions-heading"><strong>{group.title}</strong>
     <span><ShadcnButton unstyled type="button" aria-label={`${group.title}全选`} onClick={()=>onChange({[group.key]:group.options.filter(o=>!pdExtensionOptionInertReason(query.pdtype??0,query.pdProjection||'ptolemy',group.key,o.value)||group.selected.includes(o.value)).map(o=>o.value)})}>
      全选</ShadcnButton><ShadcnButton unstyled type="button" aria-label={`${group.title}清空`} onClick={()=>onChange({[group.key]:[]})}>
      清空</ShadcnButton></span>
    </div>
    {group.options.map(option=><label key={option.value} title={pdExtensionOptionInertReason(query.pdtype??0,query.pdProjection||'ptolemy',group.key,option.value)}>
     <Checkbox aria-label={option.label} checked={group.selected.includes(option.value)}
      disabled={!!pdExtensionOptionInertReason(query.pdtype??0,query.pdProjection||'ptolemy',group.key,option.value)&&!group.selected.includes(option.value)}
      onCheckedChange={checked =>onChange({[group.key]:checked?
       [...group.selected,option.value]:group.selected.filter(value=>value!==option.value)})}/>
     {option.label}
    </label>)}
   </section>)}
  </div>}
 </div>;
}
export function PrimaryDirSpherePanel(props:Props){
 const [axisYearsOverride,setAxisYearsOverride]=useState<number|null>(
  readOriginalPrimaryAxisOverride);
 const [settingsRevision,setSettingsRevision]=useState(0);
 const {sky,error,busy,hasBirth,query,natalParams}=useSky({...props,axisYearsOverride,settingsRevision});
 const phone=useCompactViewport("(max-width: 767px)");
 const [controlHost,setControlHost]=useState<HTMLElement|null>(null);
 const [timelineOpen,setTimelineOpen]=useState(false);
 const [showBelow,setShowBelow]=useState(false);
 const timelineRows=useMemo(()=>sky&&query?rowsFromSky(sky,query):[],[sky,query]);
 const [selectedRow,setSelectedRow]=useState<PdEventRow|null>(null);
 const [autoPlayToken,setAutoPlayToken]=useState(0);
 useEffect(()=>{
  if(!query){setSelectedRow(null);return;}
  const sync=()=>{
   const selected=readPrimaryEvent(natalParams);
   setSelectedRow(()=>{
    if(!selected)return null;
    const row=timelineRows.find(item=>
     item.degree===selected.degree&&item.date===selected.date&&
     item.promittorId===selected.promittorId&&
     item.significatorId===selected.significatorId&&
     item.category===(selected.category||"Z"));
    const settingsMatch=selected.frame===(query.pdFrame||"alcabitius")&&
     selected.projection===(query.pdProjection||"ptolemy")&&
     selected.timeKey===(query.pdTimeKey||"Ptolemy")&&
     JSON.stringify(primaryEventPdOptions(selected.pdOptions))===
      JSON.stringify(primaryEventPdOptions(query));
    return settingsMatch?row||null:null;
   });
  };
  sync();
  window.addEventListener(PRIMARY_EVENT_CHANGED,sync);
  return()=>window.removeEventListener(PRIMARY_EVENT_CHANGED,sync);
 },[query,natalParams,timelineRows]);
 const chooseEvent=(row:PdEventRow,autoPlay=false)=>{
  if(!query||!Number.isFinite(row.degree)||!row.date)return;
  writePrimaryEvent({degree:row.degree,date:row.date,
   promittorId:row.promittorId,significatorId:row.significatorId,
   natalKey:primaryNatalKey(natalParams),frame:query.pdFrame||"alcabitius",
   projection:query.pdProjection||"ptolemy",timeKey:query.pdTimeKey||"Ptolemy",
   category:row.category,pdOptions:primaryEventPdOptions(query)});
  setSelectedRow(row);
  setAutoPlayToken(autoPlay?token=>token+1:0);
 };
 const pickSource=(id:string)=>{
  const candidates=timelineRows.filter(row=>
   row.promittorId===id||row.significatorId===id);
  if(!candidates.length||!query)return false;
  const birth=originalPrimaryBirthMs(query);
  const age=selectedRow?originalPrimaryRowAge(selectedRow,birth):null;
  const chosen=age===null?candidates[0]:candidates.reduce((best,row)=>
   Math.abs(originalPrimaryRowAge(row,birth)-age)<
   Math.abs(originalPrimaryRowAge(best,birth)-age)?row:best);
  chooseEvent(chosen,true);return true;
 };
 const effectiveYears=query?.pdYears??originalPrimaryAxisYears(axisYearsOverride,
  Number(readOriginalPdSettings(props.chart,props.chartParams).pdYears));
 const status=<ErrorState error={error} busy={busy} hasBirth={hasBirth}
   onRetry={()=>setSettingsRevision(revision=>revision+1)}/>;
 const extensions=hasBirth&&query&&<SphereExtensions query={query} onChange={patch=>{
   writePdSession(natalParams,{...readPdSession(natalParams),...patch});
   clearPrimaryEvent();setSelectedRow(null);setAutoPlayToken(0);
   setSettingsRevision(revision=>revision+1);
  }}/>;
 const note=sky&&query&&['release','bounds'].includes(query.pdFramework||'')&&
   <p role="note" aria-label="主限天球事件来源说明">
    天球时间轴显示相位主限事件。释放和界行事件可到「主限法」查看。
   </p>;
 const sphere=sky&&query&&<PrimarySphere sky={sky} query={query} chart={props.chart} selectedRow={selectedRow}
    autoPlayToken={autoPlayToken} onPickSource={pickSource} controlsInPortal={phone} controlsTarget={controlHost}/>;
 const timeline=sky&&query&&<div><AstroPrimaryEventTimeline rows={timelineRows}
    selectedSeq={selectedRow?.seq} params={query} axisYears={effectiveYears}
    baseYears={Number(readOriginalPdSettings(props.chart,props.chartParams).pdYears)||100}
    axisYearsOverride={axisYearsOverride}
    onAxisYearsChange={next=>{
     setAxisYearsOverride(next);
     try{localStorage.setItem("horosa.pdsphere.axisYears",next===null?"":String(next));}catch{}
    }}
    disabled={busy||!!error}
    onSelect={(row,autoPlay)=>{chooseEvent(row,Boolean(autoPlay));if(phone&&autoPlay)setTimelineOpen(false);}}/>
   <details><summary>地平投影与星体坐标</summary>
   <FrameInfo sky={sky}/>
   <label><Checkbox aria-label="显示地平线下星体"  checked={showBelow}
    onCheckedChange={checked =>setShowBelow(checked)}/>显示地平线下星体</label>
   <HorizonDome sky={sky} showBelow={showBelow}/>
   <PointTable sky={sky}/>
   <CircleTable sky={sky}/>
   <PrimaryDirectionTable sky={sky}/>
   </details></div>;
 return <ResponsiveWorkbench loadingSkeleton={{ layout: "sky" }} initialLoading={hasBirth&&!!query&&!sky&&!error} title="主限天球" workspaceLabel="原生主限天球本命地平投影"
  className="technique-sub-panel direction-primary-sphere" overlayClassName="primary-sphere-mobile-overlay"
  settings={<>{extensions}<div ref={setControlHost}/></>} stage={<>{status}{note}{sphere}</>}
  details={timeline} detailsLabel="时间轴" showSettings={!!(sky&&query)} showDetails={!!(sky&&query)}
  detailsOpen={timelineOpen} onDetailsOpenChange={setTimelineOpen}
  desktopContent={<>{status}{extensions}{note}{sphere}{timeline}</>}/>;
}
