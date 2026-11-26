import { Table as SharedTable } from "@/components/ui/table";
import { TechniqueSkeleton } from "../components/workbench/TechniqueSkeleton";
import { Checkbox } from "@/components/ui/checkbox";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Input as ShadcnInput } from "@/components/ui/input";
import {useEffect,useMemo,useRef,useState} from "react";
import {registerAiSnapshot} from "../ai/snapshotRegistry";
import {buildMinorSnapshotText,saveMinorSnapshot} from "../ai/original/astro/minorSnapshotPersist";
import {invalidateTechniqueSnapshot} from "../ai/techniqueSnapshots";
import {sourceSignature} from "../ai/sourceIdentity";
import {
 buildPersianHits, persianReferenceNatal, PERSIAN_MAX_YEARS_OPTIONS, PERSIAN_YEAR_TYPES, persianYearDays,
 type PersianArcRate, type PersianArcDirection, type PersianYear,
} from "./persianSymbolicOriginal";
import {AstroReturnComparisonWheel} from "./AstroReturnComparisonWheel";
import {ReturnMobilePositions} from "./ReturnMobilePositions";
import {ResponsiveWorkbench} from "../components/workbench/ResponsiveWorkbench";
import {useCompactViewport} from "../pages/home/useCompactViewport";
import {useAstroChartDisplay} from "./useAstroChartDisplay";
import {DISPLAY_PLANETS,DISPLAY_ASPECTS,DISPLAY_OUTER_ASPECTS,showChartDegrees} from "../renderers/astroSettings/chartDisplayStore";
import { invokeAstroPredictiveNative } from "./astroPredictiveNativeRpc";
import {transitOrbDefault,useTransitOrb} from "./transitOrbFollow";
import { buildVerifiedAstroRadix } from "../renderers/astroOriginalRadixParams";
import { parseCivilInputDate, civilInputMomentWallMs, civilLastDayOfMonth, astroYear, displayYear } from "../platform/calendar/civilCalendar";
import {chartZoneCurrentCivil} from "../renderers/astroOriginalRadixParams";
import {shiftAstroCivilTime,type AstroCivilStep} from "../renderers/astroSettings/astroCivilStep";
import {bodyMeaning,useAstroMeaningTooltip} from "../renderers/astro/AstroMeaningTooltip";
import {TimedPredictiveControls} from "./TimedPredictiveControls";
import {XQSelect} from "../components/xq-ui";
import {DIRECTED_FIGURES_SETTINGS_EVENT} from './directedFigureSettings';
import "./TimedPredictiveV3132.css";
import "./persianV3132.css";
// @ts-expect-error original JavaScript font mapping
import {AstroMsg} from "../renderers/astroClassical/astroText";

const CN:Record<string,string>={Sun:"太阳",Moon:"月亮",Mercury:"水星",
 Venus:"金星",Mars:"火星",Jupiter:"木星",Saturn:"土星",
 "North Node":"北交点","South Node":"南交点",Asc:"上升",MC:"中天",Desc:"下降",IC:"天底"};
const sym=(id:string)=>CN[id]||id;
const aspectGlyph=(angle:number)=>`${angle}º`;
/** 年弧口径 → 每年推进度（与契约 `persianchart` 的 rateKey 分支同表）。 */
const RATE_DEG:Record<string,number>={persian:1,prophected:30,naibod:0.9856473};
const settingsKey='horosa.direction.settings.v1';
function readSettings(){try{return JSON.parse(localStorage.getItem(settingsKey)||'{}')?.values||{};}catch{return {};}}
function saveSettings(update:Record<string,unknown>){try{const old=JSON.parse(localStorage.getItem(settingsKey)||'{}');localStorage.setItem(settingsKey,JSON.stringify({...old,v:1,values:{...old.values,...update}}));window.dispatchEvent(new Event(DIRECTED_FIGURES_SETTINGS_EVENT));}catch{/* optional storage */}}

