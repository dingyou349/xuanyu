import {invokeUniversalBackendRpc} from '../tauriBridge';
import {indiaTransitRequestKey,validateIndiaTransitResult,type IndiaTransitRequest,type IndiaTransitResult} from './indiaTransit';

export type IndiaTransitEntry={start:string;transitPlanet:string;transitKind:string;transitDays:number;ayanamsa:string;result:IndiaTransitResult};
const cache=new Map<string,IndiaTransitEntry>();
const inflight=new Map<string,Promise<IndiaTransitEntry>>();
const listeners=new Set<()=>void>();
let revision=0;
export const subscribeIndiaTransit=(listener:()=>void)=>{listeners.add(listener);return()=>{listeners.delete(listener);};};
export const indiaTransitRevision=()=>revision;
function notify(){revision++;listeners.forEach(listener=>listener());}
export function getIndiaTransitEntry(request:IndiaTransitRequest):IndiaTransitEntry|undefined{
  return cache.get(indiaTransitRequestKey(request));
}
/** Cache only validated native results, in sixteen source/start/selection slots. */
export function loadIndiaTransit(request:IndiaTransitRequest,force=false):Promise<IndiaTransitEntry>{
  const key=indiaTransitRequestKey(request);
  if(!force){
    const cached=cache.get(key);if(cached)return Promise.resolve(cached);
    const active=inflight.get(key);if(active)return active;
  }else cache.delete(key);
  const task=Promise.resolve().then(()=>invokeUniversalBackendRpc<{ResultCode?:number|string|null;message?:string;Result?:unknown;result?:unknown}|null>('astroextra/transitevents',request)).then(response=>{
    if(response?.ResultCode!=null&&Number(response.ResultCode)!==0)throw Error(response?.message||'穿界计算失败');
    const result=validateIndiaTransitResult(response?.Result??response?.result??response);
    if(result.days!==request.transitDays||result.rows.some(row=>row.kind!==request.transitKind||request.transitPlanet!=='all'&&row.planet!==request.transitPlanet))throw Error('穿界结果与所选范围不一致');
    const entry={start:request.transitStart,transitPlanet:request.transitPlanet,transitKind:request.transitKind,
      transitDays:request.transitDays,ayanamsa:request.siderealAyanamsa,result};
    if(inflight.get(key)===task){
      cache.delete(key);cache.set(key,entry);
      while(cache.size>16)cache.delete(cache.keys().next().value!);
      notify();
    }
    return entry;
  }).finally(()=>{if(inflight.get(key)===task)inflight.delete(key);});
  inflight.set(key,task);
  return task;
}
export function clearIndiaTransitCache(){cache.clear();inflight.clear();notify();}
