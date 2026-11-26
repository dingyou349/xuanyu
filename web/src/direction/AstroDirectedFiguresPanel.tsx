import { Table as SharedTable } from "@/components/ui/table";
import { TechniqueSkeleton } from "../components/workbench/TechniqueSkeleton";
import { Button as ShadcnButton } from "@/components/ui/button";
/** Néroman, Bezza and Jay directed figures, driven by the native 3.13.2 calculations. */
import {useEffect,useMemo,useRef,useState} from 'react';
import {buildVerifiedAstroRadix,chartZoneCurrentCivil} from '../renderers/astroOriginalRadixParams';
import {parseCivilInputDate,civilInputDateToSlash} from '../platform/calendar/civilCalendar';
import {shiftAstroCivilTime,type AstroCivilStep} from '../renderers/astroSettings/astroCivilStep';
import {DISPLAY_ASPECTS,DISPLAY_OUTER_ASPECTS,showChartDegrees} from '../renderers/astroSettings/chartDisplayStore';
import {sourceSignature} from '../ai/sourceIdentity';
import {invalidateTechniqueSnapshot,saveTechniqueSnapshot} from '../ai/techniqueSnapshots';
import {buildDirectedFigureSnapshot,fmtHour} from '../ai/original/astro/directedFigures';
import {XQInput} from '../components/xq-ui/XQInput';
import {XQSelect} from '../components/xq-ui/XQSelect';
import {ResponsiveWorkbench} from '../components/workbench/ResponsiveWorkbench';
import {invokeAstroPredictiveNative} from './astroPredictiveNativeRpc';
import {loadDirectionCalculation} from './directionCalculationCache';
import {AstroReturnComparisonWheel} from './AstroReturnComparisonWheel';
import {useAstroChartDisplay} from './useAstroChartDisplay';
import {TimedPredictiveControls} from './TimedPredictiveControls';
import {DIRECTED_FIGURES_SETTINGS_EVENT,DIRECTED_FIGURES_SETTINGS_KEY,directedFigureSettingsFingerprint} from './directedFigureSettings';
import './TimedPredictiveV3132.css';
import './directedFigures.css';

type Method='neroman'|'bezzafigure'|'jayprofection';
type Settings={nerK:number;nerT0:number;nerKeepDec:boolean;nerOrb:number;bezzaOrb:number;jayFrom:number};
type Row=Record<string,any>;
type Result={technique:string;birth:string;target:string;age:number;arc?:number;orb?:number;chart:any;
 evolved?:Row[];contacts?:Row[];events?:Row[];points?:Row[];current?:Row;rows?:Row[];natal?:Row;from?:number;
 k?:number;t0?:number;keepDeclination?:boolean};
const names:Record<Method,string>={neroman:'演进推运',bezzafigure:'推运图',jayprofection:'周日小限'};
const authors:Record<Method,string>={neroman:'Néroman',bezzafigure:'Bezza',jayprofection:'Jay'};
const points:Record<string,string>={Sun:'太阳',Moon:'月亮',Mercury:'水星',Venus:'金星',Mars:'火星',Jupiter:'木星',Saturn:'土星',Uranus:'天王星',Neptune:'海王星',Pluto:'冥王星','North Node':'北交点',Asc:'上升',MC:'天顶',Tyche:'福点',Daimon:'精神点'};
const signs=['白羊','金牛','双子','巨蟹','狮子','处女','天秤','天蝎','射手','摩羯','水瓶','双鱼'];
const point=(id:string)=>points[id]||id;
const fixed=(value:unknown,places=2)=>typeof value==='number'&&Number.isFinite(value)?value.toFixed(places):'—';
const signed=(value:unknown,places=2)=>typeof value==='number'&&Number.isFinite(value)?`${value>0?'+':''}${value.toFixed(places)}`:'—';
function zodiac(value:unknown){if(typeof value!=='number'||!Number.isFinite(value))return '—';const n=((value%360)+360)%360;
 return `${signs[Math.floor(n/30)]} ${(n%30).toFixed(2)}°`;}