export type PersianPanelSession={date:string;time:string;step:AstroCivilStep;rate:PersianArcRate;direction:PersianArcDirection;orb:number;nodeRetrograde:boolean;maxYears:number;persianYear?:PersianYear};
export function AstroPersianOriginalPanel({chart,chartParams,visible=true,active=true,savedSession,onSessionChange}:{chart?:any;chartParams?:any;visible?:boolean;active?:boolean;savedSession?:PersianPanelSession;onSessionChange?:(session:PersianPanelSession)=>void}){
 const initial=useMemo(()=>{
  const zone=String(chartParams?.zone||chart?.params?.zone||'+08:00');
  try {const v=chartZoneCurrentCivil(new Date(Date.now()+86400000),zone);return {date:v.date,time:v.time.slice(0,5)};}
  catch {const v=chartZoneCurrentCivil(new Date(Date.now()+86400000),'+00:00');return {date:v.date,time:v.time.slice(0,5)};}
 },[]);
 const [date,setDate]=useState(savedSession?.date??initial.date);
 const [time,setTime]=useState(savedSession?.time??initial.time);
 const currentDate=parseCivilInputDate(date);
 const [step,setStep]=useState<AstroCivilStep>(savedSession?.step??'4m');
 const [retry,setRetry]=useState(0);
 const [rate,setRate]=useState<PersianArcRate>(()=>{const v=savedSession?.rate??readSettings().persianRateKey;return ['persian','prophected','naibod','periodic'].includes(v)?v:'persian';});
 const [persianYear,setPersianYear]=useState<PersianYear>(()=>{const v=savedSession?.persianYear??readSettings().persianYear;return Object.hasOwn(PERSIAN_YEAR_TYPES,v)?v:'solar';});
 const [direction,setDirection]=useState<PersianArcDirection>(()=>savedSession?.direction??(readSettings().persianDirection==='converse'?'converse':'direct'));
 const [orb,setOrb]=useTransitOrb('persiandirected',()=>{return savedSession?.orb??transitOrbDefault();});
 const [nodeRetrograde,setNodeRetrograde]=useState(savedSession?.nodeRetrograde??false);
 const [maxYears,setMaxYears]=useState<number>(()=>{const v=savedSession?.maxYears??Number(readSettings().persianMaxYears);return (PERSIAN_MAX_YEARS_OPTIONS as readonly number[]).includes(v)?v:90;});
 const sessionCallback=useRef(onSessionChange);sessionCallback.current=onSessionChange;
 useEffect(()=>{sessionCallback.current?.({date,time,step,rate,direction,orb,nodeRetrograde,maxYears,persianYear});},[date,time,step,rate,direction,orb,nodeRetrograde,maxYears,persianYear]);
 const [raw,setRaw]=useState<{data:any;key:string;sourceKey:string;date:string;params:any;frameChart:any;rate:PersianArcRate;direction:PersianArcDirection}|null>(null);
 const [failure,setFailure]=useState<{key:string;message:string}|null>(null);
 const display=useAstroChartDisplay();
 const meaning=useAstroMeaningTooltip();
 const {close:closeMeaning}=meaning;
 useEffect(()=>{closeMeaning();},[chart,rate,direction,maxYears,closeMeaning]);
 const glyph=(id:string)=>AstroMsg[id]?<span {...meaning.trigger<HTMLSpanElement>(bodyMeaning(id),sym(id))}>
  <span title={sym(id)} style={{fontFamily:'ywastro',fontSize:'1.1em',lineHeight:1,display:'inline-block'}}>{AstroMsg[id]}</span>
 </span>:sym(id);
 const radix=useMemo(()=>buildVerifiedAstroRadix(chart,chartParams),[chart,chartParams]);
 const birthDate=String(radix.params?.date||"").split(/[ T]/)[0];
 const birthTime=String(radix.params?.time||"00:00:00");
 // DateTime.format('YYYY-MM-DD HH:mm') emits the signed year without
 // padding. Keep the civil input padded internally but send and snapshot
 // the reference representation, including early AD and BCE years.
 const datetime=currentDate&&/^\d{2}:\d{2}$/.test(time)?`${currentDate.year}-${String(currentDate.month).padStart(2,'0')}-${String(currentDate.day).padStart(2,'0')} ${time}`:"";
 const birthMs=civilInputMomentWallMs(`${birthDate} ${birthTime}`);
 const targetMs=datetime?civilInputMomentWallMs(datetime):NaN;
 const age=Number.isFinite(birthMs)&&Number.isFinite(targetMs)?(targetMs-birthMs)/86400000/persianYearDays(persianYear):null;
 const move=(direction:1|-1)=>{try{
  let v=shiftAstroCivilTime(date,time,step,direction);
  // DateTime.addMonth/addYear moves an overflowing day to the first of the
  // following month; editing the month field itself clamps to its last day.
  if(currentDate&&(step==='1mo'||step==='1y')){
   const total=astroYear(currentDate.year)*12+currentDate.month-1+(step==='1mo'?direction:direction*12);
   const targetYear=displayYear(Math.floor(total/12)),targetMonth=((total%12)+12)%12+1;
   if(currentDate.day>civilLastDayOfMonth(targetYear,targetMonth)){
    const next=total+1,year=displayYear(Math.floor(next/12)),month=((next%12)+12)%12+1;
    v={...v,date:`${year<0?'-':''}${String(Math.abs(year)).padStart(4,'0')}-${String(month).padStart(2,'0')}-01`};
   }else if(step==='1y'&&targetYear===1582&&targetMonth===10&&currentDate.day>=5&&currentDate.day<=14){
    // DateTime.addYear moves the missing civil days forward even when the
    // year step itself goes backward; month steps use their own direction.
    v={...v,date:`1582-10-${String(currentDate.day+10).padStart(2,'0')}`};
   }
  }
  // Reference PlusMinusTime parses the natal startTime in DateTime's +08:00
  // default zone and compares its instant with the target in the natal zone.
  // The bound applies to the minus button only, not to direct edits or plus.
  const z=/^([+-])(\d{2}):?(\d{2})$/.exec(String(radix.params.zone||''));
  const nextMs=civilInputMomentWallMs(`${v.date} ${v.time}`);
  if(direction<0&&radix.hasBirth&&z&&Number.isFinite(birthMs)&&Number.isFinite(nextMs)){
   const zoneMinutes=(Number(z[2])*60+Number(z[3]))*(z[1]==='-'?-1:1);
   if(nextMs-zoneMinutes*60000<birthMs-8*3600000)return;
  }
  setDate(v.date);setTime(v.time.slice(0,5));
 }catch{/* invalid input stays editable */}};
 const now=()=>{try{const v=chartZoneCurrentCivil(new Date(),String(radix.params.zone||'+00:00'));setDate(v.date);setTime(v.time.slice(0,5));}catch{/* invalid zone */}};
 const changeAge=(value:number)=>{if(!Number.isFinite(value)||value<0||value>140)return;try{let v={date:birthDate,time:birthTime};for(let i=0;i<Math.floor(value);i++)v=shiftAstroCivilTime(v.date,v.time,'1y',1);setDate(v.date.replaceAll('/','-'));setTime(v.time.slice(0,5));}catch{/* invalid birth */}};
 const validOrb=Number.isFinite(orb)&&orb>=0&&orb<=15;
 const signature=sourceSignature(chart);
 // Keep a previous wheel only for the same verified source, and keep the
 // natal frame and target date paired with the response that produced it.
 const sourceKey=JSON.stringify([signature,radix.params]);
 const requestKey=JSON.stringify([sourceKey,datetime,rate,direction,orb,nodeRetrograde,persianYear,retry]);
 const canRequest=visible&&radix.hasBirth&&!!datetime&&validOrb;
 const activeKey=useRef<string|null>(null);activeKey.current=canRequest?requestKey:null;
 const error=failure?.key===requestKey?failure.message:"";
 useEffect(()=>{
  let gone=false;
  if(!canRequest) return ()=>{gone=true;};
  setFailure(null);
  invokeAstroPredictiveNative<any>("astro_predictive_native",{method:"persianchart",params:{
   ...radix.params,
   datetime,
   dirZone:radix.params.zone,
   rateKey:rate,
   persianYear,
   direction,
   asporb:orb,
   nodeRetrograde,
  }})
   .then((r)=>{
    if(gone||activeKey.current!==requestKey)return;
    if(!Array.isArray(r?.chart?.objects)||!Array.isArray(r?.natalChart?.chart?.objects))throw new Error("波斯向运结果不完整");
    setRaw({data:r,key:requestKey,sourceKey,date:datetime,params:radix.params,frameChart:chart,rate,direction});
    setFailure(null);
   })
   .catch((e)=>{if(!gone&&activeKey.current===requestKey)setFailure({key:requestKey,message:e instanceof Error?e.message:String(e)});});
  return ()=>{gone=true;};
 },[requestKey,canRequest]);
 const displayedRaw=canRequest&&raw?.sourceKey===sourceKey?raw:null;
 const displayed=useMemo(()=>{
  if(!displayedRaw)return null;
  const result=displayedRaw.data;
  const ageYears=Number(result.ageYears);
  return {
   objects: result.chart.objects as any[],
   aspects: Array.isArray(result.chart.aspects)?result.chart.aspects as any[]:[],
   natal: result.natalChart.chart.objects as any[],
   natalChart: result.natalChart,
   arc: (result.rateKey||displayedRaw.rate)==='periodic'?null:Number.isFinite(ageYears)?ageYears*(RATE_DEG[String(result.rateKey||displayedRaw.rate)]??1)*((result.direction||displayedRaw.direction)==='converse'?-1:1):0,
  };
 },[displayedRaw]);
 // Exports must never use the previously displayed result for new inputs.
 const data=displayedRaw?.key===requestKey&&!error?displayed:null;
 const updating=canRequest&&!data&&!error;
 // 应期年表：忠实移植JS buildPersianHits（相位集 0/60/90/120/180，七政为向运星）
 const natal=useMemo(()=>radix.hasBirth?persianReferenceNatal(chart):null,[chart,radix.hasBirth]);
 const hits=useMemo(()=>buildPersianHits(natal,{rateKey:rate,maxYears,direction,persianYear}),
  [natal,rate,maxYears,direction,persianYear]);
 // The reference's DateTime formats the minute input with seconds in the snapshot.
 const snapshotTime=datetime?`${datetime}:00`:'';
 useEffect(()=>{
  if(!data||!saveMinorSnapshot("persiandirected",natal,{rateKey:rate,direction,maxYears,persianYear,datetime:snapshotTime},undefined,{sourceSignature:signature}))
   invalidateTechniqueSnapshot("persiandirected",signature);
 },[natal,rate,direction,maxYears,persianYear,snapshotTime,data,signature]);
 useEffect(()=>{
  const refresh=(event:Event)=>{
   const detail=(event as CustomEvent).detail;
   if(detail?.module!=="persiandirected"||!data)return;
   const opts={rateKey:rate,direction,maxYears,persianYear,datetime:snapshotTime};
   const text=buildMinorSnapshotText("persiandirected",natal,opts);
   if(text&&saveMinorSnapshot("persiandirected",natal,opts,undefined,{sourceSignature:signature}))detail.snapshotText=text;
   else invalidateTechniqueSnapshot("persiandirected",signature);
  };
  window.addEventListener('horosa:refresh-module-snapshot',refresh);
  return()=>window.removeEventListener('horosa:refresh-module-snapshot',refresh);
 },[natal,rate,direction,maxYears,persianYear,snapshotTime,data,signature]);
 const nearest=useMemo(()=>{
  if(age===null)return [];
  const base=hits.slice().sort((a,b)=>Math.abs(a.age-age)-Math.abs(b.age-age));
  return base.slice(0,12).sort((a,b)=>a.age-b.age);
 },[hits,age]);
 const dirChart=useMemo(()=>{
  if(!displayed||!displayedRaw)return null;
  return {
    result:{chart:{
      objects:displayed.objects,
      houses:displayed.natalChart?.chart?.houses||[],
    },lots:displayedRaw.data?.lots||[]},
  };
 },[displayed,displayedRaw]);
 const fullBox=useRef<HTMLDivElement>(null);
 const anchor=useRef<HTMLTableRowElement>(null);
 const phone=useCompactViewport("(max-width: 767px)");
 const [detailsOpen,setDetailsOpen]=useState(false);
 const lastScrolled=useRef<{box:HTMLDivElement;age:number;index:number;rate:PersianArcRate;direction:PersianArcDirection;maxYears:number}|null>(null);
 const fullHits=hits.slice(0,800);
 let anchorIndex=age===null?-1:fullHits.findIndex(h=>h.age>=age);
 if(age!==null&&anchorIndex<0&&fullHits.length)anchorIndex=fullHits.length-1;
 useEffect(()=>{
  if(age===null||(phone&&!detailsOpen))return;
  const frame=requestAnimationFrame(()=>{
   const box=fullBox.current,row=anchor.current;
   if(!box||!row||!box.getClientRects().length)return;
   const last=lastScrolled.current;
   if(last?.box===box&&Math.abs(age-last.age)<=0.001&&last.index===anchorIndex&&last.rate===rate&&last.direction===direction&&last.maxYears===maxYears)return;
   const offset=row.getBoundingClientRect().top-box.getBoundingClientRect().top+box.scrollTop;
   box.scrollTop=Math.max(0,offset-box.clientHeight/2);
   lastScrolled.current={box,age,index:anchorIndex,rate,direction,maxYears};
  });
  return()=>cancelAnimationFrame(frame);
 },[age,anchorIndex,phone,detailsOpen,rate,direction,maxYears]);
 // AI 快照：仅在已取得真实本命结果时注册（buildPersianDirectedSnapshotText 同口径）
 useEffect(()=>{
  if(!data) return;
  return registerAiSnapshot("direction.persian",()=>({
   id:"direction.persian",
   title:"波斯向运（Persian Directed）",
   sourceSignature:signature,
   text:[
    `象征弧口径：${rate}，年长：${PERSIAN_YEAR_TYPES[persianYear].label}，方向：${direction==="converse"?"逆向 Converse":"顺向"}，应期上限 ${maxYears} 年。`,
    `向运星体 ${data.objects.length} 项，本命上升/中天不旋转。`,
    `应期共 ${hits.length} 条；前 20 条：`,
    ...hits.slice(0,20).map(h=>`${h.age} 岁 ${h.date||"—"} ${h.promittor} ${h.aspect}° 触本命 ${h.significator}`),
    `距目标年龄 ${age} 岁最近：`,
    ...nearest.map(h=>`${h.age} 岁 ${h.date||"—"} ${h.promittor} ${h.aspect}° 触本命 ${h.significator}`),
   ].join(String.fromCharCode(10)),
  }));
 },[data,hits,nearest,rate,direction,maxYears,persianYear,age,signature]);

 const positions=dirChart&&displayed&&<ReturnMobilePositions view="doublechart" natal={displayed.natalChart} returned={dirChart} second={null} returnInside={false} returnLabelOverride="波斯向运盘"
     showPlanets={display.flags.includes(DISPLAY_PLANETS)} showDegrees={showChartDegrees(display.flags)} planets={display.planets} lots={display.lots}/>;
 const wheel=(showPositions:boolean)=><div className="persian-wheel">
   {updating&&(displayed?<p role="status">波斯向运盘更新中，显示上一次结果。</p>:<TechniqueSkeleton layout="wheel" scope="stage" label="波斯向运盘" action="计算" />)}
   {error&&<p role="alert">原生波斯向运未取数：{error}。{displayed?'显示上一次结果。':''} <ShadcnButton unstyled type="button" onClick={()=>setRetry(v=>v+1)}>重试</ShadcnButton></p>}
   {!canRequest&&!error&&<p role="status">{!radix.hasBirth?"需要真实本命星体黄经、两轴及出生时间，不能从固定大中小年限表模拟个人向运。":!datetime?"请选择有效的日期和时间。":!validOrb?"容许度须在 0 至 15 度之间。":""}</p>}
   {dirChart&&displayed&&displayedRaw&&<AstroReturnComparisonWheel natal={displayed.natalChart} frameChart={displayedRaw.frameChart} returned={dirChart} returnInside={false}
    insideLabel="向运" outsideLabel="本命" title="波斯向运双盘" showDerivedPoints includeLots referenceGlyphs referenceLayout fillDesktopCanvas chartInfo={{params:displayedRaw.params,date:displayedRaw.date}} chartFlags={display.flags}
    visibleObjects={[...display.planets,...display.lots]} showPointDegrees={showChartDegrees(display.flags)}
    showNatalAspects showAspectLines={display.flags.includes(DISPLAY_ASPECTS)} includeOuterAspects={display.flags.includes(DISPLAY_OUTER_ASPECTS)}/>}
    {showPositions&&positions}
  </div>;
 const settings=<div data-workbench-settings="" className="persian-head">
    <TimedPredictiveControls name="波斯向运" date={date} time={time} zone={String(radix.params.zone||'+00:00')} step={step} valid={!!datetime&&validOrb&&radix.hasBirth}
     subtitle={age===null?undefined:`当前推运 ${age.toFixed(1)} 岁`}
     description={rate==='periodic'?'内圈为本命、外圈为向运，宫头固定本命。十颗行星各按自身周期推进，交点和阿拉伯点不向运。':'内圈为本命、外圈为向运，宫头固定本命。向运星按所选速率在黄道上均匀推进，与本命点成相位即为应期。'}
     zoneCaption="时区随本命" showZone={false} showSeconds={false} stepOptions={['1y','1mo','1d','1h','4m']}
     onMoment={next=>{setDate(next.date);setTime(next.time.slice(0,5));}} onStep={setStep} onMove={move} onNow={now} onConfirm={()=>setRetry(v=>v+1)}/>
   <div className="persian-settings">
    <div className="pd-tool-group"><span className="pd-label">向运速率</span>
     <XQSelect<PersianArcRate> ariaLabel="波斯向运年弧口径" value={rate} onChange={value=>{setRate(value);saveSettings({persianRateKey:value});}}
      options={[{value:'persian',label:'波斯 1°/年'},{value:'prophected',label:'Prophected 30°/年'},{value:'naibod',label:'Naibod 59′08″/年'},{value:'periodic',label:'周期律（每星一周期）'}]}/></div>
    <div className="pd-tool-group"><span className="pd-label">年长</span>
     <XQSelect<PersianYear> ariaLabel="波斯向运年长" value={persianYear} onChange={value=>{setPersianYear(value);saveSettings({persianYear:value});}}
      options={(Object.keys(PERSIAN_YEAR_TYPES) as PersianYear[]).map(value=>({value,label:PERSIAN_YEAR_TYPES[value].label}))}/></div>
    <div className="pd-tool-group"><span className="pd-label">向运方向</span>
     <XQSelect<PersianArcDirection> ariaLabel="波斯向运方向" value={direction} onChange={value=>{setDirection(value);saveSettings({persianDirection:value});}}
      options={[{value:'direct',label:'Direct（逆时针，黄经 +°/年）',shortLabel:'顺向 Direct'},{value:'converse',label:'Converse（顺时针，黄经 −°/年）',shortLabel:'逆向 Converse'}]}/></div>
    <div className="pd-tool-group"><span className="pd-label">应期年数</span>
     <XQSelect ariaLabel="波斯向运应期上限" value={maxYears} onChange={value=>{setMaxYears(value);saveSettings({persianMaxYears:value});}}
      options={PERSIAN_MAX_YEARS_OPTIONS.map(value=>({value,label:`${value} 年`}))}/></div>
   </div>
   </div>;
 const results=<><p className="persian-summary">双盘：内圈本命、外圈向运（宫头固定本命）。调整时间即可更新盘面。{age!==null&&<span style={{marginLeft:6}}>当前推运 <b>{age.toFixed(1)}</b> 岁。</span>}</p>
   <h4>邻近应期（距此刻最近） <span className="persian-scroll-hint">可左右滑动</span></h4>
   {nearest.length? <SharedTable density="compact" containerProps={{"className":"persian-near-table","role":"region","aria-label":"邻近应期表横向滚动","tabIndex":0}} className="horosa-pd-pixel-table" aria-label="波斯向运邻近应期表">
    <thead><tr><th>年龄</th><th>距今</th><th>向运</th><th>相位</th><th>本命</th></tr></thead>
    <tbody>{nearest.map((h,i)=>{const delta=Math.round((h.age-(age??0))*100)/100;return <tr key={i}>
     <td>{h.age}</td><td>{delta>0?`+${delta}`:delta}</td><td>{glyph(h.promittor)}</td><td>{aspectGlyph(h.aspect)}</td><td>{h.significator.endsWith('宫头')?h.significator:glyph(h.significator)}</td>
    </tr>})}</tbody></SharedTable>:<p>调上方推运时间可定位邻近应期。</p>}
   <h4>终生应期（向运 → 本命） <span className="persian-scroll-hint">可左右滑动</span></h4>
   <SharedTable density="compact" containerProps={{"className":"persian-full-table","ref":fullBox,"role":"region","aria-label":"终生应期表横向滚动","tabIndex":0}} className="horosa-pd-pixel-table" aria-label="波斯向运应期年表">
    <thead><tr><th>年龄</th><th>日期</th><th>向运</th><th>相位</th><th>本命</th></tr></thead>
    <tbody>{fullHits.map((h,i)=><tr key={i} ref={i===anchorIndex?anchor:undefined} className={age!==null&&Math.abs(h.age-age)<=1?"persian-current-range":undefined} style={age!==null&&Math.abs(h.age-age)<=1?{background:'var(--xy-accent-soft)'}:undefined}>
     <td>{h.age}</td><td>{h.date||'—'}</td><td>{glyph(h.promittor)}</td><td>{aspectGlyph(h.aspect)}</td><td>{h.significator.endsWith('宫头')?h.significator:glyph(h.significator)}</td>
    </tr>)}</tbody></SharedTable>
   {hits.length>800&&<p>应期过多，仅显示前 800 条（调小应期年数以聚焦）。</p>}</>;
 const extra=<details className="persian-extra"><summary>更多向运数据</summary>
   <div className="horosa-pd-toolbar">
    <label className="pd-tool-group"><span className="pd-label">目标年龄</span><ShadcnInput unstyled aria-label="波斯向运目标年龄" className="pd-number-input" type="number" min={0} max={140} value={age===null?'':Number(age.toFixed(2))} onChange={e=>changeAge(Number(e.target.value))}/></label>
    <label className="pd-tool-group"><span className="pd-label">容许度</span><ShadcnInput unstyled aria-label="波斯向运容许度" className="pd-number-input" type="number" min={0} max={15} step={0.25} value={orb} onChange={e=>setOrb(Number(e.target.value))}/></label>
    <label><Checkbox aria-label="交点反向移动"  checked={nodeRetrograde} onCheckedChange={checked =>setNodeRetrograde(checked)}/>交点反向移动</label>
   </div>
   {displayed&&<><p>{displayed.arc===null?'周期律：十星各按自身周期推进':<>象征弧：<strong>{displayed.arc.toFixed(6)}°</strong></>}，向运星体 {displayed.objects.length} 个；原始上升、中天黄经保持不动。</p>
    <SharedTable density="compact" containerProps={{"className":"desktop-table-container","style":{maxHeight:540,overflow:'auto'}}} className="horosa-pd-pixel-table" aria-label="波斯向运位置相位表">
     <thead><tr><th>向运体</th><th>本命黄经</th><th>向运黄经</th><th>相位命中（本命点）</th></tr></thead>
     <tbody>{displayed.objects.map((p:any,i:number)=>{const base=displayed.natal.find((n:any)=>n.id===p.id);const aspects=displayed.aspects.find(x=>x.directId===p.id)?.objects||[];return <tr key={p.id||i}>
      <th>{sym(p.id)}</th><td>{Number.isFinite(base?.lon)?Number(base.lon).toFixed(3)+'°':'—'}</td><td>{p.lon.toFixed(3)}°</td>
      <td>{aspects.map((a:any,j:number)=><span key={j} style={{marginRight:8}}>{sym(a.natalId)} {a.aspect}°（{a.delta.toFixed(3)}°）</span>)}</td>
     </tr>})}</tbody></SharedTable></>}
  </details>;
 return <div hidden={!visible}><ResponsiveWorkbench loadingSkeleton={{ layout: "wheel" }} initialLoading={updating&&!displayed} loadingLabel="波斯向运盘" desktopColumns="chart-side" title="波斯向运" workspaceLabel="波斯向运完整象征方向"
  className="technique-sub-panel direction-persian" overlayClassName="persian-mobile-overlay" active={visible&&active}
  stage={<>{wheel(false)}{age!==null&&<p className="persian-mobile-summary">当前推运 {age.toFixed(1)} 岁</p>}</>} settings={settings}
  details={<>{results}{extra}</>} detailsLabel="资料" mobileDetails={<>{positions}{results}{extra}{meaning.tooltip}</>}
  detailsOpen={detailsOpen} onDetailsOpenChange={setDetailsOpen}
  desktopContent={<>{wheel(true)}<section className="persian-side timed-predictive-side" aria-label="波斯向运设置与结果">{settings}{results}{extra}</section>{meaning.tooltip}</>}/></div>;
}

