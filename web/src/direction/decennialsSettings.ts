import {DIRECTED_FIGURES_SETTINGS_EVENT} from './directedFigureSettings';
export type DecennialOptions={startMode:string;orderType:string;dayMethod:string;calendarType:string};
const defaults:DecennialOptions={startMode:'sect_light',orderType:'zodiacal',dayMethod:'valens',calendarType:'calendar_360'};
const key='horosa.direction.settings.v1';
const fields:Record<keyof DecennialOptions,string>={startMode:'decennialStartMode',orderType:'decennialOrderType',dayMethod:'decennialDayMethod',calendarType:'decennialCalendarType'};
const allowed:Record<keyof DecennialOptions,string[]>={
 startMode:['sect_light','Saturn','Jupiter','Mars','Sun','Venus','Mercury','Moon'],
 orderType:['zodiacal','chaldean'],dayMethod:['valens','hephaistio'],calendarType:['calendar_360','calendar_365_25'],
};
function readValues():Record<string,unknown>{
 try{const raw=localStorage.getItem(key),values=raw?JSON.parse(raw)?.values:null;
  return values&&typeof values==='object'&&!Array.isArray(values)?values:{};
 }catch{return {};}
}
export function loadDecennialSettings():DecennialOptions{
 const values=readValues();
 return Object.fromEntries((Object.keys(fields) as Array<keyof DecennialOptions>).map(field=>{
  const value=values[fields[field]];
  return [field,typeof value==='string'&&allowed[field].includes(value)?value:defaults[field]];
 })) as DecennialOptions;
}
export function saveDecennialSetting(field:keyof DecennialOptions,value:string):void{
 if(!allowed[field].includes(value))return;
 try{localStorage.setItem(key,JSON.stringify({v:1,values:{...readValues(),[fields[field]]:value}}));window.dispatchEvent(new Event(DIRECTED_FIGURES_SETTINGS_EVENT));}catch{/* Keep the active choice if storage is unavailable. */}
}
