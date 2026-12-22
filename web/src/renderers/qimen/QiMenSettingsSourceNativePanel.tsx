import { NativeSelect as ShadcnNativeSelect } from "@/components/ui/native-select";
import { Input as ShadcnInput } from "@/components/ui/input";
import { Button as ShadcnButton } from "@/components/ui/button";
import {useEffect,useMemo,useRef,useState} from "react";
import {invokeUniversalBackendRpc} from "../../platform/tauriBridge";
import {ToastNotice} from "../../components/shared/ToastHost";
import {readJsonStorage,writeJsonStorage} from "../shared/rendererStorage";
import type {PalaceEvaluation} from "./qimenEvaluator";
import {asQimenPan,readPanGanZhi} from "./qimenTypes";
interface WangShuaiPalaceItem{palaceName?:string;starWangShuai?:string;doorWangShuai?:string;tianGanWangShuai?:string;diGanWangShuai?:string;gongWangShuai?:string}
type Result={darkGans:Record<string,Record<string,string>>;activeDarkGans:Record<string,string>|null;darkBranches:Record<string,string>;
 jiGong:string;wangShuai:null|{monthBranch:string;monthElem:string;palaces:WangShuaiPalaceItem[]};shuzi:null|{digits:string;gong:number;gua:string;direction:string};
 route:{backend:boolean;local:boolean;overrides:string[];needJieqiSeed:boolean;seedYears:number[];seedSignature:string};
 qiju:{usesJieqi:boolean;options:{value:string;label:string}[];selectValue:string}};
