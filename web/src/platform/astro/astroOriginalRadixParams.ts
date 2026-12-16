/** Real, source-preserving natal/forecast input normalization.
 *
 * A Western horoscope's house/ayanamsa, location and time basis are part of
 * the calculation, not disposable UI state. This module never manufactures
 * a default birthplace or clock for Swiss prediction methods.
 */
export type AstroRadixSettings = {
  hsys: number;
  zodiacal: number;
  siderealAyanamsa?: string;
  userAyanT0?: number;
  userAyanDeg?: number;
  termsVariant?: number;
  triplicity?: string;
  lotReversal?: number;
  sectBuffer?: string;
  lotsDocReverse?: number;
  customTermsDay?: unknown[];
  customTermsNight?: unknown[] | null;
  orbs?: Record<string, number> | null;
  orbScale?: number | null;
};
import {ayanamsaParamOf,canonicalAyanamsa,validateSiderealAyanamsa} from './astroCustomAyanamsa';
import {sourceOptionTruthy} from './sourceOptionTruthy';
import {civilInputDateToSlash,civilInputDateKey} from '../calendar/civilCalendar';

export type AstroRadixFields = {
 date:string;time:string;latitude:number;longitude:number;zone:string;cityName:string;
};
export type AstroRadixOverride=Partial<AstroRadixFields> & {
 lat?:number;lon?:number;hsys?:number;zodiacal?:number;siderealAyanamsa?:string;
 userAyanT0?:number;userAyanDeg?:number;
 // 流派预设/古典口径八维(conditions 非默认才透传，零回归)。
 termsVariant?:number;triplicity?:string;lotReversal?:number;sectBuffer?:string;lotsDocReverse?:number;
 customTermsDay?:unknown[];customTermsNight?:unknown[]|null;
 orbs?:Record<string,number>|null;
 orbScale?:number|null;
};

// 古典头键默认值 == 后端硬编码(不下发侧)，与 classicalParamSpec 的 default 同源。
const CLASSICAL_DEFAULTS: Record<string, string | number> = { termsVariant: 0, triplicity: 'Dorothean', lotReversal: 1, sectBuffer: 'geo', lotsDocReverse: 0 };
// 非默认才进请求体(与原版 fieldsToParams / natalClassicalParams 同口径)。
function classicalParamOverrides(source: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(CLASSICAL_DEFAULTS)) {
    const raw = source[key];
    if (raw === undefined || raw === null) continue;
    const def = CLASSICAL_DEFAULTS[key];
    const isDefault = typeof def === 'number' ? Number(raw) === def : `${raw}` === `${def}`;
    if (!isDefault) out[key] = raw;
  }
  return out;
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

export interface VerifiedAstroRadixParams extends Record<string, unknown> {
  date: string;
  time: string;
  zone: string;
  lat: string | number;
  lon: string | number;
  latitude: string | number;
  longitude: string | number;
  hsys?: string | number;
  zodiacal?: string | number;
  siderealAyanamsa?: string;
  southchart?: unknown;
  userAyanT0?: number;
  userAyanDeg?: number;
  ad?: number;
  options?: Record<string, unknown>;
}

