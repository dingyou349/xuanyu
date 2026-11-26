import {useEffect,useRef,useState} from 'react';
import type {PdEventRow,PdQueryParams} from './primaryDirectionEngine';
import {invokeAstroPredictiveNative} from './astroPredictiveNativeRpc';

export interface PdLensPoint {lon:number;lat:number;ra:number;decl:number;raZ?:number;declZ?:number;}
type Points=Record<string,PdLensPoint>;
type Candidate={row:PdEventRow;x:number;y:number};
type Active=Candidate&{key:string};
type Result={key:string;points?:Points;error?:string};

/** Fetch only on hover; retain results only for the applied natal chart and PD query. */
export function usePdTableLens(query:PdQueryParams|null){
 const key=query?JSON.stringify(query):'';
 const currentKey=useRef(key);currentKey.current=key;
 const alive=useRef(true),pending=useRef<string|null>(null),timer=useRef<ReturnType<typeof setTimeout>|null>(null);
 const [active,setActive]=useState<Active|null>(null),[result,setResult]=useState<Result|null>(null);
 const resultRef=useRef(result);resultRef.current=result;
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;if(timer.current)clearTimeout(timer.current);};},[]);
 useEffect(()=>{if(timer.current)clearTimeout(timer.current);setActive(null);},[key]);
 const setLens=(candidate:Candidate|null)=>{
  if(timer.current){clearTimeout(timer.current);timer.current=null;}
  if(!candidate){setActive(null);return;}
  if(!query||!key)return;
  timer.current=setTimeout(()=>{
   if(currentKey.current!==key)return;
   setActive({...candidate,key});
   if(resultRef.current?.key===key&&resultRef.current.points)return;
   if(pending.current===key)return;
   pending.current=key;setResult({key});
   invokeAstroPredictiveNative<{points?:Points}>('astro_predictive_native',{
    method:'pd_sky_geometry',params:query,
   }).then(data=>{
    if(!data?.points||typeof data.points!=='object'||Array.isArray(data.points))
     throw Error('天球响应缺少点表');
    if(alive.current&&currentKey.current===key)setResult({key,points:data.points});
   }).catch(error=>{
    if(alive.current&&currentKey.current===key)
     setResult({key,error:String(error instanceof Error?error.message:error)});
   }).finally(()=>{if(pending.current===key)pending.current=null;});
  },350);
 };
 return {setLens,active:active?.key===key?active:null,
  result:result?.key===key?result:null};
}
