import { Button as ShadcnButton } from "@/components/ui/button";
import { NativeSelect as ShadcnNativeSelect } from "@/components/ui/native-select";
import { Input as ShadcnInput } from "@/components/ui/input";
import { Textarea as ShadcnTextarea } from "@/components/ui/textarea";
import {useEffect,useRef,useState} from "react";
import {saveManticSnapshot} from "../ai/original/mantic/index";
import {invalidateTechniqueSnapshot} from "../ai/techniqueSnapshots";
import {invokeCnyibuNativeResult} from "./cnyibuNativeRpc";

type Form={qiMode:"hour"|"manualZhi"|"manualNum"|"yearZhi";hourZhi:string;zhi:string;num:number;
  yearZhi:string;dayGan:string;dayZhi:string;mingAge:number;mingGender:"male"|"female";
  liuYueMonth:number;heKuiKoujing:"zheng"|"yi";askEvent:string};
type RecordCase={form:Form;frozenZhi:string;ju:any;pan:any;details:any[];snapshot:string};
const INPUT_KEY="horosa.feigong.original.inputs.v1";
const CASE_KEY="horosa.feigong.original.frozen.case.v1";
const ZHI=Array.from("子丑寅卯辰巳午未申酉戌亥"),GAN=Array.from("甲乙丙丁戊己庚辛壬癸");
const START:Form={qiMode:"manualZhi",hourZhi:"子",zhi:"子",num:1,yearZhi:"子",dayGan:"",
  dayZhi:"",mingAge:0,mingGender:"male",liuYueMonth:1,heKuiKoujing:"zheng",askEvent:""};
