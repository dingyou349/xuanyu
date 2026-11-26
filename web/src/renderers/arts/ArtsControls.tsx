import { ResultFeedback } from "@/components/shared/ResultFeedback";
import { SectionHeader } from "@/components/shared/SectionHeader";
import { Table as SharedTable } from "@/components/ui/table";
import {useState,useSyncExternalStore,type ReactNode} from "react";
import {Button} from "../../components/ui/button";
import type {Chart} from "../../types";
import {LiuYaoTimePlace,type LiuYaoTimePlaceValue} from "../liuyao/LiuYaoTimePlace";
import {LabSelect} from "../auxiliary/LabControls";
import {artsBirthParams} from "../../platform/eastasia/input";
import {civilInputDateKey} from "../../platform/calendar/civilCalendar";
import {sourceSignature} from "../../ai/sourceIdentity";
import {subscribeAuxiliaryLabSettings,auxiliaryLabSettingsFingerprint} from "../auxiliary/labCalculationSettings";

export function useArtsSettings<T>(store:{subscribe:(f:()=>void)=>()=>void;serialized:()=>string}):T {
  return JSON.parse(useSyncExternalStore(store.subscribe,store.serialized,store.serialized));
}
export function useArtsGlobals(){
  // Native requests use these same shared classical choices. View settings from
  // other labs can notify us, but unchanged native params never trigger a fetch.
  return useSyncExternalStore(subscribeAuxiliaryLabSettings,
    ()=>JSON.stringify(auxiliaryLabSettingsFingerprint(["transformchart"])),()=>"");
}
export function useArtsSource(chart:Chart,onRecalculate?:(params:Record<string,any>)=>void){
  const key=sourceSignature(chart);
  const [local,setLocal]=useState<{key:string;params:Record<string,any>}|null>(null);
  const params=local?.key===key?local.params:chart.params;
  const effective={...chart,params} as Chart;
  const sourceKey=sourceSignature(effective);
  const [error,setError]=useState("");
  const commit=(patch:Record<string,any>)=>{
    const next=artsBirthParams({...params,...patch});
    if(!next){setError("请选择有效的出生日期、时间、时区与地点。");return;}
    setError("");
    const values={...params,...next,latitude:next.lat,longitude:next.lon,gender:next.gender===0?"female":"male"};
    const payload={...values,options:{...params.options,...patch,ad:next.ad,lat:next.lat,lon:next.lon}};
    if(onRecalculate)onRecalculate(payload);else setLocal({key,params:payload});
  };
  return {chart:effective,params,sourceKey,error,commit};
}
function placeOf(params:Record<string,any>):LiuYaoTimePlaceValue{
  return {date:civilInputDateKey(params.date,params.ad),time:params.time??"",zone:params.zone??"",
    latitude:params.latitude??params.lat,longitude:params.longitude??params.lon,cityName:params.cityName??params.place??""};
}
export function ArtsSourceControls({label,params,commit,error,gender=false}:{label:string;params:Record<string,any>;commit:(p:Record<string,any>)=>void;error:string;gender?:boolean}){
  const key=JSON.stringify(params),[draft,setDraft]=useState<{key:string;value:LiuYaoTimePlaceValue}|null>(null);
  const value=draft?.key===key?draft.value:placeOf(params);
  const changeTimePlace=(next:LiuYaoTimePlaceValue)=>{
    setDraft({key,value:next});
    commit({date:next.date,time:next.time,zone:next.zone,ad:next.date.startsWith("-")?-1:1,
      lat:next.latitude,latitude:next.latitude,lon:next.longitude,longitude:next.longitude,cityName:next.cityName,place:next.cityName});
  };
  return <>
    <LiuYaoTimePlace label={label} value={value} referenceView className="arts-time-place" onChange={changeTimePlace} onApply={changeTimePlace}/>
    {gender&&<ArtsSelect label="性别" value={artsBirthParams(params)?.gender===0?"0":"1"} choices={[["1","男"],["0","女"]]} onChange={value=>commit({gender:value==="0"?"female":"male"})}/>}
    <ResultFeedback error={error} />
  </>;
}
export function ArtsSelect({label,value,choices,onChange}:{label:string;value:string;choices:readonly (readonly [string,string])[];onChange:(v:string)=>void}){
  return <LabSelect label={label} value={value} groups={[{items:choices.map(([value,label])=>({value,label}))}]} onChange={onChange}/>;
}
export function ArtsTable({title,headers,rows}:{title:string;headers:string[];rows:ReactNode[][]}){
  return <section className="arts-table-panel"><SectionHeader title={title} titleAs="h3" />
    <SharedTable density="compact" containerProps={{"className":"arts-table-scroll","role":"region","aria-label":`${title}表格，可横向滚动`,"tabIndex":0}} aria-label={title}><thead><tr>{headers.map((label,i)=><th scope="col" key={i}>{label}</th>)}</tr></thead>
      <tbody>{rows.map((row,i)=><tr key={i}>{row.map((value,j)=><td key={j}>{value??"—"}</td>)}</tr>)}</tbody></SharedTable>
  </section>;
}
export function ArtsKv({title,rows}:{title:string;rows:ReactNode[][]}){return <ArtsTable title={title} headers={["项","值"]} rows={rows}/>;}
export function ArtsRetry({error,loading,onRetry,label}:{error?:string;loading:boolean;onRetry:()=>void;label:string}){
  return <div className="arts-native-status"><ResultFeedback loading={loading} loadingText={<>正在计算{label}…</>} error={error ? <>{label}计算失败：{error}</> : undefined}/>
    <Button type="button" disabled={loading} onClick={onRetry}>{label==="本命"?"重试本命":"重算诸方"}</Button></div>;
}