export function buildAstroOriginalRecalculateParams(
  original: Record<string, unknown>,
  fields: AstroRadixFields,
  settings: AstroRadixSettings,
  changes: AstroRadixOverride = {}
): VerifiedAstroRadixParams & { options: Record<string, unknown> } {
  const input = { ...fields, ...changes };
  const lat = input.lat ?? input.latitude;
  const lon = input.lon ?? input.longitude;
  const hsys = changes.hsys ?? settings.hsys;
  const zodiacal = changes.zodiacal ?? settings.zodiacal;
  const origOptions = asRecord(original.options);
  const siderealAyanamsa = changes.siderealAyanamsa ?? settings.siderealAyanamsa
    ?? (original.siderealAyanamsa as string | undefined) ?? (origOptions.siderealAyanamsa as string | undefined) ?? "lahiri";
  const t0 = changes.userAyanT0 ?? settings.userAyanT0
    ?? original.userAyanT0 ?? origOptions.userAyanT0;
  const deg = changes.userAyanDeg ?? settings.userAyanDeg
    ?? original.userAyanDeg ?? origOptions.userAyanDeg;
  const custom = validateSiderealAyanamsa(zodiacal, siderealAyanamsa, t0, deg);
  // 古典口径：override(changes) 优先，其次本仓设置；只透传非默认值。
  const classicalInput = {
    termsVariant: changes.termsVariant ?? settings.termsVariant,
    triplicity: changes.triplicity ?? settings.triplicity,
    lotReversal: changes.lotReversal ?? settings.lotReversal,
    sectBuffer: changes.sectBuffer ?? settings.sectBuffer,
    lotsDocReverse: changes.lotsDocReverse ?? settings.lotsDocReverse,
  };
  const classical = classicalParamOverrides(classicalInput);
  // A caller may merge this result over the saved chart again. Explicitly
  // overwrite an old value when a selection returns to a backend default.
  for (const [key, value] of Object.entries(classicalInput)) {
    if (value !== undefined && value !== null && !(key in classical) &&
      (Object.prototype.hasOwnProperty.call(original, key) ||
        Object.prototype.hasOwnProperty.call(origOptions, key) ||
        (changes as Record<string, unknown>)[key] !== undefined)) classical[key] = value;
  }
  // Omitted defaults are meaningful only after removing the same old setting
  // from both levels of the saved request. Otherwise a switch back to a default
  // silently reuses the previous non-default value.
  const retained = { ...original };
  const retainedOptions = { ...origOptions };
  for (const [key, value] of Object.entries(classicalInput)) {
    if (value !== undefined && value !== null) { delete retained[key]; delete retainedOptions[key]; }
  }
  const customTerms: Record<string, unknown> = {};
  for (const key of ['customTermsDay', 'customTermsNight', 'orbs', 'orbScale'] as const) {
    const value = Object.prototype.hasOwnProperty.call(changes, key) ? changes[key] : settings[key];
    if (value !== undefined) customTerms[key] = value;
  }
  const calculated = {
    date: input.date, time: input.time,
    latitude: lat, longitude: lon, lat, lon, zone: input.zone, cityName: input.cityName,
    hsys, zodiacal, siderealAyanamsa, ...(custom || {}), ...classical, ...customTerms,
  };
  return {
    ...retained, ...calculated,
    options: { ...retainedOptions, ...calculated },
  };
}
type P = Record<string, unknown>;
// Calculated chart metadata uses names while editable natal inputs use 0/1.
// Treat only these recognized representations as equivalent.
export function zodiacalCode(value:unknown):0|1|null {
 const mode=typeof value==='string'?value.trim().toLowerCase():value;
 if(mode===0||mode==='0'||mode==='tropical')return 0;
 if(mode===1||mode==='1'||mode==='sidereal')return 1;
 return null;
}
// Return/transit pages in the reference use the calculated natal chart's
// zodiac name. Keep numeric inputs when no matching calculated name exists.
export function predictiveNatalZodiacal(chart: unknown, requested: unknown): unknown {
  const rec = asRecord(chart);
  const res = asRecord(rec.result);
  const source = asRecord(res.params).zodiacal ?? asRecord(res.chart).zodiacal;
 if(source!=="Tropical"&&source!=="Sidereal")return requested;
 if(requested===undefined||requested===null||requested==="")return source;
 const expected=requested===1||requested==="1"||requested==="Sidereal"?"Sidereal":
  requested===0||requested==="0"||requested==="Tropical"?"Tropical":null;
 return expected===source?source:requested;
}
// Compare *calculation* parameters, not their UI spelling. A saved natal
// longitude and its zodiac/house positions cannot be reused for another
// birth time, birthplace, house scheme or ayanamsa.
function sameAstroInput(left:unknown,right:unknown,kind:"date"|"time"|"zone"|"coord"|"number"|"zodiacal"|"ayanamsa"){
 const l=String(left??'').trim(),r=String(right??'').trim();
 if(kind==="date")return civilInputDateKey(l)===civilInputDateKey(r);
 if(kind==="time"){
  const t=(s:string)=>/^\d{2}:\d{2}$/.test(s)?s+":00":s;
  return t(l)===t(r);
 }
 if(kind==="zone")return l.replace(/:/g,'')===r.replace(/:/g,'');
 if(kind==="number")return Number.isFinite(Number(l))&&Number(l)===Number(r);
 if(kind==="zodiacal")return zodiacalCode(l)!==null&&zodiacalCode(l)===zodiacalCode(r);
 if(kind==="ayanamsa")return canonicalAyanamsa(l)===canonicalAyanamsa(r);
 if(kind==="coord"){
  const degrees=(s:string)=>{
   // 116e24 is a longitude in DMS, *not* JS scientific notation.
   const m=/^(\d{1,3})([nsew])(\d{1,2})(?::(\d{1,2}(?:\.\d+)?))?$/i.exec(s);
   if(m){
    const val=Number(m[1])+Number(m[3])/60+Number(m[4]||0)/3600;
    return /[sw]/i.test(m[2])?-val:val;
   }
   const n=Number(s);
   return s!==""&&Number.isFinite(n)?n:NaN;
  };
  const a=degrees(l),b=degrees(r);
  if(Number.isFinite(a)&&Number.isFinite(b))return Math.abs(a-b)<1e-8;
 }
 return l.toLowerCase()===r.toLowerCase();
}
export function buildVerifiedAstroRadix(
 chart:unknown,chartParams?:P
):{hasBirth:boolean;params:VerifiedAstroRadixParams;reason?:string}{
 const chartObj=asRecord(chart);
 const resObj=asRecord(chartObj.result);
 const natal=resObj.chart||chartObj.chart;
 const base=asRecord(chartObj.params||resObj.params);
 const baseOptions=asRecord(base.options);
 const from=String(base.birth||"").trim().split(/[ T]/);
 const first=(...vals:unknown[])=>vals.find(v=>v!==undefined&&v!==null&&String(v).trim()!=="");
 const birthDate=first(base.date,from[0]);
 const birthTime=first(base.time,from[1]);
 const sourcedLat=first(base.lat,base.latitude);
 const sourcedLon=first(base.lon,base.longitude);
 const date=civilInputDateToSlash(first(chartParams?.date,birthDate));
 const time=String(first(chartParams?.time,birthTime)||"");
 const zone=String(first(chartParams?.zone,base.zone)||"");
 const lat=(first(chartParams?.lat,chartParams?.latitude,sourcedLat) ?? "") as string | number;
 const lon=(first(chartParams?.lon,chartParams?.longitude,sourcedLon) ?? "") as string | number;
 const requestedZodiacal=first(chartParams?.zodiacal,base.zodiacal,baseOptions.zodiacal);
 const requestOptions=asRecord(chartParams?.options);
 // Native charts accept the old `ayanamsa` key, including under options.
 // Resolve a caller's choice before the natal value so a changed alias
 // cannot silently reuse positions calculated with a different ayanamsa.
 const sourceAyanamsa=ayanamsaParamOf(base);
 const requestedAyanamsa=first(ayanamsaParamOf(chartParams),sourceAyanamsa);
 const sourceSouth=base.southchart??baseOptions.southchart??0;
 const requestedSouth=chartParams?.southchart??requestOptions.southchart??sourceSouth;
 const rawAd=first(chartParams?.ad,base.ad);
 const parsedAd=rawAd!==undefined&&rawAd!==null&&String(rawAd).trim()!==""&&Number.isFinite(Number(rawAd))?Number(rawAd):undefined;
 const rawHsys=first(chartParams?.hsys,base.hsys,baseOptions.hsys);
 const parsedHsys=typeof rawHsys==="string"||typeof rawHsys==="number"?rawHsys:undefined;
 const rawZodiacal=zodiacalCode(requestedZodiacal)??requestedZodiacal;
 const parsedZodiacal=typeof rawZodiacal==="string"||typeof rawZodiacal==="number"?rawZodiacal:undefined;
 const rawT0=first(chartParams?.userAyanT0,requestOptions.userAyanT0,base.userAyanT0,baseOptions.userAyanT0);
 const parsedT0=rawT0!==undefined&&rawT0!==null&&String(rawT0).trim()!==""&&Number.isFinite(Number(rawT0))?Number(rawT0):undefined;
 const rawDeg=first(chartParams?.userAyanDeg,requestOptions.userAyanDeg,base.userAyanDeg,baseOptions.userAyanDeg);
 const parsedDeg=rawDeg!==undefined&&rawDeg!==null&&String(rawDeg).trim()!==""&&Number.isFinite(Number(rawDeg))?Number(rawDeg):undefined;
 const { ad: _baseAd, ...baseWithoutAd } = base;
 const { ad: _reqAd, ...chartParamsWithoutAd } = chartParams ?? {};
 const params:VerifiedAstroRadixParams={...baseWithoutAd,...chartParamsWithoutAd,date,time,zone,lat,lon,
  latitude:lat,longitude:lon,
  ...(parsedAd!==undefined?{ad:parsedAd}:{}),
  hsys:parsedHsys,
  zodiacal:parsedZodiacal,
  siderealAyanamsa:typeof requestedAyanamsa==="string"?requestedAyanamsa:undefined,southchart:requestedSouth,
  userAyanT0:parsedT0,
  userAyanDeg:parsedDeg,
  options:Object.keys(requestOptions).length?requestOptions:(Object.keys(baseOptions).length?baseOptions:undefined)};
 // Civil-date consumers read the sign directly. Preserve an independently
 // stored BCE era in the date we pass to those consumers and the backend.
 const paramsOptions=asRecord(params.options);
 if(date && !date.startsWith('-') && Number(first(params.ad,paramsOptions.ad))<0)
  params.date=`-${date.replace(/^\+/, '')}`;
 const hasValue=(v:unknown)=>v!==undefined&&v!==null&&String(v).trim()!=="";
 const hasRealNatal=!!natal&&hasValue(birthDate)&&hasValue(birthTime);
 const sourceCoord=[sourcedLat,sourcedLon].every(hasValue);
 const hasCoord=[lat,lon].every(hasValue);
 const hasBirth=hasRealNatal&&sourceCoord&&hasValue(base.zone)&&hasValue(date)
  &&hasValue(time)&&hasValue(zone)&&hasCoord;
 if(!hasBirth)return {hasBirth:false,params,reason:"缺少真实本命及完整出生时区、经纬度"};
 // A query changing the natal source must be recalculated first. Only
 // targetDate/targetAge/other independent forecast parameters may vary.
 try {
  validateSiderealAyanamsa(params.zodiacal,params.siderealAyanamsa,
    params.userAyanT0,params.userAyanDeg);
 } catch(error) {
  return {hasBirth:false,params,reason:error instanceof Error?error.message:String(error)};
 }
 // An unsigned date plus ad=-1 and a signed negative date are the same
 // natal input. An era change alone changes the chart and requires a rebuild.
 if(civilInputDateKey(birthDate,first(base.ad,baseOptions.ad)) !==
    civilInputDateKey(date,first(params.ad,paramsOptions.ad))){
  return {hasBirth:false,params,reason:'本命出生日期与当前星盘不一致，需重新排盘'};
 }
 // The natal longitude objects cannot be reused with the other hemisphere
 // reading: it rotates their zodiac labels by 180 degrees.
 if(sourceOptionTruthy(sourceSouth)!==sourceOptionTruthy(requestedSouth))
  return {hasBirth:false,params,reason:'本命南半球读法与当前星盘不一致，需重新排盘'};
 const changed=[
  ["出生时间",birthTime,time,"time"],
  ["出生时区",base.zone,zone,"zone"],
  ["出生纬度",sourcedLat,lat,"coord"],
  ["出生经度",sourcedLon,lon,"coord"],
  ["分宫制",first(base.hsys,baseOptions.hsys),params.hsys,"number"],
  ["黄道模式",first(base.zodiacal,baseOptions.zodiacal),params.zodiacal,"zodiacal"],
  ["岁差制",first(sourceAyanamsa,zodiacalCode(first(base.zodiacal,baseOptions.zodiacal))===1?'lahiri':undefined),
     params.siderealAyanamsa,"ayanamsa"],
  ["自定义岁差历元",first(base.userAyanT0,baseOptions.userAyanT0),params.userAyanT0,"number"],
  ["自定义岁差角",first(base.userAyanDeg,baseOptions.userAyanDeg),params.userAyanDeg,"number"]
 ] as const;
 for(const [name,original,requested,kind] of changed){
  if(hasValue(original)&&hasValue(requested)&&
   !sameAstroInput(original,requested,kind)){
   return {hasBirth:false,params,reason:`本命${name}与当前星盘不一致，需重新排盘`};
  }
 }
 return {hasBirth:true,params};
}
export { chartZoneCurrentCivil } from "../time/civilZone";
