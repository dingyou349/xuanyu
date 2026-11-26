import {useEffect,useMemo,useRef,useState} from 'react';
import {DIRECTED_FIGURES_SETTINGS_EVENT} from './directedFigureSettings';
import {parseCivilInputDate,astroYear,displayYear,civilLastDayOfMonth} from '../platform/calendar/civilCalendar';
import {buildVerifiedAstroRadix,chartZoneCurrentCivil} from '../renderers/astroOriginalRadixParams';
import {shiftAstroCivilTime,type AstroCivilStep} from '../renderers/astroSettings/astroCivilStep';
import {DISPLAY_PLANETS,DISPLAY_ASPECTS,DISPLAY_OUTER_ASPECTS,showChartDegrees} from '../renderers/astroSettings/chartDisplayStore';
import {invalidateTechniqueSnapshot,saveTechniqueSnapshot} from '../ai/techniqueSnapshots';
import {sourceSignature} from '../ai/sourceIdentity';
import {buildPredictiveSnapshotText} from '../ai/original/predictive/predictiveAiSnapshot';
import {natalChatObjFrom,timedPredictiveSnapshotParams} from '../ai/original/predictive/panelAdapters';
import {AstroReturnComparisonWheel} from './AstroReturnComparisonWheel';
import {ReturnMobilePositions} from './ReturnMobilePositions';
import {useAstroChartDisplay} from './useAstroChartDisplay';
import {predictiveNatalEra} from './AstroPredictiveDateControls';
import {TimedPredictiveControls} from './TimedPredictiveControls';
import {XQSelect} from '../components/xq-ui';
import {ResponsiveWorkbench} from '../components/workbench/ResponsiveWorkbench';
import {useCompactViewport} from '../pages/home/useCompactViewport';
import {PredictiveAspectTable} from './PredictiveAspectTable';
import './TimedPredictiveV3132.css';
import {invokeAstroPredictiveNative} from './astroPredictiveNativeRpc';
import {loadDirectionCalculation} from './directionCalculationCache';
import {transitOrbDefault,useTransitOrb} from './transitOrbFollow';
import type {TimedPredictiveSession} from './timedPredictiveSession';

const orbs=[0.5,1,1.5,2,2.5,3,4,5];
const settingsKey='horosa.direction.settings.v1';
function settings(){try{return JSON.parse(localStorage.getItem(settingsKey)||'{}')?.values||{};}catch{return {};}}
function saveNode(value:boolean){try{const old=JSON.parse(localStorage.getItem(settingsKey)||'{}');localStorage.setItem(settingsKey,JSON.stringify({...old,v:1,values:{...old.values,nodeRetrograde:value}}));window.dispatchEvent(new Event(DIRECTED_FIGURES_SETTINGS_EVENT));}catch{/* optional storage */}}
const zoneValid=(v:string)=>/^[+-](?:0[0-9]|1[0-3]):[0-5][0-9]$|^[+-]14:00$/.test(v);
const timeValid=(v:string)=>/^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(v);

