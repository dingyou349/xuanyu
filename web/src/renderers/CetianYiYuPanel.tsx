import { NativeSelect as ShadcnNativeSelect } from "@/components/ui/native-select";
import { Input as ShadcnInput } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea as ShadcnTextarea } from "@/components/ui/textarea";
import { Button as ShadcnButton } from "@/components/ui/button";
import {useState} from "react";
import type {Chart} from "../types";
import {CetianNatalPanel} from "./CetianNatalPanel";
import {invokeCnyibuNativeResult} from "./cnyibuNativeRpc";
const METHODS=[
 ["compute_nayin","本命六十甲子纳音"],
 ["compute_zayao","本命杂曜安星（含天罗双法）"],
 ["compute_liunian","流年飞星（生时／岁数双法）"],
 ["compute_shensha","岁前／岁后／年干／月煞四表"],
 ["compute_huizhao","命身四正／三合／对照"],
 ["compute_yunxian","大限／童限／凶限／忌限"],
 ["compute_bianyao","本命流年十干变曜"],
 ["match_duanjue","七组原书断诀命中"],
 ["compute_yinyang_gong","十九星阴阳宫相得"],
 ["collect_xingge_verses","诸星格星解与运限歌"],
 ["ruyuan_month_row","入垣月表"]
] as const;
const NUMERIC=[
 {id:"year_stem",label:"出生年干（甲=0…癸=9）",min:0,max:9},
 {id:"year_branch",label:"出生年支（子=0…亥=11）",min:0,max:11},
 {id:"lunar_month",label:"实际农历月（1–12）",min:1,max:12},
 {id:"lunar_day",label:"实际农历日（1–30）",min:1,max:30},
 {id:"hour_branch",label:"时支（子=0…亥=11）",min:0,max:11},
 {id:"ming_gong_branch",label:"命宫地支（0–11）",min:0,max:11},
 {id:"shen_gong_branch",label:"身宫地支（0–11）",min:0,max:11},
 {id:"start_branch",label:"起限地支（0–11）",min:0,max:11},
 {id:"birth_lunar_year",label:"出生农历年（公元）",min:1500,max:3000},
 {id:"liunian_year",label:"目标流年（公元）",min:1500,max:3000}
] as const;
const REQUIRED:Record<string,string[]>={
 compute_nayin:["year_stem","year_branch"],
 compute_zayao:["year_stem","year_branch","lunar_month","lunar_day","hour_branch","shen_gong_branch"],
 compute_liunian:["liunian_year","birth_lunar_year","hour_branch"],
 compute_shensha:["liunian_year","year_stem","lunar_month"],
 compute_huizhao:["ming_gong_branch","shen_gong_branch"],
 compute_yunxian:["ming_gong_branch","shen_gong_branch","year_branch","start_branch"],
 compute_bianyao:["year_stem","liunian_year"],
 match_duanjue:["ming_gong_branch","shen_gong_branch"],
 compute_yinyang_gong:[],
 collect_xingge_verses:[],
 ruyuan_month_row:["lunar_month"]
};
const NEED_PALACES=new Set(["compute_yunxian","match_duanjue","compute_yinyang_gong","collect_xingge_verses"]);
function realPalaces(source:string):unknown[]{
 if(!source.trim())throw Error("该算法必须填写真实十二宫星曜表；不能自动生成示例宫位。");
 let ps:unknown;
 try{ps=JSON.parse(source)}catch{throw Error("宫表 JSON 无法解析")}
 if(!Array.isArray(ps)||ps.length!==12)throw Error("需要完整的真实十二宫 JSON 数组（12 个宫）");
 const branches=new Set<number>();
 for(const row of ps){
  if(!row||typeof row!=="object"||Array.isArray(row)||
     !Number.isInteger((row as any).branch)||
     (row as any).branch<0||(row as any).branch>11||
     typeof (row as any).name!=="string"||
     !Array.isArray((row as any).stars)||!Array.isArray((row as any).aux_stars)||
     [...(row as any).stars,...(row as any).aux_stars].some(s=>typeof s!=="string")){
   throw Error("真实宫表每项必须包含 branch、name、stars[] 和 aux_stars[]");
  }
  branches.add((row as any).branch);
 }
 if(branches.size!==12)throw Error("宫表必须覆盖十二个不同的地支");
 return ps;
}
export function CetianYiYuPanel({chart}:{chart:Chart}){
 const [method,setMethod]=useState<string>("compute_nayin");
 const [numbers,setNumbers]=useState<Record<string,string>>({});
 const [tianluo,setTianluo]=useState("benshu");
 const [qisha,setQisha]=useState("shengshi");
 const [shun,setShun]=useState(true);
 const [palaces,setPalaces]=useState("");
 const [lore,setLore]=useState("");
 const [zayao,setZayao]=useState("");
 const [result,setResult]=useState<unknown>(null);
 const [error,setError]=useState("");
 const [working,setWorking]=useState(false);
 const fields=REQUIRED[method]??[];
 async function calculate(){
  setResult(null);setError("");
  const p:Record<string,unknown>={method};
  try{
   for(const name of fields){
    const entry=NUMERIC.find(x=>x.id===name)!;
    const val=(numbers[name]||"").trim();
    if(!/^-?\d+$/.test(val)||!Number.isSafeInteger(Number(val))||
      Number(val)<entry.min||Number(val)>entry.max){
      throw Error(entry.label+"：请填写范围内的有效整数（不可留空）");
    }
    p[name]=Number(val);
   }
   if(method==="compute_zayao")p.tianluo_mode=tianluo;
   if(method==="compute_liunian")p.qisha_mode=qisha;
   if(method==="compute_shensha"||method==="compute_bianyao"){
    const year=p.liunian_year as number;
    p.liunian_branch=((year-4)%12+12)%12;
    p.liunian_stem=((year-4)%10+10)%10;
   }
   if(method==="compute_yunxian")p.is_shun=shun;
   if(NEED_PALACES.has(method))p.palaces=realPalaces(palaces);
   if(method==="compute_yinyang_gong"){
    if(lore.trim()){
      try{p.star_lore=JSON.parse(lore)}catch{throw Error("阴阳星志 JSON 无法解析")}
      if(!p.star_lore||typeof p.star_lore!=="object"||Array.isArray(p.star_lore))
        throw Error("星志必须是星名对应 yinyang 字段的对象");
    }
   }
   if(method==="match_duanjue"&&zayao.trim()){
    try{p.zayao=JSON.parse(zayao)}catch{throw Error("杂曜位置 JSON 无法解析")}
    if(!p.zayao||typeof p.zayao!=="object"||Array.isArray(p.zayao))throw Error("杂曜必须是星名到地支索引的对象");
   }
   setWorking(true);
   const value=await invokeCnyibuNativeResult<unknown>("mingother/cetian/yiyu",p,{
    requireFalse:["completeCetianAvailable"],label:"策天移语"
   });
   setResult(value);
  }catch(e){setError(e instanceof Error?e.message:String(e))}
  finally{setWorking(false)}
 }
 return <section aria-label="策天飞星移语本原生计算" className="result-block" style={{display:"grid",gap:12,padding:12}}>
  <h3>策天飞星 ·《移语本》原生计算</h3>
  <p>已原生实现策天本命完整命盘组装与移语 11 个计算入口。完整命盘组装命身宫、十二宫、正曜/副曜、四化/飞化、亮度、大限与格局；农历必须核实输入，节气缺失时逐项标记未取数。本页下方保留 11 项源码核对入口。</p>
  <CetianNatalPanel onSourceDirty={()=>{setPalaces("");setZayao("");setNumbers({});setResult(null);}}
   onComplete={v=>{
    setPalaces(JSON.stringify(v.palaces));
    setNumbers(old=>({...old,
     year_stem:String(v.lunar_year_stem),year_branch:String(v.lunar_year_branch),
     lunar_month:String(v.lunar_month),lunar_day:String(v.lunar_day),
     hour_branch:String(v.hour_branch),ming_gong_branch:String(v.ming_gong_branch),
     shen_gong_branch:String(v.shen_gong_branch),start_branch:String(v.ming_gong_branch),
     birth_lunar_year:String(v.lunar_year)
    }));
    setResult(null);setError("");
   }}/>
  <label>技法子功能
   <ShadcnNativeSelect unstyled aria-label="策天子功能" value={method} onChange={e=>{setMethod(e.target.value);setResult(null);setError("");}}>
    {METHODS.map(([id,title])=><option key={id} value={id}>{title}</option>)}
   </ShadcnNativeSelect>
  </label>
  {NUMERIC.filter(x=>fields.includes(x.id)).map(field=>
   <label key={field.id}>{field.label}
    <ShadcnInput unstyled aria-label={field.label} inputMode="numeric" type="number" min={field.min} max={field.max}
      value={numbers[field.id]??""} onChange={e=>{setNumbers(old=>({...old,[field.id]:e.target.value}));setResult(null);}}/>
   </label>
  )}
  {method==="compute_zayao"&&<label>天罗地网起法
   <ShadcnNativeSelect unstyled aria-label="天罗起法" value={tianluo} onChange={e=>setTianluo(e.target.value)}>
    <option value="benshu">本书月日法</option><option value="zhongtian">中天太极月时法</option>
   </ShadcnNativeSelect>
  </label>}
  {method==="compute_liunian"&&<label>七煞起法
   <ShadcnNativeSelect unstyled aria-label="七煞起法" value={qisha} onChange={e=>setQisha(e.target.value)}>
    <option value="shengshi">生时法</option><option value="suishu">岁数法</option>
   </ShadcnNativeSelect>
  </label>}
  {method==="compute_yunxian"&&<label>顺行限
   <Checkbox aria-label="顺行限" checked={shun} onCheckedChange={setShun}/>
  </label>}
  {NEED_PALACES.has(method)&&<label>实际十二宫星曜数据（JSON）
   <ShadcnTextarea unstyled aria-label="真实策天十二宫 JSON" value={palaces} rows={5}
     placeholder='[{"branch":0,"name":"命宮","stars":["天庫"],"aux_stars":[],"da_xian_start":1}, ... 实际十二宫]'
     onChange={e=>setPalaces(e.target.value)}/>
  </label>}
  {method==="compute_yinyang_gong"&&<label>阴阳星志（可选覆盖，默认使用十九星志）
   <ShadcnTextarea unstyled aria-label="真实策天星志 JSON" value={lore} rows={3}
     placeholder='{"天庫":{"yinyang":"陽"}, ...}' onChange={e=>setLore(e.target.value)}/>
  </label>}
  {method==="match_duanjue"&&<label>实际杂曜落宫（JSON，可留空）
   <ShadcnTextarea unstyled aria-label="策天杂曜 JSON" value={zayao} rows={2}
     placeholder='{"龍池":4,"天羅":6}' onChange={e=>setZayao(e.target.value)}/>
  </label>}
  <ShadcnButton unstyled type="button" disabled={working} onClick={()=>{void calculate()}}>{working?"正在原生计算…":"执行规则实算"}</ShadcnButton>
  {error&&<p role="alert">{error}</p>}
  {result!==null&&<div aria-label="策天原生输出">
   <h4>实际 Rust 结果（完整字段）</h4>
   <pre style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere",maxHeight:440,overflow:"auto"}}>{JSON.stringify(result,null,2)}</pre>
   <p>本页结果尚未进入存档，不表示完整策天命盘已生成。</p>
  </div>}
  <small>工作台载体：{chart.name||"策天飞星"}；数据由您手工核准，不默认推算农历、命宫或星曜落宫。</small>
 </section>;
}