const labels:Record<string,string>={off:"关闭",dipan:"八门取地盘",zhishi_fei:"值使飞布",zhishi_zhuan:"值使转布",manpan_fei:"满盘旋转飞·值符宫",manpan_fei_wu:"满盘旋转飞·戊宫"};
const palace:Record<string,number>={"巽":1,"離":2,"离":2,"坤":3,"震":4,"中":5,"兌":6,"兑":6,"艮":7,"坎":8,"乾":9};
const gans="甲乙丙丁戊己庚辛壬癸";
const key="xuanyu.qimen-settings-source-options.v1";
const defaults={yy:"阳",anGanMode:"dipan",jiGongMode:"kun",jieqi:"立春",paiPanType:"3",school:"转盘",qijuMethod:"zhirun",shiGan:"",shuziNumber:"",year:"2026"};
function saved(){const j=readJsonStorage<Record<string,string>|null>(key,null);return j&&typeof j==="object"?j:{}}
function norm(p:string){return p==="離"?"离":p==="兌"?"兑":p}
export function QiMenSettingsSourceNativePanel({evaluations,pan:rawPan}:{evaluations:PalaceEvaluation[];pan?:unknown}){
 const [cfg,setCfg]=useState<Record<string,string>>(()=>({...defaults,...saved()}));
 const [result,setResult]=useState<Result|null>(null),[status,setStatus]=useState("");
 const [notice,setNotice]=useState<{text:string;tone:"success"|"danger"}|null>(null);
 const change=(n:string,value:string)=>{setCfg(v=>({...v,[n]:value}));setResult(null);setStatus("")};
 const rows=useMemo(()=>evaluations.filter(x=>palace[x.pKey]>0),[evaluations]);
 const parsedPan=asQimenPan(rawPan);
 const originalPan=parsedPan&&Array.isArray(parsedPan.cells)?parsedPan:null;
 const gz=readPanGanZhi(originalPan??undefined)||{};
 const actualShi=typeof gz.time==="string"&&gans.includes(gz.time[0])?gz.time[0]:"";
 const realBranchValid=typeof gz.time==="string"&&Array.from(gz.time).length===2&&gans.includes(gz.time[0])&&"子丑寅卯辰巳午未申酉戌亥".includes(gz.time[1])&&gans.indexOf(gz.time[0])%2==="子丑寅卯辰巳午未申酉戌亥".indexOf(gz.time[1])%2;
 const realMonthValid=typeof gz.month==="string"&&Array.from(gz.month).length===2&&"子丑寅卯辰巳午未申酉戌亥".includes(gz.month[1]);
 const shiGan=cfg.shiGan||actualShi;
 const dipanGua=Object.fromEntries(rows.map(x=>[norm(x.pKey),x.di||""]));
 const menGua=Object.fromEntries(rows.map(x=>[norm(x.pKey),x.men||""]));
 const zhiShi=norm(rows.find(x=>x.isZS)?.pKey||"中");
 const ctx={yy:cfg.yy,shiGan,zhishiGong:zhiShi,jiGong:cfg.jiGongMode==="gen"?"艮":"坤",dipanGua,menGua};
 const options={paiPanType:Number(cfg.paiPanType),school:cfg.school,qijuMethod:cfg.qijuMethod,
  anGanMode:cfg.anGanMode,jiGongMode:cfg.jiGongMode,jieqi:cfg.jieqi,shuziNumber:cfg.shuziNumber,year:Number(cfg.year),seeds:{}};
 const fingerprint=JSON.stringify([rows,originalPan,cfg,ctx]);
 const current=useRef("");current.current=fingerprint;
 useEffect(()=>{setStatus("");setResult(null)},[fingerprint]);
 const calculate=async()=>{
  setStatus("");setResult(null);
  if(rows.length<8){setStatus("当前盘面不足八宫，暂无法推算暗干。");return}
  if(shiGan.length!==1||!gans.includes(shiGan)){setStatus("必须提供真实时干，或者明确输入试算时干（甲至癸）。");return}
  const at=current.current;
  try{
   const res=await invokeUniversalBackendRpc<{ResultCode:number;Result:Result;fullQimenModuleAvailable:false}>(
    "dunjia/settings-source-native",{method:"fullSettingsBatch",args:[originalPan,options,ctx]});
   if(at!==current.current)return;
   if(!res||res.ResultCode!==0||res.fullQimenModuleAvailable!==false||!res.Result?.darkGans||!res.Result.route)throw Error("暗干推算结果暂未完整生成，请重试");
   setResult(res.Result);
   setStatus(originalPan?"参数试算已完成：基于九宫盘面与当前试算选项计算。":"已根据当前显示的九宫要素完成试算；缺原盘暂不生成旺衰和暗支。");
  }catch(e){if(at===current.current)setStatus(e instanceof Error?e.message:String(e))}
 };
 const save=()=>setNotice(writeJsonStorage(key,cfg)?{text:"试算参数已在本机保存，不覆盖主盘设置。",tone:"success"}:{text:"本机保存失败。",tone:"danger"});
 const restore=()=>{setCfg({...defaults,...saved()});setResult(null);setNotice({text:"已重新读取本机设置。",tone:"success"})};
 const select=(id:string,name:string,choices:{value:string;label:string}[])=>
  <label>{name} <ShadcnNativeSelect unstyled aria-label={name} value={cfg[id]} onChange={e=>change(id,e.target.value)}>
   {choices.map(x=><option key={x.value} value={x.value}>{x.label}</option>)}</ShadcnNativeSelect></label>;
 const opt=(values:string[])=>values.map(v=>({value:v,label:v}));
 const jieqi=("立春雨水惊蛰春分清明谷雨立夏小满芒种夏至小暑大暑立秋处暑白露秋分寒露霜降立冬小雪大雪冬至小寒大寒".match(/../g)||[]);
 return <section aria-label="奇门暗干与起局参数试算" style={{padding:12,borderTop:"1px solid var(--xy-border)",marginTop:12}}>
  <ToastNotice message={notice?.text??""} tone={notice?.tone??"success"} onConsumed={()=>setNotice(null)} />
  <h4>暗干、寄宫、旺衰与起局参数</h4>
  <p>直接使用本页已有九宫展示值和原始盘。独立参数试算不更改主盘，也不将缺失月令或四柱推测成真实盘。</p>
  <div style={{display:"flex",flexWrap:"wrap",gap:12}}>
   {select("yy","阴阳遁",opt(["阳","阴"]))}
   {select("anGanMode","暗干法",Object.entries(labels).map(([value,label])=>({value,label})))}
   {select("jiGongMode","中宫寄宫",[{value:"kun",label:"恒寄坤"},{value:"gen",label:"恒寄艮"},{value:"yang_gen_yin_kun",label:"阳艮阴坤"},{value:"siwei",label:"四立寄宫"},{value:"bajie",label:"八节寄宫"}])}
   {select("jieqi","节气",opt(jieqi))}
   {/* 盘家取值显式写出，不再靠数组下标：此前 `["年家",…,"综合","金函"].map((label,i)=>({value:String(i)}))`
       把「综合」映射成 5、金函映射成 6，而 Rust 原生路径对 5 是明确拒绝的（「综合模式未校准」），
       等于给了一个必然报错的选项。现与排盘下拉同源：6 项，不含综合。 */}
   {select("paiPanType","排盘家",[{value:"0",label:"年家"},{value:"1",label:"月家"},{value:"2",label:"日家"},{value:"3",label:"时家"},{value:"4",label:"刻家"},{value:"6",label:"金函"}])}   {select("school","盘式",opt(["转盘","飞盘","混合"]))}
   {select("qijuMethod","起局法",[{value:"zhirun",label:"置闰/本家默认"},{value:"chaibu",label:"拆补"},{value:"maoshan",label:"茅山"},{value:"wurun",label:"无闰"},{value:"shuzi",label:"阴盘报数"}])}
   <label>时干 <ShadcnInput unstyled aria-label="奇门试算时干" size={3} maxLength={1} value={shiGan} onChange={e=>change("shiGan",e.target.value)}/></label>
   <label>报数 <ShadcnInput unstyled aria-label="奇门试算报数" size={12} value={cfg.shuziNumber} onChange={e=>change("shuziNumber",e.target.value)}/></label>
   <label>种子年份 <ShadcnInput unstyled aria-label="奇门试算种子年份" size={7} value={cfg.year} onChange={e=>change("year",e.target.value)}/></label>
  </div>
  <div style={{display:"flex",gap:8,marginTop:12,flexWrap:"wrap"}}>
   <ShadcnButton unstyled type="button" onClick={()=>void calculate()}>计算暗干与起局参数</ShadcnButton>
   <ShadcnButton unstyled type="button" onClick={save}>保存试算参数</ShadcnButton>
   <ShadcnButton unstyled type="button" onClick={restore}>读取本机试算参数</ShadcnButton>
  </div>
  {status&&<p role="status">{status}</p>}
  {result&&<div aria-label="奇门参数试算结果">
   <p>起局：{result.qiju.usesJieqi?"时／刻家节气法":"本家默认／报数"}</p>
   <p>中宫寄宫：{result.jiGong}；报数用神：{result.shuzi?String(result.shuzi.gong)+"宫 "+result.shuzi.gua+"·"+result.shuzi.direction:"未提供数字"}</p>
   <p>暗干法：{labels[cfg.anGanMode]}；月令旺衰：{realMonthValid&&result.wangShuai?.monthElem?result.wangShuai.monthBranch+"·"+result.wangShuai.monthElem:"缺真实月柱，不作实际旺衰判读"}</p>
   <div aria-label="奇门暗干明细">{Object.entries(result.activeDarkGans||{}).map(([name,stem])=><p key={name}>{name}宫暗干：{stem}{realBranchValid?"，暗支 "+(result.darkBranches[name]||"—"):"（缺真实时柱不标暗支）"}</p>)}</div>
   {realMonthValid&&result.wangShuai?.monthElem&&result.wangShuai?.palaces?.length?<details><summary>八宫星门天地干旺相休囚死</summary>
    {result.wangShuai.palaces.map((v,i)=><p key={i}>{v.palaceName}宫：星{v.starWangShuai} · 门{v.doorWangShuai} · 天干{v.tianGanWangShuai} · 地干{v.diGanWangShuai} · 宫{v.gongWangShuai}</p>)}
   </details>:null}
  </div>}
 </section>;
}
