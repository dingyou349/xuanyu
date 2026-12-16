import "@/styles/modules/direction/direction-styles";
import { Table as SharedTable } from "@/components/ui/table";
import { Checkbox } from "@/components/ui/checkbox";
import { NativeSelect as ShadcnNativeSelect } from "@/components/ui/native-select";
import { Input as ShadcnInput } from "@/components/ui/input";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { TechniqueSkeleton } from "../components/workbench/TechniqueSkeleton";
import {useEffect,useMemo,useState,type ComponentProps} from "react";
import {civilInputDateToSlash,parseCivilInputDate,astroYear,formatCivilDate} from "../platform/calendar/civilCalendar";
import {invokeAstroPredictiveNative} from "./astroPredictiveNativeRpc";
import {buildVerifiedAstroRadix} from "../renderers/astro/astroOriginalRadixParams";
import {AstroReturnComparisonWheel} from "./AstroReturnComparisonWheel";
import {registerAiSnapshot} from "../ai/snapshotRegistry";
import {AstroWheel} from "../renderers/astro/AstroWheel";
import {AstroDoubleWheel} from "./components/AstroDoubleWheel";
import {SwissTransitWindow} from "./AstroSwissEventTimelinePanel";
import {invalidateTechniqueSnapshot,saveTechniqueSnapshot} from "../ai/techniqueSnapshots";
import {sourceSignature} from "../ai/sourceIdentity";
import {buildPredictiveSnapshotText} from "../ai/original/predictive/predictiveAiSnapshot";
import {dirResultFrom,natalChatObjFrom} from "../ai/original/predictive/panelAdapters";
import {ORIGINAL_PROGRESSION_ASPECTS,ORIGINAL_PROGRESSION_DEFAULT_ASPECTS,
 originalProgressionSelection} from "./astroProgressionAspectsOriginal";
import type {SubmittedPredictiveTarget} from './submittedPredictiveTarget';
import {asOptionalRecord,asRecord,asString,type DirectionChartLike,type DirectionParamsLike,type UnknownRecord} from './directionTypes';
type ChartProps={chart:DirectionChartLike;chartParams:DirectionParamsLike};
type Point={id:string;lon:number;sign?:string;signlon?:number;[key:string]:unknown};
type House={id:string;lon:number;[key:string]:unknown};
type Position={id:string;lon:number;sign:string;signlon:number};
type Aspect={a:string;b:string;aspect:number;orb:number};
type Lot={id:string;lon:number;natalLon?:number;house?:string};
/** 原生 aspect 的嵌套形状：{directId, objects:[{natalId, aspect, delta}]}（delta 即容许度）。 */
type AspectGroup={directId:string;objects?:Array<{natalId:string;aspect:number;delta:number}>};
type WheelChart={objects?:Point[];houses?:House[];aspects?:AspectGroup[]};
/**
 * 原生回包（rust/server-rs 金标 predict-native.json.gz）。两种形状并存：
 * - solar_arc：{date, chart:{objects,aspects}(无 houses), natalChart:{chart}, lots}
 * - transits ：{date, pos, chart:{objects,aspects}, dirParams, lots, dirChart:{params,chart,...}}
 * 旧的扁平形状（positions/aspectsToNatal/target/chart.houses/natal）保留兼容，用于既有面板样本。
 */
type Result={
 date?:string;
 chart?:WheelChart;
 natalChart?:{chart?:WheelChart};
 dirChart?:{params?:UnknownRecord;chart?:WheelChart};
 pos?:{lat:number;lon:number};
 dirParams?:UnknownRecord;
 lots?:Lot[];
 arc?:number;positions?:Position[];aspectsToNatal?:Aspect[];
 target?:{date:string;time:string};progressedJd?:number;sourceYearLength?:number;
 nodeRetrograde?:boolean;
 natal?:{chart?:WheelChart;lots?:Lot[]};};
