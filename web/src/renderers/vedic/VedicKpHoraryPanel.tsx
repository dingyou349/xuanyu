import { ResultFeedback } from "@/components/ui/feedback";
import { Table as SharedTable } from "@/components/ui/table";
import { KeyValueRow as SharedKeyValueRow } from "@/components/shared/KeyValueRow";
import { Input as ShadcnInput } from "@/components/ui/input";
import { NativeSelect as ShadcnNativeSelect } from "@/components/ui/native-select";
import { Button as ShadcnButton } from "@/components/ui/button";
import React, {useEffect, useState} from "react";
import {invokeUniversalBackendRpc} from "../../platform/tauriBridge";
import {normalizedQuestionTime,prashnaLocationParams,questionTimeInput} from './vedicQuestionTime';

type Significance={A:number[];B:number[];C:number[];D:number[];ranked:number[]};
type KpJudgement={available:boolean;matter?:string;label?:string;verdict?:string;
  primaryHouse?:number;chain?:string[];hit?:number[];
  cslSigTiers?:Pick<Significance,"A"|"B"|"C"|"D">};
type DashaPeriod={lord:string;start:string;end:string;startIso:string;endIso:string;active?:boolean};
type DashaLevel={level:number;levelName:string;periods:DashaPeriod[]};
type HoraryDashaPath={available:boolean;seedLord:string;yearLengthDays:number;
  moonNakshatra:Record<string,unknown>;levels:DashaLevel[]};
type TimingWindow={level:number;levelName:string;lord:string;
  start:string;end:string;active:boolean;score:number;reasons:string[]};
type NativeCuspResult={
  available:boolean;reason?:string;number?:number;targetLon?:number;
  kpFrame?:{indiaAyanamsa:string;indiaHsys:number};
  cuspMode?:string;cuspAscMismatchDeg?:number|null;cusps?:number[];
  notes?:string[];ownHousesBasis?:string;
  segment?:{subLord:string;starLord:string};
  cuspalSubLords?:Array<{house:number;cuspLon:number;nakIndex:number;starLord:string;subLord:string}>;
  invariantCslMatchesSegment?:boolean|null;
  significators?:Record<string,Significance>;
  nodeProxy?:Record<string,{basis:string|null;houses:number[]}>;
  judgement?:KpJudgement;
  vara?:{civil:string;sunrise:string;basisUsed:string;note:string}|null;
  rulingPlanets?:{lagnaSignLord:string;lagnaNakLord:string;
    moonSignLord:string;moonNakLord:string;weekdayLord:string;
    lagnaSubLord:string;moonSubLord:string;set:string[];components7:string[]}|null;
  dashaPath?:HoraryDashaPath;timingWindows?:TimingWindow[];
};
type Envelope={ResultCode:number;Result:NativeCuspResult;completePrashnaAvailable:false};

const KP_CUSP_MODE_LABELS: Record<string, string> = {
  asc_driven_placidus: "按问数反解上升 · 普拉西度斯分宫",
  time_placidus: "按问时直接 · 普拉西度斯分宫",
};

function formatKpCuspMode(mode?: string): string {
  if (!mode) return "普拉西度斯分宫";
  return KP_CUSP_MODE_LABELS[mode] ?? mode;
}

