import { NativeSelect as ShadcnNativeSelect } from "@/components/ui/native-select";
import { Input as ShadcnInput } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea as ShadcnTextarea } from "@/components/ui/textarea";
import { Button as ShadcnButton } from "@/components/ui/button";
import {useEffect,useRef,useState} from "react";
import {invalidateTechniqueSnapshot,saveTechniqueSnapshot} from "../ai/techniqueSnapshots";
import {invokeCnyibuNativeResult} from "./cnyibuNativeRpc";
type Choice={fa:string;yearZhi:string;lunarMonth:number;lunarDay:number;hourZhi:string;
  nums:string;wuShu:number;shengShu:number;text:string;shu:string;tones:string;
  zhang:number;chi:number;cun:number;wuGuaNum:number;fangGuaNum:number;kind:string;
  shu2:number;qu:string;yanshuFa:string;qiguaShu:string;jiGongMode:string;dayGan:string;
  dadingTable:string;pillars:[string,string,string,string];
  school:string;schoolBase?:string;shuXi:string;shenSha:boolean;shiFang:boolean;shiyingSet:string;
  fangKey:string;monthZhi:string;year:number;askEvent:string;shiyingNotes:string};
const STORAGE="horosa.guice.original.complete.qiyanshudading";
const START:Choice={fa:"time",yearZhi:"子",lunarMonth:3,lunarDay:15,hourZhi:"卯",
 nums:"12,8",wuShu:12,shengShu:6,text:"春天来了",shu:"kai",tones:"平,平,上,去",
 zhang:2,chi:5,cun:7,wuGuaNum:1,fangGuaNum:6,kind:"房屋初创",
 shu2:15,qu:"人品",yanshuFa:"ce",qiguaShu:"xiantian",jiGongMode:"ganrou",dayGan:"甲",
 dadingTable:"xinyifawei",pillars:["","","",""],
 school:"default",shuXi:"zhouyi",shenSha:false,shiFang:false,shiyingSet:"xinyifawei",
 fangKey:"",monthZhi:"午",year:2026,askEvent:"",shiyingNotes:""};
const SCHOOL_KEYS=["yanshuFa","jiGongMode","qiguaShu","shenSha","shiFang","shuXi","dadingTable","shiyingSet"] as const;
const PRESETS=["default","meihua","zhouyishu","dading"] as const;
function schoolPreset(school:string){
 const base={yanshuFa:"ce",jiGongMode:"ganrou",qiguaShu:"xiantian",shenSha:false,shiFang:false,
  shuXi:"zhouyi",dadingTable:"xinyifawei",shiyingSet:"xinyifawei"};
 return {...base,...(school==="meihua"?{shuXi:"meihua",shiyingSet:"meihua"}:
  school==="dading"?{qiguaShu:"jiuchou"}:{})};
}
function validPreset(school:unknown):school is typeof PRESETS[number]{return PRESETS.includes(school as typeof PRESETS[number]);}
function normalizeChoice(choice:Choice):Choice{
 const out={...choice};
 if(!validPreset(out.school)&&out.school!=="custom")out.school="default";
 if(!["time","baoshu","wushu","shengyin","zizhan","zhangchi","chicun","weiren","ziji","dongwu","jingwu","duanfa"].includes(out.fa))out.fa="time";
 if(!["ce","gui"].includes(out.yanshuFa))out.yanshuFa="ce";
 if(!["xiantian","houtian","jiuchou"].includes(out.qiguaShu))out.qiguaShu="xiantian";
 if(!["ganrou","wuGen","wuKun"].includes(out.jiGongMode))out.jiGongMode="ganrou";
 if(!["zhouyi","meihua"].includes(out.shuXi))out.shuXi="zhouyi";
 if(!["xinyifawei","dading"].includes(out.dadingTable))out.dadingTable="xinyifawei";
 if(!["xinyifawei","meihua","rizhen"].includes(out.shiyingSet))out.shiyingSet="xinyifawei";
 if(out.shuXi==="meihua"){out.shenSha=false;out.shiFang=false;}
 if(out.school!=="custom"||!validPreset(out.schoolBase))delete out.schoolBase;
 return out;
}
function sameSchool(choice:Choice,school:string){
 const base=schoolPreset(school);
 return SCHOOL_KEYS.every(key=>choice[key]===base[key]);
}
function selectSchool(choice:Choice,school:string):Choice{
 if(school==="custom")return {...choice,school};
 const next={...choice,...schoolPreset(school),school};delete next.schoolBase;return next;
}
function setChoice<K extends keyof Choice>(choice:Choice,key:K,value:Choice[K]):Choice{
 const next=normalizeChoice({...choice,[key]:value});
 if(next.school!=="custom"&&validPreset(next.school)&&!sameSchool(next,next.school)){
  next.schoolBase=next.school;next.school="custom";
 }
 if(next.school==="custom"&&validPreset(next.schoolBase)&&sameSchool(next,next.schoolBase)){
  next.school=next.schoolBase;delete next.schoolBase;
 }
 return next;
}
function restore():Choice{
 try{const raw=localStorage.getItem(STORAGE);if(!raw)return START;
  const v=JSON.parse(raw);if(!v||typeof v!=="object")return START;
  return normalizeChoice({...START,...v,pillars:Array.isArray(v.pillars)&&v.pillars.length===4?v.pillars:START.pillars});
 }catch{return START}
}
const TYPES=[["time","年月日时"],["baoshu","报数"],["wushu","物数"],
 ["shengyin","声音"],["zizhan","字占"],["zhangchi","丈尺"],
 ["chicun","尺寸"],["weiren","为人"],["ziji","自己"],
 ["dongwu","动物"],["jingwu","静物"],["duanfa","端法后天"]] as const;
