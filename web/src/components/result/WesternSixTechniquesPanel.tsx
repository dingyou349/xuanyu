import { NativeSelect as ShadcnNativeSelect } from "@/components/ui/native-select";
import { Input as ShadcnInput } from "@/components/ui/input";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import React,{useMemo,useState} from "react";
import type {Chart} from "../../types";
import {invokeUniversalBackendRpc} from "../../platform/tauriBridge";

type Technique="thirteenth"|"dodecatemoria"|"harmonic"|"draconic"|"symbolic"|"agepoint";
type Point={id:string;lon:number;house?:string;lonspeed?:number};
type Transformed={objects:Point[];pars:Point[];angles:Point[];
  houses:{id:string;lon:number;size?:number;hsysDerived?:string|null}[];
  aspects?:{directId:string;objects:{natalId:string;aspect:number;delta:number}[]}[]};
type AgePoint={asc:number;kochCusps:number[];maxAge:number;
  points:{age:number;apLon:number;sign:string;house:number}[];
  crossings:{age:number;aspectTo:string;apLon:number}[]};
type Response={ResultCode:number;Result:Transformed|AgePoint;
  completeWesternDerivedAvailable:boolean};
const methods:Record<Technique,string>={
  thirteenth:"十三分形盘 · 13th Fractal",
  dodecatemoria:"十二分盘 · Dodecatemoria",
  harmonic:"谐波盘 · Harmonic",
  draconic:"龙盘 · Draconic",
  symbolic:"象征向运 · Symbolic Direction",
  agepoint:"Huber 年龄推进点 · Age Point"
};
const ANGLE_IDS=new Set(["Asc","MC","Desc","IC"]);
function position(p:any):Point|null{
  if(typeof p?.id!=="string"||typeof p?.lon!=="number"||!Number.isFinite(p.lon))return null;
  return {id:p.id,lon:p.lon,house:typeof p.house==="string"?p.house:"House1",
    ...(typeof p.lonspeed==="number"?{lonspeed:p.lonspeed}:{})};
}
export function WesternSixTechniquesPanel({chart}:{chart:Chart}){
  const [method,setMethod]=useState<Technique>("thirteenth");
  const [harmonic,setHarmonic]=useState(12);
  const [ageYears,setAgeYears]=useState(24);
  const [maxAge,setMaxAge]=useState(72);
  const [rateKey,setRateKey]=useState("persian");
  const [direction,setDirection]=useState("direct");
  const [nodeRetrograde,setNodeRetrograde]=useState(false);
  const [asporb,setAsporb]=useState(1);
  const [result,setResult]=useState<Transformed|AgePoint|null>(null);
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const birth=useMemo(()=>{
    const raw=chart.result as Record<string,any>|undefined;
    const value=raw?.result??raw??{};
    const c=value?.chart??{};
    const all=(Array.isArray(c.objects)?c.objects:[]) as any[];
    const points=all.map(position).filter((p):p is Point=>p!==null);
    const angles=points.filter(p=>ANGLE_IDS.has(p.id));
    const objects=points.filter(p=>!ANGLE_IDS.has(p.id));
    const pars=Array.isArray(c.pars)?
      c.pars.map(position).filter((p:Point|null):p is Point=>p!==null):[];
    const houses=Array.isArray(c.houses)?c.houses:[];
    const cusps=Array.from({length:12},(_,i)=>{
      const h=houses.find((x:any)=>x.id===`House${i+1}`)??houses[i];
      return typeof h?.lon==="number"?h.lon:NaN;
    });
    const sun=objects.find(p=>p.id==="Sun");
    const moon=objects.find(p=>p.id==="Moon");
    const jd=c.date?.jd;
    const lat=typeof c.geo?.lat==="number"?c.geo.lat:chart.params?.latitude;
    const lon=typeof c.geo?.lon==="number"?c.geo.lon:chart.params?.longitude;
    return {objects,angles,pars,houses:cusps,sunSpeed:sun?.lonspeed,
      moonSpeed:moon?.lonspeed,jd,lat,lon};
  },[chart]);
  const validGeometry=birth.angles.length===4&&birth.objects.length>0&&
    birth.houses.every(Number.isFinite);
  const ready=validGeometry&&
    (method!=="thirteenth"||
      (typeof birth.sunSpeed==="number"&&birth.sunSpeed!==0&&
       typeof birth.moonSpeed==="number"))&&
    (method!=="draconic"||birth.objects.some(o=>o.id==="North Node"))&&
    (method!=="agepoint"||(Number.isFinite(birth.jd)&&
      Number.isFinite(birth.lat)&&Number.isFinite(birth.lon)));
  const invalidate=()=>{setResult(null);setError("");};
  async function compute(){
    invalidate();
    if(!ready){setError("原生出生盘缺少真实星体、四轴、十二宫头或必要的星历参数。");return;}
    const payload:Record<string,unknown>={
      method,objects:birth.objects,pars:birth.pars,angles:birth.angles,
      houses:birth.houses,sunSpeed:birth.sunSpeed,moonSpeed:birth.moonSpeed,
      harmonic,ageYears,rateKey,asporb,nodeRetrograde,direction,
      jd:birth.jd,lat:birth.lat,geoLon:birth.lon,maxAge,
      chartAsc:birth.angles.find(a=>a.id==="Asc")?.lon
    };
    setBusy(true);
    try{
      const res=await invokeUniversalBackendRpc<Response>("western/derived/compute",payload);
      const r=res?.Result;
      const ok=res?.ResultCode===0&&
        res.completeWesternDerivedAvailable===false&&r&&typeof r==="object"&&
        (method==="agepoint"?
          !("objects" in r)&&Array.isArray(r.points)&&Array.isArray(r.kochCusps)&&
          r.kochCusps.length===12&&Array.isArray(r.crossings):
          "objects" in r&&Array.isArray(r.objects)&&Array.isArray(r.angles)&&
          Array.isArray(r.houses)&&r.houses.length===12&&
          (method!=="symbolic"||Array.isArray(r.aspects)));
      if(!ok){throw new Error("原生输出字段不足，已拒绝显示非本端结构。");}
      setResult(r);
    }catch(e){
      // 网页端与桌面端同源：western/derived/compute 已登记在 platform/tauriBridge.ts 的
      // WEB_PREDICTIVE_ENDPOINTS（浏览器走 POST /api/v1/predict/native 代理），
      // 失败只可能是真实网络/后端错误；直接展示服务原文，不再伪造代理未放行的降级文案。
      setError(e instanceof Error?e.message:String(e));
    }
    finally{setBusy(false);}
  }
  return <section aria-label="六种西占原生技法" style={{padding:12,display:"grid",gap:10,borderTop:"1px solid var(--border-gold)"}}>
    <h3 style={{margin:0}}>西占派生盘与向运 · Rust 原生计算</h3>
    <label>技法
      <ShadcnNativeSelect unstyled aria-label="选择六种西占技法" value={method}
        onChange={e=>{setMethod(e.target.value as Technique);invalidate();}}>
        {(Object.keys(methods) as Technique[]).map(k=><option key={k} value={k}>{methods[k]}</option>)}
      </ShadcnNativeSelect>
    </label>
    {method==="harmonic"&&<label>谐波数
      <ShadcnInput unstyled aria-label="谐波数" type="number" min={1} max={360} value={harmonic}
        onChange={e=>{setHarmonic(Number(e.target.value));invalidate();}}/>
    </label>}
    {method==="symbolic"&&<>
      <label>推进年龄<ShadcnInput unstyled aria-label="象征向运年龄" type="number" min={0} max={150}
        value={ageYears} onChange={e=>{setAgeYears(Number(e.target.value));invalidate();}}/></label>
      <label>向运率<ShadcnNativeSelect unstyled aria-label="象征向运速率" value={rateKey}
        onChange={e=>{setRateKey(e.target.value);invalidate();}}>
        <option value="persian">Persian 1°/年</option>
        <option value="prophected">Profected 30°/年</option>
        <option value="naibod">Naibod 0.9856473°/年</option>
      </ShadcnNativeSelect></label>
      <label>向运方向<ShadcnNativeSelect unstyled aria-label="象征向运方向" value={direction}
        onChange={e=>{setDirection(e.target.value);invalidate();}}>
        <option value="direct">顺向</option><option value="converse">逆向</option>
      </ShadcnNativeSelect></label>
      <label>相位容许度<ShadcnInput unstyled aria-label="象征向运容许度" type="number" min={0} max={15} step=".1"
        value={asporb} onChange={e=>{setAsporb(Number(e.target.value));invalidate();}}/></label>
      <label><Checkbox aria-label="交点逆向" checked={nodeRetrograde}
        onCheckedChange={checked=>{setNodeRetrograde(checked);invalidate();}}/> 交点单独逆行</label>
    </>}
    {method==="agepoint"&&<label>年龄点最大岁数
      <ShadcnInput unstyled aria-label="年龄点最大岁数" type="number" min={0} max={200} value={maxAge}
        onChange={e=>{setMaxAge(Number(e.target.value));invalidate();}}/>
    </label>}
    <p style={{fontSize:12,margin:0}}>本命星体 {birth.objects.length}；四轴 {birth.angles.length}；
      宫头 {birth.houses.filter(Number.isFinite).length}/12。
      {method==="agepoint"?" 年龄点将使用实际 Swiss Koch 宫位。":""}</p>
    <ShadcnButton unstyled type="button" disabled={!ready||busy} onClick={()=>{void compute();}}>
      {busy?"计算中…":"运行原生西占技法"}
    </ShadcnButton>
    {error&&<p role="alert">{error}</p>}
    {result&&<div aria-label="六种西占真实算法输出">
      {"points" in result?
        <><p>上升：{result.asc.toFixed(2)}°；年龄点 {result.points.length} 行；
          精确合相 {result.crossings.length} 条</p>
          <ol>{result.crossings.slice(0,30).map((a,i)=><li key={i}>
            {a.age} 岁 · {a.aspectTo} · {a.apLon.toFixed(2)}°
          </li>)}</ol></>:
        <><p>变换星体 {result.objects.length}；宫头 {result.houses.length}；
          {result.aspects? ` 相位组 ${result.aspects.length}`:" 变换后整宫制"}</p>
          <table style={{width:"100%"}}><thead><tr><th>对象</th><th>变换黄经</th><th>宫位</th></tr></thead>
          <tbody>{[...result.angles,...result.objects].map((o,i)=><tr key={i}>
            <td>{o.id}</td><td>{o.lon.toFixed(3)}°</td><td>{o.house??"—"}</td>
          </tr>)}</tbody></table>
        </>}
    </div>}
  </section>;
}
