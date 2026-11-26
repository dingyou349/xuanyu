import { Table as SharedTable } from "@/components/ui/table";
import { Button as ShadcnButton } from "@/components/ui/button";
/**
 * Windows AstroPrenatalSyzygy / AstroExtraReturns, backed by the original
 * astroextra.py algorithms newly ported to native Swiss Ephemeris Rust.
 * Rejects web-only / missing natal input rather than generating approximate
 * zodiacal events from average periods.
 */
import {useEffect,useMemo,useRef,useState} from "react";
import {invalidateTechniqueSnapshot,saveTechniqueSnapshot} from "../ai/techniqueSnapshots";
import {sourceSignature} from "../ai/sourceIdentity";
import {buildPrenatalSyzygySnapshotText,signItemOfLon} from "../ai/original/astro/prenatalSyzygySnapshot";
import {fmtDegree,fmtNum} from "../ai/original/astro/astroExtraFmt";
import {natalChatObjFrom} from "../ai/original/predictive/panelAdapters";
import {calculatePrenatalChart as prenatalChart,rawPrenatalChart as rawChart} from "./prenatalChart";
import {invokeAstroPredictiveNative} from "./astroPredictiveNativeRpc";
import {loadDirectionCalculation} from "./directionCalculationCache";
import {AstroWheel} from "../renderers/AstroWheel";
import {buildVerifiedAstroRadix} from "../renderers/astroOriginalRadixParams";
import {bodyMeaning,meaningLabel,useAstroMeaningTooltip} from "../renderers/astro/AstroMeaningTooltip";
import {DISPLAY_ASPECTS,DISPLAY_OUTER_ASPECTS,DISPLAY_SU27,DISPLAY_SU28_TEXT,DISPLAY_ANGULAR_TRIAD,
 DISPLAY_CENTER_HOURS,DISPLAY_CENTER_RAMC,showChartDegrees,updateChartDisplay} from "../renderers/astroSettings/chartDisplayStore";
import {useAstroChartDisplay} from "./useAstroChartDisplay";
import {ReturnMobilePositions} from "./ReturnMobilePositions";
import {PrenatalPositionsTable} from "./PrenatalPositionsTable";
import {ResponsiveWorkbench} from "../components/workbench/ResponsiveWorkbench";
import {TechniqueSkeleton} from "../components/workbench/TechniqueSkeleton";
import {useWheelArt,writeWheelArt} from "../renderers/astroSettings/wheelArtStore";
// @ts-expect-error reference glyph and text maps
import {AstroMsg,AstroTxtMsg} from "../renderers/astroClassical/astroText";

type Params=Record<string,unknown>;
interface Props {chart?:any;chartParams?:Params;}
interface Syzygy {
 type:"new"|"full"|null;jd:number;datetime:string;date:string;time:string;
 sunLon:number;moonLon:number;daysBeforeBirth:number;
 hylegBody:"Sun"|"Moon";hylegDegree:number;hylegSign:string;hylegSignlon:number;
}
function useValidBirth({chart,chartParams}:Props){
 const {params,hasBirth}=useMemo(()=>buildVerifiedAstroRadix(chart,chartParams),
  [chart,chartParams]);
 return {params,available:hasBirth};
}
type SyzygyState={key:string;sourceKey:string;busy:boolean;syzygy:Syzygy|null;chart:any;params:Params;error:string};
const signDegree=(lon:unknown)=>lon===null||lon===undefined||lon===''||!Number.isFinite(Number(lon))
 ?'-':fmtDegree(signItemOfLon(lon));
