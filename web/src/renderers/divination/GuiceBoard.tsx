import { KeyValueRow } from "@/components/shared/KeyValueRow";
import { Card as SharedCard } from "@/components/ui/card";
import { SectionHeader } from "@/components/shared/SectionHeader";
import { INFO_CARD } from "@/components/shared/surfaces";
import { NumberDraftInput } from "@/components/ui/number-field";
import { FieldRow } from "@/components/shared/FieldLayout";
import { Button } from "@/components/ui/button";
import { TechniqueQuickFunctions } from "../../components/workbench/TechniqueQuickFunctions";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import type { Chart } from "../../types";
import { getSession, getSessionGeneration } from "../../api";
import { canonicalSourceValue, sourceSignature } from "../../ai/sourceIdentity";
import { readGuiceWorkspace, guiceWorkspaceSourceKey, guiceSnapshotTimeLines } from "../../platform/guice/guiceCase";
import { invalidateTechniqueSnapshot, saveTechniqueSnapshot } from "../../ai/techniqueSnapshots";
import { CheckboxField, TextInput, FieldSelect, SidebarSection, TextAreaField } from "../../components/shared/index";
import { ResponsiveWorkbench } from "../../components/workbench/ResponsiveWorkbench";
import { calculateChartNative } from "../../platform/tauriBridge";
import { object } from "../../utils/resultValue";
import { invokeCnyibuNativeResult } from "../cnyibuNativeRpc";
import { TimePlaceControls, parseCoordinateDegrees, type TimePlaceValue } from "../../components/time/TimePlaceControls";
import { ResultShell } from "../result-shell/ResultShell";
import { WorkbenchInfoTabs } from "../../components/workbench/WorkbenchInfoTabs";
import { CnyibuDualPersonaWrapper } from "./CnyibuDualPersonaWrapper";
import { asRecord, asRecordList, type GuiceGuaResult, type GuicePan, type NativeLiurengChartResponse } from "./divinationTypes";
import "./wang-ji-board.css";

type Tab = "overview" | "yanshu" | "guabian" | "duanfa" | "shiying" | "lishi";
type Settings = { fa:string; school:string; schoolBase?:string; yanshuFa:string; qiguaShu:string; jiGongMode:string;
  shuXi:string; shiyingSet:string; dadingTable:string; shenSha:boolean; shiFang:boolean };
type Inputs = { nums:string; wuShu:number; shengShu:number; text:string; shu:string; tones:string; leftStrokes:number; rightStrokes:number;
  zhang:number; chi:number; cun:number; wuGuaNum:number; fangGuaNum:number; kind:string; qu:string; shu2:number; fangKey:string; askEvent:string };
