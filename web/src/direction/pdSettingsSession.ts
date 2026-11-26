import {primaryNatalKey} from './primaryEventSelection';
import {PD_SYNC_REV} from '../ai/original/astro/primaryDirectionSync';

const STORAGE='horosa.primary.settings.session.v1';
export function readPdSession(params:any):Record<string,any>{
 try {
  const value=JSON.parse(sessionStorage.getItem(STORAGE)||'null');
  return value?.natalKey===primaryNatalKey(params)&&value.options&&typeof value.options==='object'?value.options:{};
 } catch { return {}; }
}
export function readPdSessionApplied(params:any):{options:Record<string,any>;rowsCount:number}|null{
 try{
  const value=JSON.parse(sessionStorage.getItem(STORAGE)||'null'),applied=value?.applied;
  if(value?.natalKey!==primaryNatalKey(params)||applied?.revision!==PD_SYNC_REV||
   !applied.options||typeof applied.options!=='object'||!Number.isInteger(applied.rowsCount)||applied.rowsCount<0)return null;
  return {options:applied.options,rowsCount:applied.rowsCount};
 }catch{return null;}
}
/** Only record an applied result after a successful native table calculation. */
export function writePdSession(params:any,options:Record<string,any>,rowsCount?:number){
 try {
  const natalKey=primaryNatalKey(params);let previous:any=null;
  try{previous=JSON.parse(sessionStorage.getItem(STORAGE)||'null');}catch{/* replace malformed session */}
  const applied=rowsCount===undefined?(previous?.natalKey===natalKey?previous.applied:undefined):
   {options,rowsCount,revision:PD_SYNC_REV};
  sessionStorage.setItem(STORAGE,JSON.stringify({natalKey,options,...(applied?{applied}:{})}));
 } catch { /* storage can be unavailable */ }
}
