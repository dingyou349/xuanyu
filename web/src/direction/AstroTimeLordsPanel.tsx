import { Table as SharedTable } from "@/components/ui/table";
import {useEffect,useMemo,useRef,useState,type ComponentProps} from 'react';
import {Button} from '@/components/ui/button';
import {FieldSelect} from '../components/shared/FieldSelect';
import {ResponsiveWorkbench} from '../components/workbench/ResponsiveWorkbench';
import {AstroWheel} from '../renderers/astro/AstroWheel';
import {buildVerifiedAstroRadix,chartZoneCurrentCivil} from '../renderers/astro/astroOriginalRadixParams';
import {civilInputDateToSlash,parseCivilInputDate} from '../platform/calendar/civilCalendar';
import {shiftAstroCivilTime,type AstroCivilStep} from '../renderers/astroSettings/astroCivilStep';
import {DISPLAY_ASPECTS,DISPLAY_OUTER_ASPECTS,showChartDegrees} from '../renderers/astroSettings/chartDisplayStore';
import {calculateChartNative} from '../platform/tauriBridge';
import {sourceSignature} from '../ai/sourceIdentity';
import {invalidateTechniqueSnapshot,saveTechniqueSnapshot} from '../ai/techniqueSnapshots';
import {buildTimeLordSnapshot,validTimeLordResult,type TimeLordResult} from '../ai/timeLordSnapshot';
import {directedFigureSettingsFingerprint} from './directedFigureSettings';
import {TimedPredictiveControls} from './TimedPredictiveControls';
import {invokeAstroPredictiveNative} from './astroPredictiveNativeRpc';
import {loadDirectionCalculation} from './directionCalculationCache';
import {useRefreshModuleSnapshot} from './useDirectionSnapshot';
import {useAstroChartDisplay} from './useAstroChartDisplay';
import {LABELS,METHODS,OPTIONS,pointName,readTimeLordSettings,requestFields,saveTimeLordSettings,signs,timeLordFields} from './timeLordOptions';
import {asOptionalRecord,asRecord,asString,type DirectionChartLike,type DirectionParamsLike} from './directionTypes';

type Row={lord?:string;sub?:string;sign?:number;startAge?:number;endAge?:number;start?:string;end?:string;children?:Row[];
 age?:number;date?:string;point?:string;aspect?:number;side?:string;at?:number;day?:number;afterDays?:number;arc?:number};
type Result=TimeLordResult;
const age=(n:unknown)=>typeof n==='number'&&Number.isFinite(n)?`${n.toFixed(2)} 岁`:'—';
const dateOnly=(v:unknown)=>String(v||'—').split(' ')[0];
const longitude=(v:unknown)=>typeof v==='number'&&Number.isFinite(v)?`${signs[Math.floor(((v%360)+360)%360/30)]} ${(((v%360)+360)%360%30).toFixed(2)}°`:'—';
const lord=(r:Row)=>r.sign!==undefined?`${signs[r.sign]||'未知'}（${pointName(r.lord)}）`:r.sub?`${pointName(r.lord)}／${pointName(r.sub)}`:pointName(r.lord);
const eventName=(r:Row)=>`${pointName(r.point)}${r.aspect===undefined?'':` ${({0:'合',60:'六合',90:'刑',120:'拱',180:'冲'} as Record<number,string>)[r.aspect]||`${r.aspect}°`}${r.side?`（${r.side==='S'?'左':'右'}）`:''}`}`;

