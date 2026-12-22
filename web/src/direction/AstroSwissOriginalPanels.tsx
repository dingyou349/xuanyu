import "@/styles/modules/direction/direction-styles";
import { Table as SharedTable } from "@/components/ui/table";
import { TechniqueSkeleton } from "../components/workbench/TechniqueSkeleton";
import { Input as ShadcnInput } from "@/components/ui/input";
import { Button as ShadcnButton } from "@/components/ui/button";
/**
 * Swiss-original planetary longitude, speed and three progression variants.
 * Replaces previously fabricated ephemeris lines/planet velocities with native
 * actual Swiss Ephemeris and source-equivalent progression_date algorithm.
 */
import {useEffect,useMemo,useRef,useState} from "react";
import {parseCivilInputDate,astroYear,civilInputDateToSlash} from "../platform/calendar/civilCalendar";
import {AstroReturnComparisonWheel,type ReturnComparisonChart} from "./AstroReturnComparisonWheel";
import {ReturnMobilePositions} from "./ReturnMobilePositions";
import {useAstroChartDisplay} from "./useAstroChartDisplay";
import {invokeAstroPredictiveNative} from "./astroPredictiveNativeRpc";
import {SwissEphemerisEvents} from "./AstroSwissEventTimelinePanel";
import {SwissObservationsPanel} from "./AstroSwissObservationPanel";
import {AstroOriginalCyclesAuditPanel} from "./AstroOriginalCyclesAuditPanel";
import {AstroOriginalDerivedPanel} from "./AstroOriginalDerivedPanel";
import {buildVerifiedAstroRadix,chartZoneCurrentCivil} from "../renderers/astro/astroOriginalRadixParams";
import type {AstroCivilStep} from "../renderers/astroSettings/astroCivilStep";
import {useProgressionSnapshot} from './useProgressionSnapshot';
import {buildComparisonWheelSettings,loadVerifiedNativeChart,loadVerifiedProgressions,mobileDisplayProps,PROGRESSION_CN,shiftDirectionCivilTime} from './directionPanelHelpers';
import {DirectionMobileQuickTimeBar} from './DirectionMobileQuickTimeBar';
import {ProgressionAspectControls} from './DirectionSharedControls';
import {progressionSpeed} from './progressionPosition';
import {ProgressionTimeControls} from './ProgressionSideControls';
import {ORIGINAL_PROGRESSION_DEFAULT_ASPECTS,originalProgressionSelection}
 from "./astroProgressionAspectsOriginal";
import {ResultShell} from "../renderers/result-shell/ResultShell";
import {notFetched} from "../renderers/degradeCopy";
import {loadMinorVariant, progressionToday, saveMinorVariant} from './progressionSettings';
import {FieldSelect} from '../components/shared/FieldSelect';
import {CheckboxField} from '../components/shared/CheckboxField';
import {ResponsiveWorkbench} from '../components/workbench/ResponsiveWorkbench';
import {useCompactViewport} from '../hooks/useCompactViewport';
import {ResultToolbar} from '../renderers/result-shell/ResultToolbar';
import type {Chart} from '../types';
import type {SubmittedPredictiveTarget} from './submittedPredictiveTarget';
import {asOptionalRecord,asRecord,asString,extractRawChart,type DirectionChartLike,type DirectionParamsLike} from './directionTypes';
interface Props {chart?:DirectionChartLike;chartParams:DirectionParamsLike;initialTargetMode?:"age"|"date";snapshotModule?:'prog'|'vedicprog';}
type Position={id:string;lon:number;sign:string;signlon:number;speed?:number;lonspeed?:number|null;retrograde?:boolean;lat?:number};
type Aspect={a:string;b:string;aspect:number;orb:number};
interface SwissMonth {year:number;month:number;sampling?:string;startTime?:string;
 totalDays?:number;returnedDays?:number;rows:Array<{date:string;positions:Position[]}>;}
