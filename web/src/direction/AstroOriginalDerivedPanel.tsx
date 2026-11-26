import { Table as SharedTable } from "@/components/ui/table";
import { ResultFeedback } from "@/components/shared/ResultFeedback";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { NativeSelect as ShadcnNativeSelect } from "@/components/ui/native-select";
import { Input as ShadcnInput } from "@/components/ui/input";
import { Textarea as ShadcnTextarea } from "@/components/ui/textarea";
/** Genuine Windows harmonic, relocation and draconic charts.
 * Original ChartComp score requires actual ChartComp output; no synthetic pair.
 */
import {useEffect,useMemo,useState} from "react";
import {invokeAstroPredictiveNative} from "./astroPredictiveNativeRpc";
import {XQCheckbox} from '../components/xq-ui/XQCheckbox';
import {buildVerifiedAstroRadix} from "../renderers/astroOriginalRadixParams";
import {coordinateToNearestMinute,liuyaoCoordinate} from "../platform/coordinateDegrees";
import {AstroWheel} from "../renderers/AstroWheel";
import {TechniqueSkeleton} from "../components/workbench/TechniqueSkeleton";
import {saveDerivedAstroSnapshot} from "../ai/original/astro/derivedAstroSnapshot";
import {buildTransformedSnapshotLines} from "../ai/original/astro/derivedAstroSpecialty";
import {invalidateTechniqueSnapshot} from "../ai/techniqueSnapshots";
import {sourceSignature} from "../ai/sourceIdentity";
import {useAstroChartDisplay} from "./useAstroChartDisplay";
import {DRACONIC_HOUSE_LABELS,readDraconicHouseMode,saveDraconicHouseMode,type DraconicHouseMode} from "./draconicHouseSettings";
import {DISPLAY_ASPECTS,DISPLAY_OUTER_ASPECTS,DISPLAY_SU27,DISPLAY_SU28_TEXT,
 DISPLAY_ANGULAR_TRIAD,DISPLAY_CENTER_HOURS,DISPLAY_CENTER_RAMC,showChartDegrees} from "../renderers/astroSettings/chartDisplayStore";
type Method="harmonic"|"draconic"|"relocation"|"relative_score";
// [AI 挂载 task-14] 派生盘「出盘即存」的模块键（utils/derivedAstroSnapshot.js 的 moduleKey）。
const DERIVED_SNAPSHOT_KEY:Partial<Record<Method,"harmonic"|"draconic"|"relocation">>={
 harmonic:"harmonic",draconic:"draconic",relocation:"relocation"};
type Point={id:string;natalLon:number;lon:number;sign:string;signlon:number};
type Aspect={a:string;b:string;aspect:number;orb:number};
type Result={harmonic?:number;nodeLon?:number;positions?:Point[];
 conjunctions?:Aspect[];chart?:any;relocLat?:string;relocLon?:string;
 natalLat?:string;natalLon?:string;score?:number;
 highlights?:Array<{a:string;b:string;impact:number}>;challenges?:Array<{a:string;b:string;impact:number}>;
 parityLimit?:string};
const CN:Record<string,string>={Sun:"太阳",Moon:"月亮",Mercury:"水星",Venus:"金星",
 Mars:"火星",Jupiter:"木星",Saturn:"土星",Uranus:"天王星",Neptune:"海王星",
 Pluto:"冥王星","Pars Fortuna":"福点",Asc:"上升",MC:"中天"};
