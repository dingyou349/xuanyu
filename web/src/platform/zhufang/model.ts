import {localZhufangModel as referenceModel,zhufangSnapshotLines as referenceLines} from "./zhufangArts.js";
import {artsCivilParams,type ArtsParams} from "../eastasia/input";
export {ZHUFANG_TABS,MAYAN_CORRELATIONS,ZHUFANG_SNAPSHOT_SECTIONS,TZOLKIN_NAMES,HAAB_MONTHS,DREAMSPELL_SEALS,DREAMSPELL_TONES,
  HD_CENTER_CN,HD_TYPE_CN,HD_AUTHORITY_CN,HD_PROFILE_CN,HD_DEFINITION_CN,HD_POINT_CN,SPIRIT_POINT_CN,
  mayanDate,gregorianToJdn,dreamspell} from "./zhufangArts.js";
export type LocalZhufangModel=NonNullable<ReturnType<typeof referenceModel>>;
export type ZhufangRemote={humanDesign:Record<string,any>|null;spiritNames:Record<string,any>|null};

export function localZhufangModel(source:ArtsParams,settings:ArtsParams={}):LocalZhufangModel|null {
  const params=artsCivilParams(source);
  if(!params) return null;
  try{return referenceModel(params,settings);}catch{return null;}
}
export function zhufangSnapshotLines(local:LocalZhufangModel|null,remote:ZhufangRemote|null,settings:ArtsParams={}):string[] {
  if(local) return referenceLines(local,remote,settings);
  return ["出生日期无效，历法未算出。","[人类图]","人类图未算出。","[灵名字母]","灵名字母未算出。"];
}