const CN:Record<string,string>={Sun:"太阳",Moon:"月亮",Mercury:"水星",Venus:"金星",Mars:"火星",
 Jupiter:"木星",Saturn:"土星",Uranus:"天王星",Neptune:"海王星",Pluto:"冥王星",
 Chiron:"凯龙", "North Node":"北交点", "South Node":"南交点",
 Syzygy:"产前朔望", "Pars Fortuna":"福点", "Dark Moon":"暗月",
 "Purple Clouds":"紫气",Pholus:"福卢斯",Ceres:"谷神",Pallas:"智神",
 Juno:"婚神",Vesta:"灶神",Intp_Apog:"月远点",Intp_Perg:"月近点",
 MoonSun:"日月中点",SaturnMars:"土火中点",JupiterVenus:"木金中点",
 Asc:"上升",Desc:"下降",MC:"中天",IC:"天底"};
function useActualChart(chart:DirectionChartLike,params:DirectionParamsLike){
 return useMemo(()=>{
  const verified=buildVerifiedAstroRadix(chart,asOptionalRecord(params));
  return verified.hasBirth?verified.params:null;
 },[chart,params]);
}
/** 回包 `date:"2026-10-02 12:00:00"` → 面板「目标本地时间」两段；旧形状的 target 优先。 */
function targetOf(data:Result|null):{date:string;time:string}{
 if(data?.target?.date) return data.target;
 const raw=String(data?.date||data?.dirParams?.date||"").trim();
 if(!raw) return {date:"",time:""};
 const [date,time]=raw.split(/\s+/);
 return {date:date||"",time:time||""};
}
/** 黄金角差：把 (lon - natalLon) 去环绕到 (-180,180]。 */
function wrap180(value:number){
 let d=value%360;
 if(d>180) d-=360;
 if(d<=-180) d+=360;
 return d;
}
type ArcReading={value:number;pairs:number;spread:number;computed:boolean};
/**
 * 太阳弧角：**只用真实黄经算**——同 id 点 (推运 lon − 本命 lon) 去环绕后取中位数。
 * 旧回包自带 arc 时直接用它（computed=false）；同 id 点对不上且无 arc 时返回 null（面板显示「—」）。
 */
function solarArcOf(points:Point[],natalPoints:Point[],given:number|undefined):ArcReading|null{
 if(typeof given==="number"&&Number.isFinite(given)) return {value:given,pairs:0,spread:0,computed:false};
 const natalLons=new Map<string,number>();
 for(const p of natalPoints){const lon=Number(p.lon); if(Number.isFinite(lon)) natalLons.set(String(p.id),lon);}
 const deltas:number[]=[];
 for(const p of points){
  const natalLon=natalLons.get(String(p.id));
  const lon=Number(p.lon);
  if(natalLon===undefined||!Number.isFinite(lon)) continue;
  deltas.push(wrap180(lon-natalLon));
 }
 if(!deltas.length) return null;
 const sorted=deltas.toSorted((a,b)=>a-b);
 const mid=Math.floor(sorted.length/2);
 const median=sorted.length%2===1?sorted[mid]:(sorted[mid-1]+sorted[mid])/2;
 return {value:median,pairs:deltas.length,spread:sorted[sorted.length-1]-sorted[0],computed:true};
}
type TransitView="transit"|"natal"|"compare";

