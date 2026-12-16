import {sourceSignature} from "./sourceIdentity";
import {artsSettingsFingerprint,artsSourceParams,type ArtsModule} from "../renderers/arts/artsFingerprint";
import {eastAsiaSettingsStore,zhufangSettingsStore,readArtsFlowYear} from "../platform/eastasia/settings";
import {buildEastAsiaModel,eastAsiaSnapshotLines} from "../platform/eastasia/model";
import {localZhufangModel,zhufangSnapshotLines,type ZhufangRemote} from "../platform/zhufang/model";
import {loadEastAsiaNatal,loadZhufang} from "../renderers/arts/artsCalculation";

export async function computeArtsMount(source:Record<string,unknown>,module:ArtsModule,options:{signal?:AbortSignal}={}):Promise<string>{
  if(options.signal?.aborted)throw Error("计算已取消");
  const sourceKey=sourceSignature(source),params=artsSourceParams(source),now=Date.now();
  const fingerprint=JSON.stringify(artsSettingsFingerprint(source,[module],now));
  const unchanged=()=>{
    if(options.signal?.aborted)throw Error("计算已取消");
    if(sourceSignature(source)!==sourceKey||JSON.stringify(artsSettingsFingerprint(source,[module]))!==fingerprint)
      throw Error("出生资料、设置或日期已变化，请重新计算");
  };
  if(module==="dongya"){
    const settings={...eastAsiaSettingsStore.read(),flowYear:readArtsFlowYear(sourceKey)};
    let chart:Record<string,unknown>|null=null;
    try{chart=(await loadEastAsiaNatal(params)) as Record<string,unknown>;}catch{/* Five independently computed calendars remain truthful. */}
    unchanged();
    const model=buildEastAsiaModel(params,chart,settings,now);
    if(!model)throw Error("出生资料无法计算东亚诸术");
    return eastAsiaSnapshotLines(model).join("\n");
  }
  const settings=zhufangSettingsStore.read(),local=localZhufangModel(params,settings);
  if(!local)throw Error("出生日期无效，诸方历法未算出");
  let remote:ZhufangRemote|null=null;
  try{remote=await loadZhufang(params,settings);}catch{/* Keep the two local calendars and label missing native results. */}
  unchanged();
  return zhufangSnapshotLines(local,remote,settings).join("\n");
}
