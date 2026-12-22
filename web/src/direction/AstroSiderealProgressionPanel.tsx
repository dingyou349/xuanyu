import { Table as SharedTable } from "@/components/ui/table";
import { TechniqueSkeleton } from "../components/workbench/TechniqueSkeleton";
import { Input as ShadcnInput } from "@/components/ui/input";
import { Button as ShadcnButton } from "@/components/ui/button";
/** Sidereal (zodiacal=1) secondary/tertiary/minor progressions, mirroring the
 * Windows original /astroextra/progressions with ayanamsa and target
 * date/time. Replaces the previously hard-coded Vimshottari rows.
 */
import {useEffect,useMemo,useRef,useState} from "react";
import {FieldSelect} from "../components/shared/FieldSelect";
import {RadioGroup, RadioGroupItem} from "../components/ui/radio-group";
import {activeState} from "../components/shared/stateClass";
import {ResponsiveWorkbench} from "../components/workbench/ResponsiveWorkbench";
import {civilInputDateToSlash} from "../platform/calendar/civilCalendar";
import {AstroReturnComparisonWheel,type ReturnComparisonChart} from "./AstroReturnComparisonWheel";
import {ReturnMobilePositions} from "./ReturnMobilePositions";
import {useAstroChartDisplay} from "./useAstroChartDisplay";
import {buildVerifiedAstroRadix,chartZoneCurrentCivil} from '../renderers/astro/astroOriginalRadixParams';
import type {AstroCivilStep} from '../renderers/astroSettings/astroCivilStep';
import {ASTRO_SIDEREAL_AYANAMSA_OPTIONS} from '../renderers/astroSettings/astroOriginalSettingsOptions';
import {ayanamsaParamOf,canonicalAyanamsa,validateSiderealAyanamsa} from '../renderers/astroSettings/astroCustomAyanamsa';
import {loadMinorVariant, progressionToday, saveMinorVariant} from './progressionSettings';
import {useProgressionSnapshot} from './useProgressionSnapshot';
import {buildComparisonWheelSettings,loadVerifiedNativeChart,loadVerifiedProgressions,mobileDisplayProps,PROGRESSION_CN,shiftDirectionCivilTime} from './directionPanelHelpers';
import {DirectionMobileQuickTimeBar} from './DirectionMobileQuickTimeBar';
import {useCompactViewport} from '../hooks/useCompactViewport';
import {ProgressionAspectControls} from './DirectionSharedControls';
import {progressionSpeed} from './progressionPosition';
import {PROGRESSION_MINOR_VARIANTS,ProgressionTimeControls} from './ProgressionSideControls';
import {fmtDegree} from '../ai/original/astro/astroExtraFmt';
import {ORIGINAL_PROGRESSION_DEFAULT_ASPECTS,originalProgressionSelection}
 from "./astroProgressionAspectsOriginal";
import {asOptionalRecord,asRecord,asString,extractRawChart,type DirectionChartLike,type DirectionParamsLike} from "./directionTypes";

interface Props{chartParams?:DirectionParamsLike;chart?:DirectionChartLike;}
type Position={id:string;lon:number;sign:string;signlon:number;speed?:number;lonspeed?:number|null;retrograde?:boolean};
type Aspect={a:string;b:string;aspect:number;orb:number};
interface ProgResponse{ageDays:number;zodiacal?:string;siderealAyanamsa?:string;ayanamsaValue?:number;
 methods:Array<{method:string;label:string;jd:number;
  progressedDate:{date:string;time:string;timeFull?:string};
  positions:Position[];aspectsToNatal:Aspect[]}>;}
type LoadState<T>={key:string;status:"loading"|"ready"|"error";value?:T;error?:string};
const CN=PROGRESSION_CN;
const GLYPH:Record<number,string>={0:"☌",60:"⚹",90:"□",120:"△",180:"☍"};
const ASP_CN:Record<number,string>={0:"合",60:"六合",90:"刑",120:"拱",180:"冲"};
const METHODS=[{key:"secondary",label:"二次推运 (Secondary)"},{key:"tertiary",label:"三次推运 (Tertiary)"},
 {key:"minor",label:"小推运 (Minor)"}];
