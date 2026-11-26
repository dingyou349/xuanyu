import { ResultFeedback } from "@/components/shared/ResultFeedback";
import { KeyValueRow as SharedKeyValueRow } from "@/components/shared/KeyValueRow";
import { Checkbox } from "@/components/ui/checkbox";
import { Input as ShadcnInput } from "@/components/ui/input";
import { Button as ShadcnButton } from "@/components/ui/button";
import React, {useEffect,useState} from "react";
import {invokeUniversalBackendRpc} from "../../platform/tauriBridge";
import {normalizedQuestionTime,questionTimeInput} from './vedicQuestionTime';

type SignEntry={sign:string|null;signLabel?:string|null;label?:string};
type Parashari={
  available:boolean;reason?:string;frame?:string;
  lagna?:{sign:string;signLabel:string;lon:number};
  moon?:{
    nakshatra?:{name:string;label:string;lord:string;pada:number;index:number};
    tithi?:{name:string;index:number;paksha:string;progress:number};
    paksha?:string|null;
  };
  yogas?:Array<{key:string;name:string}>;
  arudha?:{lagnaSign:string;houseArudhas:Array<{house:number;label:string;sign:string}>}|null;
  supplementaryLagnas?:Record<string,unknown>|null;
  taraBala?:{count:number;taraNumber:number;name:string;label:string;quality:string}|null;
  chandraBala?:{house:number;good:boolean}|null;
};
type Envelope={ResultCode:number;Result:Parashari;completePrashnaAvailable:false};
const named=["chandraLagna","paakaLagna","karakamsa","swamsa","induLagna","varnadaLagna"];

