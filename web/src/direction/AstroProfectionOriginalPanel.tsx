import "@/styles/modules/direction/direction-styles";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {useEffect,useId,useMemo,useRef,useState} from 'react';
import {invalidateTechniqueSnapshot,saveTechniqueSnapshot} from '../ai/techniqueSnapshots';
import {sourceSignature} from '../ai/sourceIdentity';
import {buildPredictiveSnapshotText} from '../ai/original/predictive/predictiveAiSnapshot';
import {natalChatObjFrom,profectionParams,timedPredictiveSnapshotParams} from '../ai/original/predictive/panelAdapters';
import {deriveProfection,profectionDateTimesFromParams} from '../ai/original/astro/profectionSummary';
import {parseCivilInputDate} from '../platform/calendar/civilCalendar';
import {buildVerifiedAstroRadix,chartZoneCurrentCivil} from '../renderers/astro/astroOriginalRadixParams';
import {shiftAstroCivilTime,type AstroCivilStep} from '../renderers/astroSettings/astroCivilStep';
import {buildComparisonWheelSettings,mobileDisplayProps,returnOrbOptions,shiftDirectionCivilTime} from './directionPanelHelpers';
import {readDirectionSettings,writeDirectionSettings} from './directionSettingsStore';
import {AstroReturnComparisonWheel,type ReturnComparisonChart} from './AstroReturnComparisonWheel';
import {ReturnMobilePositions} from './ReturnMobilePositions';
import {useAstroChartDisplay} from './useAstroChartDisplay';
import {predictiveNatalEra} from './AstroPredictiveDateControls';
import {TimedPredictiveControls} from './TimedPredictiveControls';
import {DirectionTelemetryStrip} from './components/DirectionTelemetryStrip';
import {FieldSelect, ZodiacIcon} from '../components/shared';
import {ResponsiveWorkbench} from '../components/workbench/ResponsiveWorkbench';
import {useCompactViewport} from '../hooks/useCompactViewport';
import {PredictiveAspectTable} from './PredictiveAspectTable';
import {DirectionMobileQuickTimeBar} from './DirectionMobileQuickTimeBar';
import {invokeAstroPredictiveNative} from './astroPredictiveNativeRpc';
import {loadDirectionCalculation} from './directionCalculationCache';
import {transitOrbDefault,useTransitOrb} from './transitOrbFollow';
import {CLASSICAL_CN,SIGNS} from './astroClassicalTimeLordsOriginal';
import type {ProfectionGrain,ProfectionStart} from './astroClassicalDerivedOriginal';
import type {TimedPredictiveSession} from './timedPredictiveSession';
import type {SubmittedPredictiveTarget} from './submittedPredictiveTarget';
import {asOptionalRecord,asRecord,asString,asUnknownArray,type AstroPointObject,type DirectionChartLike,type DirectionParamsLike} from './directionTypes';
// @ts-expect-error original symbol and translated label maps
import {AstroMsg,AstroTxtMsg} from '../renderers/astroClassical/astroText';

interface ProfectionNativeResponse {
 date?: string;
 chart: { objects: AstroPointObject[]; aspects?: unknown[] };
 lots?: unknown[];
 natalChart?: DirectionChartLike;
 [key: string]: unknown;
}

const orbs=[-1,0.5,1,1.5,2,2.5,3,4,5];
const settings=readDirectionSettings;
const saveSettings=(value:Record<string,unknown>)=>writeDirectionSettings(value);
const zoneValid=(v:string)=>/^[+-](?:0[0-9]|1[0-3]):[0-5][0-9]$|^[+-]14:00$/.test(v);
const timeValid=(v:string)=>/^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(v);
const grainLabels={y:'年',m:'月',d:'日'};
const startLabels={asc:'上升',sect:'区分光',fortune:'福点',moon:'月亮',mc:'天顶'};