export function AstroTrueSolarArcTransitPanel({chart,chartParams,method,initialTarget}:ChartProps&{method:"solar_arc"|"transits";initialTarget?:SubmittedPredictiveTarget}){
 // 流年法三盘：天象盘 / 原命盘 / 对比盘（内外圈可切，AstroGivenYear.js 同口径）
 const cParams=asRecord(asRecord(chart).params),cpRec=asRecord(chartParams);
 const [transitView,setTransitView]=useState<TransitView>("transit");
 const [transitInverse,setTransitInverse]=useState<boolean>(false);
 const currentYear=new Date().getFullYear();
 const birthYear=parseCivilInputDate(asString(cParams.date||cParams.birth).split(/[ T]/)[0])?.year;
 const [age,setAge]=useState(Math.max(0,currentYear-(birthYear?astroYear(birthYear):currentYear)));
 const [targetDate,setTargetDate]=useState(()=>initialTarget?.date ?? new Date().toISOString().slice(0,10));
 const [targetTime,setTargetTime]=useState(initialTarget?.time ?? "12:00:00");
 const [arcTargetMode,setArcTargetMode]=useState<"age"|"date">(initialTarget ? "date" : "age");
 const [nodeRetrograde,setNodeRetrograde]=useState(false);
 const [dirZone,setDirZone]=useState(()=>initialTarget?.zone ?? (asString(cpRec.dirZone||cpRec.zone||cParams.zone)||"+00:00"));
 const [orb,setOrb]=useState(1.5);
 const [transitAspects,setTransitAspects]=useState<number[]>(()=>[...ORIGINAL_PROGRESSION_DEFAULT_ASPECTS]);
 const [extraTransits,setExtraTransits]=useState("");
 const transitSelection=useMemo(()=>{
  try{return {value:originalProgressionSelection(transitAspects,orb,extraTransits),error:""};}
  catch(e){return {value:null,error:e instanceof Error?e.message:String(e)};}
 },[transitAspects,orb,extraTransits]);
 const validOrb=Number.isFinite(orb)&&orb>=0&&orb<=10;
 const [showArcLots,setShowArcLots]=useState(false);
 const [showAllArcPoints,setShowAllArcPoints]=useState(true);
 const [response,setResponse]=useState<{key:string;data:Result}|null>(null),[error,setError]=useState(""),[loading,setLoading]=useState(false);
 const natal=useActualChart(chart,chartParams);
 /**
  * 目标时刻的契约形状（`rust/xuanyu-contract/src/astro_predictive.rs::target_moment`）：
  * `solararc` 一类「目标时刻」方法**必须**带 `targetDate`，缺则 InvalidInput；
  * `transits`（流年法）另需顶层 `datetime`（`givenyear` 直接读 params["datetime"]）。
  * 因此 age 模式也要就地换算成「出生日 + N 年」，不能只上送 targetAge（桌面旧引擎认它，web 通道不认）。
  * 容许度键名统一为 `asporb`（TARGET_MOMENT 白名单），`orb` 仅作面板显示态保留。
  */
 const birthDate=asString(cParams.date||cParams.birth).split(/[ T]/)[0];
 const birthTime=asString(cParams.time)||"12:00:00";
 const ageToDate=(years:number)=>{
  const birth=parseCivilInputDate(birthDate);
  if(!birth) return targetDate;
  const y=astroYear(birth.year)+Math.max(0,Math.floor(Number(years)||0));
  return formatCivilDate(y,birth.month,birth.day);
 };
 const targetMoment=arcTargetMode==="date"
  ?{targetDate,targetTime}
  :{targetAge:age,targetDate:ageToDate(age),targetTime:birthTime};
 const requestKey=JSON.stringify([sourceSignature(chart),chartParams,natal,method,age,arcTargetMode,targetDate,targetTime,dirZone,nodeRetrograde,orb,validOrb,transitSelection,birthDate,birthTime]);
 const data=response?.key===requestKey?response.data:null;
 useEffect(()=>{
  let cancelled=false;setResponse(null);setError("");
  if(!natal||!validOrb||(method==="transits"&&!transitSelection.value)){
   setLoading(false);
   return()=>{cancelled=true;};
  }
  setLoading(true);
  invokeAstroPredictiveNative<Result>("astro_predictive_native",{method,params:{
   ...natal,
   ...(method==="solar_arc"
    ?{...targetMoment,dirZone,nodeRetrograde,asporb:orb}
    :{targetDate,targetTime,datetime:`${targetDate} ${targetTime}`,...transitSelection.value,asporb:orb})
  }}).then(result=>{if(!cancelled)setResponse({key:requestKey,data:result});})
  .catch(e=>{if(!cancelled)setError(String(e instanceof Error?e.message:e));})
  .finally(()=>{if(!cancelled)setLoading(false);});
  return()=>{cancelled=true;};
 },[requestKey]);
 // 结果解包：新形状 chart.objects/aspects 优先，旧扁平 positions/aspectsToNatal 兼容回落。
 const points=useMemo<Point[]>(()=>{
  const list=data?.chart?.objects;
  if(Array.isArray(list)&&list.length) return list;
  return (data?.positions||[]).map(p=>({...p,lon:Number(p.lon)}));
 },[data]);
 const aspects=useMemo<Aspect[]>(()=>{
  const nested=data?.chart?.aspects;
  if(Array.isArray(nested)&&nested.length)
   return nested.flatMap(group=>(group.objects||[]).map(item=>({
    a:String(group.directId),b:String(item.natalId),aspect:Number(item.aspect),orb:Number(item.delta)})));
  return (data?.aspectsToNatal||[]).map(item=>({a:item.a,b:item.b,aspect:Number(item.aspect),orb:Number(item.orb)}));
 },[data]);
 const natalChart=useMemo<WheelChart|undefined>(()=>data?.natalChart?.chart||data?.natal?.chart,[data]);
 const natalPoints=useMemo<Point[]>(()=>Array.isArray(natalChart?.objects)?natalChart!.objects!:[],[natalChart]);
 const natalHouses=useMemo<House[]>(()=>Array.isArray(natalChart?.houses)?natalChart!.houses!:[],[natalChart]);
 const transitChart=useMemo<WheelChart|undefined>(()=>data?.dirChart?.chart||data?.chart,[data]);
 const transitHouses=useMemo<House[]>(()=>{
  if(Array.isArray(data?.chart?.houses)&&data!.chart!.houses!.length) return data!.chart!.houses!;
  return Array.isArray(transitChart?.houses)?transitChart!.houses!:[];
 },[data,transitChart]);
 const target=useMemo(()=>targetOf(data),[data]);
 const arc=useMemo(()=>solarArcOf(points,natalPoints,data?.arc),[points,natalPoints,data]);
 /** 太阳弧整体旋转本命：宫头按同一弧角旋转（回包 chart 未自带 houses，面板如实标注来源）。 */
 const arcHouses=useMemo<House[]>(()=>{
  if(!arc||!natalHouses.length) return [];
  return natalHouses.map(house=>({...house,lon:((Number(house.lon)+arc.value)%360+360)%360}));
 },[arc,natalHouses]);
 const lots=useMemo<Lot[]>(()=>data?.lots||[], [data]);
 /** 阿拉伯点本命黄经：优先本命点同 id，其次旧回包 lots[].natalLon；都无则不显示该列（不填 0）。 */
 const lotNatalLons=useMemo<Array<number|null>>(()=>{
  const byId=new Map<string,number>();
  for(const point of natalPoints){const lon=Number(point.lon); if(Number.isFinite(lon)) byId.set(String(point.id),lon);}
  for(const lot of (data?.natal?.lots||[])){
   if(byId.has(String(lot.id))) continue;
   if(typeof lot.natalLon==="number"&&Number.isFinite(lot.natalLon)) byId.set(String(lot.id),lot.natalLon);
  }
  return lots.map(lot=>{
   const fromNatal=byId.get(String(lot.id));
   if(fromNatal!==undefined) return fromNatal;
   return typeof lot.natalLon==="number"&&Number.isFinite(lot.natalLon)?lot.natalLon:null;
  });
 },[lots,natalPoints,data]);
 const hasLotNatalColumn=lotNatalLons.some(value=>value!==null);
 // AI 快照：仅在取得真实原生推运结果时注册（流年/太阳弧快照同口径）
 useEffect(()=>{
  if(!data||!points.length) return;
  return registerAiSnapshot(method==="transits"?"direction.transits":"direction.solararc",()=>({
   id:method==="transits"?"direction.transits":"direction.solararc",
   title:method==="transits"?"流年行运（Swiss 真实星历）":"太阳弧推运（Swiss 真实星历）",
   sourceSignature:sourceSignature(chart),
   text:[
    method==="transits"
     ? `目标本地时间：${target.date} ${target.time}；行运星体与特殊点 ${points.length} 项。`
     : `次限太阳弧：${arc?arc.value.toFixed(5):"—"}°；重排本命对象 ${points.length} 项。`,
    ...points.slice(0,24).map(p=>`${p.id} ${p.sign??""} ${Number(p.signlon??0).toFixed(4)}°（黄经 ${Number(p.lon).toFixed(4)}°）`),
    ...aspects.slice(0,40).map(a=>`相位 ${a.a} ${a.aspect}° ${a.b}（容许度 ${Number(a.orb).toFixed(3)}°）`),
   ].join(String.fromCharCode(10)),
  }));
 },[data,method,points,aspects,arc,target,chart]);

 // AI 技法快照（utils/predictiveAiSnapshot.js buildPredictiveSnapshotText 本地实现）：
 // 太阳弧 → 'solararc'；流年 → 'givenyear'（givenyear 就是「指定年天象盘」，result 同为时段盘 chart）。
 // 只在真实原生结果存在时落库；原生嵌套 aspects 由 panelAdapters 一一映射为原版
 // {directId, objects:[{natalId, aspect, delta}]}（delta=容许度 orb），不新增任何数值。
 useEffect(()=>{
  const key=method==="transits"?"givenyear":"solararc";
  if(!data){invalidateTechniqueSnapshot(key,sourceSignature(chart));return;}
  const result=dirResultFrom(data);
  if(!result){invalidateTechniqueSnapshot(key,sourceSignature(chart));return;}
  const natal2=natalChatObjFrom(chart);
  saveTechniqueSnapshot(key,
    buildPredictiveSnapshotText(natal2,{
      datetime:method==="solar_arc"?`${targetMoment.targetDate} ${targetMoment.targetTime}`:`${targetDate} ${targetTime}`,
      dirZone,
      dirLon:cpRec.dirLon??cpRec.lon,
      dirLat:cpRec.dirLat??cpRec.lat,
      tmType:method==="transits"?"transit":arcTargetMode,
      asporb:orb,
      nodeRetrograde,
    },result,key),
    {tab:key,sourceSignature:sourceSignature(chart)});
 },[data,chart,chartParams,method,targetDate,targetTime,dirZone,arcTargetMode,age,birthDate,birthTime,orb,nodeRetrograde]);

 const solar=method==="solar_arc";
 const hasTransitWheel=!solar&&points.length>0&&Boolean(transitChart)&&Array.isArray(transitChart?.objects)&&transitChart!.objects!.length>0;
 return <section aria-label={solar?"真实太阳弧推运":"真实流年行运"} className="technique-sub-panel">
  <div className="sub-panel-banner">
   <h3>{solar?"太阳弧推运 · Swiss Ephemeris":"流年行运 · Swiss Ephemeris"}</h3>
   <p>{solar?"按 365.2421904 天/年求真实太阳弧，旋转完整本命星体、中点、四轴和12宫，并核算45°／135°相位。":
    "以目标时刻瑞士星历计算真实行星位置、逆行及本命相位；不再显示预设星体交角。"}</p>
  </div>
  <div className="xuanyu-pd-toolbar" style={{ marginBottom: 12 }}>
   {solar?<>
    <div className="pd-tool-group">
      <span className="pd-label">目标定位</span>
      <ShadcnNativeSelect unstyled aria-label="太阳弧目标定位方式" className="pd-select" value={arcTargetMode}
        onChange={e=>setArcTargetMode(e.target.value as "age"|"date")}>
        <option value="age">经过年龄（真太阳年）</option>
        <option value="date">日期与时刻</option>
      </ShadcnNativeSelect>
    </div>
    {arcTargetMode==="age"?<div className="pd-tool-group">
      <span className="pd-label">目标年龄</span>
      <ShadcnInput unstyled aria-label="太阳弧目标年龄" className="pd-number-input" type="number" min={0} max={140}
        value={age} onChange={e=>setAge(Number(e.target.value))}/>
    </div>:<>
      <div className="pd-tool-group">
        <span className="pd-label">目标日期</span>
        <ShadcnInput unstyled aria-label="太阳弧目标日期" className="pd-text-input" type="date" value={targetDate}
          onChange={e=>setTargetDate(e.target.value)}/>
      </div>
      <div className="pd-tool-group">
        <span className="pd-label">目标时间</span>
        <ShadcnInput unstyled aria-label="太阳弧目标时间" className="pd-text-input" type="time" step={1} value={targetTime}
          onChange={e=>setTargetTime(e.target.value)}/>
      </div>
      <div className="pd-tool-group">
        <span className="pd-label">目标时区</span>
        <ShadcnInput unstyled aria-label="太阳弧目标时区" className="pd-text-input" type="text" value={dirZone}
          onChange={e=>setDirZone(e.target.value)} style={{width:80}}/>
      </div>
    </>}
    <label className="pd-checkbox-wrap" style={{marginLeft:8}}>
      <Checkbox aria-label="太阳弧交点逆向旋转"  checked={nodeRetrograde}
        onCheckedChange={checked =>setNodeRetrograde(checked)}/>交点逆向旋转
    </label>
   </>:<>
    <div className="pd-tool-group">
      <span className="pd-label">目标日期</span>
      <ShadcnInput unstyled aria-label="行运目标日期" className="pd-text-input" type="date" value={targetDate} onChange={e=>setTargetDate(e.target.value)}/>
    </div>
    <div className="pd-tool-group">
      <span className="pd-label">目标时间</span>
      <ShadcnInput unstyled aria-label="行运目标时间" className="pd-text-input" type="time" step={1} value={targetTime} onChange={e=>setTargetTime(e.target.value)}/>
    </div>
   </>}
   <div className="pd-tool-group">
     <span className="pd-label">容许度</span>
     <ShadcnInput unstyled aria-label="太阳弧行运相位容许度" className="pd-number-input" type="number" min={0} max={10} step={0.5}
       value={orb} onChange={e=>setOrb(Number(e.target.value))}/>
   </div>
  </div>
  {method==="transits"&&<fieldset aria-label="流年相位角选择" style={{display:"flex",gap:9,flexWrap:"wrap",border:'1px solid var(--xy-border-strong, rgba(255,255,255,0.15))',borderRadius:4,padding:'4px 8px',marginBottom:12}}>
    <legend style={{fontSize:11,color:'var(--xy-text-secondary)'}}>行运相位角</legend>
    {ORIGINAL_PROGRESSION_ASPECTS.map(({degree,label})=><label key={degree} className="pd-checkbox-wrap">
      <Checkbox aria-label={`行运相位${degree}度`}
       checked={transitAspects.includes(degree)} onCheckedChange={checked =>setTransitAspects(old=>
        checked?[...old,degree]:old.filter(a=>a!==degree))}/>{label}</label>)}
    <div className="pd-tool-group">
      <span className="pd-label">附加相位角</span>
      <ShadcnInput unstyled aria-label="流年行运自定义相位角" className="pd-text-input" value={extraTransits}
        onChange={e=>setExtraTransits(e.target.value)} placeholder="30,45,135,150"/>
    </div>
   </fieldset>}
  {!validOrb&&<p role="alert" style={{color:'var(--xy-danger)'}}>相位容许度须在0–10°之间。</p>}
  {method==="transits"&&transitSelection.error&&<p role="alert" style={{color:'var(--xy-danger)'}}>{transitSelection.error}</p>}
  {!natal&&<p role="status">缺少真实本命星盘和出生时间，拒绝展示固定或伪造的推运位置。</p>}
  {natal&&validOrb&&(method!=="transits"||transitSelection.value)&&!data&&!error&&<TechniqueSkeleton layout="wheel" scope="stage" label={solar?"太阳弧":"流年行运"} action="计算" />}
  {loading&&data&&<p role="status">正在用瑞士星历计算完整星体和相位…</p>}
  {error&&<p role="alert" style={{color:'var(--xy-danger)'}}>{error}</p>}
  {data&&<div>
   {solar&&<p style={{fontSize:12,margin:'8px 0',color:'var(--xy-text-secondary)'}}>
     真实次限太阳弧：<strong>{arc?arc.value.toFixed(5):"—"}°</strong> · 已重排 {points.length} 项本命对象
     {arc&&arc.computed?` · 由 ${arc.pairs} 个同 id 点黄经差取中位数（极差 ${arc.spread.toFixed(6)}°）`:
       data.sourceYearLength?` · 换算 ${data.sourceYearLength} 天/年`:""}
   </p>}
   {solar&&!arc&&<p role="status" style={{fontSize:12,margin:'4px 0',color:'var(--xy-text-secondary)'}}>
     回包既无 arc 也无同 id 的本命黄经（chart.objects 与 natalChart.chart.objects 对不上），太阳弧角显示「—」，不填猜测值。
   </p>}
   {solar&&points.length>0&&natalPoints.length>0&&<div aria-label="太阳弧与本命双圈盘" style={{margin:'12px 0'}}>
    <label className="pd-checkbox-wrap" style={{marginBottom:8,display:'inline-flex'}}>
      <Checkbox aria-label="太阳弧双圈显示全部中点和虚点"
        checked={showAllArcPoints} onCheckedChange={checked =>setShowAllArcPoints(checked)}/>
      显示全部31项星体、特殊点与中点（标记按真实黄经排布）
    </label>
    <AstroReturnComparisonWheel natal={{chart:{objects:natalPoints,houses:natalHouses}}}
      returned={{chart:{objects:points,houses:arcHouses}}}
      insideLabel="太阳弧" outsideLabel="本命" showDerivedPoints={showAllArcPoints}/>
    {arcHouses.length>0&&<p style={{fontSize:11,margin:'4px 0',color:'var(--xy-text-muted)'}}>
      内圈宫头 = 本命 houses 按同一太阳弧角 {arc?arc.value.toFixed(5):"—"}° 旋转（原生 solar_arc 回包 chart 未自带 houses）。
    </p>}
   </div>}
   {solar&&lots.length>0&&<section aria-label="太阳弧阿拉伯点旋转目录" style={{marginTop:12}}>
    <label className="pd-checkbox-wrap" style={{marginBottom:8,display:'inline-flex'}}>
      <Checkbox aria-label="显示太阳弧全部阿拉伯点"
        checked={showArcLots} onCheckedChange={checked =>setShowArcLots(checked)}/>
      阿拉伯点 · {lots.length} 项（直接旋转本命点，不重新套公式）
    </label>
    {showArcLots&&
     <SharedTable density="compact" containerProps={{"className":"desktop-table-container","style":{overflow:"auto",maxHeight:400}}} className="xuanyu-pd-pixel-table" aria-label="太阳弧阿拉伯点旋转对照表">
       <thead><tr>
        <th>阿拉伯点</th>{hasLotNatalColumn&&<th>本命黄经</th>}<th>太阳弧黄经</th><th>本命宫位</th>
       </tr></thead>
       <tbody>{lots.map((l, idx)=><tr key={l.id} className={idx % 2 === 1 ? 'odd-row' : ''}>
        <th>{l.id}</th>{hasLotNatalColumn&&<td>{lotNatalLons[idx]===null?"—":`${Number(lotNatalLons[idx]).toFixed(6)}°`}</td>}
        <td>{Number(l.lon).toFixed(6)}°</td><td>{l.house||"—"}</td>
       </tr>)}</tbody>
     </SharedTable>
    }
    {showArcLots&&!hasLotNatalColumn&&<p style={{fontSize:11,margin:'4px 0',color:'var(--xy-text-muted)'}}>
     回包 lots 未带本命黄经、natalChart 中也没有同 id 点，故「本命黄经」列不显示（不填 0）。
    </p>}
   </section>}
   {!solar&&<p style={{fontSize:12,margin:'8px 0',color:'var(--xy-text-secondary)'}}>
     完整行运盘：{points.length} 项星体及特殊点；
     主动行运星为十颗行星，本命允许上升点与中天参与相位，所有相位均完整显示。
   </p>}
   {hasTransitWheel&&(()=>{
     const natalWheel=natalPoints.length>0?{name:"原命盘",params:natal,
       result:{chart:{objects:natalPoints,houses:natalHouses}}}:null;
     const transitWheel={name:"天象盘",
       params:{...(natal||{}),date:civilInputDateToSlash(target.date),time:target.time,
         birth:`${civilInputDateToSlash(target.date)} ${target.time||""}`},
       result:{chart:{objects:points,houses:transitHouses}}};
     return <Tabs unstyled aria-label="流年法三盘视图" style={{margin:'12px 0'}} value={transitView}
       onValueChange={value=>{if(value==='transit'||value==='natal'||value==='compare')setTransitView(value);}}>
       <div style={{display:'flex',gap:6,marginBottom:8}}>
         <TabsList unstyled activateOnFocus aria-label="流年盘面视图" style={{display:'flex',gap:6}}>
         {([["transit","天象盘"],...(natalWheel?[["natal","原命盘"],["compare","对比盘"]]:[])] as Array<[TransitView,string]>)
           .map(([key,label])=><TabsTrigger unstyled key={key} value={key}
             style={{padding:'4px 10px',borderRadius:4,cursor:'pointer',
               border:'1px solid var(--xy-border-strong, var(--xy-accent-soft))',
               background:transitView===key?'var(--xy-accent-soft)':'transparent',
               color:transitView===key?'var(--xy-accent)':'var(--xy-text-secondary)'}}>
             {label}</TabsTrigger>)}
         </TabsList>
         {transitView==="compare"&&natalWheel&&<ShadcnNativeSelect unstyled aria-label="流年对比盘内外圈" className="pd-select"
           value={transitInverse?"transit-inner":"natal-inner"}
           onChange={e=>setTransitInverse(e.target.value==="transit-inner")}
           style={{marginLeft:8}}>
           <option value="natal-inner">原命盘在内盘</option>
           <option value="transit-inner">天象盘在内盘</option>
         </ShadcnNativeSelect>}
       </div>
       <TabsContent unstyled keepMounted value="transit">{transitView==="transit"&&<AstroWheel chartData={transitWheel as ComponentProps<typeof AstroWheel>['chartData']} ariaLabel="流年天象盘"/>}</TabsContent>
       <TabsContent unstyled keepMounted value="natal">{transitView==="natal"&&(natalWheel?<AstroWheel chartData={natalWheel as ComponentProps<typeof AstroWheel>['chartData']} ariaLabel="流年原命盘"/>
         :<p role="status" style={{fontSize:12}}>行运回包不含本命盘（transits 只有 chart/dirChart 天象盘），原命盘不可绘制。</p>)}</TabsContent>
       <TabsContent unstyled keepMounted value="compare">{transitView==="compare"&&(natalWheel?<AstroDoubleWheel
         natalChart={(transitInverse?transitWheel:natalWheel) as ComponentProps<typeof AstroDoubleWheel>['natalChart']}
         dirChart={(transitInverse?natalWheel:transitWheel) as ComponentProps<typeof AstroDoubleWheel>['dirChart']}
         mode="tropical" chartParams={natal} ariaLabel="流年对比盘"/>
         :<p role="status" style={{fontSize:12}}>行运回包不含本命盘，对比盘内外圈不可绘制。</p>)}</TabsContent>
     </Tabs>;
   })()}
   <p style={{fontSize:12,margin:'4px 0',color:'var(--xy-text-muted)'}}>
     目标本地时间：<strong>{target.date} {target.time}</strong>
   </p>
   
    <SharedTable density="compact" containerProps={{"className":"desktop-table-container","style":{overflow:"auto",maxHeight:550}}} className="xuanyu-pd-pixel-table" aria-label="瑞士星历真实太阳弧或流年结果">
     <thead><tr><th>星体</th><th>黄经</th><th>与本命相位</th></tr></thead>
     <tbody>{points.map((p, idx)=><tr key={p.id} className={idx % 2 === 1 ? 'odd-row' : ''}>
      <th>{CN[p.id]||p.id}</th>
      <td>{p.sign} {Number(p.signlon??0).toFixed(4)}°（{Number(p.lon).toFixed(4)}°）</td>
      <td>{aspects.filter(a=>a.a===p.id).map(a=>
       <div key={a.b+"-"+a.aspect} style={{margin:'2px 0'}}>{CN[a.b]||a.b} {a.aspect}° · {Number(a.orb).toFixed(3)}°</div>)}</td>
     </tr>)}</tbody>
    </SharedTable>
   
  </div>}
  {!solar&&<SwissTransitWindow natal={natal} valid={!!natal}/>}
 </section>;
}
