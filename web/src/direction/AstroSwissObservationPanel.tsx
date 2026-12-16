import { Table as SharedTable } from "@/components/ui/table";
import { Checkbox } from "@/components/ui/checkbox";
import { Input as ShadcnInput } from "@/components/ui/input";
import { NativeSelect as ShadcnNativeSelect } from "@/components/ui/native-select";
/** Swiss original astroextra.py solar/lunar eclipses, rise/set and
 * astronomical physical phenomena. All numbers are native C Swiss values.
 */
import {useEffect,useMemo,useState} from "react";
import {invokeAstroPredictiveNative} from "./astroPredictiveNativeRpc";
import {CheckboxField} from '../components/shared/CheckboxField';
import {buildVerifiedAstroRadix} from "../renderers/astro/astroOriginalRadixParams";
import {asOptionalRecord,type DirectionChartLike,type DirectionParamsLike} from "./directionTypes";
type Stamp={jd:number;date:string;time:string;datetime:string;err?:string};
type Eclipse=Stamp&{type:string;eclipseType:string;body:string;lon:number;
 magnitude:number|null;digit:number|null;band:string|null};
type Physical={body:string;phaseAngle?:number;phase?:number;elongation?:number;
 apparentDiameter?:number;magnitude?:number;err?:string};
type Rise={body:string;rise:Stamp;set:Stamp;upperTransit:Stamp;lowerTransit:Stamp};
type HeliacalStamp=Stamp&{visibilityOptimum?:Stamp|null;visibilityEnd?:Stamp|null};
type Heliacal={body:string;rising:HeliacalStamp;setting:HeliacalStamp};
type Observation={eclipseTimeMode:string;eclipses:Eclipse[];phenomena:Physical[];
 riseSet:Rise[];heliacal?:Heliacal[];limits:{rangeTruncated:boolean;requestedEndDate:Stamp};
 startDate:Stamp;endDate:Stamp};
const NAMES:Record<string,string>={Sun:"太阳",Moon:"月亮",Mercury:"水星",Venus:"金星",
 Mars:"火星",Jupiter:"木星",Saturn:"土星",Uranus:"天王星",Neptune:"海王星",Pluto:"冥王星"};
const BODIES=Object.keys(NAMES);
const KIND:Record<string,string>={total:"全食",partial:"偏食",annular:"环食",
 penumbral:"半影食",hybrid:"全环食"};