interface SwissProgressions {ageDays:number;birthJD:number;natal:Position[];target?:{date?:string;time?:string;timeFull?:string};
 methods:Array<{method:string;progressedDate:{date:string;time:string;timeFull?:string};positions:Position[];aspectsToNatal:Aspect[]}>;
}
type ProgressLoad<T>={key:string;status:"loading"|"ready"|"error";value?:T;error?:string};
const CN=PROGRESSION_CN;
const ZH=["白羊","金牛","双子","巨蟹","狮子","处女","天秤","天蝎","射手","摩羯","水瓶","双鱼"];
function zodiac(pos:Position){const n=((pos.lon%360)+360)%360;const degree=n%30;
 return `${ZH[Math.floor(n/30)]} ${Math.floor(degree)}°${String(Math.floor(degree%1*60)).padStart(2,"0")}′`;
}
function exactOnly({chart,chartParams}:Props){
 return buildVerifiedAstroRadix(chart,asOptionalRecord(chartParams));
}
function Status({message}:{message:string}){return <p role="status">{message}</p>}
export function SwissEphemerisPanel({chart,chartParams,derivedChartParams,active=true}:Props & {derivedChartParams?:DirectionParamsLike;active?:boolean}){
 const cpZone=asString(asRecord(chartParams).zone)||"+00:00";
 const now=new Date();
 const [year,setYear]=useState(now.getFullYear()),[month,setMonth]=useState(now.getMonth()+1);
 const [sampling,setSampling]=useState<"daily"|"sampled">("daily");
 const [startTime,setStartTime]=useState("00:00:00");
 const validInput=Number.isInteger(year)&&year>=1600&&year<=2399&&
  /^([01][0-9]|2[0-3]):[0-5][0-9](:[0-5][0-9])?$/.test(startTime);
 const [data,setData]=useState<SwissMonth|null>(null);
 const [err,setErr]=useState(""),[busy,setBusy]=useState(false);
 useEffect(()=>{
  let gone=false;setData(null);setErr("");
  if(!validInput)return()=>{gone=true};
  setBusy(true);
  invokeAstroPredictiveNative<SwissMonth>("astro_predictive_native",{
    method:"ephemeris",params:{year,month,zone:cpZone,
     sampling,startTime}
  }).then(res=>{if(!gone)setData(res);})
    .catch(e=>{if(!gone)setErr(String(e instanceof Error?e.message:e));})
    .finally(()=>{if(!gone)setBusy(false);});
  return()=>{gone=true};
 },[year,month,cpZone,sampling,startTime,validInput]);
 const months=Array.from({length:12},(_,i)=>i+1);
 const settingsPanel=<><div className="sub-panel-banner"><h3>精密星历 · Swiss Ephemeris</h3>
  <p>直接计算地心黄道真实黄经与瞬时速度，R 表示瑞士星历测得的逆行；不再使用平均角速度与假逆行估计。</p></div>
   <div data-workbench-settings="" className="xuanyu-pd-toolbar" style={{ marginBottom: 12 }}>
    <div className="pd-tool-group">
      <span className="pd-label">年份</span>
      <ShadcnInput unstyled aria-label="星历年份" className="pd-number-input" type="number" min={1600} max={2399}
        value={year} onChange={e=>setYear(Number(e.target.value))}/>
    </div>
    <div className="pd-tool-group swiss-option-group">
      <span className="pd-label">月份</span>
      <FieldSelect ariaLabel="星历月份" selectClassName="swiss-select" value={month}
        onChange={setMonth} options={months.map(value=>({value,label:`${value}月`}))}/>
    </div>
    <div className="pd-tool-group swiss-option-group">
      <span className="pd-label">逐日模式</span>
      <FieldSelect<"daily"|"sampled"> ariaLabel="星历月表计算模式" selectClassName="swiss-select" value={sampling}
        onChange={setSampling} options={[
          {value:"daily",label:"全月逐日"},{value:"sampled",label:"七日期抽样"},
        ]}/>
    </div>
    <div className="pd-tool-group">
      <span className="pd-label">计算时刻</span>
      <ShadcnInput unstyled type="time" aria-label="星历每日计算时刻" className="pd-text-input"
        value={startTime} step={1} onChange={e=>setStartTime(e.target.value)}/>
    </div>
   </div></>;
 const status=<>
  {!validInput&&<p role="alert">星历年份必须为1600–2399，计算时刻必须为有效24小时制。</p>}
  {validInput&&!data&&!err&&<TechniqueSkeleton layout="table" scope="stage" label="星历月表" action="计算" />}
  {busy&&data&&<Status message="正在计算真实星历位置及逆行速度…"/>}
  {err&&<p role="alert">{err}</p>}
 </>;
 const table=data&&<div className="direction-month-table"><p className="direction-ephemeris-scroll-hint">左右滑动查看完整表格</p>
  <><SharedTable containerProps={{"className":"desktop-table-container","style":{maxHeight:510,overflow:"auto"},"tabIndex":0,"role":"region","aria-label":"星历月表数据"}} density="compact" className="xuanyu-pd-pixel-table" aria-label="瑞士星历抽样日期表">
   <thead><tr><th>日期</th>{data.rows[0]?.positions.map(p=><th key={p.id}>{CN[p.id]||p.id}</th>)}</tr></thead>
   <tbody>{data.rows.map(row=><tr key={row.date}>
    <th>{row.date}</th>{row.positions.map(p=><td key={p.id}
      title={`真实黄经 ${p.lon.toFixed(6)}°；速度 ${(p.speed||0).toFixed(6)}°/日`}>
      {zodiac(p)}{p.retrograde?<b> R</b>:""}</td>)}
   </tr>)}</tbody></SharedTable>
   <small>{sampling==="daily"?`逐日 ${data.rows.length} 天`:
    `本月7个抽样日（1、5、10、15、20、25、30），实际 ${data.rows.length} 天`}，
    每日计算时刻 {startTime}，由本命时区定义当地民用时刻。</small>
  </></div>;
 const extras=<>
  <SwissEphemerisEvents year={year} month={month}
   zone={cpZone} valid={validInput}/>
  <SwissObservationsPanel key={`${year}-${month}`} year={year} month={month}
   zone={cpZone} valid={validInput} chart={chart}
   chartParams={chartParams}/>
  <AstroOriginalCyclesAuditPanel zone={cpZone}/>
  {/* Keep the natal option layers intact for alias precedence. */}
  <AstroOriginalDerivedPanel chart={chart} chartParams={derivedChartParams ?? chartParams}/>
 </>;
 return <ResponsiveWorkbench title="月表" workspaceLabel="原生瑞士星历月表" active={active}
  className="technique-sub-panel direction-month" overlayClassName="direction-month-mobile-overlay"
  settings={settingsPanel} stage={<><div className="direction-month-mobile-summary"><h3>精密星历月表</h3><p>{year} 年 {month} 月 · {sampling==='daily'?'全月逐日':'七日期抽样'} · {startTime}</p></div>{status}{table}</>}
  details={extras} detailsLabel="扩展" desktopContent={<>{settingsPanel}{status}{table}{extras}</>}/>;
}
export function SwissProgressionPanel(props:Props & {initialTarget?:SubmittedPredictiveTarget;exportChart?:Chart}){
 const display=useAstroChartDisplay();
 const phone=useCompactViewport("(max-width: 767px)");
 const chartRec=asRecord(props.chart);
 const cParams=asRecord(chartRec.params);
 const cpRec=asRecord(props.chartParams);
 const birthYear=parseCivilInputDate(asString(cParams.date||
  cParams.birth).split(/[ T]/)[0])?.year||new Date().getFullYear();
 const [age,setAge]=useState(Math.max(0,Math.min(100,new Date().getFullYear()-astroYear(birthYear))));
 const [method,setMethod]=useState("secondary");
 const [variant,setVariant]=useState<string>(loadMinorVariant);
 const [orb,setOrb]=useState("1.5");
 const [aspects,setAspects]=useState<number[]>(()=>[
  ...ORIGINAL_PROGRESSION_DEFAULT_ASPECTS]);
 const [additionalAspects,setAdditionalAspects]=useState("");
 const [targetMode,setTargetMode]=useState<"age"|"date">(props.initialTarget ? "date" : props.initialTargetMode ?? "age");
 const [targetDate,setTargetDate]=useState(()=>props.initialTarget?.date ?? progressionToday(cpRec.zone ?? cParams.zone));
 const [targetTime,setTargetTime]=useState(props.initialTarget?.time ?? "12:00:00");
 const [progress,setProgress]=useState<ProgressLoad<SwissProgressions>|null>(null);
 const [wheel,setWheel]=useState<ProgressLoad<DirectionChartLike>|null>(null);
 const [progressRetry,setProgressRetry]=useState(0);
 const [quickStep,setQuickStep]=useState<AstroCivilStep>("1y");
 const previousProgressRetry=useRef(progressRetry);
 const [wheelRetry,setWheelRetry]=useState(0);
 const {params,hasBirth}=useMemo(()=>exactOnly(props),
  [props.chart,props.chartParams]);
 const aspectOptions=useMemo(()=>{
  try{return {value:originalProgressionSelection(aspects,orb.trim()===""?NaN:Number(orb),additionalAspects),error:""};}
  catch(e){return {value:null,error:e instanceof Error?e.message:String(e)};}
 },[aspects,orb,additionalAspects]);
 const ready=hasBirth&&!!aspectOptions.value;
 const sourceId=asString(chartRec.calculationId)||undefined;
 const requestKey=JSON.stringify([params,targetMode,targetMode==="date"?[targetDate,targetTime]:[age],
  variant,aspectOptions.value,sourceId??null]);
 const data=ready&&progress?.key===requestKey&&progress.status==="ready"?progress.value??null:null;
 const busy=ready&&(!progress||progress.key!==requestKey||progress.status==="loading");
 const error=ready&&progress?.key===requestKey&&progress.status==="error"?progress.error||"推运计算失败":"";
 useEffect(()=>{
  let cancelled=false;
  if(!ready||!aspectOptions.value)return()=>{cancelled=true;};
  setProgress({key:requestKey,status:"loading"});
  const bypass=progressRetry!==previousProgressRetry.current;
  previousProgressRetry.current=progressRetry;
  loadVerifiedProgressions<SwissProgressions>(sourceId,{...params,
    ...(targetMode==="date"?{targetDate,targetTime}:{targetAge:age}),
    minorVariant:variant,...aspectOptions.value},bypass).then(res=>{
   if(!cancelled)setProgress({key:requestKey,status:"ready",value:res});
  }).catch(e=>{if(!cancelled)setProgress({key:requestKey,status:"error",
   error:String(e instanceof Error?e.message:e)});});
  return()=>{cancelled=true;};
 },[ready,params,age,variant,aspectOptions,targetMode,targetDate,targetTime,requestKey,progressRetry,sourceId]);
 const snapshotParams=useMemo(()=>({...params,
  ...(targetMode==='date'?{targetDate,targetTime}:{targetAge:age}),
  minorVariant:variant,...(aspectOptions.value||{})}),
  [params,targetMode,targetDate,targetTime,age,variant,aspectOptions.value]);
 useProgressionSnapshot({module:props.snapshotModule || (Number(cParams.zodiacal)===1?'vedicprog':'prog'),
  chart:props.chart,requestKey,ready,data,requestParams:snapshotParams,targetDate,targetTime,variant,method,
  targetFromResponse:targetMode==='age'});
 const group=data?.methods.find(x=>x.method===method);
 const wheelKey=group?JSON.stringify([requestKey,method,group.progressedDate]):"";
 const progressedChart=wheelKey&&wheel?.key===wheelKey&&wheel.status==="ready"?wheel.value:null;
 const wheelError=wheelKey&&wheel?.key===wheelKey&&wheel.status==="error"?wheel.error||"未知错误":"";
 const natalObjects=extractRawChart(props.chart)?.objects;
 const hasNatalPoints=Array.isArray(natalObjects)&&natalObjects.length>0;
 useEffect(()=>{
  let cancelled=false;
  const t=group?.progressedDate;
  if(!t||!wheelKey||!hasNatalPoints)return()=>{cancelled=true;};
  setWheel({key:wheelKey,status:"loading"});
  const date=civilInputDateToSlash(t.date),time=t.timeFull||t.time;
  loadVerifiedNativeChart(sourceId,{...params,date,time,birth:`${date} ${time}`},`推运盘 ${method}`,{emptyError:"星历返回的推运盘为空"})
   .then(c=>{if(!cancelled)setWheel({key:wheelKey,status:"ready",value:c});})
   .catch(e=>{if(!cancelled)setWheel({key:wheelKey,status:"error",
    error:String(e instanceof Error?e.message:e)});});
  return()=>{cancelled=true;};
 },[group,params,method,wheelKey,hasNatalPoints,wheelRetry,sourceId]);
 const retry=()=>{
  setProgressRetry(n=>n+1);
  if(wheelError)setWheelRetry(n=>n+1);
 };
 const moon=group?.positions.find(p=>p.id==="Moon");
 const moonName=method==="tertiary"?"三限月亮":method==="minor"?"小推运月亮":"次限月亮";
 const groupedAspects=useMemo(()=>{
  const map=new Map<string,Aspect[]>();
  for(const a of group?.aspectsToNatal||[]){
   const list=map.get(a.a)||[];list.push(a);map.set(a.a,list);
  }
  return map;
 },[group]);
 const description = "次限／三限／次要推运 · 按本命推进历元，以真实完整命盘重新计算28项行星、节点、阿拉伯点与四轴（含上升、下降、中天、天底）。相位按筛选十颗主行星及上升、中天，绝非用本命黄经加平均速度。";
 const controls = <div data-workbench-settings="" className="xuanyu-pd-toolbar" style={{ marginBottom: 12 }}>
   <div className="pd-tool-group swiss-option-group">
     <span className="pd-label">目标定位</span>
     <FieldSelect<"age"|"date"> ariaLabel="推运目标定位方式" selectClassName="swiss-select" value={targetMode}
       onChange={setTargetMode} options={[
         {value:"age",label:"按整数目标年龄"},{value:"date",label:"按目标日期时间"},
       ]}/>
   </div>
   {targetMode==="date"&&<div className="progression-side-controls">
    <ProgressionTimeControls title="推运" date={targetDate} time={targetTime} zone={String(params.zone||'')}
      onTime={(date,time)=>{setTargetDate(date);setTargetTime(time);}} onConfirm={retry}/>
   </div>}
   {targetMode==="age"&&<div className="pd-tool-group">
     <span className="pd-label">目标年龄</span>
     <ShadcnInput unstyled aria-label="次限目标年龄" className="pd-number-input" type="number" min="0" max="140"
       value={age} onChange={e=>setAge(Number(e.target.value))}/>
     <ShadcnButton unstyled type="button" className="pd-btn" onClick={()=>setAge(a=>Math.max(0,a-1))}>-1岁</ShadcnButton>
     <ShadcnButton unstyled type="button" className="pd-btn" onClick={()=>setAge(a=>Math.min(140,a+1))}>+1岁</ShadcnButton>
   </div>}
   <div className="pd-tool-group swiss-option-group">
     <span className="pd-label">推运方法</span>
     <FieldSelect ariaLabel="推运方法" selectClassName="swiss-select" value={method} onChange={setMethod} options={[
       {value:"secondary",label:"次限：一日一年"},{value:"tertiary",label:"三限：27.321661天一年"},
       {value:"minor",label:"次要：一朔望月一年"},
     ]}/>
   </div>
   <div className="pd-tool-group swiss-option-group">
     <span className="pd-label">次要月长</span>
     <FieldSelect ariaLabel="次要月长算法" selectClassName="swiss-select" value={variant}
       onChange={value=>{saveMinorVariant(value);setVariant(value);}} options={[
         {value:"synodic",label:"朔望月29.530589天"},{value:"sidereal",label:"恒星月27.321661天"},
         {value:"engine",label:"旧引擎口径（历史兼容）"},
       ]}/>
   </div>
   <ProgressionAspectControls prefix="次限" legend="推运相位" orb={orb} onOrbChange={setOrb}
     aspects={aspects} onAspectsChange={setAspects} additionalAspects={additionalAspects} onAdditionalChange={setAdditionalAspects}/>
   </div>;
 const status = <>{ready&&!error&&!wheelError&&(!data||(hasNatalPoints&&!progressedChart))&&<TechniqueSkeleton layout="wheel" scope="stage" label="推运盘" action="计算" />}
  {aspectOptions.error&&<p role="alert" style={{color:'var(--xy-danger)'}}>{aspectOptions.error}</p>}
  {error&&<ShadcnButton unstyled type="button" onClick={()=>setProgressRetry(n=>n+1)}>重试推运计算</ShadcnButton>}</>;
 const summary = group && <p className="direction-progression-summary" style={{fontSize:12,margin:'8px 0',color:'var(--xy-text-secondary)'}}>
     推进后真实历元：<strong>{group.progressedDate.date} {group.progressedDate.time}</strong>，共有 {group.positions.length} 项推运点，
     {moonName}：<strong>{moon?zodiac(moon):"星历未返回"}</strong>，{targetMode==="age"?`目标年龄：${age}岁`:`目标日期：${targetDate} ${targetTime}`}。
   </p>;
 const mobilePositions = progressedChart && hasNatalPoints && <ReturnMobilePositions view="doublechart" natal={props.chart} returned={progressedChart}
     second={null} returnInside={false} returnLabelOverride="推运盘"
     {...mobileDisplayProps(display)}/>;
 const wheelView = group && <>{progressedChart&&hasNatalPoints?<div aria-label="推运星盘" style={{width:"100%",maxWidth:650,margin:"0 auto 14px"}}>
    <AstroReturnComparisonWheel natal={props.chart as ReturnComparisonChart} frameChart={props.chart as ReturnComparisonChart} returned={progressedChart as ReturnComparisonChart}
     returnInside={false} insideLabel="推运" outsideLabel="本命" title="推运双盘"
     chartInfo={{params:{...params,...(asOptionalRecord(asRecord(chartRec.result).params)??asOptionalRecord(chartRec.params)??{})},date:''}}
     {...buildComparisonWheelSettings(display)}/>

   </div>:!hasNatalPoints?<p role="status">缺少本命星体，无法绘制推运双盘。</p>
    :wheelError?<div><p role="alert">推运盘计算失败：{wheelError}</p>
      <ShadcnButton unstyled type="button" onClick={()=>setWheelRetry(n=>n+1)}>重试推运盘</ShadcnButton></div>
    :<p role="status">正在计算推运盘…</p>}</>;
 const table = group && 
    <SharedTable density="compact" containerProps={{"className":"desktop-table-container","role":"region","aria-label":"推运结果表横向滚动区","tabIndex":0,"style":{overflow:"auto",maxHeight:530}}} className="xuanyu-pd-pixel-table" aria-label="瑞士星历推进行星表">
     <thead><tr><th>星体</th><th>进展黄经</th><th>日速度</th><th>与本命精确相位</th></tr></thead>
     <tbody>{group.positions.map((p, pIdx)=>{const speed=progressionSpeed(p);return <tr key={p.id} className={pIdx % 2 === 1 ? 'odd-row' : ''}>
      <th>{CN[p.id]||p.id}</th><td>{zodiac(p)}{p.retrograde||speed!==null&&speed<0?<b style={{color:'var(--xy-chart-retro)'}}> R</b>:""}</td>
      <td>{speed!==null?speed.toFixed(4)+"°/日":"—"}</td>
      <td>{(groupedAspects.get(p.id)||[]).map(a=>
       <div key={a.b+"-"+a.aspect}>{CN[a.b]||a.b} {a.aspect}° · 容许度{a.orb.toFixed(3)}°</div>)}</td>
     </tr>})}</tbody>
    </SharedTable>
   ;
 const moveQuick=(dir:1|-1)=>{
  if(targetMode==="age"){setAge(a=>Math.max(0,Math.min(140,a+dir)));return;}
  try{const next=shiftDirectionCivilTime(targetDate,targetTime,quickStep,dir);setTargetDate(next.date);setTargetTime(next.time.slice(0,5));}catch{/* keep draft */}
 };
 const nowQuick=()=>{
  const z=String(params.zone||"+08:00");
  try{const next=chartZoneCurrentCivil(new Date(),z);setTargetMode("date");setTargetDate(next.date);setTargetTime(next.time.slice(0,5));}catch{/* keep draft */}
 };
 const mobileQuickBar = phone && (
  <DirectionMobileQuickTimeBar
   label="推运"
   valueText={targetMode==="age"?`${age} 岁`:targetDate}
   step={targetMode==="age"?"1y":quickStep}
   stepOptions={targetMode==="age"?["1y"]:["1d","1mo","1y"]}
   busy={busy}
   onMove={moveQuick}
   onNow={nowQuick}
   onStepChange={targetMode==="age"?undefined:setQuickStep}
  />
 );
 return <ResultShell
  kind="secondary" as="section" rootClassName="technique-sub-panel direction-mobile-progression"
  ariaLabel="瑞士星历三种次限推运" description={phone ? undefined : description}
  tools={phone ? false : {kind:"secondary",chart:(props.exportChart ?? props.chart) as Chart | undefined,onRecalculate:ready ? retry : undefined}}
  state={{loading:busy,error:error||null,empty:!group&&!busy&&!error,
   emptyText:hasBirth?notFetched("次限／三限推运结果（原生 progressions 尚未返回）")
    :notFetched("缺少真实本命星盘或出生时间（缺输入，不能模拟推运）")}}>
  <ResponsiveWorkbench title="推运" className="tropical-workbench" overlayClassName="direction-tropical-overlay"
   settings={<div className="tropical-mobile-settings"><p>设置目标时间、推运方法和相位。</p>{controls}
    {aspectOptions.error&&<p role="alert">{aspectOptions.error}</p>}</div>}
   stage={<div className="tropical-mobile-stage"><h2>推运</h2>{status}{wheelView}{mobileQuickBar}{summary}</div>}
   details={<div className="tropical-mobile-results">{mobilePositions}
    {group?<><p>左右滑动查看完整表格</p>{table}</>:<p>结果尚未就绪。</p>}
    <ResultToolbar kind="secondary" chart={(props.exportChart ?? props.chart) as Chart | undefined} onRecalculate={ready ? retry : undefined} hideRecalculate={!ready}/></div>}
   detailsLabel="结果"
   desktopContent={<>{controls}{status}{group&&<div>{summary}{wheelView}{mobilePositions}{table}</div>}</>}/>
 </ResultShell>;
}
interface ReturnResult {body:string;natalLon:number;returns:Array<{which:number;date:string;time:string;
 estimated?:boolean;passes:Array<{pass:number;date:string;time:string;retrograde:boolean}>}>;}
