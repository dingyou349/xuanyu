import { Table as SharedTable } from "@/components/ui/table";
import { Checkbox } from "@/components/ui/checkbox";
import { Input as ShadcnInput } from "@/components/ui/input";
/**
 * Exact original Windows astroextra.py Swiss event streams:
 * ingress/station/lunar phases and time-sorted transit aspect crossings.
 * Not a mocked 7-day calendar, never hide a truncated result.
 */
import {useEffect,useMemo,useState} from "react";
import {invokeAstroPredictiveNative} from "./astroPredictiveNativeRpc";
import {CheckboxField} from '../components/shared/CheckboxField';
type Event={jd:number;date:string;time:string;datetime:string;type:string;
 body?:string;toSign?:string;direction?:string;phase?:string;
 transitBody?:string;natalPoint?:string;aspect?:number;orb?:number;
 lon?:number;speed?:number;eclipseType?:string;band?:string};
type Limit={rangeTruncated:boolean;requestedEndDate:{datetime:string};
 transitTotal?:number;transitTruncated?:boolean;transitLimit?:number};
/**
 * 单端点 `/astroextra/ephemeris`（参考端 `AstroEphemeris.js:213` 的同一契约）的完整回包：
 * 入座 / 留站 / 月相 / 食相 / 行运相位五路事件 + 区间与截断限制。
 * 本仓此前把它拆成 `ephemeris_events` + `transit_window` 两次调用、并把食相标成「后端无能力」——
 * 而 `astroextra_engine::build_ephemeris` 本就实现了 `calc_eclipses`，故改回单端点。
 */
type FullEventResult={
 ingresses:Event[];stations:Event[];lunarPhases:Event[];eclipses:Event[];
 transitAspects:Event[];
 params:{startDate:{datetime:string};endDate:{datetime:string};limits:Limit};
};
/** `transit_window` 的独立回包（行运相位窗口面板仍走这条）。 */
type CrossingResult={transitAspects:Event[];params:{limits:Limit};
 startDate:{datetime:string};endDate:{datetime:string}};
const BODIES=["Sun","Moon","Mercury","Venus","Mars","Jupiter",
 "Saturn","Uranus","Neptune","Pluto"] as const;
const ZH:Record<string,string>={Sun:"太阳",Moon:"月亮",Mercury:"水星",Venus:"金星",
 Mars:"火星",Jupiter:"木星",Saturn:"土星",Uranus:"天王星",Neptune:"海王星",
 Pluto:"冥王星",Asc:"上升",MC:"中天",Aries:"白羊",Taurus:"金牛",Gemini:"双子",
 Cancer:"巨蟹",Leo:"狮子",Virgo:"处女",Libra:"天秤",Scorpio:"天蝎",
 Sagittarius:"射手",Capricorn:"摩羯",Aquarius:"水瓶",Pisces:"双鱼"};
