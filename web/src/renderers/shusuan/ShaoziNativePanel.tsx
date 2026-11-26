import { Table as SharedTable } from "@/components/ui/table";
import { Input as ShadcnInput } from "@/components/ui/input";
import { NativeSelect as ShadcnNativeSelect } from "@/components/ui/native-select";
import { Button as ShadcnButton } from "@/components/ui/button";
import {useEffect,useMemo,useRef,useState} from "react";
import {invokeChartRpc} from "../../platform/tauriBridge";
import {buildShaoziSnapshotText,saveShusuanSnapshot} from "../../ai/original/shusuan/index";
import {invalidateTechniqueSnapshot} from "../../ai/techniqueSnapshots";
import {registerShuSuanSchoolModel} from "./snapshotModels";
import {shaoziModelFromNative} from "../../ai/original/shusuan/adapters-b";
import {deriveShuSuanLocalCalendar} from "./shusuanLocalCalendar";
import {checkedShaoziNatal} from "../../platform/shusuan/shaoziNatal";

/**
 * 邵子神数（神数正传 · 邵子流派）原生本命面板。
 *
 * 只消费 `shusuan/shaozi-natal` 与 `shusuan/shaozi-foundations` 的星阙原版
 * Rust 实算输出：五步基础（先天/天命/地命/人命/后天）、六爻装卦、本命四类
 * （性情/祖业/财运/职业）与原版条文。
 * 输入取自 chart.params 的 Rust 原版入参（四柱/性别/父母年龄/农历/闰月/元运），
 * 缺失字段一律显示「未取数」，绝不以示例值代替；未连接原生后端时不发起计算。
 */
type ChartProps={params?:unknown;result?:unknown};
type ShaoziInputs={
  pillars:[string,string,string,string];
  gender:""|"男"|"女";
  fatherAge:string;
  motherAge:string;
  lunarMonth:string;
  lunarDay:string;
  isLeapMonth:""|"no"|"yes";
  yuan:""|"shang"|"zhong"|"xia";
};
type MingCount={q:number;r:number;num:number;special?:boolean};
type VerseText={num:number|null;text:string|null};
type Verses=Record<string,VerseText>;
type BenmingCategory=Record<string,unknown>|null;
type YaoRow=Record<string,unknown>&{
  pos?:number;yin?:boolean;moving?:boolean;zhi?:string;wuxing?:string;
  liuqin?:string;shiYing?:string;gz?:string;isShen?:boolean;
  fushen?:{zhi?:string;wuxing?:string;liuqin?:string}|null;
};
type Dress={gua?:{name?:string};yaos?:YaoRow[];palace?:string;
  palaceType?:{type?:string;shi?:number;ying?:number;palace?:string}};
type NatalReading={
  school?:string;xianTian?:Record<string,unknown>;
  tianMing?:MingCount;diMing?:MingCount;renMing?:Record<string,unknown>;
  dress?:Dress;benming?:Record<string,BenmingCategory>|null;notes?:string[];
};
type NatalOut={reading:NatalReading;verses:Verses};
type FoundationsResult={
  xianTian:Record<string,unknown>;tianMing:MingCount;diMing:MingCount;
  renMing:Record<string,unknown>;houTian:Record<string,unknown>|null;
  najia:string[]|null;
};

const CATEGORIES=["性情","祖业","财运","职业"] as const;
const PILLAR_NAMES=["年柱","月柱","日柱","时柱"] as const;
const PILLAR_KEYS=["year","month","day","hour"] as const;
const YAO_NAMES=["初爻","二爻","三爻","四爻","五爻","六爻"];
const GAN="甲乙丙丁戊己庚辛壬癸";
const ZHI="子丑寅卯辰巳午未申酉戌亥";
const paneStyle={padding:16,borderRadius:14,
  border:"1px solid var(--xq-separator,rgba(128,128,128,.22))",
  background:"var(--xq-secondary-system-background,rgba(80,80,110,.08))"} as const;
const gridStyle={display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(130px,1fr))",gap:10} as const;
const controlStyle={display:"grid",gap:4,fontSize:12.5} as const;
const noteStyle={fontSize:12.5,lineHeight:1.6,color:"var(--xq-secondary-label,rgba(100,100,110,.95))"} as const;