export function AstroSolarArcOriginalPanel({chart,chartParams,savedSession,onSessionChange}:{chart?:any;chartParams?:any;savedSession?:TimedPredictiveSession;onSessionChange?:(session:TimedPredictiveSession)=>void}){
 const phone=useCompactViewport('(max-width: 767px)');
 const radix=useMemo(()=>buildVerifiedAstroRadix(chart,chartParams),[chart,chartParams]);
 const initialZone=String(radix.params.zone||'+00:00');
 const [initial]=useState(()=>{
  let now;try{now=chartZoneCurrentCivil(new Date(),initialZone);}catch{now=chartZoneCurrentCivil(new Date(),'+00:00');}
  const birth=String(chart?.params?.birth||chart?.params?.date||'').split(' ')[0];
  return radix.hasBirth&&birth===now.date?shiftAstroCivilTime(now.date,now.time,'1d',1):now;
 });
 // Revisiting this tab invokes the desktop hook, which applies the current
 // form and restores the natal zone before recalculating.
 const [date,setDate]=useState(savedSession?.date??initial.date),[time,setTime]=useState(savedSession?.time??initial.time),[zone,setZone]=useState(initialZone);
 const [step,setStep]=useState<AstroCivilStep>(savedSession?.step??'4m');
 const [orb,setOrb,onOrbFollow]=useTransitOrb('solararc',()=>{const v=savedSession?.orb??transitOrbDefault();return Number.isFinite(v)&&v>0?v:1;});
 const [node,setNode]=useState(()=>savedSession?.node??(settings().nodeRetrograde===true));
 const [applied,setApplied]=useState(()=>({date,time:time.slice(0,5),zone:initialZone,ad:predictiveNatalEra(radix.params),orb,node,revision:(savedSession?.applied.revision??-1)+1}));
 onOrbFollow.current=value=>setApplied(previous=>({...previous,orb:value,revision:previous.revision+1}));
 const [lastChart,setLastChart]=useState(savedSession?.chart??chart);
 if(lastChart!==chart){const z=String(chartParams?.zone||chart?.params?.zone||'+00:00');setLastChart(chart);setZone(z);setApplied({date,time:time.slice(0,5),zone:z,ad:predictiveNatalEra(radix.params),orb,node,revision:applied.revision+1});}
 const sessionCallback=useRef(onSessionChange);sessionCallback.current=onSessionChange;
 useEffect(()=>{sessionCallback.current?.({date,time,zone,step,orb,node,applied,chart});},[date,time,zone,step,orb,node,applied,chart]);
 const valid=!!parseCivilInputDate(date)&&timeValid(time)&&zoneValid(zone)&&Number.isFinite(orb)&&orb>0;
 const previousAppliedRevision=useRef(applied.revision);
 const [result,setResult]=useState<{data:any;key:string;sourceKey:string}|null>(null);
 const [error,setError]=useState<{key:string;message:string}|null>(null);
 // A changed time, place, or person cannot reuse the last derived chart.
 // Calculation settings can change for the same person while the old chart remains visible.
 const sourceKey=JSON.stringify([chart?.calculationId??null,radix.params.date,radix.params.time,radix.params.zone,radix.params.lat,radix.params.lon]);
 const key=JSON.stringify([chart?.calculationId??null,radix.params,radix.hasBirth,applied]);
 const canRequest=radix.hasBirth&&!!parseCivilInputDate(applied.date)&&timeValid(applied.time)&&zoneValid(applied.zone)&&Number.isFinite(applied.orb)&&applied.orb>0;
 const native=canRequest&&result?.key===key?result.data:null;
 const displayed=canRequest&&result?.sourceKey===sourceKey?result.data:null;
 const currentError=error?.key===key?error.message:'';
 const updating=canRequest&&!native&&!currentError;
 useEffect(()=>{
  let cancelled=false;
  if(!canRequest)return()=>{cancelled=true;};
  const datetime=`${applied.date} ${applied.time}`;
  const bypass=applied.revision!==previousAppliedRevision.current;
  previousAppliedRevision.current=applied.revision;
  const request={method:'solar_arc',params:{...radix.params,datetime,ad:applied.ad,targetDate:applied.date,targetTime:applied.time,dirZone:applied.zone,asporb:applied.orb,nodeRetrograde:applied.node}};
  loadDirectionCalculation(chart?.calculationId,'predictive:solar_arc',request,
   ()=>invokeAstroPredictiveNative<any>('astro_predictive_native',request),
   {bypass,cacheable:data=>Array.isArray(data?.chart?.objects)&&data.chart.objects.length>0})
   .then(data=>{if(!cancelled){
    if(!Array.isArray(data?.chart?.objects)){setError({key,message:'计算结果缺少星体位置'});return;}
    setResult({data,key,sourceKey});
    // The reference parses a successful minute-only revisit back as :00.
    if(applied.time.length===5)setTime(current=>current.slice(0,5)===applied.time?`${applied.time}:00`:current);
   }})
   .catch(e=>{if(!cancelled)setError({key,message:e instanceof Error?e.message:String(e)});});
  return()=>{cancelled=true;};
 },[key,canRequest,chart?.calculationId]);
 const natal=useMemo(()=>natalChatObjFrom(chart),[chart]);
 const natalLabels=useMemo(()=>({...natal,lots:chart?.result?.lots||chart?.lots||[]}),[chart,natal]);
 const display=useAstroChartDisplay();
 const wheel=useMemo(()=>displayed?{result:{chart:{objects:displayed.chart.objects,houses:natal.chart?.houses||[]},lots:displayed.lots||[]}}:null,[displayed,natal]);
 useEffect(()=>{
  if(!native){invalidateTechniqueSnapshot('solararc',sourceSignature(chart));return;}
  const snapshotParams=timedPredictiveSnapshotParams(natal,radix.params,applied);
  saveTechniqueSnapshot('solararc',buildPredictiveSnapshotText(natal,snapshotParams,native,'solararc'),{tab:'solararc',sourceSignature:sourceSignature(chart)});
 },[native,natal,radix,applied,chart]);
 const apply=(changes:Partial<typeof applied>={})=>{const next={date,time,zone,ad:applied.ad,orb,node,revision:applied.revision+1,...changes};const target=parseCivilInputDate(next.date);if(target&&timeValid(next.time)&&zoneValid(next.zone)){if(changes.date!==undefined||changes.time!==undefined||changes.zone!==undefined)next.ad=target.year<0?-1:1;setApplied(next);}};
 const move=(direction:1|-1)=>{try{
  let v=shiftAstroCivilTime(date,time,step,direction);const current=parseCivilInputDate(date);
  if(current&&(step==='1mo'||step==='1y')){const total=astroYear(current.year)*12+current.month-1+(step==='1mo'?direction:direction*12),year=displayYear(Math.floor(total/12)),month=((total%12)+12)%12+1;
   if(current.day>civilLastDayOfMonth(year,month)){const next=total+1,y=displayYear(Math.floor(next/12)),m=((next%12)+12)%12+1;v={...v,date:`${y<0?'-':''}${String(Math.abs(y)).padStart(4,'0')}-${String(m).padStart(2,'0')}-01`};}}
  setDate(v.date);setTime(v.time);apply({date:v.date,time:v.time});
 }catch{/* invalid input stays editable */}};
 const now=()=>{try{const v=chartZoneCurrentCivil(new Date(),zone);setDate(v.date);setTime(v.time);apply({date:v.date,time:v.time});}catch{/* invalid zone */}};
 const feedback=<>
  {!radix.hasBirth&&<p role="status">{radix.reason}</p>}
  {radix.hasBirth&&!canRequest&&<p role="alert">目标日期、时间、时区或容许度无效。</p>}
  {updating&&<p role="status">{displayed?'太阳弧盘更新中，当前显示上次结果。':'正在计算太阳弧盘…'}</p>}
  {currentError&&<p role="alert">太阳弧未取数：{currentError}{displayed?'，当前显示上次结果。':''}</p>}
 </>;
 const stage=<div className="profection-wheel xy-chart-side-stage">{wheel&&<>
   <AstroReturnComparisonWheel natal={displayed?.natalChart||chart} frameChart={chart} returned={wheel} returnInside={false} insideLabel="太阳弧" outsideLabel="本命" title="太阳弧双盘" referenceGlyphs referenceLayout fillDesktopCanvas showDerivedPoints includeLots chartFlags={display.flags} chartInfo={{params:radix.params,date:displayed?.date||''}} visibleObjects={[...display.planets,...display.lots]} showPointDegrees={showChartDegrees(display.flags)} showNatalAspects showAspectLines={display.flags.includes(DISPLAY_ASPECTS)} includeOuterAspects={display.flags.includes(DISPLAY_OUTER_ASPECTS)}/>
   <ReturnMobilePositions view="doublechart" natal={displayed?.natalChart||chart} returned={wheel} second={null} returnInside={false} returnLabelOverride="太阳弧盘" showPlanets={display.flags.includes(DISPLAY_PLANETS)} showDegrees={showChartDegrees(display.flags)} planets={display.planets} lots={display.lots}/>
  </>}
   {feedback}
  </div>;
 const controls=<section data-workbench-settings="" className="profection-side timed-predictive-side timed-workbench-settings xy-chart-side-settings" aria-label="太阳弧设置" aria-busy={updating}>
   <TimedPredictiveControls name="太阳弧" date={date} time={time} zone={zone} step={step} valid={valid}
    onMoment={next=>{setDate(next.date);setTime(next.time);setZone(next.zone);apply(next);}}
    onStep={setStep} onMove={move} onNow={now} onConfirm={()=>apply()}/>
   <div className="timed-predictive-settings">
    <div className="timed-predictive-option"><span>南北交逆移</span><XQSelect ariaLabel="太阳弧交点逆移" value={String(node)} onChange={value=>{const v=value==='true';setNode(v);saveNode(v);apply({node:v,date});}} options={[{value:'false',label:'否'},{value:'true',label:'是'}]}/></div>
    <div className="timed-predictive-option"><span>行运星与本命星交角容许度</span><XQSelect ariaLabel="太阳弧相位容许度" value={String(orb)} onChange={selected=>{const value=Number(selected);setOrb(value);apply({orb:value,date});}} options={[...(!orbs.includes(orb)?[{value:String(orb),label:`${orb}度`,disabled:true}]:[]),...orbs.map(v=>({value:String(v),label:`${v}度`}))]}/></div>
   </div>
   {phone&&feedback}
  </section>;
 const aspects=<div className="timed-predictive-content timed-workbench-details xy-chart-side-results">
   <div className="timed-predictive-card"><h4>相位</h4><PredictiveAspectTable result={displayed} natal={natalLabels} label="太阳弧对本命相位" moverTitle="弧推星"/></div>
  </div>;
 return <ResponsiveWorkbench loadingSkeleton={{ layout: "wheel" }} initialLoading={updating&&!displayed} loadingLabel="太阳弧盘" desktopColumns="chart-side-stacked" title="太阳弧" className="technique-sub-panel direction-profection timed-workbench"
  workspaceLabel="太阳弧" overlayClassName="timed-workbench-overlay" preserveStage detailsLabel="相位"
  settings={controls} stage={stage} details={aspects}/>;
}
