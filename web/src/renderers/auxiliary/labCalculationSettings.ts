import { classicalBackendOverrides, getClassicalChartGlobals, CLASSICAL_GLOBALS_EVENT, CLASSICAL_GLOBALS_STORAGE_KEY } from "../astroClassical/classicalChartGlobals.js";
import { CLASSICAL_PARAM_SPEC } from "../astroClassical/classicalParamSpec.js";
import { PD_CUSTOM_TERMS_EVENT, PD_CUSTOM_TERMS_STORAGE, parsePdCustomTerms } from "../../direction/pdOriginalCustomTerms";
import { defaultAfter23NewDay, defaultLateZiHourUseNextDay } from "../../platform/yizhangjing/dayBoundary.js";
import { ayanamsaParamOf, customAyanamsaOf, isSiderealZodiacal } from "../astroSettings/astroCustomAyanamsa";
import { civilInputDateToSlash, civilInputDateKey, civilInputMomentWallMs } from "../../platform/calendar/civilCalendar";
import { sourceOptionTruthy } from "../astroSettings/sourceOptionTruthy";
import { GLOBAL_SETTINGS_EVENT, GLOBAL_SETUP_STORAGE_KEY } from "../../shell/globalSettings";
import { auxiliaryLabBaseRequest } from "./labSettingsStore";
import { buildTransformRequest, readTransformSettings, transformSettingsStore } from "./transform/transformSettings";
import { readZodiacSettings, zodiacSettingsStore } from "./zodiac/zodiacSettings";

type Data=Record<string,unknown>;
type ClassicalSpecItem={key:string;backendKey?:string;label?:string;valueType?:string;send?:string;options?:ReadonlyArray<{value:unknown}>};
const classicalParamSpecs=CLASSICAL_PARAM_SPEC as ReadonlyArray<ClassicalSpecItem>;

export function labCoordinate(raw:unknown,axis:"lat"|"lon"):number {
  const text=String(raw??"").trim(),match=/^(\d{1,3})([nsew])(\d{1,2})(?::(\d{1,2}(?:\.\d+)?))?$/i.exec(text);
  let value:number;
  if (match) {
    if (!(axis==="lat" ? /^[ns]$/i : /^[ew]$/i).test(match[2]) || Number(match[3])>=60 || Number(match[4]||0)>=60) throw Error("辅盘经纬度无效");
    value=(Number(match[1])+Number(match[3])/60+Number(match[4]||0)/3600)*(/[sw]/i.test(match[2])?-1:1);
  } else value=/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(text) ? Number(text) : NaN;
  if (!Number.isFinite(value)||Math.abs(value)>(axis==="lat"?90:180)) throw Error("辅盘经纬度无效");
  return value;
}

