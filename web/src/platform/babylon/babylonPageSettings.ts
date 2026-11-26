import {createSharedPageSettingsStore} from '../sharedPageSettingsStore';
import {BABYLON_PARAM_SPEC,SCHEME_ORDER,judgeOpts,schemeOf} from './babylonSchools.js';
type Data=Record<string,any>;
export type BabylonPageSettings={schemeId:string;overrides:Record<string,string|number>};
export const BABYLON_PAGE_SCHEMA={schemeId:{label:'巴比伦派系',def:'swissA10',oneOf:SCHEME_ORDER},
  overrides:{label:'巴比伦逐项口径',type:'map',sparse:true,keys:BABYLON_PARAM_SPEC.reduce((keys:Data,param:Data)=>{
    const values=param.options.map((o:Data)=>o.value);keys[param.key]={def:values[0],oneOf:values};return keys;
  },{})}};
export const babylonPageSettingsStore=createSharedPageSettingsStore<BabylonPageSettings>('horosa.babylon.settings.v1',BABYLON_PAGE_SCHEMA as any);
export function resolveBabylonSettings(params:Data={}):BabylonPageSettings{
  const saved=babylonPageSettingsStore.read();
  const explicit=SCHEME_ORDER.includes(params.babylonScheme)||SCHEME_ORDER.includes(params.schemeId);
  const schemeId=explicit?(params.babylonScheme||params.schemeId):saved.schemeId;
  const overrides:Data={...(!explicit?saved.overrides:{})};
  const given={...params.babylonOverrides,...params.overrides,...(params.babylonEra?{era:params.babylonEra}:{})};
  for(const spec of BABYLON_PARAM_SPEC){if(spec.options.some((o:Data)=>o.value===given[spec.key]))overrides[spec.key]=given[spec.key];}
  return {schemeId,overrides};
}
export function resolveBabylonOptions(params:Data={}):Data{
  const {schemeId,overrides}=resolveBabylonSettings(params),sc=schemeOf(schemeId);
  return {...judgeOpts(schemeId,overrides),ephemerisSource:overrides.ephemerisSource??sc.backend.ephemerisSource,
    solstice:overrides.solstice??sc.backend.solstice,schemeCn:sc.cn};
}
