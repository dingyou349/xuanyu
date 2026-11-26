import { useEffect, useMemo, useRef, useState } from "react";
import { sourceSignature } from "../../ai/sourceIdentity";
import { CLASSICAL_PARAM_SPEC } from "../astroClassical/classicalParamSpec.js";
import { getClassicalChartGlobals } from "../astroClassical/classicalChartGlobals.js";
import { buildVerifiedAstroRadix } from "../astroOriginalRadixParams";
import { auxiliaryLabCalculationParams, auxiliaryLabSettingsFingerprint, subscribeAuxiliaryLabSettings } from "./labCalculationSettings";

type Data=Record<string,any>;
/** Apply the wheel's shared classical controls to the same source used by AI. */
export function useLabSource(chart:any,params:Data,source:any,method:"transformchart"|"zodiacsystems",onRecalculate?:(params:Data)=>void) {
  const sourceKey=sourceSignature(source),current=useRef({params,onRecalculate,sourceKey});current.current={params,onRecalculate,sourceKey};
  const [patch,setPatch]=useState<{key:string;values:Data}|null>(null),[,refresh]=useState(0);
  const globals=useRef(getClassicalChartGlobals());
  useEffect(()=>subscribeAuxiliaryLabSettings(()=> {
    const next=getClassicalChartGlobals(),values:Data={};
    for (const spec of CLASSICAL_PARAM_SPEC as Data[]) if (spec.send!=="never" && globals.current[spec.key]!==next[spec.key]) {
      values[spec.key]=next[spec.key];if(spec.backendKey) values[spec.backendKey]=next[spec.key];
    }
    globals.current=next;
    if (Object.keys(values).length) {
      const active=current.current;
      setPatch(previous=>({key:active.sourceKey,values:{...(previous?.key===active.sourceKey?previous.values:{}),...values}}));
      active.onRecalculate?.({...active.params,...values,options:{...active.params.options,...values}});
    }
    refresh(value=>value+1);
  }),[]);
  const local=patch?.key===sourceKey ? patch.values : {};
  const radix=useMemo(()=>buildVerifiedAstroRadix(chart,params),[chart,params]);
  let request:Data={},error="";
  if (radix.hasBirth) try {request=auxiliaryLabCalculationParams({...radix.params,...local});}
  catch (problem) {error=problem instanceof Error ? problem.message : String(problem);}
  return {params:request,hasBirth:radix.hasBirth&&!error,reason:error||radix.reason,sourceKey,
    publicationKey:JSON.stringify(auxiliaryLabSettingsFingerprint([method]))};
}
