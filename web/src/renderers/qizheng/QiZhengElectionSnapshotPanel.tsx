import { NativeSelect as ShadcnNativeSelect } from "@/components/ui/native-select";
import { Input as ShadcnInput } from "@/components/ui/input";
import { Button as ShadcnButton } from "@/components/ui/button";
import React,{useEffect,useMemo,useState} from "react";
import {invokeQizhengElectionRpc} from "./qizhengElectionRpc";
import {asRecord,extractChartFromRoot} from "./qizhengRecordHelpers";
import type {QizhengParams,QizhengRecord,QizhengRootResult} from "./qizhengTypes";

const LABELS={
 body_in_gong:"曜星落地支宫",body_in_xiu:"曜星落二十八宿",
 dignity:"七政庙旺落陷",dignity_seven:"垣庙旺乐喜怒七态",
 deg_lord:"二十八宿度主",speed_state:"留迟疾顺逆",
 combust:"太阳伏焦距离",day_night:"昼夜太阳高度",
 asc_gong:"上升点地支宫",body_rel:"两曜同宫／对冲／三合"
};
type Method=keyof typeof LABELS;
const NAME_BY_ID:Record<string,string>={
 Sun:"日",Moon:"月",Mercury:"水",Venus:"金",Mars:"火",
 Jupiter:"木",Saturn:"土",Rahu:"罗",Ketu:"计",
 PurpleClouds:"炁",DarkMoon:"孛",
 "日":"日","月":"月","水":"水","金":"金","火":"火","木":"木",
 "土":"土","罗":"罗","计":"计","炁":"炁","孛":"孛"
};
const ALL_MANSIONS="角亢氐房心尾箕斗牛女虚危室壁奎娄胃昴毕觜参井鬼柳星张翼轸".split("");
const GONG=["戌","酉","申","未","午","巳","辰","卯","寅","丑","子","亥"];
const MANSION_RULES=new Set<Method>(["body_in_xiu","deg_lord"]);
const SPEED_RULES=new Set<Method>(["speed_state"]);
const TARGET_RULES=new Set<Method>(["body_in_gong","body_in_xiu","dignity","dignity_seven","deg_lord","asc_gong"]);
const BODY_RULES=new Set<Method>(["body_in_gong","body_in_xiu","dignity","dignity_seven","deg_lord","speed_state","combust","body_rel"]);
type OneBody={lon:number;speed?:number;xiu?:string};
const finite=(v:unknown):v is number=>typeof v==="number"&&Number.isFinite(v);
export function QiZhengElectionSnapshotPanel({rootValue,params}:{rootValue:QizhengRootResult|QizhengRecord|null|undefined;params?:QizhengParams|QizhengRecord}){
 const [method,setMethod]=useState<Method>("body_in_gong");
 const [body,setBody]=useState("日");
 const [other,setOther]=useState("月");
 const [wanted,setWanted]=useState("戌");
 const [speedMode,setSpeedMode]=useState("retro");
 const [orbMode,setOrbMode]=useState("combust");
 const [relation,setRelation]=useState("same");
 const [day,setDay]=useState("day");
 const [pass,setPass]=useState<boolean|null>(null);
 const [error,setError]=useState("");
 const [working,setWorking]=useState(false);
 const chart=extractChartFromRoot(rootValue);
 const snapshot=useMemo(()=>{
  const raw=chart.objects??chart.planets??[];
  const objects:Record<string,OneBody>={};
  const pairs:Array<[unknown,unknown]>=Array.isArray(raw)
   ?raw.map((item)=>{const rec=asRecord(item);return [rec?.id??rec?.label,item];})
   :Object.entries(asRecord(raw)??{});
  for(const [identifier,record] of pairs){
   const x=asRecord(record);
   const name=NAME_BY_ID[String(identifier)]??NAME_BY_ID[String(x?.label)]??NAME_BY_ID[String(x?.name)];
   const lon=x?.lon??x?.longitude;
   if(!name||!finite(lon))continue;
   const value:OneBody={lon};
   const speed=x?.speed??x?.dailySpeed;
   if(finite(speed))value.speed=speed;
   // Do not use evenly split 28 mansions; only actual chart-provided mansion identifiers.
   const mansion=x?.xiu??x?.suName;
   if(typeof mansion==="string"&&ALL_MANSIONS.includes(mansion))value.xiu=mansion;
   objects[name]=value;
  }
  const sourceAsc=chart.ascLon??asRecord(chart.asc)?.lon;
  const ascGong=typeof chart.ascGong==="string"?chart.ascGong:
   finite(sourceAsc)?GONG[Math.floor(((sourceAsc%360)+360)%360/30)]:undefined;
  const sunAltitude=chart.sunAltitude??chart.sunAlt;
  return {objects,ascGong,sunAltitude,lat:params?.latitude??params?.gpsLat,
   fuOrb:params?.fuOrb??3,combustOrb:params?.combustOrb??8};
 },[chart,params]);
 const validBodies=Object.keys(snapshot.objects);
 useEffect(()=>{setPass(null);setError("");},[method,body,other,wanted,speedMode,orbMode,relation,day,rootValue,params]);
 function onMethod(next:Method){
  setMethod(next);
  const defaults:Record<Method,string>={
   body_in_gong:"戌",body_in_xiu:"角",dignity:"庙,旺",
   dignity_seven:"垣,庙,旺",deg_lord:"木",speed_state:"",
   combust:"",day_night:"",asc_gong:"戌",body_rel:""
  };
  setWanted(defaults[next]);
 }
 async function calculate(){
  setPass(null);setError("");
  const values=wanted.split(/[,，、\s]+/).filter(Boolean);
  const param:Record<string,unknown>={};
  if(BODY_RULES.has(method)){
   if(!snapshot.objects[body]){setError("当前排盘没有该曜星的真实黄经。");return;}
   param.body=body;
  }
  if(TARGET_RULES.has(method)){
   if(!values.length){setError("请填写至少一个命中目标。");return;}
   param.values=values;
  }
  if(MANSION_RULES.has(method)&&!snapshot.objects[body]?.xiu){
   setError("当前排盘缺少实测二十八宿，不能用等分宿度代替。");return;
  }
  if(SPEED_RULES.has(method)){
   if(!finite(snapshot.objects[body]?.speed)){setError("当前排盘缺少真实行星速度。");return;}
   param.state=speedMode;
  }
  if(method==="combust"){
   if(!snapshot.objects["日"]){setError("当前排盘缺少太阳真实黄经。");return;}
   param.mode=orbMode;
  }
  if(method==="body_rel"){
   if(!snapshot.objects[other]){setError("当前排盘缺少第二颗曜星的真实黄经。");return;}
   param.bodyA=body;param.bodyB=other;param.rel=relation;
  }
  if(method==="day_night"){
   if(!finite(snapshot.sunAltitude)){setError("当前排盘缺少实算太阳地平高度。");return;}
   param.value=day;
  }
  if(method==="asc_gong"&&typeof snapshot.ascGong!=="string"){
   setError("当前排盘缺少真实上升点位置。");return;
  }
  setWorking(true);
  try{
   const result=await invokeQizhengElectionRpc<boolean>("qizheng/election/snapshot",{
    method,params:param,snapshot
   },{incompleteFlag:"completeQizhengElectionScanAvailable"});
   if(typeof result!=="boolean")throw new Error("计算暂未完成：判据结果格式异常。");
   setPass(result);
  }catch(e){setError(e instanceof Error?e.message:String(e));}
  finally{setWorking(false);}
 }
 return <section aria-label="七政择日单时刻判据" style={{display:"grid",gap:10,padding:12}}>
  <h3 style={{margin:0}}>七政择日 · 单时刻判据</h3>
  <p style={{margin:0,fontSize:12}}>仅判断当前时刻盘面是否满足条件，需先具备完整星体参数。</p>
  <label>判据类别<ShadcnNativeSelect unstyled aria-label="择日判据类别" value={method} onChange={e=>onMethod(e.target.value as Method)}>
   {(Object.keys(LABELS) as Method[]).map(k=><option value={k} key={k}>{LABELS[k]}</option>)}
  </ShadcnNativeSelect></label>
  {BODY_RULES.has(method)&&<label>当前盘面曜星<ShadcnNativeSelect unstyled aria-label="择日目标曜星" value={body}
   onChange={e=>setBody(e.target.value)}>
    {[...new Set([body,...validBodies])].map(id=><option key={id} value={id}>{id}</option>)}
   </ShadcnNativeSelect></label>}
  {TARGET_RULES.has(method)&&<label>命中目标（逗号分隔）
   <ShadcnInput unstyled aria-label="择日命中目标" value={wanted} onChange={e=>setWanted(e.target.value)}/>
  </label>}
  {method==="speed_state"&&<label>速度状态<ShadcnNativeSelect unstyled aria-label="择日速度状态" value={speedMode}
   onChange={e=>setSpeedMode(e.target.value)}>
    {["retro","direct","stationary","slow","fast"].map(x=><option key={x} value={x}>{x}</option>)}
  </ShadcnNativeSelect></label>}
  {method==="combust"&&<label>太阳伏焦<ShadcnNativeSelect unstyled aria-label="择日伏焦规则" value={orbMode}
   onChange={e=>setOrbMode(e.target.value)}>
    {["combust","fu","free"].map(x=><option key={x}>{x}</option>)}
  </ShadcnNativeSelect></label>}
  {method==="body_rel"&&<>
   <label>第二颗曜星<ShadcnNativeSelect unstyled aria-label="择日第二曜星" value={other} onChange={e=>setOther(e.target.value)}>
    {[...new Set([other,...validBodies])].map(x=><option key={x}>{x}</option>)}
   </ShadcnNativeSelect></label>
   <label>两曜关系<ShadcnNativeSelect unstyled aria-label="择日两曜关系" value={relation} onChange={e=>setRelation(e.target.value)}>
    {["same","opposite","trine"].map(x=><option key={x}>{x}</option>)}
   </ShadcnNativeSelect></label>
  </>}
  {method==="day_night"&&<label>昼夜<ShadcnNativeSelect unstyled aria-label="择日昼夜" value={day}
   onChange={e=>setDay(e.target.value)}><option value="day">昼</option><option value="night">夜</option>
  </ShadcnNativeSelect></label>}
  <ShadcnButton unstyled type="button" disabled={working} onClick={()=>{void calculate();}}>
   {working?"判断中…":"判断当前盘面征象"}
  </ShadcnButton>
  {error&&<p role="alert">{error}</p>}
  {pass!==null&&<p aria-label="择日判据结果">{pass?"条件成立":"条件不成立"}</p>}
 </section>;
}
