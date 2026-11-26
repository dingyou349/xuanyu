import { Input as ShadcnInput } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { NativeSelect as ShadcnNativeSelect } from "@/components/ui/native-select";
import { Button as ShadcnButton } from "@/components/ui/button";
import React,{useEffect,useState} from "react";
import {invokeQizhengElectionRpc} from "./qizhengElectionRpc";
import {QiZhengElectionTreeEditor,validateElectionTree,type ElectionCondition} from "./QiZhengElectionTreeEditor";
type IntervalResult={
 intervals:[number,number][];minuteRows?:Array<{start:string;end:string;pick:string}>;truncated:boolean;
 stats:{evalPoints:number;leafCount:number};completeQizhengElectionScanAvailable:false
};
const TYPES=[
 ["body_in_gong","曜星落宫"],["dignity","庙旺落陷"],["dignity_seven","星曜七态"],
 ["speed_state","顺逆留迟速"],["combust","伏焦距离"],["day_night","昼夜"],
 ["asc_gong","上升宫"],["body_rel","两曜关系"],
 ["body_in_xiu","逐宿动态落宿"],["deg_lord","动态宿度主"],["hua_lu","真立春年干化禄"]
] as const;
const BRANCHES="子丑寅卯辰巳午未申酉戌亥".split("");
const SU28="角亢氐房心尾箕斗牛女虚危室壁奎娄胃昴毕觜参井鬼柳星张翼轸".split("");
const DEGREE_LORDS="木金土日月火水".split("");
const BODIES="日月水金火木土罗计炁孛".split("");
function offset(zone:string):number|null{
 const m=/^([+-])(\d{2}):(\d{2})$/.exec(zone);
 if(!m)return null;
 const minutes=Number(m[2])*60+Number(m[3]);
 return minutes<=14*60&&Number(m[3])<60?(m[1]==="-"?-minutes:minutes):null;
}
function jdOf(iso:string,minutes:number):number|null{
 const m=/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(iso);
 if(!m)return null;
 const [y,mo,d,h,mi]=m.slice(1).map(Number);
 if(y<1900||y>2100||mo<1||mo>12||d<1||d>31||h>23||mi>59)return null;
 const ms=Date.UTC(y,mo-1,d,h,mi,0)-minutes*60000;
 const test=new Date(ms+minutes*60000);
 if(test.getUTCFullYear()!==y||test.getUTCMonth()!==mo-1||test.getUTCDate()!==d)return null;
 return ms/86400000+2440587.5;
}
function localFromJd(jd:number,minutes:number):string{
 const date=new Date((jd-2440587.5)*86400000+minutes*60000);
 return date.toISOString().slice(0,16).replace("T"," ");
}
type ExplainNode={kind:"group"|"leaf";op?:string;type?:string;pass:boolean;actual?:string;children?:ExplainNode[]};
type ExplainResult={tree:ExplainNode;completeQizhengElectionScanAvailable:false};
function ExplainTree({node}:{node:ExplainNode}){
 return <div style={{paddingLeft:12,borderLeft:"2px solid #999",margin:"6px 0"}}>
  <strong>{node.pass?"命中":"未命中"}</strong>：{node.kind==="group"?node.op:node.type}
  {node.actual&&<span> — {node.actual}</span>}
  {node.children?.map((child,i)=><ExplainTree node={child} key={i}/>)}
 </div>;
}
export function QiZhengElectionDynamicPanel({params}:{params?:any}){
 const [start,setStart]=useState("");
 const [end,setEnd]=useState("");
 const [zone,setZone]=useState("+08:00");
 const [lat,setLat]=useState(String(params?.gpsLat??params?.latitude??""));
 const [lon,setLon]=useState(String(params?.gpsLon??params?.longitude??""));
 const [kind,setKind]=useState<string>("body_in_gong");
 const [body,setBody]=useState("日");
 const [other,setOther]=useState("月");
 const [values,setValues]=useState("戌");
 const [state,setState]=useState("retro");
 const [mode,setMode]=useState("combust");
 const [relation,setRelation]=useState("same");
 const [day,setDay]=useState("day");
 const [su28Mode,setSu28Mode]=useState<2|3>(2);
 const [huaWhere,setHuaWhere]=useState("gong");
 const [useTree,setUseTree]=useState(false);
 const [tree,setTree]=useState<ElectionCondition>({type:"all",conditions:[{type:"body_in_gong",params:{body:"日",values:["戌"]}}]});
 const [explainTime,setExplainTime]=useState("");
 const [explained,setExplained]=useState<ExplainResult|null>(null);
 const [result,setResult]=useState<IntervalResult|null>(null);
 const [error,setError]=useState("");
 const [working,setWorking]=useState(false);
 useEffect(()=>{setLat(String(params?.gpsLat??params?.latitude??""));setLon(String(params?.gpsLon??params?.longitude??""));},[params]);
 useEffect(()=>{setResult(null);setExplained(null);setError("");},[start,end,zone,lat,lon,kind,body,other,values,state,mode,relation,day,su28Mode,huaWhere,useTree,tree]);
 const hasBody=!["day_night","asc_gong","hua_lu"].includes(kind);
 const hasTarget=["body_in_gong","body_in_xiu","dignity","dignity_seven","deg_lord","hua_lu","asc_gong"].includes(kind);
 function activeLeaf():ElectionCondition{
  const p:Record<string,unknown>={};
  if(hasBody)p.body=body;
  if(hasTarget)p.values=values.split(/[,，、\s]+/).filter(Boolean);
  if(kind==="speed_state")p.state=state;
  if(kind==="combust")p.mode=mode;
  if(kind==="day_night")p.value=day;
  if(kind==="body_rel"){p.bodyA=body;p.bodyB=other;p.rel=relation;}
  if(kind==="hua_lu")p.where=huaWhere;
  return {type:kind,params:p};
 }
 function selectedTree():ElectionCondition{return validateElectionTree(useTree?tree:activeLeaf());}
 async function scan(){
  setResult(null);setError("");
  const z=offset(zone);
  const s=z===null?null:jdOf(start,z),e=z===null?null:jdOf(end,z);
  if(s===null||e===null||e<=s||e-s>93){
   setError("请选择有效的起止时间（1900–2100 年），最长 93 天；时区必须是 ±HH:MM。");return;
  }
  if(lat.trim()===""||lon.trim()===""||!Number.isFinite(Number(lat))||!Number.isFinite(Number(lon))||
    Math.abs(Number(lat))>90||Math.abs(Number(lon))>180){
   setError("必须填写有效的实测地理纬度与经度。");return;
  }
  if(!useTree&&hasTarget&&!values.split(/[,，、\s]+/).filter(Boolean).length){
   setError("命中目标不能为空。");return;
  }
  let conditions:ElectionCondition;
  try{conditions=selectedTree()}catch(exc){setError(exc instanceof Error?exc.message:String(exc));return;}
  setWorking(true);
  try{
   const r=await invokeQizhengElectionRpc<IntervalResult>("qizheng/election/scan-partial",{
    startJd:s,endJd:e,gpsLat:Number(lat),gpsLon:Number(lon),zone,su28Mode,
    conditions
   },{incompleteFlag:"completeQizhengElectionScanAvailable"});
   if(!r||!Array.isArray(r.intervals)||r.completeQizhengElectionScanAvailable!==false){
    throw new Error("取数失败：原生扫描接口返回错误或缺少范围声明");
   }
   setResult(r);
  }catch(exc){setError(exc instanceof Error?exc.message:String(exc))}
  finally{setWorking(false)}
 }
 async function explainAt(time:string){
  setExplained(null);setError("");
  const minutes=offset(zone);
  const jd=minutes===null?null:jdOf(time.replace(" ","T"),minutes);
  if(jd===null||lat.trim()===""||lon.trim()===""||!Number.isFinite(Number(lat))||
   !Number.isFinite(Number(lon))||Math.abs(Number(lat))>90||Math.abs(Number(lon))>180){
   setError("解释时刻需要真实日期、固定时区和实测经纬度。");return;
  }
  let conditions:ElectionCondition;
  try{conditions=selectedTree()}catch(exc){setError(exc instanceof Error?exc.message:String(exc));return;}
  setWorking(true);
  try{
   const r=await invokeQizhengElectionRpc<ExplainResult>("qizheng/election/explain-at",{
    jd,gpsLat:Number(lat),gpsLon:Number(lon),zone,su28Mode,conditions
   },{incompleteFlag:"completeQizhengElectionScanAvailable"});
   if(!r?.tree||r.completeQizhengElectionScanAvailable!==false){
    throw new Error("取数失败：原生逐叶解释缺失有效返回");
   }
   setExplained(r);
  }catch(exc){setError(exc instanceof Error?exc.message:String(exc))}
  finally{setWorking(false)}
 }
 const zoneMinutes=offset(zone)??0;
 return <section aria-label="七政真实星历区间扫描" style={{display:"grid",gap:10,padding:12,borderTop:"1px solid #bbb"}}>
  <h3 style={{margin:0}}>动态择日 · Swiss 星历时间窗</h3>
  <p style={{margin:0,fontSize:12}}>支持全部 11 类原版择日叶判据、动态二十八宿两档、真立春化禄（最多 93 天）。已对齐原版分钟内缩与可视嵌套条件编辑、逐叶动态说明；原版 Python Swiss 整段扫描的独立真值对验仍待完成。日界和跨时区以所填 UTC 偏移计算；结果是天文 JD 半开区间，非择日吉凶结论。</p>
  <label>开始时间（所在地）<ShadcnInput unstyled aria-label="择日开始时间" type="datetime-local" value={start} onChange={e=>setStart(e.target.value)}/></label>
  <label>结束时间（所在地）<ShadcnInput unstyled aria-label="择日结束时间" type="datetime-local" value={end} onChange={e=>setEnd(e.target.value)}/></label>
  <label>时区（固定 UTC 偏移）<ShadcnInput unstyled aria-label="择日时区" value={zone} onChange={e=>setZone(e.target.value)}/></label>
  <label>纬度（北正南负）<ShadcnInput unstyled aria-label="择日纬度" inputMode="decimal" value={lat} onChange={e=>setLat(e.target.value)}/></label>
  <label>经度（东正西负）<ShadcnInput unstyled aria-label="择日经度" inputMode="decimal" value={lon} onChange={e=>setLon(e.target.value)}/></label>
  <label>二十八宿制<ShadcnNativeSelect unstyled aria-label="择日动态宿制" value={su28Mode} onChange={e=>setSu28Mode(Number(e.target.value)===3?3:2)}>
    <option value={2}>回归今制：IAU距星实时宿界</option><option value={3}>开禧古制：动态岁差宿界</option>
   </ShadcnNativeSelect></label>
  <label>判据<ShadcnNativeSelect unstyled aria-label="择日动态判据" value={kind} onChange={e=>{
   const k=e.target.value;setKind(k);setValues(k==="dignity"?"庙,旺":k==="dignity_seven"?"庙,旺,垣":k==="body_in_xiu"?SU28.join(","):k==="deg_lord"?DEGREE_LORDS.join(","):k==="hua_lu"?BRANCHES.join(","):"戌");
  }}>{TYPES.map(([id,title])=><option value={id} key={id}>{title}</option>)}</ShadcnNativeSelect></label>
  {hasBody&&<label>曜星<ShadcnNativeSelect unstyled aria-label="择日动态曜星" value={body} onChange={e=>setBody(e.target.value)}>
   {BODIES.map(id=><option key={id} value={id}>{id}</option>)}</ShadcnNativeSelect></label>}
  {hasTarget&&<label>命中目标（逗号分隔）<ShadcnInput unstyled aria-label="择日动态目标" value={values} onChange={e=>setValues(e.target.value)}/></label>}
  {kind==="hua_lu"&&<label>化禄判定位置<ShadcnNativeSelect unstyled aria-label="择日动态化禄位置" value={huaWhere} onChange={e=>{setHuaWhere(e.target.value);setValues(e.target.value==="xiu"?SU28.join(","):BRANCHES.join(","));}}>
    <option value="gong">落宫</option><option value="xiu">落宿</option></ShadcnNativeSelect></label>}
  {kind==="speed_state"&&<label>运动状态<ShadcnNativeSelect unstyled aria-label="择日动态速度" value={state} onChange={e=>setState(e.target.value)}>
   {["retro","direct","stationary","slow","fast"].map(x=><option key={x}>{x}</option>)}</ShadcnNativeSelect></label>}
  {kind==="combust"&&<label>伏焦类型<ShadcnNativeSelect unstyled aria-label="择日动态伏焦" value={mode} onChange={e=>setMode(e.target.value)}>
   {["combust","fu","free"].map(x=><option key={x}>{x}</option>)}</ShadcnNativeSelect></label>}
  {kind==="day_night"&&<label>昼夜<ShadcnNativeSelect unstyled aria-label="择日动态昼夜" value={day} onChange={e=>setDay(e.target.value)}>
   <option value="day">昼</option><option value="night">夜</option></ShadcnNativeSelect></label>}
  {kind==="body_rel"&&<>
   <label>第二曜星<ShadcnNativeSelect unstyled aria-label="择日动态第二曜星" value={other} onChange={e=>setOther(e.target.value)}>
    {BODIES.map(id=><option key={id}>{id}</option>)}</ShadcnNativeSelect></label>
   <label>关系<ShadcnNativeSelect unstyled aria-label="择日动态关系" value={relation} onChange={e=>setRelation(e.target.value)}>
    {["same","opposite","trine"].map(x=><option key={x}>{x}</option>)}</ShadcnNativeSelect></label>
  </>}
  <label><Checkbox aria-label="启用多条件择日树" checked={useTree} onCheckedChange={enabled=>{
   if(enabled&&!useTree)setTree({type:"all",conditions:[activeLeaf()]});
   setUseTree(enabled);
  }}/> 使用原版 AND / OR / NOT / XOR 多条件树</label>
  {useTree&&<QiZhengElectionTreeEditor value={tree} onChange={setTree} newLeaf={activeLeaf}/>}
  <ShadcnButton unstyled type="button" disabled={working} onClick={()=>{void scan()}}>{working?"实算中…":"开始原生区间扫描"}</ShadcnButton>
  <div style={{display:"flex",gap:8,alignItems:"center",flexWrap:"wrap"}}>
   <label>逐叶解释时刻（本地）<ShadcnInput unstyled aria-label="择日解释时刻" type="datetime-local" value={explainTime} onChange={e=>setExplainTime(e.target.value)}/></label>
   <ShadcnButton unstyled type="button" disabled={working} onClick={()=>{void explainAt(explainTime)}}>真实 Swiss 逐叶解释</ShadcnButton>
  </div>
  {explained&&<section aria-label="择日逐叶解释结果"><h4>逐叶实算说明</h4>
   <ExplainTree node={explained.tree}/></section>}
  {error&&<p role="alert">{error}</p>}
  {result&&<div aria-label="择日动态结果">
   <p>符合条件：{result.intervals.length} 个时间窗；实算时刻 {result.stats.evalPoints} 个。{result.truncated?"结果已截断。":""}</p>
   {result.minuteRows&&<div aria-label="择日逐分钟对齐结果">
    {result.minuteRows.map((row,i)=><p key={i}>
     {row.start} — {row.end}；候选时刻 {row.pick}
     <ShadcnButton unstyled type="button" disabled={working} onClick={()=>{setExplainTime(row.pick.replace(" ","T"));void explainAt(row.pick);}}>查看此候选时刻解释</ShadcnButton>
    </p>)}
   </div>}
   {result.intervals.length===0&&<p>所选时段内没有命中窗口。</p>}
   {result.intervals.map(([a,b],i)=><p key={i}>
    {localFromJd(a,zoneMinutes)} — {localFromJd(b,zoneMinutes)} (UTC{zone})
    <small> JD [{a.toFixed(8)}, {b.toFixed(8)})</small>
   </p>)}
  </div>}
 </section>;
}