function obj(x:unknown):Record<string,any>{
  return x!==null&&typeof x==="object"&&!Array.isArray(x)?x as Record<string,any>:{};
}
function isRec(x:unknown):boolean{
  return x!==null&&typeof x==="object"&&!Array.isArray(x);
}
function isInt(x:unknown):x is number{return typeof x==="number"&&Number.isInteger(x);}
function isStr(x:unknown):x is string{return typeof x==="string"&&x.length>0;}
function isGz(x:unknown):x is string{
  return typeof x==="string"&&x.length===2&&GAN.includes(x[0]!)&&ZHI.includes(x[1]!);
}
function lines6(x:unknown):boolean{
  return Array.isArray(x)&&x.length===6&&x.every(v=>v===0||v===1);
}
function mingCountOk(x:unknown):boolean{
  const m=obj(x);return isInt(m.num)&&isInt(m.q)&&isInt(m.r);
}
function show(v:unknown,fallback="未取数"):string{
  if(typeof v==="string"&&v.length>0)return v;
  return typeof v==="number"&&Number.isFinite(v)?String(v):fallback;
}
function msg(e:unknown):string{
  return e instanceof Error?e.message:String(e||"原生邵子神数计算失败");
}

/** 从 chart.params 读取 Rust 原版入参；缺失/不合法一律留空（显示未取数，不补造）。 */
export function readShaoziInputs(input:unknown):ShaoziInputs{
  const p=obj(input);
  const arr=Array.isArray(p.pillars)&&p.pillars.length===4?p.pillars:null;
  const fromPillars=isRec(p.pillars)?obj(p.pillars):{};
  const four=obj(p.fourPillars);
  const cell=(v:unknown):string=>{
    if(typeof v==="string")return v.trim();
    const r=obj(v);
    for(const key of ["ganzhi","gz","value"]){
      if(typeof r[key]==="string")return String(r[key]).trim();
    }
    return "";
  };
  const pillarAt=(i:number):string=>{
    if(arr)return cell(arr[i]);
    const direct=cell(fromPillars[PILLAR_KEYS[i]!]);
    return direct||cell(four[PILLAR_KEYS[i]!]);
  };
  const digits=(v:unknown,min:number,max:number):string=>{
    const n=typeof v==="number"?v:
      typeof v==="string"&&/^\d{1,4}$/.test(v.trim())?Number(v.trim()):NaN;
    return Number.isInteger(n)&&n>=min&&n<=max?String(n):"";
  };
  const rawGender=typeof p.gender==="string"?p.gender.trim().toLowerCase():p.gender;
  const gender:""|"男"|"女"=
    rawGender==="male"||rawGender==="男"||p.gender===1||p.gender==="1"?"男":
    rawGender==="female"||rawGender==="女"||p.gender===0||p.gender==="0"?"女":"";
  const leap=p.isLeapMonth==="true"?true:p.isLeapMonth==="false"?false:p.isLeapMonth;
  const rawYuan=typeof p.yuan==="string"?p.yuan.trim():"";
  const yuan:""|"shang"|"zhong"|"xia"=
    rawYuan==="shang"||rawYuan==="zhong"||rawYuan==="xia"?rawYuan:"";
  return {
    pillars:[pillarAt(0),pillarAt(1),pillarAt(2),pillarAt(3)],
    gender,
    fatherAge:digits(p.fatherAge,1,130),
    motherAge:digits(p.motherAge,1,130),
    lunarMonth:digits(p.lunarMonth,1,12),
    lunarDay:digits(p.lunarDay,1,30),
    isLeapMonth:leap===true?"yes":leap===false?"no":"",
    yuan,
  };
}

export interface ShaoziPrefill {
  inputs: ShaoziInputs;
  /** 至少一柱来自本地历法（而非 chart.params 显式入参） */
  pillarsDerived: boolean;
  /** 农历月/日/闰月至少一项来自本地历法 */
  lunarDerived: boolean;
  /** 时区未提供，本地引擎按默认 +08:00 换算 */
  zoneDefaulted: boolean;
  /** 本地历法失败原因；为空表示可推导字段均已取得 */
  error: string;
}

/**
 * 邵子入参预填：
 *  - chart.params 的显式原版入参逐字段优先（绝不覆盖用户/调用方显式值）；
 *  - 空缺字段由本地八字历法引擎（offlineBazi，原版原版对拍）按 date/time/zone 推导；
 *  - 父龄/母龄无历法来源，保持空；元运原版是手选项，也无历法来源，保持空。
 */
