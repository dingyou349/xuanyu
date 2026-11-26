import { useContext, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { invokeAstroPredictiveNative } from "../../direction/astroPredictiveNativeRpc";
import { TechniqueVisibility } from "../../pages/technique/TechniqueVisibility";
import { invalidateTechniqueSnapshot } from "../../ai/techniqueSnapshots";

export function useLabSettings<T extends object>(store:{serialized:()=>string;subscribe:(listener:()=>void)=>()=>void}):T {
  const value = useSyncExternalStore(store.subscribe,store.serialized,store.serialized);
  return JSON.parse(value) as T;
}

type LabState<T> = {key:string;result?:T;error?:string};
type LabOptions<T> = {method:"transformchart"|"zodiacsystems";params:Record<string,unknown>;sourceKey:string;
  hasBirth:boolean;active?:boolean;publicationKey?:string;validate:(raw:unknown)=>T;onResult:(result:T)=>void};

/** Cancellation isolates late native responses. It does not interrupt Rust CPU work. */
export function useAuxiliaryLabResult<T>({method,params,sourceKey,hasBirth,active=true,publicationKey,validate,onResult}:LabOptions<T>) {
  const parentVisible = useContext(TechniqueVisibility);
  const enabled = parentVisible && active && hasBirth;
  const [revision,setRevision] = useState(0);
  const key = `${method}:${sourceKey}:${JSON.stringify(params)}:${revision}`;
  const [state,setState] = useState<LabState<T>|null>(null);
  const latest = useRef<LabState<T>|null>(null);
  const live=useRef({key,enabled});live.current={key,enabled};
  const publish = useRef(onResult); publish.current = onResult;
  const current = hasBirth && state?.key === key ? state : null;

  useEffect(() => {
    let cancelled = false;
    const cached = latest.current?.key === key ? latest.current : null;
    if (!hasBirth) {invalidateTechniqueSnapshot(method);return;}
    if (!cached?.result) invalidateTechniqueSnapshot(method);
    if (!enabled) return;
    if (cached?.result) { publish.current(cached.result); return; }
    const finish = (next:LabState<T>) => { latest.current=next; setState(next); };
    const timer = setTimeout(() => {
      cancelled = true; invalidateTechniqueSnapshot(method);
      finish({key,error:"计算超时，请重试"});
    },method === "transformchart" ? 60000 : 30000);
    invokeAstroPredictiveNative<unknown>("astro_predictive_native",{method,params})
      .then(raw => {
        if (cancelled || live.current.key!==key || !live.current.enabled) return;
        const result = validate(raw);
        clearTimeout(timer); finish({key,result}); publish.current(result);
      })
      .catch(error => {
        if (cancelled || live.current.key!==key || !live.current.enabled) return;
        clearTimeout(timer); invalidateTechniqueSnapshot(method);
        finish({key,error:error instanceof Error ? error.message : String(error)});
      });
    return () => {cancelled=true;clearTimeout(timer);};
    // The key includes all request values and source identity; callback refs avoid
    // recalculating when only the selected result table changes.
  },[key,enabled,hasBirth,method,validate,publicationKey]);

  return {result:current?.result,error:current?.error,loading:enabled && !current,visible:parentVisible && active,
    retry:() => setRevision(value => value+1)};
}
