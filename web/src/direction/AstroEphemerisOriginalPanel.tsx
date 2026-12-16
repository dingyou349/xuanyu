import { RefreshCw } from "lucide-react";
import { Table as SharedTable } from "@/components/ui/table";
import { TechniqueSkeleton } from "../components/workbench/TechniqueSkeleton";
import { LiquidTabIndicator } from "@/components/ui/liquid-tab-indicator";
import { Input as ShadcnInput } from "@/components/ui/input";
import { Button as ShadcnButton } from "@/components/ui/button";
import { RESPONSIVE_QUERIES } from "@/design/breakpoints";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { EphemerisMobileCards, type EphemerisMobileCardItem } from "./components/EphemerisMobileCards";
/** Desktop ephemeris: one source response for the four original views. */
import {useCallback,useEffect,useRef,useState} from 'react';
import {invokeUniversalBackendRpc} from '../platform/tauriBridge';
import {loadDirectionCalculation} from './directionCalculationCache';
import {chartZoneCurrentCivil} from '../renderers/astro/astroOriginalRadixParams';
import {astroSymbol,fmtDegree,fmtNum} from '../renderers/astroClassical/AstroExtraCommon.jsx';
import {CLASSICAL_GLOBALS_EVENT,classicalGlobalValue} from '../renderers/astroClassical/classicalChartGlobals.js';
import {buildEphemerisSnapshotText,ephemerisLimitsText} from '../ai/original/astro/ephemerisSnapshot';
import {ephemerisPosition} from '../ai/original/astro/ephemerisPosition';
import {natalChatObjFrom} from '../ai/original/predictive/panelAdapters';
import {saveTechniqueSnapshot} from '../ai/techniqueSnapshots';
import {sourceSignature} from '../ai/sourceIdentity';
import {readDirectionSettings,writeDirectionSettings} from './directionSettingsStore';
import {useAsyncDirectionSnapshot} from './useDirectionSnapshot';
import {FieldSelect} from '../components/shared/FieldSelect';
import {ResponsiveWorkbench} from '../components/workbench/ResponsiveWorkbench';
import {parseCivilInputDate} from '../platform/calendar/civilCalendar';
import {AstroGivenYearOriginalPanel,type GivenYearEventMoment} from './AstroGivenYearOriginalPanel';
import {CELESTIAL_NAMES_CN} from './directionConstants';
import {asOptionalRecord,asRecord,asRecordArray,asString,isRecord,type DirectionChartLike,type DirectionParamsLike,type UnknownRecord} from './directionTypes';

type EphemerisRow=UnknownRecord;
interface EphemerisData extends UnknownRecord {
 params?: UnknownRecord;
 ingresses?: EphemerisRow[];
 stations?: EphemerisRow[];
 lunarPhases?: EphemerisRow[];
 eclipses?: EphemerisRow[];
 transitAspects?: EphemerisRow[];
 dailyPositions?: EphemerisRow[];
 riseSet?: EphemerisRow[];
 phenomena?: EphemerisRow[];
 heliacal?: EphemerisRow[];
}