export function buildShaoziPrefill(
  input: unknown,
  fallbackGender?: "male" | "female",
  dateStr?: string,
  timeStr?: string,
): ShaoziPrefill {
  const params = obj(input);
  const explicit = readShaoziInputs(params);
  const local = deriveShuSuanLocalCalendar({
    ...params,
    // 以面板当前可见的出生时刻为准（其初值/联动均来自 chart.params），
    // 避免左栏改时刻后预填与「档案出生时刻」显示分叉。
    date: dateStr || params.date || "",
    time: timeStr || params.time || "",
  });
  let pillarsDerived = false;
  const pillars = PILLAR_KEYS.map((key, index) => {
    const value = explicit.pillars[index];
    if (value) return value;
    const derived = local.pillars[key];
    if (derived) {
      pillarsDerived = true;
      return derived;
    }
    return "";
  }) as [string, string, string, string];
  const gender: ShaoziInputs["gender"] = explicit.gender
    || (fallbackGender === "female" ? "女" : fallbackGender === "male" ? "男" : "");
  let lunarDerived = false;
  const lunarMonth = explicit.lunarMonth || (local.lunar ? String(local.lunar.month) : "");
  const lunarDay = explicit.lunarDay || (local.lunar ? String(local.lunar.day) : "");
  const isLeapMonth: ShaoziInputs["isLeapMonth"] = explicit.isLeapMonth
    || (local.lunar ? (local.lunar.leap ? "yes" : "no") : "");
  if ((!explicit.lunarMonth && lunarMonth) || (!explicit.lunarDay && lunarDay)
    || (!explicit.isLeapMonth && isLeapMonth)) {
    lunarDerived = true;
  }
  return {
    inputs: {
      pillars,
      gender,
      fatherAge: explicit.fatherAge,
      motherAge: explicit.motherAge,
      lunarMonth,
      lunarDay,
      isLeapMonth,
      // 元运无历法推导来源：只认显式入参，保持原版手选语义。
      yuan: explicit.yuan,
    },
    pillarsDerived,
    lunarDerived,
    zoneDefaulted: local.zoneDefaulted,
    error: local.error,
  };
}

/** 校验 shusuan/shaozi-natal 星阙原版返回；结构不完整即拒绝，绝不用伪结果冒充。 */
export function checkedNatal(raw:unknown):NatalOut{
  return checkedShaoziNatal(raw) as NatalOut;
}

/** 校验 shusuan/shaozi-foundations 星阙原版返回。 */
function checkedFoundations(raw:unknown):FoundationsResult{
  const e=obj(raw),res=obj(e.Result),xt=obj(res.xianTian);
  const ht=res.houTian===null||res.houTian===undefined?null:obj(res.houTian);
  const najia=res.najia===undefined?null:res.najia;
  const bad=e.ResultCode!==0||e.completeShusuanReportAvailable!==false
    ||res.completeReportAvailable!==false
    ||!(xt.gua===null||isStr(xt.gua))||!lines6(xt.lines)
    ||!mingCountOk(res.tianMing)||!mingCountOk(res.diMing)||!isRec(res.renMing)
    ||(ht!==null&&(!isStr(ht.gua)||!isInt(ht.dongYao)||!isStr(ht.bianGua)
      ||!lines6(ht.lines)))
    ||!(najia===null||(Array.isArray(najia)&&najia.length===6
      &&najia.every(v=>typeof v==="string")));
  if(bad)throw new Error("邵子神数原生基础盘返回结构不完整，拒绝显示伪基础盘");
  return res as FoundationsResult;
}

function yuanLabel(yuan:ShaoziInputs["yuan"]):string{
  return yuan==="shang"?"上元":yuan==="zhong"?"中元":yuan==="xia"?"下元":"未取数";
}
function categoryDetails(cat:string,v:Record<string,unknown>):string[]{
  const parts:string[]=[];
  if(cat==="性情"&&isStr(v.yaoName))parts.push(`爻位 ${v.yaoName}`);
  if(cat==="职业"&&isStr(v.posName))parts.push(`爻位 ${v.posName}`);
  if(isStr(v.sound))parts.push(`音 ${v.sound}`);
  if(isStr(v.gua))parts.push(`卦 ${v.gua}`);
  if(isStr(v.guizangGua))parts.push(`归藏 ${v.guizangGua}`);
  return parts;
}

