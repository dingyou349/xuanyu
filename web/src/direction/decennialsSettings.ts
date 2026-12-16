import {loadMappedDirectionSettings,saveMappedDirectionSetting} from './directionSettingsStore';
export type DecennialOptions={startMode:string;orderType:string;dayMethod:string;calendarType:string};
const defaults:DecennialOptions={startMode:'sect_light',orderType:'zodiacal',dayMethod:'valens',calendarType:'calendar_360'};
const fields:Record<keyof DecennialOptions,string>={startMode:'decennialStartMode',orderType:'decennialOrderType',dayMethod:'decennialDayMethod',calendarType:'decennialCalendarType'};
const allowed:Record<keyof DecennialOptions,string[]>={
 startMode:['sect_light','Saturn','Jupiter','Mars','Sun','Venus','Mercury','Moon'],
 orderType:['zodiacal','chaldean'],dayMethod:['valens','hephaistio'],calendarType:['calendar_360','calendar_365_25'],
};
const valid=(field:keyof DecennialOptions,value:unknown)=>typeof value==='string'&&allowed[field].includes(value);
export function loadDecennialSettings():DecennialOptions{
 return loadMappedDirectionSettings(fields,defaults,valid);
}
export function saveDecennialSetting(field:keyof DecennialOptions,value:string):void{
 saveMappedDirectionSetting(fields,field,value,valid);
}