const ZHI=Array.from("子丑寅卯辰巳午未申酉戌亥");
export function GuiceCompleteSourcePanel(){
 const [o,setO]=useState<Choice>(restore);
 const [data,setData]=useState<{qi:any;yan:any;ding:any;bian:any;pan:any}|null>(()=>{try{return JSON.parse(localStorage.getItem("horosa.guice.original.fullpan.case")||"null")?.data||null}catch{return null}});
 const [snapshot,setSnapshot]=useState(()=>{try{return JSON.parse(localStorage.getItem("horosa.guice.original.fullpan.case")||"null")?.snapshot||""}catch{return ""}});
 const [frozen,setFrozen]=useState<{sig:string;qi:any}|null>(()=>{try{return JSON.parse(localStorage.getItem("horosa.guice.original.fullpan.case")||"null")?.frozen||null}catch{return null}});
 const [status,setStatus]=useState("");
 const requestId=useRef(0),choiceRef=useRef(o),frozenRef=useRef(frozen),pending=useRef(false);
 choiceRef.current=o;frozenRef.current=frozen;
 useEffect(()=>()=>{requestId.current+=1},[]);
 const LIVE_KEYS=new Set<keyof Choice>([...SCHOOL_KEYS,"fa","yearZhi","lunarMonth","lunarDay","hourZhi",
  "dayGan","pillars","fangKey","monthZhi","year","askEvent","shiyingNotes"]);
 const change=(next:Choice,live:boolean)=>{
  choiceRef.current=next;setO(next);
  if(!live)return;
  if(frozenRef.current){void run(next,true);}
  else if(pending.current){requestId.current+=1;pending.current=false;setData(null);setSnapshot("");
   invalidateTechniqueSnapshot("guice");setStatus("设置已变更，请重新起卦。");}
 };
 const update=<K extends keyof Choice>(k:K,v:Choice[K])=>change(setChoice(choiceRef.current,k,v),LIVE_KEYS.has(k));
 const applySchool=(school:string)=>change(selectSchool(choiceRef.current,school),true);
 useEffect(()=>{try{localStorage.setItem(STORAGE,JSON.stringify(o))}catch{/*private mode*/}},[o]);
 useEffect(()=>{try{localStorage.setItem("horosa.guice.original.fullpan.case",JSON.stringify({data,frozen,snapshot}))}catch{/*private mode*/}},[data,frozen,snapshot]);
 const run=async(o:Choice=choiceRef.current,useFrozen=false)=>{
  const id=++requestId.current;pending.current=true;
  setData(null);setSnapshot("");setStatus("");
  invalidateTechniqueSnapshot("guice");
  const cols=o.pillars;
  if((o.qiguaShu==="jiuchou"||o.school==="dading")&&cols.some(c=>!/^.{2}$/u.test(c))){pending.current=false;setStatus("大定四柱必须分别提供真实年、月、日、时干支，不可使用缺省模拟结果。");return}
  const source=async(family:string,method:string,args:unknown[],rpcName="cnyibu/guice-complete-native")=>{
   return await invokeCnyibuNativeResult(rpcName,{family,method,args},{
    requireFalse:["completeModuleAvailable"],label:"皇极轨策"
   });
  };
  const qiInput={...o,nums:o.nums.split(/[，,;\s]+/).filter(Boolean).map(Number),
   tones:o.text.replace(/\s/g,"").length===1?
    {leftStrokes:Number(o.tones.split(/[，,;\s]+/)[0]),rightStrokes:Number(o.tones.split(/[，,;\s]+/)[1])}:
    o.tones.split(/[，,;\s]+/).filter(Boolean)};
  try{
   const sig=JSON.stringify([o.fa,o.yearZhi,o.lunarMonth,o.lunarDay,o.hourZhi,o.nums,o.wuShu,
    o.shengShu,o.text,o.shu,o.tones,o.zhang,o.chi,o.cun,o.wuGuaNum,o.fangGuaNum,o.kind,o.shu2,o.qu]);
   const prior=frozenRef.current;
   if(!useFrozen&&prior?.sig!==sig){frozenRef.current=null;setFrozen(null);}
   const qi=useFrozen?prior?.qi:prior?.sig===sig?prior.qi:await source("qigua","qiGua",[o.fa,qiInput]);
   if(id!==requestId.current)return;
   if(!qi||qi.error){pending.current=false;setStatus(qi?.error||"该参数组合未能起卦，请校正输入。");return;}
   const held=useFrozen&&prior?prior:{sig,qi};frozenRef.current=held;setFrozen(held);
   const shiyingInputs=Object.fromEntries(o.shiyingNotes.split(/\r?\n/).map(x=>x.split(/[:：=]/,2).map(y=>y.trim()))
     .filter(([k,v])=>Boolean(k&&v)));
   const school=o.school;
   const meihua=o.shuXi==="meihua";
   const pan=await source("pan","buildGuicePan",[{
     gua:qi,
     ctx:{year:o.year,monthZhi:o.monthZhi,dayGan:o.dayGan,fangKey:o.fangKey,
       pillars:cols,askEvent:o.askEvent,yearZhi:o.yearZhi,
       lunarMonth:o.lunarMonth,lunarDay:o.lunarDay,hourZhi:o.hourZhi},
     settings:{school,qiguaFa:o.fa,yanshuFa:o.yanshuFa,jiGongMode:o.jiGongMode,
       qiguaShu:o.qiguaShu,shenSha:meihua?false:o.shenSha,
       shiFang:meihua?false:o.shiFang,shuXi:o.shuXi,
       dadingTable:o.dadingTable,shiyingSet:o.shiyingSet},
     shiyingInputs
   }],"cnyibu/guice-full-pan-native");
   if(id!==requestId.current)return;
   if(!pan||!pan.yan||!pan.bian||!pan.duan||!pan.ying)throw Error("完整盘计算不完整");
   const snap=await source("snapshot","buildGuiceSnapshotText",[pan,{}],"cnyibu/guice-full-pan-native");
   if(id!==requestId.current)return;
    const snapshotText=String(snap||"").trim();
   setSnapshot(snapshotText);
   // AI 挂载：原版 GuiceMain.saveModuleAISnapshot('guice', …) 的落库点。
   // 只写 Rust buildGuiceSnapshotText 真返回的文本（本次运行开头已清空旧盘显示；空返回不写、不覆盖旧值）。
   if(snapshotText){
    saveTechniqueSnapshot("guice",snapshotText,{
     tab:"complete",builder:"buildGuiceSnapshotText",source:"cnyibu/guice-full-pan-native",
     school,qiguaFa:o.fa,yanshuFa:o.yanshuFa,
    });
   }
   pending.current=false;setData({qi,yan:pan.yan,ding:pan.dading,bian:pan.bian,pan});
   setStatus("同一冻结卦：起卦、策轨演数、卦变、断法、三要十应、历史、时方与适用大定全盘已统一重算；输入及快照已保存。");

  }catch(err){if(id===requestId.current){pending.current=false;setStatus(err instanceof Error?err.message:String(err));}}
 };
 return <section aria-label="皇极轨策完整起卦演数大定" style={{padding:12}}>
  <h3>皇极轨策 · 起卦、策轨演数、大定</h3>
  <p>完整十二起例及双模式演数；四柱使用输入干支，单卦一旦起出不随时钟重算。请核验时间和四柱来源。</p>
  <div style={{display:"flex",gap:12,flexWrap:"wrap",alignItems:"end"}}>
   <label>起卦方法
    <ShadcnNativeSelect unstyled aria-label="皇极轨策起卦方法" value={o.fa}
      onChange={e=>update("fa",e.target.value)}>
     {TYPES.map(([v,l])=><option value={v} key={v}>{l}</option>)}
    </ShadcnNativeSelect>
   </label>
   <label>年支
    <ShadcnNativeSelect unstyled aria-label="起卦年支" value={o.yearZhi} onChange={e=>update("yearZhi",e.target.value)}>{ZHI.map(x=><option key={x}>{x}</option>)}</ShadcnNativeSelect>
   </label>
   <label>月数<ShadcnInput unstyled aria-label="起卦农历月" type="number" min={1} max={12} value={o.lunarMonth} onChange={e=>update("lunarMonth",Number(e.target.value))}/></label>
   <label>日数<ShadcnInput unstyled aria-label="起卦农历日" type="number" min={1} max={30} value={o.lunarDay} onChange={e=>update("lunarDay",Number(e.target.value))}/></label>
   <label>时支<ShadcnNativeSelect unstyled aria-label="起卦时支" value={o.hourZhi} onChange={e=>update("hourZhi",e.target.value)}>{ZHI.map(x=><option key={x}>{x}</option>)}</ShadcnNativeSelect></label>
   <label>报数<ShadcnInput unstyled aria-label="起卦报数" value={o.nums} onChange={e=>update("nums",e.target.value)}/></label>
   <label>物数<ShadcnInput unstyled aria-label="起卦物数" type="number" value={o.wuShu} onChange={e=>update("wuShu",Number(e.target.value))}/></label>
   <label>声数<ShadcnInput unstyled aria-label="起卦声数" type="number" value={o.shengShu} onChange={e=>update("shengShu",Number(e.target.value))}/></label>
   <label>文字<ShadcnInput unstyled aria-label="起卦文字" value={o.text} onChange={e=>update("text",e.target.value)}/></label>
   <label>平仄/左右画（逗号分隔）<ShadcnInput unstyled aria-label="字占声调" value={o.tones} onChange={e=>update("tones",e.target.value)}/></label>
   {(["zhang","chi","cun","wuGuaNum","fangGuaNum","shu2"] as const).map((key,i)=><label key={key}>
    {["丈","尺","寸","物卦数","方位数","取数"][i]}
    <ShadcnInput unstyled aria-label={["起卦丈","起卦尺","起卦寸","起卦物卦数","起卦方位数","起卦取数"][i]}
      type="number" value={o[key]} onChange={e=>update(key,Number(e.target.value))}/>
   </label>)}
   <label>静物性质<ShadcnInput unstyled aria-label="静物性质" value={o.kind} onChange={e=>update("kind",e.target.value)}/></label>
   <label>演数制式<ShadcnNativeSelect unstyled aria-label="策数轨数制式" value={o.yanshuFa} onChange={e=>update("yanshuFa",e.target.value)}>
    <option value="ce">策数</option><option value="gui">轨数</option>
   </ShadcnNativeSelect></label>
   <label>配卦方法<ShadcnNativeSelect unstyled aria-label="四位配卦系统" value={o.qiguaShu} onChange={e=>update("qiguaShu",e.target.value)}>
    <option value="xiantian">先天</option><option value="houtian">后天</option><option value="jiuchou">九畴</option>
   </ShadcnNativeSelect></label>
   <label>寄宫法<ShadcnNativeSelect unstyled aria-label="五十寄宫法" value={o.jiGongMode} onChange={e=>update("jiGongMode",e.target.value)}>
    <option value="ganrou">刚柔日动态</option><option value="wuGen">五寄艮</option><option value="wuKun">五寄坤</option>
   </ShadcnNativeSelect></label>
   <label>日干<ShadcnNativeSelect unstyled aria-label="寄宫日干" value={o.dayGan} onChange={e=>update("dayGan",e.target.value)}>
    {Array.from("甲乙丙丁戊己庚辛壬癸").map(x=><option key={x}>{x}</option>)}
   </ShadcnNativeSelect></label>
   <label>流派预设<ShadcnNativeSelect unstyled aria-label="皇极轨策流派预设" value={o.school}
    onChange={e=>applySchool(e.target.value)}>
    <option value="default">通用周易数</option><option value="meihua">梅花</option>
    <option value="zhouyishu">周易数</option><option value="dading">大定</option><option value="custom">自定义</option>
   </ShadcnNativeSelect></label>
   <label>数系<ShadcnNativeSelect unstyled aria-label="皇极数系" value={o.shuXi} onChange={e=>update("shuXi",e.target.value)}>
    <option value="zhouyi">周易数</option><option value="meihua">梅花</option>
   </ShadcnNativeSelect></label>
   <label>十应版本<ShadcnNativeSelect unstyled aria-label="十应名目" value={o.shiyingSet} onChange={e=>update("shiyingSet",e.target.value)}>
    <option value="xinyifawei">心易发微版</option><option value="meihua">梅花原书</option><option value="rizhen">日辰秘文</option>
   </ShadcnNativeSelect></label>
   <label><Checkbox aria-label="参神煞" checked={o.shuXi==="meihua"?false:o.shenSha}
     disabled={o.shuXi==="meihua"} onCheckedChange={checked=>update("shenSha",checked)}/>参神煞</label>
   <label><Checkbox aria-label="参时方" checked={o.shuXi==="meihua"?false:o.shiFang}
     disabled={o.shuXi==="meihua"} onCheckedChange={checked=>update("shiFang",checked)}/>参时方</label>
   <label>方位<ShadcnNativeSelect unstyled aria-label="所占方位" value={o.fangKey} onChange={e=>update("fangKey",e.target.value)}>
    {(["","N","S","E","W","NE","NW","SE","SW"] as const).map((x,i)=><option value={x} key={x}>{["未录","北","南","东","西","东北","西北","东南","西南"][i]}</option>)}
   </ShadcnNativeSelect></label>
   <label>月建支<ShadcnNativeSelect unstyled aria-label="断法月建地支" value={o.monthZhi} onChange={e=>update("monthZhi",e.target.value)}>
    {ZHI.map(x=><option key={x}>{x}</option>)}
   </ShadcnNativeSelect></label>
   <label>历年<ShadcnInput unstyled type="number" aria-label="历史值年" value={o.year} onChange={e=>update("year",Number(e.target.value))}/></label>
   <label>占事<ShadcnInput unstyled aria-label="占事描述" value={o.askEvent} onChange={e=>update("askEvent",e.target.value)}/></label>
   <label style={{minWidth:220}}>十应所见所闻（每行 key:内容；留空即未录）
    <ShadcnTextarea unstyled aria-label="三要十应人工记录" value={o.shiyingNotes} rows={3} placeholder="fang: 东方来人"
     onChange={e=>update("shiyingNotes",e.target.value)} style={{display:"block",width:"100%"}}/>
   </label>
   <label>大定六十甲子版本<ShadcnNativeSelect unstyled aria-label="大定数版本" value={o.dadingTable} onChange={e=>update("dadingTable",e.target.value)}>
    <option value="xinyifawei">心易发微本</option><option value="dading">大定本</option>
   </ShadcnNativeSelect></label>
   {o.pillars.map((pillar,i)=><label key={i}>{["年柱","月柱","日柱","时柱"][i]}
    <ShadcnInput unstyled aria-label={["大定年柱","大定月柱","大定日柱","大定时柱"][i]}
      value={pillar} onChange={e=>update("pillars",o.pillars.map((x,n)=>n===i?e.target.value:x) as Choice["pillars"])}/>
   </label>)}
   <ShadcnButton unstyled type="button" onClick={()=>void run()}>起卦 → 演数 → 大定</ShadcnButton>
  </div>
  {status&&<p role="status">{status}</p>}
  {data&&<div aria-label="皇极轨策完整演算结果">
   <h4>冻结本卦：{data.qi.up} / {data.qi.lo} · 第 {data.qi.dongYao} 爻动</h4>
   <ol>{(data.qi.steps||[]).map((step:any,i:number)=><li key={i}>{step.label}：{step.detail} → {step.value}</li>)}</ol>
   <h4>策轨演数：{data.yan.mode==="gui"?"轨数":"策数"} {data.yan.value}</h4>
   <p>身数 {data.yan.body}；取 {data.yan.parts?.kept}；体卦 {data.yan.tiGua}、用卦 {data.yan.yongGua}</p>
   <p>{data.yan.formula}</p>
   <ol>{(data.yan.siwei||[]).map((x:any,i:number)=><li key={i}>
    {x.wei}：{x.gua||"空"} {x.borrowed||x.guaBorrow||""}
   </li>)}</ol>
   <h4>互变错综</h4>
   <p>变卦：{data.bian.bian?.up}/{data.bian.bian?.lo}；互卦：{data.bian.hu?.shangHu}/{data.bian.hu?.xiaHu}</p>
   {data.ding?<section aria-label="皇极轨策大定四步验算">
    <h4>大定四柱定数：{data.ding.value}</h4>
    <ol>{(data.ding.steps||[]).map((x:any,i:number)=><li key={i}>{x.label}：{x.detail} → {Array.isArray(x.value)?x.value.join("、"):x.value}</li>)}</ol>
   </section>:<p>大定缺真实原始干支表项，已拒绝填造。</p>}
   {data.pan?.duan&&<section aria-label="皇极轨策断法全项">
    <h4>断法 · 体用生克、轻重次序及主客算</h4>
    <p>{data.pan.duan.tiYong?.key}：{data.pan.duan.tiYong?.duan}；
      主算 {data.pan.duan.zhuKe?.zhuSuan}，客算 {data.pan.duan.zhuKe?.keSuan} · {data.pan.duan.zhuKe?.sheng}</p>
    <ol>{(data.pan.duan.qingZhong?.rows||[]).map((r:any,i:number)=><li key={i}>
      {r.ying} · {r.gua} · {r.key}：{r.duan}
    </li>)}</ol>
    <p>终应：{data.pan.duan.qingZhong?.zhongYing}</p>
    <p>卦气：体 {data.pan.duan.guaQi?.ti?.qi||"未录"}，用 {data.pan.duan.guaQi?.yong?.qi||"未录"}</p>
    <p>四位空缺：{data.pan.duan.kongQue?.quan}</p>
   </section>}
   {data.pan?.ying&&<section aria-label="皇极轨策三要十应">
    <h4>三要十应 · {data.pan.ying.label} · 已录{data.pan.ying.recorded}/{data.pan.ying.total}</h4>
    <ol>{(data.pan.ying.items||[]).map((r:any,i:number)=><li key={i}>
      {r.label}：{r.gua||r.value||(r.missing?"未录":"")} {r.duan||r.note||""}
    </li>)}</ol>
   </section>}
   <section aria-label="皇极轨策时方及历史">
    <h4>时方、值年与辟卦</h4>
    <p>时方：{data.pan?.shiFang===null?"当前数系或选项不参时方":
     data.pan?.shiFang?.ying?data.pan.shiFang.ying.duan:"未录占者所在方位"}</p>
    {data.pan?.shiFang?.shenSha?.missing&&<p>时方神煞：古籍仅记名目、未收复原表，明确标缺，不臆造。</p>}
    <p>值年卦：{data.pan?.lishi?.zhiNian?.gua||"未匹配"}；
      辟卦：{data.pan?.lishi?.biGua?.gua||"未录"}</p>
   </section>
   {snapshot&&<section aria-label="皇极轨策AI结构化快照">
    <h4>排盘完整快照</h4>
    <ShadcnTextarea unstyled aria-label="结构化快照文本" readOnly value={snapshot} rows={14}
      style={{width:"100%",fontFamily:"monospace",fontSize:12}}/>
   </section>}
  </div>}
 </section>
}