const RETURN_BODIES=["Saturn","Jupiter","Node"] as const;
export function SwissReturnTimelinePanel(props:Props){
 const {params,hasBirth}=useMemo(()=>exactOnly(props),[props.chart,props.chartParams]);
 const [countText,setCountText]=useState("5");
 const [selectedBodies,setSelectedBodies]=useState<string[]>(()=>[...RETURN_BODIES]);
 const count=Number(countText);
 const validCount=countText.trim()!==""&&Number.isInteger(count)&&count>=1&&count<=12;
 const [data,setData]=useState<ReturnResult[]>([]),[error,setError]=useState(""),
  [busy,setBusy]=useState(false);
 useEffect(()=>{
  let gone=false;setData([]);setError("");
  if(!hasBirth||!validCount||selectedBodies.length===0){
   setBusy(false);return()=>{gone=true;};
  }
  setBusy(true);
  Promise.all(selectedBodies.map(body=>
    invokeAstroPredictiveNative<ReturnResult>("astro_predictive_native",{
      method:"planetreturn",params:{...params,body,count}
    }))).then(results=>{if(!gone)setData(results);})
    .catch(e=>{if(!gone)setError(String(e instanceof Error?e.message:e));})
    .finally(()=>{if(!gone)setBusy(false);});
  return()=>{gone=true;};
 },[hasBirth,params,count,validCount,selectedBodies]);
 const rows=data.flatMap(result=>result.returns.map(r=>({...r,body:result.body})))
  .sort((a,b)=>a.date.localeCompare(b.date));
 return <section className="technique-sub-panel" aria-label="瑞士星历实际行星返照时间轴">
  <div className="sub-panel-banner"><h3>回归轴 · 真实行星返照年表</h3>
   <p>使用土星、木星和真北交点瑞士星历精确返照；原页面“29.5岁、36岁、42岁”等静态故事卡片不再作为计算结果。</p></div>
  <div className="xuanyu-pd-toolbar" style={{ marginBottom: 12 }}>
   <div className="pd-tool-group">
     <span className="pd-label">回归次数</span>
     <ShadcnInput unstyled type="number" aria-label="回归轴次数" className="pd-number-input"
       value={countText} min={1} max={12} step={1}
       onChange={e=>setCountText(e.target.value)}/>
   </div>
   <div className="pd-tool-group" style={{ display: "flex", gap: 10, alignItems: "center" }}>
    <span className="pd-label">行星返照星体</span>
    {RETURN_BODIES.map(body=><CheckboxField key={body} className="return-timeline-planet-toggle"
      ariaLabel={`回归轴${CN[body]||body}`} label={CN[body]||body} checked={selectedBodies.includes(body)}
      onChange={checked=>setSelectedBodies(old=>checked
       ?RETURN_BODIES.filter(n=>old.includes(n)||n===body)
       :old.filter(n=>n!==body))}/>)}
   </div>
  </div>
  {!validCount&&<p role="alert" style={{color:'var(--xy-danger)'}}>行星回归次数必须为1–12的整数。</p>}
  {selectedBodies.length===0&&<p role="status">至少选择一个回归星体。</p>}
  {!hasBirth&&<Status message="需要真实本命星盘才可计算个性化返照时间轴。"/>}
  {busy&&<Status message="正在推算真实返照交点和顺逆行多次过境…"/>}
  {error&&<p role="alert" style={{color:'var(--xy-danger)'}}>{error}</p>}
  {rows.length>0&&<><p className="return-timeline-extra-scroll-hint">左右滑动查看完整表格</p>
   <SharedTable density="compact" containerProps={{"className":"desktop-table-container","style":{maxHeight:530,overflow:"auto"},"tabIndex":0,"role":"region","aria-label":"其他行星返照表"}} className="xuanyu-pd-pixel-table">
    <thead><tr><th>星体</th><th>第几回</th><th>精确时刻</th><th>顺逆多次过境</th></tr></thead>
    <tbody>{rows.map((r, rIdx)=><tr key={r.body+"-"+r.which} className={rIdx % 2 === 1 ? 'odd-row' : ''}>
     <th>{CN[r.body]||r.body}</th><td>{r.which}</td>
     <td>{r.date} {r.time}{r.estimated?"（仅周期中心估计，非精确过境）":""}</td>
     <td>{r.passes.length>1?r.passes.map(p=>
       <p key={p.pass} style={{margin:'2px 0'}}>第{p.pass}次：{p.date} {p.time}{p.retrograde?"（逆行）":""}</p>
     ):r.passes[0]?.retrograde?"逆行":"单过"}</td>
    </tr>)}</tbody>
   </SharedTable>
  </>}
 </section>;
}