// 47 original Swiss SIDM enums + request-level SIDM_USER, shared with natal.
export function AstroSiderealProgressionPanel({chart,chartParams}:Props){
 const display=useAstroChartDisplay();
 const phone=useCompactViewport("(max-width: 767px)");
 const [quickStep,setQuickStep]=useState<AstroCivilStep>("1y");
 const chartRec=asRecord(chart);
 const cpRec=asRecord(chartParams);
 const [targetDate,setTargetDate]=useState(()=>progressionToday(cpRec.zone??asRecord(chartRec.params).zone));
 const [targetTime,setTargetTime]=useState("12:00");
 const [variant,setVariant]=useState<string>(loadMinorVariant);
 const [orb,setOrb]=useState("1.5");
 const [aspects,setAspects]=useState<number[]>(()=>[
  ...ORIGINAL_PROGRESSION_DEFAULT_ASPECTS]);
 const [additionalAspects,setAdditionalAspects]=useState("");
 const base=asOptionalRecord(chartRec.params)??asOptionalRecord(asRecord(chartRec.result).params)??{};
 const baseOpts=asRecord(base.options);
 const [ayanamsa,setAyanamsa]=useState(canonicalAyanamsa(ayanamsaParamOf(base)??'lahiri'));
 const [userAyanT0,setUserAyanT0]=useState(String(base.userAyanT0??baseOpts.userAyanT0??''));
 const [userAyanDeg,setUserAyanDeg]=useState(String(base.userAyanDeg??baseOpts.userAyanDeg??''));
 const custom=useMemo(()=>{
  try {return {values:validateSiderealAyanamsa(1,ayanamsa,userAyanT0,userAyanDeg),error:''};}
  catch(e){return {values:null,error:e instanceof Error?e.message:String(e)};}
 },[ayanamsa,userAyanT0,userAyanDeg]);
 const aspectOptions=useMemo(()=>{
  try{return {value:originalProgressionSelection(aspects,orb.trim()===""?NaN:Number(orb),additionalAspects),error:""};}
  catch(e){return {value:null,error:e instanceof Error?e.message:String(e)};}
 },[aspects,orb,additionalAspects]);
 const [method,setMethod]=useState("secondary");
 const [progress,setProgress]=useState<LoadState<ProgResponse>|null>(null);
 const [siderealNatal,setSiderealNatal]=useState<LoadState<DirectionChartLike>|null>(null);
 const [wheel,setWheel]=useState<LoadState<DirectionChartLike>|null>(null);
 const [progressRetry,setProgressRetry]=useState(0);
 const previousProgressRetry=useRef(progressRetry);
 const [natalRetry,setNatalRetry]=useState(0);
 const [wheelRetry,setWheelRetry]=useState(0);
 const natal=extractRawChart(chart);
 const verified=useMemo(()=>buildVerifiedAstroRadix(chart,asOptionalRecord(chartParams)),
  [chart,chartParams]);
 const birth=asString(base.birth).trim().split(/[ T]/);
 const params=useMemo(()=>{
  const lat=cpRec.lat??base.lat??base.latitude;
  const lon=cpRec.lon??base.lon??base.longitude;
  return {
   ...base,...cpRec,
   date:civilInputDateToSlash(asString(cpRec.date||base.date||birth[0])),
   time:asString(cpRec.time||base.time||birth[1]),
   zone:asString(cpRec.zone||base.zone),
   lat,lon,
   hsys:cpRec.hsys??base.hsys,
   zodiacal:1,siderealAyanamsa:ayanamsa,
   ...(custom.values||{}),
  };
 },[chart,chartParams,ayanamsa,custom]);
 const valid=verified.hasBirth&&!!natal&&!!params.date&&!!params.time
  &&!!String(params.zone||'').trim()&&params.lat!==undefined
  &&params.lon!==undefined&&String(params.lat).trim()!==''
  &&String(params.lon).trim()!=='';
 // Compare request identities during render, before effects run, so a
 // previous person's chart or a previous zodiac can never flash on screen.
 const sourceId=asString(chartRec.calculationId)||undefined;
 const natalKey=JSON.stringify([params,sourceId??null]);
 const requestKey=JSON.stringify([natalKey,targetDate,targetTime,variant,aspectOptions.value]);
 const readyForProgress=valid&&!custom.error&&!!aspectOptions.value;
 const data=readyForProgress&&progress?.key===requestKey&&progress.status==="ready"
  ?progress.value??null:null;
 const natalChart=valid&&!custom.error&&siderealNatal?.key===natalKey&&siderealNatal.status==="ready"
  ?siderealNatal.value:null;
 const group=data?.methods.find(m=>m.method===method);
 const wheelKey=group?JSON.stringify([requestKey,method,group.progressedDate]):"";
 const progressedChart=wheelKey&&wheel?.key===wheelKey&&wheel.status==="ready"?wheel.value:null;
 const progressError=readyForProgress&&progress?.key===requestKey&&progress.status==="error"?progress.error||"推运计算失败":"";
 const natalError=valid&&!custom.error&&siderealNatal?.key===natalKey&&siderealNatal.status==="error"?siderealNatal.error||"未知错误":"";
 const wheelError=wheelKey&&wheel?.key===wheelKey&&wheel.status==="error"?wheel.error||"未知错误":"";
 const busy=readyForProgress&&(!progress||progress.key!==requestKey||progress.status==="loading");
 const error=custom.error||aspectOptions.error||progressError;
 const snapshotParams=useMemo(()=>({...params,targetDate,targetTime,minorVariant:variant,...(aspectOptions.value||{})}),
  [params,targetDate,targetTime,variant,aspectOptions.value]);
 useProgressionSnapshot({module:'vedicprog',chart,requestKey,ready:readyForProgress,data,
  requestParams:snapshotParams,targetDate,targetTime,variant,method});
 useEffect(()=>{
  let gone=false;
  if(!readyForProgress||!aspectOptions.value)return()=>{gone=true};
  setProgress({key:requestKey,status:"loading"});
  const bypass=progressRetry!==previousProgressRetry.current;
  previousProgressRetry.current=progressRetry;
  loadVerifiedProgressions<ProgResponse>(sourceId,{...params,targetDate,targetTime,
   minorVariant:variant,...aspectOptions.value},bypass).then(res=>{
   if(!gone)setProgress({key:requestKey,status:"ready",value:res});
  }).catch(e=>{if(!gone)setProgress({key:requestKey,status:"error",
   error:e instanceof Error?e.message:String(e)});});
  return()=>{gone=true};
 },[readyForProgress,params,targetDate,targetTime,variant,aspectOptions,requestKey,progressRetry,sourceId]);
 useEffect(()=>{
  let gone=false;
  if(!valid||custom.error)return()=>{gone=true};
  setSiderealNatal({key:natalKey,status:"loading"});
  loadVerifiedNativeChart(sourceId,params,"恒星本命盘",{emptyError:"星历返回的本命盘为空"})
   .then(c=>{if(!gone)setSiderealNatal({key:natalKey,status:"ready",value:c});})
   .catch(e=>{if(!gone)setSiderealNatal({key:natalKey,status:"error",
    error:e instanceof Error?e.message:String(e)});});
  return()=>{gone=true};
 },[valid,custom.error,params,natalKey,natalRetry,sourceId]);
 useEffect(()=>{
  let gone=false;
  const t=group?.progressedDate;
  if(!group||!t||!wheelKey)return()=>{gone=true};
  setWheel({key:wheelKey,status:"loading"});
  const wheelName=`恒星制${METHODS.find(m=>m.key===method)?.label||""}推运盘`;
  loadVerifiedNativeChart(sourceId,{...params,date:civilInputDateToSlash(t.date),time:t.timeFull||t.time,
   birth:`${civilInputDateToSlash(t.date)} ${t.timeFull||t.time}`},wheelName,{emptyError:"星历返回的推运盘为空"})
   .then(c=>{if(!gone)setWheel({key:wheelKey,status:"ready",value:c});})
   .catch(e=>{if(!gone)setWheel({key:wheelKey,status:"error",
    error:e instanceof Error?e.message:String(e)});});
  return()=>{gone=true};
 },[method,group,params,wheelKey,wheelRetry,sourceId]);
 const retry=()=>{
  setProgressRetry(n=>n+1);
  if(natalError)setNatalRetry(n=>n+1);
  if(wheelError)setWheelRetry(n=>n+1);
 };
 const banner = <div className="sub-panel-banner"><h3>恒星推运</h3>
   <p>本命与推运盘使用同一恒星黄道和所选岁差制式。</p></div>;
 const controls = <><div data-workbench-settings="" className="progression-side-controls">
    <ProgressionTimeControls title="恒星推运" date={targetDate} time={targetTime} zone={params.zone}
      onTime={(date,time)=>{setTargetDate(date);setTargetTime(time);}} onConfirm={retry}/>
   </div>
   <div className="xuanyu-pd-toolbar" style={{ marginBottom: 12 }}>
    <div className="pd-tool-group swiss-option-group">
      <span className="pd-label">小推运月长</span>
      <FieldSelect ariaLabel="小推运月长算法" selectClassName="swiss-select" value={variant}
        options={PROGRESSION_MINOR_VARIANTS}
        onChange={value=>{saveMinorVariant(value);setVariant(value);}}/>
    </div>
    <ProgressionAspectControls prefix="恒星推运" legend="五相" orb={orb} onOrbChange={setOrb}
     aspects={aspects} onAspectsChange={setAspects} additionalAspects={additionalAspects} onAdditionalChange={setAdditionalAspects}/>
    <div className="pd-tool-group swiss-option-group">
      <span className="pd-label">岁差制式</span>
      <FieldSelect ariaLabel="岁差制式" selectClassName="swiss-select" value={ayanamsa}
        options={ASTRO_SIDEREAL_AYANAMSA_OPTIONS} onChange={setAyanamsa}/>
    </div>
    {ayanamsa==='user'&&<>
     <div className="pd-tool-group">
       <span className="pd-label">历元JD</span>
       <ShadcnInput unstyled aria-label="恒星推运自定义岁差参考历元JD" className="pd-number-input" type="number" step="any"
         value={userAyanT0} onChange={e=>setUserAyanT0(e.target.value)}/>
     </div>
     <div className="pd-tool-group">
       <span className="pd-label">基准角度</span>
       <ShadcnInput unstyled aria-label="恒星推运自定义岁差基准角度" className="pd-number-input" type="number" step="any"
         value={userAyanDeg} onChange={e=>setUserAyanDeg(e.target.value)}/>
     </div>
    </>}
   </div></>;
 const status = <>{data?.zodiacal==="Sidereal"&&<p role="note" style={{fontSize:12,margin:'8px 0',color:'var(--xy-accent)'}}>生效岁差 {data.siderealAyanamsa}：
    {Number(data.ayanamsaValue||0).toFixed(5)}°（出生时刻值）</p>}
   {!valid&&<p role="status">{verified.reason||'缺少真实本命出生日期、时间、时区或经纬度，拒绝用默认值伪造恒星推运。'}</p>}
   {readyForProgress&&!error&&!natalError&&!wheelError&&(!data||!natalChart||!progressedChart)&&<TechniqueSkeleton layout="wheel" scope="stage" label="恒星推运" action="计算" />}
   {error&&<p role="alert" style={{color:'var(--xy-danger)'}}>{error}</p>}
   {natalError&&<p role="alert">恒星本命盘计算失败：{natalError}</p>}
   {wheelError&&<p role="alert">恒星推运盘计算失败：{wheelError}</p>}
   {(progressError||natalError||wheelError)&&<ShadcnButton unstyled type="button" onClick={retry}>重试排盘</ShadcnButton>}</>;
 const methods = <RadioGroup<string> aria-label="推运流派" className="xy-tabs flex" value={method} onValueChange={setMethod}>
  {METHODS.map(item=><RadioGroupItem key={item.key} value={item.key} variant="segment" nativeButton
   className={activeState(method===item.key)} render={<button type="button"/>}>{item.label}</RadioGroupItem>)}
 </RadioGroup>;
 const summary = group && <p style={{fontSize:12,margin:'8px 0',color:'var(--xy-text-secondary)'}}>{METHODS.find(item=>item.key===method)?.label} · 推运时刻 <strong>{group.progressedDate.date} {group.progressedDate.timeFull||group.progressedDate.time}</strong>
      （本命时区）；出生后 {Number(data?.ageDays).toFixed(2)} 天，共 {group.positions.length} 项真实推运点。</p>;
 const mobilePositions = natalChart && progressedChart && <ReturnMobilePositions view="doublechart" natal={natalChart} returned={progressedChart}
        second={null} returnInside={false} returnLabelOverride="推运盘"
        {...mobileDisplayProps(display)}/>;
 const wheelView = group && <>{natalChart&&progressedChart?<div aria-label="恒星制推运星盘"
       style={{width:"100%",maxWidth:650,margin:"0 auto 14px"}}>
       <AstroReturnComparisonWheel natal={natalChart as ReturnComparisonChart} frameChart={natalChart as ReturnComparisonChart}
        returned={progressedChart as ReturnComparisonChart} returnInside={false} insideLabel="推运" outsideLabel="本命"
        title="推运双盘"
        chartInfo={{params:{...params,...(asOptionalRecord(asRecord(asRecord(natalChart).result).params)??asOptionalRecord(asRecord(natalChart).params)??{}),
         zodiacal:1,name:undefined,pos:undefined,cityName:undefined},date:''}}
        {...buildComparisonWheelSettings(display)}/>

      </div>:!natalError&&!wheelError&&<p role="status">正在计算恒星推运双盘…</p>}</>;
 const tables = group && <>
      <SharedTable density="compact" containerProps={{"className":"desktop-table-container","role":"region","aria-label":"推运位置表横向滚动区","tabIndex":0,"style":{maxHeight:300,overflow:"auto",marginBottom:14}}} className="xuanyu-pd-pixel-table" aria-label="恒星制推运位置">
       <thead>
        <tr><th>推运点</th><th>落座</th><th>黄经</th><th>速度</th></tr>
       </thead>
       <tbody>{group.positions.map((p, idx)=>{const speed=progressionSpeed(p);return <tr key={p.id} className={idx % 2 === 1 ? 'odd-row' : ''}>
        <th>{CN[p.id]||p.id}</th><td>{fmtDegree(p)}</td>
        <td>{Number(p.lon).toFixed(6)}°</td>
        <td>{speed===null?"—":`${speed.toFixed(5)}°/日${p.retrograde||speed<0?" R":""}`}</td>
       </tr>})}</tbody>
      </SharedTable>
     
     
      <SharedTable density="compact" containerProps={{"className":"desktop-table-container","role":"region","aria-label":"推运相位表横向滚动区","tabIndex":0,"style":{maxHeight:300,overflow:"auto"}}} className="xuanyu-pd-pixel-table" aria-label="恒星制推运对本命相位">
       <thead>
        <tr><th>推运星</th><th>相位</th><th>本命星</th><th>误差</th></tr>
       </thead>
       <tbody>{group.aspectsToNatal.map((a,i)=><tr key={i} className={i % 2 === 1 ? 'odd-row' : ''}>
        <th>{CN[a.a]||a.a}</th><td>{GLYPH[a.aspect]||a.aspect} {ASP_CN[a.aspect]||`${a.aspect}°`}</td>
        <td>{CN[a.b]||a.b}</td><td>{Number(a.orb).toFixed(3)}°</td>
       </tr>)}</tbody>
      </SharedTable>
     </>;
 const moveQuick=(dir:1|-1)=>{try{const next=shiftDirectionCivilTime(targetDate,targetTime,quickStep,dir);setTargetDate(next.date);setTargetTime(next.time.slice(0,5));}catch{/* keep draft */}};
 const nowQuick=()=>{try{const next=chartZoneCurrentCivil(new Date(),params.zone||"+08:00");setTargetDate(next.date);setTargetTime(next.time.slice(0,5));}catch{/* keep draft */}};
 const stage = <div className="sidereal-mobile-stage">
  <h2>恒星推运</h2>{status}{wheelView}
  {phone&&<DirectionMobileQuickTimeBar label="恒星推运" valueText={targetDate} step={quickStep} busy={busy} onMove={moveQuick} onNow={nowQuick} onStepChange={setQuickStep}/>}
  {summary}
 </div>;
 return <section className="technique-sub-panel direction-sidereal-progression" aria-label="恒星制推运盘" aria-busy={busy}>
  <ResponsiveWorkbench title="恒星推运" className="sidereal-workbench" overlayClassName="direction-sidereal-overlay"
   settings={<div className="sidereal-mobile-settings">{banner}{methods}{controls}
    {(custom.error||aspectOptions.error)&&<p role="alert">{custom.error||aspectOptions.error}</p>}</div>}
   stage={stage} details={<div className="sidereal-mobile-results">{mobilePositions}<p>左右滑动查看完整表格</p>{tables}</div>}
   detailsLabel="结果" showDetails={Boolean(group)}
   desktopContent={<>{banner}{controls}{status}{data&&<>{methods}{group&&<div>{summary}{wheelView}{mobilePositions}{tables}</div>}</>}</>}/>
 </section>;
}
