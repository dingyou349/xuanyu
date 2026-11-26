import { Table as SharedTable } from "@/components/ui/table";
import { Checkbox } from "@/components/ui/checkbox";
import { Input as ShadcnInput } from "@/components/ui/input";
import { Button as ShadcnButton } from "@/components/ui/button";
/** Exact original solar/lunar return moments plus the native return wheel from the contract layer. */
import {useEffect,useMemo,useRef,useState} from "react";
import {shiftAstroCivilTime} from "../renderers/astroSettings/astroCivilStep";
import {astroYear,displayYear,civilLastDayOfMonth,parseCivilInputDate,civilInputDateToSlash,formatCivilDate} from "../platform/calendar/civilCalendar";
import {invokeAstroPredictiveNative} from "./astroPredictiveNativeRpc";
import {loadDirectionCalculation} from "./directionCalculationCache";
import {coordinateToNearestMinute} from "../platform/coordinateDegrees";
import type {SubmittedPredictiveTarget} from './submittedPredictiveTarget';
import {buildVerifiedAstroRadix,chartZoneCurrentCivil,predictiveNatalZodiacal} from "../renderers/astroOriginalRadixParams";
import {invalidateTechniqueSnapshot,saveTechniqueSnapshot} from "../ai/techniqueSnapshots";
import {sourceSignature} from "../ai/sourceIdentity";
import {buildPredictiveSnapshotText} from "../ai/original/predictive/predictiveAiSnapshot";
import {natalChatObjFrom} from "../ai/original/predictive/panelAdapters";
import {AstroWheel} from "../renderers/AstroWheel";
import {AstroReturnComparisonWheel} from "./AstroReturnComparisonWheel";
import {ReturnMobilePositions} from "./ReturnMobilePositions";
import {originalChartPoints,originalChartLots,predictiveComparisonOuter} from "./astroReturnOriginalData";
import {PredictiveAspectTable} from "./PredictiveAspectTable";
import {TimedPredictiveControls} from "./TimedPredictiveControls";
import {XQSelect} from "../components/xq-ui";
import {ResponsiveWorkbench} from "../components/workbench/ResponsiveWorkbench";
import {useCompactViewport} from "../pages/home/useCompactViewport";
import "./TimedPredictiveV3132.css";
import "./ReturnV3132.css";
import {CityPickerModal} from "../components/CityPickerModal";
import {CLASSICAL_GLOBALS_EVENT,classicalGlobalValue,classicalBackendOverridesFromPlain,setClassicalChartGlobal} from "../renderers/astroClassical/classicalChartGlobals.js";
import {useAstroChartDisplay} from "./useAstroChartDisplay";
import {useWheelArt,writeWheelArt} from "../renderers/astroSettings/wheelArtStore";
import {DISPLAY_ASPECTS,DISPLAY_OUTER_ASPECTS,DISPLAY_SU27,DISPLAY_SU28_TEXT,DISPLAY_ANGULAR_TRIAD,DISPLAY_CENTER_HOURS,DISPLAY_CENTER_RAMC,showChartDegrees,updateChartDisplay} from "../renderers/astroSettings/chartDisplayStore";
import {primaryNatalKey} from "./primaryEventSelection";
import {useDirectionPickerCoordinates} from "./useDirectionPickerCoordinates";
import {transitOrbDefault,useTransitOrb} from "./transitOrbFollow";
import {projectTechniqueText} from '../techniques/client';
import {techniqueSnapshotMeta} from '../techniques/chartAdapter';
import {RETURN_ORBS,coordinateNumber,coordinateParts,coordinateText,seedReturnDate,validLocationCoordinate,validOffset} from './returnInputs';

type Kind="solar"|"lunar";
/** 契约层 /predict/native{solar_lunar_return} 回包（rust/horosa-contract/src/astro_predictive.rs:725-787）：
 * {date, pos, chart:{objects,aspects}, dirParams:{date,time,zone,lat,lon,hsys,...}, lots, dirChart, secLuneReturn?}
 * —— 不再有 jd / residual / natalLongitude / returnLongitude / returnParams / secondReturn。 */
type ReturnPoint={id:string;lon:number;sign?:string;signlon?:number;house?:string};
type ReturnSide={date:string;pos?:{lat?:number;lon?:number};
 techniqueResult?:import('../techniques/protocol').TechniqueResult;
 chart?:{objects:ReturnPoint[];aspects?:any};
 dirParams?:{date?:string;time?:string;zone?:string;lat?:string;lon?:string;hsys?:number;[key:string]:any};
 lots?:ReturnPoint[];
 dirChart?:{chart?:{objects?:ReturnPoint[];houses?:Array<{id:string;lon:number}>;[key:string]:any};
  lots?:ReturnPoint[];params?:Record<string,any>;[key:string]:any};
 secLuneReturn?:ReturnSide|null;
};
type OriginalReturn=ReturnSide;
const CN:Record<string,string>={Sun:"太阳",Moon:"月亮",Mercury:"水星",Venus:"金星",
 Mars:"火星",Jupiter:"木星",Saturn:"土星",Uranus:"天王",Neptune:"海王",
 Pluto:"冥王",Asc:"上升",MC:"中天"};