const aspects:Record<number,string>={0:'合',4:'六合',6:'刑',8:'拱',12:'冲',60:'六合',90:'刑',120:'拱',180:'冲'};
const kinds:Record<string,string>={mun:'世俗相位',zod:'黄道相位',par:'子午映点',apar:'地平映点'};
const contactAspect=(row:Row)=>row.kind==='par'||row.kind==='apar'?'映点':aspects[row.asp]||`${row.asp}°`;
const yearDate=(value:unknown)=>String(value??'').trim().split(/[ T]/)[0];
const storage=DIRECTED_FIGURES_SETTINGS_KEY;
function loadSettings():Settings{
 try{const v=JSON.parse(localStorage.getItem(storage)||'{}')?.values||{};
  const bounded=(n:unknown,def:number,min:number,max:number)=>{const x=Number(n);return Number.isFinite(x)&&x>=min&&x<=max?x:def;};
  const pick=(n:unknown,def:number,choices:number[])=>choices.includes(Number(n))?Number(n):def;
  return {nerK:bounded(v.nerK,273.18,1,5000),nerT0:bounded(v.nerT0,.75,.01,10),
   nerKeepDec:v.nerKeepDec===true||v.nerKeepDec===1||v.nerKeepDec==='1',
   nerOrb:pick(v.nerOrb,1,[.5,1,2,3]),bezzaOrb:pick(v.bezzaOrb,1,[.5,1,2,3,5]),
   jayFrom:pick(v.jayFrom,-1,[-1,...Array.from({length:11},(_,i)=>i*12)])};
 }catch{return {nerK:273.18,nerT0:.75,nerKeepDec:false,nerOrb:1,bezzaOrb:1,jayFrom:-1};}
}
function saveSettings(settings:Settings){try{const previous=JSON.parse(localStorage.getItem(storage)||'{}');
 const safe=previous&&typeof previous==='object'&&!Array.isArray(previous)?previous:{};
 const values=safe.values&&typeof safe.values==='object'&&!Array.isArray(safe.values)?safe.values:{};
 localStorage.setItem(storage,JSON.stringify({...safe,v:1,values:{...values,...settings}}));
 window.dispatchEvent(new Event(DIRECTED_FIGURES_SETTINGS_EVENT));
}catch{/* Settings remain in memory when storage is unavailable. */}}
function validResult(method:Method,r:any,withChart=true):r is Result{
 const chart=r?.chart?.chart;
 if(!r||!Number.isFinite(r.age)||(withChart&&(!chart||!Array.isArray(chart.objects)||!chart.objects.length||
  !Array.isArray(chart.houses)||chart.houses.length!==12)))return false;
 if(method==='neroman')return r.technique==='neroman'&&Number.isFinite(r.arc)&&Array.isArray(r.evolved)&&r.evolved.length===13&&Array.isArray(r.contacts)&&Array.isArray(r.events);
 if(method==='bezzafigure')return r.technique==='bezza'&&Number.isFinite(r.arc)&&Array.isArray(r.points)&&r.points.length===11&&Array.isArray(r.contacts);
 return r.technique==='jay'&&r.current&&Array.isArray(r.rows)&&r.rows.length===12&&r.natal;
}
function snapshot(method:Method,chart:any,r:Result){
 return buildDirectedFigureSnapshot(method,chart,r);
}
function initialDate(zone:unknown){try{return chartZoneCurrentCivil(new Date(),String(zone)).date;}catch{return new Date().toISOString().slice(0,10);}}

export {loadSettings as readDirectedFigureSettings,validResult as validDirectedFigureResult,snapshot as directedFigureSnapshot};
export type {Method as DirectedMethod,Settings as DirectedSettings};

