import {TIME_LORD_YEAR_TYPES} from '../ai/original/astro/timeLordYears';
import {loadMappedDirectionSettings,saveMappedDirectionSetting} from './directionSettingsStore';

export type BalbillusStart='Sun'|'Moon'|'Mercury'|'Venus'|'Mars'|'Jupiter'|'Saturn';
export type BalbillusYear=keyof typeof TIME_LORD_YEAR_TYPES;
export type BalbillusMode='nearest'|'forward';
export type BalbillusSubRule='once'|'cycle'|'fill';
export type BalbillusOptions={startPlanet:BalbillusStart;yearType:BalbillusYear;mode:BalbillusMode;subRule:BalbillusSubRule};
export const BALBILLUS_STARTS:BalbillusStart[]=['Sun','Moon','Mercury','Venus','Mars','Jupiter','Saturn'];
const yearTypes=Object.keys(TIME_LORD_YEAR_TYPES) as BalbillusYear[];
const subRules:BalbillusSubRule[]=['once','cycle','fill'];
const defaults:BalbillusOptions={startPlanet:'Sun',yearType:'solar',mode:'nearest',subRule:'once'};
const fields={startPlanet:'balbillusStartPlanet',yearType:'balbillusYearType',mode:'balbillusMode',subRule:'balbillusSubRule'} as const;
const valid=(field:keyof BalbillusOptions,value:unknown)=>
 field==='startPlanet'?BALBILLUS_STARTS.includes(value as BalbillusStart):
 field==='yearType'?yearTypes.includes(value as BalbillusYear):
 field==='subRule'?subRules.includes(value as BalbillusSubRule):value==='nearest'||value==='forward';

export function loadBalbillusSettings():BalbillusOptions{
 return loadMappedDirectionSettings(fields,defaults,valid);
}
export function saveBalbillusSetting(field:keyof BalbillusOptions,value:string):void{
 saveMappedDirectionSetting(fields,field,value,valid);
}
