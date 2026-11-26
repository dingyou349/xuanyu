import { Table as SharedTable } from "@/components/ui/table";
import { Input as ShadcnInput } from "@/components/ui/input";
import { Button as ShadcnButton } from "@/components/ui/button";
import {useEffect,useMemo,useRef,useState} from 'react';
import {invalidateTechniqueSnapshot,saveTechniqueSnapshot} from '../ai/techniqueSnapshots';
import {sourceSignature} from '../ai/sourceIdentity';
import {buildAgePointSnapshotText} from '../ai/original/predictive/agePointSnapshot';
import {natalChatObjFrom} from '../ai/original/predictive/panelAdapters';
import {buildVerifiedAstroRadix} from '../renderers/astroOriginalRadixParams';
import {useCompactViewport} from '../pages/home/useCompactViewport';
import {invokeAstroPredictiveNative} from './astroPredictiveNativeRpc';
import {loadDirectionCalculation} from './directionCalculationCache';
import {XQSelect} from '../components/xq-ui/XQSelect';
import {ResponsiveWorkbench} from '../components/workbench/ResponsiveWorkbench';
import {TechniqueSkeleton} from '../components/workbench/TechniqueSkeleton';
import {AP_EVENTS,AP_METHODS,AP_SPANS,AP_YEARS,apAspectText,apSettingsLine,fmtAge,keyCrossings,
 loadAgePointSettings,rowAspects,saveAgePointSettings,type AgePointOptions} from './agePointOptions';
// @ts-expect-error Reference labels are provided by JavaScript.
import {AstroMsg,AstroTxtMsg} from '../renderers/astroClassical/astroText';

type AgeEvent={aspectTo:string;aspectAge?:number;age?:number;aspect?:number;aspectType?:number;side?:string;date?:string};
type AgeRow={age:number;date?:string;apLon:number;sign:string;signlon:number;house:number;cuspCrossing:boolean;aspectTo?:string|null;aspectAge?:number;aspects?:AgeEvent[]};
type AgeResult={asc:number;kochCusps:number[];maxAge:number;settings?:AgePointOptions;points:AgeRow[];crossings:AgeEvent[]};
const planets=['Sun','Moon','Mercury','Venus','Mars','Jupiter','Saturn'];
const fullPoints=[...planets,'Uranus','Neptune','Pluto','North Node','Pars Fortuna','Asc','MC','Desc','IC'];
const name=(id:string)=>AstroTxtMsg[id]||id;
const glyph=(id:string)=>AstroMsg[id]||name(id);
const hasLongitude=(p:any)=>p?.lon!==null&&p?.lon!==undefined&&String(p.lon).trim()!==''&&Number.isFinite(Number(p.lon));

