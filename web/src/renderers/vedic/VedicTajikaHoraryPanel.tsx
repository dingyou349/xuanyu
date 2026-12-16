import { ResultFeedback } from "@/components/ui/feedback";
import { Input as ShadcnInput } from "@/components/ui/input";
import { NativeSelect as ShadcnNativeSelect } from "@/components/ui/native-select";
import { Button as ShadcnButton } from "@/components/ui/button";
import React, {useEffect, useState} from "react";
import {invokeUniversalBackendRpc} from "../../platform/tauriBridge";
import {normalizedQuestionTime,prashnaLocationParams,questionTimeInput} from './vedicQuestionTime';

type TajikaResult={
  available:boolean;reason?:string;frame?:string;
  lagnaLord?:string;karyaLord?:string;primaryHouse?:number;
  note?:string;selfLordNote?:string;
  ithasala?:null|{
    aspect:string;nature:string;withinOrb:boolean;applying:boolean;
    type:string|null;advDiff:number;faster:string;slower:string
  };
  higherYogas?:null|Array<Record<string,unknown>>;
  saham?:null|{key:string;label:string;lon:number|null;sign?:string;signLon?:number};
};
type Envelope={ResultCode:number;Result:TajikaResult;completePrashnaAvailable:false};
export function VedicTajikaHoraryPanel({fields,chartParams}:{
  fields:Record<string,unknown>;chartParams?:Record<string,unknown>
}){
  const [questionTime,setQuestionTime]=useState(
    questionTimeInput(chartParams?.prashnaTime));
  const [matter,setMatter]=useState(String(chartParams?.prashnaMatter||"general"));
  const [house,setHouse]=useState(String(chartParams?.prashnaPrimaryHouse??""));
  const [result,setResult]=useState<TajikaResult|null>(null);
  const [error,setError]=useState("");
  const [loading,setLoading]=useState(false);
  useEffect(()=>{
    setResult(null);setError("");
  },[fields.indiaAyanamsa,fields.longitude,fields.latitude,fields.indiaHsys,chartParams?.zone]);
  const valid=!!normalizedQuestionTime(questionTime)
    &&(house===""||(Number.isInteger(Number(house))&&Number(house)>=1&&Number(house)<=12));
  async function calculate(){
    setError("");setResult(null);
    if(!valid){setError("须输入有效锁定问卦时刻与 1–12 主判宫。");return;}
    setLoading(true);
    try{
      const p={...prashnaLocationParams(fields,chartParams),
        prashnaTime:normalizedQuestionTime(questionTime),
        prashnaMatter:matter,
        prashnaPrimaryHouse:house===""?null:Number(house)};
      const response=await invokeUniversalBackendRpc<Envelope>("india/prashna/tajika-page",p);
      const d=response?.Result;
      if(response?.ResultCode!==0||response.completePrashnaAvailable!==false||
        !d||typeof d.available!=="boolean"){
        throw new Error("Tajika 问事计算结果不完整，请稍后重试。");
      }
      if(d.available&&(d.frame!=="page"||!d.lagnaLord||!d.karyaLord||
        !Number.isInteger(d.primaryHouse)||!d.note||!d.saham||!d.saham.key||
        (d.saham.lon!==null&&!Number.isFinite(d.saham.lon))||
        (d.ithasala!==null&&(!d.ithasala||
          !d.ithasala.aspect||!Number.isFinite(d.ithasala.advDiff))))){
        throw new Error("Tajika 问事关键字段缺失，请重试。");
      }
      setResult(d);
    }catch(e){setError(e instanceof Error?e.message:String(e));}
    finally{setLoading(false);}
  }
  return <section className="xuanyu-india-data-list vedic-horary-panel" aria-label="Tajika 问事">
    <h3 className="vedic-horary-title">Tājika 问事 · 问时上升／Ithasala／Saham</h3>
    <p className="vedic-horary-lead">
      使用问事时刻的页面宫位与七曜，不使用 KP 问数反解上升；不包含罗计。
    </p>
    <label className="vedic-horary-field">锁定问卦时刻（当地）
      <ShadcnInput aria-label="Tajika 问事时刻" type="text" placeholder="YYYY-MM-DD HH:mm:ss" value={questionTime}
        onChange={e=>{setQuestionTime(e.target.value);setResult(null);}}/>
    </label>
    <label className="vedic-horary-field">问事事项
      <ShadcnNativeSelect aria-label="Tajika 问事事项" value={matter}
        onChange={e=>{setMatter(e.target.value);setResult(null);}}>
        <option value="general">通用</option><option value="marriage">婚姻</option>
        <option value="wealth">财务</option><option value="children">子女</option>
        <option value="career">事业</option><option value="illness">疾病</option>
        <option value="travel">外出</option>
      </ShadcnNativeSelect>
    </label>
    <label className="vedic-horary-field">事项主判宫（可留空）
      <ShadcnInput aria-label="Tajika 主判宫" type="number" min={1} max={12} value={house}
        onChange={e=>{setHouse(e.target.value);setResult(null);}}/>
    </label>
    <ShadcnButton variant="default" size="sm" type="button" disabled={!valid||loading} onClick={()=>{void calculate();}}>
      {loading?"正在计算…":"计算 Tajika 问事"}
    </ShadcnButton>
    {error&&<ResultFeedback error={<>{error}</>} />}
    {result&&!result.available&&<ResultFeedback status={<>问事不可用：{result.reason||"缺少上升"}</>} />}
    {result?.available&&<article className="vedic-horary-result" aria-label="Tajika 问事分析">
      <p>上升主星：<strong>{result.lagnaLord}</strong>；事项主星：
        <strong>{result.karyaLord}</strong>；主判宫：第 {result.primaryHouse} 宫</p>
      <h4 className="vedic-horary-subtitle">Ithasala／Eesarpha 关系</h4>
      {result.selfLordNote&&<p>{result.selfLordNote}</p>}
      {result.ithasala?<dl>
        <dt>相位</dt><dd>{result.ithasala.aspect} ({result.ithasala.nature})</dd>
        <dt>关系</dt><dd>{result.ithasala.type||"无命中形态"}；趋近：
          {result.ithasala.applying?"是":"否"}；容许度内：
          {result.ithasala.withinOrb?"是":"否"}</dd>
        <dt>速度与角距</dt><dd>{result.ithasala.faster} →
          {result.ithasala.slower} · {result.ithasala.advDiff.toFixed(4)}°</dd>
      </dl>:!result.selfLordNote&&<p>未判定 Ithasala 关系。</p>}
      <h4 className="vedic-horary-subtitle">事项 Saham 点</h4>
      <p>{result.saham?.label}（{result.saham?.key}）：
        {result.saham?.lon==null?"无可算位置":result.saham.lon.toFixed(8)+"°"}
        {result.saham?.sign?" · "+result.saham.sign:""}</p>
      <h4 className="vedic-horary-subtitle">传光 · 集光 · 月助</h4>
      {Array.isArray(result.higherYogas)
        ? result.higherYogas.length
          ? <ul>{result.higherYogas.map((yoga,index)=><li key={index}>
              {String(yoga.label??yoga.type)}：{String(yoga.a)} / {String(yoga.b)}，
              居间曜 {String(yoga.via)}{yoga.moonWith?` · 月亮与 ${String(yoga.moonWith)} 相联`:''}
            </li>)}</ul>
          : <p>本次两位事项主星未命中传光、集光或月助。</p>
        : <p>本次未取得高阶瑜伽结果。</p>}
      <p className="vedic-horary-note">{result.note}。</p>
    </article>}
  </section>;
}
