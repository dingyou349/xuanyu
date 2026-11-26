import { sourceSignature } from "../../ai/sourceIdentity";
import { invalidateTechniqueSnapshot } from "../../ai/techniqueSnapshots";
import { NumericTimeBasisSelect } from "../../components/time/CivilTimeControls";
import { Input as ShadcnInput } from "@/components/ui/input";
import { Button as ShadcnButton } from "@/components/ui/button";
import {useCallback,useEffect,useMemo,useRef,useState} from "react";
import type React from "react";
import {XQSelect} from "../../components/xq-ui";
import {copyToClipboard,invokeChartRpc} from "../../platform/tauriBridge";
import {heluoSnapshotFromNative,saveShusuanBSnapshot} from "../../ai/original/shusuan/adapters-b";
import { DEFAULT_HELUO_SETTINGS, readHeluoAdvancedOptions, type HeluoAdvancedOptions, type HeluoSettings } from "./HeluoOptions";
import { HeluoReferenceInspector, HeluoReferenceMain } from "./HeluoReferenceView";
import { validHeluoHuangdiOffset } from "../../ai/heluoMountNative";

type FourPillars={year:string;month:string;day:string;hour:string};
type NativeEnvelope={ResultCode:number;Result:{
  reading:Record<string,any>;daYun:{all:Array<Record<string,any>>};
  selected:{selection:Record<string,any>;segment:Record<string,any>;
    years:Array<Record<string,any>>;year:Record<string,any>;
    months:Array<Record<string,any>>;month:Record<string,any>;
    days:Array<Record<string,any>>;day:Record<string,any>};
  texts:Record<string,{gua:string;pos:number;source:Record<string,any>;yao:Record<string,any>}>;
  birth?:{fourPillars:FourPillars;rawParts:Record<string,unknown>;apparentParts:Record<string,unknown>;ganzhiYearBase:number;yearNaYin:string;yearNaYinElement:string};
  lunarInspection?:{
    gregorianDate:string;zone:string;lunarYear:number;lunarMonth:number;lunarDay:number;
    isLeap:boolean;monthLength:number;isSmallMonth:boolean;
    lunarYearText:string;lunarMonthText:string;lunarDayText:string;
    source:string;heLuoIndexMapped:false
  }|null;
  solarTerm?:{term:string;houLabel:string;hg:string[];fh:string[];tuyong:boolean;quarter:string}|null;
  judgement?:Record<string,any>|null;
  analysisStatus?:"verified"|"outside_verified_solar_term_range_1801_2398"|"unsupported_nonstandard_zone"|"unsupported_nonstandard_birth_date";
  originalFullSnapshot?:string|null;
  completeShusuanReportAvailable:boolean
}};
export type HeluoResult = NativeEnvelope["Result"];

const STEMS="甲乙丙丁戊己庚辛壬癸";
const BRANCHES="子丑寅卯辰巳午未申酉戌亥";
const GANZHI=/^[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]$/u;
const KEYS=(["year","month","day","hour"] as const);
const NAMES={year:"年柱",month:"月柱",day:"日柱",hour:"时柱"};
const boxStyle={display:"grid",gap:12,padding:16,borderRadius:14,
  border:"1px solid var(--xq-separator,rgba(128,128,128,.2))",
  background:"var(--xq-secondary-system-background,rgba(80,80,110,.08))"} as const;
const controlStyle={display:"grid",gap:6};
const gridStyle={display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(150px,1fr))",gap:10};

