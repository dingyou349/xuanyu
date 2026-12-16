import { Table as SharedTable } from "@/components/ui/table";
import { Checkbox } from "@/components/ui/checkbox";
import { NativeSelect as ShadcnNativeSelect } from "@/components/ui/native-select";
import { Input as ShadcnInput } from "@/components/ui/input";
import { civilInputDateToSlash } from "../platform/calendar/civilCalendar";
/** Original Windows astroextra.py cycle methods. Only native Swiss output. */
import {useEffect,useMemo,useState} from "react";
import {invokeAstroPredictiveNative} from "./astroPredictiveNativeRpc";
import {CheckboxField} from '../components/shared/CheckboxField';
type Mode="great_conjunctions"|"planet_cycles"|"barbault"|"eclipse_detail";
type Event={jd:number;year:number;month:number;day:number;hour:number;lon:number;sign:number};
type Point={year:number;month:number;index:number;kind?:string};
type Result={conjunctions?:Event[];events?:Event[];points?:Point[];extrema?:Point[];
 maxIndex?:number;durationHours?:number;influence?:number;influenceUnit?:string};
const PLANETS=["Jupiter","Saturn","Uranus","Neptune","Pluto"] as const;
const LABELS:Record<string,string>={Jupiter:"木星",Saturn:"土星",Uranus:"天王星",Neptune:"海王星",Pluto:"冥王星"};
export function AstroOriginalCyclesAuditPanel({zone="+00:00"}:{zone?:string}){
 const [open,setOpen]=useState(false);
 const [method,setMethod]=useState<Mode>("great_conjunctions");
 const [startText,setStartText]=useState("2019"),[endText,setEndText]=useState("2021");
 const [p1,setP1]=useState("Jupiter"),[p2,setP2]=useState("Saturn");
 const [aspect,setAspect]=useState("0"),[center,setCenter]=useState("geo");
 const [gpsLon,setGpsLon]=useState(""),[gpsLat,setGpsLat]=useState("");
 const [step,setStep]=useState("6");
 const [planets,setPlanets]=useState<string[]>([...PLANETS]);
 const [date,setDate]=useState("2024-04-08"),[time,setTime]=useState("18:00:00");
 const [kind,setKind]=useState("solar");
 const [data,setData]=useState<Result|null>(null),[err,setErr]=useState(""),[busy,setBusy]=useState(false);
 const start=Number(startText),end=Number(endText),months=Number(step);
 const validYears=startText.trim()!==""&&endText.trim()!==""&&
  Number.isInteger(start)&&Number.isInteger(end)&&start>=1600&&end<=2399&&
  end>=start&&end-start<=300;
 const validCenter=center!=="topo"||(gpsLon.trim()!==""&&gpsLat.trim()!==""&&
  Number.isFinite(Number(gpsLon))&&Number.isFinite(Number(gpsLat))&&
  Math.abs(Number(gpsLon))<=180&&Math.abs(Number(gpsLat))<=90);
 const valid=method==="eclipse_detail"?
  /^\d{4}-\d{2}-\d{2}$/.test(date)&&/^\d{2}:\d{2}:\d{2}$/.test(time):
  validYears&&validCenter&&(method!=="planet_cycles"||p1!==p2)&&
  (method!=="barbault"||(planets.length>=2&&Number.isInteger(months)&&months>=1&&months<=12));
 const params=useMemo(()=>{
  if(method==="eclipse_detail")return{date:civilInputDateToSlash(date),time,zone,eclipseKind:kind};
  return {...{startYear:start,endYear:end},
   ...(method==="planet_cycles"?{p1,p2,aspect:Number(aspect),center}:{}),
   ...(method==="barbault"?{planets,stepMonths:months,center}:{}),
   ...(method!=="great_conjunctions"&&center==="topo"?
     {gpsLon:Number(gpsLon),gpsLat:Number(gpsLat)}:{})};
 },[method,start,end,p1,p2,aspect,center,gpsLon,gpsLat,planets,months,date,time,kind,zone]);
 useEffect(()=>{
  let gone=false;setData(null);setErr("");
  if(!open||!valid)return()=>{gone=true};
  setBusy(true);
  invokeAstroPredictiveNative<Result>("astro_predictive_native",{method,params})
   .then(result=>{if(!gone)setData(result)})
   .catch(e=>{if(!gone)setErr(String(e))})
   .finally(()=>{if(!gone)setBusy(false)});
  return()=>{gone=true};
 },[open,valid,method,params]);
 const events=data?.conjunctions||data?.events||[];
 return <section aria-label="慢星周期与食时长定则">
  <CheckboxField className="direction-month-extension-toggle" ariaLabel="展开慢星周期" checked={open} onChange={setOpen}
   label="木土大合相／任意双星周期／Barbault 聚散指数／食时长定则"/>
  {open&&<>
   <div style={{display:"flex",gap:12,flexWrap:"wrap"}}>
    <label>技法 <ShadcnNativeSelect unstyled aria-label="周期技法" value={method}
     onChange={e=>setMethod(e.target.value as Mode)}>
      <option value="great_conjunctions">木土大合相</option>
      <option value="planet_cycles">任意双星合冲</option>
      <option value="barbault">Barbault 聚散指数</option>
      <option value="eclipse_detail">食时长影响定则</option>
    </ShadcnNativeSelect></label>
    {method!=="eclipse_detail"?<>
     <label>起始年份 <ShadcnInput unstyled type="number" aria-label="周期起始年份"
      value={startText} onChange={e=>setStartText(e.target.value)}/></label>
     <label>结束年份 <ShadcnInput unstyled type="number" aria-label="周期结束年份"
      value={endText} onChange={e=>setEndText(e.target.value)}/></label>
    </>:<>
     <label>食日期 <ShadcnInput unstyled aria-label="食时长事件日期" type="date" value={date}
      onChange={e=>setDate(e.target.value)}/></label>
     <label>食时刻 <ShadcnInput unstyled aria-label="食时长事件时刻" type="time" step={1}
      value={time} onChange={e=>setTime(e.target.value)}/></label>
     <label>类别 <ShadcnNativeSelect unstyled aria-label="食时长类别" value={kind}
      onChange={e=>setKind(e.target.value)}>
      <option value="solar">日食／年</option><option value="lunar">月食／月</option>
     </ShadcnNativeSelect></label>
    </>}
    {method==="planet_cycles"&&<>
     <label>星体 A <ShadcnNativeSelect unstyled aria-label="周期星体A" value={p1}
      onChange={e=>setP1(e.target.value)}>
      {PLANETS.map(id=><option value={id} key={id}>{LABELS[id]}</option>)}
     </ShadcnNativeSelect></label>
     <label>星体 B <ShadcnNativeSelect unstyled aria-label="周期星体B" value={p2}
      onChange={e=>setP2(e.target.value)}>
      {PLANETS.map(id=><option value={id} key={id}>{LABELS[id]}</option>)}
     </ShadcnNativeSelect></label>
     <label>相位 <ShadcnNativeSelect unstyled aria-label="周期合冲相位" value={aspect}
      onChange={e=>setAspect(e.target.value)}>
      <option value="0">合相 0°</option><option value="180">冲相 180°</option>
     </ShadcnNativeSelect></label>
    </>}
    {method==="barbault"&&<label>步长（月） <ShadcnInput unstyled aria-label="聚散指数步长"
     type="number" min={1} max={12} value={step}
     onChange={e=>setStep(e.target.value)}/></label>}
    {(method==="planet_cycles"||method==="barbault")&&<>
     <label>中心 <ShadcnNativeSelect unstyled aria-label="周期中心" value={center}
      onChange={e=>setCenter(e.target.value)}>
      <option value="geo">地心</option><option value="helio">日心</option>
      <option value="topo">站心</option>
     </ShadcnNativeSelect></label>
     {center==="topo"&&<>
      <label>经度 <ShadcnInput unstyled aria-label="周期站心经度" value={gpsLon}
       onChange={e=>setGpsLon(e.target.value)}/></label>
      <label>纬度 <ShadcnInput unstyled aria-label="周期站心纬度" value={gpsLat}
       onChange={e=>setGpsLat(e.target.value)}/></label>
     </>}
    </>}
   </div>
   {method==="barbault"&&<fieldset aria-label="聚散指数慢星选择">
    <legend>参与的慢星（至少两颗）</legend>
    {PLANETS.map(id=><label style={{marginRight:12}} key={id}>
     <Checkbox aria-label={`聚散${LABELS[id]}`}
      checked={planets.includes(id)}
      onCheckedChange={checked =>setPlanets(xs=>checked?[...xs,id]:xs.filter(x=>x!==id))}/>
     {LABELS[id]}</label>)}
   </fieldset>}
   {!valid&&<p role="alert">请填写有效年份（1600–2399、跨度不超过300年）、
    两颗不同星体、合理的步长和真实站心经纬度；不会调用模拟数据。</p>}
   {busy&&<p role="status">正在运行瑞士星历周期搜索…</p>}
   {err&&<p role="alert">{err}</p>}
   {data&&method==="eclipse_detail"&&
    <p>日月食持续时间 {data.durationHours} 小时；
      推定影响 {data.influence} {data.influenceUnit}。</p>}
   {data&&method==="barbault"&&<>
    <p>真实 Barbault 曲线：{data.points?.length} 个采样点，
     上限 {data.maxIndex}°，极值 {data.extrema?.length} 个。</p>
    <SharedTable density="compact" containerProps={{"style":{maxHeight:280,overflow:"auto"}}} aria-label="Barbault指数">
     <thead><tr><th>年份</th><th>月份</th><th>聚散指数</th></tr></thead>
     <tbody>{data.points?.map((x,i)=><tr key={i}><td>{x.year}</td>
       <td>{x.month}</td><td>{x.index}</td></tr>)}</tbody>
    </SharedTable>
    <SharedTable density="compact" aria-label="Barbault极值"><thead>
     <tr><th>时间</th><th>指数</th><th>性质</th></tr></thead>
     <tbody>{data.extrema?.map((x,i)=><tr key={i}>
      <td>{x.year}/{x.month}</td><td>{x.index}</td>
      <td>{x.kind==="max"?"最大":"最小"}</td></tr>)}</tbody></SharedTable>
   </>}
   {data&&(method==="great_conjunctions"||method==="planet_cycles")&&<>
    <p>精确过境 {events.length} 次，逆行三次过境分别保留。</p>
    <SharedTable density="compact" containerProps={{"style":{maxHeight:310,overflow:"auto"}}} aria-label="行星周期事件">
     <thead><tr><th>日期</th><th>UT 小时</th><th>儒略日</th><th>黄经</th></tr></thead>
     <tbody>{events.map((x,i)=><tr key={i}>
      <td>{x.year}-{String(x.month).padStart(2,"0")}-{String(x.day).padStart(2,"0")}</td>
      <td>{x.hour.toFixed(4)}</td><td>{x.jd.toFixed(4)}</td>
      <td>{x.lon.toFixed(2)}°</td>
     </tr>)}</tbody></SharedTable>
   </>}
  </>}
 </section>;
}