export function AstroTimeLordsPanel({chart,chartParams}:{chart?:DirectionChartLike;chartParams?:DirectionParamsLike}){
 const {params,hasBirth}=useMemo(()=>buildVerifiedAstroRadix(chart,asOptionalRecord(chartParams)),[chart,chartParams]);
 const calcId=asString(asRecord(chart).calculationId)||undefined;
 const [settings,setSettings]=useState(readTimeLordSettings);
 const settingsRef=useRef(settings);settingsRef.current=settings;
 const [moment,setMoment]=useState(()=>{try{return {...chartZoneCurrentCivil(new Date(),String(params.zone)),time:'12:00:00'};}catch{return {date:new Date().toISOString().slice(0,10),time:'12:00:00'};}});
 const [step,setStep]=useState<AstroCivilStep>('4m'),[retry,setRetry]=useState(0),[open,setOpen]=useState<number|null>(null);
 const [detailsOpen,setDetailsOpen]=useState(false);
 const [state,setState]=useState<{key:string;result:Result|null;error:string}|null>(null);
 const [moon,setMoon]=useState<{key:string;index:number;chart:DirectionChartLike}|null>(null),[moonError,setMoonError]=useState('');
 const seq=useRef(0),moonSeq=useRef(0),lastRetry=useRef(retry),tableBox=useRef<HTMLDivElement>(null),display=useAstroChartDisplay();
 const fields=requestFields(settings),source=sourceSignature(chart);
 const settingsFingerprint=directedFigureSettingsFingerprint(['timelords'],settings);
 const valid=hasBirth&&!!parseCivilInputDate(moment.date)&&/^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(moment.time);
 const key=JSON.stringify([params,fields,moment.date,moment.time,source,calcId,retry]);
 const keyRef=useRef(key);keyRef.current=key;
 const result=valid&&state?.key===key?state.result:null;
 const error=state?.key===key?state.error:'';
 const updating=valid&&!result&&!error;
 const update=(name:string,value:string)=>{invalidateTechniqueSnapshot('timelords',source);
  const next={...settingsRef.current,[name]:value};settingsRef.current=next;setSettings(next);saveTimeLordSettings(next);
  setOpen(null);setMoon(null);setMoonError('');};
 useEffect(()=>{
  const token=++seq.current,bypass=retry!==lastRetry.current;lastRetry.current=retry;
  invalidateTechniqueSnapshot('timelords',source);
  setOpen(null);setMoon(null);setMoonError('');moonSeq.current++;
  if(!valid)return;
  const request={method:'timelords',params:{...params,...fields,targetDate:civilInputDateToSlash(moment.date),targetTime:moment.time}};
  loadDirectionCalculation(calcId,'predictive:timelords',request,
   ()=>invokeAstroPredictiveNative<Result>('astro_predictive_native',request),{bypass,cacheable:value=>validTimeLordResult(value,settings.method)})
   .then(value=>{if(token!==seq.current||keyRef.current!==key)return;if(!validTimeLordResult(value,settings.method))throw Error('时主轮转结果不完整');
    setState({key,result:value,error:''});
    saveTechniqueSnapshot('timelords',buildTimeLordSnapshot(chart,value,settings),{tab:'timelords',sourceSignature:source,settingsFingerprint});})
   .catch(e=>{if(token===seq.current&&keyRef.current===key)setState({key,result:null,error:e instanceof Error?e.message:String(e)});});
  return()=>{seq.current++;};
 },[key,valid]);
 useRefreshModuleSnapshot('timelords',detail=>{
  if(result&&keyRef.current===key){
   const text=buildTimeLordSnapshot(chart,result,settings);
   if(saveTechniqueSnapshot('timelords',text,{tab:'timelords',sourceSignature:source,settingsFingerprint}))detail.snapshotText=text;
  }
 },[result,chart,source,key,settingsFingerprint]);
 useEffect(()=>{
  if(!result||result.currentIndex<0||result.method==='moondays')return;
  const frame=requestAnimationFrame(()=>{
   const box=tableBox.current,row=box?.querySelector<HTMLElement>('tr[aria-current="true"]');
   if(!box||!row||!box.clientHeight)return;
   const boxRect=box.getBoundingClientRect();
   const ratio=boxRect.height?box.offsetHeight/boxRect.height:1;
   const delta=(row.getBoundingClientRect().top-boxRect.top)*ratio;
   const header=box.querySelector('thead')?.offsetHeight||0;
   if(delta<header+8||delta>box.clientHeight-40)box.scrollTop=Math.max(box.scrollTop+delta-Math.max(header,box.clientHeight/3),0);
  });
  return()=>cancelAnimationFrame(frame);
 },[result,detailsOpen]);
 const now=()=>{try{setMoment(chartZoneCurrentCivil(new Date(),String(params.zone)));}catch{/* Invalid natal zone is shown below. */}};
 const move=(direction:1|-1)=>{try{const value=shiftAstroCivilTime(moment.date,moment.time,step,direction);setMoment(previous=>({...previous,...value}));}catch{/* Invalid civil time is shown below. */}};
 const selected=open!==null&&result?.rows[open]?open:(result?.currentIndex??-1);
 const selectedRow=selected>=0?result?.rows[selected]:undefined;
 const toggleMoon=async(index:number,row:Row)=>{
  const token=++moonSeq.current;
  if(moon?.key===key&&moon.index===index){setMoon(null);setMoonError('');return;}
  const [date,time]=String(row.date||'').split(' ');
  if(!date||!time){setMoonError('该事件缺少有效时刻');return;}
  setMoon(null);setMoonError('');
  try{const value=await calculateChartNative<DirectionChartLike>({kind:'astrology',name:'月亮日盘',fullAstrology:true,params:{...params,date:date.replaceAll('-','/'),time}});
   if(token===moonSeq.current&&keyRef.current===key)setMoon({key,index,chart:value});
  }catch(e){if(token===moonSeq.current&&keyRef.current===key)setMoonError(`无法读取月亮日星盘：${e instanceof Error?e.message:String(e)}`);}
 };
 const wheel=moon?.key===key?moon.chart:chart;
 const wheelSettings={referencePalette:true,showPlanets:display.flags.includes(1),showHouses:true,showAngles:true,
  showDegrees:showChartDegrees(display.flags),showAspectLines:display.flags.includes(DISPLAY_ASPECTS),
  referenceAspects:{enabled:display.aspects,includeOuter:display.flags.includes(DISPLAY_OUTER_ASPECTS)},visibleStars:display.planets,visibleLots:display.lots};
 const method=METHODS.find(item=>item[0]===settings.method)||METHODS[0];
 const controls=<><TimedPredictiveControls name="时主轮转" title="时主轮转" subtitle={result?.startLord?`起始星 ${pointName(result.startLord)}`:undefined}
  description={method[2]} date={moment.date} time={moment.time} zone={String(params.zone||'')} zoneCaption="本盘时区" showZone={false} showTime={settings.method!=='moondays'}
  step={step} valid={valid} onMoment={setMoment} onStep={setStep} onMove={move} onNow={now} onConfirm={()=>setRetry(v=>v+1)}/>
  <div className="directed-figure-controls">{['method',...timeLordFields(settings)].map(name=><div className="directed-figure-control" key={name}>
   <span>{LABELS[name]}</span><FieldSelect ariaLabel={`时主轮转${LABELS[name]}`} value={settings[name]} options={OPTIONS[name==='movingYear'?'yearType':name]} onChange={value=>update(name,value)}/>
  </div>)}</div>{result?.polar&&<p>极圈内斜升不单调，上升时档已改按度数。</p>}</>;
 const status=!hasBirth?<p role="status">需要真实本命盘及完整出生时刻、时区和经纬度。</p>:!valid?<p role="alert">请输入有效的民用日期和时间。</p>:
  error?<p role="alert">{error} <Button unstyled type="button" onClick={()=>setRetry(v=>v+1)}>重试</Button></p>:updating?<p role="status">正在计算时主轮转…</p>:null;
 const periods=result?.kind==='periods'&&<div className="directed-figure-tables"><section className="directed-figure-card"><h3>期表 <small>共 {result.rows.length} 段</small></h3>
  <SharedTable stickyHeader density="compact" containerProps={{"ref":tableBox,"className":"directed-figure-table","role":"region","aria-label":"期表滚动区","tabIndex":0}} aria-label="时主轮转期表"><thead><tr><th>主</th><th>起</th><th>起始日</th><th>结束日</th></tr></thead><tbody>
   {result.rows.map((row,i)=><tr key={i} aria-current={i===result.currentIndex?'true':undefined} data-opened={open===i?'true':undefined}><th>{row.children?.length?<Button unstyled type="button" onClick={()=>setOpen(i)}>{lord(row)}</Button>:lord(row)}</th><td>{age(row.startAge)}</td><td>{dateOnly(row.start)}</td><td>{dateOnly(row.end)}</td></tr>)}
  </tbody></SharedTable></section>{selectedRow?.children?.length&&<section className="directed-figure-card"><h3>子段 <small>{lord(selectedRow)}</small></h3>
   <SharedTable stickyHeader density="compact" containerProps={{"className":"directed-figure-table","role":"region","aria-label":"子段滚动区","tabIndex":0}} aria-label="时主轮转子段"><thead><tr><th>主</th><th>起始日</th><th>结束日</th></tr></thead><tbody>{selectedRow.children.map((row,i)=><tr key={i}><th>{lord(row)}</th><td>{dateOnly(row.start)}</td><td>{dateOnly(row.end)}</td></tr>)}</tbody></SharedTable></section>}</div>;
 const events=result?.kind==='events'&&<section className="directed-figure-card"><h3>{settings.method==='moondays'?'月亮日':'事件'} <small>共 {result.rows.length} 件</small></h3><>
  {settings.method==='moondays'?<SharedTable stickyHeader density="compact" containerProps={{ref:tableBox,className:"directed-figure-table",role:"region","aria-label":"事件表滚动区",tabIndex:0}} aria-label="时主轮转月亮日"><thead><tr><th>第几日</th><th>月亮到</th><th>生后天数</th><th>时刻</th></tr></thead><tbody>{result.rows.map((row,i)=><tr key={i}><th><Button unstyled type="button" onClick={()=>void toggleMoon(i,row)}>{moon?.key===key&&moon.index===i?'返回本命盘':`查看第 ${row.day} 日星盘`}</Button></th><td>{longitude(row.at)}</td><td>{row.afterDays?.toFixed(2)}</td><td>{row.date}</td></tr>)}</tbody></SharedTable>:
  <SharedTable stickyHeader density="compact" containerProps={{ref:tableBox,className:"directed-figure-table",role:"region","aria-label":"事件表滚动区",tabIndex:0}} aria-label="时主轮转事件表"><thead><tr><th>年龄</th><th>日期</th><th>点</th><th>位置</th></tr></thead><tbody>{result.rows.map((row,i)=><tr key={i} aria-current={i===result.currentIndex?'true':undefined}><td>{age(row.age)}</td><td>{dateOnly(row.date)}</td><th>{eventName(row)}</th><td>{longitude(row.at)}</td></tr>)}</tbody></SharedTable>}</>{moonError&&<p role="alert">{moonError}</p>}</section>;
 const stage=<div className="time-lord-wheel m-auto w-full max-w-[680px] min-w-0 max-[767px]:max-w-[520px]" aria-label="时主轮转星盘">{wheel?<AstroWheel chartData={wheel as ComponentProps<typeof AstroWheel>['chartData']} settings={wheelSettings}/>:<p>起盘后显示本命盘。</p>}<div className="time-lord-mobile-status hidden max-[767px]:block">{status}{moonError&&<p role="alert">{moonError}</p>}</div></div>;
 const results=<section className="time-lord-results min-w-0" aria-label="时主轮转结果区">{result&&settings.method!=='moondays'&&<p>目标：{result.target||`${moment.date} ${moment.time}`} {result.pastEnd?' · 已超过列表范围':''}</p>}{periods}{events}</section>;
 return <ResponsiveWorkbench title="时主轮转" workspaceLabel="时主轮转面板" className="technique-sub-panel directed-figures time-lord-panel" desktopColumns="chart-side"
  settings={<div className="directed-figure-side timed-predictive-side">{controls}</div>} stage={stage} details={results} detailsLabel="结果" showDetails={Boolean(result)} detailsOpen={detailsOpen} onDetailsOpenChange={setDetailsOpen}
  desktopContent={<>{stage}<aside className="directed-figure-side timed-predictive-side" aria-label="时主轮转设置与结果">{controls}{status}{results}</aside></>}/>;
}
