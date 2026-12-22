/**
 * 八字原版 CnTraditionInput.js 选项 -> 正式 Rust 请求。
 * On the desktop the time/branch/gods/fortune options alter calculation,
 * not merely presentation. Preserve the original date/place/zone and the
 * option identities all the way through calculate_chart("bazi").
 */
import type {BaZiOpt} from "./baziSettingsConstants";
import {shiftBaZiSourceCivilTime} from "./baziCivilStepSource";
import {asRecord, type BaZiParamsInput, type UnknownRecord} from "../baziTypes";

export type BaZiStepUnit="4m"|"1h"|"1d"|"1mo"|"1y";
export interface BaZiNativeRecalculateParams extends UnknownRecord {
  date: string;
  time: string;
  latitude: number;
  longitude: number;
  lat: number;
  lon: number;
  zone: string;
  cityName: string;
  gender: number;
  after23NewDay: number;
  lateZiHourUseNextDay: number;
  options: BaZiOpt & UnknownRecord & { after23NewDay: number; lateZiHourUseNextDay: number };
}
export const BAZI_CALCULATION_OPTION_KEYS:readonly (keyof BaZiOpt)[]=[
 "gender","timeAlg","phaseType","godKeyPos","ziHourMode",
 "minggongMethod","fenyeVersion","southMonth","jieqiFrame","adjustJieqi",
 "luRenGe","guaScheme","dayunPrecision",
 "cangVersion","zodiacBoundary","tianyiSchool"
];
const ZI_BOUNDARIES:Record<NonNullable<BaZiOpt["ziHourMode"]>,readonly [number,number]>={
 zichu:[1,1],zichuToday:[1,0],yezi:[0,1],zizheng:[0,0]
};
/** Exact original Windows CnTraditionInput.js onZiHourModeChange mapping. */
export function baziZiHourBoundary(mode:BaZiOpt["ziHourMode"]):readonly [number,number]{
 return ZI_BOUNDARIES[mode||"zichu"]||ZI_BOUNDARIES.zichu;
}
export function isBaziCalculationOption(key:keyof BaZiOpt):boolean{
 return BAZI_CALCULATION_OPTION_KEYS.includes(key);
}
export function buildBaZiNativeRecalculateParams(
 original:BaZiParamsInput,
 fields:{date:string;time:string;latitude:number;longitude:number;zone:string;cityName:string},
 opt:BaZiOpt
):BaZiNativeRecalculateParams{
 const origRec=asRecord(original)??{};
 const origOptions=asRecord(origRec.options)??{};
 const raw={...origRec,...opt};
 const gender=opt.gender??1;
 const [after23NewDay,lateZiHourUseNextDay]=baziZiHourBoundary(opt.ziHourMode);
 const calculated:BaZiNativeRecalculateParams={...raw,
  date:fields.date,time:fields.time,
  latitude:fields.latitude,longitude:fields.longitude,
  lat:fields.latitude,lon:fields.longitude,zone:fields.zone,cityName:fields.cityName,
  // Windows original uses numeric gender: 0=坤造、1=乾造、-1=未知按乾造。
  // The real Rust bazi_lunar::compute_ui_calendar compares JS Number(gender)
  // with zero; sending "female" accidentally calculates male fortune direction.
  gender,
  after23NewDay,lateZiHourUseNextDay,
  options:{...origOptions,...opt,after23NewDay,lateZiHourUseNextDay}
 };
 return calculated;
}
/** Uses the same mixed Julian/Gregorian calendar and signed display years
 * as Windows dateStrSafe.js and lunar-javascript. In particular, 1582-10-04
 * advances directly to 1582-10-15 and BCE -0001 advances to AD 0001.
 */
export function shiftBaZiCivilTime(date:string,time:string,unit:BaZiStepUnit,step:1|-1){
 return shiftBaZiSourceCivilTime(date,time,unit,step);
}