type Course = { yearZhi:string; monthZhi:string; lunarMonth:number; lunarDay:number; lunarYear?:string; leap?:boolean; hourZhi:string; year:number; dayGan:string; pillars:string[]; momentKey:string };
type GuiceSavedWorkspace = { moment:TimePlaceValue; settings:Partial<Settings>; inputs:Partial<Inputs>; course:Course; qi:GuiceGuaResult; pan:GuicePan; snapshotText:string; snapshotTimeLines?:string[] };
type Draft = { moment:TimePlaceValue; settings:Settings; inputs:Inputs; qi:GuiceGuaResult|null; pan:GuicePan|null; tab:Tab; course:Course|null; includeTimeLines:boolean };
const tabs:{value:Tab;label:string}[] = [{value:"overview",label:"直断"},{value:"yanshu",label:"演数"},{value:"guabian",label:"卦变"},{value:"duanfa",label:"断法"},{value:"shiying",label:"十应"},{value:"lishi",label:"历史"}];
const methods = [["time","年月日时起例"],["baoshu","卦数起例（报数）"],["wushu","物数占"],["shengyin","声音占"],["zizhan","字占"],["zhangchi","丈尺占"],["chicun","尺寸占"],["weiren","为人占"],["ziji","自己占"],["dongwu","占动物"],["jingwu","占静物"],["duanfa","端法后天起卦"]].map(([value,label])=>({value,label}));
const schools = [{value:"default",label:"通用（周易数）"},{value:"meihua",label:"梅花"},{value:"zhouyishu",label:"周易数"},{value:"dading",label:"大定"}];
const defaults:Settings = {fa:"time",school:"default",yanshuFa:"ce",qiguaShu:"xiantian",jiGongMode:"ganrou",shuXi:"zhouyi",shiyingSet:"xinyifawei",dadingTable:"xinyifawei",shenSha:false,shiFang:false};
const initialInputs:Inputs = {nums:"",wuShu:1,shengShu:1,text:"",shu:"kai",tones:"",leftStrokes:1,rightStrokes:1,zhang:1,chi:1,cun:1,wuGuaNum:1,fangGuaNum:1,kind:"屋宅初创",qu:"yusheng",shu2:1,fangKey:"",askEvent:""};
const schoolKeys = ["yanshuFa","qiguaShu","jiGongMode","shuXi","shiyingSet","dadingTable","shenSha","shiFang"] as const;
const preset = (school:string, fa:string):Settings => ({...defaults,fa,school,...(school === "meihua" ? {shuXi:"meihua",shiyingSet:"meihua"} : school === "dading" ? {qiguaShu:"jiuchou"} : {})});
const items = (pairs:string[][]) => pairs.map(([value,label])=>({value,label}));
const drafts = new Map<string,Draft>();
function remember(key:string, value:Draft) { drafts.delete(key); drafts.set(key,value); while(drafts.size>4) drafts.delete(drafts.keys().next().value!); }
function sourceKey(chart:Chart) { return canonicalSourceValue({account:getSession()?.user?.id || "",generation:getSessionGeneration(),id:chart.id,name:chart.name,params:chart.params,calculatedAt:chart.calculatedAt}); }
function momentFrom(chart:Chart):TimePlaceValue { const p=object(chart.params); return {date:String(p.date||""),time:String(p.time||""),zone:String(p.zone||""),latitude:parseCoordinateDegrees(p.latitude??p.lat,"latitude"),longitude:parseCoordinateDegrees(p.longitude??p.lon,"longitude"),cityName:String(p.cityName||p.place||"")}; }
function courseFrom(liureng:unknown, at:TimePlaceValue):Course {
  const lr=object(liureng);
  const nl=object(lr.nongli), cols=object(lr.fourColumns);
  const full=(key:string, fallback:unknown) => String(object(cols[key]).ganzi || fallback || "");
  const pillars=[full("year",nl.yearJieqi || nl.year),full("month",nl.monthGanZi),full("day",nl.dayGanZi),full("time",nl.time)];
  const year=Number(/^(-?\d{1,6})/.exec(at.date)?.[1]);
  const lunarMonth=Number(nl.monthInt), lunarDay=Number(nl.dayInt);
  if(pillars.some(x=>!/^.{2}$/u.test(x)) || !Number.isFinite(year) || !lunarMonth || !lunarDay) throw Error("同课历法缺少农历或四柱，无法起卦。");
  return {yearZhi:pillars[0][1],monthZhi:pillars[1][1],lunarMonth,lunarDay,
    lunarYear:typeof nl.year==="string"?nl.year:undefined,leap:typeof nl.leap==="boolean"?nl.leap:undefined,
    hourZhi:pillars[3][1],year,dayGan:pillars[2][0],pillars,momentKey:canonicalSourceValue(at)};
}
function calculationCourse({yearZhi,monthZhi,lunarMonth,lunarDay,hourZhi,year,dayGan,pillars}:Course) {
  return {yearZhi,monthZhi,lunarMonth,lunarDay,hourZhi,year,dayGan,pillars};
}
const fmt=(v:unknown):string=>v==null||v===""?"—":Array.isArray(v)?v.map(fmt).join("、"):String(v);
const list=(v:unknown):Record<string,unknown>[]=>asRecordList(v);
function Card({title,rows}:{title:string;rows:[string,unknown][]}) {return <SharedCard as="section" size="sm" className={`${INFO_CARD} wangji-info-card`}><SectionHeader title={title} titleAs="h4" />{rows.map(([label,value],i)=><KeyValueRow className="wangji-info-row" key={i} label={<>{label}</>} value={<>{fmt(value)}</>} />)}</SharedCard>}
function Lines({lines,dong}:{lines:unknown;dong?:number}) {const arr=Array.isArray(lines)?lines:[];return <div className="guice-lines" aria-hidden="true">{arr.toReversed().map((v,i)=><span className={`${Number(v)?"yang":"yin"} ${dong===6-i?"moving":""}`} key={i}><i/><i/></span>)}</div>}
function SelectField<T extends string|number>({label,value,onChange,options}:{label:string;value:T;onChange:(v:T)=>void;options:{value:T;label:string}[]}) {return <label className="wangji-field"><span>{label}</span><FieldSelect ariaLabel={label} value={value} onChange={onChange} options={options}/></label>}
function NumberField({label,value,onChange}:{label:string;value:number;onChange:(v:number)=>void}) {
 const id=useId();
 return <FieldRow htmlFor={id} label={label} className="wangji-field"><NumberDraftInput id={id} min={1} max={9999} value={value} onValueChange={onChange} onCommit={onChange}/></FieldRow>;
}
const guaOptions=["乾","兑","离","震","巽","坎","艮","坤"].map((v,i)=>({value:i+1,label:`${v}（${i+1}）`}));
const tri:Record<string,number[]>={乾:[1,1,1],兑:[1,1,0],离:[1,0,1],震:[1,0,0],巽:[0,1,1],坎:[0,1,0],艮:[0,0,1],坤:[0,0,0]};

