import { TRANSFORM_DEFINITIONS } from "./transform/transformSettings";
import { ZODIAC_VERSIONS } from "./zodiac/zodiacSettings";
import { labCoordinate } from "./labCalculationSettings";
import { civilInputDateKey, civilInputMomentWallMs } from "../../platform/calendar/civilCalendar";
import { isSiderealZodiacal } from "../astroSettings/astroCustomAyanamsa";

export type LabPoint = {id:string;lon:number;[key:string]:unknown};
export type LabHouse = LabPoint & {sign?:string;signlon?:number};
export type LabChart = {chart:{objects:LabPoint[];houses:LabHouse[];[key:string]:unknown};[key:string]:unknown};
export type TransformPosition = {id:string;natalLon:number;lon:number};
export type TransformRuler = {house:number;ruler:string;rulerRetro?:string|null;coRuler:string;coRulerRetro?:string|null;
  nextRuler?:string|null;nextRulerRetro?:string|null;inside:string[];nearCusp:string[]};
export type TransformGolden = {lon:number;ratio:number;extra:number;near:string[]};
export type TransformVertical = {id:string;declination:number;first:number|null;second:number|null;outside:boolean};
export type TransformResult = {kind:string;chart?:LabChart;positions?:TransformPosition[];rulers?:TransformRuler[];golden?:TransformGolden[];
  vertical?:TransformVertical[];moment?:string;momentFailed?:boolean;coordinatesMoved?:boolean;natalHorizon?:boolean};
export type ZodiacSegment = {sign:string;signIndex?:number;deg:number;equalDeg:number};
export type ZodiacRow = {id:string;lon:number;ra:number;dec:number;con:string;conName:string;onZodiac:boolean;
  versions:Record<string,ZodiacSegment>;galactic?:{lon:number;sign:string;deg:number};houses13?:{house:number;deg:number;fraction:number}};
export type ConstellationCrossing = {id:string;date:string;fromName:string;toName:string;from?:string;to?:string};
export type ZodiacAround = {id:string;conName:string;retro:boolean;last?:ConstellationCrossing|null;next?:ConstellationCrossing|null};
export type ZodiacResult = {version:string;versions?:{key:string;label:string}[];wheel:{sign:string;start:number;length:number}[];
  galacticCenter:number;houses13Cusps:number[];rows:ZodiacRow[];around:ZodiacAround[];year:ConstellationCrossing[]};

const record = (value:unknown):value is Record<string,any> => !!value && typeof value === "object" && !Array.isArray(value);
const finite = (value:unknown):value is number => typeof value === "number" && Number.isFinite(value);
const list = (value:unknown,valid:(value:any)=>boolean):boolean => Array.isArray(value) && value.every(valid);
const point = (value:any) => record(value) && typeof value.id === "string" && finite(value.lon);
const ids = (value:unknown) => list(value,id => typeof id === "string");
const crossing = (value:any) => record(value) && typeof value.id === "string" && typeof value.date === "string"
  && typeof value.fromName === "string" && typeof value.toName === "string";

export function validateTransformResult(raw:unknown):TransformResult {
  if (!record(raw) || !TRANSFORM_DEFINITIONS.some(def => def.value === raw.kind)) throw Error("变换盘返回了未知方法");
  if (raw.momentFailed === true && ["epoch","persona"].includes(raw.kind) && !raw.chart) return raw as TransformResult;
  const body = raw.chart?.chart;
  if (!record(body) || !Array.isArray(body.objects) || body.objects.length<30 || !body.objects.every(point)
    || new Set(body.objects.map((row:any)=>row.id)).size!==body.objects.length
    || !Array.isArray(body.houses) || body.houses.length !== 12 || !body.houses.every(point)
    || !Array.from({length:12},(_,index)=>`House${index+1}`).every(id=>body.houses.some((row:any)=>row.id===id))
    || !list(raw.positions,row => point(row) && finite(row.natalLon)) || raw.positions.length<27
    || new Set(raw.positions.map((row:any)=>row.id)).size!==raw.positions.length
    || !list(raw.rulers,row => record(row) && finite(row.house) && typeof row.ruler === "string" && typeof row.coRuler === "string" && ids(row.inside) && ids(row.nearCusp))
    || raw.rulers.length!==12 || !Array.from({length:12},(_,index)=>index+1).every(house=>raw.rulers.some((row:any)=>row.house===house))
    || !list(raw.golden,row => record(row) && finite(row.lon) && finite(row.ratio) && finite(row.extra) && ids(row.near)) || raw.golden.length!==8
    || (raw.vertical !== undefined && !list(raw.vertical,row => record(row) && typeof row.id === "string" && finite(row.declination)
      && typeof row.outside === "boolean" && (row.outside || finite(row.first) && finite(row.second)))))
    throw Error("变换盘返回缺少真实星体、宫位或结果表");
  return raw as TransformResult;
}

