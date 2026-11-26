import { Input as ShadcnInput } from "@/components/ui/input";
import { Button as ShadcnButton } from "@/components/ui/button";
import {useEffect, useState} from "react";
import {invokeChartRpc} from "../../platform/tauriBridge";

type AnnualVerse = {numShun:number;numNi:number;textShun:string;textNi:string};
type AnnualRow = {age:number;year:number;ganzhi:string;taisuiBranch:string;
  dayunBranch:string;dayunRange:string;numShun:number;numNi:number;verses:AnnualVerse};
type Annual = {element:string;partName:string;qiyunAge:number;dayunRule:string;
  rows:AnnualRow[];dayun:unknown[];qiyunDetail:unknown};
type Envelope = {ResultCode:number;Result:Annual};
const ageOK=(x:string)=>/^\d{1,3}$/.test(x)&&Number(x)>=1&&Number(x)<=120;

export function CanpingAnnualNativePanel({request}:{request:Record<string,unknown>}) {
  const [first,setFirst]=useState("1");
  const [last,setLast]=useState("120");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [annual,setAnnual]=useState<Annual|null>(null);
  const [selected,setSelected]=useState<number|null>(null);
  const date=typeof request.date==="string"?request.date:"";
  const birthYear=typeof request.birthYear==="number"?request.birthYear:
    /^\d{4}-\d{2}-\d{2}$/.test(date)?Number(date.slice(0,4)):0;
  const valid=ageOK(first)&&ageOK(last)&&Number(first)<=Number(last)&&
    (Boolean(date&&request.time)||["yearGz","monthBranch","dayBranch","hourBranch"]
      .every(key=>typeof request[key]==="string"));
  useEffect(()=>{
    setAnnual(null);
    setSelected(null);
    setError("");
  },[date,request.time,request.gender,request.method,request.dayunRule,
     request.lunarMonth,request.lunarDay,request.zone]);
  async function calculate(){
    setError("");setAnnual(null);setSelected(null);
    if(!valid){setError("请选择有效的流年岁数范围，并先用真实四柱起盘。");return;}
    setBusy(true);
    try{
      const response=await invokeChartRpc<Envelope>("shusuan/canping-liunian-series",{
        params:{...request,birthYear,startAge:Number(first),endAge:Number(last)}
      });
      const value=response?.Result;
      if(response?.ResultCode!==0||!value||!Array.isArray(value.rows)||
        value.rows.length!==Number(last)-Number(first)+1||
        !Number.isInteger(value.qiyunAge)||!Array.isArray(value.dayun)||
        value.rows.some((r,i)=>r.age!==Number(first)+i||
          !Number.isInteger(r.numShun)||!Number.isInteger(r.numNi)||
          !r.verses||typeof r.verses.textShun!=="string"||
          typeof r.verses.textNi!=="string")){
        throw new Error("参评逐岁流年原生响应结构不完整，拒绝展示虚构结果。");
      }
      setAnnual(value);
    }catch(e){
      setError(e instanceof Error?e.message:String(e));
    }finally{setBusy(false);}
  }
  const chosen=annual?.rows.find(r=>r.age===selected);
  return <section aria-label="邵子参评原生逐岁流年" className="horosa-kinastro-text-card"
    style={{marginTop:16}}>
    <h3>逐岁流年 · Rust 实算</h3>
    <p>以实算起运岁数定位大运，每岁按太岁干支、行运支取顺逆数与条文。</p>
    <div style={{display:"flex",alignItems:"end",flexWrap:"wrap",gap:10}}>
      <label>起始虚岁 <ShadcnInput unstyled aria-label="流年起始虚岁" type="number" min={1} max={120}
        value={first} onChange={e=>{setFirst(e.target.value);setAnnual(null);}} /></label>
      <label>截止虚岁 <ShadcnInput unstyled aria-label="流年截止虚岁" type="number" min={1} max={120}
        value={last} onChange={e=>{setLast(e.target.value);setAnnual(null);}} /></label>
      <ShadcnButton unstyled type="button" disabled={busy||!valid} onClick={()=>{void calculate();}}>
        {busy?"Rust 运算中…":"计算逐岁流年"}
      </ShadcnButton>
    </div>
    {error&&<p role="alert">{error}</p>}
    {annual&&<div>
      <p>纳音：{annual.element} · {annual.partName}；实际起运：{annual.qiyunAge} 岁。</p>
      <div style={{maxHeight:320,overflow:"auto"}}>
        <table aria-label="参评原生流年结果表">
          <thead><tr><th>虚岁</th><th>公历干支</th><th>太岁</th><th>大运</th><th>顺数</th><th>逆数</th></tr></thead>
          <tbody>{annual.rows.map(row=><tr key={row.age}>
            <td><ShadcnButton unstyled type="button" onClick={()=>setSelected(row.age)}
              aria-label={`查看${row.age}岁流年条文`}>{row.age}</ShadcnButton></td>
            <td>{row.year?`${row.year} · ${row.ganzhi}`:"—"}</td>
            <td>{row.taisuiBranch||"—"}</td>
            <td>{row.dayunBranch} ({row.dayunRange})</td>
            <td>{row.numShun}</td><td>{row.numNi}</td>
          </tr>)}</tbody>
        </table>
      </div>
      {chosen&&<article aria-label="所选流年条文">
        <h4>{chosen.age} 岁 · 顺逆条文</h4>
        <p>顺 {chosen.verses.numShun}：{chosen.verses.textShun}</p>
        <p>逆 {chosen.verses.numNi}：{chosen.verses.textNi}</p>
      </article>}
    </div>}
  </section>;
}