function loadTransits(){return readDirectionSettings().ephemerisTransits!==false;}
function saveTransits(value:boolean){writeDirectionSettings({ephemerisTransits:value},false);}
function addDays(date:string,days:number){const d=new Date(`${date}T00:00:00Z`);d.setUTCDate(d.getUTCDate()+days);return d.toISOString().slice(0,10);}
type Column={title:React.ReactNode;get:(r:EphemerisRow)=>React.ReactNode};
function Table({title,rows,columns,hideDesktopTitle=false}:{title:string;rows:EphemerisRow[];columns:Column[];hideDesktopTitle?:boolean}){
 return <section className="desktop-table-container direction-ephemeris-card"><h4 className={hideDesktopTitle?'direction-ephemeris-mobile-title':undefined}>{title}</h4>
  <p className="direction-ephemeris-scroll-hint">左右滑动查看完整表格</p>
  <SharedTable density="compact" containerProps={{"className":"direction-ephemeris-table-scroll","tabIndex":0,"role":"region","aria-label":`${title}表格`}} className="xuanyu-pd-pixel-table" aria-label={title}><thead><tr>{columns.map((c,i)=><th key={i}>{c.title}</th>)}</tr></thead>
   <tbody>{rows.map((r,i)=><tr key={i}>{columns.map((c,j)=><td key={j}>{c.get(r)}</td>)}</tr>)}</tbody></SharedTable></section>;
}
const plain=(title:string,field:string):Column=>({title,get:r=>r[field]!=null?asString(r[field]):'-'});
const symbol=(title:React.ReactNode,field:string):Column=>({title,get:r=>astroSymbol(asString(r[field]))});
const degree=(title:string):Column=>({title,get:r=>ephemerisPosition(r)});
const stamp=(title:string,field:string):Column=>({title,get:r=>asString(asRecord(r[field]).datetime)||'-'});
function eventMoment(value:unknown,zone:unknown):GivenYearEventMoment|null{
 const match=/^([+-]?\d{1,6}[-/]\d{1,2}[-/]\d{1,2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/.exec(String(value??'').trim());
 if(!match||!parseCivilInputDate(match[1])||Number(match[2])>23||Number(match[3])>59||Number(match[4]||0)>59)return null;
 return {date:match[1],time:`${match[2]}:${match[3]}:${match[4]||'00'}`,zone:String(zone??'')};
}
const planets=['Sun','Moon','Mercury','Venus','Mars','Jupiter','Saturn'];
const resultArrays=['ingresses','stations','lunarPhases','eclipses','transitAspects','dailyPositions','riseSet','phenomena','heliacal'];
function eclipseKind(value:unknown):'solar'|'lunar'|null{
 const kind=String(value??'').trim().toLowerCase();
 return kind==='solar'||kind==='solar_eclipse'?'solar':kind==='lunar'||kind==='lunar_eclipse'?'lunar':null;
}
function eclipseKindText(value:unknown){
 const kind=eclipseKind(value);
 return kind==='solar'?'日食':kind==='lunar'?'月食':String(value??'').trim()||'未提供';
}
function eclipseDetailText(value:unknown){
 const raw=String(value??'').trim();
 if(!raw)return '未提供';
 const names:Record<string,string>={total:'全食',annular:'环食',hybrid:'全环食',partial:'偏食',penumbral:'半影食',eclipse:'食相'};
 return raw.split('/').map(part=>names[part.trim().toLowerCase()]||part.trim()).join(' / ');
}
function isCompleteEphemeris(value:unknown):value is EphemerisData{return isRecord(value)&&resultArrays.every(key=>Array.isArray(value[key]));}
function isCacheableEphemeris(response:unknown){const rec=asRecord(response);return (rec.ResultCode==null||Number(rec.ResultCode)===0)&&isCompleteEphemeris(rec.Result??response);}
type EphemerisTab='事件'|'行运触发'|'每日位置'|'升落现象';
type EventGroup='all'|'ingresses'|'stations'|'lunarPhases'|'eclipses';
export type EphemerisViewState={start:string;end:string;tab:EphemerisTab};
export type EphemerisViewProps={savedView?:EphemerisViewState|null;onViewChange?:(view:EphemerisViewState)=>void};

export function AstroEphemerisOriginalPanel({chart,chartParams,savedView,onViewChange,active=true}:{chart?:DirectionChartLike;chartParams?:DirectionParamsLike;active?:boolean}&EphemerisViewProps){
 const chartRec=asRecord(chart);
 const calcId=asString(chartRec.calculationId)||undefined;
 const source:UnknownRecord={...(asOptionalRecord(chartRec.params)??asOptionalRecord(asRecord(chartRec.result).params)??{}),...asRecord(chartParams)};
 const birth=asString(source.birth).split(/[ T]/);
 const params:UnknownRecord={...source,date:source.date||birth[0],time:source.time||birth[1],
  lat:source.lat??source.latitude,lon:source.lon??source.longitude};
 const paramKey=JSON.stringify(params);
 let today=new Date().toISOString().slice(0,10);
 try {today=chartZoneCurrentCivil(new Date(),String(params.zone)).date;} catch {/* wait for a valid zone */}
 const [view,setView]=useState<EphemerisViewState>(()=>savedView||{start:today,end:addDays(today,90),tab:'事件'});
 const viewRef=useRef(view),onViewChangeRef=useRef(onViewChange);
 onViewChangeRef.current=onViewChange;
 const changeView=(patch:Partial<EphemerisViewState>)=>{
  const next={...viewRef.current,...patch};viewRef.current=next;setView(next);onViewChangeRef.current?.(next);
 };
 useEffect(()=>{onViewChangeRef.current?.(viewRef.current);},[]);
 const {start,end,tab}=view;
 const isPhone=useMediaQuery(RESPONSIVE_QUERIES.workbenchPhone,false,{widthFallback:true});
 const [mobileLayout,setMobileLayout]=useState<'cards'|'table'>('cards');
 const useMobileCards=isPhone&&mobileLayout==='cards';
 const [eventGroup,setEventGroup]=useState<EventGroup>('all');
 const [stationBody,setStationBody]=useState('all');
 const [eclipseFilter,setEclipseFilter]=useState<'all'|'solar'|'lunar'>('all');
 const [includeTransits,setIncludeTransits]=useState(loadTransits);
 const [mode,setMode]=useState(()=>String(classicalGlobalValue('eclipseTimeMode')||'max'));
 const [data,setData]=useState<EphemerisData|null>(null),[resultKey,setResultKey]=useState(''),[resultOrigin,setResultOrigin]=useState('');
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 const [eventChart,setEventChart]=useState<GivenYearEventMoment|null>(null);
 const eventButton=useRef<HTMLButtonElement|null>(null),previousOrigin=useRef('');
 const seq=useRef(0);
 const resetSnapshotRef=useRef<()=>void>(()=>{});
 const sourceKey=chart?sourceSignature(chart):'';
 const requestKey=JSON.stringify([sourceKey,calcId,paramKey,start,end,includeTransits,mode]);
 // Same natal input may keep its last table during an option change; a different input never may.
 const originKey=JSON.stringify([sourceKey,calcId,paramKey]);
 useEffect(()=>{
  if(previousOrigin.current&&previousOrigin.current!==originKey){eventButton.current=null;setEventChart(null);}
  previousOrigin.current=originKey;
 },[originKey]);
 useEffect(()=>{
  if(!eventChart&&eventButton.current?.isConnected){eventButton.current.focus();eventButton.current=null;}
 },[eventChart]);
 const valid=!!params.date&&!!params.time&&!!params.zone&&params.lat!=null&&params.lon!=null&&!!start&&!!end;
 const fresh=resultKey===requestKey?data:null;
 const shown=valid&&resultOrigin===originKey?data:null;
 const stationBodies=Array.from(new Set<string>([
  ...(Array.isArray(shown?.params?.planets)?shown.params.planets:[]),
  ...asRecordArray(shown?.stations).map((row)=>row.body),
  ...(stationBody==='all'?[]:[stationBody]),
 ].filter((body:unknown):body is string=>typeof body==='string'&&!!body&&body!=='Sun'&&body!=='Moon')));
 const stationRows=asRecordArray(shown?.stations).filter((row)=>eventGroup!=='stations'||stationBody==='all'||row.body===stationBody);
 const eclipseRows=asRecordArray(shown?.eclipses).filter((row)=>eventGroup!=='eclipses'||eclipseFilter==='all'||eclipseKind(row.type)===eclipseFilter);
 useEffect(()=>{const changed=()=>setMode(String(classicalGlobalValue('eclipseTimeMode')||'max'));window.addEventListener(CLASSICAL_GLOBALS_EVENT,changed);return()=>window.removeEventListener(CLASSICAL_GLOBALS_EVENT,changed);},[]);
 const calculate=useCallback(async(bypass=false)=>{
  // A later panel calculation supersedes any in-flight AI refresh for the same inputs.
  resetSnapshotRef.current();
  const current=++seq.current;setError('');
  if(!valid){setBusy(false);return;}
  setBusy(true);
  try {
   const payload={...asRecord(JSON.parse(paramKey)),startDate:start,endDate:end,includeTransits,...(mode==='max'?{}:{eclipseTimeMode:mode})};
   const res:unknown=await loadDirectionCalculation(calcId,'predictive:ephemeris',payload,
    ()=>invokeUniversalBackendRpc('astroextra/ephemeris',payload),{bypass,cacheable:isCacheableEphemeris});
   if(current!==seq.current)return;
   const resRec=asRecord(res);
   if(resRec.ResultCode!=null&&Number(resRec.ResultCode)!==0)throw Error(asString(resRec.message)||asString(resRec.code)||`ResultCode ${asString(resRec.ResultCode)}`);
   const value=resRec.Result??res;
   if(!isCompleteEphemeris(value))throw Error('星历返回数据不完整');
   setData(value);setResultKey(requestKey);setResultOrigin(originKey);
  } catch(e){if(current===seq.current)setError(e instanceof Error?e.message:String(e));}
  finally{if(current===seq.current)setBusy(false);}
 },[paramKey,start,end,includeTransits,mode,valid,requestKey,originKey,calcId]);
 useEffect(()=>{void calculate();return()=>{seq.current++;};},[calculate]);
 const {resetRefresh}=useAsyncDirectionSnapshot<unknown>({
  module:'ephemeris',
  chart,
  identity:requestKey,
  ready:Boolean(valid&&chart),
  data:fresh,
  hasData:Boolean(fresh&&!busy&&!error),
  isValid:(res:unknown):res is unknown=>{const rec=asRecord(res);return Boolean(res&&!(rec.ResultCode!=null&&Number(rec.ResultCode)!==0)&&isCompleteEphemeris(rec.Result??res));},
  clearDetailOnRefresh:true,
  saveFor:(res,sourceChart)=>{
   const rec=asRecord(res);
   const value=rec.Result??res;
   const text=buildEphemerisSnapshotText(natalChatObjFrom(sourceChart),{startDate:start,endDate:end,includeTransits},value);
   const saved=Boolean(text&&saveTechniqueSnapshot('ephemeris',text,{tab:'ephemeris',sourceSignature:sourceSignature(sourceChart)}));
   return {saved,text};
  },
  saveCachedText:(text,sourceChart)=>{
   saveTechniqueSnapshot('ephemeris',text,{tab:'ephemeris',sourceSignature:sourceSignature(sourceChart)});
  },
  fetchFresh:()=>{
   const payload={...asRecord(JSON.parse(paramKey)),startDate:start,endDate:end,includeTransits,...(mode==='max'?{}:{eclipseTimeMode:mode})};
   return loadDirectionCalculation(calcId,'predictive:ephemeris',payload,
    ()=>invokeUniversalBackendRpc('astroextra/ephemeris',payload),{bypass:true,cacheable:isCacheableEphemeris});
  },
  syncDeps:[fresh,chart,start,end,includeTransits,busy,error,sourceKey,requestKey],
  refreshDeps:[requestKey,paramKey,start,end,includeTransits,mode,valid,sourceKey],
 });
 resetSnapshotRef.current=resetRefresh;
 const limits=shown?ephemerisLimitsText(shown.params):'';
 const settingsPanel=<header data-workbench-settings="" className="balbillus-head direction-ephemeris-head">
   <h3>星历 <small>入座 · 逆行停滞 · 日月食 · 月相{includeTransits?' · 行运触发本命':''}</small></h3>
   <p>所选区间内的天象事件；可另列行运星对本命点的相位时刻。日期或选项更改后会自动计算。</p>
   <div className="balbillus-controls">
    <label>开始<ShadcnInput unstyled aria-label="星历开始日期" type="date" value={start} onChange={e=>changeView({start:e.target.value})}/></label>
    <label>结束<ShadcnInput unstyled aria-label="星历结束日期" type="date" value={end} onChange={e=>changeView({end:e.target.value})}/></label>
    <div className="direction-selection-control"><span>行运触发本命</span><FieldSelect ariaLabel="行运触发本命" selectClassName="direction-selection-trigger" value={String(includeTransits)}
     options={[{value:'true',label:'列出'},{value:'false',label:'不列'}]} onChange={selected=>{const value=selected==='true';setIncludeTransits(value);saveTransits(value);}}/></div>
   </div>
    <div className="direction-ephemeris-head-actions">
     <ShadcnButton variant="outline" size="sm" type="button" className="direction-ephemeris-refresh" onClick={()=>void calculate(true)}><RefreshCw size={13} aria-hidden="true" /><span>刷新星历</span></ShadcnButton>
    </div>
  </header>;
 const status=<>
  {limits&&<p role="status">{limits}</p>}{!valid&&<p role="status">需要完整本命资料和星历日期。</p>}
  {busy&&(shown?<p role="status">正在更新星历，以下为上次结果。</p>:<TechniqueSkeleton layout="table" scope="stage" label="星历" action="计算" />)}
  {error&&<p role="alert">{error}{shown?'；以下仍为上次结果。':''}</p>}
 </>;
 const views=<nav aria-label="星历视图" className="direction-ephemeris-tabs xy-has-tab-indicator">{(['事件','行运触发','每日位置','升落现象'] as EphemerisTab[]).map(name=><ShadcnButton unstyled type="button" key={name} aria-pressed={tab===name} onClick={()=>changeView({tab:name})}><span>{name}</span></ShadcnButton>)}<LiquidTabIndicator /></nav>;
 const eventTime:Column={title:'时间',get:r=>{
  const moment=eventMoment(r.datetime,params.zone),label=String(r.datetime??'-');
  return moment&&chart?<ShadcnButton unstyled type="button" className="direction-ephemeris-event-link"
   aria-label={`查看 ${label} 的天象盘`} onClick={e=>{eventButton.current=e.currentTarget;setEventChart(moment);}}>{label}<span>查看天象盘</span></ShadcnButton>:label;
 }};
 const stationDirection:Column={title:'方向',get:r=>{
  const value=String(r.direction??'').trim();
  return /^retrograde$/i.test(value)?'转逆':/^direct$/i.test(value)?'转顺':value||'未提供';
 }};
 const stationPlanet:Column={title:'星体',get:r=>{
  const body=String(r.body??'');
  return body?<span><span aria-hidden="true">{astroSymbol(body)} </span>{CELESTIAL_NAMES_CN[body]||body}</span>:'未提供';
 }};
 const openMoment=(row:EphemerisRow)=>{
  const moment=eventMoment(row.datetime,params.zone);
  return moment&&chart?(trigger:HTMLButtonElement)=>{eventButton.current=trigger;setEventChart(moment);}:undefined;
 };
 const toCardItem=(row:EphemerisRow,index:number,primary:React.ReactNode,secondary?:React.ReactNode,badge?:React.ReactNode):EphemerisMobileCardItem=>({
  key:`${asString(row.datetime)||index}-${index}`,
  datetime:asString(row.datetime)||'-',
  primary,
  secondary,
  badge,
  onOpenChart:openMoment(row),
 });
 const mobileLayoutToggle=isPhone&&(tab==='事件'||tab==='行运触发')?(
  <div className="direction-ephemeris-layout-toggle" role="group" aria-label="星历展示模式">
   <button type="button" className={mobileLayout==='cards'?'is-active':undefined} aria-pressed={mobileLayout==='cards'} onClick={()=>setMobileLayout('cards')}>卡片</button>
   <button type="button" className={mobileLayout==='table'?'is-active':undefined} aria-pressed={mobileLayout==='table'} onClick={()=>setMobileLayout('table')}>表格</button>
  </div>
 ):null;
 const results=<>
  {shown&&tab==='事件'&&<>
   <div className="direction-ephemeris-event-filters">
    <FieldSelect label="事件类别" ariaLabel="事件类别" value={eventGroup} onChange={setEventGroup} options={[
     {value:'all',label:'全部事件'},{value:'ingresses',label:'入座'},{value:'stations',label:'留与顺逆转向'},
     {value:'lunarPhases',label:'朔望弦'},{value:'eclipses',label:'日月食'},
    ]}/>
    {eventGroup==='stations'&&<FieldSelect label="留站星体" ariaLabel="留站星体" value={stationBody} onChange={setStationBody}
     options={[{value:'all',label:'全部星体'},...stationBodies.map(body=>({value:body,label:CELESTIAL_NAMES_CN[body]||body}))]}/>}
    {eventGroup==='eclipses'&&<FieldSelect label="食相类型" ariaLabel="食相类型" value={eclipseFilter} onChange={setEclipseFilter}
     options={[{value:'all',label:'全部食相'},{value:'solar',label:'日食'},{value:'lunar',label:'月食'}]}/>}
    {mobileLayoutToggle}
   </div>
   {(eventGroup==='all'||eventGroup==='ingresses')&&(useMobileCards
    ?<EphemerisMobileCards title="入座" items={asRecordArray(shown.ingresses).map((r,i)=>{const body=asString(r.body);return toCardItem(r,i,<><span aria-hidden="true">{astroSymbol(body)} </span>{CELESTIAL_NAMES_CN[body]||body} 入 {astroSymbol(asString(r.toSign))}</>,ephemerisPosition(r));})}/>
    :<Table title="入座" rows={asRecordArray(shown.ingresses)} columns={[eventTime,symbol('星体','body'),symbol('进入','toSign'),degree('位置')]}/>)}
   {(eventGroup==='all'||eventGroup==='stations')&&<>
    {eventGroup==='stations'&&<p className="direction-ephemeris-filter-note">显示所选区间内的留站时刻；区间外的阶段不会推测。</p>}
    {useMobileCards
     ?<EphemerisMobileCards title="留与顺逆转向" items={stationRows.map((r,i)=>toCardItem(r,i,stationPlanet.get(r),ephemerisPosition(r),stationDirection.get(r)))}/>
     :<Table title="留与顺逆转向" rows={stationRows} columns={[eventTime,stationPlanet,stationDirection,degree('位置')]}/>}
    {eventGroup==='stations'&&!stationRows.length&&<p role="status" className="direction-ephemeris-filter-note">所选区间没有匹配的留站事件。</p>}
   </>}
   {(eventGroup==='all'||eventGroup==='lunarPhases')&&(useMobileCards
    ?<EphemerisMobileCards title="朔望弦" items={asRecordArray(shown.lunarPhases).map((r,i)=>toCardItem(r,i,r.phase!=null?asString(r.phase):'-',ephemerisPosition(r)))}/>
    :<Table title="朔望弦" rows={asRecordArray(shown.lunarPhases)} columns={[eventTime,plain('月相','phase'),degree('月亮位置')]}/>)}
   {(eventGroup==='all'||eventGroup==='eclipses')&&<>
    <p className="direction-ephemeris-filter-note">全球日月食事件，时刻口径以设置为准；不表示当地可见。</p>
    {useMobileCards
     ?<EphemerisMobileCards title="食相" items={eclipseRows.map((r,i)=>toCardItem(r,i,`${eclipseKindText(r.type)} · ${eclipseDetailText(r.eclipseType)}`,ephemerisPosition(r),r.digit==null?undefined:`食分 ${fmtNum(r.digit)}${r.band?` ${asString(r.band)}`:''}`))}/>
     :<Table title="食相" rows={eclipseRows} columns={[eventTime,{title:'类型',get:r=>eclipseKindText(r.type)},{title:'细分',get:r=>eclipseDetailText(r.eclipseType)},degree('位置'),{title:'食分',get:r=>r.digit==null?'—':<span>{fmtNum(r.digit)}<span style={{color:'var(--xy-text-secondary)',fontSize:11,marginLeft:4}}>{asString(r.band)}</span></span>}]}/>}
    {eventGroup==='eclipses'&&!eclipseRows.length&&<p role="status" className="direction-ephemeris-filter-note">所选区间没有匹配的日月食事件。</p>}
   </>}
  </>}
  {shown&&tab==='行运触发'&&<>
   {mobileLayoutToggle&&<div className="direction-ephemeris-event-filters is-compact">{mobileLayoutToggle}</div>}
   {useMobileCards
    ?<EphemerisMobileCards title="行运触发本命" items={asRecordArray(shown.transitAspects).map((r,i)=>toCardItem(r,i,<>{astroSymbol(asString(r.transitBody))} {fmtNum(r.aspect,0)}° {astroSymbol(asString(r.natalPoint))}</>,`误差 ${fmtNum(r.orb,3)}°`))}/>
    :<Table title="行运触发本命" hideDesktopTitle rows={asRecordArray(shown.transitAspects)} columns={[eventTime,symbol('行运','transitBody'),{title:'相位',get:r=>`${fmtNum(r.aspect,0)}°`},symbol('本命','natalPoint'),{title:'误差',get:r=>fmtNum(r.orb,3)}]}/>}
  </>}
  {shown&&tab==='每日位置'&&<Table title="每日位置" hideDesktopTitle rows={asRecordArray(shown.dailyPositions)} columns={[plain('日期','date'),...planets.map(id=>({title:astroSymbol(id),get:(r:EphemerisRow)=>{const pos=asRecord(r.positions)[id];return pos?fmtDegree(pos):'-';}}))]}/>}
  {shown&&tab==='升落现象'&&<>
   <Table title="升落与中天" rows={asRecordArray(shown.riseSet)} columns={[symbol('星体','body'),stamp('升起','rise'),stamp('落下','set'),stamp('上中天','upperTransit'),stamp('下中天','lowerTransit')]}/>
   <Table title="行星现象" rows={asRecordArray(shown.phenomena)} columns={[symbol('星体','body'),...['phaseAngle','phase','elongation','magnitude'].map((field,i)=>({title:['相位角','照明','距角','星等'][i],get:(r:EphemerisRow)=>fmtNum(r[field])}))]}/>
   <Table title="晨昏偕日" rows={asRecordArray(shown.heliacal)} columns={[symbol('星体','body'),stamp('偕日升','rising'),stamp('偕日落','setting')]}/>
  </>}
 </>;
 return <><div hidden={!!eventChart}><ResponsiveWorkbench loadingSkeleton={{ layout: "table" }} initialLoading={valid&&!shown&&!error} loadingLabel="星历" title="星历" workspaceLabel="星历" active={active&&!eventChart}
  className="technique-sub-panel direction-ephemeris" overlayClassName="direction-ephemeris-mobile-overlay"
  settings={settingsPanel} showDetails={false} details={null}
  stage={<><div className="direction-ephemeris-mobile-summary"><h3>星历</h3><p>{start||'未选开始日期'} 至 {end||'未选结束日期'} · {includeTransits?'列出行运触发':'不列行运触发'}</p></div>{views}{status}{results}</>}
  desktopContent={<>{settingsPanel}{views}{status}{results}</>}/></div>
  {eventChart&&<section className="direction-ephemeris-event-chart" aria-label="星历事件天象盘">
   <header><ShadcnButton unstyled type="button" onClick={()=>setEventChart(null)}>返回星历事件</ShadcnButton>
    <div><h3>星历事件天象盘</h3><p>来自星历：{eventChart.date} {eventChart.time}（UTC{eventChart.zone}） · 初始地点采用本命地点，可在设置中调整。</p></div></header>
   <AstroGivenYearOriginalPanel chart={chart} chartParams={chartParams} initialEvent={eventChart}/>
  </section>}</>;
}
