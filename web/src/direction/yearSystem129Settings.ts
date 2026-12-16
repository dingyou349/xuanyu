import {TIME_LORD_YEAR_TYPES} from '../ai/original/astro/timeLordYears';
import {BALBILLUS_STARTS,type BalbillusStart} from './balbillusSettings';
import {loadMappedDirectionSettings,saveMappedDirectionSetting} from './directionSettingsStore';

export type Year129Start='sect'|BalbillusStart;
export type Year129Order='zodiacal'|'chaldean';
export type Year129Rule='days'|'proportional'|'equal';
export type Year129Options={startPlanet:Year129Start;order:Year129Order;yearType:keyof typeof TIME_LORD_YEAR_TYPES;subRule:Year129Rule};
const defaults:Year129Options={startPlanet:'Sun',order:'zodiacal',yearType:'solar',subRule:'days'};
const fields={startPlanet:'ys129StartPlanet',order:'ys129Order',yearType:'ys129YearType',subRule:'ys129SubRule'} as const;
function valid(field:keyof Year129Options,value:unknown):boolean{
 if(field==='startPlanet')return value==='sect'||BALBILLUS_STARTS.includes(value as BalbillusStart);
 if(field==='order')return value==='zodiacal'||value==='chaldean';
 if(field==='yearType')return typeof value==='string'&&Object.prototype.hasOwnProperty.call(TIME_LORD_YEAR_TYPES,value);
 return value==='days'||value==='proportional'||value==='equal';
}
export function loadYear129Settings():Year129Options{
 return loadMappedDirectionSettings(fields,defaults,valid);
}
export function saveYear129Setting(field:keyof Year129Options,value:string):void{
 saveMappedDirectionSetting(fields,field,value,valid);
}
