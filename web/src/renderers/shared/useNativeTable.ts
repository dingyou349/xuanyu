import {useContext,useEffect,useRef,useState,useSyncExternalStore} from 'react';
import {TechniqueVisibility} from '../../pages/technique/TechniqueVisibility';
const subscribeVisibility=(listener:()=>void)=>{document.addEventListener('visibilitychange',listener);return()=>document.removeEventListener('visibilitychange',listener);};
const documentVisible=()=>typeof document==='undefined'||document.visibilityState!=='hidden';
export function useCalculationVisible(active=true){
  const parent=useContext(TechniqueVisibility);
  return useSyncExternalStore(subscribeVisibility,documentVisible,()=>true)&&parent&&active;
}
/** Sequence guards protect display/snapshots; native CPU work may still finish. */
export function useNativeTable<T>(key:string,active:boolean,load:(force:boolean)=>Promise<T>){
  const visible=useCalculationVisible(active),[retry,setRetry]=useState(0);
  const token=`${key}:${retry}`,loadRef=useRef(load);loadRef.current=load;
  const [state,setState]=useState<{token:string;result?:T;error?:string}|null>(null);
  const current=useRef({token,visible});current.current={token,visible};
  useEffect(()=>{
    if(!visible||!key||state?.token===token)return;
    let stopped=false;
    const finish=(value:{result?:T;error?:string})=>{if(!stopped&&current.current.visible&&current.current.token===token)setState({token,...value});};
    const timeout=setTimeout(()=>{finish({error:'计算超时，请重试'});stopped=true;},65000);
    Promise.resolve().then(()=>{if(stopped||!current.current.visible||current.current.token!==token)throw Error('计算已取消');return loadRef.current(retry>0);})
      .then(result=>finish({result})).catch(e=>finish({error:e instanceof Error?e.message:String(e)})).finally(()=>clearTimeout(timeout));
    return()=>{stopped=true;clearTimeout(timeout);};
  },[key,token,retry,visible]);
  const shown=visible&&state?.token===token?state:null;
  return {visible,result:shown?.result,error:shown?.error,loading:visible&&!!key&&!shown,retry:()=>setRetry(n=>n+1)};
}