export function VedicKpHoraryPanel({fields, chartParams}:{
  fields:Record<string,unknown>;chartParams?:Record<string,unknown>
}) {
  const [questionTime,setQuestionTime]=useState(
    questionTimeInput(chartParams?.prashnaTime));
  const [questionNumber,setQuestionNumber]=useState(String(chartParams?.prashnaNumber??"127"));
  const [cuspMode,setCuspMode]=useState(
    String(chartParams?.prashnaCuspMode||"asc_driven_placidus"));
  const [matter,setMatter]=useState(String(chartParams?.prashnaMatter||"general"));
  const [primaryHouse,setPrimaryHouse]=useState(String(chartParams?.prashnaPrimaryHouse??""));
  const [yearDays,setYearDays]=useState(String(chartParams?.dashaYearLength??"365.25"));
  const [result,setResult]=useState<NativeCuspResult|null>(null);
  const [error,setError]=useState("");
  const [loading,setLoading]=useState(false);
  useEffect(()=>{
    setResult(null);
    setError("");
  },[fields.indiaAyanamsa,fields.longitude,fields.latitude,chartParams?.zone]);
  const number=Number(questionNumber);
  const ready=!!normalizedQuestionTime(questionTime) &&
    Number.isInteger(number)&&number>=1&&number<=249;
  async function calculate(){
    setError("");setResult(null);
    if(!ready){setError("请输入已锁定的有效问卦时刻和 1–249 问数。");return;}
    setLoading(true);
    try{
      const prashnaTime=normalizedQuestionTime(questionTime);
      const p={...prashnaLocationParams(fields,chartParams),
        prashnaTime,prashnaNumber:number,prashnaCuspMode:cuspMode,
        prashnaMatter:matter,dashaYearLength:Number(yearDays),
        prashnaPrimaryHouse:primaryHouse===""?null:Number(primaryHouse)};
      const response=await invokeUniversalBackendRpc<Envelope>("india/prashna/kp-cusps",p);
      const data=response?.Result;
      if(response?.ResultCode!==0||response.completePrashnaAvailable!==false||
        !data||typeof data.available!=="boolean"){
        throw new Error("KP 问事宫始计算结果不完整，请稍后重试。");
      }
      if(data.available&&(!Array.isArray(data.cusps)||data.cusps.length!==12||
        data.cusps.some(x=>!Number.isFinite(x)||x<0||x>=360)||
        typeof data.cuspMode!=="string"||!Number.isFinite(data.targetLon)||
        !Array.isArray(data.cuspalSubLords)||data.cuspalSubLords.length!==12||
        data.cuspalSubLords.some((row,i)=>row.house!==i+1||
          !Number.isFinite(row.cuspLon)||!row.starLord||!row.subLord)||
        !data.significators||Object.keys(data.significators).length!==9||
        Object.values(data.significators).some(p=>!Array.isArray(p.ranked)||
          !["A","B","C","D"].every(k=>Array.isArray(p[k as keyof Significance])))||
        !data.nodeProxy||!data.judgement||!Array.isArray(data.judgement.chain)||
        !data.vara||!data.rulingPlanets||!Array.isArray(data.rulingPlanets.set)||
        data.rulingPlanets.components7?.length!==7||
        !data.vara.civil||!data.vara.sunrise||data.vara.basisUsed!=="sunrise"||
        !data.dashaPath||data.dashaPath.available!==true||
        !Array.isArray(data.dashaPath.levels)||data.dashaPath.levels.length<1||
        data.dashaPath.levels.length>5||data.dashaPath.levels.some((lv,i)=>
          lv.level!==i+1||!Array.isArray(lv.periods)||lv.periods.length!==9||
          lv.periods.some(p=>!p.lord||!p.startIso||!p.endIso))||
        !Array.isArray(data.timingWindows)||data.timingWindows.length>8||
        data.timingWindows.some(w=>!Number.isFinite(w.score)||!w.lord||
          !w.start||!w.end||!Array.isArray(w.reasons)))){
        throw new Error("宫位数据异常，请重新排盘。");
      }
      setResult(data);
    }catch(e){setError(e instanceof Error?e.message:String(e));}
    finally{setLoading(false);}
  }
  return <section className="xuanyu-india-data-list vedic-horary-panel" aria-label="KP 问数宫始计算">
    <h3 className="vedic-horary-title">KP 问事 · 问数上升与分宫</h3>
    <p className="vedic-horary-lead">
      输入锁定问卦时刻与 1–249 问数，反解上升并计算十二普拉西度斯宫始。本区仅呈现问卦盘宫位推演基础，须结合全盘综合研判。
    </p>
    <label className="vedic-horary-field">锁定问卦时刻（当地）
      <ShadcnInput aria-label="KP 冻结问事时刻" type="text" placeholder="YYYY-MM-DD HH:mm:ss"
        value={questionTime} onChange={e=>{setQuestionTime(e.target.value);setResult(null);}}/>
    </label>
    <label className="vedic-horary-field">问数 1–249
      <ShadcnInput aria-label="KP 问数" type="number" min={1} max={249}
        value={questionNumber} onChange={e=>{setQuestionNumber(e.target.value);setResult(null);}}/>
    </label>
    <label className="vedic-horary-field">分宫方式
      <ShadcnNativeSelect aria-label="KP 问事分宫方式" value={cuspMode}
        onChange={e=>{setCuspMode(e.target.value);setResult(null);}}>
        <option value="asc_driven_placidus">按问数反解上升 · 普拉西度斯分宫</option>
        <option value="time_placidus">按问时直接 · 普拉西度斯分宫</option>
      </ShadcnNativeSelect>
    </label>
    <label className="vedic-horary-field">问事主题
      <ShadcnNativeSelect aria-label="KP 问事主题" value={matter}
        onChange={e=>{setMatter(e.target.value);setResult(null);}}>
        <option value="general">通用（不裁决）</option>
        <option value="marriage">婚姻</option><option value="wealth">财务</option>
        <option value="children">子女</option><option value="career">事业</option>
        <option value="illness">疾病</option><option value="travel">外出</option>
      </ShadcnNativeSelect>
    </label>
    <label className="vedic-horary-field">主判宫（留空使用各事项默认宫）
      <ShadcnInput aria-label="KP 主判宫" type="number" min={1} max={12}
        value={primaryHouse} onChange={e=>{setPrimaryHouse(e.target.value);setResult(null);}}/>
    </label>
    <label className="vedic-horary-field">Vimshottari 运年长度（日）
      <ShadcnNativeSelect aria-label="KP 运年长度" value={yearDays}
        onChange={e=>{setYearDays(e.target.value);setResult(null);}}>
        <option value="365.25">365.25（默认）</option>
        <option value="365.2425">365.2425</option>
        <option value="360">360</option>
        <option value="365.2422">365.2422</option>
        <option value="365.2563">365.2563</option>
      </ShadcnNativeSelect>
    </label>
    <ShadcnButton variant="default" size="sm" type="button" disabled={loading||!ready} onClick={()=>{void calculate();}}>
      {loading?"正在计算…":"计算 KP 十二宫始"}
    </ShadcnButton>
    {error&&<ResultFeedback error={<>{error}</>} />}
    {result&&!result.available&&<ResultFeedback status={<>问事宫始不可用：{result.reason||"不支持此问数"}</>} />}
    {result?.available&&<div className="vedic-horary-result" aria-label="KP 十二宫始">
      <p>问数 {result.number} · 目标上升 {Number(result.targetLon).toFixed(6)}° ·{" "}
        {formatKpCuspMode(result.cuspMode)} {result.cuspAscMismatchDeg!=null?
         `· 上升误差 ${result.cuspAscMismatchDeg}°`:""}
      </p>
      <ol className="vedic-horary-cusp-grid">
        {result.cusps?.map((lon,i)=><li key={i}>第 {i+1} 宫：{lon.toFixed(6)}°</li>)}
      </ol>
      <h4 className="vedic-horary-subtitle">十二宫宿主与子主星（CSL · 高精度宫始）</h4>
      <SharedTable density="compact" aria-label="KP 问事十二宫 CSL"><thead><tr><th>宫位</th><th>精确宫始</th><th>宿主星</th><th>子主星</th></tr></thead>
        <tbody>{result.cuspalSubLords?.map(row=><tr key={row.house}>
          <td>{row.house}</td><td>{row.cuspLon.toFixed(8)}°</td>
          <td>{row.starLord}</td><td>{row.subLord}</td>
        </tr>)}</tbody>
      </SharedTable>
      {result.invariantCslMatchesSegment!==null&&result.invariantCslMatchesSegment!==undefined&&
        <p>问数子主星与第一宫 CSL：{result.invariantCslMatchesSegment?"一致":"不一致"}</p>}
      <h4 className="vedic-horary-subtitle">九曜征象星 · A/B/C/D 分层</h4>
      <SharedTable density="compact" aria-label="KP 九曜 Significator">
        <thead><tr><th>行星</th><th>A 宿主</th><th>B 落宫</th><th>C 宫主</th><th>D 间接</th></tr></thead>
        <tbody>{Object.entries(result.significators||{}).map(([name,sig])=><tr key={name}>
          <td>{name}</td><td>{sig.A.join(", ")||"—"}</td>
          <td>{sig.B.join(", ")||"—"}</td><td>{sig.C.join(", ")||"—"}</td>
          <td>{sig.D.join(", ")||"—"}</td>
        </tr>)}</tbody>
      </SharedTable>
      <p>交点代理宫位：{Object.entries(result.nodeProxy||{}).map(([name,proxy])=>
        `${name} (${proxy.basis||"无"})：${proxy.houses.join(", ")||"—"}`).join("；")}</p>
      <article aria-label="KP CSL 问事裁决">
        <h4 className="vedic-horary-subtitle">子主星（CSL）问事推演 · {result.judgement?.label||matter}</h4>
        <p>结果：{result.judgement?.verdict||result.judgement?.matter||"未定"}；
           主判宫：{result.judgement?.primaryHouse||"—"}</p>
        <ol>{result.judgement?.chain?.map((step,i)=><li key={i}>{step}</li>)}</ol>
      </article>
      <section aria-label="KP 日出星期主星与七项 Ruling Planets">
        <h4 className="vedic-horary-subtitle">问卦时刻主宰星（RP）· 日出日界</h4>
        <p>民用日曜日：{result.vara?.civil}；最近日出曜日：{result.vara?.sunrise}
          （采用：{result.vara?.basisUsed}）</p>
        <p className="vedic-horary-note">{result.vara?.note}</p>
        <dl>{result.rulingPlanets?.components7.map(component=><SharedKeyValueRow as="div" key={component} label={<>{component}</>} value={<>{result.rulingPlanets?.[component as keyof NonNullable<NativeCuspResult["rulingPlanets"]>] as string}</>} />)}</dl>
        <p>主宰星去重组合：{result.rulingPlanets?.set.join("、")}</p>
      </section>
      <section aria-label="KP 问事五层 Vimshottari 运期">
        <h4 className="vedic-horary-subtitle">Vimshottari · 当前问卦时刻五层运期</h4>
        <p>起运曜：{result.dashaPath?.seedLord} · 运年：
          {result.dashaPath?.yearLengthDays} 天</p>
        {result.dashaPath?.levels.map(lv=><details key={lv.level} open={lv.level<=2}>
          <summary>{lv.levelName}（第 {lv.level} 层） ·
            {lv.periods.find(p=>p.active)?.lord||"未落入任何窗口"} ·
            {lv.periods.find(p=>p.active)?.start||"—"} –
            {lv.periods.find(p=>p.active)?.end||"—"}</summary>
          <ol>{lv.periods.map((period,i)=><li key={i}>
            {period.active?"● ":""}{period.lord}：
            {period.start} — {period.end}
          </li>)}</ol>
        </details>)}
      </section>
      <section aria-label="KP 问事应期候选窗口">
        <h4 className="vedic-horary-subtitle">应期窗口 · 八个高分候选</h4>
        <p className="vedic-horary-note">主宰星命中 +2，事项宫命中每宫 +1，深度每级 +0.1。
          排名表示规则匹配程度，不代表事件必然发生。</p>
        <ol>{result.timingWindows?.map((window,i)=><li key={i}>
          <strong>{window.levelName} · {window.lord} · {window.score.toFixed(2)} 分
            {window.active?"（问时正在运行）":""}</strong>
          <div>{window.start} — {window.end}</div>
          <div>{window.reasons.join("；")||"层级评分"}</div>
        </li>)}</ol>
        {result.timingWindows?.length===0&&<p>规则未返回应期候选。</p>}
      </section>
      <p className="vedic-horary-note">岁差口径优先沿用当前排盘设置，未指定时默认采用 KP 岁差；此处严格按实际计算结果展示。</p>
    </div>}
  </section>;
}
