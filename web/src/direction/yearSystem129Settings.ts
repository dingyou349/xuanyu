import {TIME_LORD_YEAR_TYPES} from '../ai/original/astro/timeLordYears';
import {BALBILLUS_STARTS,type BalbillusStart} from './balbillusSettings';
import {DIRECTED_FIGURES_SETTINGS_EVENT} from './directedFigureSettings';

export type Year129Start='sect'|BalbillusStart;
export type Year129Order='zodiacal'|'chaldean';
export type Year129Rule='days'|'proportional'|'equal';
export type Year129Options={startPlanet:Year129Start;order:Year129Order;yearType:keyof typeof TIME_LORD_YEAR_TYPES;subRule:Year129Rule};
const defaults:Year129Options={startPlanet:'Sun',order:'zodiacal',yearType:'solar',subRule:'days'};
const storageKey='horosa.direction.settings.v1';
const fields={startPlanet:'ys129StartPlanet',order:'ys129Order',yearType:'ys129YearType',subRule:'ys129SubRule'} as const;
function values():Record<string,unknown>{
 try{const parsed=JSON.parse(localStorage.getItem(storageKey)||'{}');return parsed?.values&&typeof parsed.values==='object'?parsed.values:{};}catch{return {};}
}
function valid(field:keyof Year129Options,value:unknown):boolean{
 if(field==='startPlanet')return value==='sect'||BALBILLUS_STARTS.includes(value as BalbillusStart);
 if(field==='order')return value==='zodiacal'||value==='chaldean';
 if(field==='yearType')return typeof value==='string'&&Object.prototype.hasOwnProperty.call(TIME_LORD_YEAR_TYPES,value);
 return value==='days'||value==='proportional'||value==='equal';
}
export function loadYear129Settings():Year129Options{
 const saved=values();
 return Object.fromEntries((Object.keys(fields) as (keyof Year129Options)[]).map(field=>
  [field,valid(field,saved[fields[field]])?saved[fields[field]]:defaults[field]])) as Year129Options;
}
export function saveYear129Setting(field:keyof Year129Options,value:string):void{
 if(!valid(field,value))return;
 try{localStorage.setItem(storageKey,JSON.stringify({v:1,values:{...values(),[fields[field]]:value}}));window.dispatchEvent(new Event(DIRECTED_FIGURES_SETTINGS_EVENT));}catch{/* Current state remains usable without storage. */}
}