export function GuiceBoard({chart}:{chart:Chart}) {
 const key=canonicalSourceValue([sourceKey(chart),guiceWorkspaceSourceKey(chart)]), stored=drafts.get(key), restored=readGuiceWorkspace<GuiceSavedWorkspace>(chart);
 const [loadedKey,setLoadedKey]=useState(key), latestKey=useRef(key); latestKey.current=key;
 const [moment,setMoment]=useState(()=>stored?.moment||restored?.moment||momentFrom(chart));
 const [settings,setSettings]=useState<Settings>(()=>stored?.settings||{...defaults,...restored?.settings});
 const [inputs,setInputs]=useState<Inputs>(()=>stored?.inputs||{...initialInputs,...restored?.inputs});
 const [qi,setQi]=useState<GuiceGuaResult|null>(()=>stored?.qi||(restored?.qi as GuiceGuaResult|null)||null), [pan,setPan]=useState<GuicePan|null>(()=>stored?.pan||(restored?.pan as GuicePan|null)||null);
 const [tab,setTab]=useState<Tab>(()=>stored?.tab||"overview");
 const [course,setCourse]=useState<Course|null>(()=>stored?.course||(restored?.course?{...restored.course,momentKey:canonicalSourceValue(restored.moment)}:null));
 const [includeTimeLines,setIncludeTimeLines]=useState(()=>stored?.includeTimeLines??(!restored||Array.isArray(restored.snapshotTimeLines)));
 const [calendarError,setCalendarError]=useState(""),[error,setError]=useState(""),[loading,setLoading]=useState(false),[retry,setRetry]=useState(0);
 const momentKey=canonicalSourceValue(moment);
 const draft=useRef<Draft>({moment,settings,inputs,qi,pan,tab,course,includeTimeLines}); draft.current={moment,settings,inputs,qi,pan,tab,course,includeTimeLines};
 const castId=useRef(0), panId=useRef(0);
 useEffect(()=>{
   if(loadedKey===key)return;
   const prior=drafts.get(key), saved=readGuiceWorkspace<GuiceSavedWorkspace>(chart);
   setMoment(prior?.moment||saved?.moment||momentFrom(chart));
   setSettings(prior?.settings||{...defaults,...saved?.settings});setInputs(prior?.inputs||{...initialInputs,...saved?.inputs});
   setQi(prior?.qi||(saved?.qi as GuiceGuaResult|null)||null);setPan(prior?.pan||(saved?.pan as GuicePan|null)||null);setTab(prior?.tab||"overview");setError("");setLoadedKey(key);
   setCourse(prior?.course||(saved?.course?{...saved.course,momentKey:canonicalSourceValue(saved.moment)}:null));
   setIncludeTimeLines(prior?.includeTimeLines??(!saved||Array.isArray(saved.snapshotTimeLines)));setRetry(0);
 },[key]);
 useEffect(()=>()=>{castId.current++;panId.current++;remember(key,draft.current)},[key]);
 useEffect(()=>{
   if(loadedKey!==key || (retry===0 && course?.momentKey===momentKey))return;
   let live=true; castId.current++; panId.current++; setLoading(false); setCourse(null); setCalendarError("");
   if(qi)invalidateTechniqueSnapshot("guice");
   const latitude=parseCoordinateDegrees(moment.latitude,"latitude"),longitude=parseCoordinateDegrees(moment.longitude,"longitude");
   if(!moment.date||!moment.time||!moment.zone||latitude===undefined||longitude===undefined){setCalendarError("请填写完整的起课时间和地点。");return ()=>{live=false}};
   const p=object(chart.params), opts=object(p.options);
   const calendarOptions:Record<string,unknown>={};
   for(const name of ["timeAlg","after23NewDay","lateZiHourUseNextDay"]) if(opts[name]!==undefined) calendarOptions[name]=opts[name];
   calculateChartNative<NativeLiurengChartResponse>({kind:"liureng-gods",name:"轨策同课",params:{...p,...moment,latitude,longitude,options:calendarOptions}})
     .then(response=>{if(live&&latestKey.current===key)setCourse(courseFrom(response?.result?.liureng,moment));})
     .catch(cause=>{if(live&&latestKey.current===key)setCalendarError(cause instanceof Error?cause.message:String(cause));});
   return ()=>{live=false};
  },[momentKey,retry,key,loadedKey]);
 const source=async<T=unknown>(family:string,method:string,args:unknown[],endpoint="cnyibu/guice-complete-native") => invokeCnyibuNativeResult<T>(endpoint,{family,method,args},{requireFalse:["completeModuleAvailable"],label:"皇极轨策"});
 const cast=async()=>{
   if(!course||course.momentKey!==momentKey){setError("请等待同课历法，或检查时间地点。");return}
   const id=++castId.current; panId.current++;setLoading(true);setError("");setPan(null);invalidateTechniqueSnapshot("guice");
   const tones=inputs.text.replace(/\s/g,"").length===1 ? {leftStrokes:inputs.leftStrokes,rightStrokes:inputs.rightStrokes} : inputs.tones.split(/[，,;\s]+/).filter(Boolean);
   try { const value=await source<GuiceGuaResult|null>("qigua","qiGua",[settings.fa,{...calculationCourse(course),...inputs,nums:inputs.nums.split(/[，,;\s]+/).filter(Boolean).map(Number),tones}]);
      if(id!==castId.current||latestKey.current!==key)return;
     if(!value||value.error)throw Error(value?.error||"所需输入未足，本法不可起卦。");
     setIncludeTimeLines(true);setQi(value);setLoading(false);
   } catch(cause){if(id===castId.current&&latestKey.current===key){setQi(null);setLoading(false);setError(cause instanceof Error?cause.message:String(cause));}}
 };
 useEffect(()=>{
    if(!qi||!course||course.momentKey!==momentKey||loadedKey!==key)return;
   const id=++panId.current;setLoading(true);setError("");invalidateTechniqueSnapshot("guice");
   const ctx={...calculationCourse(course),fangKey:inputs.fangKey,askEvent:inputs.askEvent};
   const opts={...settings,qiguaFa:settings.fa};
   source<GuicePan|null>("pan","buildGuicePan",[{gua:qi,ctx,settings:opts,shiyingInputs:{}}],"cnyibu/guice-full-pan-native")
    .then(async value=>{if(!value?.yan||!value?.bian||!value?.duan||!value?.ying)throw Error("盘面数据不完整。");
      const timeLines=includeTimeLines?guiceSnapshotTimeLines(moment,course):undefined;
      const snap=await source("snapshot","buildGuiceSnapshotText",[value,timeLines?{timeLines}:{}],"cnyibu/guice-full-pan-native");
       if(id!==panId.current||latestKey.current!==key)return;setPan(value);setLoading(false);
       if(String(snap||"").trim())saveTechniqueSnapshot("guice",String(snap),{tab:"complete",builder:"buildGuiceSnapshotText",source:"cnyibu/guice-full-pan-native",school:settings.school,qiguaFa:settings.fa,yanshuFa:settings.yanshuFa,
         sourceSignature:sourceSignature(chart),guiceSourceKey:guiceWorkspaceSourceKey(chart),
         guiceWorkspace:{moment,settings,inputs,qi,pan:value,course,...(timeLines?{snapshotTimeLines:timeLines}:{}),snapshotText:String(snap).trim()}});
    }).catch(cause=>{if(id===panId.current&&latestKey.current===key){setPan(null);setLoading(false);setError(cause instanceof Error?cause.message:String(cause));}});
   return ()=>{panId.current++};
  },[qi,course,momentKey,includeTimeLines,JSON.stringify(settings),inputs.fangKey,inputs.askEvent,key,loadedKey]);
 const changeMoment=(next:TimePlaceValue)=>{
   if(canonicalSourceValue(next)!==momentKey){castId.current++;panId.current++;setLoading(false);setCourse(null);setPan(null);setIncludeTimeLines(true);invalidateTechniqueSnapshot("guice");}
   setMoment(next);
 };
 const put=<K extends keyof Inputs>(name:K,value:Inputs[K])=>setInputs(x=>({...x,[name]:value}));
 const change=<K extends keyof Settings>(name:K,value:Settings[K])=>setSettings(old=>{const next={...old,[name]:value};
   if(name==="shuXi"&&value==="meihua"){next.shenSha=false;next.shiFang=false;}
   if(name!=="fa"){const base=old.school==="custom"?old.schoolBase:old.school;
     if(base&&schoolKeys.every(k=>next[k]===preset(base,next.fa)[k])){next.school=base;delete next.schoolBase;}
     else {next.school="custom";next.schoolBase=base;}}
   return next;});
 const selectSchool=(v:string)=>{if(v!=="custom")setSettings(old=>preset(v,old.fa));};
 const fa=settings.fa, textLength=inputs.text.replace(/\s/g,"").length;
 const number=(key:keyof Inputs,label:string)=><NumberField label={label} value={Number(inputs[key])} onChange={v=>put(key,v as never)}/>;
 const field=(label:string,node:ReactNode)=><label className="wangji-field"><span>{label}</span>{node}</label>;
 const p=pan, b=asRecord(p?.bian), hu=asRecord(b.hu), yan=asRecord(p?.yan), duan=asRecord(p?.duan), ying=asRecord(p?.ying), history=asRecord(p?.lishi);
 const tiYong=asRecord(duan.tiYong), guaQiTi=asRecord(asRecord(duan.guaQi).ti), zhuKeRec=asRecord(duan.zhuKe), qingZhong=asRecord(duan.qingZhong), dongJing=asRecord(duan.dongJing), zhiNian=asRecord(history.zhiNian), zhiNianShi=asRecord(zhiNian.shiGua), biGua=asRecord(history.biGua), cuo=asRecord(b.cuo), zong=asRecord(b.zong);
 const panReady=Boolean(p&&course?.momentKey===momentKey&&!loading&&loadedKey===key);
 const info=()=>{
   if(!panReady||!p)return <p className="wangji-empty">选择起卦法并起卦后显示{tabs.find(x=>x.value===tab)?.label}。</p>;
   if(tab==="overview")return <Card title="直断" rows={[["占事",p.askEvent||"（未录）"],["本卦",`${fmt(p.gua?.name)}　${fmt(p.gua?.dongYao)} 爻动　→　${fmt(p.bianName)}`],["体用",`${fmt(tiYong.tiGua)}／${fmt(tiYong.yongGua)}　${fmt(tiYong.key)}：${fmt(tiYong.duan)}`],[settings.yanshuFa==="gui"?"轨数":"策数",yan.value],["四位之卦",list(yan.siwei).map(x=>x.gua)],["体卦之气",`${fmt(guaQiTi.gua)} ${fmt(guaQiTi.qi)}`],["主客",`${fmt(zhuKeRec.zhuSuan)}／${fmt(zhuKeRec.keSuan)}　${fmt(zhuKeRec.sheng)}`],["终应",qingZhong.zhongYing],["十应",`${fmt(ying.label)}　已录 ${fmt(ying.recorded)}／${fmt(ying.total)}`],...(p.shiFang?[["时方",p.shiFang.ying?`${p.shiFang.ying.fang} ${p.shiFang.ying.duan}`:"方应（未录）"] as [string,unknown]]:[])]}/>;
   if(tab==="yanshu")return <Card title="演数明细" rows={list(yan.steps).length?list(yan.steps).map(x=>[fmt(x.label),`${fmt(x.detail)} → ${fmt(x.value)}`] as [string,unknown]):[["身数",yan.body],["算式",yan.formula],["结果",yan.value]]}/>;
   if(tab==="guabian")return <Card title="卦变" rows={[["本卦",p.gua?.name],["体卦",hu.tiGua],["用卦",hu.yongGua],["体互",hu.tiHu],["用互",hu.yongHu],["变卦",p.bianName],["错卦",`${fmt(cuo.up)}／${fmt(cuo.lo)}`],["综卦",`${fmt(zong.up)}／${fmt(zong.lo)}`]]}/>;
   if(tab==="duanfa")return <div className="wangji-info-cards"><Card title="轻重次序" rows={list(qingZhong.rows).map(x=>[`${fmt(x.ying)} ${fmt(x.gua)}`,`${fmt(x.key)}：${fmt(x.duan)}`] as [string,unknown])}/><Card title="真生真克" rows={list(duan.zhenShengZhenKe).map(x=>[fmt(x.ju),x.yi] as [string,unknown])}/><Card title="动静" rows={[["静",dongJing.jing],["动",dongJing.dong],["应期",Object.entries(object(dongJing.yingQi)).map(([k,v])=>`${k}则${v}`)]]}/></div>;
   if(tab==="shiying")return <Card title={fmt(ying.label)} rows={list(ying.items).map(x=>[fmt(x.label),x.missing?"（未录）":x.gua?`${fmt(x.gua)}　${fmt(x.duan)||""}`:x.value] as [string,unknown])}/>;
   return <Card title="元会运世" rows={[["值年卦",history.zhiNian?`${fmt(zhiNian.year)} ${fmt(zhiNian.gua)}`:"（须时）"],...list(history.cengji).map(x=>[fmt(x.ceng),`${fmt(x.gua)}${x.from?`（${fmt(x.from)}–${fmt(x.to)}）`:""}`] as [string,unknown]),["元会运世","1元 = 12会 = 360运 = 4320世 = 129600年"]]}/>;
 };
 const settingsPanel = <aside data-workbench-settings="" className="wangji-settings" aria-label="轨策设置"><h3>轨策设置</h3>
   <SidebarSection title="时间与地点" collapsible={false}><TimePlaceControls label="轨策" value={moment} onChange={changeMoment} referenceView heading={null} className="wangji-time-place" onApply={next => { changeMoment(next); setRetry(x => x + 1); }} /></SidebarSection>
   <SidebarSection title="起卦" storageKey="guice.qigua"><SelectField label="起卦法" value={fa} onChange={v=>change("fa",v)} options={methods}/><p className="guice-hint mt-[3px] mb-[7px] text-[11px] text-xy-text-muted">{fa==="zhangchi"?"本法不加时（寸数不用）":"本法加时"}</p>
    {fa==="baoshu"&&field("所报之数（一数或两数，逗号分）",<TextInput aria-label="所报之数" value={inputs.nums} placeholder="如 35 或 3,2" onChange={e=>put("nums",e.currentTarget.value)}/>)}
    {fa==="wushu"&&number("wuShu","物数")}{fa==="shengyin"&&number("shengShu","声数")}
    {fa==="zizhan"&&<>{field("所占之字",<TextInput aria-label="所占之字" value={inputs.text} onChange={e=>put("text",e.currentTarget.value)}/>)}<SelectField label="书体" value={inputs.shu} onChange={v=>put("shu",v)} options={items([["kai","楷书"],["cao","草书（一字则不可得卦）"]])}/>
      {textLength===1&&inputs.shu==="kai"&&<>{number("leftStrokes","左之阳画")}{number("rightStrokes","右之阴画")}</>}
      {textLength>=4&&textLength<=10&&field(`平仄声调（${textLength} 字，逗号分）`,<TextInput aria-label="平仄声调" value={inputs.tones} onChange={e=>put("tones",e.currentTarget.value)}/>)}</>}
    {fa==="zhangchi"&&<>{number("zhang","丈数")}{number("chi","尺数")}</>}{fa==="chicun"&&<>{number("chi","尺数")}{number("cun","寸数")}</>}
    {["dongwu","duanfa"].includes(fa)&&<><SelectField label="物之卦" value={inputs.wuGuaNum} onChange={v=>put("wuGuaNum",v)} options={guaOptions}/><SelectField label="所来之方位" value={inputs.fangGuaNum} onChange={v=>put("fangGuaNum",v)} options={guaOptions}/></>}
    {fa==="jingwu"&&<SelectField label="静物之属" value={inputs.kind} onChange={v=>put("kind",v)} options={["屋宅初创","树木初置","器置成","群物之动","江河山石"].map(x=>({value:x,label:x}))}/>}
    {["weiren","ziji"].includes(fa)&&<><SelectField label="所取之端" value={inputs.qu} onChange={v=>put("qu",v)} options={items([["yusheng","语声字数"],["renpin","人品"],["shen","取诸身"],["wu","取诸物"],["fuse","服色"],["shijian","年月日时"],["laiyi","书写来意"]])}/>{number("shu2","其数")}</>}
    {field("占事",<TextAreaField aria-label="占事" rows={2} value={inputs.askEvent} placeholder="所占何事" onChange={e=>put("askEvent",e.currentTarget.value)}/>)}
   </SidebarSection>
   <SidebarSection title="流派" storageKey="guice.school"><SelectField label="流派预设" value={settings.school} onChange={selectSchool} options={settings.school==="custom"?[...schools,{value:"custom",label:"自定义"}]:schools}/></SidebarSection>
   <SidebarSection title="演算" storageKey="guice.calculation"><div className="wangji-form-grid">
    <SelectField label="演数" value={settings.yanshuFa} onChange={v=>change("yanshuFa",v)} options={items([["ce","策数"],["gui","轨数"]])}/>
    <SelectField label="数字配卦" value={settings.qiguaShu} onChange={v=>change("qiguaShu",v)} options={items([["xiantian","五行生成数（先天）"],["houtian","后天正数"],["jiuchou","九畴数（大定）"]])}/>
    {settings.qiguaShu==="houtian"&&<SelectField label="五·十寄宫" value={settings.jiGongMode} onChange={v=>change("jiGongMode",v)} options={items([["ganrou","刚柔日动态（默认）"],["wuGen","五寄艮·十寄坤"],["wuKun","五寄坤·十寄艮"]])}/>}
    <SelectField label="数系" value={settings.shuXi} onChange={v=>change("shuXi",v)} options={items([["zhouyi","周易数"],["meihua","梅花"]])}/>
    {(settings.qiguaShu==="jiuchou"||settings.school==="dading")&&<SelectField label="六十甲子定数" value={settings.dadingTable} onChange={v=>change("dadingTable",v)} options={items([["xinyifawei","心易发微本"],["dading","大定本"]])}/>}
    <SelectField label="十应名目" value={settings.shiyingSet} onChange={v=>change("shiyingSet",v)} options={items([["xinyifawei","心易发微版（默认）"],["meihua","梅花原书版"],["rizhen","日辰秘文版"]])}/>
    {settings.shuXi!=="meihua"&&<><CheckboxField label="神煞" checked={settings.shenSha} disabled={!settings.shiFang} onChange={v=>change("shenSha",v)}/><CheckboxField label="时方" checked={settings.shiFang} onChange={v=>change("shiFang",v)}/></>}
   </div>{settings.shiFang&&settings.shuXi!=="meihua"&&<SelectField label="占者所坐立之方" value={inputs.fangKey} onChange={v=>put("fangKey",v)} options={items([["","未录"],["N","北"],["NE","东北"],["E","东"],["SE","东南"],["S","南"],["SW","西南"],["W","西"],["NW","西北"]])}/>}</SidebarSection>
   <Button variant="default" className="guice-cast w-full" disabled={!course||loading} onClick={()=>void cast()} type="button">起卦</Button>
   {calendarError&&<p role="alert" className="wangji-error">{calendarError} <Button size="sm" onClick={()=>setRetry(x=>x+1)} variant="outline" type="button">重试</Button></p>}
   {error&&<p role="alert" className="wangji-error">{error}</p>}{loading&&<p role="status">正在计算轨策盘…</p>}
  </aside>;
 const stage = <main className="wangji-center" aria-label="轨策盘面">{panReady&&p?<article className="wangji-board guice-board"><header><div><h2>皇极轨策</h2><span>{settings.yanshuFa==="gui"?"轨数":"策数"} · {methods.find(x=>x.value===p.gua?.fa)?.label||"起卦"}{p.askEvent?` · ${p.askEvent}`:""}</span></div><span>{fmt(p.gua?.dongYao)} 爻动</span></header>
   <div className="wangji-hex-grid">{([["本卦",b.ben,p.gua?.name,`体 ${fmt(hu.tiGua)}／用 ${fmt(hu.yongGua)}`],["互卦",null,`${fmt(hu.tiHu)}／${fmt(hu.yongHu)}`,"体互／用互"],["变卦",b.bian,p.bianName,"事之终"],["错卦",b.cuo,`${fmt(cuo.up)}／${fmt(cuo.lo)}`,"事之反面"],["综卦",b.zong,`${fmt(zong.up)}／${fmt(zong.lo)}`,"对方所见"]] as const).map(([label,hex,name,sub],i)=><div className="wangji-hex" key={String(label)}><small>{label}</small>{hex?<Lines lines={object(hex).lines} dong={i===0?p.gua?.dongYao:undefined}/>:<div className="guice-hu"><div><Lines lines={tri[String(hu.tiHu||"")]}/><small>体</small></div><div><Lines lines={tri[String(hu.yongHu||"")]}/><small>用</small></div></div>}<strong>{fmt(name)}</strong><small>{sub}</small></div>)}</div>
   <h4>四位盘 · {settings.yanshuFa==="gui"?"轨数":"策数"} {fmt(yan.value)}</h4><div className="guice-four">{list(yan.siwei).map((x,i)=><div key={i}><span>{fmt(x.wei)}</span><strong>{x.empty?"空":fmt(x.value)}</strong><span>{fmt(x.gua)} {String(x.wuxing||"")}</span><small>{[x.borrowed,x.guaBorrow].filter(Boolean).map(String).join("・")}</small></div>)}</div>
   <div className="wangji-meta-grid"><div><span>身数</span><strong>{fmt(yan.body)}</strong></div><div><span>{settings.yanshuFa==="gui"?"轨数":"策数"}</span><strong>{fmt(yan.value)}</strong><small>{fmt(yan.formula)}</small></div><div><span>体用</span><strong>{fmt(tiYong.key)}</strong><small>{fmt(tiYong.duan)}</small></div><div><span>主算／客算</span><strong>{fmt(zhuKeRec.zhuSuan)}／{fmt(zhuKeRec.keSuan)}</strong><small>{fmt(zhuKeRec.sheng)}</small></div>{Boolean(history.zhiNian)&&<div><span>值年卦</span><strong>{fmt(zhiNian.gua)}</strong><small>{fmt(zhiNian.year)} 年</small></div>}{Boolean(zhiNian.shiGua)&&<div><span>世卦</span><strong>{fmt(zhiNianShi.gua)}</strong><small>{fmt(zhiNianShi.from)}–{fmt(zhiNianShi.to)}</small></div>}{Boolean(history.biGua)&&<div><span>月建辟卦</span><strong>{fmt(biGua.gua)}</strong><small>{fmt(biGua.xiao)}</small></div>}</div>
   {p.dading&&<><h4>大定起数 · {fmt(p.dading.value)}</h4><ol>{list(p.dading.steps).map((x,i)=><li key={i}>{fmt(x.label)}：{fmt(x.detail)} → {fmt(x.value)}</li>)}</ol></>}
  </article>:<p className="wangji-empty">{loading?"正在计算轨策盘…":"请选择起卦法，点击起卦。"}</p>}</main>;
 const details = <aside className="wangji-information" aria-label="轨策信息"><h3>轨策信息</h3><WorkbenchInfoTabs label="轨策信息" items={tabs} value={tab} onChange={setTab}>{info()}</WorkbenchInfoTabs></aside>;
 const guicePlainResult = panReady&&p
   ? {
       guaName: `${fmt(p.gua?.name)}${p.bianName ? ` → ${fmt(p.bianName)}` : ""}`,
       subBadge: `${settings.yanshuFa === "gui" ? "轨数" : "策数"} ${fmt(yan.value)}`,
       detailNote: tiYong.key ? `体用：${fmt(tiYong.key)}（${fmt(tiYong.duan)}）` : undefined,
     }
   : undefined;
 return <CnyibuDualPersonaWrapper kind="guice" title="皇极轨策" chart={chart} result={guicePlainResult}>
  <ResultShell kind="guice" rootClassName="guice-shell xy-workbench-frame" ariaLabel="皇极轨策结果">
   <TechniqueQuickFunctions kind="guice" label="轨策" save hasResult={panReady}
    actions={[{ label: "起卦", desktopOnly: true, onClick: () => void cast(), disabled: !course || loading }]} />
  <ResponsiveWorkbench desktopColumns="standard" desktopFill title="皇极轨策" className="wangji-workspace guice-workspace mundane-mobile-workbench"
   overlayClassName="mundane-mobile-overlay" settings={settingsPanel} details={details}
   desktopContent={<>{settingsPanel}{stage}{details}</>}
   stage={<div className="mundane-mobile-stage">
    <div className="mundane-mobile-actions"><Button variant="default" disabled={!course||loading} onClick={()=>void cast()} type="button">起卦</Button></div>
    {calendarError&&<p role="alert" className="wangji-error">{calendarError} <Button size="sm" onClick={()=>setRetry(x=>x+1)} variant="outline" type="button">重试</Button></p>}
    {error&&<p role="alert" className="wangji-error">{error}</p>}{loading&&<p role="status">正在计算轨策盘…</p>}
    {panReady?<><p className="mundane-mobile-scroll-hint">左右滑动查看完整盘面</p><div className="mundane-mobile-chart-scroll guice-mobile-chart-scroll" role="region" aria-label="轨策盘面放大查看" tabIndex={0}>{stage}</div></>:stage}
   </div>} />
 </ResultShell>
 </CnyibuDualPersonaWrapper>;
}
