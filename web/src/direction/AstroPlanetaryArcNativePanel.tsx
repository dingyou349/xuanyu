import { Table as SharedTable } from "@/components/ui/table";
import { Checkbox } from "@/components/ui/checkbox";
import { Button as ShadcnButton } from "@/components/ui/button";
import {civilInputDateToSlash,parseCivilInputDate,astroYear,displayYear,civilLastDayOfMonth} from "../platform/calendar/civilCalendar";
import {DIRECTED_FIGURES_SETTINGS_EVENT} from './directedFigureSettings';
/** Planetary arc (solararc.compute with selectable arc source): the chosen
 * planet's secondary-progression displacement uniformly rotates the natal
 * wheel; 0/45/90/135/180 contact web follows the Windows original verbatim.
 */
import {useEffect,useMemo,useRef,useState} from "react";
import {invokeAstroPredictiveNative} from "./astroPredictiveNativeRpc";
import {AstroReturnComparisonWheel} from "./AstroReturnComparisonWheel";
import {useAstroChartDisplay} from "./useAstroChartDisplay";
import {predictiveNatalEra} from "./AstroPredictiveDateControls";
import {DivinationTimeField} from "../renderers/horary/DivinationTimeField";
import {CivilTimeGroup,CivilTimeStepper} from "../components/time/CivilTimeControls";
import {XQSelect} from "../components/xq-ui";
import {DISPLAY_PLANETS,DISPLAY_ASPECTS,DISPLAY_OUTER_ASPECTS,showChartDegrees} from "../renderers/astroSettings/chartDisplayStore";
import {ReturnMobilePositions} from "./ReturnMobilePositions";
import {ResponsiveWorkbench} from "../components/workbench/ResponsiveWorkbench";
import {useCompactViewport} from "../pages/home/useCompactViewport";
import {chartZoneCurrentCivil} from "../renderers/astroOriginalRadixParams";
import {shiftAstroCivilTime,type AstroCivilStep} from "../renderers/astroSettings/astroCivilStep";
import {classicalBackendOverridesFromPlain} from "../renderers/astroClassical/classicalChartGlobals.js";
import {CELESTIAL_NAMES_CN,CELESTIAL_SYMBOLS} from "./directionConstants";
// [AI 挂载 task-20] 行星弧快照（components/astro/AstroPlanetaryArc.js 的 formatArcSnapshot 本地实现；
// 取数层：原生 astro_predictive_native{method:"planetary_arc"} 回包按字段同名归一）。
import {planetaryArcResultOf, saveMinorSnapshot} from "../ai/original/astro/minorSnapshotPersist";
import {invalidateTechniqueSnapshot} from "../ai/techniqueSnapshots";
import {sourceSignature} from "../ai/sourceIdentity";
import {transitOrbDefault,useTransitOrb} from "./transitOrbFollow";
import type {SubmittedPredictiveTarget} from './submittedPredictiveTarget';
import "./PlanetaryArcV3132.css";

export type PlanetaryArcSession={
 date:string;time:string;dirZone:string;step:AstroCivilStep;orbText:string;nodeRetrograde:boolean;arcSource:string;showLots:boolean;showCusps:boolean;
 applied:{date:string;time:string;dirZone:string;ad:number;asporb:number;nodeRetrograde:boolean;arcSource:string};chart:any;
};
interface Props{chartParams?:any;chart?:any;visible?:boolean;active?:boolean;savedSession?:PlanetaryArcSession;onSessionChange?:(session:PlanetaryArcSession)=>void;initialTarget?:SubmittedPredictiveTarget;}
interface ArcAspect{natalId:string;aspect:number;delta:number;}
interface ArcRow{directId:string;objects:ArcAspect[];}
interface ArcPoint{id:string;lon:number;sign?:string;signlon?:number;house?:string;}
interface ArcResponse{date:string;arcSource?:string;
 chart:{objects:ArcPoint[];aspects:ArcRow[]};
 // 契约层 arc_snapshot：本命盘只带 6 键子集（hsys/houses/objects/nakshatras/siderealAyanamsa/isDiurnal）
 natalChart?:{chart:{hsys?:string;houses:Array<{id:string;lon:number}>;objects:ArcPoint[];isDiurnal?:boolean};aspects?:any;lots?:ArcPoint[]};
 lots:Array<ArcPoint&{sign:string;signlon:number}>;}
