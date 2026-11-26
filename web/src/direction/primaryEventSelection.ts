/** Shared selection for genuine primary-direction events, not synthetic ages.
 * Synchronizes the main event table with the primary chart and sky tabs.
 * Birth identity is checked before reusing any saved event. */
export type PrimarySelectedEvent={
 degree:number;date:string;promittorId:string;significatorId:string;
 natalKey:string;frame:string;projection:string;timeKey:string;
 category?:string;
 // Request-level PD settings must accompany the chosen event into its chart.
 pdOptions?:PrimaryEventPdOptions;
};
export type PrimaryEventPdOptions={
 pdMethod?:string;pdtype?:number;pdFramework?:string;pdTimeKeyCustom?:number;termsVariant?:number;
 pdYears?:number;pdDirect?:number;pdConverse?:number;
 pdGeometry?:'improved'|'classic';
 pdAspectSide?:0|1|2;
 pdTradConverse?:0|1;
 pdPromAspectLat?:0|1|2|3|4;
 pdIgnoreSigLat?:0|1;pdIgnorePromLat?:0|1;pdLunarParallax?:0|1;pdTruePosition?:0|1;
 pdYearDays?:0|1;
 pdSolarArcRegressive?:0|1;
 pdaspects?:number[];
 pdAntiscia?:number;pdTerms?:number;pdParallel?:number;pdRaptParallel?:number;
 pdSignificators?:string[];pdPromissorTypes?:string[];
 customTermsDay?:unknown;customTermsNight?:unknown;
};
const PD_OPTIONS_KEYS=[
 'pdMethod','pdtype','pdFramework','pdGeometry','pdAspectSide','pdTradConverse','pdPromAspectLat','pdIgnoreSigLat','pdIgnorePromLat','pdLunarParallax','pdTruePosition','pdTimeKeyCustom','termsVariant','pdYearDays','pdSolarArcRegressive','pdYears','pdDirect','pdConverse','pdaspects','pdAntiscia','pdTerms',
 'pdParallel','pdRaptParallel','pdSignificators','pdPromissorTypes',
 'customTermsDay','customTermsNight'
] as const;
export function primaryEventPdOptions(query:any):PrimaryEventPdOptions{
 const options:Record<string,unknown>={};
 for(const key of PD_OPTIONS_KEYS){
  if(Object.prototype.hasOwnProperty.call(query||{},key)){
   const value=query[key];
   if(value!==undefined)options[key]=value;
  }
 }
 return options as PrimaryEventPdOptions;
}
import {civilInputDateKey} from '../platform/calendar/civilCalendar';
import {PD_SYNC_REV} from '../ai/original/astro/primaryDirectionSync';
import {ayanamsaParamOf,canonicalAyanamsa} from '../renderers/astroSettings/astroCustomAyanamsa';
import {sourceOptionTruthy} from '../renderers/astroSettings/sourceOptionTruthy';
const STORAGE="horosa.primary.original.event.v1";
export const PRIMARY_EVENT_CHANGED="horosa:primary-event-changed";
const date=civilInputDateKey;
const clock=(x:any)=>{
 const s=String(x??"").trim();return /^\d\d:\d\d$/.test(s)?s+":00":s;
};
// Equivalent source geographical spellings must preserve the same event.
// 116e24 and 116.4° are the same coordinate; numeric scientific notation
// without a cardinal direction remains a number rather than a DMS token.
const coord=(x:any)=>{
 const raw=String(x??"").trim().toLowerCase();
 const dms=/^(\d{1,3})([nsew])(\d{1,2})(?::(\d{1,2}(?:\.\d+)?))?$/.exec(raw);
 const numeric=dms?(Number(dms[1])+Number(dms[3])/60+Number(dms[4]||0)/3600)*
  (/[sw]/.test(dms[2])?-1:1):Number(raw);
 return raw!==""&&Number.isFinite(numeric)?numeric.toFixed(8):raw;
};
export function primaryNatalKey(p:any):string{
 const b=String(p?.birth||"").trim().split(/[ T]/);
 const opt=p?.options||{};
 const option=(key:string)=>p?.[key]??opt[key]??"";
 const rawDate=String(p?.date||b[0]||'').trim();
 const zodiac=String(option('zodiacal')).trim().toLowerCase();
 const ayanamsa=canonicalAyanamsa(ayanamsaParamOf(p) ??
  (zodiac==='1'||zodiac==='sidereal'?'lahiri':''));
 // Source natal aspects/virtual bodies depend on more than place and date.
 const advanced=["westNodeType","topocentricMoon","sectBuffer",
  "lotReversal","lotProjection","southchart","tradition",
  "houseCuspAdvance","westLilithType","lotFortuneVariant",
  "lotFatherCombustAlt","lotsDocReverse","termsVariant",
  "leoBoundFirst","geminiBoundEmended","hermeticLotsReversal","erosConstruction",
  // SIDM_USER and source custom day/night bounds are computation parameters,
  // not merely UI decorations. Switching them invalidates an old PD event.
  "userAyanT0","userAyanDeg","customTermsDay","customTermsNight"];
 return JSON.stringify([
  date(rawDate,option('ad')),clock(p?.time||b[1]),
  String(p?.zone??"").trim().replace(/:/g,""),
  coord(p?.lat??p?.latitude),coord(p?.lon??p?.longitude),
  String(option("hsys")),String(option("zodiacal")),
  ayanamsa,
  ...advanced.map(key=>key==='southchart'?sourceOptionTruthy(option(key))?'1':''
    :key.startsWith('customTerms')?JSON.stringify(option(key)):String(option(key)))
 ]);
}
export function writePrimaryEvent(row:PrimarySelectedEvent){
 if(!Number.isFinite(row.degree)||!row.natalKey||!row.date)
  throw Error("主限选择必须来自真实计算结果");
 if(typeof window==="undefined")return;
 try{window.sessionStorage.setItem(STORAGE,JSON.stringify({...row,revision:PD_SYNC_REV}))}catch{}
 window.dispatchEvent(new Event(PRIMARY_EVENT_CHANGED));
}
export function readPrimaryEvent(params:any):PrimarySelectedEvent|null{
 if(typeof window==="undefined")return null;
 try{
  const raw=window.sessionStorage.getItem(STORAGE);
  if(!raw)return null;
  const row=JSON.parse(raw);
  if(!row || row.revision!==PD_SYNC_REV||typeof row.degree!=="number"||!Number.isFinite(row.degree)||
   typeof row.date!=="string"||!row.date||
   row.natalKey!==primaryNatalKey(params))return null;
  // Stored JSON is not trusted as a native request: only recognized original
  // PD options may be projected into a selected event chart.
  const {revision:_,...event}=row;
  return {...event,pdOptions:primaryEventPdOptions(row.pdOptions)};
 }catch{return null}
}
export function clearPrimaryEvent(){
 if(typeof window==="undefined")return;
 try{window.sessionStorage.removeItem(STORAGE)}catch{}
 window.dispatchEvent(new Event(PRIMARY_EVENT_CHANGED));
}