export function VedicParashariHoraryPanel({fields,chartParams}:{
  fields:Record<string,unknown>;chartParams?:Record<string,unknown>
}){
  const [questionTime,setQuestionTime]=useState(
    questionTimeInput(chartParams?.prashnaTime));
  const [withNatalMoon,setWithNatalMoon]=useState(true);
  const [result,setResult]=useState<Parashari|null>(null);
  const [error,setError]=useState("");
  const [loading,setLoading]=useState(false);
  useEffect(()=>{
    setResult(null);setError("");
  },[fields.indiaAyanamsa,fields.hsys,fields.latitude,fields.longitude,
    fields.date,fields.time,chartParams?.zone]);
  const valid=!!normalizedQuestionTime(questionTime);
  async function calculate(){
    setError("");setResult(null);
    if(!valid){setError("请输入有效的冻结问事当地时刻。");return;}
    setLoading(true);
    try{
      const params={...chartParams,...fields,
        lat:fields.latitude??chartParams?.lat??chartParams?.latitude,
        lon:fields.longitude??chartParams?.lon??chartParams?.longitude,
        zone:chartParams?.zone??fields.zone??"+08:00",
        indiaHsys:chartParams?.indiaHsys??fields.hsys??0,
        prashnaTime:normalizedQuestionTime(questionTime),
        withNatalMoon};
      const envelope=await invokeUniversalBackendRpc<Envelope>(
        "india/prashna/parashari-page",params);
      const data=envelope?.Result;
      if(envelope?.ResultCode!==0||envelope.completePrashnaAvailable!==false||
         !data||typeof data.available!=="boolean"){
        throw new Error("原生 Parashari 问事响应结构不完整。");
      }
      if(data.available&&(data.frame!=="page"||
          !data.lagna||!Number.isFinite(data.lagna.lon)||!data.lagna.sign||
          !data.moon?.nakshatra?.name||!data.moon?.tithi?.name||
          !Array.isArray(data.yogas)||
          !data.arudha||!Array.isArray(data.arudha.houseArudhas)||
          data.arudha.houseArudhas.length!==12||
          !data.supplementaryLagnas||
          !Object.prototype.hasOwnProperty.call(data,"taraBala")||
          !Object.prototype.hasOwnProperty.call(data,"chandraBala")||
          (data.taraBala!=null&&(!data.taraBala.label||!data.taraBala.quality))||
          (data.chandraBala!=null&&!Number.isInteger(data.chandraBala.house)))){
        throw new Error("原生 Parashari 关键字段缺失，拒绝展示不完整结果。");
      }
      setResult(data);
    }catch(e){setError(e instanceof Error?e.message:String(e));}
    finally{setLoading(false);}
  }
  const supplemental=result?.supplementaryLagnas;
  return <section className="horosa-india-data-list" aria-label="Parashari 问事原生服务"
    style={{padding:12,borderTop:"1px solid var(--border-gold)",display:"grid",gap:9}}>
    <h3 style={{fontSize:13,margin:0}}>Parāśarī 问事 · 问时天象与本命关联</h3>
    <p style={{fontSize:11,margin:0}}>
      问事时刻独立排盘；本命 Tara／Chandra Bala 使用实际出生月亮，不用问时月亮替代。
    </p>
    <label>冻结问事当地时刻
      <ShadcnInput unstyled type="text" placeholder="YYYY-MM-DD HH:mm:ss" aria-label="Parashari 问事时刻"
        value={questionTime} onChange={e=>{setQuestionTime(e.target.value);setResult(null);}}/>
    </label>
    <label>
      <Checkbox aria-label="Parashari 包含本命月亮"
        checked={withNatalMoon} onCheckedChange={checked =>{setWithNatalMoon(checked);setResult(null);}}/>
      根据生日实算本命月亮，计算 Tara／Chandra Bala
    </label>
    <ShadcnButton unstyled type="button" disabled={!valid||loading} onClick={()=>{void calculate();}}>
      {loading?"原生计算中…":"计算 Parashari 问事"}
    </ShadcnButton>
    {error&&<ResultFeedback  error={<>{error}</>} />}
    {result&&!result.available&&<ResultFeedback  status={<>排盘不可用：{result.reason||"无原因"}</>} />}
    {result?.available&&<article aria-label="Parashari 原生问事分析">
      <h4 style={{fontSize:12}}>问时 Lagna · 月宿与 Tithi</h4>
      <p>上升：{result.lagna?.signLabel}（{result.lagna?.sign}）
        {result.lagna?.lon?.toFixed(6)}°</p>
      <p>月宿：{result.moon?.nakshatra?.name}（{result.moon?.nakshatra?.label}）；
        主曜 {result.moon?.nakshatra?.lord}，第 {result.moon?.nakshatra?.pada} 足</p>
      <p>月相日：{result.moon?.tithi?.name} · {result.moon?.tithi?.paksha}</p>
      <h4 style={{fontSize:12}}>Arudha · 十二宫映点</h4>
      <ol>{result.arudha?.houseArudhas.map((h,i)=><li key={i}>
        {h.label}（第 {h.house} 宫）：{h.sign}
      </li>)}</ol>
      <h4 style={{fontSize:12}}>特殊 Lagna</h4>
      <dl>{named.map(key=>{
        const entry=(supplemental?.[key]||null) as SignEntry|null;
        return <SharedKeyValueRow as="div" key={key} label={<>{key}</>} value={<>{entry?.signLabel||entry?.sign||"不可用"}</>} />;
      })}</dl>
      <h4 style={{fontSize:12}}>本命月亮参照 · Tara／Chandra Bala</h4>
      {result.taraBala&&result.chandraBala?<p>
        Tara：{result.taraBala.name}（{result.taraBala.label}），
        {result.taraBala.quality}；Chandra：第 {result.chandraBala.house} 宫，
        {result.chandraBala.good?"有利":"非有利宫"}
      </p>:<p>本命月亮未提供或无法计算，Tara／Chandra Bala 为空。</p>}
      <h4 style={{fontSize:12}}>有效 Yoga（最多 12 项）</h4>
      {result.yogas?.length?<ul>{result.yogas.map((y,i)=><li key={i}>{y.name}（{y.key}）</li>)}</ul>
        :<p>本次无已触发 Yoga。</p>}
    </article>}
  </section>;
}
