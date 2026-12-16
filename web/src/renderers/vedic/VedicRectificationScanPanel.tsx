import { ResultFeedback } from "@/components/ui/feedback";
import { Input as ShadcnInput } from "@/components/ui/input";
import { NativeSelect as ShadcnNativeSelect } from "@/components/ui/native-select";
import { Button as ShadcnButton } from "@/components/ui/button";
import React, {useEffect,useState} from "react";
import {invokeUniversalBackendRpc} from "../../platform/tauriBridge";

type EventKind="marriage"|"wealth"|"children"|"career"|"illness"|"travel"|"custom";
type Evidence={kind?:string;available?:boolean;label?:string;score?:number;reason?:string};
type Candidate={
  offsetSeconds:number;time:string;ascLon:number|null;moonLon:number|null;
  cuspMode:string;lagnaSignLord?:string;lagnaStarLord?:string;lagnaSubLord?:string;
  score?:{total:number;parts:{pranapada:number;rp:number;events:number}};
  rp?:{score:number};pranapada?:{overall:string};events?:Evidence[];
};
type Scan={
  available:boolean;anchorTime:string;windowMinutes:number;stepSeconds:number;
  candidates:number;rpSource:string;vara?:{civil:string;sunrise:string};
  anchorRp?:{set:string[]};criteriaActive:string[];
  resolution:{adequate:boolean;maxLagnaDeltaDeg:number;suggestedStepSeconds:number};
  runs:{lagnaSubLord:Array<{value:string|null;fromTime:string;toTime:string;count:number}>};
  top:Candidate[];samples:Candidate[];disclaimer:string;elapsedMs:number;
};
type Envelope={ResultCode:number;Result:Scan;completeRectificationAvailable:boolean};
const kinds:Record<EventKind,string>={
  marriage:"婚姻",wealth:"财务",children:"子女",career:"事业",
  illness:"疾病",travel:"外出/迁居",custom:"自定事件"
};
const planets=["Sun","Moon","Mars","Mercury","Jupiter","Venus","Saturn","Rahu","Ketu"];