function wrapSigned(deg:number){const m=((deg%360)+360)%360;return m>180?m-360:m;}
const ARC_SOURCES=["Moon","Mercury","Venus","Mars","Jupiter","Saturn","Sun"];
const ARC_LABELS:Record<string,string>={Moon:"月",Mercury:"水",Venus:"金",Mars:"火",Jupiter:"木",Saturn:"土",Sun:"日"};
const ASP_GLYPH:Record<number,string>={0:"☌",45:"∠",90:"□",135:"⚼",180:"☍"};
const ASP_CN:Record<number,string>={0:"合相",45:"半刑",90:"刑相",135:"补刑",180:"冲相"};
const orbOptions=[0.5,1,1.5,2,2.5,3,4,5];
const settingsKey="horosa.direction.settings.v1";
function readNodeRetrograde(){try{return JSON.parse(localStorage.getItem(settingsKey)||'{}')?.values?.nodeRetrograde===true;}catch{return false;}}
function saveNodeRetrograde(value:boolean){try{const old=JSON.parse(localStorage.getItem(settingsKey)||'{}');const state=old&&typeof old==='object'&&!Array.isArray(old)?old:{};localStorage.setItem(settingsKey,JSON.stringify({...state,v:1,values:{...(state.values||{}),nodeRetrograde:value}}));window.dispatchEvent(new Event(DIRECTED_FIGURES_SETTINGS_EVENT));}catch{/* optional storage */}}
function tomorrowInZone(zone:string){
 const now=new Date(Date.now()+86400000);
 try{const v=chartZoneCurrentCivil(now,zone);return {date:v.date,time:v.time.slice(0,5)};}
 catch{const pad=(n:number)=>String(n).padStart(2,'0');return {date:`${now.getFullYear()}-${pad(now.getMonth()+1)}-${pad(now.getDate())}`,time:`${pad(now.getHours())}:${pad(now.getMinutes())}`};}
}
export function AstroPlanetaryArcNativePanel({chart,chartParams,visible=true,active=true,savedSession,onSessionChange,initialTarget}:Props){
 const phone=useCompactViewport("(max-width: 767px)");
 const res=chart?.result||chart||{};
 const base=res.params||chart?.params||{};
 const objects:Array<{id:string;lon:number}>=Array.isArray(res.chart?.objects)?res.chart.objects:[];
 const houses:Array<{id:string;lon:number}>=Array.isArray(res.chart?.houses)?res.chart.houses:[];
 const lots:Array<{id:string;lon:number}>=Array.isArray(res.lots)?res.lots:[];
 const [arcSource,setArcSource]=useState(savedSession?.arcSource??initialTarget?.arcSource??"Moon");
 const [initialMoment]=useState(()=>initialTarget??tomorrowInZone(String(chartParams?.dirZone||base.dirZone||base.zone||"")));
 const [date,setDate]=useState(savedSession?.date??initialMoment.date);
 const validDate=!!parseCivilInputDate(date);
 const [time,setTime]=useState(savedSession?.time??initialMoment.time);
 const [asporb,setOrb,onOrbFollow]=useTransitOrb('planetaryarc',()=>{if(savedSession)return Number(savedSession.orbText);return transitOrbDefault();});
 const orbText=String(asporb);
 const validOrb=orbText.trim()!==""&&Number.isFinite(asporb)&&asporb>=0&&asporb<=12;
 const [dirZone,setDirZone]=useState(savedSession?.dirZone??initialTarget?.zone??String(chartParams?.dirZone||base.dirZone||base.zone||""));
 const validZone=/^[+-](?:0[0-9]|1[0-3]):[0-5][0-9]$|^[+-]14:00$/.test(dirZone.trim());
 const [showLots,setShowLots]=useState(savedSession?.showLots??false);
 const [showCusps,setShowCusps]=useState(savedSession?.showCusps??false);
 const [nodeRetrograde,setNodeRetrograde]=useState(()=>savedSession?.nodeRetrograde??readNodeRetrograde());
 const [step,setStep]=useState<AstroCivilStep>(savedSession?.step??'4m');
 const [applied,setApplied]=useState(()=>savedSession?.applied?{...savedSession.applied,asporb}:({date,time,dirZone,ad:predictiveNatalEra({...base,...chartParams}),asporb,nodeRetrograde,arcSource}));
 onOrbFollow.current=value=>setApplied(previous=>({...previous,asporb:value}));
 const [lastChart,setLastChart]=useState(savedSession?.chart??chart);
 if(chart!==lastChart){
  const nextZone=String(chartParams?.zone||base.zone||"");
  const minute=time.slice(0,5);
  setLastChart(chart);
  setDirZone(nextZone);
  setTime(minute);
  setApplied({date,time:minute,dirZone:nextZone,ad:predictiveNatalEra({...base,...chartParams}),asporb,nodeRetrograde,arcSource});
 }
 const sessionCallback=useRef(onSessionChange);sessionCallback.current=onSessionChange;
 useEffect(()=>{sessionCallback.current?.({date,time,dirZone,step,orbText,nodeRetrograde,arcSource,showLots,showCusps,applied,chart});},[date,time,dirZone,step,orbText,nodeRetrograde,arcSource,showLots,showCusps,applied,chart]);
 const [result,setResult]=useState<{data:ArcResponse;applied:typeof applied;params:any}|null>(null);
 const [error,setError]=useState<{message:string;applied:typeof applied;params:any}|null>(null);
 const [localError,setLocalError]=useState("");
 const display=useAstroChartDisplay();
 const birth=String(base.birth||"").trim().split(/[ T]/);
 const params=useMemo(()=>{
  const lat=chartParams?.lat??base.lat??base.latitude;
  const lon=chartParams?.lon??base.lon??base.longitude;
  const merged={...base,...chartParams};
  // The native chart treats a top-level null as an explicit value. Dropping
  // it here would revive a conflicting option from an older saved chart.
  const choices={...base.options,...chartParams?.options,...Object.fromEntries(Object.entries(merged).filter(([,v])=>v!==undefined))};
  return {...merged,...classicalBackendOverridesFromPlain(choices),
   siderealAyanamsa:choices.siderealAyanamsa,userAyanT0:choices.userAyanT0,userAyanDeg:choices.userAyanDeg,
   date:civilInputDateToSlash(chartParams?.date||base.date||birth[0]),
   time:String(chartParams?.time||base.time||birth[1]||""),
   zone:String(chartParams?.zone||base.zone||""),lat,lon,
   natalObjects:objects.map(o=>({id:o.id,lon:o.lon})),
   natalCusps:houses.map(h=>({id:h.id,lon:h.lon})),
   natalLots:lots.map(l=>({id:l.id,lon:l.lon}))};
 },[chart,chartParams]);
 const valid=!!res.chart&&!!params.date&&!!params.time&&!!String(params.zone||"").trim()
  &&params.lat!==undefined&&params.lon!==undefined&&String(params.lat).trim()!==""
  &&String(params.lon).trim()!==""&&objects.length>0;
 const data=visible&&valid&&result?.applied===applied&&result.params===params?result.data:null;
 // Keep the last result only for the same natal source while a new target is
 // calculated. The snapshot below continues to use the current result only.
 const displayed=visible&&valid&&result&&result.params===params?result.data:null;
 const currentError=error?.applied===applied&&error.params===params?error.message:"";
 const canRequest=visible&&valid&&!!parseCivilInputDate(applied.date)&&!!applied.time&&Number.isFinite(applied.asporb)
  &&/^[+-](?:0[0-9]|1[0-3]):[0-5][0-9]$|^[+-]14:00$/.test(applied.dirZone.trim());
 const updating=canRequest&&!data&&!currentError;
 useEffect(()=>{
  let gone=false;
  if(!canRequest)return()=>{gone=true};
  invokeAstroPredictiveNative<ArcResponse>("astro_predictive_native",{method:"planetary_arc",
   // 契约（astro_predictive::target_moment）要 targetDate/targetTime；`datetime` 是桌面旧引擎的读法，
   // 两套同时给，避免 web 通道因缺 targetDate 直接 InvalidInput。
   params:{...params,arcSource:applied.arcSource,datetime:`${applied.date} ${applied.time}`,ad:applied.ad,targetDate:applied.date,targetTime:applied.time,
    asporb:applied.asporb,nodeRetrograde:applied.nodeRetrograde,dirZone:applied.dirZone}})
   .then(r=>{if(!gone){
    if(!Array.isArray(r?.chart?.objects)||!r.chart.objects.length)throw Error("行星弧端点未返回有效星体。");
    setResult({data:r,applied,params});
   }})
   .catch(e=>{if(!gone)setError({message:e instanceof Error?e.message:String(e),applied,params});});
  return()=>{gone=true};
 },[canRequest,params,applied]);
  // [AI 挂载 task-20] 真实原生回包 → 'planetaryarc' 快照（formatArcSnapshot 本地实现）；
  // 取数层：原生 {chart:{objects,houses},aspects} 按字段同名归一；空/失败不写、不覆盖旧值。
  useEffect(()=>{
   const arcResult=planetaryArcResultOf(data);
   if(!arcResult){invalidateTechniqueSnapshot("planetaryarc",sourceSignature(chart));return;}
   saveMinorSnapshot("planetaryarc", chart, {arcSource:applied.arcSource,datetime:`${applied.date} ${applied.time}`,asporb:applied.asporb,nodeRetrograde:applied.nodeRetrograde,panelSnapshot:true}, arcResult);
  },[data,chart,applied]);
 // 契约层 arc_snapshot 没有 rotation / natalArcLon / progressedArcLon / target：
 // 统一旋转由「推运盘同 id 弧源黄经 − 本命盘同 id 弧源黄经」真差值还原（rust/horosa-contract/src/astro_predictive.rs:588 rotation = moved_lon - org_lon）。
 const arcCalc=useMemo(()=>{
  if(!displayed)return null;
  const src=displayed.arcSource||result?.applied.arcSource||arcSource;
  const prog=(displayed.chart?.objects||[]).find(o=>o.id===src);
  const natal=(displayed.natalChart?.chart?.objects||[]).find(o=>o.id===src);
  if(!prog||!natal||!Number.isFinite(prog.lon)||!Number.isFinite(natal.lon))return null;
  return {source:src,natalLon:natal.lon,progressedLon:prog.lon,
   rotation:prog.lon-natal.lon,signedRotation:wrapSigned(prog.lon-natal.lon)};
 },[displayed,result,arcSource]);
 const arcObjects=displayed?.chart?.objects||[];
 // 契约层把宫头放在 natalChart.chart.houses（chart 只有 objects+aspects），且是**本命宫头**。
 const arcHouses=displayed?.natalChart?.chart?.houses||[];
 const arcLots=displayed?.lots||[];
 const wheelData=useMemo(()=>!displayed?null:{result:{chart:{
  objects:displayed.chart.objects,houses:displayed.natalChart?.chart?.houses||[]},lots:displayed.lots||[]}},[displayed]);
 // The reference draws the inner stars/aspects from the returned natal copy,
 // while the outer house band and birth information use the original chart.
 const displayedNatal=displayed?.natalChart||chart;
 const rows=useMemo(()=>!displayed?[]:(displayed.chart?.aspects||[]).flatMap((r:ArcRow)=>
  (r.objects||[]).map(o=>({directId:r.directId,...o}))),[displayed]);
 const apply=(override:Partial<typeof applied>={},minuteOnly=false)=>{setLocalError("");const next={date,time,dirZone,ad:applied.ad,asporb,nodeRetrograde,arcSource,...override};if(!minuteOnly&&/^\d{2}:\d{2}$/.test(next.time))next.time+=':00';const target=parseCivilInputDate(next.date);if(target){if(!minuteOnly&&(override.date!==undefined||override.time!==undefined||override.dirZone!==undefined))next.ad=target.year<0?-1:1;setApplied(next);}};
 const move=(direction:1|-1)=>{try{let next=shiftAstroCivilTime(date,time,step,direction);const current=parseCivilInputDate(date);
  if(current&&(step==='1mo'||step==='1y')){const total=astroYear(current.year)*12+current.month-1+(step==='1mo'?direction:direction*12),year=displayYear(Math.floor(total/12)),month=((total%12)+12)%12+1;
   if(current.day>civilLastDayOfMonth(year,month)){const after=total+1,y=displayYear(Math.floor(after/12)),m=((after%12)+12)%12+1;next={...next,date:`${y<0?'-':''}${String(Math.abs(y)).padStart(4,'0')}-${String(m).padStart(2,'0')}-01`};}}
  setDate(next.date);setTime(next.time);apply({date:next.date,time:next.time});}catch(e){setLocalError(String(e instanceof Error?e.message:e));}};
 const now=()=>{try{const next=chartZoneCurrentCivil(new Date(),dirZone);setDate(next.date);setTime(next.time);apply({date:next.date,time:next.time});}catch(e){setLocalError(String(e instanceof Error?e.message:e));}};
 const feedback=<>
    {!validDate&&<p role="alert">目标日期无效：使用 YYYY-MM-DD，公元前年份加负号，且民用历没有公元零年及 1582-10-05 至 14 日。</p>}
    {!validOrb&&<p role="alert">行星弧相位容许度必须为0–12°的有限数值。</p>}
    {!validZone&&<p role="alert">行星弧目标时区必须为有效的±HH:MM。</p>}
    {!valid&&<p role="status">缺少出生时间或地点，请先补充本命资料。</p>}
    {updating&&<p role="status">{displayed?'行星弧盘更新中，当前显示上次结果。':'正在计算行星弧盘…'}</p>}
    {(currentError||localError)&&<p role="alert">{currentError||localError}{displayed?'，当前显示上次结果。':''}</p>}
 </>;
  const stage=<div className="planetary-arc-wheel xy-chart-side-stage" aria-label="行星弧向运星盘">{wheelData&&<>
     <AstroReturnComparisonWheel natal={displayedNatal} frameChart={chart} returned={wheelData} returnInside={false}
       insideLabel="行星弧" outsideLabel="本命" title="行星弧双盘"
       showDerivedPoints includeLots referenceGlyphs referenceLayout fillDesktopCanvas chartFlags={display.flags} chartInfo={{params,date:displayed?.date||''}} visibleObjects={[...display.planets,...display.lots]}
       showPointDegrees={showChartDegrees(display.flags)} showNatalAspects
       showAspectLines={display.flags.includes(DISPLAY_ASPECTS)} includeOuterAspects={display.flags.includes(DISPLAY_OUTER_ASPECTS)}/>
     <ReturnMobilePositions view="doublechart" natal={displayedNatal} returned={wheelData} second={null} returnInside={false}
       returnLabelOverride="行星弧盘" showPlanets={display.flags.includes(DISPLAY_PLANETS)} showDegrees={showChartDegrees(display.flags)} planets={display.planets} lots={display.lots}/>
   </>}{feedback}</div>;
  const controls=<section data-workbench-settings="" className="planetary-arc-controls xy-chart-side-settings" aria-label="行星弧设置">
    <h3>行星弧</h3>
    <CivilTimeGroup label="时间选择" zone={dirZone}
      stepper={<CivilTimeStepper label="行星弧" step={step} onStepChange={setStep} onShift={move}
       backwardLabel="行星弧向前一步" forwardLabel="行星弧向后一步" stepLabel="行星弧步长"
       onNow={now} onApply={()=>apply()} applyDisabled={!validOrb||!validZone||!validDate||!time}/> }>
      <DivinationTimeField label="行星弧" triggerLabel="行星弧时间选择" value={{date,time,zone:dirZone}}
        onCommit={next=>{setDate(next.date);setTime(next.time);setDirZone(next.zone);apply({date:next.date,time:next.time,dirZone:next.zone});}}
        step={step} onStepChange={setStep} onShift={move} onNow={now}/>
    </CivilTimeGroup>
    <div className="planetary-arc-caption">行星弧设置</div>
    <div className="planetary-arc-settings">
      <div className="planetary-arc-option"><span>弧源天体</span><XQSelect ariaLabel="弧源天体" value={arcSource}
        onChange={source=>{const minute=time.slice(0,5);setArcSource(source);setTime(minute);apply({arcSource:source,time:minute},true);}}
        options={ARC_SOURCES.map(id=>({value:id,label:ARC_LABELS[id]}))}/></div>
      <div className="planetary-arc-option"><span>南北交逆移</span><XQSelect ariaLabel="交点逆旋" value={String(nodeRetrograde)} onChange={selected=>{const value=selected==='true';setNodeRetrograde(value);saveNodeRetrograde(value);apply({nodeRetrograde:value,date});}} options={[{value:'false',label:'否'},{value:'true',label:'是'}]}/></div>
      <div className="planetary-arc-option"><span>相位容许度</span><XQSelect ariaLabel="相位容许度" value={orbText} onChange={value=>{setOrb(Number(value));apply({asporb:Number(value),date});}}
       options={[...(!orbOptions.includes(asporb)?[{value:orbText,label:`${orbText}度`,disabled:true}]:[]),...orbOptions.map(v=>({value:String(v),label:`${v}度`}))]}/></div>
    </div>
    {phone&&feedback}
   </section>;
  const details=<div className="planetary-arc-content xy-chart-side-results">
    <div className="planetary-arc-caption">向运星 → 本命 相位</div>
    {phone&&feedback}
    {displayed&&<div className="planetary-arc-aspects">
     <SharedTable density="compact" className="horosa-pd-pixel-table" aria-label="行星弧向运对本命相位">
      <thead><tr><th>向运星</th><th>相位</th><th>本命星</th><th>误差</th></tr></thead>
      <tbody>{rows.map((r,i)=><tr key={i}>
       <td>{CELESTIAL_SYMBOLS[r.directId]||""} {CELESTIAL_NAMES_CN[r.directId]||r.directId}</td>
       <td><span className="gold-tag">{ASP_GLYPH[r.aspect]||r.aspect} {ASP_CN[r.aspect]||`${r.aspect}°`}</span></td>
       <td>{CELESTIAL_SYMBOLS[r.natalId]||""} {CELESTIAL_NAMES_CN[r.natalId]||r.natalId}</td>
       <td>{r.delta.toFixed(3)}°</td>
      </tr>)}</tbody></SharedTable>
     {rows.length===0&&<p role="status">当前容许度内无向运相位。</p>}
    </div>}
  <div className="planetary-arc-details">
  {data&&<>
   <p>弧源 {CELESTIAL_NAMES_CN[arcCalc?.source||data.arcSource||arcSource]
     ||arcCalc?.source||data.arcSource||arcSource}：
    {arcCalc?<>本命 {arcCalc.natalLon.toFixed(4)}° → 推运 {arcCalc.progressedLon.toFixed(4)}°，
    统一旋转 {arcCalc.signedRotation>=0?"+":""}{arcCalc.signedRotation.toFixed(4)}°
    （弧差 {arcCalc.rotation.toFixed(4)}°）</>
    :<>缺少弧源位置，无法计算旋转角。</>}
    ；目标 {data.date}。</p>
   <p>星体与特殊点 {arcObjects.length} 项、本命宫头 {arcHouses.length} 项、阿拉伯点 {arcLots.length} 项。</p>
   <div style={{display:"flex",flexWrap:"wrap",gap:14}}>
    <label><Checkbox aria-label="显示行星弧12宫头"
      checked={showCusps} onCheckedChange={checked =>setShowCusps(checked)}/>
      本命宫头 · {arcHouses.length} 项</label>
    <label><Checkbox aria-label="显示行星弧阿拉伯点"
      checked={showLots} onCheckedChange={checked =>setShowLots(checked)}/>
      阿拉伯点 · {arcLots.length} 项</label>
   </div>
   {showCusps&&
     <SharedTable density="compact" containerProps={{"className":"desktop-table-container","style":{maxHeight:210,overflow:"auto",marginBottom:10}}} className="horosa-pd-pixel-table" aria-label="行星弧十二宫头">
      <thead><tr><th>宫头</th><th>本命宫头黄经</th></tr></thead>
      <tbody>{arcHouses.map((h, idx)=><tr key={h.id} className={idx % 2 === 1 ? 'odd-row' : ''}>
       <th>{h.id}</th><td>{Number.isFinite(h.lon)?Number(h.lon).toFixed(6)+"°":"—"}</td></tr>)}</tbody>
     </SharedTable>
   }
   {showLots&&
     <SharedTable density="compact" containerProps={{"className":"desktop-table-container","style":{maxHeight:260,overflow:"auto",marginBottom:10}}} className="horosa-pd-pixel-table" aria-label="行星弧阿拉伯点目录">
      <thead><tr><th>阿拉伯点</th><th>本命黄经</th><th>真实推运黄经</th></tr></thead>
      <tbody>{arcLots.map((l, idx)=>{
       // 推运黄经来自响应，本命黄经来自本命盘的独立阿拉伯点目录。
       const natalLot=lots.find(o=>o.id===l.id);
       return <tr key={l.id+idx} className={idx % 2 === 1 ? 'odd-row' : ''}>
       <th>{l.id}</th>
       <td>{natalLot&&Number.isFinite(natalLot.lon)?Number(natalLot.lon).toFixed(6)+"°":"—"}</td>
       <td>{Number.isFinite(l.lon)?Number(l.lon).toFixed(6)+"°":"—"}</td></tr>;})}</tbody>
     </SharedTable>
   }
  </>}
  </div>
  </div>;
  return <div hidden={!visible}><ResponsiveWorkbench loadingSkeleton={{ layout: "wheel" }} initialLoading={updating&&!displayed} loadingLabel="行星弧盘" desktopColumns="chart-side-stacked" title="行星弧" detailsLabel="相位" workspaceLabel="行星弧向运"
  className="technique-sub-panel direction-planetary-arc planetary-workbench" overlayClassName="planetary-arc-overlay"
  preserveStage active={visible&&active} settings={controls} stage={stage} details={details}/></div>;
}

