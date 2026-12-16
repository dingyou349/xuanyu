import {localZhufangModel as referenceModel,zhufangSnapshotLines as referenceLines} from "./zhufangArts.js";
import {artsCivilParams,type ArtsParams} from "../eastasia/input";
export {ZHUFANG_TABS,MAYAN_CORRELATIONS,
  HD_CENTER_CN,HD_TYPE_CN,HD_AUTHORITY_CN,HD_PROFILE_CN,HD_DEFINITION_CN,HD_POINT_CN,SPIRIT_POINT_CN,
  mayanDate,gregorianToJdn,} from "./zhufangArts.js";
export type LocalZhufangModel=NonNullable<ReturnType<typeof referenceModel>>;

export interface ZhufangHumanDesign {
  type: string;
  authority: string;
  profile: number[];
  definition: number;
  cross: number[];
  defined: string[];
  channels: Array<{ gates: number[]; centers?: string[] }>;
  personality: Array<{ id: string; gate: number; line: number; lon?: number; center?: string }>;
  design: Array<{ id: string; gate: number; line: number; lon?: number; center?: string }>;
  birthJd?: number;
  designJd?: number;
  trueNode?: boolean;
  [key: string]: unknown;
}

export interface ZhufangSpiritLetter {
  glyph: string;
  name: string;
  index: number;
}

export interface ZhufangSpiritHouseRow {
  house?: number;
  almuten: string;
  score: number;
  letter: ZhufangSpiritLetter;
  lon?: number;
  cusp?: number;
}

export interface ZhufangSpiritNames {
  asc?: number;
  quadrant?: number;
  ibnEzra: Array<{ id: string; lon?: number | null; letter: ZhufangSpiritLetter | null }>;
  eleventh: ZhufangSpiritHouseRow;
  quadrantRows: ZhufangSpiritHouseRow[];
  [key: string]: unknown;
}

export type ZhufangRemote={humanDesign:ZhufangHumanDesign|null;spiritNames:ZhufangSpiritNames|null};

export function localZhufangModel(source:ArtsParams,settings:ArtsParams={}):LocalZhufangModel|null {
  const params=artsCivilParams(source);
  if(!params) return null;
  try{return referenceModel(params,settings);}catch{return null;}
}
export function zhufangSnapshotLines(local:LocalZhufangModel|null,remote:ZhufangRemote|null,settings:ArtsParams={}):string[] {
  if(local) return referenceLines(local,remote,settings);
  return ["出生日期无效，历法未算出。","[人类图]","人类图未算出。","[灵名字母]","灵名字母未算出。"];
}