const PALACES=[4,9,2,3,0,7,8,1,6] as const;
function stored<T>(key:string,fallback:T):T{
 try{const raw=localStorage.getItem(key);return raw?JSON.parse(raw) as T:fallback;}catch{return fallback}
}
function restoreCase():RecordCase|null{
 const value=stored<(RecordCase & {invalidated?:boolean})|null>(CASE_KEY,null);
 return value && !value.invalidated ? value : null;
}
function invalidateStoredCase(){
 try{
  const raw=localStorage.getItem(CASE_KEY);
  if(raw){const value=JSON.parse(raw);if(value&&typeof value==="object")localStorage.setItem(CASE_KEY,JSON.stringify({...value,invalidated:true}));}
 }catch{/* Keep the in-memory failure state even if storage is unavailable. */}
}
async function rpc(family:string,method:string,args:unknown[]):Promise<any>{
 return await invokeCnyibuNativeResult("cnyibu/feigong-original-native",{family,method,args},{
  requireFalse:["completeModuleAvailable"],label:"飞宫"
 });
}
export function FeiGongNativePanel(){
 const [form,setForm]=useState<Form>(()=>({...START,...stored(INPUT_KEY,{})}));
 const [rec,setRec]=useState<RecordCase|null>(restoreCase);
 const [status,setStatus]=useState("");
 const requestId=useRef(0);
 useEffect(()=>()=>{requestId.current+=1},[]);
 const [selected,setSelected]=useState(1);
 const set=<K extends keyof Form>(k:K,v:Form[K])=>setForm(p=>({...p,[k]:v}));
 useEffect(()=>{try{localStorage.setItem(INPUT_KEY,JSON.stringify(form));}catch{/* private mode */}},[form]);
 useEffect(()=>{try{if(rec)localStorage.setItem(CASE_KEY,JSON.stringify(rec));}
 catch{/* private mode */}},[rec]);
 // 原版键 feigong 的模块快照（task-17）：`rec.snapshot` 由 Rust 侧原版 `buildFeiGongSnapshotText` 逐字端口
 // 生成（面板经 cnyibu/feigong-original-native 的 snapshot.family 取回），且与盘面共用同一冻结地支，
 // 故直接落库；未成盘（rec 为 null 或无 snapshot）时不写。
 useEffect(()=>{
  const text=rec&&typeof rec.snapshot==="string"?rec.snapshot:"";
  if(!text.trim())return;
  saveManticSnapshot("feigong",()=>text,"飞宫盘");
 },[rec]);
 const calculate=async(keepFrozen=false)=>{
  const id=++requestId.current;
  invalidateTechniqueSnapshot("feigong");
  invalidateStoredCase();
  setRec(null);
  setStatus("");
  if(form.qiMode==="manualNum"&&(!Number.isInteger(form.num)||form.num<1)){
   setStatus("抓数必须为大于零的整数，拒绝自动填造。");return;
  }
  try{
   const zhi=keepFrozen&&rec?.frozenZhi?rec.frozenZhi:await rpc("ju","resolveQiZhi",[{
    mode:form.qiMode,hourZhi:form.hourZhi,zhi:form.zhi,num:form.num,yearZhi:form.yearZhi
   }]);
   if(id!==requestId.current)return;
   if(!zhi){setStatus("未能根据四种起局法取得合法地支。");return}
   const ju=await rpc("ju","buildJu",[{zhi,dayGan:form.dayGan||null,dayZhi:form.dayZhi||null}]);
   if(id!==requestId.current)return;
   if(!ju)throw new Error("飞宫布十天干、十二神、建星与八门未能成功");
   const [mg,year,month,zhuke,yingqi,event,details,snapshot]=await Promise.all([
    form.mingAge>0?rpc("ju","mingGong",[{age:form.mingAge,gender:form.mingGender,ju}]):Promise.resolve(null),
    form.dayZhi?rpc("ju","liuNian",[{dayZhi:form.dayZhi,gender:form.mingGender,maxAge:12,ju}]):Promise.resolve([]),
    rpc("ju","liuYue",[{ju,monthNum:form.liuYueMonth}]),
    rpc("duan","zhuKe",[ju]),
    rpc("duan","yingQi",[ju]),
    rpc("duan","shiXiangKey",[form.askEvent,{heKuiKoujing:form.heKuiKoujing}]),
    Promise.all(PALACES.filter(x=>x).map(async x=>{
     const r=await rpc("duan","gongDuan",[ju,x]);
     if(!r)return r;
     const zhis=await Promise.all((r.zhis||[]).map(async(z:any)=>({...z,
      xingDuan:await rpc("duan","xingDuan",[z.xing,form.heKuiKoujing])
     })));
     return {...r,zhis};
    })),
    rpc("snapshot","buildFeiGongSnapshotText",[ju,{askEvent:form.askEvent,mingAge:form.mingAge||null,
      mingGender:form.mingGender,liuYueMonth:form.liuYueMonth,koujing:form.heKuiKoujing,timeLines:[]}])
   ]);
   if(id!==requestId.current)return;
   setRec({form:{...form},frozenZhi:zhi,ju,pan:{mg,year,month,zhuke,yingqi,event},details,snapshot});
   setStatus("飞宫整盘已完成：起局、十二神星、十天干八门、宫面判断、流年流月、应期与 AI 快照采用同一冻结地支。");
  }catch(e){if(id===requestId.current)setStatus(e instanceof Error?e.message:String(e))}
 };
 const pane=rec?.details?.find(x=>x.gong===selected);
 const renderGong=(gong:number)=>{
  if(gong===0)return <div key="中" style={{padding:10,border:"1px solid var(--xy-border-strong)",textAlign:"center"}}>
   <strong>中宫五·十</strong><div>{rec?.ju?.tianGan?.zhongGong?.join("、")||"—"}</div>
  </div>;
  const d=rec?.details?.find(x=>x.gong===gong);
  return <ShadcnButton unstyled type="button" key={gong} aria-label={gong+"宫飞宫盘"} onClick={()=>setSelected(gong)}
   style={{padding:8,minHeight:95,textAlign:"left",border:gong===selected?"2px solid #4169a0":"1px solid #aaa",
    background:"transparent",borderRadius:4}}>
   <strong>{gong} 宫 · {d?.gua||"—"}</strong>
   <div>八门：{d?.men||"—"} {d?.menDuan?.jiXiong||""}</div>
   <div>天干：{d?.gan?.join("、")||"—"}</div>
   <div>{d?.zhis?.map((x:any)=>x.zhi+"·"+x.shen+"·"+x.xing).join(" / ")||"—"}</div>
  </ShadcnButton>;
 };
 return <section aria-label="飞宫小奇门完整 Rust 工作台" style={{padding:12}}>
  <h3>飞宫小奇门 · 九宫十全、十二神星、八门与应期</h3>
  <p>依据四种起局法，原生 Rust 统一布盘；改变命宫、河魁异文或流月时可保持原起支冻结，不按当前时间重起。</p>
  <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(155px,1fr))",gap:10,alignItems:"end"}}>
   <label>起局法<ShadcnNativeSelect unstyled aria-label="飞宫起局方法" value={form.qiMode} onChange={e=>set("qiMode",e.target.value as Form["qiMode"])}>
    <option value="hour">占事时辰</option><option value="manualZhi">选支</option>
    <option value="manualNum">抓数</option><option value="yearZhi">生年支</option>
   </ShadcnNativeSelect></label>
   {form.qiMode==="manualNum"?<label>抓数<ShadcnInput unstyled aria-label="飞宫抓数" type="number" min={1} value={form.num}
    onChange={e=>set("num",Number(e.target.value))}/></label>:
    <label>{form.qiMode==="hour"?"时支":form.qiMode==="yearZhi"?"生年支":"指定起局支"}
     <ShadcnNativeSelect unstyled aria-label="飞宫起局地支" value={form.qiMode==="hour"?form.hourZhi:form.qiMode==="yearZhi"?form.yearZhi:form.zhi}
      onChange={e=>set(form.qiMode==="hour"?"hourZhi":form.qiMode==="yearZhi"?"yearZhi":"zhi",e.target.value)}>
      {ZHI.map(z=><option key={z}>{z}</option>)}
     </ShadcnNativeSelect></label>}
   <label>日干<ShadcnNativeSelect unstyled aria-label="飞宫日干" value={form.dayGan} onChange={e=>set("dayGan",e.target.value)}>
    <option value="">未录</option>{GAN.map(g=><option key={g}>{g}</option>)}</ShadcnNativeSelect></label>
   <label>日支<ShadcnNativeSelect unstyled aria-label="飞宫日支" value={form.dayZhi} onChange={e=>set("dayZhi",e.target.value)}>
    <option value="">未录</option>{ZHI.map(z=><option key={z}>{z}</option>)}</ShadcnNativeSelect></label>
   <label>年龄<ShadcnInput unstyled aria-label="飞宫定命宫年龄" type="number" min={0} value={form.mingAge}
    onChange={e=>set("mingAge",Number(e.target.value))}/></label>
   <label>命宫性别<ShadcnNativeSelect unstyled aria-label="飞宫命宫性别" value={form.mingGender} onChange={e=>set("mingGender",e.target.value as Form["mingGender"])}>
    <option value="male">男·流年顺</option><option value="female">女·流年逆</option>
   </ShadcnNativeSelect></label>
   <label>流月<ShadcnNativeSelect unstyled aria-label="飞宫流月" value={form.liuYueMonth} onChange={e=>set("liuYueMonth",Number(e.target.value))}>
    {Array.from({length:12},(_,i)=><option key={i} value={i+1}>{i+1}月</option>)}
   </ShadcnNativeSelect></label>
   <label>河魁／贵人归属<ShadcnNativeSelect unstyled aria-label="飞宫河魁口径" value={form.heKuiKoujing}
    onChange={e=>set("heKuiKoujing",e.target.value as Form["heKuiKoujing"])}>
    <option value="zheng">正传：收河魁、开贵人</option><option value="yi">异文：开河魁、收贵人</option>
   </ShadcnNativeSelect></label>
   <label>占事<ShadcnInput unstyled aria-label="飞宫所问事项" value={form.askEvent} onChange={e=>set("askEvent",e.target.value)}/></label>
   <ShadcnButton unstyled type="button" onClick={()=>void calculate(false)}>起局与排全盘</ShadcnButton>
   <ShadcnButton unstyled type="button" disabled={!rec} onClick={()=>void calculate(true)}>保持冻结起支·重算论断</ShadcnButton>
  </div>
  {status&&<p role="status">{status}</p>}
  {rec&&<div aria-label="飞宫小奇门整盘结果">
   <h4>冻结起局支 {rec.frozenZhi} · 青龙甲宫 {rec.ju.longGong} · 建星起支 {rec.ju.jianZhi}</h4>
   <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,250px),1fr))",gap:16,alignItems:"start"}}>
    <div>
     <div aria-label="飞宫九宫十全宫盘" style={{display:"grid",gridTemplateColumns:"repeat(3,minmax(75px,1fr))",gap:5}}>
      {PALACES.map(renderGong)}
     </div>
     <section aria-label="飞宫命宫流年应期" style={{marginTop:10}}>
      <h4>主客 · 定命宫 · 流年流月 · 应期</h4>
      <p>主宫 {rec.pan.zhuke?.zhuGong??"未录"} · 客宫 {rec.pan.zhuke?.keGong??"未录"}</p>
      <p>命宫 {rec.pan.mg?.gong??"未录"} {rec.pan.mg?.flags?.join("；")||""}</p>
      <p>流月 {rec.pan.month?.monthNum??"未录"}：{rec.pan.month?.zhi}·{rec.pan.month?.shen}·{rec.pan.month?.xing}·{rec.pan.month?.men}</p>
      <p>中宫二干 {rec.pan.yingqi?.zhongGong?.join("、")||"未录"}：{rec.pan.yingqi?.shi} · {rec.pan.yingqi?.note}</p>
      {rec.pan.event&&<p>所问事项：{rec.pan.event.hint}</p>}
      <details><summary>流年十二岁序 · {rec.pan.year?.length||0} 条</summary>
       <ol>{(rec.pan.year||[]).map((x:any)=><li key={x.age}>{x.age}岁 · {x.zhi}·{x.gong}宫·{x.shen}·{x.xing}·{x.men}门</li>)}</ol>
      </details>
     </section>
    </div>
    <section aria-label="飞宫八门神星宫面解释">
     <h4>选中 {selected} 宫 · {pane?.gua||"未定"} · {pane?.men||"未定"}门</h4>
     <p>{pane?.menDuan?.ti||"该宫未排出可信断法"} {pane?.menDuan?.ge||""}</p>
     <p>宫位五行：{pane?.wuxing||"未定"}；天干：{pane?.gan?.join("、")||"未录"}</p>
     {(pane?.zhis||[]).map((x:any)=><div key={x.zhi}>
      <strong>{x.zhi} · {x.shen} · {x.xing}</strong>
      <p>原神：{x.shenDuan?.text}；建星：{x.xingDuan?.text}；六合 {x.he}；六冲 {x.chong}</p>
     </div>)}
    </section>
   </div>
   <details open><summary>AI 全段快照（可复制）</summary>
    <ShadcnTextarea unstyled aria-label="飞宫结构化快照" readOnly rows={16} value={rec.snapshot}
     style={{width:"100%",fontFamily:"monospace",fontSize:12}}/>
   </details>
  </div>}
 </section>;
}