export type ProfectionSession=TimedPredictiveSession&{grain:ProfectionGrain;start:ProfectionStart};
export function AstroProfectionOriginalPanel({chart,chartParams,savedSession,onSessionChange,initialTarget}:{chart?:DirectionChartLike;chartParams?:DirectionParamsLike;savedSession?:ProfectionSession;onSessionChange?:(session:ProfectionSession)=>void;initialTarget?:SubmittedPredictiveTarget}){
 const chartRec=asRecord(chart);
 const chartResult=asRecord(chartRec.result);
 const calcId=asString(chartRec.calculationId)||undefined;
 const phone=useCompactViewport('(max-width: 767px)');
 const radix=useMemo(()=>buildVerifiedAstroRadix(chart,asOptionalRecord(chartParams)),[chart,chartParams]);
 const initialZone=initialTarget?.zone ?? String(radix.params.zone||'+00:00');
 const [initial]=useState(()=>{
  if(initialTarget)return initialTarget;
  let now;try{now=chartZoneCurrentCivil(new Date(),initialZone);}catch{now=chartZoneCurrentCivil(new Date(),'+00:00');}
  const cParams=asRecord(chartRec.params);
  const referenceDate=asString(cParams.birth||cParams.date).split(' ')[0];
  return radix.hasBirth&&referenceDate===now.date
   ?shiftAstroCivilTime(now.date,now.time,'1d',1):now;
 });
 const [date,setDate]=useState(savedSession?.date??initial.date),[time,setTime]=useState(savedSession?.time??initial.time);
 // The desktop tab hook reapplies the current natal zone and the edited form
 // whenever a visited tab is activated again.
 const [zone,setZone]=useState(initialZone),[step,setStep]=useState<AstroCivilStep>(savedSession?.step??'4m');
 const grainId=useId();
 const [grain,setGrain]=useState<ProfectionGrain>(()=>{const g=asString(savedSession?.grain??settings().profGrain);return (['y','m','d'] as const).includes(g as ProfectionGrain)?g as ProfectionGrain:'y';});
 const [start,setStart]=useState<ProfectionStart>(()=>{const s=asString(savedSession?.start??settings().profStart);return (['asc','sect','fortune','moon','mc'] as const).includes(s as ProfectionStart)?s as ProfectionStart:'asc';});
 const [orb,setOrb,onOrbFollow]=useTransitOrb('profection',()=>{const v=savedSession?.orb??transitOrbDefault();return Number.isFinite(v)&&(v>0||v===-1)?v:1;});
 const [node,setNode]=useState(()=>savedSession?.node??(settings().nodeRetrograde===true));
 const [applied,setApplied]=useState(()=>({date,time:initialTarget?time:time.slice(0,5),zone:initialZone,ad:predictiveNatalEra(radix.params),orb,node,revision:(savedSession?.applied.revision??-1)+1}));
 onOrbFollow.current=value=>setApplied(previous=>({...previous,orb:value,revision:previous.revision+1}));
 const [lastChart,setLastChart]=useState(savedSession?.chart??chart);
 if(lastChart!==chart){const z=asString(asRecord(chartParams).zone||asRecord(chartRec.params).zone)||'+00:00';setLastChart(chart);setZone(z);setApplied({date,time:time.slice(0,5),zone:z,ad:predictiveNatalEra(radix.params),orb,node,revision:applied.revision+1});}
 const sessionCallback=useRef(onSessionChange);sessionCallback.current=onSessionChange;
 useEffect(()=>{sessionCallback.current?.({date,time,zone,step,orb,node,applied,chart,grain,start});},[date,time,zone,step,orb,node,applied,chart,grain,start]);
 const valid=!!parseCivilInputDate(date)&&timeValid(time)&&zoneValid(zone)&&Number.isFinite(orb)&&(orb>0||orb===-1);
 const previousAppliedRevision=useRef(applied.revision);
 const [result,setResult]=useState<{data:ProfectionNativeResponse;key:string;sourceKey:string}|null>(null);
 const [error,setError]=useState<{key:string;message:string}|null>(null);
 // A changed time, place, or person cannot reuse the last derived chart.
 // Calculation settings can change for the same person while the old chart remains visible.
 const sourceKey=JSON.stringify([calcId??null,radix.params.date,radix.params.time,radix.params.zone,radix.params.lat,radix.params.lon]);
 const key=JSON.stringify([calcId??null,radix.params,radix.hasBirth,applied]);
 const canRequest=radix.hasBirth&&!!parseCivilInputDate(applied.date)&&timeValid(applied.time)&&zoneValid(applied.zone)&&Number.isFinite(applied.orb)&&(applied.orb>0||applied.orb===-1);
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
  const request={method:'profection',params:{...radix.params,datetime,ad:applied.ad,dirZone:applied.zone,asporb:applied.orb,nodeRetrograde:applied.node}};
  loadDirectionCalculation(calcId,'predictive:profection',request,
   ()=>invokeAstroPredictiveNative<ProfectionNativeResponse>('astro_predictive_native',request),
   {bypass,cacheable:data=>Array.isArray(data?.chart?.objects)&&data.chart.objects.length>0})
   .then(data=>{if(!cancelled){
    if(!Array.isArray(data?.chart?.objects)){setError({key,message:'计算结果缺少星体位置'});return;}
    setResult({data,key,sourceKey});
    // The reference parses a successful minute-only revisit back as :00.
    if(applied.time.length===5)setTime(current=>current.slice(0,5)===applied.time?`${applied.time}:00`:current);
   }})
   .catch(e=>{if(!cancelled)setError({key,message:e instanceof Error?e.message:String(e)});});
  return()=>{cancelled=true;};
 },[key,canRequest,calcId]);
 const natal=useMemo(()=>natalChatObjFrom(chart),[chart]);
 const natalLabels=useMemo(()=>({...natal,lots:asUnknownArray(chartResult.lots??chartRec.lots)}),[chartRec,chartResult,natal]);
 const summary=useMemo(()=>{
  if(!radix.hasBirth)return null;
  const {birthDt,targetDt}=profectionDateTimesFromParams({...radix.params,datetime:`${applied.date} ${applied.time}`,dirZone:applied.zone});
  return deriveProfection(birthDt,targetDt,grain,start,natal);
 },[radix,natal,applied,grain,start]);
 const display=useAstroChartDisplay();
 const wheel=useMemo(()=>displayed?{result:{chart:{objects:displayed.chart.objects,houses:natal.chart?.houses||[]},lots:displayed.lots||[]}}:null,[displayed,natal]);
 useEffect(()=>{
  if(!native||!summary||!chart){invalidateTechniqueSnapshot('profection',sourceSignature(chart));return;}
  const params=profectionParams(timedPredictiveSnapshotParams(natal,radix.params,applied),grain,start);
  saveTechniqueSnapshot('profection',buildPredictiveSnapshotText(natal,params,native,'profection'),{tab:'profection',grain,start,target:applied.date,sourceSignature:sourceSignature(chart)});
 },[native,summary,natal,radix,applied,grain,start,chart]);
 const apply=(changes:Partial<typeof applied>={})=>{const next={date,time,zone,ad:applied.ad,orb,node,revision:applied.revision+1,...changes};const target=parseCivilInputDate(next.date);if(target&&timeValid(next.time)&&zoneValid(next.zone)){if(changes.date!==undefined||changes.time!==undefined||changes.zone!==undefined)next.ad=target.year<0?-1:1;setApplied(next);}};
 const move=(direction:1|-1)=>{try{
  const v=shiftDirectionCivilTime(date,time,step,direction);
  setDate(v.date);setTime(v.time);apply({date:v.date,time:v.time});
 }catch{/* invalid input stays editable */}};
 const now=()=>{try{const v=chartZoneCurrentCivil(new Date(),zone);setDate(v.date);setTime(v.time);apply({date:v.date,time:v.time});}catch{/* invalid zone */}};
 const selectGrain=(value:ProfectionGrain)=>{setGrain(value);saveSettings({profGrain:value});};
 const grains:ProfectionGrain[]=['y','m','d'];
 const feedback=<>
  {!radix.hasBirth&&<p role="status">{radix.reason}</p>}
  {radix.hasBirth&&!canRequest&&<p role="alert">目标日期、时间、时区或容许度无效。</p>}
  {updating&&<p role="status">{displayed?'小限盘更新中，当前显示上次结果。':'正在计算小限盘…'}</p>}
  {currentError&&<p role="alert">小限法暂未计算成功：{currentError}{displayed?'，当前显示上次结果。':''}</p>}
 </>;
 const stage=<div className="profection-wheel xy-chart-side-stage">{wheel&&<>
   <AstroReturnComparisonWheel natal={(displayed?.natalChart||chart) as ReturnComparisonChart} frameChart={chart as ReturnComparisonChart} returned={wheel as ReturnComparisonChart} returnInside={false} insideLabel="小限" outsideLabel="本命" title="小限双盘" fillDesktopCanvas chartInfo={{params:radix.params,date:displayed?.date||''}} {...buildComparisonWheelSettings(display)}/>
   {phone&&<DirectionMobileQuickTimeBar label="小限" valueText={applied.date} step={step} busy={updating} onMove={move} onNow={now} onStepChange={setStep} badge={summary?<span><strong>{grainLabels[grain]}小限 · 第 {summary.house} 宫</strong> · 主星 {CLASSICAL_CN[summary.rulerId]||summary.rulerId}</span>:undefined}/>}
   <ReturnMobilePositions view="doublechart" natal={displayed?.natalChart||chart} returned={wheel} second={null} returnInside={false} returnLabelOverride="小限盘" {...mobileDisplayProps(display)}/>
  </>}{feedback}</div>;
 const controls=<section data-workbench-settings="" className="profection-side timed-predictive-side timed-workbench-settings xy-chart-side-settings" aria-label="小限设置" aria-busy={updating}>
   <TimedPredictiveControls name="小限" date={date} time={time} zone={zone} step={step} valid={valid}
    onMoment={next=>{setDate(next.date);setTime(next.time);setZone(next.zone);apply(next);}}
    onStep={setStep} onMove={move} onNow={now} onConfirm={()=>apply()}/>
   <div className="timed-predictive-settings">
    <div className="timed-predictive-option"><span>南北交逆移</span><FieldSelect ariaLabel="小限交点逆移" value={String(node)} onChange={value=>{const v=value==='true';setNode(v);saveSettings({nodeRetrograde:v});apply({node:v,date});}} options={[{value:'false',label:'否'},{value:'true',label:'是'}]}/></div>
    <div className="timed-predictive-option"><span>行运星与本命星交角容许度</span><FieldSelect ariaLabel="小限相位容许度" value={String(orb)} onChange={selected=>{const value=Number(selected);setOrb(value);apply({orb:value,date});}} options={returnOrbOptions(orb,orbs,orbs)}/></div>
   </div>
   {phone&&feedback}
  </section>;
 const details=<div className="timed-predictive-content timed-workbench-details xy-chart-side-results">
   {summary&&<DirectionTelemetryStrip ariaLabel="小限关键参数" items={[
     {label:'粒度',value:`${grainLabels[grain]}小限`},
     {label:'起算',value:startLabels[start]},
     {label:'主星',value:CLASSICAL_CN[summary.rulerId]||summary.rulerId,emphasis:true},
     {label:'宫位',value:`第 ${summary.house} 宫`},
     {label:'年龄',value:`满 ${summary.ageYears} 岁`},
   ]}/>}
   <div className="timed-predictive-summary"><h4 id={`${grainId}-title`}>小限摘要</h4>
    <Tabs unstyled value={grain} onValueChange={value=>{if(value==='y'||value==='m'||value==='d')selectGrain(value);}}
     render={<TabsList variant="segmented" shape="rounded" fill activateOnFocus aria-label="小限推进粒度" className="timed-predictive-grain"/>}>
     {grains.map(value=><TabsTrigger key={value} value={value} id={`${grainId}-${value}`} aria-controls={`${grainId}-panel`}>{grainLabels[value]}</TabsTrigger>)}
    </Tabs>
    <div className="timed-predictive-start"><FieldSelect<ProfectionStart> ariaLabel="小限起算点" value={start} onChange={v=>{setStart(v);saveSettings({profStart:v});}} options={[{value:'asc',label:'上升（默认）'},{value:'sect',label:'区分光（昼日夜月）'},{value:'fortune',label:'福点'},{value:'moon',label:'月亮'},{value:'mc',label:'天顶'}]}/></div>
    <div role="tabpanel" id={`${grainId}-panel`} aria-labelledby={`${grainId}-title ${grainId}-${grain}`} aria-label="小限摘要">{summary?<><p className="xy-telemetry-num">当前{grainLabels[grain]}小限（自{startLabels[start]}）：<ZodiacIcon sign={SIGNS[summary.signIdx]} size={15} /> {AstroTxtMsg[SIGNS[summary.signIdx]]||SIGNS[summary.signIdx]} · 第 {summary.house} 宫（自{startLabels[start]}起数）</p><p className="xy-telemetry-num">小限主星：{CLASSICAL_CN[summary.rulerId]||summary.rulerId}　满 {summary.ageYears} 岁{grain!=='y'&&`　当年第 ${summary.monthsIntoYear+1} 月`}</p>{grain!=='y'&&<p className="xy-telemetry-num">年级参照：{AstroTxtMsg[SIGNS[summary.yearSignIdx]]||SIGNS[summary.yearSignIdx]} · 第 {summary.yearHouse} 宫</p>}</>:<p>本命盘缺少所选起点黄经或真实出生日期，无法生成小限。</p>}</div>
   </div>
   <div className="timed-predictive-card"><h4>相位</h4><PredictiveAspectTable result={displayed} natal={natalLabels} label="小限对本命相位" moverTitle="小限星"/></div>
   </div>;
 return <ResponsiveWorkbench loadingSkeleton={{ layout: "wheel" }} initialLoading={updating&&!displayed} loadingLabel="小限盘" desktopColumns="chart-side-stacked" title="小限法" className="technique-sub-panel direction-profection timed-workbench"
  workspaceLabel="年度月度日小限多起点" overlayClassName="timed-workbench-overlay" preserveStage
  settings={controls} stage={stage} details={details}/>;
}