export function AstroAgePointOriginalPanel({chart,chartParams}:{chart?:any;chartParams?:any}){
 const compact=useCompactViewport();
 const [opts,setOpts]=useState<AgePointOptions>(loadAgePointSettings);
 const [age,setAge]=useState(26);
 const [ageText,setAgeText]=useState('26');
 const [yearsOpen,setYearsOpen]=useState(false);
 const ageInput=useRef<HTMLInputElement>(null);
 const selectedYear=useRef<HTMLButtonElement>(null);
 const [stored,setStored]=useState<{key:string;data:AgeResult}|null>(null);
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 const verified=useMemo(()=>buildVerifiedAstroRadix(chart,chartParams),[chart,chartParams]);
 const params=useMemo(()=>{
  const c=chart?.result?.chart||chart?.chart||{};
  const objects=[...(Array.isArray(c.objects)?c.objects:[]),...(Array.isArray(c.angles)?c.angles:[])]
   .map((p:any)=>hasLongitude(p)?{...p,lon:Number(p.lon)}:p);
  const asc=objects.find((p:any)=>p?.id==='Asc'&&hasLongitude(p));
  return {...verified.params,...opts,natalAsc:asc?Number(asc.lon):undefined,natalObjects:objects};
 },[chart,verified,opts]);
 const ids=opts.apEvents==='full'?fullPoints:planets;
 const available=verified.hasBirth&&Number.isFinite(params.natalAsc)&&ids.every(id=>params.natalObjects.some((p:any)=>p?.id===id&&hasLongitude(p)));
 const requestKey=useMemo(()=>JSON.stringify([params,chart?.calculationId]),[params,chart?.calculationId]);
 const data=available&&stored?.key===requestKey?stored.data:null;
 const natal=useMemo(()=>{
  const result=natalChatObjFrom(chart),p=result.params;
  return p.birth||!p.date?result:{...result,params:{...p,birth:`${p.date.replace(/\//g,'-')} ${p.time||''}`.trim()}};
 },[chart]);

 useEffect(()=>{
  let gone=false;
  invalidateTechniqueSnapshot('agepoint',sourceSignature(chart));setStored(null);setError('');
  if(!available){setBusy(false);return()=>{gone=true;};}
  setBusy(true);
  const request={method:'agepoint',params};
  loadDirectionCalculation(chart?.calculationId,'predictive:agepoint',request,
   ()=>invokeAstroPredictiveNative<AgeResult>('astro_predictive_native',request),
   {cacheable:value=>Array.isArray(value?.points)&&value.points.length>0&&Array.isArray(value.crossings)})
   .then(result=>{if(!gone)setStored({key:requestKey,data:result});})
   .catch(e=>{if(!gone)setError(String(e instanceof Error?e.message:e));})
   .finally(()=>{if(!gone)setBusy(false);});
  return()=>{gone=true;};
 },[available,params,requestKey]);
 useEffect(()=>{
  if(!data?.points?.length)return;
  const save=()=>{
   const text=buildAgePointSnapshotText(natal,data,opts);
   const saved=saveTechniqueSnapshot('agepoint',text,{tab:'agepoint',sourceSignature:sourceSignature(chart)});
   return saved?text:'';
  };
  save();
  const refresh=(event:Event)=>{const detail=(event as CustomEvent).detail;if(detail?.module==='agepoint')detail.snapshotText=save();};
  window.addEventListener('horosa:refresh-module-snapshot',refresh);
  return()=>window.removeEventListener('horosa:refresh-module-snapshot',refresh);
 },[data,natal,opts,chart]);
 function change<K extends keyof AgePointOptions>(key:K,value:AgePointOptions[K]){
  setOpts(previous=>{const next={...previous,[key]:value};saveAgePointSettings(next);return next;});
  if(key==='apMaxAge')setTargetAge(Math.min(age,Number(value)));
 }
 function setTargetAge(value:number){
  const next=Math.min(opts.apMaxAge,Math.max(0,Math.trunc(value)));
  setAge(next);setAgeText(String(next));
 }
 const points=data?.points||[],crossings=keyCrossings(data,points);
 const strongOnly=crossings.some((c:AgeEvent)=>[60,90,120].includes(Number(c.aspect)));
 const summary=strongOnly?crossings.filter((c:AgeEvent)=>Number(c.aspect)===0||Number(c.aspect)===180):crossings;
 const chosen=points.find(p=>p.age===age);
 useEffect(()=>{
  if(!yearsOpen)return;
  const frame=requestAnimationFrame(()=>selectedYear.current?.scrollIntoView?.({block:'center'}));
  return()=>cancelAnimationFrame(frame);
 },[yearsOpen]);
 const eventNode=(event:AgeEvent,i:number)=>{
  const aspect=event.aspect!==undefined?event.aspect:event.aspectType;
  const val=event.aspectAge!==undefined?event.aspectAge:event.age;
  return <span key={i} className="direction-agepoint-event" title={name(event.aspectTo)}>
   <span className="direction-agepoint-aspect">{apAspectText(aspect,event.side)}</span><span className="direction-agepoint-glyph" aria-label={name(event.aspectTo)}>{glyph(event.aspectTo)}</span>
   <span className="direction-agepoint-event-name" aria-hidden="true">{name(event.aspectTo)}</span>
   {Number.isFinite(Number(val))&&<span className="direction-agepoint-event-age">{fmtAge(val)}岁</span>}
  </span>;
 };
 const settingsPanel=<header data-workbench-settings="" className="balbillus-head">
   <h3>年龄推进点 <small>Age Point · 每宫 6 年、72 年一周</small></h3>
   <p>年龄点自上升点起逐宫顺行：Koch 宫档按各宫宽窄在 6 年里匀速走完一宫（宽宫走得快），等速档自上升每年 5°。年龄点经过本命点或其相位点的岁数为人生关键节点。</p>
   <div className="balbillus-controls">
    <div className="direction-selection-control"><span>推进方式</span><XQSelect ariaLabel="年龄推进点推进方式" selectClassName="direction-selection-trigger" value={opts.apMethod} options={[...AP_METHODS]} onChange={value=>change('apMethod',value)}/>
     {opts.apMethod==='koch'&&<span className="direction-agepoint-choice-description" aria-hidden="true">{AP_METHODS[0].label}</span>}</div>
    <div className="direction-selection-control"><span>事件</span><XQSelect ariaLabel="年龄推进点事件" selectClassName="direction-selection-trigger" value={opts.apEvents} options={[...AP_EVENTS]} onChange={value=>change('apEvents',value)}/></div>
    <div className="direction-selection-control"><span>年长</span><XQSelect ariaLabel="年龄推进点年长" selectClassName="direction-selection-trigger" value={opts.apYear} options={[...AP_YEARS]} onChange={value=>change('apYear',value)}/></div>
    <div className="direction-selection-control"><span>年限</span><XQSelect ariaLabel="年龄推进点年限" selectClassName="direction-selection-trigger" value={opts.apMaxAge} options={AP_SPANS.map(n=>({value:n,label:`${n} 岁`}))} onChange={value=>change('apMaxAge',value)}/></div>
   </div>
  </header>;
 const targetInput=<ShadcnInput unstyled ref={ageInput} aria-label="Huber 目标年龄" type="number" min={0} max={opts.apMaxAge} step={1} value={ageText}
  onChange={e=>{const value=e.target.value;setAgeText(value);if(value!==''&&Number.isFinite(Number(value)))setAge(Math.min(opts.apMaxAge,Math.max(0,Math.trunc(Number(value)))));}}
  onBlur={()=>setAgeText(String(age))}/>;
 const status=<>
  {!available&&<p role="status">{verified.reason||'缺少所选事件范围所需的真实本命点黄经，请先重排本命盘。'}</p>}
  {available&&!data&&!error&&<TechniqueSkeleton layout="wheel" scope="stage" label="年龄推进点" action="计算" />}
  {busy&&data&&<p role="status">正在计算年龄推进点和精确穿越岁数…</p>}
  {error&&<p role="alert">{error}</p>}
 </>;
 const crossingsPanel=summary.length>0&&<div className="direction-agepoint-crossings">
    <span>{strongOnly?'关键岁数（合 / 冲，精确穿越岁数；四分 / 三分 / 六合见下表）：':'关键岁数（精确穿越岁数）：'}</span>
    <div className="direction-agepoint-crossings-list">{summary.map(eventNode)}</div>
   </div>;
 const desktopResults=data&&<div className="direction-agepoint-content">
   {crossingsPanel}
   {compact&&chosen&&<p>出生上升黄经：{data.asc.toFixed(2)}°；{chosen.age} 岁：第 {chosen.house} 宫，{name(chosen.sign)} {chosen.signlon}°。</p>}
   
    <SharedTable density="compact" containerProps={{"className":"desktop-table-container direction-agepoint-table"}} className="horosa-pd-pixel-table"><thead><tr><th>年龄</th><th>日期</th><th>落座</th><th>宫</th><th>事件（穿越岁数）</th></tr></thead>
     <tbody>{points.map((p,i)=><tr key={p.age} className={i%2?'odd-row':''}>
      <th>{p.age} 岁</th><td>{p.date||'-'}</td><td><span className="direction-agepoint-sign" aria-label={name(p.sign)}>{glyph(p.sign)}</span>{p.signlon}°</td>
      <td>{p.house} 宫</td><td>{rowAspects(p).length?rowAspects(p).map(eventNode):'—'}</td>
     </tr>)}</tbody></SharedTable>
   
   <p className="direction-agepoint-note">{data.settings?`${apSettingsLine(data.settings)}；宫 = ${data.settings.apMethod==='koch'?'Koch 宫':'上升起等宫'}。`:''}</p>
  </div>;
 const mobileStage=<>
  <div className="direction-agepoint-mobile-summary"><h3>年龄推进点</h3><p>{AP_METHODS.find(item=>item.value===opts.apMethod)?.label} · {opts.apMaxAge} 岁</p></div>
  <div className="direction-agepoint-mobile-target">
   <label className="direction-agepoint-target">目标年龄 {targetInput}</label>
   <div><ShadcnButton unstyled type="button" aria-label="上一岁" disabled={age<=0} onClick={()=>setTargetAge(age-1)}>上一岁</ShadcnButton>
    <ShadcnButton unstyled type="button" aria-label="下一岁" disabled={age>=opts.apMaxAge} onClick={()=>setTargetAge(age+1)}>下一岁</ShadcnButton></div>
  </div>
  {status}
  {data&&chosen&&<section className="direction-agepoint-mobile-current" aria-label="年龄推进点当前结果" aria-live="polite">
   <h4>{chosen.age} 岁 <small>{chosen.date||'日期未知'}</small></h4>
   <div className="direction-agepoint-mobile-position"><span className="direction-agepoint-sign" aria-label={name(chosen.sign)}>{glyph(chosen.sign)}</span>
    <strong>{name(chosen.sign)} {chosen.signlon}°</strong><span>第 {chosen.house} 宫</span></div>
   <p>本年事件：{rowAspects(chosen).length?rowAspects(chosen).map(eventNode):'—'}</p>
   <p>出生上升黄经：{data.asc.toFixed(2)}°</p>
  </section>}
  {data&&!chosen&&<p role="status">暂无该年龄的结果。</p>}
 </>;
 const mobileYears=<div className="direction-agepoint-mobile-years">
  {crossingsPanel&&<details><summary>关键岁数</summary>{crossingsPanel}</details>}
  <h4>逐年结果</h4>
  {points.map(p=><ShadcnButton unstyled ref={p.age===age?selectedYear:undefined} type="button" key={p.age} aria-label={`选择 ${p.age} 岁`} aria-pressed={p.age===age}
   className="direction-agepoint-mobile-year" onClick={()=>{setTargetAge(p.age);setYearsOpen(false);}}>
   <span className="direction-agepoint-mobile-year-heading"><strong>{p.age} 岁</strong><span>{p.date||'-'}</span></span>
   <span>{name(p.sign)} {p.signlon}° · 第 {p.house} 宫</span>
   <span>事件：{rowAspects(p).length?rowAspects(p).map(eventNode):'—'}</span>
  </ShadcnButton>)}
  {data?.settings&&<p className="direction-agepoint-note">{apSettingsLine(data.settings)}；宫 = {data.settings.apMethod==='koch'?'Koch 宫':'上升起等宫'}。</p>}
 </div>;
 return <ResponsiveWorkbench title="年龄推进点" workspaceLabel="Huber Koch年龄推进点"
  className="technique-sub-panel direction-agepoint" overlayClassName="direction-agepoint-mobile-overlay"
  settings={settingsPanel} stage={mobileStage} details={mobileYears} detailsLabel="逐年表" showDetails={!!data}
  detailsOpen={yearsOpen} onDetailsOpenChange={setYearsOpen} detailsFinalFocus={()=>ageInput.current}
  desktopContent={<>{settingsPanel}{compact&&<label className="direction-agepoint-target">目标年龄 {targetInput}</label>}{status}{desktopResults}</>}/>;
}