// 契约盘结论（/shaozi/pan 的 result.basic 与 result.shaozi）：直出后端原值，不重算、不补造条文。
function ShaoziContractPan({result}:{result:unknown}){
  const r=obj(result);
  const basic=obj(r.basic);
  const pan=obj(r.shaozi);
  const full=obj(r.full), key=obj(full.key), fullInput=obj(full.input);
  const rows:[string,string][]=[
    ["年柱",show(basic.year_gz)],
    ["月柱",show(basic.month_gz)],
    ["日柱",show(basic.day_gz)],
    ["时柱",show(basic.hour_gz)],
    ["卦名",show(basic.gua_name)],
    ["集别",show(basic.collection)],
    ["条文号",show(pan.tiaowenId??basic.tiaowen_id)],
    ["条文",show(basic.tiaowen_text??pan.tiaowenText)],
    ["刻数",show(r.ke)],
    ["64钥匙细调",r.useKey === true ? "启用" : r.useKey === false ? "关闭" : "未取数"],
    ["时辰键",show(fullInput.ke)],
  ];
  const present=rows.some(([,value])=>value!=="未取数");
  if(!present) return <section aria-label="邵子盘结论" data-testid="shaozi-pan-degrade" style={paneStyle}>
    <h3 style={{marginTop:0}}>盘面结论</h3>
    <p role="status">未取数：本次盘面结果没有 shaozi.pan 段（result.basic / result.shaozi），下方只显示原生 RPC 实算；不补造条文。</p>
  </section>;
  return <section aria-label="邵子盘结论" data-testid="shaozi-pan-conclusion" style={paneStyle}>
    <h3 style={{marginTop:0}}>盘面结论</h3>
    <dl style={gridStyle}>
      {rows.map(([label,value])=><div key={label}>
        <dt style={{fontSize:12}}>{label}</dt>
        <dd style={{margin:0}}>{value}</dd>
      </div>)}
    </dl>
    {r.useKey === true && Object.keys(key).length > 0 && <section aria-label="64钥匙实算">
      <h4>64钥匙</h4>
      {([ ["名称", key["名稱"]], ["说明", key["說明"]], ["时辰信息", key["時辰資訊"]], ["运限信息", key["運限資訊"]] ] as [string,unknown][])
        .map(([label,value]) => <p key={label}><strong>{label}：</strong>{show(value)}</p>)}
    </section>}
  </section>;
}