function display(n:string){return NAMES[n]||n}
function number(n:number|undefined|null,digits:number){return typeof n==="number"?n.toFixed(digits):"—"}
function stamp(v:Stamp|undefined){return v?.datetime||v?.err||"—"}
export function SwissObservationsPanel({year,month,zone,valid,chart,chartParams}:{
 year:number;month:number;zone:string;valid:boolean;chart?:DirectionChartLike;chartParams:DirectionParamsLike
}){
 const [enabled,setEnabled]=useState(false);
 const [start,setStart]=useState(`${year}-${String(month).padStart(2,"0")}-01`);
 const [end,setEnd]=useState(()=>new Date(Date.UTC(year,month,1)).toISOString().slice(0,10));
 const [mode,setMode]=useState<"max"|"syzygy">("max");
 const [bodies,setBodies]=useState<string[]>(["Sun","Moon","Mercury","Venus"]);
 const [rise,setRise]=useState(false);
 const [heliacal,setHeliacal]=useState(false);
 const [heliacalAdvanced,setHeliacalAdvanced]=useState(false);
 const [atmo,setAtmo]=useState<Record<string,string>>({
  pressure:"1013.25",temperature:"15",humidity:"40",extinction:"0.25"});
 const [observer,setObserver]=useState<Record<string,string>>({age:"36",snellen:"1"});
 const [altitudeText,setAltitudeText]=useState("0");
 const [result,setResult]=useState<Observation|null>(null);
 const [error,setError]=useState(""),[busy,setBusy]=useState(false);
 const verified=useMemo(()=>buildVerifiedAstroRadix(chart,asOptionalRecord(chartParams)),
  [chart,chartParams]);
 const origin=verified.params;
 const geo=verified.hasBirth&&origin?.lat!==undefined&&origin?.lon!==undefined&&
  String(origin.lat).trim()!==""&&String(origin.lon).trim()!=="";
 const altitude=Number(altitudeText);
 const validAlt=altitudeText.trim()!==""&&Number.isFinite(altitude)&&Math.abs(altitude)<=10000;
 const dates=valid&&start!==""&&end!==""&&end>=start;
 const parameterRanges:Record<string,[number,number]>={pressure:[0,1100],
  temperature:[-80,70],humidity:[0,100],extinction:[0,200],
  age:[1,120],snellen:[0.1,10]};
 const validHeliacal=Object.entries({...atmo,...observer}).every(([key,value])=>{
  const n=Number(value),[min,max]=parameterRanges[key];
  return value.trim()!==""&&Number.isFinite(n)&&n>=min&&n<=max;
 });
 const allowed=dates&&bodies.length>0&&validAlt&&(!rise&&!heliacal||geo)&&validHeliacal;
 useEffect(()=>{
  let cancelled=false;setResult(null);setError("");
  if(!enabled||!allowed)return()=>{cancelled=true};
  setBusy(true);
  invokeAstroPredictiveNative<Observation>("astro_predictive_native",{
   method:"ephemeris_observations",params:{
    startDate:start,endDate:end,startTime:"00:00:00",endTime:"00:00:00",
    zone,planets:bodies,eclipseTimeMode:mode,
    includeRiseSet:rise,includeHeliacal:heliacal,
    ...(rise||heliacal?{lat:origin.lat,lon:origin.lon,altitude}:{}),
    ...(heliacal?{heliacalAtmosphere:Object.fromEntries(
      Object.entries(atmo).map(([k,v])=>[k,Number(v)])),
     heliacalObserver:Object.fromEntries(
      Object.entries(observer).map(([k,v])=>[k,Number(v)]))}:{}),
   }
  }).then(data=>{if(!cancelled)setResult(data)})
   .catch(err=>{if(!cancelled)setError(String(err))})
   .finally(()=>{if(!cancelled)setBusy(false)});
  return()=>{cancelled=true};
 },[enabled,allowed,start,end,zone,bodies,mode,rise,heliacal,
    altitude,atmo,observer,origin]);
 return <section aria-label="日月食升落和天象数据">
  <CheckboxField className="direction-month-extension-toggle" ariaLabel="计算日月食升落天象" checked={enabled} onChange={setEnabled}
   label="日月食、升落中天及物理天象（Swiss Ephemeris）"/>
  {enabled&&<>
   <div style={{display:"flex",gap:12,flexWrap:"wrap"}}>
    <label>起始日期 <ShadcnInput unstyled type="date" aria-label="食相起始日期"
     value={start} onChange={e=>setStart(e.target.value)}/></label>
    <label>结束日期 <ShadcnInput unstyled type="date" aria-label="食相结束日期"
     value={end} onChange={e=>setEnd(e.target.value)}/></label>
    <label>食时口径 <ShadcnNativeSelect unstyled aria-label="日月食时间口径"
     value={mode} onChange={e=>setMode(e.target.value as "max"|"syzygy")}>
     <option value="max">食甚时刻（默认）</option>
     <option value="syzygy">精确朔望时刻</option>
    </ShadcnNativeSelect></label>
    <label>海拔（米） <ShadcnInput unstyled type="number" aria-label="观测海拔"
     value={altitudeText} onChange={e=>setAltitudeText(e.target.value)}/></label>
   </div>
   <fieldset aria-label="天象星体选择" style={{display:"flex",gap:9,flexWrap:"wrap"}}>
    <legend>物理天象与观测星体</legend>
    {BODIES.map(n=><label key={n}><Checkbox
     aria-label={`天象星体${display(n)}`} checked={bodies.includes(n)}
     onCheckedChange={checked =>setBodies(old=>checked?[...old,n]:old.filter(x=>x!==n))}/>
     {display(n)}</label>)}
   </fieldset>
   <label><Checkbox aria-label="计算真实观测地升落"
    checked={rise} onCheckedChange={checked =>setRise(checked)}/>
    计算本命观测地日出、落下、上中天与下中天（需真实经纬度）</label>
   <label><Checkbox aria-label="计算偕日可见性"
    checked={heliacal} onCheckedChange={checked =>setHeliacal(checked)}/>
    瑞士星历高精度偕日升／偕日落、首次和末次可见性（仅水金火木土）</label>
   {heliacal&&<div>
    <label><Checkbox aria-label="编辑偕日观测条件"
     checked={heliacalAdvanced} onCheckedChange={checked =>setHeliacalAdvanced(checked)}/>
     大气／观察者高级参数</label>
    <p>默认：气压 1013.25 hPa、气温 15°C、湿度 40%、消光系数 0.25；
       观察年龄 36 岁、视力 Snellen 1.0。修改后仍由 Swiss 高精度算法独立计算。</p>
    {heliacalAdvanced&&<div style={{display:"flex",gap:10,flexWrap:"wrap"}}>
     {([
      ["pressure","气压 hPa"],["temperature","气温 °C"],
      ["humidity","相对湿度 %"],["extinction","消光系数"]
     ] as const).map(([key,title])=><label key={key}>{title}
      <ShadcnInput unstyled type="number" aria-label={`偕日${title}`} value={atmo[key]}
       step="any" style={{width:90}} onChange={e=>setAtmo(old=>({...old,[key]:e.target.value}))}/>
     </label>)}
     {([["age","观察者年龄"],["snellen","观察者视力 Snellen"]] as const)
      .map(([key,title])=><label key={key}>{title}
       <ShadcnInput unstyled type="number" aria-label={`偕日${title}`} value={observer[key]}
        step="any" style={{width:90}}
        onChange={e=>setObserver(old=>({...old,[key]:e.target.value}))}/>
      </label>)}
    </div>}
   </div>}
   {(rise||heliacal)&&geo&&<p>观测地：{String(origin.lat)}，{String(origin.lon)}，海拔 {altitude} 米。</p>}
   {!allowed&&<p role="alert">请核对日期、星体、海拔和大气／视力参数；
    升落和偕日可见性必须有真实出生盘观测地经纬度。</p>}
   {busy&&<p role="status">正在计算真实日月食及观测数据…</p>}
   {error&&<p role="alert">{error}</p>}
   {result&&<>
    <p>食相时间口径：{mode==="max"?"食甚":"精确朔望"}；
     计算区间 {result.startDate.datetime} ～ {result.endDate.datetime}</p>
    {result.limits.rangeTruncated&&<p role="alert">
     超过732天窗口已截断，原请求结束于 {result.limits.requestedEndDate.datetime}</p>}
    <h4>日食与月食 · {result.eclipses.length} 次</h4>
    <SharedTable density="compact" containerProps={{"style":{overflow:"auto",maxHeight:280}}} aria-label="日月食精确事件">
     <thead><tr><th>时刻</th><th>类型</th><th>食类型</th><th>食分档</th><th>地心黄经</th></tr></thead>
     <tbody>{result.eclipses.map(e=><tr key={e.jd+"-"+e.type}>
      <td>{e.datetime}</td><th>{e.type==="solar_eclipse"?"日食":"月食"}</th>
      <td>{e.eclipseType.split("/").map(k=>KIND[k]||k).join("／")}</td>
      <td>{e.band||"—"}（{number(e.digit,1)}）</td>
      <td>{number(e.lon,6)}°</td>
     </tr>)}</tbody>
    </SharedTable>
    <h4>物理天象 · {result.phenomena.length} 项</h4>
    <SharedTable density="compact" containerProps={{"style":{overflow:"auto"}}} aria-label="行星物理天象">
     <thead><tr><th>星体</th><th>相位角</th><th>照明比例</th><th>距角</th>
      <th>视直径（度）</th><th>视星等</th></tr></thead>
     <tbody>{result.phenomena.map(p=><tr key={p.body}><th>{display(p.body)}</th>
      <td>{number(p.phaseAngle,5)}°</td><td>{number(p.phase,6)}</td>
      <td>{number(p.elongation,5)}°</td><td>{number(p.apparentDiameter,6)}°</td>
      <td>{number(p.magnitude,4)}</td></tr>)}</tbody>
    </SharedTable>
    {heliacal&&<><h4>偕日升落与首次／末次可见性</h4>
     <p>Swiss Ephemeris 高精度模式；「首见」对应清晨首次可见，
      「末见」对应黄昏末次可见。事件按所选开始日期向前搜索至下一次实际天象，
      可能跨越年度；错误保留计算信息，不以日出时刻替代。</p>
     <SharedTable density="compact" containerProps={{"style":{overflow:"auto"}}} aria-label="偕日升落可见性">
      <thead><tr><th>古典行星</th><th>晨见首次</th><th>晨见最佳</th><th>晨见末端</th>
       <th>暮见末次</th><th>暮见最佳</th><th>暮见末端</th></tr></thead>
      <tbody>{(result.heliacal||[]).map(x=><tr key={x.body}>
       <th>{display(x.body)}</th><td>{stamp(x.rising)}</td>
       <td>{stamp(x.rising.visibilityOptimum||undefined)}</td>
       <td>{stamp(x.rising.visibilityEnd||undefined)}</td>
       <td>{stamp(x.setting)}</td>
       <td>{stamp(x.setting.visibilityOptimum||undefined)}</td>
       <td>{stamp(x.setting.visibilityEnd||undefined)}</td>
      </tr>)}</tbody>
     </SharedTable>
    </>}
    {rise&&<><h4>真实观测地升落和上下中天</h4>
     <p>使用瑞士星历地平事件；时间按UT 零点搜索窗口计算，
     个别落下和上中天可能发生于当地前一日期。</p>
     <SharedTable density="compact" containerProps={{"style":{overflow:"auto"}}} aria-label="升落与上下中天">
      <thead><tr><th>星体</th><th>升起</th><th>落下</th><th>上中天</th><th>下中天</th></tr></thead>
      <tbody>{result.riseSet.map(x=><tr key={x.body}><th>{display(x.body)}</th>
       <td>{stamp(x.rise)}</td><td>{stamp(x.set)}</td>
       <td>{stamp(x.upperTransit)}</td><td>{stamp(x.lowerTransit)}</td></tr>)}</tbody>
     </SharedTable>
    </>}
   </>}
  </>}
 </section>;
}
