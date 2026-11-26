import { ResultFeedback } from "@/components/shared/ResultFeedback";
import { Table as SharedTable } from "@/components/ui/table";
import { KeyValueRow as SharedKeyValueRow } from "@/components/shared/KeyValueRow";
import { Checkbox } from "@/components/ui/checkbox";
import { Input as ShadcnInput } from "@/components/ui/input";
import { NativeSelect as ShadcnNativeSelect } from "@/components/ui/native-select";
import { Button as ShadcnButton } from "@/components/ui/button";
import React,{useEffect,useRef,useState} from "react";
import {invokeUniversalBackendRpc} from "../../platform/tauriBridge";
import {normalizedQuestionTime,questionTimeInput} from './vedicQuestionTime';

type School="kp"|"parashari"|"tajika";
type Unified={
  available:true;questionTime:string;matter:string;schools:string[];
  kp?:{available:boolean;reason?:string;number?:number;
    judgement?:{verdict?:string;chain?:string[]};
    timingWindows?:Array<{lord:string;score:number;start:string;end:string}>};
  parashari?:{available:boolean;lagna?:{sign:string;signLabel:string};
    moon?:{nakshatra?:{name:string};tithi?:{name:string}};
    taraBala?:{label:string}|null;chandraBala?:{house:number}|null};
  tajika?:{available:boolean;lagnaLord?:string;karyaLord?:string;
    ithasala?:{type:string|null;aspect:string}|null;
    saham?:{key:string;lon:number|null}|null};
};
type Envelope={ResultCode:number;Result:Unified|null;completePrashnaAvailable:boolean};

/* ── 三段式（segment / judge / timing）与年盘的响应形状 ─────────────────────────────
 * 端点口径见 web/src-tauri/src/lib.rs：814（segment）/820（judge）/826（timing）/837（india/tajaka）。
 * 所有字段一律可选：缺字段在 UI 上显式「未取数」，绝不补值。
 */
type SegmentRow={index?:number;signNo?:number;nakIndex?:number;nakName?:string;
  starLord?:string;subLord?:string;startLon?:number;endLon?:number;widthDeg?:number};
type SegmentResult={available:boolean;segment?:SegmentRow|null;targetLon?:number|null};
type JudgeResult={available:boolean;reason?:string;matter?:string;label?:string;verdict?:string;
  primaryHouse?:number;houses?:number[];negation?:number[];hit?:number[];negationHit?:number[];
  chain?:string[];cslSigTiers?:Record<string,number[]>};
type TimingWindow={level?:number;levelName?:string;lord?:string;start?:string;end?:string;
  active?:boolean;score?:number;reasons?:string[]};
type TimingPath={available?:boolean;reason?:string;seedLord?:string;yearLengthDays?:number;
  moonNakshatra?:Record<string,unknown>;levels?:Array<{level?:number;levelName?:string;periods?:unknown[]}>};
type TimingResult={path?:TimingPath|null;timingWindows?:TimingWindow[]};
type TajakaAnnual={available?:boolean;tajakaYear?:number;annualType?:string;ageCompleted?:number;
  dayBirth?:boolean;annualLagnaSign?:string;yearLord?:string|null;
  muntha?:{sign?:string;lord?:string;houseFromNatalLagna?:number};
  sahams?:Record<string,unknown>;yogas?:Record<string,unknown>;dasas?:unknown[];
  tripatakiNak?:{available?:boolean;baseNak?:string};
  harshaBala?:unknown;panchaVargeeyaBala?:unknown;aspects?:unknown;
  anniversaryAdjusted?:string;praveshMoment?:string};

type Sector<T>={data:T|null;error:string;pending:boolean};

const labels:Record<School,string>={
  kp:"KP 问数",parashari:"Parāśarī 问时",tajika:"Tājika 问时"
};

/** 统一「缺字段 → 未取数」显示口径（绝不把 undefined/NaN 直接画出来）。 */
function val(v:unknown):string{
  if(typeof v==="string") return v.trim()||"未取数";
  if(typeof v==="number"&&Number.isFinite(v)) return String(v);
  if(typeof v==="boolean") return v?"是":"否";
  return "未取数";
}

