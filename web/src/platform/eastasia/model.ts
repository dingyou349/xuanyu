import {buildEastAsiaModel as referenceModel,eastAsiaSnapshotLines as referenceSnapshotLines} from "./eastAsiaSnapshot.js";
import {artsBirthParams,type ArtsParams} from "./input";
export {tibetanDateText,EAST_ASIA_TABS,EAST_ASIA_SNAPSHOT_SECTIONS} from "./eastAsiaSnapshot.js";

export type EastAsiaModel=NonNullable<ReturnType<typeof referenceModel>>;
/** Reference /chart returns its objects in longitude order; the native loader
 * keeps a display order, so reorder only a copy used for the AI snapshot. */
export function eastAsiaSnapshotLines(model:EastAsiaModel|null):string[] {
  if(!model)return referenceSnapshotLines(model);
  return referenceSnapshotLines({...model,iching:{...model.iching,rows:[...model.iching.rows].sort((a:any,b:any)=>a.lon-b.lon)}});
}
export function buildEastAsiaModel(source:ArtsParams,chart:unknown,settings:ArtsParams={},nowMs=Date.now()):EastAsiaModel|null {
  const params=artsBirthParams(source);
  if(!params||!Number.isFinite(nowMs)) return null;
  try {return referenceModel(params,chart,settings,nowMs);}
  catch {return null;}
}
export function buildEastAsiaSnapshotText(source:ArtsParams,chart:unknown,settings:ArtsParams={},nowMs=Date.now()):string {
  return eastAsiaSnapshotLines(buildEastAsiaModel(source,chart,settings,nowMs)).join("\n");
}