function body(name?:string){return ZH[name||""]||name||""}
function toggle(current:string[],name:string,checked:boolean){
 return checked?[...current,name]:current.filter(x=>x!==name);
}
function EventGroup({title,rows,category}:{title:string;rows:Event[];category:string}){
 return <section>
  <h4>{title} · {rows.length} 项</h4>
  {rows.length===0?<p>这一时段没有符合条件的真实星历事件。</p>:
   <SharedTable density="compact" containerProps={{"style":{maxHeight:320,overflow:"auto"}}} aria-label={title}>
    <thead><tr><th>当地时刻</th><th>事件／天体</th><th>精确参数</th></tr></thead>
    <tbody>{rows.map((e,i)=><tr key={e.jd+"-"+i}>
     <td>{e.datetime}</td>
     <td>{category==="phase"?e.phase:body(e.body||e.transitBody)}</td>
     <td>{category==="ingress"?`进入 ${body(e.toSign)}`:
        category==="station"?(e.direction==="Direct"?"顺行留":"逆行留"):
        category==="phase"?"月日黄经精确夹角":
        category==="eclipse"?(e.eclipseType||"食相")+(e.band?` · ${e.band}`:""):
        `对本命${body(e.natalPoint)} ${e.aspect}° · 误差 ${e.orb?.toFixed(6)}°`}
     </td></tr>)}</tbody>
   </SharedTable>}
 </section>;
}
export function SwissEphemerisEvents({year,month,zone,valid}:{year:number;month:number;zone:string;valid:boolean}){
 const [expanded,setExpanded]=useState(false);
 const [planets,setPlanets]=useState<string[]>(["Sun","Moon","Mercury"]);
 const [data,setData]=useState<FullEventResult|null>(null);
 const [busy,setBusy]=useState(false),[error,setError]=useState("");
 const from=`${year}-${String(month).padStart(2,"0")}-01`;
 const next=useMemo(()=>{
  if(!valid)return "";
  const d=new Date(Date.UTC(year,month,1));
  return d.toISOString().slice(0,10);
 },[year,month,valid]);
 useEffect(()=>{
  let gone=false;setData(null);setError("");
  if(!expanded||!valid||!planets.length)return()=>{gone=true};
  setBusy(true);
  invokeAstroPredictiveNative<FullEventResult>("astroextra/ephemeris",{
   startDate:from,endDate:next,startTime:"00:00:00",endTime:"00:00:00",
   zone,planets,includeTransits:true,eclipseTimeMode:"max"
  }).then(result=>{if(!gone)setData(result)})
   .catch(e=>{if(!gone)setError(String(e))})
   .finally(()=>{if(!gone)setBusy(false)});
  return()=>{gone=true};
 },[expanded,valid,from,next,zone,planets]);
 return <section aria-label="入座留站朔望事件时间轴">
  <CheckboxField className="direction-month-extension-toggle" ariaLabel="计算星历事件" checked={expanded} onChange={setExpanded}
   label="计算黄道入座、顺逆留站、朔望月相精确事件"/>
  {expanded&&<>
   <fieldset aria-label="事件计算星体选择" style={{display:"flex",gap:8,flexWrap:"wrap"}}>
    <legend>入座／留站星体（瑞士星历）</legend>
    {BODIES.map(n=><label key={n}><Checkbox
      aria-label={`事件星体${body(n)}`} checked={planets.includes(n)}
      onCheckedChange={checked =>setPlanets(old=>toggle(old,n,checked))}/>
     {body(n)}</label>)}
   </fieldset>
   {!planets.length&&<p role="alert">请至少选择一个真实事件计算星体。</p>}
   {busy&&<p role="status">正在进行瑞士星历事件根搜索…</p>}
   {error&&<p role="alert">{error}</p>}
   {data&&<>
    <p>精确事件区间：{data.params.startDate.datetime} ～ {data.params.endDate.datetime}；
      月相与食相按真实日月黄经计算。</p>
    {data.params.limits.rangeTruncated&&<p role="alert">
     限制最多732天，已截断；申请终点 {data.params.limits.requestedEndDate.datetime}</p>}
    <EventGroup title="黄道星座入座" rows={data.ingresses} category="ingress"/>
    <EventGroup title="行星顺逆留站" rows={data.stations} category="station"/>
    <EventGroup title="新月上弦满月下弦" rows={data.lunarPhases} category="phase"/>
    <EventGroup title="日月食" rows={data.eclipses||[]} category="eclipse"/>
    {Array.isArray(data.transitAspects)&&data.transitAspects.length>0&&
     <EventGroup title="行运相位精确接触" rows={data.transitAspects} category="transit"/>}
   </>}
  </>}
 </section>;
}
export function SwissTransitWindow({natal,valid}:{natal:Record<string,unknown>|null;valid:boolean}){
 const [expanded,setExpanded]=useState(false);
 const [start,setStart]=useState(()=>new Date().toISOString().slice(0,10));
 const [end,setEnd]=useState(()=>new Date(Date.now()+12*86400000).toISOString().slice(0,10));
 const [planets,setPlanets]=useState<string[]>(["Moon","Mercury"]);
 const [natalPoints,setNatalPoints]=useState<string[]>(["Sun","Moon","Asc"]);
 const [aspects,setAspects]=useState<number[]>([0,60,90,120,180]);
 const [limitText,setLimitText]=useState("600");
 const [result,setResult]=useState<CrossingResult|null>(null);
 const [busy,setBusy]=useState(false),[error,setError]=useState("");
 const limit=Number(limitText);
 const ready=valid&&!!natal&&start.length===10&&end.length===10&&
  end>=start&&planets.length>0&&natalPoints.length>0&&aspects.length>0&&
  Number.isInteger(limit)&&limit>=1&&limit<=5000;
 useEffect(()=>{
  let gone=false;setResult(null);setError("");
  if(!expanded||!ready)return()=>{gone=true};
  setBusy(true);
  invokeAstroPredictiveNative<CrossingResult>("astro_predictive_native",{
   method:"transit_window",params:{...natal,startDate:start,endDate:end,
    startTime:"00:00:00",endTime:"00:00:00",
    planets,natalPoints,aspects,maxHits:limit}
  }).then(r=>{if(!gone)setResult(r)})
   .catch(e=>{if(!gone)setError(String(e))})
   .finally(()=>{if(!gone)setBusy(false)});
  return()=>{gone=true};
 },[expanded,ready,natal,start,end,planets,natalPoints,aspects,limit]);
 return <section aria-label="行运区间精确相位触发">
  <label><Checkbox aria-label="计算区间行运触发"
   checked={expanded} onCheckedChange={checked =>setExpanded(checked)}/>
   计算跨日期精确行运触发时间轴</label>
  {expanded&&<>
   <div style={{display:"flex",gap:10,flexWrap:"wrap"}}>
    <label>起始 <ShadcnInput unstyled aria-label="区间行运起始日期" type="date" value={start}
      onChange={e=>setStart(e.target.value)}/></label>
    <label>结束 <ShadcnInput unstyled aria-label="区间行运结束日期" type="date" value={end}
      onChange={e=>setEnd(e.target.value)}/></label>
    <label>返回上限 <ShadcnInput unstyled aria-label="区间行运返回上限" type="number" min={1} max={5000}
      value={limitText} onChange={e=>setLimitText(e.target.value)}/></label>
   </div>
   <fieldset aria-label="行运触发移动星体" style={{display:"flex",gap:8,flexWrap:"wrap"}}>
    <legend>主动行运天体</legend>
    {BODIES.map(n=><label key={n}><Checkbox
      aria-label={`区间主动${body(n)}`} checked={planets.includes(n)}
      onCheckedChange={checked =>setPlanets(old=>toggle(old,n,checked))}/>{body(n)}</label>)}
   </fieldset>
   <fieldset aria-label="行运触发本命对象" style={{display:"flex",gap:8,flexWrap:"wrap"}}>
    <legend>本命触发点</legend>
    {["Sun","Moon","Mercury","Venus","Mars","Jupiter","Saturn","Asc","MC"].map(n=>
     <label key={n}><Checkbox aria-label={`区间本命${body(n)}`}
      checked={natalPoints.includes(n)}
      onCheckedChange={checked =>setNatalPoints(old=>toggle(old,n,checked))}/>{body(n)}</label>)}
   </fieldset>
   <fieldset aria-label="区间行运相位角" style={{display:"flex",gap:8,flexWrap:"wrap"}}>
    <legend>真实精确相位角</legend>
    {[0,60,90,120,180].map(n=><label key={n}><Checkbox
      aria-label={`区间相位${n}度`} checked={aspects.includes(n)}
      onCheckedChange={checked =>setAspects(old=>checked?[...old,n].sort((a,b)=>a-b):
       old.filter(k=>k!==n))}/>{n}°</label>)}
   </fieldset>
   {!ready&&<p role="alert">请输入有效日期顺序、1–5000条返回上限，并各选择至少一种星体、本命点和相位角。</p>}
   {busy&&<p role="status">正在搜索行运精确过零时刻…</p>}
   {error&&<p role="alert">{error}</p>}
   {result&&<>
    <p>行运精确触发：共 {result.params.limits.transitTotal} 次；
     当前展示 {result.transitAspects.length} 次，按事件时刻排序。</p>
    {result.params.limits.transitTruncated&&<p role="alert">超过返回上限
      {result.params.limits.transitLimit} 条：仅显示最早事件，后续并非无触发。</p>}
    {result.params.limits.rangeTruncated&&<p role="alert">时间窗口最多732天；
      当前已截断，申请终点 {result.params.limits.requestedEndDate.datetime}</p>}
    <EventGroup title="精确行运相位触发" rows={result.transitAspects} category="transit"/>
   </>}
  </>}
 </section>;
}