/** KP 判词输入：从**已验证的** prashna/full 的 kp 段取真实主判宫与 CSL 分层指示宫。 */
export function kpJudgeInputs(kp:any):
  {primaryHouse:number;cslHouses:number[]}|{reason:string}{
  const primaryHouse=Number(kp?.primaryHouse);
  if(!Number.isInteger(primaryHouse)||primaryHouse<1||primaryHouse>12){
    return {reason:"kp 段缺 primaryHouse（主判宫）"};
  }
  const rows=Array.isArray(kp?.cuspalSubLords)?kp.cuspalSubLords:null;
  if(!rows||rows.length!==12) return {reason:"kp 段缺 cuspalSubLords（十二宫 CSL）"};
  const csl=typeof rows[primaryHouse-1]?.subLord==="string"?rows[primaryHouse-1].subLord:"";
  if(!csl) return {reason:`第 ${primaryHouse} 宫缺 CSL subLord`};
  const ranked=kp?.significators?.[csl]?.ranked;
  if(!Array.isArray(ranked)) return {reason:`significators[${csl}].ranked（CSL 分层指示宫）缺失`};
  const houses=ranked.filter((h:unknown)=>Number.isInteger(h)) as number[];
  return {primaryHouse,cslHouses:houses};
}

/**
 * KP 应期输入 housesByPlanet：把 kp 段的 significators 还原为原版
 * `question_time_significators` 构造的 houses_by_planet —— 即每曜「本宫（C 层宫主宫）∪ 落宫（B 层）」，
 * 罗计再并入 nodeProxy 代理宫。这是同一集合的纯还原（不估算、不新增宫位）；缺 significators 返回 null。
 */
export function kpHousesByPlanet(kp:any):Record<string,number[]>|null{
  const sig=kp?.significators;
  if(!sig||typeof sig!=="object"||Array.isArray(sig)) return null;
  const proxy=kp?.nodeProxy&&typeof kp.nodeProxy==="object"?kp.nodeProxy:{};
  const out:Record<string,number[]>={};
  for(const [name,row] of Object.entries<any>(sig)){
    const set=new Set<number>();
    for(const tier of ["B","C"] as const){
      const list=Array.isArray(row?.[tier])?row[tier]:[];
      for(const h of list) if(Number.isInteger(h)) set.add(h as number);
    }
    if(name==="Rahu"||name==="Ketu"){
      const extra=Array.isArray(proxy?.[name]?.houses)?proxy[name].houses:[];
      for(const h of extra) if(Number.isInteger(h)) set.add(h as number);
    }
    out[name]=[...set].sort((a,b)=>a-b);
  }
  return Object.keys(out).length?out:null;
}

/**
 * 问时月亮黄经：由响应自报月宿的 `index`+`progress` 反解
 * （`nakshatra_from_lon` 的逆运算：lon = ((index-1)+progress) × 360/27）。
 * 这是对真实返回值的算术还原，不是估算；缺 index/progress 返回 null（该块显示未取数）。
 */
export function moonLonOf(nakshatra:any):number|null{
  const index=Number(nakshatra?.index);
  const progress=Number(nakshatra?.progress);
  if(!Number.isInteger(index)||index<1||index>27) return null;
  if(!Number.isFinite(progress)||progress<0||progress>1) return null;
  const span=360/27;
  return (((index-1)+progress)*span)%360;
}

