import {artsCalculationParams} from "../../renderers/arts/artsCalculation";
import {sourceSignature} from "../../ai/sourceIdentity";
import {eastAsiaSettingsStore,zhufangSettingsStore,readArtsFlowYear} from "./settings";
import {eastAsiaClockBucket} from "./artsClock";

export type ArtsModule="dongya"|"zhufang";
export function artsSourceParams(source:Record<string,any>):Record<string,any>{
  const p=source.params??source.result?.params??{},birth=String(p.birth??"").split(/[ T]/);
  return {...p.options,...p,date:p.date??birth[0],time:p.time??birth[1]};
}
export function artsFingerprintForParams(params:Record<string,any>,sourceKey:string,module:ArtsModule,now=Date.now()){
  let calculation:Record<string,any>|null=null;
  try{calculation=artsCalculationParams(params);}catch{/* Local date calendars can remain available. */}
  if(module==="zhufang"){
    const {mayanCorrelation,hdTrueNode,spiritQuadrant}=zhufangSettingsStore.read();
    return {module,calculation,mayanCorrelation,hdTrueNode,spiritQuadrant};
  }
  const {fenyeVersion,ichingMerge}=eastAsiaSettingsStore.read();
  return {module,calculation,fenyeVersion,ichingMerge,flowYear:readArtsFlowYear(sourceKey),clock:eastAsiaClockBucket(params,now)};
}
export function artsSettingsFingerprint(source:Record<string,any>|null|undefined,keys:readonly string[],now=Date.now()){
  if(!source)return null;
  const modules=keys.filter((key):key is ArtsModule=>key==="dongya"||key==="zhufang");
  if(!modules.length)return null;
  const key=sourceSignature(source),params=artsSourceParams(source);
  return modules.map(module=>artsFingerprintForParams(params,key,module,now));
}