export function AstroDirectedFiguresPanel({method,chart,chartParams}:{method:Method;chart?:any;chartParams?:Record<string,unknown>}){
 const {params,hasBirth}=useMemo(()=>buildVerifiedAstroRadix(chart,chartParams),[chart,chartParams]);
 const [settings,setSettings]=useState(loadSettings),[date,setDate]=useState(()=>initialDate(params.zone)),[time,setTime]=useState('12:00:00');
 const settingsRef=useRef(settings);settingsRef.current=settings;
 const [step,setStep]=useState<AstroCivilStep>('4m'),[retry,setRetry]=useState(0);
 const lastRetry=useRef(retry);
 const [detailsOpen,setDetailsOpen]=useState(false);
 const [state,setState]=useState<{key:string;sourceKey:string;result:Result|null;natal:any;error:string}|null>(null);
 const seq=useRef(0),signature=sourceSignature(chart),display=useAstroChartDisplay();
 const validTime=/^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(time);
 const validDate=!!parseCivilInputDate(date),valid=hasBirth&&validDate&&validTime;
 const options=method==='neroman'?{nerK:settings.nerK,nerT0:settings.nerT0,nerKeepDec:settings.nerKeepDec?1:0,orb:settings.nerOrb}
  :method==='bezzafigure'?{orb:settings.bezzaOrb}:{jayFrom:settings.jayFrom};
 const settingsFingerprint=directedFigureSettingsFingerprint([method]);
 // Calculation settings may change for the same birth. Keep the previously
 // calculated wheel paired with its natal chart until the replacement arrives.
 const sourceKey=JSON.stringify([method,params.date,params.time,params.zone,params.lat,params.lon]);
 const requestKey=JSON.stringify([method,params,date,time,options,signature,chart?.calculationId,retry]);
 const keyRef=useRef(requestKey);keyRef.current=requestKey;
 const error=state?.key===requestKey?state.error:'';
 const currentResult=state?.key===requestKey&&!error?state.result:null;
 const result=valid&&state?.sourceKey===sourceKey?state.result:null;
 const updating=valid&&!error&&!currentResult;
 const update=(patch:Partial<Settings>)=>{const next={...settingsRef.current,...patch};settingsRef.current=next;setSettings(next);saveSettings(next);};
 useEffect(()=>{
  const token=++seq.current,bypass=retry!==lastRetry.current;lastRetry.current=retry;
  invalidateTechniqueSnapshot(method,signature);
  if(!valid)return;
  const request={method,params:{...params,...options,targetDate:civilInputDateToSlash(date),targetTime:time,withChart:1}};
  loadDirectionCalculation(chart?.calculationId,`predictive:${method}`,request,
   ()=>invokeAstroPredictiveNative<Result>('astro_predictive_native',request),
   {bypass,cacheable:value=>validResult(method,value)})
   .then(value=>{if(token!==seq.current||keyRef.current!==requestKey)return;
    if(!validResult(method,value))throw Error(`${names[method]}结果不完整`);
    setState({key:requestKey,sourceKey,result:value,natal:chart,error:''});
    saveTechniqueSnapshot(method,snapshot(method,chart,value),{tab:method,sourceSignature:signature,settingsFingerprint});
   }).catch(e=>{if(token===seq.current&&keyRef.current===requestKey)setState(previous=>({key:requestKey,sourceKey,
    result:previous?.sourceKey===sourceKey?previous.result:null,natal:previous?.sourceKey===sourceKey?previous.natal:null,error:String(e instanceof Error?e.message:e)}));});
  return()=>{seq.current++;};
 },[requestKey,valid]);
 useEffect(()=>{
  const refresh=(event:Event)=>{const detail=(event as CustomEvent).detail;
   if(detail?.module===method&&currentResult&&keyRef.current===requestKey){const text=snapshot(method,chart,currentResult);
    if(saveTechniqueSnapshot(method,text,{tab:method,sourceSignature:signature,settingsFingerprint}))detail.snapshotText=text;}};
  window.addEventListener('horosa:refresh-module-snapshot',refresh);return()=>window.removeEventListener('horosa:refresh-module-snapshot',refresh);
 },[method,currentResult,chart,signature,requestKey]);
 useEffect(()=>{if(!error||!valid)return;
  const timer=window.setTimeout(()=>setRetry(n=>n+1),15500);return()=>window.clearTimeout(timer);
 },[error,requestKey,valid]);
 const move=(direction:1|-1)=>{try{const next=shiftAstroCivilTime(date,time,step,direction);setDate(next.date);setTime(next.time);}catch{/* Invalid fields already show a message. */}};
 const now=()=>{try{const t=chartZoneCurrentCivil(new Date(),String(params.zone));setDate(t.date);setTime(t.time);}catch{/* Invalid zone is rejected with the natal data. */}};
 const events=(result?.events||[]).filter(v=>Math.abs(v.age-(result?.age||0))<=10);
 const nextEvent=events.find(v=>v.age>=(result?.age??0));
 const nearestContact=(result?.contacts||[]).reduce<Row|null>((closest,item)=>
  typeof item.d==='number'&&Number.isFinite(item.d)&&(!closest||Math.abs(item.d)<Math.abs(closest.d))?item:closest,null);
 const highlighted=method==='neroman'?nextEvent:method==='bezzafigure'?nearestContact:null;
 const highlightKey=highlighted?JSON.stringify([method,sourceKey,highlighted.age,highlighted.date,highlighted.mover,highlighted.target,highlighted.kind,highlighted.pid,highlighted.prm,highlighted.asp,highlighted.arc]):'';
 const highlightRow=useRef<HTMLTableRowElement|null>(null),scrolledRow=useRef<{key:string;box:HTMLElement}|null>(null);
 useEffect(()=>{
  const row=highlightRow.current,box=row?.closest<HTMLElement>('.directed-figure-table');
  if(!row||!box||!highlightKey){scrolledRow.current=null;return;}
  const isPlaced=()=>scrolledRow.current?.key===highlightKey&&scrolledRow.current.box===box;
  const place=()=>{
   if(isPlaced()||!box.clientHeight)return;
   scrolledRow.current={key:highlightKey,box};
   const delta=row.getBoundingClientRect().top-box.getBoundingClientRect().top;
   if(delta<40||delta>box.clientHeight-40)box.scrollTop=Math.max(box.scrollTop+delta-box.clientHeight/3,0);
  };
  place();
  if(isPlaced()||typeof ResizeObserver==='undefined')return;
  const observer=new ResizeObserver(place);observer.observe(box);return()=>observer.disconnect();
 },[highlightKey,detailsOpen]);
 const visible=[...display.planets,...display.lots];
 const description=method==='neroman'
  ?'弧按 K × ln(1 + 年龄 / t0) 计算，全部点的赤经逆行推进；演进天顶为 Fatum，上升为 Sensitif。'
  :method==='bezzafigure'
   ?'以真太阳弧推进各点的周日时位，分别比较世俗、黄道与映点接触。'
   :'赤经中天每年推进 30°；行星保留本命世俗时位，落宫按本盘宫制。';
 const subtitle=`${authors[method]}${result?` · ${fixed(result.age)} 岁${result.arc===undefined?'':` · 弧 ${fixed(result.arc,3)}°`}`:''}`;
 const wheel = updating&&!result ? <TechniqueSkeleton layout="wheel" scope="stage" label={names[method]} action="计算" /> : <div className="directed-figure-wheel" aria-label={`${names[method]}本命对比盘`}>
    {result?<AstroReturnComparisonWheel natal={state?.natal??chart} returned={result.chart} returnInside={false} insideLabel={names[method]} outsideLabel="本命" title={`${names[method]}与本命双盘`}
     showDerivedPoints includeLots visibleObjects={visible} showPointDegrees={showChartDegrees(display.flags)} showNatalAspects
     showAspectLines={display.flags.includes(DISPLAY_ASPECTS)} includeOuterAspects={display.flags.includes(DISPLAY_OUTER_ASPECTS)}
     referenceGlyphs referenceLayout chartFlags={display.flags}/>:<div className="directed-figure-empty">起盘后显示本命 / 推运双盘</div>}
   </div>;
 const controls = <><TimedPredictiveControls name={names[method]} title={names[method]} subtitle={subtitle} description={description}
   date={date} time={time} zone={String(params.zone||'')} zoneCaption="本盘时区" showZone={false} step={step} valid={valid}
   onMoment={next=>{setDate(next.date);setTime(next.time);}} onStep={setStep} onMove={move} onNow={now} onConfirm={()=>setRetry(n=>n+1)}/>
  <div className="directed-figure-controls">
   {method==='neroman'&&<>
    <label className="directed-figure-control">弧常数 K<XQInput className="directed-figure-number" aria-label="演进弧常数" type="number" min="1" max="5000" step="0.01" value={settings.nerK} onChange={e=>{const n=e.target.valueAsNumber;if(n>=1&&n<=5000)update({nerK:n});}}/></label>
    <label className="directed-figure-control">出生前年数 t0<XQInput className="directed-figure-number" aria-label="演进出生前年数" type="number" min="0.01" max="10" step="0.01" value={settings.nerT0} onChange={e=>{const n=e.target.valueAsNumber;if(n>=.01&&n<=10)update({nerT0:n});}}/></label>
    <div className="directed-figure-control"><span>换到赤道</span><XQSelect ariaLabel="演进换到赤道" value={settings.nerKeepDec?'declination':'longitude'} onChange={value=>update({nerKeepDec:value==='declination'})}
     options={[{value:'longitude',label:'按黄经度数'},{value:'declination',label:'保留本命赤纬'}]}/></div>
    <div className="directed-figure-control"><span>相位容许度</span><XQSelect ariaLabel="演进相位容许度" value={settings.nerOrb} onChange={value=>update({nerOrb:value})} options={[.5,1,2,3].map(value=>({value,label:`${value}°`}))}/></div>
   </>}
   {method==='bezzafigure'&&<div className="directed-figure-control"><span>接触窗（当前弧 ±）</span><XQSelect ariaLabel="推运图接触窗" value={settings.bezzaOrb} onChange={value=>update({bezzaOrb:value})} options={[.5,1,2,3,5].map(value=>({value,label:`${value}°`}))}/></div>}
   {method==='jayprofection'&&<div className="directed-figure-control"><span>逐年表起始</span><XQSelect ariaLabel="周日小限起始年龄" value={settings.jayFrom} onChange={value=>update({jayFrom:value})}
    options={[{value:-1,label:'当前所在的一轮'},...Array.from({length:11},(_,i)=>({value:i*12,label:`${i*12} 岁起`}))]}/></div>}
  </div></>;
 const status = !hasBirth?<p role="status">需要真实本命盘及完整出生时刻、时区和经纬度。</p>:!validDate||!validTime?<p role="alert">请输入有效的民用日期和时间。</p>:
   error?<div role="alert">{error} {result&&'（显示上一次结果）'} <ShadcnButton unstyled type="button" onClick={()=>setRetry(n=>n+1)}>重试</ShadcnButton></div>:
   updating&&result?<p role="status">更新中…</p>:null;
 const tables = result&&<><p>目标：{result.target}（本盘时区 {String(params.zone)}） · {fixed(result.age)} 岁{result.arc===undefined?'':` · 弧 ${fixed(result.arc,3)}°`}</p>
    <div className="directed-figure-tables">
     {method==='neroman'&&<>
      <div className="directed-figure-card"><h3>演进位置 <small>对本命相位 · 容许度 {fixed(result.orb,1)}°</small></h3><SharedTable density="compact" containerProps={{"className":"directed-figure-table","tabIndex":0,"role":"region","aria-label":"演进位置滚动区"}} aria-label="演进位置"><thead><tr><th>点</th><th>本命</th><th>演进</th><th>对本命相位</th></tr></thead><tbody>{result.evolved!.map(v=><tr key={v.id}><th>{point(v.id)}</th><td>{zodiac(v.natalLon)}</td><td>{zodiac(v.lon)}</td><td>{result.contacts!.filter(c=>c.evolved===v.id).map(c=>`${aspects[c.asp]||`${c.asp}°`} ${point(c.natal)} ${signed(c.orb)}`).join('；')||'—'}</td></tr>)}</tbody></SharedTable></div>
      <div className="directed-figure-card"><h3>天顶／上升过本命点 <small>当前前后十年 · 只列合 / 刑 / 冲</small></h3><><SharedTable containerProps={{"className":"directed-figure-table","tabIndex":0,"role":"region","aria-label":"天顶上升事件滚动区"}} density="compact" aria-label="天顶上升事件"><thead><tr><th>年龄</th><th>日期</th><th>演进点</th><th>相位</th><th>本命点</th></tr></thead><tbody>{events.map((v,i)=><tr key={i} ref={v===nextEvent?highlightRow:undefined} aria-current={v===nextEvent?'true':undefined}><td>{fixed(v.age)}</td><td>{yearDate(v.date)||'—'}</td><td>{point(v.mover)}</td><td>{aspects[v.asp]||`${v.asp}°`}</td><td>{point(v.target)}</td></tr>)}</tbody></SharedTable>{!events.length&&<p>前后十年内无事件。</p>}</><p className="directed-figure-note">底色行表示下一次事件。</p></div>
     </>}
     {method==='bezzafigure'&&<>
      <div className="directed-figure-card"><h3>推运位置 <small>时位：天顶 0 · 下降 6 · 天底 12 · 上升 18</small></h3><SharedTable density="compact" containerProps={{"className":"directed-figure-table","tabIndex":0,"role":"region","aria-label":"推运图位置滚动区"}} aria-label="推运图位置"><thead><tr><th>点</th><th>本命时位</th><th>推运时位</th><th>推运黄经</th></tr></thead><tbody>{result.points!.map(v=><tr key={v.id}><th>{point(v.id)}</th><td>{fmtHour(v.hp0,3,'—')}</td><td>{fmtHour(v.hp1,3,'—')}</td><td>{zodiac(v.dp)}</td></tr>)}</tbody></SharedTable></div>
      <div className="directed-figure-card"><h3>接触 <small>距当前弧 ±{fixed(result.orb,1)}°</small></h3><><SharedTable containerProps={{"className":"directed-figure-table","tabIndex":0,"role":"region","aria-label":"推运图接触滚动区"}} density="compact" aria-label="推运图接触"><thead><tr><th>接触</th><th>距当前</th><th>应期</th></tr></thead><tbody>{result.contacts!.map((v,i)=><tr key={i} ref={v===nearestContact?highlightRow:undefined} aria-current={v===nearestContact?'true':undefined}><td>{point(v.pid)} {contactAspect(v)} {point(v.prm)}<small>{kinds[v.kind]||v.kind}</small></td><td>{signed(v.d,3)}</td><td>{yearDate(v.date)||'—'}<small>{fixed(v.age)} 岁</small></td></tr>)}</tbody></SharedTable>{!result.contacts!.length&&<p>接触窗内无接触。</p>}</><p className="directed-figure-note">底色行表示最近的接触；距当前为负表示已过。</p></div>
     </>}
     {method==='jayprofection'&&<>
      <div className="directed-figure-card"><h3>当前小限 <small>上升落本命第 {result.current?.house} 宫</small></h3><SharedTable density="compact" containerProps={{"className":"directed-figure-table","tabIndex":0,"role":"region","aria-label":"周日小限当前滚动区"}} aria-label="周日小限当前"><thead><tr><th>点</th><th>本命</th><th>小限</th></tr></thead><tbody>{['Asc','MC','Sun','Moon','Mercury','Venus','Mars','Jupiter','Saturn','Tyche'].map(id=><tr key={id}><th>{point(id)}</th><td>{zodiac(result.natal?.[id])}</td><td>{zodiac(result.current?.[id])}</td></tr>)}</tbody></SharedTable></div>
      <div className="directed-figure-card"><h3>逐年小限 <small>{result.from}—{(result.from||0)+11} 岁，点击跳转</small></h3><SharedTable density="compact" containerProps={{"className":"directed-figure-table","tabIndex":0,"role":"region","aria-label":"周日小限逐年滚动区"}} aria-label="周日小限逐年"><thead><tr><th>年龄</th><th>日期</th><th>落宫</th><th>上升</th><th>天顶</th></tr></thead><tbody>{result.rows!.map(v=><tr key={v.age} aria-current={Math.round(v.age)===Math.floor(Math.max(result.age,0))?'true':undefined} onClick={()=>{const next=yearDate(v.date);if(parseCivilInputDate(next))setDate(next);}}><th><ShadcnButton unstyled type="button" disabled={!parseCivilInputDate(yearDate(v.date))}>{fixed(v.age,0)} 岁</ShadcnButton></th><td>{yearDate(v.date)||'—'}</td><td>{v.house}</td><td>{zodiac(v.Asc)}</td><td>{zodiac(v.MC)}</td></tr>)}</tbody></SharedTable><p className="directed-figure-note">底色行表示当前所在的一年；日期为出生后整回归年的周年。</p></div>
     </>}
    </div></>;
 const stage = <div className="directed-figure-mobile-stage">
  <div className="directed-figure-mobile-summary"><h2>{names[method]}</h2><span>{subtitle}</span></div>
  {wheel}<div className="directed-figure-mobile-status">{status}</div>
 </div>;
 const settingsSection=<section data-workbench-settings="" aria-label={`${names[method]}参数区`}>{controls}</section>;
 const resultsSection=<section className="directed-figure-results directed-figure-mobile-details" aria-label={`${names[method]}结果区`}>{tables}</section>;
 return <ResponsiveWorkbench loadingSkeleton={{ layout: "wheel" }} initialLoading={updating&&!result} desktopColumns="chart-side" title={names[method]} workspaceLabel={`${names[method]}面板`}
  className="technique-sub-panel directed-figures" overlayClassName="directed-figure-mobile-overlay"
  settings={<div className="directed-figure-side timed-predictive-side">{settingsSection}</div>}
  stage={stage} details={resultsSection}
  desktopContent={<>{wheel}<aside className="directed-figure-side timed-predictive-side" aria-label={`${names[method]}设置与结果`} aria-busy={updating}>{settingsSection}{status}{resultsSection}</aside></>}
  detailsLabel="结果" showDetails={Boolean(result)} detailsOpen={detailsOpen} onDetailsOpenChange={setDetailsOpen}/>;
}
