import {useEffect,useMemo,useState} from "react";
import {invokeUniversalBackendRpc} from "../platform/tauriBridge";
import { KeyValueRow } from "../components/shared/KeyValueRow";
import { ResultFeedback } from "../components/shared/ResultFeedback";
import { InspectorSection } from "../components/workbench/InspectorSection";

type SourceReply<T>={ResultCode?:number;Result?:T;completeTechniqueAvailable?:boolean;
 message?:string;code?:string};
type Shuli={yinYang:string;home:string[];away:string[];set:string[]};
type Nayin={pillar:string;ganzhi:string;nayin:string;element:string};
type Geju={name:string;text:string;kind:string}[];
type Detail={shuli?:Shuli;nayin?:Nayin|null;geju?:Geju};
const SUPPORTED=["year","month","day","time","minute"] as const;
// 桌面（Tauri universal_backend_rpc）与网页（/api/v1/predict/native）
// 返回同一信封；统一解包，任何缺 ResultCode/Result 或不可信标记的回复
// 都按「未取数」处理，绝不把空壳当结果显示。
function unwrapSourceResult<T>(raw:SourceReply<T>|null|undefined,method:string):T{
 if(!raw||typeof raw!=="object")
  throw new Error(`${method} 原生内核无响应`);
 if(raw.ResultCode!==0){
  const detail=raw.message||raw.code||`ResultCode=${raw.ResultCode??"missing"}`;
  throw new Error(`${method} 原生内核返回错误：${detail}`);
 }
 if(raw.completeTechniqueAvailable!==false)
  throw new Error(method+" 原生内核返回缺少可信标识");
 if(raw.Result===undefined||raw.Result===null)
  throw new Error(`${method} 原生内核返回缺少 Result`);
 return raw.Result;
}
function fromActualTaiyiResult(result:Record<string,unknown>){
 // Only use real existing pan keys. Do not infer source palace or invent
 // year/month/day/month-minute pillars from the mere rendered string.
 const props:Record<string,unknown>={};
 for(const key of ["taiyiPalace","taiyiNum","skyeyes","sf",
  "homeGeneral","awayGeneral","homeCal","awayCal","setCal","style"]){
  if(result[key]!==undefined)props[key]=result[key];
 }
 if(result.ganzhi&&typeof result.ganzhi==="object"&&!Array.isArray(result.ganzhi)){
  const record=result.ganzhi as Record<string,unknown>;
  props.ganzhi=Object.fromEntries(SUPPORTED.filter(k=>typeof record[k]==="string")
    .map(k=>[k,record[k]]));
 }
 if(result.options&&typeof result.options==="object"&&!Array.isArray(result.options)){
  props.options=result.options;
 }
 return props;
}
export function TaiYiSourceDerivedPanel({result}:{result:Record<string,unknown>}){
 const actual=useMemo(()=>fromActualTaiyiResult(result),[result]);
 const key=JSON.stringify(actual);
 const [detail,setDetail]=useState<Detail>({});
 const [error,setError]=useState("");
 useEffect(()=>{
  setDetail({});setError("");
  const pan=JSON.parse(key) as Record<string,unknown>;
  let cancelled=false;
  const queries:(readonly [keyof Detail,string])[]=[
   ["shuli","computeTaiyiShuli"],["nayin","computeTaiyiNayin"],["geju","computeGeju"]
  ];
  void Promise.all(queries.map(async([slot,method])=>{
   if(method==="computeTaiyiNayin"&&!pan.ganzhi)return null;
   if(method==="computeGeju"&&!pan.taiyiPalace)return null;
   const family=method==="computeTaiyiNayin"?"nayin":method==="computeGeju"?"geju":"shuli";
   const raw=await invokeUniversalBackendRpc<SourceReply<unknown>>("secondary/source-kernels",{
    family,method,args:[pan]
   });
   return {slot,result:unwrapSourceResult(raw,method)};
  })).then(values=>{
   if(cancelled)return;
   const next:Detail={};
   for(const v of values){
    if(v){(next as Record<string,unknown>)[v.slot]=v.result}
   }
   setDetail(next);
  }).catch(()=>{
   if(!cancelled)setError("暂无法显示纳音、数理与格局，请重新起盘后再试。");
  });
  return()=>{cancelled=true};
 },[key]);
 return <InspectorSection title="纳音、数理与格局详解" label="太乙纳音、数理与格局详解">
  <ResultFeedback status={error} />
  {detail.shuli&&<div aria-label="太乙三算数理">
    <KeyValueRow label="太乙宫阴阳" value={detail.shuli.yinYang || "未提供宫位"} />
    <KeyValueRow label="主算" value={detail.shuli.home.join(" / ")} />
    <KeyValueRow label="客算" value={detail.shuli.away.join(" / ")} />
    <KeyValueRow label="定算" value={detail.shuli.set.join(" / ")} />
   </div>}
  {detail.nayin&&<KeyValueRow label="纳音" aria-label="太乙纳音"
    value={`${detail.nayin.pillar}柱 ${detail.nayin.ganzhi} · ${detail.nayin.nayin}（${detail.nayin.element}）`} />}
  {detail.geju&&<div aria-label="太乙古法格局">
    {detail.geju.length ? detail.geju.map((row, i) => <KeyValueRow key={i} label={row.name} value={row.text} />)
      : <p className="text-xs text-xy-text-muted">当前参数无命中格局。</p>}
   </div>}
 </InspectorSection>;
}
