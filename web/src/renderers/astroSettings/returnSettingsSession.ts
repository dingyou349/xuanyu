import {useEffect,useSyncExternalStore} from 'react';
import {sourceSignature} from '../../ai/sourceIdentity';
import {CLASSICAL_GLOBALS_EVENT,classicalGlobalValue} from '../astroClassical/classicalChartGlobals.js';

type ReturnSettings={solarReturnVariant:string;returnLatitudeMode:string};
type ReturnSettingsChart={id?:unknown;name?:unknown}|null|undefined;
type ReturnSettingsParams={
 solarReturnVariant?:unknown;
 returnLatitudeMode?:unknown;
 options?:{solarReturnVariant?:unknown;returnLatitudeMode?:unknown}|Record<string,unknown>;
};
const strVal=(value:unknown):string|undefined=>(typeof value==='string'&&value?value:undefined);
const sessions=new Map<string,Partial<ReturnSettings>>();
const listeners=new Set<()=>void>();
let revision=0;
const subscribe=(listener:()=>void)=>{listeners.add(listener);return()=>listeners.delete(listener);};
const snapshot=()=>revision;
const publish=()=>{revision++;listeners.forEach(listener=>listener());};

/** Per-chart edits survive navigation while explicit saved values beat global defaults. */
export function useReturnSettingsSession(chart:ReturnSettingsChart,params:ReturnSettingsParams={}):ReturnSettings & {edited:Partial<ReturnSettings>}{
 useSyncExternalStore(subscribe,snapshot,()=>0);
 const source=chart?`${String(chart.id??chart.name??'')}|${sourceSignature(chart)}`:'';
 useEffect(()=>{
  if(!source)return;
  const changed=(event:Event)=>{
   const key=(event as CustomEvent<{key?:string}>).detail?.key;
   if(key!=='solarReturnVariant'&&key!=='returnLatitudeMode'&&key!=='*')return;
   const previous=sessions.get(source)||{};
   sessions.set(source,{
    ...previous,
    ...(key==='solarReturnVariant'||key==='*'?{solarReturnVariant:String(classicalGlobalValue('solarReturnVariant'))}:{}),
    ...(key==='returnLatitudeMode'||key==='*'?{returnLatitudeMode:String(classicalGlobalValue('returnLatitudeMode'))}:{})
   });
   publish();
  };
  window.addEventListener(CLASSICAL_GLOBALS_EVENT,changed);
  return()=>window.removeEventListener(CLASSICAL_GLOBALS_EVENT,changed);
 },[source]);
 const current=sessions.get(source);
 return {
  solarReturnVariant:current?.solarReturnVariant??strVal(params.solarReturnVariant)??strVal(params.options?.solarReturnVariant)??String(classicalGlobalValue('solarReturnVariant')),
  returnLatitudeMode:current?.returnLatitudeMode??strVal(params.returnLatitudeMode)??strVal(params.options?.returnLatitudeMode)??String(classicalGlobalValue('returnLatitudeMode')),
  edited:current??{}
 };
}

export function __resetReturnSettingsSession(){sessions.clear();publish();}