const bodies=originalChartPoints;
export const RETURN_ZONES=[
 ["+00:00","东0区"],["+01:00","东1区"],["+02:00","东2区"],["+03:00","东3区"],
 ["+04:00","东4区"],["+04:30","东4.5"],["+05:00","东5区"],["+05:30","东5.5"],
 ["+06:00","东6区"],["+07:00","东7区"],["+08:00","东8区"],["+09:00","东9区"],
 ["+10:00","东10"],["+11:00","东11"],["+12:00","东12"],
 ["-01:00","西1区"],["-02:00","西2区"],["-03:00","西3区"],["-04:00","西4区"],
 ["-04:30","西4.5"],["-05:00","西5区"],["-05:30","西5.5"],["-06:00","西6区"],
 ["-07:00","西7区"],["-07:30","西7.5"],["-08:00","西8区"],["-09:00","西9区"],
 ["-10:00","西10"],["-11:00","西11"]
] as const;
// Use the original star-movement page settings key without discarding settings
// for any other predictive technique. Only the explicitly changed boolean is written.
const INVERSE_STORE="horosa.direction.settings.v1";
type ReturnView="singlechart"|"nautalchart"|"doublechart"|"secsinglechart"|"secdoublechart";
type ReturnStep="1y"|"1mo";
export type ReturnPanelSession={
 view:ReturnView;step:ReturnStep;orb:number;useOtherLocation:boolean;
 returnLat:string;returnLon:string;locationSource:string;
 natalSeed?:string;selectedDate?:string;selectedTime?:string;returnZone?:string;
};
function retainedReturnLocation(session:Pick<ReturnPanelSession,"useOtherLocation"|"returnLat"|"returnLon"|"locationSource">|undefined,lat:string,lon:string){
 if(!session)return {useOtherLocation:false,returnLat:lat,returnLon:lon};
 let oldLat=lat,oldLon=lon;
 try{const value=JSON.parse(session.locationSource);if(Array.isArray(value)){oldLat=String(value[1]??lat);oldLon=String(value[2]??lon);}}catch{/* Fall back to current natal coordinates. */}
 const valid=validLocationCoordinate(oldLat,90)&&validLocationCoordinate(oldLon,180)&&
  validLocationCoordinate(lat,90)&&validLocationCoordinate(lon,180);
 const moved=valid&&(Math.abs(coordinateNumber(oldLat)-coordinateNumber(lat))>1e-8||Math.abs(coordinateNumber(oldLon)-coordinateNumber(lon))>1e-8);
 return {
  useOtherLocation:session.useOtherLocation||moved,
  // The panel can mount before the natal chart finishes loading. Its saved
  // session then contains blank coordinates; once a real chart arrives,
  // show that chart's coordinates instead of rendering the blanks as zero.
  returnLat:!session.useOtherLocation&&moved?oldLat:
   !session.useOtherLocation&&!validLocationCoordinate(session.returnLat,90)?lat:session.returnLat,
  returnLon:!session.useOtherLocation&&moved?oldLon:
   !session.useOtherLocation&&!validLocationCoordinate(session.returnLon,180)?lon:session.returnLon,
 };
}
function readReturnInverse(kind:Kind):boolean{
 try{
  const stored=JSON.parse(localStorage.getItem(INVERSE_STORE)||"{}");
  const value=stored?.values?.[kind==="solar"?"solarReturnInverse":"lunarReturnInverse"];
  return typeof value==="boolean"?value:true;
 }catch{return true;}
}
function saveReturnInverse(kind:Kind,inverse:boolean){
 try{
  const stored=JSON.parse(localStorage.getItem(INVERSE_STORE)||"{}");
  const state=stored&&typeof stored==="object"&&!Array.isArray(stored)?stored:{};
  const values=state.values&&typeof state.values==="object"&&!Array.isArray(state.values)
   ?state.values:{};
  // Original definePageSettings requires {v:1,values:{...}}; a plain
  // key/value write would silently discard the setting on next load.
  localStorage.setItem(INVERSE_STORE,JSON.stringify({...state,v:1,values:{
   ...values,[kind==="solar"?"solarReturnInverse":"lunarReturnInverse"]:inverse
  }}));
 }catch{/* Storage is optional; preserve working in-memory state. */}
}
/** 契约层返照盘 → 轮盘/对比盘要的外壳（{result:{chart,lots}}）；无星体视为无效盘。 */
function wheelOfReturnSide(side?:ReturnSide|null){
 const dir=side?.dirChart;
 const chart=dir?.chart;
 if(!chart||!Array.isArray(chart.objects)||chart.objects.length===0)return null;
 return {result:{chart,params:dir?.params||side?.dirParams||{},lots:dir?.lots||side?.lots||[],aspects:dir?.aspects,guoStarSect:dir?.guoStarSect}};
}
function validReturnResult(result:OriginalReturn):boolean{
 const stamp=String(result?.date||"").trim();
 const parts=/^(-?\d{1,6}[-/]\d{1,2}[-/]\d{1,2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/.exec(stamp);
 return !!parts&&!!parseCivilInputDate(parts[1])&&Number(parts[2])<24&&
  Number(parts[3])<60&&Number(parts[4]||0)<60&&!!wheelOfReturnSide(result);
}
export function AstroSolarLunarReturnOriginalPanel({type,chart,chartParams,savedSession,onSessionChange,initialTarget}:{
 type:Kind;chart?:any;chartParams?:Record<string,any>;savedSession?:ReturnPanelSession;
 onSessionChange?:(session:ReturnPanelSession)=>void
 initialTarget?:SubmittedPredictiveTarget;
}){
 const {params,hasBirth,reason}=useMemo(()=>buildVerifiedAstroRadix(chart,chartParams),
  [chart,chartParams]);
 const locationSource=JSON.stringify([params.returnZone??params.zone??"",params.lat??params.latitude??"",params.lon??params.longitude??""]);
 const initialSession=savedSession;
 const locationSeed=JSON.stringify([locationSource,params.gpsLat,params.gpsLon]);
 const natalSeed=JSON.stringify([primaryNatalKey(params),locationSeed]);
 const initialMoment=initialSession?.natalSeed===natalSeed?initialSession:undefined;
 const natalLat=String(params.lat??params.latitude??""),natalLon=String(params.lon??params.longitude??"");
 const initialLocation=initialTarget&&(initialTarget.latitude!==undefined||initialTarget.longitude!==undefined)
  ? {useOtherLocation:true,
     returnLat:initialTarget.latitude===undefined?natalLat:coordinateToNearestMinute(initialTarget.latitude,"n","s"),
     returnLon:initialTarget.longitude===undefined?natalLon:coordinateToNearestMinute(initialTarget.longitude,"e","w")}
  : retainedReturnLocation(initialSession,natalLat,natalLon);
 const phone=useCompactViewport("(max-width: 767px)");
 const [selectedDate,setSelectedDate]=useState(()=>initialMoment?.selectedDate&&parseCivilInputDate(initialMoment.selectedDate)?initialMoment.selectedDate:(initialTarget?.date??seedReturnDate(params)));
 const savedTime=initialMoment?.selectedTime;
 const savedTimeValid=!!savedTime&&/^\d{2}:\d{2}(?::\d{2})?$/.test(savedTime)&&
  Number(savedTime.slice(0,2))<24&&Number(savedTime.slice(3,5))<60&&Number(savedTime.slice(6,8)||0)<60;
 const [selectedTime,setSelectedTime]=useState(()=>savedTimeValid?savedTime!:(initialTarget?.time??String(params.time||"00:00:00")));
 const [step,setStep]=useState<ReturnStep>(()=>type==="solar"?"1y":initialSession?.step??"1mo");
 const parsedDate=parseCivilInputDate(selectedDate);
 const year=parsedDate?.year??0,month=parsedDate?.month??0;
 const [variant,setVariant]=useState(
  (params.solarReturnVariant??params.options?.solarReturnVariant??classicalGlobalValue('solarReturnVariant'))==="hellenistic"?"hellenistic":"precise");
 const [latitudeMode,setLatitudeMode]=useState(
  (params.returnLatitudeMode??params.options?.returnLatitudeMode??classicalGlobalValue('returnLatitudeMode'))==="withLatitude"?"withLatitude":"ecliptic");
 const [returnZone,setReturnZone]=useState(()=>initialMoment?.returnZone&&validOffset(initialMoment.returnZone)?initialMoment.returnZone:(initialTarget?.zone??String(params.returnZone??params.zone??"")));
 const [orb,setOrb,onOrbFollow]=useTransitOrb(type==="solar"?"solarreturn":"lunarreturn",()=>{
  const raw=initialSession?.orb??(params.asporb==null?transitOrbDefault():Number(params.asporb));
  return Number.isFinite(raw)&&(raw>0||raw===-1)?raw:1;
 });
 const [showLots,setShowLots]=useState(false);
 const [useOtherLocation,setUseOtherLocation]=useState(()=>initialLocation.useOtherLocation);
 const [returnLat,setReturnLat]=useState(()=>initialLocation.returnLat);
 const [returnLon,setReturnLon]=useState(()=>initialLocation.returnLon);
 const hostLocation=useRef({useOtherLocation,returnLat,returnLon});
 const picker=useDirectionPickerCoordinates({latitude:coordinateNumber(params.gpsLat??params.lat??params.latitude),longitude:coordinateNumber(params.gpsLon??params.lon??params.longitude)});
 const [locationPickerOpen,setLocationPickerOpen]=useState(false);
 const commitPicker=()=>{if(picker.pending)hostLocation.current={useOtherLocation,returnLat,returnLon};picker.commit();};
 const previousNatal=useRef({seed:natalSeed,locationSource});
 const setCoordinate=(lat:boolean,patch:Partial<{direction:string;degree:number;minute:number}>)=>{
  const p={...coordinateParts(lat?returnLat:returnLon,lat),...patch};
  const max=lat?90:180,degree=Math.max(0,Math.min(max,Math.trunc(p.degree)));
  const minute=degree===max?0:Math.max(0,Math.min(59,Math.trunc(p.minute)));
  const value=`${degree}${p.direction}${String(minute).padStart(2,"0")}`;
  hostLocation.current={...hostLocation.current,[lat?'returnLat':'returnLon']:value,useOtherLocation:true};
  (lat?setReturnLat:setReturnLon)(value);
  setUseOtherLocation(true);
 };
 const [applied,setApplied]=useState(()=>({orb,useOtherLocation,returnLat:useOtherLocation?returnLat:"",returnLon:useOtherLocation?returnLon:"",revision:0,locationSource,natalSeed}));
 const previousAppliedRevision=useRef(applied.revision);
 onOrbFollow.current=value=>setApplied(previous=>({...previous,...hostLocation.current,orb:value,revision:previous.revision+1}));
 const applyDraft=()=>{hostLocation.current={useOtherLocation,returnLat,returnLon};picker.discard();setApplied(previous=>({orb,useOtherLocation,returnLat,returnLon,revision:previous.revision+1,locationSource,natalSeed}));};
 const [committed,setCommitted]=useState<{params:typeof params;chart:any;sourceKey:string;moment:OriginalReturn;wheel:any;secondWheel:any;orb:number;variant:string;zone:string;requestKey:string}|null>(null);
 const [view,setView]=useState<ReturnView>(()=>initialSession?.view??"singlechart");
 const previousType=useRef(type),onSessionChangeRef=useRef(onSessionChange);
 onSessionChangeRef.current=onSessionChange;
 useEffect(()=>{
  // Picker confirmation updates the form without committing Ant Form's
  // controlled fields. A switch before another edit/submit restores them.
  if(!picker.pending&&applied.natalSeed===natalSeed)onSessionChangeRef.current?.({view,step,orb,useOtherLocation,returnLat,returnLon,locationSource,natalSeed,selectedDate,selectedTime,returnZone});
 },[view,step,orb,useOtherLocation,returnLat,returnLon,locationSource,picker.pending,applied.natalSeed,natalSeed,selectedDate,selectedTime,returnZone]);
 useEffect(()=>{
  if(previousType.current===type)return;
  previousType.current=type;setStep(type==="lunar"?"1mo":"1y");setView("singlechart");
 },[type]);
 const [returnInside,setReturnInside]=useState(()=>readReturnInverse(type));
 const display=useAstroChartDisplay();
 const wheelArt=useWheelArt(),square=wheelArt!=='classic'&&view!=='doublechart'&&view!=='secdoublechart';
 const chartSettings={wheelStyle:wheelArt,referencePalette:true,showPlanets:display.flags.includes(1),showHouses:true,showAngles:true,showCuspDegrees:display.flags.includes(32),referenceAngleLines:display.flags.includes(1)&&display.flags.includes(128),showBounds:display.flags.includes(1024),boundsColorWithSign:display.flags.includes(16),referencePointStyle:{colorWithSign:display.flags.includes(16),textForward:display.flags.includes(256)},outerDegreeTicks:display.flags.includes(2048),innerDegreeTicks:display.flags.includes(1)&&display.flags.includes(4096),showDegrees:showChartDegrees(display.flags),showSu27:display.flags.includes(DISPLAY_SU27),showSu28Text:display.flags.includes(DISPLAY_SU28_TEXT),showAngularTriad:display.flags.includes(DISPLAY_ANGULAR_TRIAD),showCenterHours:display.flags.includes(DISPLAY_CENTER_HOURS),showCenterRamc:display.flags.includes(DISPLAY_CENTER_RAMC),showAspectLines:display.flags.includes(DISPLAY_ASPECTS),referenceAspects:{enabled:display.aspects,includeOuter:display.flags.includes(DISPLAY_OUTER_ASPECTS)},visibleStars:display.planets,visibleLots:display.lots};
 const compareSettings={showDerivedPoints:true,includeLots:true,referenceGlyphs:true,referenceLayout:true,chartFlags:display.flags,visibleObjects:[...display.planets,...display.lots],showPointDegrees:showChartDegrees(display.flags),showNatalAspects:true,showAspectLines:display.flags.includes(DISPLAY_ASPECTS),includeOuterAspects:display.flags.includes(DISPLAY_OUTER_ASPECTS)};
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState<{key:string;chart:any;params:typeof params;message:string}|null>(null);
 const targetDate=civilInputDateToSlash(selectedDate);
 const validYear=!!parsedDate&&/^\d{2}:\d{2}(?::\d{2})?$/.test(selectedTime)&&
  Number(selectedTime.slice(0,2))<24&&Number(selectedTime.slice(3,5))<60&&Number(selectedTime.slice(6,8)||0)<60;
 const changeYear=(next:number)=>{
  if(!parsedDate||!Number.isInteger(next)||next===0)return;
  let m=parsedDate.month,d=parsedDate.day;
  if(d>civilLastDayOfMonth(next,m)){m++;d=1;}
  setSelectedDate(formatCivilDate(astroYear(next),m,d));applyDraft();
 };
 const changeMonth=(next:number)=>{
  if(!parsedDate)return;
  const d=Math.min(parsedDate.day,civilLastDayOfMonth(year,next));
  setSelectedDate(formatCivilDate(astroYear(year),next,d));applyDraft();
 };
 const changeDay=(next:number)=>{
  if(!parsedDate)return;
  setSelectedDate(formatCivilDate(astroYear(year),month,next));applyDraft();
 };
 const changeTimePart=(index:number,value:number)=>{
  const parts=selectedTime.split(':').map(Number);
  if(parts.length<2||parts.some(n=>!Number.isInteger(n)))return;
  while(parts.length<3)parts.push(0);
  parts[index]=value;
  setSelectedTime(parts.map(n=>String(n).padStart(2,'0')).join(':'));applyDraft();
 };
 const move=(direction:1|-1)=>{try{
  let value=shiftAstroCivilTime(selectedDate,selectedTime,step,direction);
  if(parsedDate&&(step==="1mo"||step==="1y")){
   const total=astroYear(year)*12+month-1+(step==="1mo"?direction:direction*12);
   const y=displayYear(Math.floor(total/12)),m=((total%12)+12)%12+1;
   if(parsedDate.day>civilLastDayOfMonth(y,m)){
    const next=total+1,ny=displayYear(Math.floor(next/12)),nm=((next%12)+12)%12+1;
    value={...value,date:formatCivilDate(astroYear(ny),nm,1)};
   }
  }
  setSelectedDate(value.date);setSelectedTime(value.time);applyDraft();
 }catch{/* keep invalid input editable */}};
 const now=()=>{try{
  const value=chartZoneCurrentCivil(new Date(),returnZone);
  setSelectedDate(value.date);setSelectedTime(value.time);applyDraft();
 }catch{/* keep invalid zone editable */}};
 const validLocation=!useOtherLocation||
  (validLocationCoordinate(returnLat,90)&&validLocationCoordinate(returnLon,180));
 const appliedLocationValid=!applied.useOtherLocation||
  (validLocationCoordinate(applied.returnLat,90)&&validLocationCoordinate(applied.returnLon,180));
 const validZone=validOffset(returnZone);
 // A stale result is useful while settings for the same birth are recalculated,
 // but it must never follow a different birth, location or return technique.
 const sourceKey=JSON.stringify([chart?.calculationId??null,type,params.date,params.time,params.zone,params.lat??params.latitude,params.lon??params.longitude,params.gpsLat,params.gpsLon]);
 const requestKey=JSON.stringify([type,targetDate,selectedTime,variant,latitudeMode,returnZone,applied]);
 const visible=committed&&hasBirth&&validYear&&validZone&&appliedLocationValid&&committed.sourceKey===sourceKey?committed:null;
 const shownNatal=visible?.chart??chart;
 const moment=visible?.moment??null,wheel=visible?.wheel??null,secondWheel=visible?.secondWheel??null;
 const current=!!visible&&visible.chart===chart&&visible.params===params&&visible.requestKey===requestKey&&applied.natalSeed===natalSeed;
 const currentError=error&&error.key===requestKey&&error.chart===chart&&error.params===params?error.message:"";
 const updating=hasBirth&&validYear&&validZone&&appliedLocationValid&&!currentError&&(busy||!current);
 useEffect(()=>{
  if(previousNatal.current.seed===natalSeed)return;
  const oldSource=previousNatal.current.locationSource;
  previousNatal.current={seed:natalSeed,locationSource};
  const location=retainedReturnLocation({useOtherLocation,returnLat,returnLon,locationSource:oldSource},
   String(params.lat??params.latitude??""),String(params.lon??params.longitude??""));
  setSelectedDate(seedReturnDate(params));setSelectedTime(String(params.time||"00:00:00"));
  setReturnZone(String(params.returnZone??params.zone??""));
  hostLocation.current=location;setReturnLat(location.returnLat);setReturnLon(location.returnLon);setUseOtherLocation(location.useOtherLocation);
  picker.reset({latitude:coordinateNumber(params.gpsLat??params.lat??params.latitude),longitude:coordinateNumber(params.gpsLon??params.lon??params.longitude)});
  setApplied(previous=>({...previous,...location,orb,revision:previous.revision+1,locationSource,natalSeed}));
 },[natalSeed]);
 useEffect(()=>{
  setLatitudeMode((params.returnLatitudeMode??params.options?.returnLatitudeMode??classicalGlobalValue('returnLatitudeMode'))==="withLatitude"?"withLatitude":"ecliptic");
  setVariant((params.solarReturnVariant??params.options?.solarReturnVariant??classicalGlobalValue('solarReturnVariant'))==="hellenistic"?"hellenistic":"precise");
 },[params.returnLatitudeMode,params.solarReturnVariant,params.options?.returnLatitudeMode,params.options?.solarReturnVariant]);
 useEffect(()=>{
  const change=(event:Event)=>{
   const key=(event as CustomEvent<{key?:string}>).detail?.key;
   if(key==='solarReturnVariant'||key==='*')setVariant(classicalGlobalValue('solarReturnVariant')==='hellenistic'?'hellenistic':'precise');
   if(key==='returnLatitudeMode'||key==='*')setLatitudeMode(classicalGlobalValue('returnLatitudeMode')==='withLatitude'?'withLatitude':'ecliptic');
  };
  window.addEventListener(CLASSICAL_GLOBALS_EVENT,change);
  return()=>window.removeEventListener(CLASSICAL_GLOBALS_EVENT,change);
 },[]);
 useEffect(()=>{
  let gone=false;
  setError(null);
  if(!hasBirth||!validYear||!appliedLocationValid||!validZone||applied.natalSeed!==natalSeed){setBusy(false);return()=>{gone=true};}
  setBusy(true);
  (async()=>{
   const location=applied.useOtherLocation?{returnLat:applied.returnLat,returnLon:applied.returnLon}:{};
   // Preserve an explicit natal null instead of reviving an older nested option.
   const classical=classicalBackendOverridesFromPlain({...params.options,...Object.fromEntries(Object.entries(params).filter(([,value])=>value!==undefined))});
   const bypass=applied.revision!==previousAppliedRevision.current;
   previousAppliedRevision.current=applied.revision;
   const request={
    method:"solar_lunar_return",
    params:{
     ...params,
     ...classical,
     zodiacal:predictiveNatalZodiacal(chart,params.zodiacal),
     ...location,
     returnType:type,
     targetDate,
     targetTime:selectedTime,
     asporb:applied.orb,
     solarReturnVariant:type==="solar"?variant:"precise",
     returnLatitudeMode:type==="solar"?latitudeMode:"ecliptic",
     returnZone
    }
   };
   const result=await loadDirectionCalculation(chart?.calculationId,`predictive:solar_lunar_return:${type}`,request,
    ()=>invokeAstroPredictiveNative<OriginalReturn>("astro_predictive_native",request),
    {bypass,cacheable:validReturnResult});
   if(gone)return;
   // 契约层不带 jd/residual/natalLongitude/returnLongitude（那些是旧 BFF 求根字段），
   // 只校验「返照时刻可解析」+「dirChart.chart 真有星体」；dirChart 就是整张返照盘，不再本地重排。
   if(!validReturnResult(result))
    throw Error("返照端点未返回可解析的返照时刻与真实返照星盘");
   const main=wheelOfReturnSide(result);
   if(!main)throw Error("原生返照未返回真实星盘");
   const second=type==="lunar"?wheelOfReturnSide(result.secLuneReturn):null;
   setCommitted({params,chart,sourceKey,moment:result,wheel:main,secondWheel:second,orb:applied.orb,variant,zone:returnZone,requestKey});
   if(!second)setView(previous=>previous==="secsinglechart"||previous==="secdoublechart"?"singlechart":previous);
  })().catch(e=>{if(!gone)setError({key:requestKey,chart,params,message:e instanceof Error?e.message:String(e)});})
     .finally(()=>{if(!gone)setBusy(false)});
  return()=>{gone=true};
 },[params,chart,hasBirth,type,targetDate,selectedTime,variant,latitudeMode,returnZone,applied,validYear,appliedLocationValid,validZone,natalSeed]);
  const activeWheel=(view==="secsinglechart"||view==="secdoublechart")&&secondWheel
    ?secondWheel:wheel;
  const planets=useMemo(()=>bodies(activeWheel),[activeWheel]);
  const natalLabels=useMemo(()=>({...natalChatObjFrom(shownNatal),lots:shownNatal?.result?.lots||shownNatal?.lots||[]}),[shownNatal]);
 // AI 技法快照（utils/predictiveAiSnapshot.js buildPredictiveSnapshotText 本地实现）：
 // 太阳返照 → 'solarreturn'；月亮返照 → 'lunarreturn'。只在**返照盘真实可用**时落库；
 // 返照盘形状取契约层 dirChart.chart（objects/houses 即时段盘字段），不再本地重排。
 useEffect(()=>{
  const key=type==='solar'?'solarreturn':'lunarreturn';
  if(!chart||!moment||!wheel||!hasBirth||!validYear||!validZone||!appliedLocationValid||
   !current){invalidateTechniqueSnapshot(key,sourceSignature(chart));return;}
  const rc=wheel?.result?.chart||wheel?.chart;
  if(!rc||!Array.isArray(rc.objects)||rc.objects.length===0){invalidateTechniqueSnapshot(key,sourceSignature(chart));return;}
  saveTechniqueSnapshot(key,
    moment.techniqueResult?projectTechniqueText(moment.techniqueResult):buildPredictiveSnapshotText(natalChatObjFrom(chart),{
      // 契约层：返照时刻在 date（"YYYY-MM-DD HH:mm:ss"），地点在 pos，时区在 dirParams.zone。
      ...params,
      datetime:String(moment.date||""),
      dirZone:moment.dirParams?.zone||visible.zone,
      dirLon:moment.pos?.lon,
      dirLat:moment.pos?.lat,
      asporb:visible.orb,
      tmType:key,
    },moment,key),
    {tab:key,sourceSignature:sourceSignature(chart),variant:visible.variant,latitudeMode,target:targetDate,
     ...(moment.techniqueResult?techniqueSnapshotMeta(moment.techniqueResult):{})});
 },[wheel,moment,chart,type,params,visible,current,hasBirth,validYear,validZone,appliedLocationValid,latitudeMode,targetDate]);
  const returnLots=useMemo(()=>originalChartLots(wheel),[wheel]);
  const natalLots=useMemo(()=>originalChartLots(shownNatal),[shownNatal]);
  const secondLots=useMemo(()=>originalChartLots(secondWheel),[secondWheel]);
 const monthOptions=Array.from({length:12},(_,i)=>({value:String(i+1),label:`${i+1}月`}));
 const monthControl=<XQSelect ariaLabel="返照日期月份" value={parsedDate?String(month):""} disabled={!parsedDate}
  onChange={value=>changeMonth(Number(value))} options={parsedDate?monthOptions:[{value:"",label:"—",disabled:true},...monthOptions]}/>;
 const name=type==="solar"?"太阳返照":"月亮返照";
 const displayYearText=`${year<0?"BC ":""}${String(Math.abs(year)).padStart(4,"0")}`;
 const displayText=type==="solar"?`${displayYearText} 年`:`${displayYearText}-${String(month).padStart(2,"0")}`;
 const feedback=<>
  {!hasBirth&&<p role="status">{reason||"缺少完整真实本命资料"}</p>}
  {!validYear&&<p role="alert" style={{color:'var(--color-danger)'}}>请输入有效民用日期与时间（没有公元 0 年）。</p>}
  {!validLocation&&<p role="status">请提供有效返照经纬度（支持小数度及方位度分秒）。</p>}
  {!validZone&&<p role="alert" style={{color:'var(--color-danger)'}}>返照地点时区须为有效 ±HH:MM，不能用浏览器本地时区替代。</p>}
  {updating&&<p role="status">{visible?"返照盘更新中，当前显示上次结果。":"正在求真实返照根并重算返照星盘…"}</p>}
  {currentError&&<p role="alert" style={{color:'var(--color-danger)'}}><span>{currentError}</span>{visible?"，当前显示上次结果。":""}</p>}
 </>;
 const aspects=moment&&<div className="timed-predictive-content"><div className="timed-predictive-card"><h4>相位 <small>{visible&&visible.orb>0?`容许度 ${visible.orb}°`:"按星体自身平均容许度"}</small></h4><PredictiveAspectTable result={moment} natal={natalLabels} label="真实返照本命相位" moverTitle="返照星"/></div></div>;
 const controls=<section data-workbench-settings="" className="direction-return-side return-v3132-side timed-predictive-side" aria-label={`${name}设置与相位`} aria-busy={updating}>
   <div onChangeCapture={commitPicker}>
    <TimedPredictiveControls name={name} title={name} description={type==="solar"?"太阳回到本命黄经的时刻起盘；地点可改为当年所在地。":"月亮回到本命黄经的时刻起盘；地点可改为当时所在地。"}
     date={selectedDate} time={selectedTime} zone={returnZone} step={step} valid={validYear&&validZone&&validLocation}
     onMoment={next=>{setSelectedDate(next.date);setSelectedTime(next.time);setReturnZone(next.zone);applyDraft();}}
     onStep={value=>{commitPicker();setStep(value as ReturnStep);}} onMove={move} onNow={now} onConfirm={applyDraft}
     nowLabel="返照此刻" confirmLabel="确认返照时间" stepAriaName="返照"
     precision={type==="solar"?"year":"month"} displayText={displayText} stepOptions={type==="solar"?["1y"]:["1mo","1y"]}/>
    <div className="return-v3132-settings">
     <div className="return-v3132-option"><span>显示</span><XQSelect<ReturnView> ariaLabel="返照显示" value={view} onChange={value=>{commitPicker();setView(value);}} options={[
      {value:"singlechart",label:"返照盘"},{value:"nautalchart",label:"原命盘"},{value:"doublechart",label:"对比盘"},
      ...(type==="lunar"&&secondWheel?[{value:"secsinglechart" as const,label:"第二返照盘"},{value:"secdoublechart" as const,label:"第二返照对比盘"}]:[])
     ]}/></div>
     <div className="return-v3132-option"><span>内外盘</span><XQSelect ariaLabel="双盘内外圈" value={returnInside?"return":"natal"} disabled={view!=="doublechart"&&view!=="secdoublechart"}
      title={view!=="doublechart"&&view!=="secdoublechart"?"仅在对比盘视图生效":undefined}
      onChange={selected=>{commitPicker();const value=selected==="return";setReturnInside(value);saveReturnInverse(type,value);}}
      options={[{value:"return",label:"返照盘在内盘"},{value:"natal",label:"原命盘在内盘"}]}/></div>
     <div className="return-v3132-option return-v3132-orb"><span>行运星与本命星交角容许度</span>
      <XQSelect ariaLabel="返照相位容许度" value={String(orb)} onChange={selected=>{commitPicker();const value=Number(selected);setOrb(value);setApplied(previous=>({orb:value,useOtherLocation,returnLat,returnLon,revision:previous.revision+1,locationSource,natalSeed}));}}
       options={[...(!RETURN_ORBS.includes(orb)?[{value:String(orb),label:`${orb}度`,disabled:true}]:[]),{value:"-1",label:"双星容许度相加除以2"},...[0.5,1,1.5,2,2.5,3,4,5].map(value=>({value:String(value),label:`${value}度`}))]}/>
     </div>
    </div>
   </div>
   <div className="timed-predictive-caption">返照地点</div>
  <div className="return-coordinate-fields" onChangeCapture={()=>{if(!locationPickerOpen)commitPicker();}}>
   {([true,false] as const).map(lat=>{const name=lat?"纬度":"经度",p=coordinateParts(lat?returnLat:returnLon,lat);return <div className="return-coordinate-row" key={name}>
    <span>{name}</span><XQSelect ariaLabel={`返照${name}方向`} value={p.direction} onChange={value=>{commitPicker();setCoordinate(lat,{direction:value});}}
     options={lat?[{value:"n",label:"北纬"},{value:"s",label:"南纬"}]:[{value:"e",label:"东经"},{value:"w",label:"西经"}]}/>
    <ShadcnInput unstyled aria-label={`返照${name}度数`} type="number" min={0} max={lat?90:180} value={p.degree} onChange={e=>{if(e.target.value!==""&&Number.isFinite(e.target.valueAsNumber))setCoordinate(lat,{degree:e.target.valueAsNumber});}}/><span>度</span>
    <XQSelect ariaLabel={`返照${name}分数`} value={String(p.minute).padStart(2,"0")} onChange={value=>{commitPicker();setCoordinate(lat,{minute:Number(value)});}}
     options={Array.from({length:60},(_,i)=>{const value=String(i).padStart(2,"0");return {value,label:value};})}/><span>分</span>
   </div>})}
   <div className="return-location-actions">
    <ShadcnButton unstyled type="button" aria-label="返照地点选择" onClick={()=>setLocationPickerOpen(true)}>经纬度选择</ShadcnButton>
    <ShadcnButton type="button" size="sm" aria-label="提交返照设置" disabled={!validLocation||!validYear||!validZone} onClick={applyDraft}>按此地点重算</ShadcnButton>
   </div>
   <CityPickerModal staged isOpen={locationPickerOpen} initialCityName="当前坐标" initialLatitude={picker.coordinates.latitude} initialLongitude={picker.coordinates.longitude} initialZone={returnZone}
    onCancel={()=>setLocationPickerOpen(false)} onConfirm={location=>{
     setReturnLat(coordinateText(location.latitude,true));setReturnLon(coordinateText(location.longitude,false));picker.stage({latitude:location.latitude,longitude:location.longitude});setUseOtherLocation(true);setLocationPickerOpen(false);
    }}/>
  </div>
  {feedback}
  <details className="direction-return-advanced"><summary>更多返照设置</summary>
   <details className="return-direct-input"><summary>直接输入日期和时间</summary>
   <div className="pd-tool-group">
    {monthControl}
    <XQSelect ariaLabel="返照日期日" value={parsedDate?String(parsedDate.day):""} disabled={!parsedDate} onChange={value=>changeDay(Number(value))}
     options={[
      ...(!parsedDate?[{value:"",label:"—",disabled:true}]:[]),
      ...Array.from({length:31},(_,i)=>{const day=i+1;return {value:String(day),label:String(day),disabled:!parseCivilInputDate(formatCivilDate(astroYear(year),month,day))};})
     ]}/>
   </div>
   <div className="pd-tool-group" aria-label="返照分项时间"><span className="pd-label">时间</span>
    {(['小时','分钟','秒'] as const).map((label,index)=><XQSelect key={label} ariaLabel={`返照${label}`}
      value={String(Number(selectedTime.split(':')[index]||0))} disabled={!validYear} onChange={value=>changeTimePart(index,Number(value))}
      options={Array.from({length:index===0?24:60},(_,i)=>({value:String(i),label:String(i).padStart(2,'0')}))}/>)}
   </div>
   <ShadcnButton unstyled type="button" aria-label="返照直接输入此刻" disabled={!validZone} onClick={now}>此刻</ShadcnButton>
   <div className="pd-tool-group">
     <span className="pd-label">目标年份</span>
     <ShadcnInput unstyled aria-label="返照目标年份" className="pd-number-input" type="number" min={-999999} max={999999}
       value={year||""} onChange={e=>changeYear(Number(e.target.value))}/>
   </div>
   {type==="lunar"&&<div className="pd-tool-group">
     <span className="pd-label">目标月份</span>
     <XQSelect ariaLabel="月亮返照目标月份" value={String(month)}
       onChange={value=>changeMonth(Number(value))} options={monthOptions}/>
   </div>}
   <div className="pd-tool-group"><span className="pd-label">目标日期</span>
    <ShadcnInput unstyled aria-label="返照目标日期" className="pd-text-input" value={selectedDate} onChange={e=>{setSelectedDate(e.target.value);applyDraft();}} placeholder="YYYY-MM-DD"/>
   </div>
   <div className="pd-tool-group"><span className="pd-label">目标时间</span>
    <ShadcnInput unstyled aria-label="返照目标时间" className="pd-text-input" value={selectedTime} onChange={e=>{setSelectedTime(e.target.value);applyDraft();}} placeholder="HH:MM:SS"/>
   </div>
   </details>
  <div className="horosa-pd-toolbar">
   {type==="solar"&&<div className="pd-tool-group">
     <span className="pd-label">返照流派</span>
     <XQSelect ariaLabel="太阳返照流派" value={variant} onChange={value=>setClassicalChartGlobal('solarReturnVariant',value)}
       options={[{value:"precise",label:"精密太阳返照（默认）"},{value:"hellenistic",label:"希腊式（附近月返照）"}]}/>
   </div>}
   {type==="solar"&&<div className="pd-tool-group">
     <span className="pd-label">落宫投影</span>
     <XQSelect ariaLabel="返照落宫投影" value={latitudeMode} onChange={value=>setClassicalChartGlobal('returnLatitudeMode',value)}
       options={[{value:"ecliptic",label:"黄经落宫（默认）"},{value:"withLatitude",label:"计入黄纬（赤经落宫）"}]}/>
   </div>}
   <div className="pd-tool-group"><span className="pd-label">自定义时区</span>
     <ShadcnInput unstyled aria-label="返照地点时区" className="pd-text-input" type="text"
       value={returnZone} onChange={e=>{setReturnZone(e.target.value);applyDraft();}}
       placeholder="+08:00" style={{width:85}}/>
   </div>
   <label className="pd-checkbox-wrap" style={{marginLeft:8}}>
    <Checkbox aria-label="返照地点不同于本命地"
     checked={useOtherLocation} onCheckedChange={checked =>{hostLocation.current={...hostLocation.current,useOtherLocation:checked};setUseOtherLocation(checked);}}/>
    地点异于本命
   </label>
  </div>
  {useOtherLocation&&<div className="horosa-pd-toolbar" style={{marginBottom:12}}>
   <div className="pd-tool-group">
     <span className="pd-label">返照纬度</span>
     <ShadcnInput unstyled aria-label="返照地点纬度" className="pd-text-input" type="text" value={returnLat}
       onChange={e=>{hostLocation.current={...hostLocation.current,returnLat:e.target.value};setReturnLat(e.target.value);}} placeholder="39.9 或 39n54"/>
   </div>
   <div className="pd-tool-group">
     <span className="pd-label">返照经度</span>
     <ShadcnInput unstyled aria-label="返照地点经度" className="pd-text-input" type="text" value={returnLon}
       onChange={e=>{hostLocation.current={...hostLocation.current,returnLon:e.target.value};setReturnLon(e.target.value);}} placeholder="116.4 或 116e24"/>
   </div>
  </div>}
  </details>
  {!phone&&aspects}
  </section>;
 const stage=<div className="direction-return-result">
  {phone&&<div className="return-workbench-feedback">{feedback}</div>}
  {moment&&wheel&&<>
   {view==="singlechart"&&<div aria-label="真实返照星盘" className="direction-return-wheel">
    <AstroWheel chartData={wheel} settings={chartSettings} onToggleAspectLines={enabled=>updateChartDisplay(DISPLAY_ASPECTS,enabled)} onCycleWheelStyle={writeWheelArt}/>
   </div>}
   {view==="nautalchart"&&<div aria-label="真实原命星盘" className="direction-return-wheel">
    <AstroWheel chartData={shownNatal} settings={chartSettings} onToggleAspectLines={enabled=>updateChartDisplay(DISPLAY_ASPECTS,enabled)} onCycleWheelStyle={writeWheelArt}/>
   </div>}
   {view==="doublechart"&&<div className="direction-return-wheel direction-return-comparison"><AstroReturnComparisonWheel natal={shownNatal} returned={wheel} returnedOuter={predictiveComparisonOuter(moment)} returnInside={returnInside} chartInfo={{params:visible?.params||params,date:moment.date,position:moment.pos}} fillDesktopCanvas {...compareSettings}/></div>}
   {view==="secsinglechart"&&secondWheel&&<div aria-label="第二次月返照真实星盘" className="direction-return-wheel">
    <AstroWheel chartData={secondWheel} settings={chartSettings} onToggleAspectLines={enabled=>updateChartDisplay(DISPLAY_ASPECTS,enabled)} onCycleWheelStyle={writeWheelArt}/>
   </div>}
   {view==="secdoublechart"&&secondWheel&&moment.secLuneReturn&&<div className="direction-return-wheel direction-return-comparison"><AstroReturnComparisonWheel natal={shownNatal} returned={secondWheel} returnedOuter={predictiveComparisonOuter(moment.secLuneReturn)} returnInside={returnInside} chartInfo={{params:visible?.params||params,date:moment.secLuneReturn.date,position:moment.secLuneReturn.pos}} fillDesktopCanvas {...compareSettings}/></div>}
   <p className="direction-return-moment" style={{fontSize:12,margin:'8px 0',color:'var(--text-secondary)'}}>
     <strong>精确返照：</strong>{moment.dirParams?.date||String(moment.date).split(/[ T]/)[0]}{" "}
     {moment.dirParams?.time||String(moment.date).split(/[ T]/)[1]}
     （返照地点时区 UTC{moment.dirParams?.zone||visible?.zone}）
     {moment.pos&&Number.isFinite(moment.pos.lat)&&Number.isFinite(moment.pos.lon)
       ?` · 地点 ${Number(moment.pos.lat).toFixed(4)}°, ${Number(moment.pos.lon).toFixed(4)}°`:""}
     · 返照盘 {Array.isArray(moment.dirChart?.chart?.objects)?moment.dirChart!.chart!.objects.length:0} 项星体
   </p>
   {visible?.variant==="hellenistic"&&type==="solar"&&<p className="direction-return-method-note" style={{fontSize:11,color:'var(--text-tertiary)'}}>希腊式按取精密太阳返照前后最近的本命月亮返照；该时刻的太阳不一定精确落在本命太阳黄经。</p>}
   <ReturnMobilePositions view={view} natal={shownNatal} returned={wheel} second={secondWheel} returnedOuter={predictiveComparisonOuter(moment)} secondOuter={predictiveComparisonOuter(moment.secLuneReturn)} returnInside={returnInside} referenceSquare={square}
    showPlanets={square||chartSettings.showPlanets} showDegrees={square||chartSettings.showDegrees} showSu28Text={!square&&chartSettings.showSu28Text} planets={display.planets} lots={display.lots}/>


  </>}
 </div>;
 const details=moment&&wheel&&<div className="direction-return-details">
   
    <SharedTable density="compact" containerProps={{"className":"desktop-table-container","style":{overflow:"auto",maxHeight:400,marginBottom:14}}} className="horosa-pd-pixel-table" aria-label="原生返照星体黄经表">
     <thead><tr><th>星体</th><th>星座</th><th>返照黄经</th></tr></thead>
     <tbody>{planets.map((p,i)=><tr key={p.id+i} className={i % 2 === 1 ? 'odd-row' : ''}>
      <th>{CN[p.id]||p.id}</th>
      <td>{p.sign||"—"} {Number.isFinite(p.signlon)?Number(p.signlon).toFixed(3)+"°":""}</td>
      <td>{Number(p.lon).toFixed(5)}°</td>
     </tr>)}</tbody>
    </SharedTable>
   
   <section aria-label="返照阿拉伯点计算来源" style={{marginTop:12}}>
    <label className="pd-checkbox-wrap" style={{marginBottom:8,display:'inline-flex'}}>
     <Checkbox aria-label="显示返照阿拉伯点"
      checked={showLots} onCheckedChange={checked =>setShowLots(checked)}/>
      显示阿拉伯点 · 本命 {natalLots.length} · 返照 {returnLots.length}
      {secondWheel?` · 第二次返照 ${secondLots.length}`:""}
    </label>
    {showLots&&(natalLots.length+returnLots.length+secondLots.length===0
     ?<p role="status">原生命盘没有返回可验证的阿拉伯点，不能依据默认公式伪造。</p>
     :
      <SharedTable density="compact" containerProps={{"className":"desktop-table-container","style":{overflow:"auto",maxHeight:390}}} className="horosa-pd-pixel-table" aria-label="返照本命真实阿拉伯点经度表">
       <thead><tr><th>盘面</th><th>阿拉伯点</th><th>黄经</th><th>落宫</th></tr></thead>
       <tbody>{([
        ...natalLots.map(p=>({point:p,scope:"原命盘"})),
        ...returnLots.map(p=>({point:p,scope:"返照盘"})),
        ...secondLots.map(p=>({point:p,scope:"第二返照盘"}))
       ]).map(({point,scope},i)=><tr key={scope+point.id+i} className={i % 2 === 1 ? 'odd-row' : ''}>
        <td>{scope}</td><th>{point.id}</th>
        <td>{point.lon.toFixed(6)}°</td><td>{point.house||"—"}</td>
       </tr>)}</tbody>
      </SharedTable>
     )}
   </section>
   {type==="lunar"&&moment.secLuneReturn&&secondWheel&&<section aria-label="同月第二次月亮返照" style={{marginTop:14}}>
    <h4 style={{fontSize:13,color:'var(--gold-primary)'}}>同月第二次月亮返照 · {moment.secLuneReturn.date}</h4>
    <p style={{fontSize:12,color:'var(--text-secondary)'}}>按月返照逻辑：第一次返照在当月 5 日之前，
     从当月 21 日再次求根；仅当下一次返照仍在同月、且契约层返回自带 dirChart 的 secLuneReturn 时显示。</p>
    <p style={{fontSize:12,color:'var(--text-secondary)'}}>第二次返照盘
     {Array.isArray(moment.secLuneReturn.dirChart?.chart?.objects)?moment.secLuneReturn.dirChart!.chart!.objects!.length:0} 项星体
     · 时区 UTC{moment.secLuneReturn.dirParams?.zone||visible?.zone}</p>
    <p style={{fontSize:12,color:'var(--text-secondary)'}}>第二张原生星盘可通过“显示”选择第二返照盘或第二返照对比盘，双盘内外圈使用同一套设置。</p>
    
     <SharedTable density="compact" containerProps={{"className":"desktop-table-container","style":{overflow:"auto",maxHeight:300}}} className="horosa-pd-pixel-table" aria-label="第二次月返照星体黄经表">
      <thead><tr><th>星体</th><th>星座</th><th>黄经</th></tr></thead>
      <tbody>{bodies(secondWheel).map((p,i)=><tr key={p.id+i} className={i % 2 === 1 ? 'odd-row' : ''}>
       <th>{CN[p.id]||p.id}</th><td>{p.sign||"—"}</td><td>{Number(p.lon).toFixed(5)}°</td>
      </tr>)}</tbody>
     </SharedTable>
    
   </section>}
  </div>;
 return <ResponsiveWorkbench loadingSkeleton={{ layout: "wheel" }} initialLoading={updating&&!visible} loadingLabel={`${name}盘`} title={name} detailsLabel="相位" workspaceLabel={type==="solar"?"真实太阳返照盘":"真实月亮返照盘"}
  className="technique-sub-panel direction-return direction-solar-lunar" overlayClassName="return-workbench-overlay"
  preserveStage settings={controls} stage={stage} details={phone?<>{aspects}{details}</>:details}/>;
}
