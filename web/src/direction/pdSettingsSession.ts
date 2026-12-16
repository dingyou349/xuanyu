import {primaryNatalKey} from './primaryEventSelection';
import {PD_SYNC_REV} from '../ai/original/astro/primaryDirectionSync';
import {isRecord, type DirectionParamsLike, type UnknownRecord} from './directionTypes';

const STORAGE='xuanyu.primary.settings.session.v1';
export function readPdSession(params:DirectionParamsLike):UnknownRecord{
 try {
  const value: unknown=JSON.parse(sessionStorage.getItem(STORAGE)||'null');
  return isRecord(value)&&value.natalKey===primaryNatalKey(params)&&isRecord(value.options)?value.options:{};
 } catch { return {}; }
}
export function readPdSessionApplied(params:DirectionParamsLike):{options:UnknownRecord;rowsCount:number}|null{
 try{
  const value: unknown=JSON.parse(sessionStorage.getItem(STORAGE)||'null');
  const applied=isRecord(value)&&isRecord(value.applied)?value.applied:null;
  if(!isRecord(value)||value.natalKey!==primaryNatalKey(params)||!applied||applied.revision!==PD_SYNC_REV||
   !isRecord(applied.options)||typeof applied.rowsCount!=='number'||!Number.isInteger(applied.rowsCount)||applied.rowsCount<0)return null;
  return {options:applied.options,rowsCount:applied.rowsCount};
 }catch{return null;}
}
/** Only record an applied result after a successful native table calculation. */
export function writePdSession(params:DirectionParamsLike,options:UnknownRecord,rowsCount?:number){
 try {
  const natalKey=primaryNatalKey(params);let previous:unknown=null;
  try{previous=JSON.parse(sessionStorage.getItem(STORAGE)||'null');}catch{/* replace malformed session */}
  const applied=rowsCount===undefined?(isRecord(previous)&&previous.natalKey===natalKey?previous.applied:undefined):
   {options,rowsCount,revision:PD_SYNC_REV};
  sessionStorage.setItem(STORAGE,JSON.stringify({natalKey,options,...(applied?{applied}:{})}));
 } catch { /* storage can be unavailable */ }
}