export function ShaoziNativePanel({chart,dateStr,timeStr,gender,ke,useKey}:{
  chart:ChartProps;dateStr?:string;timeStr?:string;gender?:"male"|"female";ke?:string;useKey?:boolean;
}){
  // 「换盘键」只含影响预填的真实输入：换盘（参数变化）才重置；同一盘内用户手改不被覆盖。
  const chartKey=useMemo(()=>{
    const p=obj(chart.params);
    return JSON.stringify([
      p.date??"",p.time??"",p.zone??"",
      p.lon??p.longitude??"",p.lat??p.latitude??"",
      p.gender??"",p.pillars??p.fourPillars??null,
      p.fatherAge??"",p.motherAge??"",
      p.lunarMonth??"",p.lunarDay??"",
      p.isLeapMonth??"",p.yuan??"",
      dateStr||"",timeStr||"",gender||"",
    ]);
  },[chart.params,dateStr,timeStr,gender]);
  const prefill=useMemo(
    ()=>buildShaoziPrefill(chart.params,gender,dateStr,timeStr),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [chartKey],
  );
  const [inputs,setInputsState]=useState<ShaoziInputs>(prefill.inputs);
  const requestEpoch=useRef(0);
  const [rawNative,setNative]=useState<NatalOut|null>(null);
  const [rawFoundations,setFoundations]=useState<FoundationsResult|null>(null);
  const [nativeKey,setNativeKey]=useState("");
  const currentKey=JSON.stringify([chartKey,inputs]);
  const currentKeyRef=useRef(currentKey);
  currentKeyRef.current=currentKey;
  const native=nativeKey===currentKey ? rawNative : null;
  const foundations=nativeKey===currentKey ? rawFoundations : null;
  const setInputs=(next:ShaoziInputs)=>{
    requestEpoch.current+=1;
    invalidateTechniqueSnapshot("shaozi");
    setBusy(false);
    setInputsState(next);
  };
  useEffect(()=>()=>{requestEpoch.current+=1},[]);
 // 正传汇总登记（task-25，只搬形状）：真实原生结果 + 面板真实输入 → 原版包装模型。
 // 模型不齐（缺 xianTian/input）时 register(null)=注销，绝不留旧模型冒充新盘。
 useEffect(() => {
   const model = shaoziModelFromNative(
     native as unknown as Record<string, any>,
     inputs as unknown as Record<string, any>,
   );
   registerShuSuanSchoolModel("shaozi", model);
   return () => registerShuSuanSchoolModel("shaozi", null);
 }, [native, inputs]);
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);

  // 换盘跟随新盘：chartKey 变 → 用新盘预填重置；同一盘内用户手改后 chartKey 不变 → 不覆盖。
  useEffect(()=>{setInputs(prefill.inputs);},[chartKey]);
  useEffect(()=>{
    setNative(null);setFoundations(null);setError("");
  },[inputs]);
  // 原版键 shaozi 的模块快照（task-24）：仅在**原生真实结果**到位后落库；
  // 文本由原版 buildSnapshotText 的逐字端口排版（ai/original/shusuan/index.ts 的 adapter → sections）。
  useEffect(()=>{
    const p=obj(chart.params), r=obj(chart.result);
    const sameDate=!dateStr || String(p.date??r.dateStr??"").replaceAll("/","-")===dateStr.replaceAll("/","-");
    const sameTime=!timeStr || String(p.time??r.timeStr??"").slice(0,5)===timeStr.slice(0,5);
    const sameGender=!gender || !p.gender || String(p.gender).toLowerCase()===gender;
    const sameOptions=(ke===undefined || r.ke===ke) && (useKey===undefined || r.useKey===useKey);
    const contractText=sameDate && sameTime && sameGender && sameOptions && typeof r.snapshot==="string" ? r.snapshot : "";
    const natalText=native ? buildShaoziSnapshotText(native,foundations) : "";
    const content=[contractText&&`【当前盘】\n${contractText}`,natalText&&`【独立本命计算】\n${natalText}`].filter(Boolean).join("\n\n");
    if(content) saveShusuanSnapshot("shaozi",()=>content);
    else invalidateTechniqueSnapshot("shaozi");
  },[native,foundations,chart.params,chart.result,dateStr,timeStr,gender,ke,useKey]);

  const missing:string[]=[];
  const invalid:string[]=[];
  PILLAR_NAMES.forEach((name,i)=>{
    if(!inputs.pillars[i])missing.push(name);
    else if(!isGz(inputs.pillars[i]))invalid.push(name);
  });
  if(!inputs.gender)missing.push("性别");
  if(!inputs.fatherAge)missing.push("父龄");
  else if(Number(inputs.fatherAge)<1||Number(inputs.fatherAge)>130)invalid.push("父龄");
  if(!inputs.motherAge)missing.push("母龄");
  else if(Number(inputs.motherAge)<1||Number(inputs.motherAge)>130)invalid.push("母龄");
  if(!inputs.lunarMonth)missing.push("农历月");
  else if(Number(inputs.lunarMonth)<1||Number(inputs.lunarMonth)>12)invalid.push("农历月");
  if(!inputs.lunarDay)missing.push("农历日");
  else if(Number(inputs.lunarDay)<1||Number(inputs.lunarDay)>30)invalid.push("农历日");
  const ready=missing.length===0&&invalid.length===0;
  const calendarInputsReady=PILLAR_KEYS.every((_,i)=>isGz(inputs.pillars[i]))
    &&Boolean(inputs.lunarMonth)&&Boolean(inputs.lunarDay)&&Boolean(inputs.isLeapMonth);

  const setPillar=(i:number,value:string)=>{
    const next=inputs.pillars.slice() as [string,string,string,string];
    next[i]=value.trim();
    setInputs({...inputs,pillars:next});
  };
  const run=async()=>{
    const id=++requestEpoch.current, sourceKey=currentKey;
    setNative(null);setFoundations(null);setNativeKey("");setError("");
    invalidateTechniqueSnapshot("shaozi");
    if(!ready){
      setError(`未取数：${[...missing,...invalid].join("、")}；这些是 Rust 原生入参，缺失或非法时不会以示例值代替。`);
      return;
    }
    const params={
      pillars:[...inputs.pillars],
      gender:inputs.gender,
      fatherAge:Number(inputs.fatherAge),
      motherAge:Number(inputs.motherAge),
      lunarMonth:Number(inputs.lunarMonth),
      lunarDay:Number(inputs.lunarDay),
      ...(inputs.isLeapMonth?{isLeapMonth:inputs.isLeapMonth==="yes"}:{}),
      ...(inputs.yuan?{yuan:inputs.yuan}:{}),
    };
    setBusy(true);
    try{
      const [natalRaw,foundationsRaw]=await Promise.all([
        invokeChartRpc<unknown>("shusuan/shaozi-natal",{params}),
        invokeChartRpc<unknown>("shusuan/shaozi-foundations",{params}),
      ]);
      const nextNative=checkedNatal(natalRaw);
      const nextFoundations=checkedFoundations(foundationsRaw);
      if(id!==requestEpoch.current || sourceKey!==currentKeyRef.current)return;
      setNative(nextNative);
      setFoundations(nextFoundations);
      setNativeKey(sourceKey);
    }catch(e){
      if(id===requestEpoch.current && sourceKey===currentKeyRef.current)setError(msg(e));
    }finally{
      if(id===requestEpoch.current && sourceKey===currentKeyRef.current)setBusy(false);
    }
  };

  const reading=native?.reading;
  const verses=native?.verses;
  const benming=reading?.benming??null;

  return <main className="horosa-kinastro-board" aria-label="邵子神数原生计算面板"
    style={{padding:16,display:"grid",gap:14,alignContent:"start"}}>
    <section style={paneStyle}>
      <h2 style={{marginTop:0}}>神数正传 · 邵子神数本命</h2>
      <p style={{fontSize:12.5,lineHeight:1.6}}>
        按五步基础（先天/天命/地命/人命/后天）→ 六爻装卦 → 本命四类
        （性情/祖业/财运/职业）实算，并附条文；全部取自 Rust 原生引擎，缺失字段显示未取数，不生成示例盘。
      </p>
      {dateStr&&<p style={noteStyle}>档案出生时刻：{dateStr} {timeStr||""}（仅作记录；邵子神数按下方入参实算）。</p>}
      <div style={gridStyle}>
        {PILLAR_NAMES.map((label,i)=><label key={label} style={controlStyle}>{label}
          <ShadcnInput unstyled aria-label={`邵子${label}`} maxLength={2} value={inputs.pillars[i]}
            placeholder="未取数" onChange={e=>setPillar(i,e.target.value)}/></label>)}
        <label style={controlStyle}>性别
          <ShadcnNativeSelect unstyled aria-label="邵子性别" value={inputs.gender}
            onChange={e=>setInputs({...inputs,gender:e.target.value as ShaoziInputs["gender"]})}>
            <option value="">未取数</option>
            <option value="男">男</option>
            <option value="女">女</option>
          </ShadcnNativeSelect></label>
        <label style={controlStyle}>父龄（1~130）
          <ShadcnInput unstyled aria-label="邵子父龄" type="number" min={1} max={130}
            value={inputs.fatherAge} placeholder="未取数"
            onChange={e=>setInputs({...inputs,fatherAge:e.target.value})}/></label>
        <label style={controlStyle}>母龄（1~130）
          <ShadcnInput unstyled aria-label="邵子母龄" type="number" min={1} max={130}
            value={inputs.motherAge} placeholder="未取数"
            onChange={e=>setInputs({...inputs,motherAge:e.target.value})}/></label>
        <label style={controlStyle}>农历月（1~12）
          <ShadcnInput unstyled aria-label="邵子农历月" type="number" min={1} max={12}
            value={inputs.lunarMonth} placeholder="未取数"
            onChange={e=>setInputs({...inputs,lunarMonth:e.target.value})}/></label>
        <label style={controlStyle}>农历日（1~30）
          <ShadcnInput unstyled aria-label="邵子农历日" type="number" min={1} max={30}
            value={inputs.lunarDay} placeholder="未取数"
            onChange={e=>setInputs({...inputs,lunarDay:e.target.value})}/></label>
        <label style={controlStyle}>闰月
          <ShadcnNativeSelect unstyled aria-label="邵子闰月" value={inputs.isLeapMonth}
            onChange={e=>setInputs({...inputs,isLeapMonth:e.target.value as ShaoziInputs["isLeapMonth"]})}>
            <option value="">未取数</option>
            <option value="no">非闰月</option>
            <option value="yes">闰月</option>
          </ShadcnNativeSelect></label>
        <label style={controlStyle}>元运
          <ShadcnNativeSelect unstyled aria-label="邵子元运" value={inputs.yuan}
            onChange={e=>setInputs({...inputs,yuan:e.target.value as ShaoziInputs["yuan"]})}>
            <option value="">未提供（引擎默认中元）</option>
            <option value="shang">上元</option>
            <option value="zhong">中元</option>
            <option value="xia">下元</option>
          </ShadcnNativeSelect></label>
      </div>
      {!ready&&<p role="status" aria-label="邵子入参状态" style={noteStyle}>
        {missing.length>0&&`未取数：${missing.join("、")}。`}
        {invalid.length>0&&`不合法：${invalid.join("、")}（四柱为干支二字，父龄/母龄 1~130，农历月 1~12，农历日 1~30）。`}
        {calendarInputsReady
          ? "四柱与农历（年柱、月柱、日柱、时柱、农历月、农历日、闰月）已就绪：显式入参优先，空缺由本地八字历法引擎预填；父龄、母龄无历法来源，需补录。"
          : `四柱/农历未就绪：${prefill.error||"仍需补录"}；父龄、母龄仍需手填。`}
        这些字段是 Rust 原生入参，缺失或非法时不会以示例值代替。
      </p>}
      {(prefill.pillarsDerived||prefill.lunarDerived)&&<p style={noteStyle}>
        预填来源：本地八字历法
        {prefill.zoneDefaulted?"；时区未提供，按默认 +08:00 换算":""}）。手动修改后本次不再被预填覆盖；换盘时随新盘重新预填。
      </p>}
      {!inputs.isLeapMonth&&<p style={noteStyle}>闰月未取数：不发送该字段，由 Rust 入参默认按非闰月处理。</p>}
      {!inputs.yuan&&<p style={noteStyle}>元运无历法推导来源（本端为手选项），保持未选；不发送该字段时由 Rust 入参默认按中元处理。</p>}
      <ShadcnButton unstyled type="button" disabled={busy||!ready} onClick={()=>{void run();}}
        style={{marginTop:10,justifySelf:"start"}}>
        {busy?"Rust 原生计算中…":"使用 Rust 原生计算邵子神数"}
      </ShadcnButton>
    </section>
    {error&&<p role="alert" style={{color:"var(--xq-system-red)"}}>{error}</p>}
    <ShaoziContractPan result={chart.result}/>
    {foundations&&<section aria-label="邵子神数五步基础盘" style={paneStyle}>
      <h3 style={{marginTop:0}}>五步基础 · 本地实算</h3>
      <p>先天卦：{show(foundations.xianTian.gua)}；天数 {show(foundations.xianTian.tian)}，
        地数 {show(foundations.xianTian.di)}；天余 {show(foundations.xianTian.tianRem)}，
        地余 {show(foundations.xianTian.diRem)}；上卦 {show(foundations.xianTian.up)}，
        下卦 {show(foundations.xianTian.lo)}</p>
      <p>四柱：{inputs.pillars.map(p=>p||"未取数").join("　")}（{inputs.gender||"未取数"}）；
        父龄 {inputs.fatherAge||"未取数"}／母龄 {inputs.motherAge||"未取数"}；
        农历 {inputs.lunarMonth||"未取数"} 月 {inputs.lunarDay||"未取数"} 日
        {inputs.isLeapMonth==="yes"?"（闰月）":""}；元运 {yuanLabel(inputs.yuan)}</p>
      <p>天命数：{foundations.tianMing.num}；地命数：{foundations.diMing.num}；
        人命数：{isInt(foundations.renMing.num)?String(foundations.renMing.num):"未取数"}</p>
      <p>人命细目：{show(foundations.renMing.monthKey)} · 月卦 {show(foundations.renMing.gua)} ·
        日音 {show(foundations.renMing.sound)} · {show(foundations.renMing.dayName)}</p>
      <p>后天卦：{foundations.houTian
        ?`${show(foundations.houTian.gua)}；动爻第 ${show(foundations.houTian.dongYao)} 爻；变卦 ${show(foundations.houTian.bianGua)}`
        :"未取数（三命数未全，本端不生成后天卦）"}</p>
      <p>纳甲：{foundations.najia
        ?foundations.najia.map((gz,i)=>`${YAO_NAMES[i]||""}${gz}`).join("　")
        :"未取数"}</p>
    </section>}
    {reading&&<section aria-label="邵子神数本命装卦" style={paneStyle}>
      <h3 style={{marginTop:0}}>本命装卦 · 六爻</h3>
      {reading.dress&&Array.isArray(reading.dress.yaos)&&reading.dress.yaos.length===6
        ?<>
          <p>卦：{show(reading.dress.gua?.name)}；宫位：{show(reading.dress.palace)}
            {isStr(reading.dress.palaceType?.type)?`（${reading.dress.palaceType.type}）`:""}</p>
          <SharedTable density="compact" aria-label="邵子本命六爻装卦表" style={{width:"100%"}}>
            <thead><tr>
              <th>爻位</th><th>阴阳</th><th>六亲</th><th>地支</th><th>世应</th><th>动</th>
              <th>纳甲</th><th>伏神</th>
            </tr></thead>
            <tbody>{reading.dress.yaos.map(yao=>{
              const pos=isInt(yao.pos)&&yao.pos>=1&&yao.pos<=6?yao.pos:0;
              return <tr key={pos}>
                <td>{pos?YAO_NAMES[pos-1]:""}</td>
                <td>{yao.yin===true?"阴":yao.yin===false?"阳":""}</td>
                <td>{show(yao.liuqin,"")}</td>
                <td>{show(yao.zhi,"")}{isStr(yao.wuxing)?`（${yao.wuxing}）`:""}</td>
                <td>{show(yao.shiYing,"")}</td>
                <td>{yao.moving===true?"动":""}</td>
                <td>{show(yao.gz,"")}</td>
                <td>{yao.fushen?`${show(yao.fushen.liuqin,"")}${show(yao.fushen.zhi,"")}`:""}</td>
              </tr>;
            })}</tbody>
          </SharedTable>
        </>
        :<p>未取数：本命装卦未生成（见下方原生说明）。</p>}
    </section>}
    {reading&&<section aria-label="邵子神数本命四类条文" style={paneStyle}>
      <h3 style={{marginTop:0}}>本命四类 · 条文</h3>
      {benming&&isRec(benming)
        ?<div style={gridStyle}>
          {CATEGORIES.map(cat=>{
            const value=obj(benming[cat]);
            const verse=obj(verses?.[cat]);
            const isNull=benming[cat]===null||benming[cat]===undefined;
            const num=isNull?null:value.num;
            const details=isNull?[]:categoryDetails(cat,value);
            return <article key={cat} aria-label={`邵子本命${cat}`} style={paneStyle}>
              <span style={{fontSize:12}}>{cat}</span>
              <strong style={{display:"block"}}>{isInt(num)?`【${num}】`:"未取数"}</strong>
              <p style={{lineHeight:1.7}}>{isStr(verse.text)?verse.text
                :isInt(num)?"条文未取数":"未取数"}</p>
              {details.length>0&&<p style={noteStyle}>{details.join(" · ")}</p>}
            </article>;
          })}
        </div>
        :<p role="status">未取数：本命四类未生成（详见下方原生说明），不以示例条文代替。</p>}
      {Array.isArray(reading.notes)&&reading.notes.length>0
        &&<ul aria-label="邵子原生说明" style={noteStyle}>
          {reading.notes.map((n,i)=><li key={i}>{n}</li>)}
        </ul>}
    </section>}
    <p style={{fontSize:12,color:"var(--xq-secondary-label,rgba(100,100,110,.95))"}}>
      本面板仅呈现 Rust 实算输出（五步基础、装卦、本命四类与条文）；
      寿元、岁运等其余分支尚未接入（completeShusuanReportAvailable=false），不显示模拟盘。
    </p>
  </main>;
}