function record(x:unknown):Record<string,unknown>{
  return x&&typeof x==="object"&&!Array.isArray(x)?x as Record<string,unknown>:{};
}
function validGz(value:string):boolean{
  return GANZHI.test(value)&&STEMS.indexOf(value[0])%2===BRANCHES.indexOf(value[1])%2;
}
function knownGz(value:unknown):string{
  if(typeof value==="string"&&validGz(value.trim())) return value.trim();
  const v=record(value);
  for(const key of ["ganzhi","gz","yearGz","value"]){
    if(typeof v[key]==="string"&&validGz(String(v[key])))return String(v[key]);
  }
  return "";
}
export function readHeluoFourPillars(chart:{params?:unknown;result?:unknown}):FourPillars{
  const p=record(chart.params),r=record(chart.result);
  const pools=[record(p.fourPillars),record(r.nativePillars),record(r.fourPillars),record(p.pillars)];
  const extracted={} as FourPillars;
  for(const key of KEYS){
    extracted[key]=pools.map(pool=>knownGz(pool[key])).find(Boolean)||"";
  }
  return extracted;
}
function errText(reason:unknown):string{
  return reason instanceof Error?reason.message:String(reason||"后端未返回有效结果");
}
function validateNative(envelope:NativeEnvelope,requireBirth=false):NativeEnvelope["Result"]{
  const e=record(envelope),out=record(e.Result);
  if(e.ResultCode!==0||out.completeShusuanReportAvailable!==false
    ||["xian","hou"].some(key=>{
      const gua=record(record(out.reading)[key]);
      return typeof gua.name!=="string"||!gua.name||!Array.isArray(gua.lines)
        ||gua.lines.length!==6||gua.lines.some((line:unknown)=>line!==0&&line!==1)
        ||!Number.isInteger(gua.yuan)||Number(gua.yuan)<1||Number(gua.yuan)>6;
    })
    ||!Array.isArray(record(out.daYun).all)
    ||(record(out.daYun).all as unknown[]).length!==12
    ||!Array.isArray(record(out.selected).years)||!Array.isArray(record(out.selected).months)
    ||!Array.isArray(record(out.selected).days)
    ||!record(out.selected).selection||!record(out.selected).day
    ||!record(out.texts).day||!record(out.texts).year
    ||(requireBirth&&(
      (["year","month","day","hour"] as const)
        .some(key=>!validGz(String(record(record(out.birth).fourPillars)[key]||"")))
      ||!Number.isInteger(record(out.birth).ganzhiYearBase)
      ||typeof record(out.birth).yearNaYin!=="string"
      ||!["金","木","水","火","土"].some(el=>
           String(record(out.birth).yearNaYin).endsWith(el)&&record(out.birth).yearNaYinElement===el)
      ||typeof out.analysisStatus!=="string"
      ||!["verified","outside_verified_solar_term_range_1801_2398",
          "unsupported_nonstandard_zone","unsupported_nonstandard_birth_date"].includes(String(out.analysisStatus))
      ||(out.analysisStatus==="verified"&&
          (record(record(out.judgement).extras).nayin!==record(out.birth).yearNaYinElement
           ||!record(out.solarTerm).term||!record(out.judgement).judge||!record(out.judgement).shiJi
           ||typeof out.originalFullSnapshot!=="string"
           ||!["[起命]","[先天卦·元堂爻辞]","[后天卦·元堂爻辞]",
             "[命运篇]","[起卦详情]","[大限·岁运]","[流年·岁运]","[断验]",
             "| 岁段 | 卦 | 爻 | 爻性 |","| 岁 | 年·干支 | 卦 | 爻 |"]
             .every(section=>String(out.originalFullSnapshot).includes(section))))
      ||!record(out.lunarInspection).gregorianDate
      ||(record(out.lunarInspection).heLuoIndexMapped!==false
          &&record(out.lunarInspection).gregorianDate!==undefined)
      ||(record(out.lunarInspection).gregorianDate!==undefined&&(
          !Number.isInteger(record(out.lunarInspection).monthLength)
          ||![29,30].includes(Number(record(out.lunarInspection).monthLength))
          ||!Number.isInteger(record(out.lunarInspection).lunarDay)
          ||Number(record(out.lunarInspection).lunarDay)<1
          ||Number(record(out.lunarInspection).lunarDay)>Number(record(out.lunarInspection).monthLength)
      ))
    ))){
      throw new Error("河洛原生接口返回结构不完整，已拒绝显示");
  }
  return envelope.Result;
}
export interface HeluoNativePeriodPanelProps{
  chart:{params?:unknown;result?:unknown;id?:string;calculationId?:string;kind?:string;name?:string};
  dateStr:string;timeStr?:string;gender:"male"|"female";ziShuMode:string;
  referenceLayout?:boolean;
  snapshotEnabled?:boolean;
  settings?:HeluoSettings;
  setSettings?:React.Dispatch<React.SetStateAction<HeluoSettings>>;
  onAdvancedChange?:(options:HeluoAdvancedOptions)=>void;
}
export function HeluoNativePeriodPanel({
  chart,dateStr,timeStr,gender,ziShuMode,referenceLayout=false,snapshotEnabled=true,settings:controlledSettings,setSettings:controlledSetSettings,onAdvancedChange
}:HeluoNativePeriodPanelProps){
  const chartPillars=useMemo(()=>readHeluoFourPillars(chart),[chart.params,chart.result]);
  const chartParams=record(chart.params);
  const initialAdvanced=readHeluoAdvancedOptions(chartParams);
  const chartPillarsKey=JSON.stringify(chartPillars);
  const advancedSourceKey=JSON.stringify(initialAdvanced);
  const chartSourceKey=JSON.stringify([chart.id,chart.calculationId,chart.kind,chart.name,dateStr,timeStr,chartPillarsKey]);
  const storedPillars=(options:HeluoAdvancedOptions):FourPillars=>({year:options.heluoYearPillar,
    month:options.heluoMonthPillar,day:options.heluoDayPillar,hour:options.heluoHourPillar});
  const [pillars,setPillars]=useState<FourPillars>(()=>initialAdvanced.heluoAdvanced&&initialAdvanced.heluoSourceMode==='manual'
    ?storedPillars(initialAdvanced):chartPillars);
  const [inspectionDate,setInspectionDate]=useState(dateStr);
  const [sourceMode,setSourceMode]=useState<"birth"|"manual">(
    ()=>initialAdvanced.heluoAdvanced?initialAdvanced.heluoSourceMode:
      !referenceLayout&&KEYS.every(k=>validGz(chartPillars[k]))?"manual":"birth");
  const [zone,setZone]=useState(initialAdvanced.heluoZone);
  const [solarMode,setSolarMode]=useState(initialAdvanced.heluoTimeAlg);
  const [longitude,setLongitude]=useState(initialAdvanced.heluoLongitude);
  const [latitude,setLatitude]=useState(initialAdvanced.heluoLatitude);
  const [after23,setAfter23]=useState(initialAdvanced.heluoAfter23NewDay);
  const [lateZi,setLateZi]=useState(initialAdvanced.heluoLateZiHourUseNextDay);
  const [southMonth,setSouthMonth]=useState(initialAdvanced.heluoSouthMonth);
  const [localSettings,setLocalSettings]=useState<HeluoSettings>(DEFAULT_HELUO_SETTINGS);
  const heluoSettings=controlledSettings||localSettings;
  const setHeluoSettings=controlledSetSettings||setLocalSettings;
  const {jiGongMode,zhiZunEnabled,pureGanKunVariant,liuNianStep2,huangdiOffset,liuYueMode,quHuaGong}=heluoSettings;
  const setOption=<K extends keyof HeluoSettings>(key:K,value:HeluoSettings[K])=>
    setHeluoSettings(current=>({...current,[key]:value}));
  const setJiGongMode=(v:string)=>setOption("jiGongMode",v);
  const setZhiZunEnabled=(v:boolean)=>setOption("zhiZunEnabled",v);
  const setPureGanKunVariant=(v:string)=>setOption("pureGanKunVariant",v);
  const setLiuNianStep2=(v:string)=>setOption("liuNianStep2",v);
  const setHuangdiOffset=(v:string)=>setOption("huangdiOffset",v);
  const setLiuYueMode=(v:string)=>setOption("liuYueMode",v);
  const setQuHuaGong=(v:string)=>setOption("quHuaGong",v);
  const [yangLing,setYangLing]=useState(initialAdvanced.heluoYangLing);
  const [segmentIndex,setSegmentIndex]=useState(0);
  const [yearIndex,setYearIndex]=useState(0);
  const [month,setMonth]=useState(1);
  const [day,setDay]=useState(1);
  const [textLevel,setTextLevel]=useState<"segment"|"year"|"month"|"day">("day");
  const [activated,setActivated]=useState(referenceLayout);
  const [refresh,setRefresh]=useState(0);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [accepted,setNative]=useState<{key:string;result:NativeEnvelope["Result"]}|null>(null);
  const seq=useRef(0);

  useEffect(()=>{setActivated(referenceLayout);setNative(null);setError("");
    setInspectionDate(dateStr);
    setSegmentIndex(0);setYearIndex(0);setMonth(1);setDay(1);setTextLevel("day");
  },[chartSourceKey,referenceLayout]);
  useEffect(()=>{
    const options=readHeluoAdvancedOptions(record(chart.params));
    const manual=options.heluoAdvanced&&options.heluoSourceMode==='manual';
    setPillars(manual?storedPillars(options):chartPillars);
    setSourceMode(options.heluoAdvanced?options.heluoSourceMode:
      !referenceLayout&&KEYS.every(k=>validGz(chartPillars[k]))?'manual':'birth');
    setZone(options.heluoZone);setSolarMode(options.heluoTimeAlg);
    setLongitude(options.heluoLongitude);setLatitude(options.heluoLatitude);
    setAfter23(options.heluoAfter23NewDay);setLateZi(options.heluoLateZiHourUseNextDay);
    setSouthMonth(options.heluoSouthMonth);setYangLing(options.heluoYangLing);
  },[advancedSourceKey,chartPillarsKey,referenceLayout]);
  const publishAdvanced=(patch:Partial<HeluoAdvancedOptions>)=>onAdvancedChange?.({
    heluoAdvanced:true,heluoSourceMode:sourceMode,heluoTimeAlg:solarMode,
    heluoAfter23NewDay:after23,heluoLateZiHourUseNextDay:lateZi,heluoZone:zone,
    heluoLongitude:longitude,heluoLatitude:latitude,heluoSouthMonth:southMonth,heluoYangLing:yangLing,
    heluoYearPillar:pillars.year,heluoMonthPillar:pillars.month,
    heluoDayPillar:pillars.day,heluoHourPillar:pillars.hour,...patch,
  });
  const bornYear=Number(dateStr.slice(0,4));
  const validDate=/^\d{4}-\d{2}-\d{2}$/.test(dateStr)
    &&Number.isInteger(bornYear)&&bornYear>=1&&bornYear<=9999;
  const pillarsAreValid=KEYS.every(key=>validGz(pillars[key]));
  const sourcePillars=KEYS.map(k=>pillars[k]).join("|");
  const validTime=/^([01]\d|2[0-3]):[0-5]\d:[0-5]\d$/.test(timeStr||"");
  const validZone=/^[+-](?:0\d|1[0-4]):[0-5]\d$/.test(zone.trim())
    && !/^[+-]14:(?!00)/.test(zone);
  const validLongitude=longitude.trim()!==""&&
    Number.isFinite(Number(longitude))&&Math.abs(Number(longitude))<=180;
  const inspectionReady=/^\d{4}-\d{2}-\d{2}$/.test(inspectionDate);
  const birthReady=validDate&&validTime&&validZone
    &&(solarMode==="1"||validLongitude);
  const manualReady=validDate&&pillarsAreValid;
  const offsetReady=validHeluoHuangdiOffset(huangdiOffset);
  const canCalculate=(sourceMode==="birth"?(birthReady&&inspectionReady):manualReady)&&offsetReady;
  const nativeInput=useMemo(()=>{
    if(!canCalculate)return null;
    const opts={ziShuMode,jiGongMode,zhiZunEnabled,pureGanKunVariant,liuNianStep2,
      liunianStep2:liuNianStep2,huangdiOffset:Number(huangdiOffset),liuYueMode};
    const period={segmentIndex,yearIndex,month,day};
    if(sourceMode==="birth"){
      return {date:dateStr,time:timeStr,zone:zone.trim(),inspectionDate,
        gender:gender==="female"?0:1,timeAlg:Number(solarMode),
        ...(solarMode==="1"?{}:{lon:Number(longitude)}),
        ...(latitude.trim()!==""?{lat:latitude.trim()}:{}),
        after23NewDay:Number(after23),lateZiHourUseNextDay:Number(lateZi),
        southMonth,quHuaGong,
        ...(yangLing==="auto"?{}:{monthYangLing:yangLing==="yang"}),
        opts,period};
    }
    return {fourPillars:{...pillars},birthYear:bornYear,
      gender:gender==="female"?"女":"男",
      hourZhi:pillars.hour[1],monthZhi:pillars.month[1],
      ...(yangLing==="auto"?{}:{monthYangLing:yangLing==="yang"}),
      opts,period};
  },[canCalculate,sourceMode,dateStr,timeStr,inspectionDate,zone,gender,solarMode,longitude,
    latitude,after23,lateZi,southMonth,quHuaGong,sourcePillars,bornYear,yangLing,
    ziShuMode,jiGongMode,zhiZunEnabled,pureGanKunVariant,liuNianStep2,huangdiOffset,liuYueMode,
    segmentIndex,yearIndex,month,day]);
  const requestKey=JSON.stringify([chartSourceKey,advancedSourceKey,sourceMode,nativeInput]);
  const native=accepted?.key===requestKey?accepted.result:null;
  const snapshotSourceKey=sourceSignature(chart);
  // Every successful selection change issues a new native computation. Abort
  // logically on input changes/unmount; old responses cannot replace a new chart.
  useEffect(()=>{
    const current=++seq.current;
    setNative(null);setError("");setBusy(false);
    invalidateTechniqueSnapshot("heluo");
    if(!activated)return;
    if(!nativeInput){setError(offsetReady ? "出生时刻、时区、经度或手工四柱参数无效" : "黄帝纪元差须为0–16799的整数");return;}
    setBusy(true);
    void invokeChartRpc<NativeEnvelope>(sourceMode==="birth"?"shusuan/heluo-from-birth":"shusuan/heluo-select-period",{params:nativeInput})
      .then(res=>{if(seq.current===current)setNative({key:requestKey,result:validateNative(res,sourceMode==="birth")});})
      .catch(err=>{if(seq.current===current)setError(errText(err));})
      .finally(()=>{if(seq.current===current)setBusy(false);});
    return ()=>{seq.current+=1;};
  },[activated,nativeInput,refresh,sourceMode,requestKey,offsetReady]);

  const all= native?.daYun.all||[];
  const actualPillars=native?.birth?.fourPillars||pillars;

  // ── AI 模块快照（task-25）：heluo 键 ──────────────────────────────────────
  // 正文 = 本仓逐字随包的原版 heluoLocal.buildSnapshotText(chart, jg, dy, extra)；
  // 输入全部取自**本次真实原生响应**：reading → chart、daYun → dy、请求实值 → extra。
  // 模型不齐（缺先天/后天卦或天地数）→ 不写键；空内容不覆盖旧快照。
  useEffect(() => {
    if (!snapshotEnabled) { invalidateTechniqueSnapshot("heluo"); return; }
    if (!native) return;
    try {
      const raw = record(native);
      const text = heluoSnapshotFromNative(raw, (nativeInput || null) as Record<string, any> | null);
      if (text) {
        saveShusuanBSnapshot("heluo", text, {
          tab: "period",
          sourceSignature: snapshotSourceKey,
          ziShuMode,
          source: sourceMode,
          builder: "buildSnapshotText(heluoLocal)",
        });
      }
    } catch { /* 快照失败不阻断盘面 */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [native,snapshotEnabled,snapshotSourceKey]);
  const hasAnalysis=native?.analysisStatus==="verified";
  const term=hasAnalysis?native?.solarTerm:null;
  const jdg=hasAnalysis?native?.judgement:null;
  const jf=record(jdg?.judge);
  const xf=record(jdg?.extras);
  const ge=record(jdg?.mingGe);
  const shiji=record(jdg?.shiJi);
  const chosenSegment=all[segmentIndex];
  const yearCount=typeof chosenSegment?.years==="number"?chosenSegment.years:9;
  const updateSegment=useCallback((n:number)=>{
    setSegmentIndex(n);setYearIndex(0);setMonth(1);setDay(1);
  },[]);
  const updateYear=useCallback((n:number)=>{setYearIndex(n);setMonth(1);setDay(1);},[]);
  const updateMonth=useCallback((n:number)=>{setMonth(n);setDay(1);},[]);
  const chosen=native?.selected;
  const text=native?.texts[textLevel];
  const original=text?.source||{};
  const yao=text?.yao||{};

  const doCopy=async()=>{
    if(!native)return;
    const lines=[
      "河洛理数 · Rust 排盘",
      "先天："+native.reading.xian?.name+"；后天："+native.reading.hou?.name,
      "天地数："+native.reading.tian+"/"+native.reading.di,
      ...(["segment","year","month","day"] as const).flatMap(level=>{
        const t=native.texts[level];
        return [level+"："+t.gua+" 第"+t.pos+"爻",String(t.source.guaci||""),
          String(t.yao.yaoci||""),String(t.yao.detail||"")];
      })
    ];
    if(!(await copyToClipboard(lines.join("\n"))))setError("复制失败，请检查系统剪贴板权限");
  };

  const copyFullSnapshot=async()=>{
    if(typeof native?.originalFullSnapshot!=="string"||native.analysisStatus!=="verified"){
      setError("此出生参数尚无可用的完整报告");return;
    }
    if(!(await copyToClipboard(native.originalFullSnapshot))){
      setError("复制完整报告失败，请检查系统剪贴板权限");
    }
  };
  const choose=(label:string,value:string,onChange:(v:string)=>void,
    options:Array<{value:string;label:string}>)=><XQSelect
    label={label} value={value} onChange={onChange} options={options}/>;

  return <><main className={`horosa-taixuan-board horosa-kinastro-board horosa-heluo-board${referenceLayout?" nanji-board heluo-reference":""}`}
      aria-label="河洛理数原生选运" style={referenceLayout?undefined:{gridColumn:"span 2",display:"grid",gap:14,minWidth:0}}>
    {referenceLayout&&<HeluoReferenceMain key={chartSourceKey} native={native} busy={busy} error={error} showDays={heluoSettings.showDays}
      onRetry={()=>setRefresh(v=>v+1)} onSegment={updateSegment} onYear={updateYear} onMonth={updateMonth} onDay={setDay}/>}
    <details className="heluo-advanced" open={!referenceLayout}>
      {referenceLayout&&<summary>高级选运与手工四柱</summary>}
      <div className="heluo-advanced-content">
    <header className="horosa-huangji-board-header">
      <h2 className="horosa-taixuan-title">河洛理数 · 原生排盘与选运</h2>
      <span className="horosa-huangji-board-time">{dateStr}</span>
    </header>
    <section style={boxStyle}>
      <strong>出生信息与四柱 · Rust</strong>
      <div style={gridStyle}>
        {choose("四柱来源",sourceMode,v=>{
          const nextPillars=v==="manual"&&native?.birth?.fourPillars?native.birth.fourPillars:pillars;
          if(v==="manual")setPillars(nextPillars);
          const mode=v as "birth"|"manual";
          setSourceMode(mode);
          publishAdvanced({heluoSourceMode:mode,heluoYearPillar:nextPillars.year,heluoMonthPillar:nextPillars.month,
            heluoDayPillar:nextPillars.day,heluoHourPillar:nextPillars.hour});
        },[{value:"birth",label:"按出生时刻自动起四柱"},
           {value:"manual",label:"手工指定真实四柱"}])}
      </div>
      {sourceMode==="birth" ? <>
        <p>出生当地日期 {dateStr}、时间 {timeStr||"未提供"}。通过 Rust 八字历法计算；请核实出生地当时的 UTC 偏移，零时区请输入 +00:00。</p>
        <div style={gridStyle}>
          <label style={controlStyle}><span>出生时区 UTC 偏移</span>
            <ShadcnInput unstyled aria-label="出生时区 UTC 偏移" value={zone}
              className="xy-input" placeholder="+08:00"
              onChange={e=>{setZone(e.target.value);publishAdvanced({heluoZone:e.target.value});}}/></label>
          <NumericTimeBasisSelect label="出生时间取法" value={solarMode} legacy={false} onChange={value => {
            const mode = String(value); setSolarMode(mode); publishAdvanced({heluoTimeAlg:mode});
          }} />
          {solarMode!=="1"&&<label style={controlStyle}><span>出生经度（东经正、西经负）</span>
            <ShadcnInput unstyled aria-label="出生经度" value={longitude} className="xy-input"
              placeholder="例如 116.40" onChange={e=>{setLongitude(e.target.value);publishAdvanced({heluoLongitude:e.target.value});}}/></label>}
          {choose("子时换日",after23,v=>{setAfter23(v);publishAdvanced({heluoAfter23NewDay:v});},[
            {value:"0",label:"午夜0点换日"},{value:"1",label:"23点子初换日"}])}
          {choose("晚子时起干",lateZi,v=>{setLateZi(v);publishAdvanced({heluoLateZiHourUseNextDay:v});},[
            {value:"1",label:"按次日日干起时"},{value:"0",label:"按当日日干起时"}])}
          <label style={controlStyle}><span>出生纬度（南纬负，可选）</span>
            <ShadcnInput unstyled aria-label="出生纬度" value={latitude} className="xy-input"
              placeholder="例如 -33.87" onChange={e=>{setLatitude(e.target.value);publishAdvanced({heluoLatitude:e.target.value});}}/></label>
          {choose("南半球月柱",southMonth,v=>{setSouthMonth(v);publishAdvanced({heluoSouthMonth:v});},[
            {value:"none",label:"不翻月柱"},{value:"chong",label:"南半球月令对冲"}])}
        </div>
        {native?.birth&&<div aria-label="原生自动四柱" style={gridStyle}>
          {KEYS.map(key=><div key={key}><span>{NAMES[key]}</span>
            <strong>{actualPillars[key]}</strong></div>)}
          <div><span>公历出生年</span>
            <strong>{String(native.birth.rawParts.year||"—")}</strong></div>
          <div><span>年柱纳音</span><strong>{native.birth.yearNaYin}</strong></div>
          <div><span>干支年起运基准（立春交节）</span>
            <strong>{native.birth.ganzhiYearBase}年</strong></div>
          <p>已由 Rust 八字历法重新计算四柱与干支年基准，先后天大限、流年和纪年采用同一个立春交节时刻的年柱口径。</p>
        </div>}
        {!birthReady&&<p role="note">自动起盘需要完整出生时刻、有效 UTC 偏移；真太阳时和平太阳时还需要出生经度。</p>}
      </> : <>
        <div style={gridStyle}>{KEYS.map(key=><label key={key} style={controlStyle}>
          <span>{NAMES[key]}</span>
          <ShadcnInput unstyled aria-label={NAMES[key]} className="xy-input"
            value={pillars[key]} maxLength={2}
            onChange={e=>{const value=e.target.value.trim();setPillars(p=>({...p,[key]:value}));
              const field={year:'heluoYearPillar',month:'heluoMonthPillar',day:'heluoDayPillar',hour:'heluoHourPillar'}[key];
              publishAdvanced({[field]:value});}}
            placeholder="填写真实干支"/>
        </label>)}</div>
        {!pillarsAreValid&&<p role="note">尚未取得完整有效的四柱。必须录入真实干支，不根据公历日期臆造四柱。</p>}
      </>}

      <div style={gridStyle}>
        {!referenceLayout&&choose("五寄中宫",jiGongMode,setJiGongMode,[
          {value:"manualSanYuan",label:"三元表"},{value:"legacy",label:"旧法 · 性别"}])}
        {!referenceLayout&&choose("乾坤纯卦",pureGanKunVariant,setPureGanKunVariant,[
          {value:"current",label:"现行法"},{value:"alt",label:"异本反向"}])}
        {choose("节气阴阳令",yangLing,v=>{setYangLing(v);publishAdvanced({heluoYangLing:v});},[
          {value:"auto",label:"按月支"},{value:"yang",label:"强制阳令"},
          {value:"yin",label:"强制阴令"}])}
        {!referenceLayout&&choose("三至尊变法",zhiZunEnabled?"yes":"no",
          v=>setZhiZunEnabled(v==="yes"),[
          {value:"yes",label:"特殊变法"},{value:"no",label:"普通翻爻"}])}
        {!referenceLayout&&choose("流年变爻法",liuNianStep2,setLiuNianStep2,[
          {value:"ying",label:"应爻法"},{value:"sequential",label:"逐爻法"}])}
        {!referenceLayout&&sourceMode==="birth"&&choose("节气取化工法",quHuaGong,setQuHuaGong,[
          {value:"tuWangKunGen",label:"四立土用加坤艮"},
          {value:"siFangBoOnly",label:"四方卦不取土用"}])}
        {!referenceLayout&&sourceMode==="birth"&&<label style={controlStyle}>
          <span>黄帝纪年偏移</span>
          <ShadcnInput unstyled aria-label="黄帝纪年偏移" type="number" step="1" min={0} max={16799}
            className="xy-input" value={huangdiOffset}
            onChange={e=>setHuangdiOffset(e.target.value)}/>
        </label>}
        {!referenceLayout&&choose("流月变爻法",liuYueMode,setLiuYueMode,[
          {value:"ying",label:"应爻校准"},{value:"legacy",label:"旧版累变"}])}
      </div>
      <ShadcnButton unstyled type="button" className="btn btn-primary" onClick={()=>{
        if(!activated)setActivated(true);else setRefresh(v=>v+1);
      }} disabled={busy||!canCalculate}>
        {busy?"原生计算中…":"使用 Rust 原生排盘"}
      </ShadcnButton>
      {error&&!referenceLayout&&<p role="alert">{error}</p>}
    </section>
    <section style={boxStyle} aria-label="动态大限流年月日">
      <strong>大限 → 流年 → 流月 → 流日</strong>
      <div style={gridStyle}>
        {choose("十二大限",String(segmentIndex),v=>updateSegment(Number(v)),
          Array.from({length:12},(_,i)=>({value:String(i),label:
            all[i]?((i<6?"先天":"后天")+" · "+
              all[i].ageStart+"–"+all[i].ageEnd+"岁 · "+all[i].gua):
              (i<6?"先天":"后天")+" 第"+(i%6+1)+"限"})))}
        {choose("流年",String(yearIndex),v=>updateYear(Number(v)),
          Array.from({length:yearCount},(_,i)=>({value:String(i),label:
            chosenSegment?(chosenSegment.ageStart+i)+"虚岁 · "+
              (chosenSegment.yearStart+i)+"年": "第"+(i+1)+"年"})))}
        {choose("流月",String(month),v=>updateMonth(Number(v)),
          Array.from({length:12},(_,i)=>({value:String(i+1),label:
            (i+1)+"月"+(chosen?.months[i]?" · "+chosen.months[i].gua:"")})))}
        {choose("流日",String(day),v=>setDay(Number(v)),
          Array.from({length:30},(_,i)=>({value:String(i+1),label:
            "第"+(i+1)+"日"+(chosen?.days[i]?" · "+chosen.days[i].gua:"")})))}
      </div>
      <p role="note">河洛流日固定为五卦各六日，共30个拟制流日；这里的第1–30日不是现实农历月份日期，也不代表已经完成29/30天的日期映射。</p>
      {native&&chosen&&<div className="horosa-kinastro-meta-grid">
        <div><span>先天卦</span><strong>{native.reading.xian?.name}</strong></div>
        <div><span>后天卦</span><strong>{native.reading.hou?.name}</strong></div>
        <div><span>天数 / 地数</span><strong>{native.reading.tian} / {native.reading.di}</strong></div>
        <div><span>当前大限</span><strong>{chosen.segment.gua}</strong></div>
        <div><span>当前流年</span><strong>{chosen.year.gua} · {chosen.year.year}年</strong></div>
        <div><span>当前流月</span><strong>{chosen.month.gua}</strong></div>
        <div><span>当前流日</span><strong>{chosen.day.gua} · 第{day}日</strong></div>
      </div>}
      {!native&&!busy&&<p role="status">尚无本次参数对应的真实 Rust 选运结果。</p>}
    </section>
    {sourceMode==="birth"&&<section style={boxStyle} aria-label="独立真实农历日期查询">
      <h3>公历与真实农历 · 独立日历</h3>
      <label style={controlStyle}><span>查询公历日期</span>
        <ShadcnInput unstyled aria-label="查询公历日期" className="xy-input"
          type="date" value={inspectionDate}
          onChange={e=>setInspectionDate(e.target.value)}/></label>
      <p>本查询只显示源农历历法的日期、闰月和大小月，不会自动修改河洛的十二地支流月或30个拟制流日卦。</p>
      {native?.lunarInspection&&<div aria-label="原生真实农历日期" className="horosa-kinastro-meta-grid">
        <div><span>公历</span><strong>{native.lunarInspection.gregorianDate}</strong></div>
        <div><span>农历年</span><strong>{native.lunarInspection.lunarYearText}</strong></div>
        <div><span>农历月</span><strong>{native.lunarInspection.lunarMonthText}</strong></div>
        <div><span>农历日</span><strong>{native.lunarInspection.lunarDayText}（第{native.lunarInspection.lunarDay}日）</strong></div>
        <div><span>大小月</span><strong>{native.lunarInspection.isSmallMonth?"小月（29日）":"大月（30日）"}</strong></div>
        <div><span>闰月</span><strong>{native.lunarInspection.isLeap?"是":"否"}</strong></div>
      </div>}
      {!native?.lunarInspection&&<p role="status">尚未返回此日期对应的原生真实农历数据。</p>}
    </section>}
    {hasAnalysis&&term&&jdg&&<section style={boxStyle} aria-label="节气化工与河洛命运判断">
      <h3>出生节气 · 化工 · 河洛命运判断（Rust）</h3>
      <div className="horosa-kinastro-meta-grid">
        <div><span>当前节气</span><strong>{term.term}</strong></div>
        <div><span>三候</span><strong>{term.houLabel}</strong></div>
        <div><span>四立前土用</span><strong>{term.tuyong?"是":"否"}</strong></div>
        <div><span>化工</span><strong>{term.hg.join("、")||"无"}</strong></div>
        <div><span>反化工</span><strong>{term.fh.join("、")||"无"}</strong></div>
        <div><span>命格</span><strong>{String(ge.jiGe||ge.xiongGe||"未命名")}</strong></div>
        <div><span>命局季节</span><strong>{String(xf.season||"—")}</strong></div>
        <div><span>数理</span><strong>{String(record(jdg.classify).primary||"—")}</strong></div>
      </div>
<p><strong>年纳音居本位：</strong>{((xf.benWei as string[])||[]).join("、")||"未命中"}</p>
            <p><strong>简断：</strong>{String(xf.jianDuan||"")}</p>
      <p><strong>顺反数：</strong>{String(record(jdg.shun).label||"")}</p>
      <p><strong>元气：</strong>
        {String(record(record(jf.yuan).tian).gua||"—")}（{record(record(jf.yuan).tian).present?"得":"未得"}）、
        {String(record(record(jf.yuan).di).gua||"—")}（{record(record(jf.yuan).di).present?"得":"未得"}）
      </p>
      <p><strong>实际应化：</strong>{(record(jf.huagong).present as string[]||[]).join("、")||"无"}
        <strong>；反化：</strong>{(record(jf.fanhua).present as string[]||[]).join("、")||"无"}
      </p>
      <p><strong>吉格命中 {String(ge.jiCount??0)}：</strong>{(ge.jiHit as string[]||[]).join("、")||"无"}</p>
      <p><strong>凶格命中 {String(ge.xiongCount??0)}：</strong>{(ge.xiongHit as string[]||[]).join("、")||"无"}</p>
      <details>
        <summary>十吉判据 · {String(shiji.hitCount??0)}项命中</summary>
        <ul>{((shiji.items as Array<{name:string;ok:boolean}>)||[]).map((item,i)=>
          <li key={i}>{item.name}：{item.ok?"符合":"未符合"}</li>)}</ul>
      </details>
      <details>
        <summary>大限命运片段</summary>
        {((jdg.segments as Array<Record<string,any>>)||[]).map((part,i)=>
          <div key={i}><strong>第{i+1}段：</strong>
            {((record(part.energy).tags as string[])||[]).join("、")||"未命中"}
            {((part.liShu as Array<{text:string}>)||[]).map((x,j)=><span key={j}> · {x.text}</span>)}
          </div>)}
      </details>
    </section>}
    {native?.analysisStatus&&native.analysisStatus!=="verified"&&
      <p role="note">节气化工及命运判断尚不在可信计算范围内：
        {native.analysisStatus==="unsupported_nonstandard_zone"?
          "原始时区格式不是可核实的 UTC 数字偏移。":
        native.analysisStatus==="unsupported_nonstandard_birth_date"?
          "原始出生日期含非标准字符，请使用 YYYY-MM-DD。":
          "当前出生年份超出已验收的 1801–2398 年节气范围。"}
        四柱和河洛选运仍由 Rust 实算，不以月支近似冒充节气。
      </p>}
    {sourceMode==="birth"&&native?.originalFullSnapshot&&native.analysisStatus==="verified"&&
      <section style={boxStyle} aria-label="河洛完整命运报告">
        <div style={{display:"flex",alignItems:"center",gap:12,justifyContent:"space-between",flexWrap:"wrap"}}>
          <strong>完整命运报告 · Rust 原生生成</strong>
          <ShadcnButton unstyled type="button" className="btn btn-secondary"
            onClick={()=>{void copyFullSnapshot();}}>复制完整报告</ShadcnButton>
        </div>
        <p role="note">包含本命与先后天元堂爻辞、命运篇、起卦详情、十二大限、全生涯逐岁流年、断验。按既有快照格式生成，与下方选定四级卦爻节录不同。</p>
        <details aria-label="完整报告正文">
          <summary>展开完整报告正文（含逐岁流年表）</summary>
          <pre style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere",fontFamily:"inherit",fontSize:"0.84rem"}}>
            {native.originalFullSnapshot}
          </pre>
        </details>
      </section>}
    {native&&<section style={boxStyle} aria-label="卦辞爻辞">
      <div style={gridStyle}>
        {choose("条文层级",textLevel,v=>setTextLevel(v as typeof textLevel),[
          {value:"segment",label:"大限"},{value:"year",label:"流年"},
          {value:"month",label:"流月"},{value:"day",label:"流日"}])}
        <ShadcnButton unstyled type="button" className="btn btn-secondary" onClick={()=>{void doCopy();}}>复制选定四级卦爻节录</ShadcnButton>
      </div>
      <p role="note">本按钮仅复制当前大限、流年、流月、流日四级选定卦爻节录，不会以节录冒充完整报告；出生模式的完整报告请使用上方独立复制按钮。</p>
      <h3>{text?.gua} · 第{text?.pos}爻</h3>
      <p><strong>卦辞：</strong>{String(original.guaci||"")}</p>
      <p><strong>卦义：</strong>{String(original.meaning||"")}</p>
      <p><strong>总诀：</strong>{String(original.zongjue||"")}</p>
      <p><strong>爻辞：</strong>{String(yao.yaoci||"")}</p>
      <p><strong>爻象：</strong>{String(yao.shige||"")}</p>
      <p><strong>爻解：</strong>{String(yao.detail||"")}</p>
    </section>}
      </div>
    </details>
  </main>{referenceLayout&&<HeluoReferenceInspector native={native} manualPillars={native&&sourceMode==="manual"?pillars:undefined}/>}</>;
}
