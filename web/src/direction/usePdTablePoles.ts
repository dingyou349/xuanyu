import {useEffect,useState} from 'react';
import type {PdQueryParams} from './primaryDirectionEngine';
import {invokeAstroPredictiveNative} from './astroPredictiveNativeRpc';

/** Source pole metadata is requested only when the optional column is visible. */
export function usePdTablePoles(query:PdQueryParams|null,enabled:boolean){
 const key=query?JSON.stringify(query):'';
 const [state,setState]=useState<{key:string;poles:Record<string,number>}|null>(null);
 useEffect(()=>{
  if(!enabled||!query||!key||state?.key===key)return;
  let live=true;
  invokeAstroPredictiveNative<{poles?:Record<string,number>}>('astro_predictive_native',{
   method:'pd_poles',params:query,
  }).then(result=>{
   if(!result?.poles||typeof result.poles!=='object'||Array.isArray(result.poles))throw Error('极点响应缺少点表');
   if(live)setState({key,poles:result.poles});
  }).catch(()=>{if(live)setState({key,poles:{}});});
  return()=>{live=false;};
 },[enabled,key]);
 return state?.key===key?state.poles:null;
}
