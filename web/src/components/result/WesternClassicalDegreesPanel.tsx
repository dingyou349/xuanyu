import { NativeSelect as ShadcnNativeSelect } from "@/components/ui/native-select";
import { Button as ShadcnButton } from "@/components/ui/button";
import React,{useMemo,useState} from "react";
import type {Chart} from "../../types";
import {invokeUniversalBackendRpc} from "../../platform/tauriBridge";

type Method="mansion"|"gender"|"monomoiria"|"ninthPart"|"darijan"|"quality"|"special";
type NatalPoint={id:string;lon:number};
type Envelope={ResultCode:number;Result:unknown;completeWesternClassicalAvailable:boolean};
const LABELS:Record<Method,string>={
  mansion:"阿拉伯二十八月站",gender:"阴阳度",
  monomoiria:"单度主星 Monomoiria",ninthPart:"九分座",
  darijan:"Darijan 十度分主",quality:"明暗空烟度",
  special:"陷度／慢病度／增福度"
};
const SIGNS=["Aries","Taurus","Gemini","Cancer","Leo","Virgo",
  "Libra","Scorpio","Sagittarius","Capricorn","Aquarius","Pisces"];
const METHODS=Object.keys(LABELS) as Method[];
function present(method:Method,value:unknown):string{
  if(value===null)return "本端无对应标注";
  if(typeof value==="string")return value;
  if(method==="mansion"&&value&&typeof value==="object"){
    const v=value as Record<string,unknown>;
    return `第 ${v.idx} 月站 · ${v.name}（${v.cn}）· ${v.nature} · ${v.use} · 起点 ${v.startDeg}°`;
  }
  if(method==="special"&&value&&typeof value==="object"){
    const v=value as Record<string,boolean>;
    return [["pitted","陷度"],["azemene","慢病度"],["fortune","增福度"]]
      .filter(([key])=>v[key]).map(([,text])=>text).join("、")||"本端无对应标注";
  }
  return "响应格式未知";
}
export function WesternClassicalDegreesPanel({chart}:{chart:Chart}){
  const [pointId,setPointId]=useState("");
  const [result,setResult]=useState<Record<Method,unknown>|null>(null);
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const points=useMemo<NatalPoint[]>(()=>{
    const payload=chart.result as Record<string,any>|undefined;
    const core=payload?.result??payload??{};
    const objects=core?.chart?.objects;
    if(!Array.isArray(objects))return [];
    const seen=new Set<string>();
    return objects.filter((o:any)=>typeof o?.id==="string"&&
      typeof o?.lon==="number"&&Number.isFinite(o.lon)&&
      !seen.has(o.id)&&!!seen.add(o.id))
      .map((o:any)=>({id:o.id,lon:o.lon}));
  },[chart]);
  const current=points.find(p=>p.id===(pointId||points[0]?.id));
  async function calculate(){
    setResult(null);setError("");
    if(!current){setError("真实本命盘没有可计算的星体黄经。");return;}
    const lon=((current.lon%360)+360)%360;
    const sign=SIGNS[Math.floor(lon/30)%12];
    const signlon=lon%30;
    setBusy(true);
    try{
      const env=await invokeUniversalBackendRpc<Envelope>(
        "western/classical/compute",{method:"all",lon,sign,signlon});
      const out=env?.Result;
      const ok=env?.ResultCode===0&&
        env.completeWesternClassicalAvailable===false&&
        out!==null&&typeof out==="object"&&!Array.isArray(out)&&
        METHODS.every(k=>Object.prototype.hasOwnProperty.call(out,k));
      if(!ok)throw new Error("原生古典度数结构不完整，拒绝展示模拟数据。");
      setResult(out as Record<Method,unknown>);
    }catch(e){
      // 网页端与桌面端同源：western/classical/compute 已登记在 platform/tauriBridge.ts 的
      // WEB_PREDICTIVE_ENDPOINTS（浏览器走 POST /api/v1/predict/native 代理），
      // 失败只可能是真实网络/后端错误；直接展示服务原文，不再伪造代理未放行的降级文案。
      setError(e instanceof Error?e.message:String(e));
    }
    finally{setBusy(false);}
  }
  return <section aria-label="古典西占七项度数技法" style={{
    display:"grid",gap:10,padding:12,borderTop:"1px solid var(--border-gold)"}}>
    <h3 style={{fontSize:14,margin:0}}>古典黄经 · 七种原生判定</h3>
    <p style={{fontSize:11,margin:0}}>使用当前实际排盘星体黄经，保留二十八月站、阴阳度、
      单度主星、九分座、Darijan、明暗空烟与特殊度数的独立判定口径。</p>
    <label>本命星体
      <ShadcnNativeSelect unstyled aria-label="古典度数星体" value={current?.id??""}
        onChange={e=>{setPointId(e.target.value);setResult(null);setError("");}}>
        {points.map(p=><option key={p.id} value={p.id}>{p.id} · {p.lon.toFixed(4)}°</option>)}
      </ShadcnNativeSelect>
    </label>
    <ShadcnButton unstyled type="button" disabled={!current||busy} onClick={()=>{void calculate();}}>
      {busy?"原生计算中…":"计算七种古典度数技法"}
    </ShadcnButton>
    {error&&<p role="alert">{error}</p>}
    {result&&<div aria-label="古典七技法原生结果">
      <table style={{width:"100%",fontSize:12}}>
        <thead><tr><th>独立技法</th><th>计算结果</th></tr></thead>
        <tbody>{METHODS.map(method=><tr key={method}>
          <td>{LABELS[method]}</td><td>{present(method,result[method])}</td>
        </tr>)}</tbody>
      </table>
    </div>}
  </section>;
}