export function VedicUnifiedPrashnaPanel({fields,chartParams}:{
  fields:Record<string,unknown>;chartParams?:Record<string,unknown>
}){
  const [time,setTime]=useState(questionTimeInput(chartParams?.prashnaTime));
  const [schools,setSchools]=useState<School[]>(["kp","parashari","tajika"]);
  const [number,setNumber]=useState(String(chartParams?.prashnaNumber??"127"));
  const [matter,setMatter]=useState(String(chartParams?.prashnaMatter||"general"));
  const [cuspMode,setCuspMode]=useState(chartParams?.prashnaCuspMode === "time_placidus" ? "time_placidus" : "asc_driven_placidus");
  const [primaryHouse,setPrimaryHouse]=useState(String(chartParams?.prashnaPrimaryHouse??""));
  const [includeNatal,setIncludeNatal]=useState(true);
  const [result,setResult]=useState<Unified|null>(null);
  const [error,setError]=useState("");
  const [loading,setLoading]=useState(false);
  // 三段式 + 年盘：各自 {data,error,pending} 三态显式
  const [segment,setSegment]=useState<Sector<SegmentResult>>({data:null,error:"",pending:false});
  const [judge,setJudge]=useState<Sector<JudgeResult>>({data:null,error:"",pending:false});
  const [timing,setTiming]=useState<Sector<TimingResult>>({data:null,error:"",pending:false});
  const [annual,setAnnual]=useState<Sector<TajakaAnnual>>({data:null,error:"",pending:false});
  const seq=useRef(0);
  const fullSeq=useRef(0);
  useEffect(()=>{
    seq.current+=1;
    fullSeq.current+=1;
    setLoading(false);
    setResult(null);setError("");
    setSegment({data:null,error:"",pending:false});
    setJudge({data:null,error:"",pending:false});
    setTiming({data:null,error:"",pending:false});
    setAnnual({data:null,error:"",pending:false});
    return ()=>{seq.current+=1;fullSeq.current+=1;};
  },[
    fields.date,fields.time,fields.latitude,fields.longitude,fields.indiaAyanamsa,
    fields.hsys,chartParams?.zone
  ]);
  const validTime=!!normalizedQuestionTime(time);
  const validNumber=Number.isInteger(Number(number))&&Number(number)>=1&&Number(number)<=249;
  const validPrimary=primaryHouse.trim()===""||
    (Number.isInteger(Number(primaryHouse))&&Number(primaryHouse)>=1&&Number(primaryHouse)<=12);
  const ready=schools.length>0&&validTime&&validPrimary&&(!schools.includes("kp")||validNumber);
  function invalidateQuestion(){
    fullSeq.current+=1;
    seq.current+=1;
    setLoading(false);setResult(null);setError("");
    setSegment({data:null,error:"",pending:false});
    setJudge({data:null,error:"",pending:false});
    setTiming({data:null,error:"",pending:false});
  }
  function toggle(school:School,enabled:boolean){
    setSchools(current=>enabled?
      (["kp","parashari","tajika"] as School[]).filter(s=>s===school||current.includes(s)):
      current.filter(s=>s!==school));
    invalidateQuestion();
  }
  /** 本命/问时共用参数包（原版 chart 字段口径：date/time/zone/lat/lon/indiaHsys）。 */
  function baseParams(){
    return {...chartParams,...fields,
      lat:fields.latitude??chartParams?.lat??chartParams?.latitude,
      lon:fields.longitude??chartParams?.lon??chartParams?.longitude,
      zone:chartParams?.zone??fields.zone??"+08:00",
      indiaHsys:chartParams?.indiaHsys??fields.hsys??0,
    };
  }
  function failText(e:unknown){return e instanceof Error?e.message:String(e);}

  /**
   * 三段式原生接线（T10）：
   *   ① segment 只依赖问数；
   *   ② judge 依赖 full 的 kp 段（真实 CSL 分层指示宫 + 主判宫）；
   *   ③ timing 依赖 judge 的「事项宫组」+ kp 段的 Ruling Planets / 九曜宫位图 + 问时月亮黄经。
   * 任一输入缺 → 该块显式「未取数」并说明缺什么，绝不补算、不猜。
   */
  async function fetchSectors(full:Unified){
    const run=++seq.current;
    const alive=()=>seq.current===run;
    setSegment({data:null,error:"",pending:true});
    setJudge({data:null,error:"",pending:true});
    setTiming({data:null,error:"",pending:true});

    const segmentWork=(async()=>{
      try{
        const n=Number(number);
        const env=await invokeUniversalBackendRpc<any>("india/prashna/segment",{number:n,prashnaNumber:n});
        if(!alive()) return;
        const data=env?.Result;
        if(env?.ResultCode!==0||!data||typeof data.available!=="boolean"){
          setSegment({data:null,error:"取数失败：原生端点 india/prashna/segment 未返回可校验分段结构。",pending:false});
          return;
        }
        setSegment({data:data as SegmentResult,error:"",pending:false});
      }catch(e){
        if(alive()) setSegment({data:null,error:`原生端点 india/prashna/segment 调用失败：${failText(e)}`,pending:false});
      }
    })();

    const kp:any=(full as any)?.kp;
    const inputs=kpJudgeInputs(kp);
    if("reason" in inputs){
      setJudge({data:null,error:`未取数：${inputs.reason}。需勾选 KP 且 prashna/full 返回 kp 段。`,pending:false});
      setTiming({data:null,error:"未取数：应期打分需判词段的「事项宫组」与 kp 段的 Ruling Planets / 九曜宫位图。",pending:false});
      await segmentWork;
      return;
    }
    let judgeData:JudgeResult|null=null;
    try{
      const env=await invokeUniversalBackendRpc<any>("india/prashna/judge",{
        matter,primaryCslHouses:inputs.cslHouses,primaryHouse:inputs.primaryHouse});
      if(!alive()) return;
      const data=env?.Result;
      if(env?.ResultCode!==0||!data||typeof data.available!=="boolean"){
        setJudge({data:null,error:"取数失败：原生端点 india/prashna/judge 未返回可校验判词结构。",pending:false});
      }else{
        judgeData=data as JudgeResult;
        setJudge({data:judgeData,error:"",pending:false});
      }
    }catch(e){
      if(alive()) setJudge({data:null,error:`原生端点 india/prashna/judge 调用失败：${failText(e)}`,pending:false});
    }
    await fetchTiming(full,kp,judgeData,alive);
    await segmentWork;
  }

  async function fetchTiming(full:Unified,kp:any,judgeData:JudgeResult|null,alive:()=>boolean){
    if(!judgeData){
      setTiming({data:null,error:"未取数：应期打分需判词段的「事项宫组」（judge 段不可用）。",pending:false});
      return;
    }
    const questionTime=typeof full.questionTime==="string"?full.questionTime:"";
    if(!questionTime){
      setTiming({data:null,error:"未取数：缺冻结问事时刻（timing 端点需 questionTime）。",pending:false});
      return;
    }
    const moonNak=kp?.dashaPath?.moonNakshatra??(full as any)?.parashari?.moon?.nakshatra;
    const moonLon=moonLonOf(moonNak);
    if(moonLon===null){
      setTiming({data:null,error:"未取数：缺问时月亮位置（kp.dashaPath.moonNakshatra 或 parashari.moon 的月宿 index/progress）。",pending:false});
      return;
    }
    const housesByPlanet=kpHousesByPlanet(kp);
    const rp=Array.isArray(kp?.rulingPlanets?.set)
      ?kp.rulingPlanets.set.filter((x:unknown)=>typeof x==="string"):null;
    if(!housesByPlanet||!rp){
      setTiming({data:null,error:"未取数：缺 kp 段的 significators / rulingPlanets.set（应期打分输入）。",pending:false});
      return;
    }
    const matterHouses=Array.isArray(judgeData.houses)
      ?judgeData.houses.filter((h:unknown)=>Number.isInteger(h)):[];
    try{
      const env=await invokeUniversalBackendRpc<any>("india/prashna/timing",{
        questionTime,moonLon,yearDays:365.25,depth:5,topK:8,
        rulingPlanets:rp,matterHouses,housesByPlanet});
      if(!alive()) return;
      const data=env?.Result;
      if(env?.ResultCode!==0||!data||typeof data!=="object"){
        setTiming({data:null,error:"取数失败：原生端点 india/prashna/timing 未返回可校验应期结构。",pending:false});
        return;
      }
      setTiming({data:data as TimingResult,error:"",pending:false});
    }catch(e){
      if(alive()) setTiming({data:null,error:`原生端点 india/prashna/timing 调用失败：${failText(e)}`,pending:false});
    }
  }

  async function calculate(){
    setError("");setResult(null);
    const run=++fullSeq.current;
    seq.current+=1;
    setSegment({data:null,error:"",pending:false});
    setJudge({data:null,error:"",pending:false});
    setTiming({data:null,error:"",pending:false});
    if(!ready){setError("请冻结问时，选择至少一种流派，填写有效的主判宫，并为 KP 传入 1–249 问数。");return;}
    setLoading(true);
    try{
      const params:Record<string,unknown>={...baseParams(),
        prashnaTime:normalizedQuestionTime(time),
        prashnaNumber:Number(number),prashnaSchools:schools.join(","),
        prashnaMatter:matter,prashnaCuspMode:cuspMode,...(!includeNatal?{natal:null}:{})
      };
      if(primaryHouse.trim()) params.prashnaPrimaryHouse=Number(primaryHouse);
      else delete params.prashnaPrimaryHouse;
      const envelope=await invokeUniversalBackendRpc<Envelope>("india/prashna/full",params);
      if(run!==fullSeq.current) return;
      const data=envelope?.Result;
      if(envelope?.ResultCode!==0||!envelope.completePrashnaAvailable||
          !data||data.available!==true||!Array.isArray(data.schools)||
          data.schools.join(",")!==schools.join(",")||!data.questionTime||
          (schools.includes("kp")&&(!data.kp||typeof data.kp.available!=="boolean"))||
          (schools.includes("parashari")&&(!data.parashari||
            !data.parashari.lagna||!data.parashari.moon?.tithi))||
          (schools.includes("tajika")&&(!data.tajika||
            !data.tajika.lagnaLord||!data.tajika.karyaLord))){
        throw new Error("三流派原生问事响应缺少必要字段，拒绝构造模拟结果。");
      }
      setResult(data);
      void fetchSectors(data);
    }catch(e){if(run===fullSeq.current) setError(failText(e));}
    finally{if(run===fullSeq.current) setLoading(false);}
  }

  /** 年度卡：india/tajaka（Rust india_engine 年度 Tajaka 段，build_tajaka 规则移植）。 */
  async function fetchAnnual(){
    setAnnual({data:null,error:"",pending:true});
    try{
      const envelope=await invokeUniversalBackendRpc<any>("india/tajaka",{...baseParams()});
      const data=envelope?.Result;
      if(envelope?.ResultCode!==0||!data||typeof data!=="object"){
        setAnnual({data:null,error:"取数失败：原生端点 india/tajaka 未返回可校验年盘结构。",pending:false});
        return;
      }
      setAnnual({data:data as TajakaAnnual,error:"",pending:false});
    }catch(e){
      setAnnual({data:null,error:`取数失败：原生端点 india/tajaka 调用失败——${failText(e)}`,pending:false});
    }
  }

  const segmentRow=segment.data?.segment??null;
  const timingPath=timing.data?.path??null;
  const timingWindows=Array.isArray(timing.data?.timingWindows)?timing.data!.timingWindows!:[];
  const annualData=annual.data;

  return <section aria-label="统一 Prashna 三流派原生排盘"
    className="horosa-india-data-list" style={{padding:12,borderTop:"1px solid var(--border-gold)",display:"grid",gap:10}}>
    <h3 style={{fontSize:14,margin:0}}>Prashna · KP／Parāśarī／Tājika 联合问事</h3>
    <p style={{fontSize:11,margin:0}}>一次冻结问时，同时计算所选流派。KP 使用问数宫始，其余流派使用问时页面宫制与独立本命参照。</p>
    <label>冻结问事时刻
      <ShadcnInput unstyled aria-label="Prashna 冻结问事时刻" type="text" placeholder="YYYY-MM-DD HH:mm:ss"
        value={time} onChange={e=>{setTime(e.target.value);invalidateQuestion();}}/>
    </label>
    <fieldset aria-label="Prashna 流派选择">
      <legend>参与的问事流派</legend>
      {(["kp","parashari","tajika"] as School[]).map(s=><label key={s}>
        <Checkbox aria-label={labels[s]}
          checked={schools.includes(s)} onCheckedChange={checked =>toggle(s,checked)}/>
        {labels[s]}
      </label>)}
    </fieldset>
    {schools.includes("kp")&&<label>KP 问数（1–249）
      <ShadcnInput unstyled aria-label="Prashna KP 问数" type="number" min={1} max={249}
        value={number} onChange={e=>{setNumber(e.target.value);invalidateQuestion();}}/>
    </label>}
    <label>问事主题
      <ShadcnNativeSelect unstyled aria-label="Prashna 事项" value={matter}
        onChange={e=>{setMatter(e.target.value);invalidateQuestion();}}>
        <option value="general">通用</option><option value="marriage">婚姻</option>
        <option value="wealth">财富</option><option value="children">子女</option>
        <option value="career">事业</option><option value="illness">健康</option>
        <option value="travel">出行</option>
      </ShadcnNativeSelect>
    </label>
    <label>宫始定法
      <ShadcnNativeSelect unstyled aria-label="Prashna 宫始定法" value={cuspMode}
        onChange={e=>{setCuspMode(e.target.value);invalidateQuestion();}}>
        <option value="asc_driven_placidus">上升反解 Placidus（默认）</option>
        <option value="time_placidus">问时 Placidus（字面口径）</option>
      </ShadcnNativeSelect>
    </label>
    <label>主判宫（留空使用事项默认宫）
      <ShadcnInput unstyled aria-label="Prashna 主判宫" type="number" min={1} max={12}
        value={primaryHouse} onChange={e=>{setPrimaryHouse(e.target.value);invalidateQuestion();}}/>
    </label>
    {schools.includes("parashari")&&<label>
      <Checkbox aria-label="Prashna 使用真实本命盘"
        checked={includeNatal} onCheckedChange={checked =>{setIncludeNatal(checked);invalidateQuestion();}}/>
      使用真实出生时间计算本命月亮（Tara／Chandra Bala）
    </label>}
    <ShadcnButton unstyled type="button" disabled={!ready||loading}
      onClick={()=>{void calculate();}}>
      {loading?"原生三流派计算中…":"计算统一 Prashna"}
    </ShadcnButton>
    {error&&<ResultFeedback  error={<>{error}</>} />}
    {result&&<article aria-label="Prashna 三流派原生结果">
      <p>问事时刻：{result.questionTime} · 主题：{result.matter}</p>
      {schools.includes("kp")&&<section aria-label="Prashna KP 结果">
        <h4>KP · 问数宫始与应期</h4>
        {result.kp?.available?
          <><p>问数：{result.kp.number}；判事：{result.kp.judgement?.verdict||"未定"}</p>
          <p>候选应期：{result.kp.timingWindows?.length??0} 项</p></>:
          <p>KP 不可用：{result.kp?.reason||"问数未满足条件"}</p>}
      </section>}
      {schools.includes("parashari")&&<section aria-label="Prashna Parashari 结果">
        <h4>Parāśarī · 问时天象</h4>
        <p>上升：{result.parashari?.lagna?.signLabel||
          result.parashari?.lagna?.sign}；月宿：
          {result.parashari?.moon?.nakshatra?.name}；月相日：
          {result.parashari?.moon?.tithi?.name}</p>
        <p>本命 Tara：{result.parashari?.taraBala?.label||"无本命月亮／不可用"}；
          Chandra：{result.parashari?.chandraBala?.house??"不可用"} 宫</p>
      </section>}
      {schools.includes("tajika")&&<section aria-label="Prashna Tajika 结果">
        <h4>Tājika · 主星关系与 Saham</h4>
        <p>上升主星：{result.tajika?.lagnaLord}；事项主星：{result.tajika?.karyaLord}</p>
        <p>关系：{result.tajika?.ithasala?.type||
          result.tajika?.ithasala?.aspect||"未判定"}；
          Saham：{result.tajika?.saham?.key||"不可用"}</p>
      </section>}

      <section aria-label="Prashna 分段取用（原生 segment 端点）">
        <h4>分段取用 · india/prashna/segment</h4>
        {segment.pending&&<p>原生端点取数中…</p>}
        {segment.error&&<ResultFeedback  error={<>{segment.error}</>} />}
        {segment.data&&(segment.data.available===false?
          <ResultFeedback  status={<>分段不可用（available:false）：问数不在 249 分段表内，未取数，不猜分段。</>} />:
          <dl>
            <SharedKeyValueRow as="div" label={<>分段序号</>} value={<>{val(segmentRow?.index)}</>} />
            <SharedKeyValueRow as="div" label={<>星宿主（Star Lord）</>} value={<>{val(segmentRow?.starLord)}</>} />
            <SharedKeyValueRow as="div" label={<>子主星（Sub Lord）</>} value={<>{val(segmentRow?.subLord)}</>} />
            <SharedKeyValueRow as="div" label={<>月宿</>} value={<>{segmentRow?.nakName?`${val(segmentRow.nakName)}（第 ${val(segmentRow?.nakIndex)} 宿）`:"未取数"}</>} />
            <SharedKeyValueRow as="div" label={<>星座号</>} value={<>{val(segmentRow?.signNo)}</>} />
            <SharedKeyValueRow as="div" label={<>黄经区间</>} value={<>
              {typeof segmentRow?.startLon==="number"&&typeof segmentRow?.endLon==="number"
                ?`${segmentRow.startLon.toFixed(6)}° – ${segmentRow.endLon.toFixed(6)}°`
                :"未取数"}
            </>} />
            <SharedKeyValueRow as="div" label={<>段宽</>} value={<>{typeof segmentRow?.widthDeg==="number"?`${segmentRow.widthDeg.toFixed(6)}°`:"未取数"}</>} />
            <SharedKeyValueRow as="div" label={<>目标上升黄经（targetLon）</>} value={<>
              {typeof segment.data.targetLon==="number"?`${segment.data.targetLon.toFixed(6)}°`:"未取数"}
            </>} />
          </dl>)}
      </section>

      <section aria-label="Prashna 判词（原生 judge 端点）">
        <h4>判词 · india/prashna/judge</h4>
        {judge.pending&&<p>原生端点取数中…</p>}
        {judge.error&&<ResultFeedback  error={<>{judge.error}</>} />}
        {judge.data&&(judge.data.available===false?
          <ResultFeedback  status={<>判词不可用（available:false：{judge.data.reason||"unknown_matter"}）——该事项无对应宫组，未取数。</>} />:
          <>
            <p>事项：{val(judge.data.label||judge.data.matter)}；主判宫：{val(judge.data.primaryHouse)}；
              结论：{val(judge.data.verdict)}</p>
            <p>事项宫组：{Array.isArray(judge.data.houses)&&judge.data.houses.length?judge.data.houses.join(", "):"未取数"}；
              命中：{Array.isArray(judge.data.hit)&&judge.data.hit.length?judge.data.hit.join(", "):"未命中"}；
              阻碍命中：{Array.isArray(judge.data.negationHit)&&judge.data.negationHit.length?judge.data.negationHit.join(", "):"无"}</p>
            {judge.data.chain?.length?<ol>{judge.data.chain.map((step,i)=><li key={i}>{step}</li>)}</ol>:<p>判链：未取数</p>}
            {judge.data.cslSigTiers?<p>CSL 分层指示宫：{(["A","B","C","D"] as const).map(t=>
              `${t}=${Array.isArray(judge.data!.cslSigTiers![t])?(judge.data!.cslSigTiers![t] as number[]).join("/")||"—":"未取数"}`).join("；")}</p>:null}
          </>)}
      </section>

      <section aria-label="Prashna 应期（原生 timing 端点）">
        <h4>应期 · india/prashna/timing</h4>
        {timing.pending&&<p>原生端点取数中…</p>}
        {timing.error&&<ResultFeedback  error={<>{timing.error}</>} />}
        {timing.data&&(timingPath?.available===false?
          <ResultFeedback  status={<>应期路径不可用（available:false：{timingPath?.reason||"missing_moon_or_time"}）——未取数。</>} />:
          <>
            <p>起运曜：{val(timingPath?.seedLord)}；运年长度：{val(timingPath?.yearLengthDays)} 天；
              层数：{Array.isArray(timingPath?.levels)?timingPath!.levels!.length:"未取数"}</p>
            {timingWindows.length?(
              <SharedTable density="compact" aria-label="Prashna 应期候选窗口">
                <thead><tr><th>层</th><th>窗主</th><th>起</th><th>止</th><th>分数</th><th>依据</th></tr></thead>
                <tbody>{timingWindows.map((w,i)=><tr key={i}>
                  <td>{val(w.levelName??w.level)}</td>
                  <td>{val(w.lord)}</td>
                  <td>{val(w.start)}</td>
                  <td>{val(w.end)}</td>
                  <td>{typeof w.score==="number"?w.score.toFixed(2):"未取数"}</td>
                  <td>{Array.isArray(w.reasons)&&w.reasons.length?w.reasons.join("；"):"未取数"}</td>
                </tr>)}</tbody>
              </SharedTable>):
              <p>规则未返回应期候选（timingWindows 为空）。</p>}
            <p style={{fontSize:11}}>打分输入全部取自本页原生返回：Ruling Planets（kp 段）、事项宫组（judge 段）、
              九曜宫位图（kp 段 significators 还原）、问时月亮黄经（月宿 index+progress 反解）。</p>
          </>)}
      </section>
    </article>}

    <section aria-label="Tajaka 年度卡（原生 india/tajaka）">
      <h4 style={{fontSize:13,margin:0}}>年度卡 · Tājika 年盘（india/tajaka）</h4>
      <p style={{fontSize:11,margin:0}}>
        输入为本命参数（date/time/zone/lat/lon/indiaAyanamsa）；年型 varsha／tithi 由端点按规则自定。
      </p>
      <ShadcnButton unstyled type="button" aria-label="计算年度 Tajaka 年盘"
        disabled={annual.pending} onClick={()=>{void fetchAnnual();}}>
        {annual.pending?"原生年盘计算中…":"计算年度 Tajaka 年盘"}
      </ShadcnButton>
      {annual.error&&<ResultFeedback  error={<>{annual.error}</>} />}
      {annualData&&(annualData.available===false?
        <ResultFeedback  status={<>年盘不可用（available:false）——未取数。</>} />:
        <dl aria-label="Tajaka 年度卡结果">
          <SharedKeyValueRow as="div" label={<>年主（yearLord）</>} value={<>{val(annualData.yearLord)}</>} />
          <SharedKeyValueRow as="div" label={<>年盘上升（annualLagnaSign）</>} value={<>{val(annualData.annualLagnaSign)}</>} />
          <SharedKeyValueRow as="div" label={<>Muntha</>} value={<>
            {annualData.muntha
              ?`${val(annualData.muntha.sign)} · 主 ${val(annualData.muntha.lord)} · 距本命上升第 ${val(annualData.muntha.houseFromNatalLagna)} 宫`
              :"未取数"}
          </>} />
          <SharedKeyValueRow as="div" label={<>年龄 / 昼生</>} value={<>{val(annualData.ageCompleted)} / {val(annualData.dayBirth)}</>} />
          <SharedKeyValueRow as="div" label={<>年型 / 年序</>} value={<>{val(annualData.annualType)} / {val(annualData.tajakaYear)}</>} />
          {annualData.anniversaryAdjusted?<SharedKeyValueRow as="div" label={<>周年近似</>} value={<>{val(annualData.anniversaryAdjusted)}</>} />:null}
          {annualData.praveshMoment?<SharedKeyValueRow as="div" label={<>入年时刻</>} value={<>{val(annualData.praveshMoment)}</>} />:null}
          <SharedKeyValueRow as="div" label={<>Harsha / 五格 Bala</>} value={<>{val(annualData.harshaBala)} / {val(annualData.panchaVargeeyaBala)}</>} />
          <SharedKeyValueRow as="div" label={<>Saham</>} value={<>
            {annualData.sahams&&typeof annualData.sahams==="object"
              ?`已返回 ${Object.keys(annualData.sahams).length} 项（SAHAM 公式列）`:"未取数"}
          </>} />
          <SharedKeyValueRow as="div" label={<>Yoga / Dasa / 相位段</>} value={<>
            {annualData.yogas&&typeof annualData.yogas==="object"
              ?`格局 ${Object.keys(annualData.yogas).length} 段`:"未取数"}；
            {Array.isArray(annualData.dasas)?`Dasa ${annualData.dasas.length} 条`:"Dasa 未取数"}；
            {annualData.aspects&&typeof annualData.aspects==="object"?"相位段已返回":"相位未取数"}
          </>} />
          <SharedKeyValueRow as="div" label={<>宿距三旗基宿</>} value={<>
            {annualData.tripatakiNak?.available?val(annualData.tripatakiNak.baseNak):"未取数"}
          </>} />
        </dl>)}
    </section>
  </section>;
}