// 派生盘字段可能缺项（例如只有位置没有 signlon），一律显示未取数而不是崩在 toFixed 上。
const deg=(value:unknown,digits=4)=>Number.isFinite(Number(value))?Number(value).toFixed(digits):"—";
type StarMode="flat"|"byMagnitude";
const STATION_MODES=['off','exactWindow','distance','absSpeed','relSpeed'] as const;
type StationMode=typeof STATION_MODES[number];
// The natal form stores classical options either directly or under options.
// Its fixedStarOrb names are UI aliases for the reference endpoint's starOrb.
function inheritedOrbSettings(params:Record<string,any>){
 const options=params.options&&typeof params.options==='object'?params.options:{};
 const pick=(...keys:string[])=>{
  for(const key of keys){
   const value=params[key];if(value!==undefined&&value!==null&&value!=='')return value;
  }
  // A present backend name also masks a stale nested UI alias for it.
  if(keys.length>1&&params[keys[keys.length-1]]!==undefined)return undefined;
  for(const key of keys){
   // Explicit empty top-level values select the native default for that key.
   if(params[key]!==undefined)continue;
   const value=options[key];if(value!==undefined&&value!==null&&value!=='')return value;
  }
  return undefined;
 };
 const number=(value:unknown,fallback:number,min:number,max:number)=>{
  const n=Number(value);return value!==undefined&&Number.isFinite(n)&&n>=min&&n<=max?n:fallback;
 };
 return {
  antiscia:String(number(pick('antisciaOrb'),1,0.1,10)),
  star:String(number(pick('fixedStarOrb','starOrb'),1,0,30)),
  mode:(pick('fixedStarOrbMode','starOrbMode')==='byMagnitude'?'byMagnitude':'flat') as StarMode,
  station:(STATION_MODES.includes(pick('stationMarking') as StationMode)?pick('stationMarking'):'off') as StationMode,
 };
}
// A local edit belongs to the current natal source. New source settings take
// effect during render, so a chart change cannot launch a stale-orb request.
function useInheritedChoice<T>(value:T,source:string):[T,(next:T)=>void]{
 const [edit,setEdit]=useState<{source:string;value:T}|null>(null);
 return [edit?.source===source?edit.value:value,(next:T)=>setEdit({source,value:next})];
}
export function AstroOriginalDerivedPanel({chart,chartParams,initialMethod}:{
 chart?:any;chartParams?:Record<string,unknown>;initialMethod?:Method}){
 // 经目录入口直接指定方法（谐波/龙首/迁移）时默认展开面板，用户一眼看到结果；
 // 作为通用入口（未指定方法）时保持可折叠的旧行为。
 const [open,setOpen]=useState(initialMethod != null);
 const [method,setMethod]=useState<Method>(initialMethod ?? "harmonic");
 const options=chart?.params?.options;
 const sourceHarmonic=initialMethod==="harmonic"?Number(options?.harmonic):NaN;
 const harmonicSeed=Number.isInteger(sourceHarmonic)&&sourceHarmonic>=1&&sourceHarmonic<=360?String(sourceHarmonic):"9";
 const [h,setH]=useInheritedChoice(harmonicSeed,harmonicSeed),[orb,setOrb]=useState("2");
 const [houseMode,setHouseMode]=useState<DraconicHouseMode>(readDraconicHouseMode);
 const validRadix=useMemo(()=>buildVerifiedAstroRadix(chart,chartParams),
   [chart,chartParams]);
 const display=useAstroChartDisplay();
 const wheelSettings={showPlanets:display.flags.includes(1),showHouses:true,showAngles:true,
  showCuspDegrees:display.flags.includes(32),referenceAngleLines:display.flags.includes(1)&&display.flags.includes(128),
  showBounds:display.flags.includes(1024),boundsColorWithSign:display.flags.includes(16),
  referencePointStyle:{colorWithSign:display.flags.includes(16),textForward:display.flags.includes(256)},
  outerDegreeTicks:display.flags.includes(2048),innerDegreeTicks:display.flags.includes(1)&&display.flags.includes(4096),
  showDegrees:showChartDegrees(display.flags),showSu27:display.flags.includes(DISPLAY_SU27),
  showSu28Text:display.flags.includes(DISPLAY_SU28_TEXT),showAngularTriad:display.flags.includes(DISPLAY_ANGULAR_TRIAD),
  showCenterHours:display.flags.includes(DISPLAY_CENTER_HOURS),showCenterRamc:display.flags.includes(DISPLAY_CENTER_RAMC),
  showAspectLines:display.flags.includes(DISPLAY_ASPECTS),
  referenceAspects:{enabled:display.aspects,includeOuter:display.flags.includes(DISPLAY_OUTER_ASPECTS)},
  visibleStars:display.planets,visibleLots:display.lots};
 const inherited=inheritedOrbSettings(validRadix.params);
 const orbSource=sourceSignature(chart)+JSON.stringify(inherited);
 const [antiOrb,setAntiOrb]=useInheritedChoice(inherited.antiscia,orbSource);
 const [starOrb,setStarOrb]=useInheritedChoice(inherited.star,orbSource);
 const [starMode,setStarMode]=useInheritedChoice(inherited.mode,orbSource);
 const [stationMode,setStationMode]=useInheritedChoice(inherited.station,orbSource);
 const [suMode,setSuMode]=useState("0");
 const [gufaMethod,setGufaMethod]=useState("jiyuan");
 const [gufaPrecess,setGufaPrecess]=useState(false);
 const [eqAnchor,setEqAnchor]=useState("dongzhi");
 const sourceLat=initialMethod==="relocation"?liuyaoCoordinate(options?.relocationLatitude,"latitude"):undefined;
 const sourceLon=initialMethod==="relocation"?liuyaoCoordinate(options?.relocationLongitude,"longitude"):undefined;
 const latSeed=sourceLat===undefined?"31N14":coordinateToNearestMinute(sourceLat,"n","s");
 const lonSeed=sourceLon===undefined?"121E28":coordinateToNearestMinute(sourceLon,"e","w");
 const locationSeed=`${latSeed}:${lonSeed}`;
 const [lat,setLat]=useInheritedChoice(latSeed,locationSeed),[lon,setLon]=useInheritedChoice(lonSeed,locationSeed);
 const [compText,setCompText]=useState("");
 const [result,setResult]=useState<Result|null>(null),[error,setError]=useState("");
 const [attempt,setAttempt]=useState(0);
 const harmonic=Number(h),orbValue=Number(orb);
 const antiOrbValue=Number(antiOrb);
 const starOrbValue=Number(starOrb);
 const scoreComp=useMemo(()=>{
  try{return compText.trim()?JSON.parse(compText):null}catch{return null}
 },[compText]);
 const scoreValid=scoreComp&&typeof scoreComp==="object"&&!Array.isArray(scoreComp)&&
   ["outToInAsp","inToOutAsp"].some(k=>Array.isArray(scoreComp[k]));
 const latitudeOk=/^-?\d{1,2}[NS]\d{1,2}(?::\d{1,2})?$/i.test(lat)||lat.trim()!==""&&
   Number.isFinite(Number(lat))&&Math.abs(Number(lat))<=90;
 const longitudeOk=/^-?\d{1,3}[EW]\d{1,2}(?::\d{1,2})?$/i.test(lon)||lon.trim()!==""&&
   Number.isFinite(Number(lon))&&Math.abs(Number(lon))<=180;
 const valid=method==="relative_score"?!!scoreValid:
  validRadix.hasBirth&&starOrb.trim()!==""&&
  Number.isFinite(starOrbValue)&&starOrbValue>=0&&starOrbValue<=30&&
  antiOrb.trim()!==""&&Number.isFinite(antiOrbValue)&&
  antiOrbValue>0&&antiOrbValue<=10&&(!["harmonic","draconic"].includes(method)||
    orb.trim()!==""&&Number.isFinite(orbValue)&&orbValue>=0&&orbValue<=30)&&
  (method!=="harmonic"||h.trim()!==""&&Number.isInteger(harmonic)&&
    harmonic>=1&&harmonic<=360)&&
  (method!=="relocation"||latitudeOk&&longitudeOk);
 const request=useMemo(()=>{
  if(method==="relative_score")return{comp:scoreComp};
  const p=validRadix.params;
  const options=p.options&&typeof p.options==='object'?p.options:{};
  const explicit=Object.fromEntries(Object.entries(p).filter(([,value])=>value!==undefined));
  return{...options,...explicit,antisciaOrb:antiOrbValue,
    starOrb:starOrbValue,starOrbMode:starMode,stationMarking:stationMode,
    doubingSu28:Number(suMode),guolaoTuibianMethod:gufaMethod,
    guolaoGufaPrecess:gufaPrecess?1:0,guolaoEqTropicalAnchor:eqAnchor,
    ...(method==="harmonic"?{harmonic,orb:orbValue}:{}),
    ...(method==="draconic"?{orb:orbValue,draconicHouses:houseMode}:{}),
    ...(method==="relocation"?{relocLat:lat,relocLon:lon}:{})};
 },[method,scoreComp,validRadix.params,harmonic,orbValue,houseMode,antiOrbValue,starOrbValue,starMode,stationMode,suMode,gufaMethod,gufaPrecess,eqAnchor,lat,lon]);
 useEffect(()=>{
  let gone=false;setError("");setResult(null);
  const moduleKey=DERIVED_SNAPSHOT_KEY[method];
  if(open&&moduleKey)invalidateTechniqueSnapshot(moduleKey);
  if(!open||!valid)return()=>{gone=true};
  invokeAstroPredictiveNative<Result>("astro_predictive_native",{method,params:request})
   .then(r=>{if(!gone){
    if(!r||typeof r!=="object"||Array.isArray(r))throw new Error("未收到有效的派生盘计算结果。");
    setResult(r);
    // The RPC result wraps the actual {chart, params, ...} one level deeper.
    // Save only a complete chart from this request, never a previous result.
    const c=r?.chart?.chart;
    if(moduleKey&&Array.isArray(c?.objects)&&c.objects.length>0&&Array.isArray(c?.houses)&&c.houses.length>0){
     const specialty=method==="harmonic"||method==="draconic"?()=>buildTransformedSnapshotLines(method,r,request):null;
     saveDerivedAstroSnapshot(moduleKey,r.chart,request,specialty,sourceSignature(chart));
    }
   }})
   .catch(e=>{if(!gone)setError((e instanceof Error ? e.message:String(e))||"派生盘计算失败。");});
  return()=>{gone=true};
 },[open,valid,method,request,chart,harmonic,orbValue,lat,lon,attempt]);
 return <section aria-label="派生盘和关系评分">
  <XQCheckbox className="direction-month-extension-toggle" ariaLabel="展开谐波龙首迁移" checked={open} onChange={setOpen}
   label="谐波盘／龙首盘／迁移盘／关系量化评分"/>
  {open&&<>
   <label>方法 <ShadcnNativeSelect unstyled aria-label="派生盘技法" value={method}
    onChange={e=>setMethod(e.target.value as Method)}>
     <option value="harmonic">谐波盘</option>
     <option value="draconic">龙首盘</option>
     <option value="relocation">迁移盘</option>
     <option value="relative_score">关系综合评分（ChartComp）</option>
   </ShadcnNativeSelect></label>
   {method==="harmonic"&&<label>谐波数 <ShadcnInput unstyled type="number"
    aria-label="谐波数" min={1} max={360} value={h}
    onChange={e=>setH(e.target.value)}/></label>}
   {method==="draconic"&&<label>宫位口径 <ShadcnNativeSelect unstyled aria-label="龙首盘宫位口径" value={houseMode}
    onChange={e=>{const next=e.target.value as DraconicHouseMode;if(next==="whole"||next==="shift"){saveDraconicHouseMode(next);setHouseMode(next);}}}>
    <option value="whole">{DRACONIC_HOUSE_LABELS.whole}</option>
    <option value="shift">{DRACONIC_HOUSE_LABELS.shift}</option>
   </ShadcnNativeSelect></label>}
   {(method==="harmonic"||method==="draconic")&&
    <label>合相容许度 <ShadcnInput unstyled aria-label="派生盘合相容许度"
     type="number" min={0} max={30} step="0.1" value={orb}
     onChange={e=>setOrb(e.target.value)}/></label>}
   {method!=="relative_score"&&<label>映点容许度
    <ShadcnInput unstyled aria-label="派生盘映点容许度" type="number" min="0.1"
     max="10" step="0.1" value={antiOrb}
     onChange={e=>setAntiOrb(e.target.value)}/>
   </label>}
   {method!=="relative_score"&&<>
    <label>留驻判定
     <ShadcnNativeSelect unstyled aria-label="派生盘留驻判定" value={stationMode}
      onChange={e=>setStationMode(e.target.value as StationMode)}>
      <option value="off">关闭（仅显示逆行）</option>
      <option value="exactWindow">距留点 ≤1 日</option>
      <option value="distance">距留点黄经 ≤2′</option>
      <option value="absSpeed">日速 &lt;1′（慢星可能常显示留驻）</option>
      <option value="relSpeed">日速 &lt;3% 均速</option>
     </ShadcnNativeSelect>
    </label>
    <label>恒星合相轨档
     <ShadcnNativeSelect unstyled aria-label="派生盘恒星星等轨档" value={starMode}
      onChange={e=>setStarMode(e.target.value as "flat"|"byMagnitude")}>
      <option value="flat">固定容许度</option>
      <option value="byMagnitude">按恒星星等分档</option>
     </ShadcnNativeSelect>
    </label>
    {starMode==="flat"&&<label>恒星容许度
     <ShadcnInput unstyled aria-label="派生盘恒星容许度" type="number"
      min="0" max="30" step="0.1" value={starOrb}
      onChange={e=>setStarOrb(e.target.value)}/>
    </label>}
   </>}
   {method!=="relative_score"&&<>
    <label>二十八宿制式
     <ShadcnNativeSelect unstyled aria-label="二十八宿制式" value={suMode}
      onChange={e=>setSuMode(e.target.value)}>
      <option value="0">0 荀爽实测赤道距星</option>
      <option value="1">1 斗柄郭氏七十四星</option>
      <option value="2">2 回归今制·实时黄经</option>
      <option value="3">3 回归古制·开禧</option>
      <option value="4">4 郑氏恒星黄道</option>
      <option value="5">5 赤道恒星制·实时赤经</option>
      <option value="6">6 授时历古法立成</option>
      <option value="7">7 赤道回归·固定宿度</option>
      <option value="8">8 赤道回归·实时宿宽</option>
     </ShadcnNativeSelect>
    </label>
    {suMode==="4"&&<p role="status">郑氏恒星制将强制切换恒星黄道；未指定岁差时使用郑氏历元。</p>}
    {suMode==="6"&&<>
      <label>古法推变算法
       <ShadcnNativeSelect unstyled aria-label="古法推变算法" value={gufaMethod}
        onChange={e=>setGufaMethod(e.target.value)}>
        <option value="jiyuan">积元闭式</option>
        <option value="jintui">进退算法</option>
        <option value="huiyuan">会圆近似</option>
       </ShadcnNativeSelect>
      </label>
      <label><Checkbox aria-label="古法宿界随岁差"
       checked={gufaPrecess} onCheckedChange={checked =>setGufaPrecess(checked)}/>
       古法宿界随岁差东移（默认固定元时）</label>
    </>}
    {(suMode==="7"||suMode==="8")&&<label>赤道回归锚定
     <ShadcnNativeSelect unstyled aria-label="赤道回归锚定" value={eqAnchor}
      onChange={e=>setEqAnchor(e.target.value)}>
      <option value="dongzhi">牛前冬至 270°</option>
      <option value="chunfen">春分壁宿 2.3 古度</option>
     </ShadcnNativeSelect>
    </label>}
   </>}
   {method==="relocation"&&<div>
    <p>出生时刻与时区保持不变，只更新观测地十二宫及四轴。</p>
    <label>迁移纬度 <ShadcnInput unstyled aria-label="迁移纬度" value={lat}
     onChange={e=>setLat(e.target.value)}/></label>
    <label>迁移经度 <ShadcnInput unstyled aria-label="迁移经度" value={lon}
     onChange={e=>setLon(e.target.value)}/></label>
   </div>}
   {method==="relative_score"&&<div>
    <p>使用 ChartComp 的真实 <code>outToInAsp</code> /
     <code>inToOutAsp</code> 数据；必须输入实际合盘结果，
     不会拿虚构相位给两个人打分。</p>
    <label>ChartComp 原始 JSON
     <ShadcnTextarea unstyled aria-label="ChartComp输入" value={compText} rows={5}
      style={{width:"100%"}} onChange={e=>setCompText(e.target.value)}/>
    </label>
   </div>}
   {!valid&&<ResultFeedback compact error="请提供真实完整出生盘，或输入有效的 ChartComp 源数据与设置。"/>}
   {valid&&!result&&!error&&<TechniqueSkeleton layout="wheel" scope="stage" label="派生盘" action="计算"/>}
   {valid&&error&&<ResultFeedback compact error={error} action={
    <Button size="sm" variant="outline" type="button" onClick={()=>setAttempt(value=>value+1)}>重试</Button>
   }/>}
   {result?.positions&&<>
    <p>计算完成：{result.positions.length} 项可核对黄经，
      交会 {result.conjunctions?.length||0} 条。
      {typeof result.nodeLon==="number"&&` 原始北交点黄经 ${result.nodeLon.toFixed(6)}°。`}</p>
    <SharedTable density="compact" containerProps={{"style":{maxHeight:360,overflow:"auto"}}} aria-label="派生盘真实黄经">
     <thead><tr><th>星体</th><th>本命黄经</th><th>变换黄经</th><th>星座</th></tr></thead>
     <tbody>{result.positions.map(p=><tr key={p.id}>
      <th>{CN[p.id]||p.id}</th><td>{deg(p.natalLon,6)}°</td>
      <td>{deg(p.lon,6)}°</td><td>{p.sign||"—"} {deg(p.signlon,4)}°</td>
     </tr>)}</tbody></SharedTable>
   </>}
   {result?.chart&&<div>
    {method==="relocation"&&<p aria-label="重定位盘坐标">本命位置 {result.natalLat}，{result.natalLon}；
      迁移位置 {result.relocLat}，{result.relocLon}。</p>}
    {result.chart?.chart?.fixedStarSu28&&<details>
      <summary>动态二十八宿起界（{result.chart.chart.fixedStarSu28.length} 项）</summary>
      
       <SharedTable density="compact" containerProps={{"style":{maxHeight:320,overflow:"auto"}}} aria-label="二十八宿动态起界" style={{whiteSpace:"nowrap",wordBreak:"normal",width:"max-content",minWidth:"100%"}}><thead><tr>
        <th>宿</th><th>距星</th><th>黄经</th><th>赤经</th><th>五行</th>
       </tr></thead><tbody>
       {result.chart.chart.fixedStarSu28.map((star:any,i:number)=><tr key={`${star.id}-${i}`}>
        <td>{star.name}</td><td>{star.id}</td>
        <td>{Number(star.lon).toFixed(6)}°</td>
        <td>{Number(star.ra).toFixed(6)}°</td><td>{star.wuxing}</td>
       </tr>)}
       </tbody></SharedTable>
      
     </details>}
    {result.chart?.chart?.objects&&<details>
      <summary>动态置宿结果</summary>
      <SharedTable density="compact" aria-label="动态置宿星体"><thead><tr><th>对象</th><th>所属宿</th></tr></thead><tbody>
      {result.chart.chart.objects.filter((obj:any)=>obj.su28).map((obj:any,i:number)=><tr key={`${obj.id}-${i}`}>
       <td>{CN[obj.id]||obj.id}</td><td>{obj.su28}</td>
      </tr>)}
      </tbody></SharedTable>
     </details>}
    {result.chart?.chart?.antiscias&&<details>
     <summary>映点／反映点接触</summary>
     <SharedTable density="compact" aria-label="派生盘映点明细">
      <thead><tr><th>类型</th><th>源星体</th><th>目标星体</th><th>距离</th></tr></thead>
      <tbody>{(["antiscia","cantiscia"] as const).flatMap(kind=>
       (result.chart.chart.antiscias[kind]||[]).map((pair:[string,string,number],i:number)=><tr key={`${kind}-${i}`}>
        <td>{kind==="antiscia"?"映点":"反映点"}</td>
        <td>{CN[pair[0]]||pair[0]}</td><td>{CN[pair[1]]||pair[1]}</td>
        <td>{Number(pair[2]).toFixed(6)}°</td>
       </tr>))}</tbody>
     </SharedTable>
    </details>}
    {result.chart?.chart?.stars&&<details>
     <summary>恒星合相（{result.chart.chart.stars.reduce((a:number,row:any)=>a+(row.stars?.length||0),0)} 条）</summary>
     <SharedTable density="compact" aria-label="派生盘恒星合相">
      <thead><tr><th>对象</th><th>恒星</th><th>相差</th></tr></thead><tbody>
      {result.chart.chart.stars.flatMap((row:any)=>(row.stars||[]).map((star:[string,string,number,number,string],i:number)=><tr key={`${row.id}-${i}`}>
       <td>{CN[row.id]||row.id}</td><td>{star[4]}（{star[0]}）</td>
       <td>{Number(star[3]).toFixed(6)}°</td>
      </tr>))}</tbody>
     </SharedTable>
    </details>}
    {result.chart?.chart?.fixedStars&&<details>
     <summary>固定恒星表（{result.chart.chart.fixedStars.length} 项）</summary>
     
     <SharedTable density="compact" containerProps={{"style":{maxHeight:320,overflow:"auto"}}} aria-label="派生盘固定恒星表"><thead>
      <tr><th>恒星</th><th>黄经</th><th>星等</th></tr></thead><tbody>
      {result.chart.chart.fixedStars.map((star:any,i:number)=><tr key={`${star.id}-${i}`}>
       <td>{star.name}（{star.id}）</td><td>{Number(star.lon).toFixed(6)}°</td>
       <td>{Number(Array.isArray(star.mag)?star.mag[0]:star.mag).toFixed(2)}</td>
      </tr>)}
      </tbody></SharedTable>
    </details>}
    {result.chart?.chart?.orientOccident&&<details>
     <summary>七政东出／西入关系</summary>
     <SharedTable density="compact" aria-label="七政东出西入明细"><thead>
      <tr><th>本星</th><th>方位</th><th>关系星</th><th>黄经差</th></tr>
     </thead><tbody>
      {Object.entries(result.chart.chart.orientOccident as Record<string,{oriental:{id:string;delta:number}[];occidental:{id:string;delta:number}[]}>).flatMap(([id,types])=>
       (["oriental","occidental"] as const).flatMap(side=>(types[side]||[]).map((item,i)=><tr key={`${id}-${side}-${i}`}>
        <td>{CN[id]||id}</td><td>{side==="oriental"?"东出":"西入"}</td>
        <td>{CN[item.id]||item.id}</td><td>{Number(item.delta).toFixed(6)}°</td>
       </tr>)))}</tbody></SharedTable>
    </details>}
    {result.chart?.chart?.nakshatras&&<details>
     <summary>恒星黄道二十七宿／Abhijit（28宿）</summary>
     <SharedTable density="compact" aria-label="恒星黄道宿位明细"><thead>
      <tr><th>对象</th><th>宿位</th><th>宿主星</th><th>四分宿</th><th>进度</th></tr>
     </thead><tbody>
      {Object.entries(result.chart.chart.nakshatras as Record<string,{index:number;name:string;label:string;lord:string;pada:number;progress:number;nak28Index:number;isAbhijit:boolean;nak28Label:string}>).map(([id,nak])=><tr key={id}>
       <td>{CN[id]||id}</td>
       <td>{nak.label}（{nak.name}；28宿 #{nak.nak28Index}{nak.isAbhijit?`，${nak.nak28Label}`:""}）</td>
       <td>{nak.lord}</td><td>{nak.pada}</td>
       <td>{(nak.progress*100).toFixed(2)}%</td>
      </tr>)}</tbody></SharedTable>
    </details>}
    {result.chart?.chart?.displayCoord&&<p role="status">
     二十八宿星体显示坐标：{result.chart.chart.displayCoord==="ecliptic"?"黄经":"赤经"}。
     宿界按所选制式计算。
    </p>}
    <div style={{maxWidth:640,aspectRatio:"1/1"}}>
      <AstroWheel chartData={{result:result.chart}} settings={wheelSettings}/>
    </div>
    {result.parityLimit&&<p role="status">当前对齐说明：{result.parityLimit}</p>}
   </div>}
   {typeof result?.score==="number"&&<div>
    <p role="status">ChartComp 权重评分：{result.score.toFixed(1)} / 100</p>
    <SharedTable density="compact" aria-label="合盘评分权重明细"><thead>
      <tr><th>方向</th><th>影响</th><th>系数</th></tr></thead>
     <tbody>{[...(result.highlights||[]),...(result.challenges||[])].map((x,i)=>
      <tr key={i}><td>{x.a} → {x.b}</td>
       <td>{x.impact>=0?"有利":"挑战"}</td><td>{x.impact.toFixed(4)}</td></tr>)}</tbody>
    </SharedTable>
   </div>}
  </>}
 </section>;
}
