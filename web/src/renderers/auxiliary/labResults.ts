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

const record = (value:unknown):value is Record<string,unknown> => !!value && typeof value === "object" && !Array.isArray(value);
const finite = (value:unknown):value is number => typeof value === "number" && Number.isFinite(value);
const list = (value:unknown,valid:(value:unknown)=>boolean):value is unknown[] => Array.isArray(value) && value.every(valid);
const point = (value:unknown):value is LabPoint => record(value) && typeof value.id === "string" && finite(value.lon);
const ids = (value:unknown):value is string[] => list(value,id => typeof id === "string");
const crossing = (value:unknown):value is ConstellationCrossing => record(value) && typeof value.id === "string" && typeof value.date === "string"
  && typeof value.fromName === "string" && typeof value.toName === "string";

export function validateTransformResult(raw:unknown):TransformResult {
  if (!record(raw) || !TRANSFORM_DEFINITIONS.some(def => def.value === raw.kind)) throw Error("变换盘返回了未知方法");
  if (raw.momentFailed === true && typeof raw.kind === "string" && ["epoch","persona"].includes(raw.kind) && !raw.chart) return raw as TransformResult;
  const chartEnvelope = record(raw.chart) ? raw.chart : null;
  const body = chartEnvelope && record(chartEnvelope.chart) ? chartEnvelope.chart : null;
  const objects = body && Array.isArray(body.objects) && body.objects.every(point) ? body.objects : null;
  const houses = body && Array.isArray(body.houses) && body.houses.every(point) ? body.houses : null;
  const positions = Array.isArray(raw.positions)
    && raw.positions.every((row): row is TransformPosition => point(row) && finite(row.natalLon))
    ? raw.positions : null;
  const rulers = Array.isArray(raw.rulers)
    && raw.rulers.every((row): row is TransformRuler =>
      record(row) && finite(row.house) && typeof row.ruler === "string" && typeof row.coRuler === "string" && ids(row.inside) && ids(row.nearCusp))
    ? raw.rulers : null;
  if (!objects || objects.length<30
    || new Set(objects.map(row=>row.id)).size!==objects.length
    || !houses || houses.length !== 12
    || !Array.from({length:12},(_,index)=>`House${index+1}`).every(id=>houses.some(row=>row.id===id))
    || !positions || positions.length<27
    || new Set(positions.map(row=>row.id)).size!==positions.length
    || !rulers || rulers.length!==12 || !Array.from({length:12},(_,index)=>index+1).every(house=>rulers.some(row=>row.house===house))
    || !list(raw.golden,row => record(row) && finite(row.lon) && finite(row.ratio) && finite(row.extra) && ids(row.near)) || raw.golden.length!==8
    || (raw.vertical !== undefined && !list(raw.vertical,row => record(row) && typeof row.id === "string" && finite(row.declination)
      && typeof row.outside === "boolean" && (row.outside || (finite(row.first) && finite(row.second))))))
    throw Error("变换盘返回缺少真实星体、宫位或结果表");
  return raw as TransformResult;
}

export function validateTransformRequestResult(raw:unknown,request:Record<string,unknown>):TransformResult {
  const result=validateTransformResult(raw);if (result.momentFailed) return result;
  const actual=result.chart?.params;
  const wall=(value:unknown,ad:unknown)=>{
    const parts=String(value??"").split(/[ T]/);
    const adVal = typeof ad === "number" || typeof ad === "string" ? ad : undefined;
    return civilInputMomentWallMs(`${civilInputDateKey(parts[0],adVal)} ${parts[1]}`);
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
  const version = record(raw) && typeof raw.version === "string" ? raw.version : "";
  const rowList = record(raw) && Array.isArray(raw.rows) ? raw.rows : null;
  const rowIds = rowList ? rowList.map((row) => (record(row) ? row.id : undefined)) : [];
  if (!record(raw) || !ZODIAC_VERSIONS.some(item => item.value === version)
    || !finite(raw.galacticCenter) || !Array.isArray(raw.wheel) || !raw.wheel.length
    || !raw.wheel.every((seg) => record(seg) && typeof seg.sign === "string" && finite(seg.start) && finite(seg.length) && seg.length > 0)
    // Minor bodies can be absent outside their ephemeris range (the reference
    // BCE sample has no Chiron). Require the core points, not a fixed row count.
    || !rowList || new Set(rowIds).size!==rowList.length
    || !["Sun","Moon","Mercury","Venus","Mars","Jupiter","Saturn","Uranus","Neptune","Pluto","Pars Fortuna","Asc","MC"].every(id=>rowIds.includes(id))
    || !rowList.every((row) => point(row) && finite(row.ra) && finite(row.dec) && typeof row.conName === "string" && typeof row.onZodiac === "boolean"
      && record(row.versions) && (version === "galactic" || record(row.versions[version]))
      && Object.values(row.versions).every((seg) => record(seg) && typeof seg.sign === "string" && finite(seg.deg) && finite(seg.equalDeg))
      && (row.galactic === undefined || (record(row.galactic) && finite(row.galactic.lon) && finite(row.galactic.deg) && typeof row.galactic.sign === "string"))
      && (row.houses13 === undefined || (record(row.houses13) && finite(row.houses13.house) && finite(row.houses13.deg) && finite(row.houses13.fraction))))
    || !list(raw.houses13Cusps,finite) || ![0,13].includes(raw.houses13Cusps.length)
    || !list(raw.around,row => record(row) && typeof row.id === "string" && typeof row.conName === "string" && typeof row.retro === "boolean"
      && (row.last == null || crossing(row.last)) && (row.next == null || crossing(row.next)))
    || !list(raw.year,crossing)) throw Error("黄道制返回缺少真实分段、坐标或跨界结果");
  return raw as ZodiacResult;
}
