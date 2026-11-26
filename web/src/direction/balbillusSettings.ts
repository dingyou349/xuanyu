export type BalbillusStart='Sun'|'Moon'|'Mercury'|'Venus'|'Mars'|'Jupiter'|'Saturn';
import {TIME_LORD_YEAR_TYPES} from '../ai/original/astro/timeLordYears';
import {DIRECTED_FIGURES_SETTINGS_EVENT} from './directedFigureSettings';

export type BalbillusYear=keyof typeof TIME_LORD_YEAR_TYPES;
export type BalbillusMode='nearest'|'forward';
export type BalbillusSubRule='once'|'cycle'|'fill';
export type BalbillusOptions={startPlanet:BalbillusStart;yearType:BalbillusYear;mode:BalbillusMode;subRule:BalbillusSubRule};
export const BALBILLUS_STARTS:BalbillusStart[]=['Sun','Moon','Mercury','Venus','Mars','Jupiter','Saturn'];
const yearTypes=Object.keys(TIME_LORD_YEAR_TYPES) as BalbillusYear[];
const subRules:BalbillusSubRule[]=['once','cycle','fill'];
const key='horosa.direction.settings.v1';
const defaults:BalbillusOptions={startPlanet:'Sun',yearType:'solar',mode:'nearest',subRule:'once'};

function readValues():Record<string,unknown>{
 try{
  const raw=localStorage.getItem(key),value=raw?JSON.parse(raw)?.values:null;
  return value&&typeof value==='object'&&!Array.isArray(value)?value:{};
 }catch{return {};}
}
export function loadBalbillusSettings():BalbillusOptions{
 const value=readValues();
 return {
  startPlanet:BALBILLUS_STARTS.includes(value.balbillusStartPlanet as BalbillusStart)?value.balbillusStartPlanet as BalbillusStart:defaults.startPlanet,
  yearType:yearTypes.includes(value.balbillusYearType as BalbillusYear)?value.balbillusYearType as BalbillusYear:defaults.yearType,
  mode:value.balbillusMode==='nearest'||value.balbillusMode==='forward'?value.balbillusMode:defaults.mode,
  subRule:subRules.includes(value.balbillusSubRule as BalbillusSubRule)?value.balbillusSubRule as BalbillusSubRule:defaults.subRule,
 };
}
export function saveBalbillusSetting(field:keyof BalbillusOptions,value:string):void{
 const storageFields={startPlanet:'balbillusStartPlanet',yearType:'balbillusYearType',mode:'balbillusMode',subRule:'balbillusSubRule'};
 const valid=field==='startPlanet'?BALBILLUS_STARTS.includes(value as BalbillusStart):
  field==='yearType'?yearTypes.includes(value as BalbillusYear):
  field==='subRule'?subRules.includes(value as BalbillusSubRule):value==='nearest'||value==='forward';
 if(!valid)return;
 try{localStorage.setItem(key,JSON.stringify({v:1,values:{...readValues(),[storageFields[field]]:value}}));window.dispatchEvent(new Event(DIRECTED_FIGURES_SETTINGS_EVENT));}catch{/* Current UI state remains usable without storage. */}
}
