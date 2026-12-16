import { ResultFeedback } from "@/components/ui/feedback";
import { SectionHeader } from "@/components/shared/SectionHeader";
import { Table as SharedTable } from "@/components/ui/table";
import {useState,useSyncExternalStore,type ReactNode} from "react";
import {Button} from "../../components/ui/button";
import type {Chart} from "../../types";
import {TimePlaceControls,type TimePlaceValue} from "../../components/time/TimePlaceControls";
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
export type ArtsParamsRecord = Record<string, unknown>;
export function useArtsSource(chart:Chart,onRecalculate?:(params:ArtsParamsRecord)=>void){
  const key=sourceSignature(chart);
  const [local,setLocal]=useState<{key:string;params:ArtsParamsRecord}|null>(null);
  const params:ArtsParamsRecord=local?.key===key?local.params:(chart.params as unknown as ArtsParamsRecord);
  const effective={...chart,params} as unknown as Chart;
  const sourceKey=sourceSignature(effective);
  const [error,setError]=useState("");
  const commit=(patch:ArtsParamsRecord)=>{
    const next=artsBirthParams({...params,...patch});
    if(!next){setError("请选择有效的出生日期、时间、时区与地点。");return;}
    setError("");
    const values={...params,...next,latitude:next.lat,longitude:next.lon,gender:next.gender===0?"female":"male"};
    const baseOptions=params.options&&typeof params.options==="object"&&!Array.isArray(params.options)?(params.options as ArtsParamsRecord):{};
    const payload={...values,options:{...baseOptions,...patch,ad:next.ad,lat:next.lat,lon:next.lon}};
    if(onRecalculate)onRecalculate(payload);else setLocal({key,params:payload});
  };
  return {chart:effective,params,sourceKey,error,commit};
}
function coordOf(value:unknown):string|number|undefined{
  return typeof value==="number"||typeof value==="string"?value:undefined;
}
function placeOf(params:ArtsParamsRecord):TimePlaceValue{
  return {date:civilInputDateKey(typeof params.date==="string"?params.date:"",typeof params.ad==="number"?params.ad:undefined),
    time:typeof params.time==="string"?params.time:"",zone:typeof params.zone==="string"?params.zone:"",
    latitude:coordOf(params.latitude??params.lat),longitude:coordOf(params.longitude??params.lon),
    cityName:typeof params.cityName==="string"?params.cityName:typeof params.place==="string"?params.place:""};
}
export function ArtsSourceControls({label,params,commit,error,gender=false}:{label:string;params:ArtsParamsRecord;commit:(p:ArtsParamsRecord)=>void;error:string;gender?:boolean}){
  const key=JSON.stringify(params),[draft,setDraft]=useState<{key:string;value:TimePlaceValue}|null>(null);
  const value=draft?.key===key?draft.value:placeOf(params);
  const changeTimePlace=(next:TimePlaceValue)=>{
    setDraft({key,value:next});
    commit({date:next.date,time:next.time,zone:next.zone,ad:next.date.startsWith("-")?-1:1,
      lat:next.latitude,latitude:next.latitude,lon:next.longitude,longitude:next.longitude,cityName:next.cityName,place:next.cityName});
  };
  return <>
    <TimePlaceControls label={label} value={value} referenceView className="arts-time-place" onChange={changeTimePlace} onApply={changeTimePlace}/>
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