/** One native request shape for the page and AI, including explicit zero/false values. */
export function auxiliaryLabCalculationParams(source:Data):Data {
  const raw=auxiliaryLabBaseRequest(source),globals=getClassicalChartGlobals() as Data;
  const birth=String(raw.birth||"").split(/[ T]/);
  const date=civilInputDateToSlash(String(raw.date||birth[0]||"")),time=String(raw.time||birth[1]||""),zone=String(raw.zone||"");
  const adValue=typeof raw.ad==="number"||typeof raw.ad==="string" ? raw.ad : undefined;
  const zoneMatch=/^([+-])(\d{2}):(\d{2})$/.exec(zone);
  if (!date || !/^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(time)
    || !Number.isFinite(civilInputMomentWallMs(`${civilInputDateKey(date,adValue)} ${time}`))
    || !zoneMatch || Number(zoneMatch[2])>14 || Number(zoneMatch[3])>59 || (Number(zoneMatch[2])===14&&Number(zoneMatch[3])!==0))
    throw Error("辅盘缺少有效出生时间或时区");
  const get=(key:string)=> {
    const spec=classicalParamSpecs.find(item=>item.key===key);
    return raw[key] ?? (spec?.backendKey ? raw[spec.backendKey] : undefined) ?? globals[key];
  };
  for (const spec of classicalParamSpecs) {
    const value=get(spec.key);if (value===undefined || value===null || value==="") continue;
    const normalized=spec.valueType==="str" ? String(value) : value===true ? 1 : value===false ? 0 : Number(value);
    if ((typeof normalized==="number" && (!Number.isFinite(normalized) || (spec.valueType==="int"&&!Number.isInteger(normalized))))
      || (spec.options && !spec.options.some((item)=>item.value===normalized))) throw Error(`辅盘口径无效：${spec.label ?? spec.key}`);
  }
  if (Number(get("termsVariant"))===4) {
    let table:ReturnType<typeof parsePdCustomTerms>|null=null;
    if (!Array.isArray(raw.customTermsDay)) {
      try {const saved=localStorage.getItem(PD_CUSTOM_TERMS_STORAGE);if (saved) table=parsePdCustomTerms(saved);} catch { /* Fail below instead of substituting Egyptian terms. */ }
    }
    raw.customTermsDay=raw.customTermsDay??table?.day;raw.customTermsNight=raw.customTermsNight??table?.night??null;
    if (!Array.isArray(raw.customTermsDay)) throw Error("辅盘缺少自定义界表");
    parsePdCustomTerms(JSON.stringify({day:raw.customTermsDay,night:raw.customTermsNight}));
  }
  if (!["0","1","tropical","sidereal"].includes(String(raw.zodiacal??0).trim().toLowerCase())) throw Error("辅盘黄道设置无效");
  const era=raw.ad??(date.startsWith("-")?-1:1);
  if (typeof era==="boolean" || ![1,-1].includes(Number(era))) throw Error("辅盘纪元无效");
  const zodiacal=isSiderealZodiacal(raw.zodiacal) ? 1 : 0,hsys=Number(raw.hsys??1);
  if (!Number.isInteger(hsys)||hsys<0||hsys>=25) throw Error("辅盘分宫制无效");
  const ayanamsa=String(ayanamsaParamOf(raw)|| (zodiacal ? "lahiri" : ""));
  const params:Data={date,time:time.length===5 ? `${time}:00` : time,ad:Number(era),zone,
    lat:labCoordinate(raw.lat??raw.latitude,"lat"),lon:labCoordinate(raw.lon??raw.longitude,"lon"),hsys,zodiacal,
    siderealAyanamsa:ayanamsa,tradition:false,predictive:false,...classicalBackendOverrides(get),southchart:sourceOptionTruthy(raw.southchart)?1:0,
    after23NewDay:raw.after23NewDay??defaultAfter23NewDay(),lateZiHourUseNextDay:raw.lateZiHourUseNextDay??defaultLateZiHourUseNextDay()};
  if (ayanamsa.toLowerCase()==="user") Object.assign(params,customAyanamsaOf(raw.userAyanT0,raw.userAyanDeg));
  for (const key of ["orbs","orbScale","strongRecption","simpleAsp","virtualPointReceiveAsp","gpsLat","gpsLon"])
    if (raw[key]!==undefined) params[key]=raw[key];
  return params;
}

export function auxiliaryLabSettingsFingerprint(keys:readonly string[]):unknown {
  if (!keys.some(key=>key==="transformchart"||key==="zodiacsystems")) return null;
  let formatting:Data={},customTerms="";
  try {
    const savedGlobal=JSON.parse(localStorage.getItem(GLOBAL_SETUP_STORAGE_KEY)||"{}") as Data;
    formatting={onlyRulerExaltReception:savedGlobal.showOnlyRulExaltReception,
      lifespanMethod:localStorage.getItem("horosa.lifespan.method")||"ptolemy"};
    customTerms=localStorage.getItem(PD_CUSTOM_TERMS_STORAGE)||"";
  } catch { /* Default formatter values. */ }
  return {classical:getClassicalChartGlobals(),formatting,customTerms,after23NewDay:defaultAfter23NewDay(),lateZiHourUseNextDay:defaultLateZiHourUseNextDay(),
    ...(keys.includes("transformchart") ? {transform:buildTransformRequest({},readTransformSettings())}:{}),
    ...(keys.includes("zodiacsystems") ? {zodiac:readZodiacSettings().version}:{})};
}
export function subscribeAuxiliaryLabSettings(listener:()=>void):()=>void {
  if (typeof window==="undefined") return ()=>{};
  const detach=[transformSettingsStore.subscribe(listener),zodiacSettingsStore.subscribe(listener)];
  let alive=true;
  const changed=()=>queueMicrotask(()=>{if(alive)listener();});
  let later:ReturnType<typeof setTimeout>|undefined;
  const storage=(event:StorageEvent)=> {
    if ([null,CLASSICAL_GLOBALS_STORAGE_KEY,GLOBAL_SETUP_STORAGE_KEY,PD_CUSTOM_TERMS_STORAGE,"horosa.lifespan.method"].includes(event.key)) changed();
    if (event.key===null || event.key===CLASSICAL_GLOBALS_STORAGE_KEY) {clearTimeout(later);later=setTimeout(changed,1100);}
  };
  for (const event of [CLASSICAL_GLOBALS_EVENT,GLOBAL_SETTINGS_EVENT,PD_CUSTOM_TERMS_EVENT]) window.addEventListener(event,changed);
  window.addEventListener("storage",storage);
  return ()=> {alive=false;detach.forEach(stop=>stop());clearTimeout(later);window.removeEventListener("storage",storage);
    for (const event of [CLASSICAL_GLOBALS_EVENT,GLOBAL_SETTINGS_EVENT,PD_CUSTOM_TERMS_EVENT]) window.removeEventListener(event,changed);};
}
