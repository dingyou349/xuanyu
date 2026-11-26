import { Input as ShadcnInput } from "@/components/ui/input";
import { NativeSelect as ShadcnNativeSelect } from "@/components/ui/native-select";
import { Button as ShadcnButton } from "@/components/ui/button";
import {useEffect,useRef,useState} from "react";
import {GuiceCompleteSourcePanel} from "./GuiceCompleteSourcePanel";
import {FeiGongNativePanel} from "./FeiGongNativePanel";
import {buildXiaoLiuRenSnapshotText} from "../ai/original/mantic/xiaoliurenSnapshot";
import {invalidateTechniqueSnapshot,saveTechniqueSnapshot} from "../ai/techniqueSnapshots";
import {invokeCnyibuNativeResult} from "./cnyibuNativeRpc";
type Input={m:number;d:number;h:number;school:"main"|"dao";year:number;monthZhi:string};
const INITIAL:Input={m:3,d:5,h:7,school:"dao",year:2026,monthZhi:"午"};
const KEY="horosa.cnyibu.original.xiaoliuren.guice.inputs";
function restored():Input{
 try{
  const obj=JSON.parse(localStorage.getItem(KEY)||"{}");
  return{...INITIAL,...obj};
 }catch{return INITIAL}
}
export function OtherDivinationSourcePanel(){
 const[input,setInput]=useState<Input>(restored);
 const [xiao,setXiao]=useState<{data:any;basis:Input}|null>(null);
 const [guice,setGuice]=useState<{basis:Input;annual:any|null;bi:any|null}|null>(null);

 const [status,setStatus]=useState({xiao:"",annual:"",bi:""});
 const requestId=useRef(0);
 useEffect(()=>()=>{requestId.current+=1},[]);
 useEffect(()=>{
  try{localStorage.setItem(KEY,JSON.stringify(input))}catch{/* ephemeral profile */}
 },[input]);
 const assign=<K extends keyof Input>(k:K,val:Input[K])=>{
  // Editing supersedes all still-pending work. Completed results retain their
  // own submitted inputs; they are never relabeled with the draft.
  requestId.current+=1;
  if(k==="m" || k==="d" || k==="h" || k==="school") invalidateTechniqueSnapshot("xiaoliuren");
  setStatus(old=>Object.fromEntries(Object.entries(old).map(([key,value])=>
    [key,value==="计算中"?"输入已变更，未完成结果已忽略":value])) as typeof old);
  setInput(o=>({...o,[k]:val}));
 };
 const run=()=>{
  const id=++requestId.current;
  const basis={...input};
  setXiao(null);setGuice({basis,annual:null,bi:null});
  invalidateTechniqueSnapshot("xiaoliuren");
  const validNumbers=[basis.m,basis.d,basis.h].every(x=>Number.isInteger(x)&&x>0&&x<=100000)
    && (basis.school==="main" || basis.school==="dao");
  const validYear=Number.isInteger(basis.year)&&basis.year>=1&&basis.year<=3000;
  const validMonth=typeof basis.monthZhi==="string" && Array.from("子丑寅卯辰巳午未申酉戌亥").includes(basis.monthZhi);
  setStatus({
   xiao:validNumbers?"计算中":"请输入有效三数和流派（正整数三数不超过 100000）",
   annual:validYear?"计算中":"年份仅支持 1—3000 年",
   bi:validMonth?"计算中":"请选择有效月支",
  });
  const updateStatus=(key:"xiao"|"annual"|"bi",value:string)=>{
   if(id===requestId.current)setStatus(old=>({...old,[key]:value}));
  };
  const rpc=(family:string,method:string,args:unknown[]):Promise<any>=>
   invokeCnyibuNativeResult("cnyibu/interpretation-history",{family,method,args},{
    requireFalse:["completeModuleAvailable"],label:"其他术数"
   });
  const failure=(value:unknown)=>value instanceof Error?value.message:String(value);
  if(validNumbers) void rpc("xiaoliuren","qiKe",[{m:basis.m,d:basis.d,h:basis.h,school:basis.school}]).then(xr=>{
   if(id!==requestId.current)return;
   const analysis=xr && typeof xr==="object" ? (xr.analysis || null) : null;
   const chuan=Array.isArray(xr?.chuan) ? xr.chuan
     : (analysis && Array.isArray(analysis.chuan) ? analysis.chuan : null);
   if(!Array.isArray(chuan) || chuan.length!==3){updateStatus("xiao","未能起课：返回结果缺少完整三传");return;}
   setXiao({data:xr,basis});
   try{
    const ke={school:basis.school,chuan,nums:[basis.m,basis.d,basis.h],analysis};
    const text=buildXiaoLiuRenSnapshotText(ke,"",{timeLines:[],showOneThree:true,numsFrom:"manual"});
    saveTechniqueSnapshot("xiaoliuren",text,{
     tab:"xiaoliuren",builder:"buildXiaoLiuRenSnapshotText",
     source:"ai/original/mantic/xiaoliurenSnapshot",school:basis.school
    });
   }catch{/* 快照失败不阻断起课；绝不写占位内容 */}
   updateStatus("xiao","");
  }).catch(err=>updateStatus("xiao",failure(err)));
  if(validYear) void rpc("guice-lishi","zhiNianGua",[basis.year]).then(annual=>{
   if(id!==requestId.current)return;
   if(!annual || typeof annual!=="object") {updateStatus("annual","值年卦未返回有效结果");return;}
   setGuice(old=>old ? {...old,annual} : old);updateStatus("annual","");
  }).catch(err=>updateStatus("annual",failure(err)));
  if(validMonth) void rpc("guice-lishi","biGuaOf",[basis.monthZhi]).then(bi=>{
   if(id!==requestId.current)return;
   if(!bi || typeof bi!=="object") {updateStatus("bi","辟卦未返回有效结果");return;}
   setGuice(old=>old ? {...old,bi} : old);updateStatus("bi","");
  }).catch(err=>updateStatus("bi",failure(err)));
 };
 return <section aria-label="其他卜术双法Rust实算" style={{padding:12}}>
  <h3>其他卜术 · 小六壬与皇极轨策</h3>
  <p>起数、主流六宫／道门九宫判读，历法值年卦。输入单独保存；计算由 Rust 完成。</p>
  <div style={{display:"flex",gap:12,flexWrap:"wrap",alignItems:"end"}}>
   {(["m","d","h"] as const).map((k,i)=><label key={k}>
    {["第一数","第二数","第三数"][i]}
    <ShadcnInput unstyled aria-label={["第一数","第二数","第三数"][i]} type="number" min={1} value={input[k]}
      onChange={e=>assign(k,Number(e.target.value))} style={{display:"block",width:80}}/>
   </label>)}
   <label>起数流派
    <ShadcnNativeSelect unstyled aria-label="小六壬流派" value={input.school}
      onChange={e=>assign("school",e.target.value as Input["school"])} style={{display:"block"}}>
     <option value="main">主流六宫</option><option value="dao">道门九宫</option>
    </ShadcnNativeSelect>
   </label>
   <label>值年
    <ShadcnInput unstyled aria-label="皇极轨策年份" type="number" value={input.year}
      onChange={e=>assign("year",Number(e.target.value))} style={{display:"block",width:90}}/>
   </label>
   <label>月支
    <ShadcnNativeSelect unstyled aria-label="皇极轨策月支" value={input.monthZhi}
      onChange={e=>assign("monthZhi",e.target.value)} style={{display:"block"}}>
     {Array.from("子丑寅卯辰巳午未申酉戌亥").map(z=><option key={z}>{z}</option>)}
    </ShadcnNativeSelect>
   </label>
   <ShadcnButton unstyled type="button" onClick={()=>void run()}>Rust 起课与判读</ShadcnButton>
  </div>
  {(status.xiao||status.annual||status.bi)&&<p role="status">
   {[status.xiao&&`小六壬：${status.xiao}`,status.annual&&`值年卦：${status.annual}`,status.bi&&`辟卦：${status.bi}`].filter(Boolean).join("；")}
  </p>}
  {xiao&&<div aria-label="小六壬判读结果">
   <p>起课：{xiao.basis.m}、{xiao.basis.d}、{xiao.basis.h} · {xiao.basis.school==="dao"?"道门九宫":"主流六宫"}
    {(xiao.basis.m!==input.m||xiao.basis.d!==input.d||xiao.basis.h!==input.h||xiao.basis.school!==input.school)&&"（上一次实算）"}</p>
   <h4>三传及三阶段</h4>
   <ol>{(xiao.data.analysis?.stages||[]).map((st:any,i:number)=><li key={i}>
    <strong>{st.name}</strong> · {st.role} · {st.info?.wuxing||"未知五行"}
   </li>)}</ol>
   <h4>相邻五行生克</h4>
   <ul>{(xiao.data.analysis?.pairs||[]).map((r:any,i:number)=><li key={i}>
    {r.relText} {r.duan||r.note}
   </li>)}</ul>
   <h4>特例与拜解</h4>
   {(xiao.data.analysis?.teLi||[]).map((r:any,i:number)=><p key={"t"+i}>{r.key}：{r.text}</p>)}
   {(xiao.data.analysis?.baiJie||[]).map((r:any,i:number)=><p key={"b"+i}>
    {r.victim}被{r.aggressor}克：{r.bai}
   </p>)}
   <p>首末关系：{xiao.data.analysis?.across?.rel||"未定论"}。{xiao.data.analysis?.across?.note}</p>
  </div>}
  {guice&&(guice.annual||guice.bi)&&<div aria-label="皇极轨策值年与辟卦">
   {(guice.basis.year!==input.year||guice.basis.monthZhi!==input.monthZhi)&&<p>以下为上一次实算。</p>}
   {guice.annual&&<><h4>值年卦：{guice.annual.gua||"未提供"}</h4>
    <p>{guice.basis.year}年 · 甲子花甲起点 {guice.annual.huajia?.start??"未提供"}年
     · 世卦 {guice.annual.shiGua?.gua||"无匹配"}</p></>}
   {guice.bi&&<p>月支 {guice.basis.monthZhi} · 十二辟卦 {guice.bi.gua||"未提供"}</p>}
  </div>}
  <FeiGongNativePanel />
  <GuiceCompleteSourcePanel />
 </section>
}
