import { NativeSelect as ShadcnNativeSelect } from "@/components/ui/native-select";
import { Input as ShadcnInput } from "@/components/ui/input";
import { Button as ShadcnButton } from "@/components/ui/button";
import React,{useEffect,useMemo,useState} from "react";
import {invokeQizhengElectionRpc} from "./qizhengElectionRpc";
import {asBodyList,extractChartFromRoot} from "./qizhengRecordHelpers";
import type {QizhengRecord,QizhengRootResult} from "./qizhengTypes";
const labels={
 jiyuanTable:"纪元法 · 二十八宿立成",jintuiTable:"进退法 · 二十八宿立成",
 huiyuanTable:"会圆法 · 二十八宿立成",
 jiyuanLongitude:"纪元法 · 赤道转古黄经",
 jintuiLongitude:"进退法 · 赤道转古黄经",
 huiyuanLongitude:"会圆法 · 赤道转古黄经",
 palaceBoundaries:"十二宫古制不等界次",palaceIndex:"本命星体古制归宫",
 wuhuStem:"五虎遁寅宫起干",lifePalaceStem:"命宫配干",
 dignity:"七政庙旺",signStatuses:"曜星七态"
};
type Method=keyof typeof labels;
const TABLE=new Set<Method>(["jiyuanTable","jintuiTable","huiyuanTable"]);
const LONGITUDE=new Set<Method>(["jiyuanLongitude","jintuiLongitude","huiyuanLongitude"]);
const BRANCHES="子丑寅卯辰巳午未申酉戌亥".split("");
const parse=(v:string)=>v.trim()!==""&&Number.isFinite(Number(v))?Number(v):null;
function present(method:Method,v:unknown):string{
 if(TABLE.has(method)&&Array.isArray(v)&&v.length===28)
  return v.map((x,i)=>String(i+1)+"："+String(x)+"°").join("　");
 if(method==="palaceBoundaries"&&Array.isArray(v)&&v.length===12)
  return v.map(a=>Array.isArray(a)?String(a[0])+"·"+String(a[1])+":"+Number(a[2]).toFixed(4)+"°":"无效").join("　");
 if(Array.isArray(v))return v.join("、")||"无对应标注";
 if(typeof v==="string"||typeof v==="number")return String(v);
 return "返回格式不可识别";
}
export function QiZhengGuolaoAncientPanel({rootValue}:{rootValue:QizhengRootResult|QizhengRecord|undefined}){
 const [method,setMethod]=useState<Method>("jiyuanTable");
 const [obliquity,setObliquity]=useState("23.9");
 const [ra,setRa]=useState("");
 const [zhoutian,setZhoutian]=useState("360");
 const [stem,setStem]=useState("0");
 const [lifeBranch,setLifeBranch]=useState("0");
 const [star,setStar]=useState("日");
 const [branch,setBranch]=useState("子");
 const [point,setPoint]=useState("");
 const [result,setResult]=useState<unknown>();
 const [hasResult,setHasResult]=useState(false);
 const [error,setError]=useState("");
 const [busy,setBusy]=useState(false);
 const points=useMemo(()=>{
  const chart=extractChartFromRoot(rootValue);
  const objects=asBodyList(chart.objects??chart.planets);
  return objects
   .filter((o)=>typeof o.id==="string"&&typeof (o.lon??o.longitude)==="number"&&Number.isFinite(o.lon??o.longitude))
   .map((o)=>({id:o.id as string,lon:(o.lon??o.longitude) as number}));
 },[rootValue]);
 useEffect(()=>{setResult(undefined);setHasResult(false);setError("");},
 [method,obliquity,ra,zhoutian,stem,lifeBranch,star,branch,point,rootValue]);
 async function calculate(){
  setHasResult(false);setResult(undefined);setError("");
  const p:Record<string,unknown>={method};
  if(TABLE.has(method)||LONGITUDE.has(method)){
   const ob=parse(obliquity);
   if(ob===null){setError("古黄赤交角必须为数字。");return;}
   p.obliquity=ob;
  }
  if(LONGITUDE.has(method)){
   const value=parse(ra);
   if(value===null){setError("请提供实测赤道积度，不能用本命黄经代替。");return;}
   p.ra=value;
  }else if(method==="palaceBoundaries"){
   const value=parse(zhoutian);
   if(value===null||value<=0){setError("周天度数必须为正数。");return;}
   p.zhoutian=value;
  }else if(method==="palaceIndex"){
   const current=points.find(x=>x.id===(point||points[0]?.id));
   if(!current){setError("真实本命盘缺少星体黄经。");return;}
   p.lon=current.lon;
  }else if(method==="wuhuStem"||method==="lifePalaceStem"){
   p.yearStemIndex=Number(stem);
   if(method==="lifePalaceStem")p.lifeBranchIndex=Number(lifeBranch);
  }else if(method==="dignity"||method==="signStatuses"){
   p.star=star;p.branch=branch;
  }
  setBusy(true);
  try{
   const value=await invokeQizhengElectionRpc<unknown>("qizheng/guolao/compute",p,
     {incompleteFlag:"completeQizhengAvailable"});
   setResult(value);setHasResult(true);
  }catch(e){setError(e instanceof Error?e.message:String(e));}
  finally{setBusy(false);}
 }
 return <section aria-label="七政四余古历源算法" style={{padding:12,display:"grid",gap:10,fontSize:12}}>
  <h3 style={{margin:0}}>七政四余 · 古历算法</h3>
  <p style={{margin:0}}>历史古法独立试算，不覆盖当前盘面宿界、星历黄经和分宫制。</p>
  <label>技法<ShadcnNativeSelect unstyled aria-label="古法计算技法" value={method} onChange={e=>setMethod(e.target.value as Method)}>
   {(Object.keys(labels) as Method[]).map(k=><option key={k} value={k}>{labels[k]}</option>)}
  </ShadcnNativeSelect></label>
  {(TABLE.has(method)||LONGITUDE.has(method))&&<label>古黄赤交角（度）
   <ShadcnInput unstyled aria-label="古黄赤交角" value={obliquity} onChange={e=>setObliquity(e.target.value)}/>
  </label>}
  {LONGITUDE.has(method)&&<label>角宿起算赤道积度（不是黄经）
   <ShadcnInput unstyled aria-label="赤道积度" value={ra} onChange={e=>setRa(e.target.value)}/>
  </label>}
  {method==="palaceBoundaries"&&<label>周天度数<ShadcnNativeSelect unstyled aria-label="古历周天" value={zhoutian}
   onChange={e=>setZhoutian(e.target.value)}><option value="360">360°</option>
   <option value="365.2575">365.2575°</option></ShadcnNativeSelect></label>}
  {method==="palaceIndex"&&<label>真实本命星体
   <ShadcnNativeSelect unstyled aria-label="古法本命星体" value={point||points[0]?.id||""} onChange={e=>setPoint(e.target.value)}>
    {points.map(x=><option key={x.id} value={x.id}>{x.id} · {x.lon.toFixed(4)}°</option>)}
   </ShadcnNativeSelect></label>}
  {(method==="wuhuStem"||method==="lifePalaceStem")&&<label>年干序数
   <ShadcnNativeSelect unstyled aria-label="年干序数" value={stem} onChange={e=>setStem(e.target.value)}>
    {"甲乙丙丁戊己庚辛壬癸".split("").map((x,i)=><option key={x} value={i}>{i} · {x}</option>)}
   </ShadcnNativeSelect></label>}
  {method==="lifePalaceStem"&&<label>命宫地支序数
   <ShadcnNativeSelect unstyled aria-label="命宫地支序数" value={lifeBranch} onChange={e=>setLifeBranch(e.target.value)}>
    {BRANCHES.map((x,i)=><option key={x} value={i}>{i} · {x}</option>)}
   </ShadcnNativeSelect></label>}
  {(method==="dignity"||method==="signStatuses")&&<>
   <label>曜星<ShadcnNativeSelect unstyled aria-label="古法曜星" value={star} onChange={e=>setStar(e.target.value)}>
    {"日月水金火木土计罗炁孛".split("").map(x=><option key={x}>{x}</option>)}</ShadcnNativeSelect></label>
   <label>地支<ShadcnNativeSelect unstyled aria-label="古法地支" value={branch} onChange={e=>setBranch(e.target.value)}>
    {BRANCHES.map(x=><option key={x}>{x}</option>)}</ShadcnNativeSelect></label>
  </>}
  <ShadcnButton unstyled type="button" disabled={busy||(method==="palaceIndex"&&!points.length)}
   onClick={()=>{void calculate();}}>{busy?"推算中…":"运行算法"}</ShadcnButton>
  {error&&<p role="alert">{error}</p>}
  {hasResult&&<div aria-label="古法计算结果" style={{overflowWrap:"anywhere",lineHeight:1.8}}>
   {present(method,result)}</div>}
 </section>;
}