export function AstroPrenatalSyzygyOriginalPanel(props:Props){
 const {params,available}=useValidBirth(props);
 const signature=sourceSignature(props.chart);
 const key=available?JSON.stringify([params,signature,props.chart?.calculationId]):'';
 // Display old results only while the same birth instant and place are being recalculated.
 const natalKey=available?JSON.stringify([params.date,params.time,params.zone,params.lat,params.lon]):'';
 const [state,setState]=useState<SyzygyState|null>(null);
 const [retry,setRetry]=useState(0);
 const lastRetry=useRef(retry);
 const currentKey=useRef(key);currentKey.current=key;
 const currentNatal=useRef(props.chart);currentNatal.current=props.chart;
 const refreshSequence=useRef(0),refreshInFlight=useRef(false),snapshotFresh=useRef(false);
 const display=useAstroChartDisplay();
 const wheelArt=useWheelArt();
 const meaning=useAstroMeaningTooltip();
 const {close}=meaning;
 const current=state?.key===key?state:null;
 const visible=available&&state?.sourceKey===natalKey?state:null;
 const syzygy=visible?.syzygy||null,chartResult=visible?.chart||null;
 const payload=chartResult?.result?.Result||chartResult?.result||chartResult?.Result||chartResult;
 const raw=rawChart(chartResult);
 const objects=Array.isArray(raw?.objects)?raw.objects:[];
 const houses=Array.isArray(raw?.houses)?raw.houses:[];
 const hasWheel=objects.some((o:any)=>typeof o?.lon==='number'&&Number.isFinite(o.lon))&&
  houses.length>=12&&houses.every((h:any)=>typeof h?.lon==='number'&&Number.isFinite(h.lon));
 const wheel=raw?{...chartResult,params:payload?.params||chartResult?.params||visible?.params||params,
  result:{...payload,chart:raw}}:null;
 const settings={wheelStyle:wheelArt,referencePalette:true,showPlanets:display.flags.includes(1),showHouses:true,showAngles:true,
  showCuspDegrees:display.flags.includes(32),referenceAngleLines:display.flags.includes(1)&&display.flags.includes(128),
  showBounds:display.flags.includes(1024),boundsColorWithSign:display.flags.includes(16),
  referencePointStyle:{colorWithSign:display.flags.includes(16),textForward:display.flags.includes(256)},
  outerDegreeTicks:display.flags.includes(2048),innerDegreeTicks:display.flags.includes(1)&&display.flags.includes(4096),
  showDegrees:showChartDegrees(display.flags),showSu27:display.flags.includes(DISPLAY_SU27),
  showSu28Text:display.flags.includes(DISPLAY_SU28_TEXT),showAngularTriad:display.flags.includes(DISPLAY_ANGULAR_TRIAD),
  showCenterHours:display.flags.includes(DISPLAY_CENTER_HOURS),showCenterRamc:display.flags.includes(DISPLAY_CENTER_RAMC),
  showAspectLines:display.flags.includes(DISPLAY_ASPECTS),
  referenceAspects:{enabled:display.aspects,includeOuter:display.flags.includes(DISPLAY_OUTER_ASPECTS)},
  visibleStars:display.planets,visibleLots:display.lots};
 const loadSyzygy=(bypass:boolean)=>{
  const request={method:'prenatal_syzygy',params};
  return loadDirectionCalculation(props.chart?.calculationId,'predictive:prenatal_syzygy',request,
   ()=>invokeAstroPredictiveNative<Syzygy>('astro_predictive_native',request),{bypass,cacheable:value=>
    (value?.type==='new'||value?.type==='full')&&!!value.date&&!!value.time});
 };
 const loadPrenatalChart=(found:Syzygy,bypass:boolean)=>loadDirectionCalculation(
  props.chart?.calculationId,'chart:prenatal_syzygy',{params,date:found.date,time:found.time},
  ()=>prenatalChart(params,found),{bypass,cacheable:value=>{
   const result=rawChart(value);
   return Array.isArray(result?.objects)&&result.objects.some((item:any)=>typeof item?.lon==='number'&&Number.isFinite(item.lon))&&
    Array.isArray(result.houses)&&result.houses.length>=12&&result.houses.every((item:any)=>typeof item?.lon==='number'&&Number.isFinite(item.lon));
  }});
 useEffect(()=>{
  let cancelled=false;
  const bypass=retry!==lastRetry.current;
  lastRetry.current=retry;
  refreshSequence.current++;refreshInFlight.current=false;snapshotFresh.current=false;
  invalidateTechniqueSnapshot('prenatalsyzygy',signature);
  close();
  if(!available)return()=>{cancelled=true;};
  setState(previous=>({key,sourceKey:natalKey,busy:true,
   syzygy:previous?.sourceKey===natalKey?previous.syzygy:null,
   chart:previous?.sourceKey===natalKey?previous.chart:null,
   params:previous?.sourceKey===natalKey?previous.params:params,error:''}));
  (async()=>{
   let found:Syzygy|null=null;
   try{
    found=await loadSyzygy(bypass);
    if(cancelled)return;
    if(!found||!found.type)throw Error("未能求得产前朔望（极区或星历不可用）。");
    // Keep the previous summary and wheel together until the new chart arrives.
    setState(previous=>previous?.key===key&&previous.chart?previous:
     {key,sourceKey:natalKey,busy:true,syzygy:found,chart:null,params,error:''});
    const full=await loadPrenatalChart(found,bypass);
    if(!cancelled){snapshotFresh.current=true;setState({key,sourceKey:natalKey,busy:false,syzygy:found,chart:full,params,error:''});}
   }catch(e){
    if(!cancelled){snapshotFresh.current=!!found?.type;setState({key,sourceKey:natalKey,busy:false,syzygy:found,chart:null,params,error:e instanceof Error?e.message:String(e)});}
   }
  })();
  return ()=>{cancelled=true;};
 },[available,key,retry,close]);
 useEffect(()=>{
  if(!current||current.busy||!syzygy?.type){invalidateTechniqueSnapshot('prenatalsyzygy',signature);return;}
  if(!snapshotFresh.current)return;
  const text=buildPrenatalSyzygySnapshotText(natalChatObjFrom(currentNatal.current),syzygy,raw?{chart:raw}:null);
  saveTechniqueSnapshot('prenatalsyzygy',text,{tab:'prenatalsyzygy',sourceSignature:signature});
 },[current,syzygy,raw,signature]);
 const ready=useRef(false);ready.current=!!current&&!current.busy&&!!syzygy?.type;
 useEffect(()=>{
  let disposed=false;
  const refresh=async(event:Event)=>{
   const detail=(event as CustomEvent).detail;
   if(detail?.module!=='prenatalsyzygy'||!available||!ready.current||refreshInFlight.current)return;
   const token=++refreshSequence.current;
   const valid=()=>!disposed&&currentKey.current===key&&refreshSequence.current===token;
   refreshInFlight.current=true;snapshotFresh.current=false;invalidateTechniqueSnapshot('prenatalsyzygy',signature);
   try{
    const found=await loadSyzygy(true);
    if(!valid())return;
    if(!found?.type){detail.snapshotText='';return;}
    let derived:any=null;
    try{derived=await loadPrenatalChart(found,true);}catch{/* Reference snapshot records a missing chart. */}
    if(!valid())return;
    const freshRaw=rawChart(derived);
    const text=buildPrenatalSyzygySnapshotText(natalChatObjFrom(currentNatal.current),found,freshRaw?{chart:freshRaw}:null);
    if(!text){detail.snapshotText='';return;}
    snapshotFresh.current=true;
    const saved=saveTechniqueSnapshot('prenatalsyzygy',text,{tab:'prenatalsyzygy',sourceSignature:sourceSignature(currentNatal.current)});
    detail.snapshotText=saved?text:'';
   }catch{
    if(valid())detail.snapshotText='';
   }finally{
    if(valid())refreshInFlight.current=false;
   }
  };
  window.addEventListener('horosa:refresh-module-snapshot',refresh);
  return()=>{disposed=true;refreshSequence.current++;refreshInFlight.current=false;window.removeEventListener('horosa:refresh-module-snapshot',refresh);};
 },[key,available]);
 const symbol=(id:string)=><span className="prenatal-glyph" {...meaning.trigger<HTMLSpanElement>(bodyMeaning(id),meaningLabel(id))}>
  <span aria-hidden="true">{AstroMsg[id]||AstroTxtMsg[id]||id}</span>
 </span>;
 const busy=available&&(!current||current.busy);
 const initialLoading=busy&&!chartResult&&!current?.error;
 const status=<>
  {!available&&<p role="status" className="prenatal-status">需要真实本命星盘与出生时刻，不能使用系统默认出生日期生成星历。</p>}
  {initialLoading&&<TechniqueSkeleton layout="wheel" scope="stage" label="产前朔望" action="计算" />}
  {busy&&chartResult&&<p role="status" className="prenatal-status">更新中…</p>}
  {current?.error&&<div className="prenatal-status"><p role="alert">{current.error}</p>
   <ShadcnButton unstyled type="button" onClick={()=>setRetry(value=>value+1)}>重试产前朔望</ShadcnButton></div>}
 </>;
 const wheelPanel=<div className="prenatal-wheel">
   {hasWheel?<div className="prenatal-chart" aria-label="产前朔望完整星盘">
    <AstroWheel chartData={wheel} settings={settings} onToggleAspectLines={enabled=>updateChartDisplay(DISPLAY_ASPECTS,enabled)} onCycleWheelStyle={writeWheelArt}/>
   </div>:
    !initialLoading&&<p role="status">求得产前朔望后显示完整盘</p>}
  </div>;
 const summary=<section className="prenatal-card" aria-label="产前朔望摘要">
    <h3>产前朔望</h3>
    {syzygy?.type?<><SharedTable density="compact" containerProps={{role:"region",tabIndex:0,"aria-label":"数据表，可横向滚动"}} className="horosa-pd-pixel-table"><thead><tr><th scope="col">项</th><th scope="col">值</th></tr></thead>
     <tbody><tr><th scope="row">类型</th><td>{syzygy.type==='new'?'朔（日月合）':'望（日月冲）'}</td></tr>
      <tr><th scope="row">时刻</th><td>{syzygy.datetime||'—'}</td></tr>
      <tr><th scope="row">出生前</th><td>{syzygy.daysBeforeBirth!=null?`${fmtNum(syzygy.daysBeforeBirth,2)} 天`:'—'}</td></tr></tbody></SharedTable>
     <div className="prenatal-luminaries"><div>{symbol('Sun')} 太阳 {signDegree(syzygy.sunLon)}</div>
      <div>{symbol('Moon')} 月亮 {signDegree(syzygy.moonLon)}</div></div></>:
     !busy&&<p>未能求得产前朔望（极区或星历不可用）。</p>}
   </section>;
 const hyleg=syzygy?.type&&<section className="prenatal-card" aria-label="产前朔望取度">
    <h3>取度（发光体）</h3><div className="prenatal-hyleg">
     <div>取度发光体：{symbol(syzygy.hylegBody)} <small>{syzygy.type==='new'?'朔→合相度':'望→地平之上发光体度'}</small></div>
     <div>取度：{fmtDegree({sign:syzygy.hylegSign,signlon:syzygy.hylegSignlon})}</div>
    </div>
   </section>;
 const positions=<PrenatalPositionsTable objects={objects} symbol={symbol}/>;
 const mobilePositions=hasWheel&&<ReturnMobilePositions view="singlechart" natal={null} returned={wheel} second={null} returnInside={false} referenceSquare={wheelArt!=='classic'}
    returnLabelOverride="产前朔望盘" showPlanets={wheelArt!=='classic'||settings.showPlanets} showDegrees={wheelArt!=='classic'||settings.showDegrees}
    showSu28Text={wheelArt==='classic'&&settings.showSu28Text} planets={display.planets} lots={display.lots}/>;
 const details=<div className="prenatal-details">{summary}{hyleg}{positions}</div>;
 const mobileDetails=<div className="prenatal-details">{summary}{hyleg}{mobilePositions}{positions}</div>;
 const stage=<>{status}{wheelPanel}{!initialLoading&&syzygy?.type&&<div className="prenatal-mobile-summary" data-testid="prenatal-mobile-summary">
  <span>{syzygy.type==='new'?'朔（日月合）':'望（日月冲）'}</span><strong>{syzygy.datetime||'—'}</strong>
  <span>出生前 {syzygy.daysBeforeBirth!=null?`${fmtNum(syzygy.daysBeforeBirth,2)} 天`:'—'}</span>
 </div>}</>;
 return <><ResponsiveWorkbench desktopColumns="chart-side" title="产前朔望" workspaceLabel="产前朔望瑞士星历"
  className="technique-sub-panel prenatal-panel" overlayClassName="prenatal-mobile-overlay"
  settings={null} showSettings={false} stage={stage} details={details} mobileDetails={mobileDetails}
  detailsLabel="资料" showDetails={Boolean(syzygy?.type)&&!initialLoading}
  desktopContent={<><div className="prenatal-stage">{status}{wheelPanel}</div>{!initialLoading&&details}</>}/>
  {meaning.tooltip}</>;
}
// [task-20 收尾] 多重回归面板已独立成文件（三体×N 回读数 + 快照落库）：
// web/src/direction/AstroExtraReturnsOriginalPanel.tsx（这里保留再导出，挂载点不变）。
export { AstroExtraReturnsOriginalPanel } from "./AstroExtraReturnsOriginalPanel";