export function VedicRectificationScanPanel({fields,chartParams}:{
  fields:Record<string,unknown>;chartParams?:Record<string,unknown>;
}){
  const [windowMin,setWindowMin]=useState("30");
  const [stepSec,setStepSec]=useState("60");
  const [topK,setTopK]=useState("3");
  const [rpSource,setRpSource]=useState("anchor");
  const [customRp,setCustomRp]=useState("Moon,Mars");
  const [events,setEvents]=useState<Array<{kind:EventKind;date:string;houses:string}>>([]);
  const [result,setResult]=useState<Scan|null>(null);
  const [error,setError]=useState("");
  const [loading,setLoading]=useState(false);
  useEffect(()=>{
    setResult(null);setError("");
  },[fields.date,fields.time,fields.latitude,fields.longitude,
    fields.indiaAyanamsa,fields.hsys,chartParams?.zone]);
  const validNumber=(s:string,min:number,max:number)=>
    s.trim()!==""&&Number.isFinite(Number(s))&&
    Number(s)>=min&&Number(s)<=max;
  const valid=Boolean(fields.date??chartParams?.date)&&
    validNumber(windowMin,1,240)&&
    validNumber(stepSec,1,600)&&Number.isInteger(Number(stepSec))&&
    validNumber(topK,1,10)&&Number.isInteger(Number(topK))&&
    events.length<=12&&events.every(ev=>
      /^\d{4}-\d{2}-\d{2}$/.test(ev.date)&&
      (ev.kind!=="custom"||ev.houses.split(",").some(v=>{
        const n=Number(v.trim());return Number.isInteger(n)&&n>=1&&n<=12;
      })));
  function updateEvent(i:number,key:"kind"|"date"|"houses",value:string){
    setEvents(cur=>cur.map((ev,j)=>j===i?{...ev,[key]:value}:ev));
    setResult(null);
  }
  async function scan(){
    setError("");setResult(null);
    if(!valid){setError("请输入有效的出生资料、校时步长、窗口及事件日期。");return;}
    setLoading(true);
    try{
      const params={...chartParams,...fields,
        lat:fields.latitude??chartParams?.lat??chartParams?.latitude,
        lon:fields.longitude??chartParams?.lon??chartParams?.longitude,
        zone:chartParams?.zone??fields.zone??"+08:00",
        indiaHsys:chartParams?.indiaHsys??fields.hsys??0,
        rectifyWindowMinutes:Number(windowMin),
        rectifyStepSeconds:Number(stepSec),rectifyTopK:Number(topK),
        rectifyRpSource:rpSource,
        rectifyCustomRp:rpSource==="custom"?customRp:"",
        rectifyEvents:events.map(ev=>({
          kind:ev.kind,date:ev.date,...(ev.kind==="custom"?{
            houses:ev.houses.split(",").map(Number).filter(n=>
              Number.isInteger(n)&&n>=1&&n<=12)
          }:{})
        }))
      };
      const response=await invokeUniversalBackendRpc<Envelope>("india/rectification/scan",params);
      const data=response?.Result;
      if(response?.ResultCode!==0||
        response.completeRectificationAvailable!==true||!data||
        data.available!==true||!Array.isArray(data.top)||
        !Array.isArray(data.samples)||!Array.isArray(data.criteriaActive)||
        !Array.isArray(data.runs?.lagnaSubLord)||
        !Number.isInteger(data.candidates)||data.samples.length!==data.candidates||
        typeof data.resolution?.adequate!=="boolean"||
        !Number.isFinite(data.resolution.maxLagnaDeltaDeg)||
        !Number.isInteger(data.resolution.suggestedStepSeconds)||
        data.top.some(c=>!Number.isFinite(c.score?.total)||
          !Number.isFinite(c.ascLon)||!Number.isFinite(c.moonLon))){
        throw new Error("校时扫描未返回完整候选数据，请稍后重试。");
      }
      setResult(data);
    }catch(e){setError(e instanceof Error?e.message:String(e));}
    finally{setLoading(false);}
  }
  return <section aria-label="印度出生时间校正扫描" className="xuanyu-india-data-list vedic-horary-panel">
    <h3 className="vedic-horary-title">半自动出生时间校正 · 全候选扫描</h3>
    <p className="vedic-horary-lead">
      使用当前出生日期、时分、经纬度、时区与印度岁差制。
      仅提供证据与排序，不自动修改出生时间；请人工核验事件。
    </p>
    <label className="vedic-horary-field">出生时刻左右扫描窗口（分钟 1–240）
      <ShadcnInput aria-label="校时扫描窗口" type="number" min="1" max="240"
        value={windowMin} onChange={e=>{setWindowMin(e.target.value);setResult(null);}}/>
    </label>
    <label className="vedic-horary-field">候选采样步长（秒 1–600）
      <ShadcnInput aria-label="校时扫描步长" type="number" min="1" max="600"
        value={stepSec} onChange={e=>{setStepSec(e.target.value);setResult(null);}}/>
    </label>
    <label className="vedic-horary-field">排名候选数 Top-K（1–10）
      <ShadcnInput aria-label="校时 Top-K" type="number" min="1" max="10"
        value={topK} onChange={e=>{setTopK(e.target.value);setResult(null);}}/>
    </label>
    <label className="vedic-horary-field">主宰星（RP）参照来源
      <ShadcnNativeSelect aria-label="校时 RP 来源" value={rpSource}
        onChange={e=>{setRpSource(e.target.value);setResult(null);}}>
        <option value="anchor">出生原时刻</option>
        <option value="candidate">候选时刻（剔除自指）</option>
        <option value="custom">自定义主星集合</option>
      </ShadcnNativeSelect>
    </label>
    {rpSource==="custom"&&<label className="vedic-horary-field">自定义主宰星（英文行星名逗号分隔）
      <ShadcnInput aria-label="校时自定义 RP" value={customRp}
        onChange={e=>{setCustomRp(e.target.value);setResult(null);}}/>
      <small>可选：{planets.join("、")}</small>
    </label>}
    <fieldset aria-label="校时历史事件" className="vedic-horary-fieldset">
      <legend>已知历史事件（最多 12 项）</legend>
      {events.map((ev,i)=><div key={i} className="vedic-horary-event-card">
        <label className="vedic-horary-field">事件类型 {i+1}
          <ShadcnNativeSelect aria-label={`校时事件${i+1}类型`} value={ev.kind}
            onChange={e=>updateEvent(i,"kind",e.target.value)}>
            {(Object.keys(kinds) as EventKind[]).map(k=>
              <option key={k} value={k}>{kinds[k]}</option>)}
          </ShadcnNativeSelect>
        </label>
        <label className="vedic-horary-field">事件日期 {i+1}
          <ShadcnInput aria-label={`校时事件${i+1}日期`} type="date" value={ev.date}
            onChange={e=>updateEvent(i,"date",e.target.value)}/>
        </label>
        {ev.kind==="custom"&&<label className="vedic-horary-field">事件宫位（1–12，逗号分隔）
          <ShadcnInput aria-label={`校时事件${i+1}宫位`} value={ev.houses}
            onChange={e=>updateEvent(i,"houses",e.target.value)}/>
        </label>}
        <ShadcnButton variant="outline" size="xs" type="button" onClick={()=>{
          setEvents(v=>v.filter((_,j)=>j!==i));setResult(null);
        }}>移除事件 {i+1}</ShadcnButton>
      </div>)}
      <ShadcnButton variant="outline" size="sm" type="button" disabled={events.length>=12} onClick={()=>{
        setEvents(v=>[...v,{kind:"career",date:"",houses:""}]);setResult(null);
      }}>添加历史事件</ShadcnButton>
    </fieldset>
    <ShadcnButton variant="default" size="sm" type="button" disabled={!valid||loading} onClick={()=>{void scan();}}>
      {loading?"正在扫描候选时刻…":"执行出生时间校正扫描"}
    </ShadcnButton>
    {error&&<ResultFeedback error={<>{error}</>} />}
    {result&&<article className="vedic-horary-result" aria-label="出生时间校正扫描结果">
      <h4 className="vedic-horary-subtitle">校时候选与采样可信度</h4>
      <p>原始时刻：{result.anchorTime}；共扫描 {result.candidates} 个候选；
        步长：{result.stepSeconds} 秒；窗口 ±{result.windowMinutes} 分钟</p>
      <p>最大上升跨度：{result.resolution.maxLagnaDeltaDeg.toFixed(4)}°；
        KP 子主步长{result.resolution.adequate?"充分":"可能遗漏区间"}；
        建议间隔：{result.resolution.suggestedStepSeconds} 秒</p>
      <p>RP：{result.rpSource}；判据：
        {result.criteriaActive.join(" / ")}；
        曜日：民用 {result.vara?.civil}／日出 {result.vara?.sunrise}</p>
      <h4 className="vedic-horary-subtitle">Top-K 候选评分</h4>
      <ol>{result.top.map((c,i)=><li key={i}>
        <strong>{c.time}</strong>（{c.offsetSeconds>=0?"+":""}{c.offsetSeconds}s）
        · 总分 {c.score?.total} · 上升 {c.ascLon?.toFixed(5)}°
        · 月亮 {c.moonLon?.toFixed(5)}°
        · 子主 {c.lagnaSubLord||"未知"}
        <small>（PP {c.score?.parts.pranapada} / RP {c.score?.parts.rp} /
          事件 {c.score?.parts.events}）</small>
      </li>)}</ol>
      <h4 className="vedic-horary-subtitle">连续 KP 子主区间</h4>
      <ul>{result.runs.lagnaSubLord.map((run,i)=><li key={i}>
        {run.fromTime}–{run.toTime} · {run.value||"未知"}（{run.count} 点）
      </li>)}</ul>
      <p className="vedic-horary-note">{result.disclaimer}</p>
    </article>}
  </section>;
}