export function validateTransformRequestResult(raw:unknown,request:Record<string,any>):TransformResult {
  const result=validateTransformResult(raw);if (result.momentFailed) return result;
  const actual=result.chart?.params;
  const wall=(value:unknown,ad:unknown)=>{
    const parts=String(value??"").split(/[ T]/);return civilInputMomentWallMs(`${civilInputDateKey(parts[0],ad)} ${parts[1]}`);
  };
  if (!record(actual) || !Number.isFinite(wall(actual.birth,actual.ad))
    || wall(actual.birth,actual.ad)!==wall(result.moment||`${request.date} ${request.time}`,request.ad)
    || actual.zone!==request.zone || Math.abs(labCoordinate(actual.lat,"lat")-labCoordinate(request.lat,"lat"))>1e-9
    || Math.abs(labCoordinate(actual.lon,"lon")-labCoordinate(request.lon,"lon"))>1e-9
    || Number(actual.hsys)!==Number(request.hsys??0) || isSiderealZodiacal(actual.zodiacal)!==isSiderealZodiacal(request.zodiacal))
    throw Error("变换盘返回与请求来源不一致");
  return result;
}

export function validateZodiacResult(raw:unknown):ZodiacResult {
  if (!record(raw) || !ZODIAC_VERSIONS.some(version => version.value === raw.version)
    || !finite(raw.galacticCenter) || !Array.isArray(raw.wheel) || !raw.wheel.length
    || !raw.wheel.every((seg:any) => record(seg) && typeof seg.sign === "string" && finite(seg.start) && finite(seg.length) && seg.length > 0)
    // Minor bodies can be absent outside their ephemeris range (the reference
    // BCE sample has no Chiron). Require the core points, not a fixed row count.
    || !Array.isArray(raw.rows) || new Set(raw.rows.map((row:any)=>row?.id)).size!==raw.rows.length
    || !["Sun","Moon","Mercury","Venus","Mars","Jupiter","Saturn","Uranus","Neptune","Pluto","Pars Fortuna","Asc","MC"].every(id=>raw.rows.some((row:any)=>row?.id===id))
    || !raw.rows.every((row:any) => point(row) && finite(row.ra) && finite(row.dec) && typeof row.conName === "string" && typeof row.onZodiac === "boolean"
      && record(row.versions) && (raw.version === "galactic" || record(row.versions[raw.version]))
      && Object.values(row.versions).every((seg:any) => record(seg) && typeof seg.sign === "string" && finite(seg.deg) && finite(seg.equalDeg))
      && (row.galactic === undefined || record(row.galactic) && finite(row.galactic.lon) && finite(row.galactic.deg) && typeof row.galactic.sign === "string")
      && (row.houses13 === undefined || record(row.houses13) && finite(row.houses13.house) && finite(row.houses13.deg) && finite(row.houses13.fraction)))
    || !list(raw.houses13Cusps,finite) || ![0,13].includes(raw.houses13Cusps.length)
    || !list(raw.around,row => record(row) && typeof row.id === "string" && typeof row.conName === "string" && typeof row.retro === "boolean"
      && (row.last == null || crossing(row.last)) && (row.next == null || crossing(row.next)))
    || !list(raw.year,crossing)) throw Error("黄道制返回缺少真实分段、坐标或跨界结果");
  return raw as ZodiacResult;
}
