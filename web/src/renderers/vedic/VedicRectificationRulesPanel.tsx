import { ResultFeedback } from "@/components/shared/ResultFeedback";
import { NativeSelect as ShadcnNativeSelect } from "@/components/ui/native-select";
import { Input as ShadcnInput } from "@/components/ui/input";
import { Button as ShadcnButton } from "@/components/ui/button";
import React,{useState} from "react";
import {invokeUniversalBackendRpc} from "../../platform/tauriBridge";

type Mode="resolution_diagnostics"|"ishta_kaal"|"pranapada_verdict"|"rp_hit_score";
type Result=Record<string,unknown>;
const titles:Record<Mode,string>={
  resolution_diagnostics:"KP 子主扫描步长充分性",
  ishta_kaal:"Ishta Kaal 日出后时距",
  pranapada_verdict:"Pranapada 宫距证据",
  rp_hit_score:"KP Ruling Planets 主星命中"
};
export function VedicRectificationRulesPanel(){
  const [mode,setMode]=useState<Mode>("resolution_diagnostics");
  const [lons,setLons]=useState("");
  const [seconds,setSeconds]=useState("60");
  const [minutes,setMinutes]=useState("");
  const [pp,setPp]=useState("");
  const [lagna,setLagna]=useState("");
  const [moon,setMoon]=useState("");
  const [lords,setLords]=useState({signLord:"",starLord:"",subLord:""});
  const [rpSet,setRpSet]=useState("");
  const [rpSource,setRpSource]=useState("anchor");
  const [result,setResult]=useState<Result|null>(null);
  const [error,setError]=useState("");
  const [loading,setLoading]=useState(false);
  const finite=(raw:string)=>raw.trim()!==""&&Number.isFinite(Number(raw));
  const numberOrNull=(raw:string)=>finite(raw)?Number(raw):null;
  const points=lons.trim()?lons.split(",").map(v=>numberOrNull(v)):null;
  const valid=mode==="resolution_diagnostics"?
    points!==null&&points.length>=2&&points.every(n=>n!==null)&&
      finite(seconds)&&Number(seconds)>0:
    mode==="ishta_kaal"?finite(minutes):
    mode==="pranapada_verdict"?finite(pp)&&
      (lagna.trim()===""||finite(lagna))&&(moon.trim()===""||finite(moon)):
    ["signLord","starLord","subLord"].every(key=>
      lords[key as keyof typeof lords].trim()!=="");
  function changeMode(value:Mode){setMode(value);setResult(null);setError("");}
  async function run(){
    setResult(null);setError("");
    if(!valid){setError("先填写当前判据所需的真实测量数据。");return;}
    let params:Record<string,unknown>={method:mode};
    if(mode==="resolution_diagnostics"){
      params={...params,lagnaLons:points,stepSeconds:Number(seconds)};
    }else if(mode==="ishta_kaal"){
      params={...params,minutes:Number(minutes)};
    }else if(mode==="pranapada_verdict"){
      params={...params,pp:Number(pp),lagna:numberOrNull(lagna),moon:numberOrNull(moon)};
    }else{
      params={...params,candidateLords:lords,
        rpSet:rpSet.split(",").map(v=>v.trim()).filter(Boolean),rpSource};
    }
    setLoading(true);
    try{
      // 桌面 universal_backend_rpc 直接读顶层 method/参数；网页 /predict/native
      // 代理会把顶层 method 提出并只转交 payload.params。这里同时保留 flat 字段
      // 与 params 副本，两种通道拿到同一组原版参数。
      const response=await invokeUniversalBackendRpc<{
        ResultCode:number;Result:Result;completeRectificationAvailable:boolean
      }>("india/rectification/rule",{...params,params:{...params}});
      const data=response?.Result;
      const validShape=response?.ResultCode===0&&
        response.completeRectificationAvailable===false&&
        data&&typeof data==="object"&&!Array.isArray(data)&&(
          mode==="resolution_diagnostics"?typeof data.adequate==="boolean"&&
            Number.isFinite(data.maxLagnaDeltaDeg)&&
            Number.isInteger(data.suggestedStepSeconds):
          mode==="ishta_kaal"?Number.isFinite(data.pala)&&
            typeof data.beforeSunrise==="boolean":
          mode==="pranapada_verdict"?typeof data.overall==="string"&&
            typeof data.score==="number"&&data.fromLagna!==undefined:
          typeof data.score==="number"&&data.hits!==undefined
        );
      if(!validShape){throw new Error("原生校时判据返回字段缺失，拒绝展示模拟结果。");}
      setResult(data);
    }catch(e){setError(e instanceof Error?e.message:String(e));}
    finally{setLoading(false);}
  }
  return <section aria-label="印度校时判据原生诊断" className="horosa-india-data-list"
    style={{padding:12,borderTop:"1px solid var(--border-gold)",display:"grid",gap:8}}>
    <h3 style={{fontSize:13,margin:0}}>出生时间校正 · 判据试算</h3>
    <p style={{fontSize:11,margin:0}}>这是校时算法的独立判据检验，
      并非完整的候选出生时间扫描和自动校时。请自行输入实测参数。</p>
    <label>判据
      <ShadcnNativeSelect unstyled aria-label="校时判据模式" value={mode}
        onChange={e=>changeMode(e.target.value as Mode)}>
        {(Object.keys(titles) as Mode[]).map(k=>
          <option key={k} value={k}>{titles[k]}</option>)}
      </ShadcnNativeSelect>
    </label>
    {mode==="resolution_diagnostics"&&<>
      <label>连续采样上升黄经（度，逗号分隔，至少 2 个）
        <ShadcnInput unstyled aria-label="上升黄经序列" value={lons}
          onChange={e=>{setLons(e.target.value);setResult(null);}}/>
      </label>
      <label>采样间隔（秒）
        <ShadcnInput unstyled aria-label="采样间隔秒" type="number" min="1" value={seconds}
          onChange={e=>{setSeconds(e.target.value);setResult(null);}}/>
      </label>
    </>}
    {mode==="ishta_kaal"&&<label>相对日出时间（分钟；日出前为负）
      <ShadcnInput unstyled aria-label="日出分钟距" type="number" step="any" value={minutes}
        onChange={e=>{setMinutes(e.target.value);setResult(null);}}/>
    </label>}
    {mode==="pranapada_verdict"&&<>
      <label>Pranapada 黄经度
        <ShadcnInput unstyled aria-label="Pranapada 黄经" value={pp}
          onChange={e=>{setPp(e.target.value);setResult(null);}}/>
      </label>
      <label>上升黄经度（可空）
        <ShadcnInput unstyled aria-label="Pranapada 参考上升" value={lagna}
          onChange={e=>{setLagna(e.target.value);setResult(null);}}/>
      </label>
      <label>月亮黄经度（可空）
        <ShadcnInput unstyled aria-label="Pranapada 参考月亮" value={moon}
          onChange={e=>{setMoon(e.target.value);setResult(null);}}/>
      </label>
    </>}
    {mode==="rp_hit_score"&&<>
      {(["signLord","starLord","subLord"] as const).map(k=><label key={k}>{k}
        <ShadcnInput unstyled aria-label={"RP "+k} value={lords[k]}
          onChange={e=>{setLords(v=>({...v,[k]:e.target.value}));setResult(null);}}/>
      </label>)}
      <label>参照 RP 主星（逗号分隔）
        <ShadcnInput unstyled aria-label="RP 参照主星" value={rpSet}
          onChange={e=>{setRpSet(e.target.value);setResult(null);}}/>
      </label>
      <label>RP 参照来源
        <ShadcnNativeSelect unstyled aria-label="RP 来源" value={rpSource}
          onChange={e=>{setRpSource(e.target.value);setResult(null);}}>
          <option value="anchor">原始出生时刻（anchor）</option>
          <option value="candidate">候选时刻（自指剔除）</option>
          <option value="custom">用户给定 RP</option>
        </ShadcnNativeSelect>
      </label>
    </>}
    <ShadcnButton unstyled type="button" disabled={!valid||loading} onClick={()=>{void run();}}>
      {loading?"Rust 判据计算中…":"计算校时判据"}
    </ShadcnButton>
    {error&&<ResultFeedback  error={<>{error}</>} />}
    {result&&<article aria-label="校时判据 Rust 结果">
      {mode==="resolution_diagnostics"&&<p>
        步长{result.adequate?"充分":"可能跳过 KP 子主区间"}；
        最大上升位移：{String(result.maxLagnaDeltaDeg)}°；
        建议间隔：{String(result.suggestedStepSeconds)} 秒
      </p>}
      {mode==="ishta_kaal"&&<p>
        Ghati：{String(result.ghati)}；Pala：{String(result.pala)}；
        {result.beforeSunrise?"日出之前":"日出之后"}
      </p>}
      {mode==="pranapada_verdict"&&<p>
        综合：{String(result.overall)}；评分：{String(result.score)}；
        第 3 宫为中性判据
      </p>}
      {mode==="rp_hit_score"&&<p>
        RP 评分：{String(result.score)} / 6；
        来源：{String(result.rpSource)}
      </p>}
    </article>}
  </section>;
}
