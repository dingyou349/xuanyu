import { Table as SharedTable } from "@/components/ui/table";
import { TechniqueSkeleton } from "../components/workbench/TechniqueSkeleton";
import { Checkbox } from "@/components/ui/checkbox";
import { Input as ShadcnInput } from "@/components/ui/input";
import { Button as ShadcnButton } from "@/components/ui/button";
import {sourceSignature} from '../ai/sourceIdentity';
import React,{useEffect,useMemo,useRef,useState} from 'react';
import {buildVerifiedAstroRadix,chartZoneCurrentCivil} from '../renderers/astroOriginalRadixParams';
import {shiftAstroCivilTime,type AstroCivilStep} from '../renderers/astroSettings/astroCivilStep';
import {AstroReturnComparisonWheel} from './AstroReturnComparisonWheel';
import {AstroPrimaryObjectSelector} from './AstroPrimaryObjectSelector';
import {AstroPredictiveDateControls} from './AstroPredictiveDateControls';
import {XQSelect} from '../components/xq-ui';
import {ReturnMobilePositions} from './ReturnMobilePositions';
import {ResponsiveWorkbench} from '../components/workbench/ResponsiveWorkbench';
import {invokeAstroPredictiveNative} from './astroPredictiveNativeRpc';
import {loadDirectionCalculation} from './directionCalculationCache';
import {readOriginalPdSettings,normalizeOriginalPdSettings} from './pdOriginalSettings';
import {SUPPORTED_PD_FRAMES,PD_FRAME_LABELS,SUPPORTED_PD_TIME_KEYS,PD_TIME_KEY_LABELS,PD_SYNC_REV,pdSolarArcRegressiveApplies} from '../ai/original/astro/primaryDirectionSync';
import {savePrimaryDirChartSnapshotFor} from '../ai/original/astro/primaryDirChartPersist';
import {invalidateTechniqueSnapshot} from '../ai/techniqueSnapshots';
import {fetchPrimaryDirections} from './primaryDirectionEngine';
import {readPdSessionApplied,writePdSession} from './pdSettingsSession';
import {effectivePdAspectSide} from './pdAspectSide';
import {pdPointOptionParams,supportsPdPointOptions} from './pdPointOptions';
import {effectivePdTradConverse} from './pdTradConverse';
import {effectivePdAspectLatitude} from './pdAspectLatitude';
import {parseProjectionChoice,projectionChoices,projectionChoiceLabel,projectionChoiceValue,type PdGeometry} from './pdProjectionChoices';
import {readChartDisplay,updateChartDisplay,useChartDisplayMask} from '../renderers/astroSettings/chartDisplayStore';
import {astroYear,displayYear,civilLastDayOfMonth,civilInputMomentWallMs,formatCivilDate,parseCivilInputDate} from '../platform/calendar/civilCalendar';
// Existing source tables are JavaScript ports without TypeScript declarations.
// @ts-expect-error source JS module
import * as AstroConst from '../renderers/astroClassical/astroConst';
// @ts-expect-error source JS module
import {termsTableForVariant} from '../renderers/astroClassical/hellenisticData';
import {parsePdCustomTerms,readSavedPdCustomTerms} from './pdOriginalCustomTerms';
import './pdchart-v3132.css';
type Result={arc:number;date:string;pos?:{lat:number;lon:number};params?:Record<string,any>;chart:{objects:any[];houses:any[];isDiurnal?:boolean};lots?:any[]};
type Props={chart?:any;chartParams?:any};
function readDisplaySelection(key:string,fallback:string[]):string[]{
 try{const raw=localStorage.getItem(key);
  if(raw!==null){const parsed=JSON.parse(raw);if(Array.isArray(parsed)&&parsed.every(x=>typeof x==='string'))return parsed;}
 }catch{}
 return [...fallback];
}
function selectionKey(method:string,projection:string,frame:string,key:string,custom:number|null,yearDays:number,regressive:boolean,geometry:string){
 return JSON.stringify([method,projection,frame,key,key==='User'?(custom??1):null,yearDays,regressive,geometry]);
}
function hasAppliedMetadata(chart:any){
 const p=chart?.params||chart?.result?.params||{};
 return !!p.pdMethod&&!!p.pdTimeKey&&p.pdtype!=null&&p.pdSyncRev===PD_SYNC_REV;
}
function degreeText(value:number){
 const negative=value<0?'-':'',absolute=Math.abs(value),degrees=Math.floor(absolute+1e-12),minutes=Math.round((absolute-degrees)*60);
 return minutes>=60?`${negative}${degrees+1}度0分`:`${negative}${degrees}度${minutes}分`;
}
function civilInstant(date:string,time:string,zone:string){
 const match=/^([+-])(\d{2}):?(\d{2})$/.exec(zone.trim());
 if(!match)return NaN;
 const offset=(Number(match[2])*60+Number(match[3]))*(match[1]==='-'?-1:1);
 return civilInputMomentWallMs(`${date} ${time}`)-offset*60000;
}
function formatCustomRate(value:number){
 const text=String(value),fraction=text.split('.')[1]||'';
 return fraction.length<2?value.toFixed(2):text;
}
function tableSettingsSignature(s:any){
 const {pdPreset:_,pdPointOptions,...rest}=s;
 return JSON.stringify({...rest,
  pdTimeKeyCustom:s.pdTimeKey==='User'?s.pdTimeKeyCustom:null,
  pdAspectSide:effectivePdAspectSide(s.pdAspectSide,s.pdtype,s.pdFramework,s.pdProjection,s.pdFrame),
  pdTradConverse:effectivePdTradConverse(s.pdTradConverse,s.pdtype,s.pdFramework,s.pdProjection,s.pdFrame),
  pdPromAspectLat:effectivePdAspectLatitude(s.pdPromAspectLat,s.pdtype,s.pdFramework,s.pdProjection),
  pdPointOptions:pdPointOptionParams(pdPointOptions,supportsPdPointOptions(s.pdtype,s.pdFramework,s.pdProjection,s.pdFrame)),
  pdRaptParallel:s.pdtype===1&&s.pdRaptParallel,
 });
}
function cachedSettingsMatch(chart:any,chartParams:any,saved:any){
 const root=chart?.result||chart||{},p=root.params||chart?.params||{};
 if(!hasAppliedMetadata(chart))return '';
 if(p.pdMethod!==saved.pdMethod||p.pdTimeKey!==saved.pdTimeKey||
  (p.pdProjection||'ptolemy')!==saved.pdProjection||(p.pdFrame||'alcabitius')!==saved.pdFrame)return '';
 if(saved.pdTimeKey==='User'&&normalizeOriginalPdSettings(p).pdTimeKeyCustom!==saved.pdTimeKeyCustom)return '';
 if((Number(p.pdYearDays)===1?1:0)!==saved.pdYearDays)return '';
 if((p.pdGeometry==='classic'?'classic':'improved')!==saved.pdGeometry)return '';
 if((p.pdSolarArcRegressive===true||p.pdSolarArcRegressive===1||p.pdSolarArcRegressive==='1'||p.pdSolarArcRegressive==='true')!==saved.pdSolarArcRegressive)return '';
 if(tableSettingsSignature(readOriginalPdSettings(chart,chartParams,false))!==tableSettingsSignature(saved))return '';
 return selectionKey(saved.pdMethod,saved.pdProjection,saved.pdFrame,saved.pdTimeKey,saved.pdTimeKeyCustom,saved.pdYearDays,saved.pdSolarArcRegressive,saved.pdGeometry);
}
function initiallyApplied(chart:any,chartParams:any,saved:any){
 const root=chart?.result||chart||{},rows=root.predictives?.primaryDirection;
 return Array.isArray(rows)&&rows.length?cachedSettingsMatch(chart,chartParams,saved):'';
}
function sessionApplied(params:any,saved:any){
 const result=readPdSessionApplied(params);
 if(!result?.rowsCount||tableSettingsSignature(normalizeOriginalPdSettings(result.options))!==tableSettingsSignature(saved))return '';
 return selectionKey(saved.pdMethod,saved.pdProjection,saved.pdFrame,saved.pdTimeKey,saved.pdTimeKeyCustom,saved.pdYearDays,saved.pdSolarArcRegressive,saved.pdGeometry);
}
function firstDate(rows:Array<{promittorId:string;significatorId:string;date:string}>,params:any,saved:any){
 const allowed=new Set(['Sun','Moon','Mercury','Venus','Mars','Jupiter','Saturn','Uranus','Neptune','Pluto','North Node','Pars Fortuna','Asc','MC']);
 const core=saved.pdMethod==='core_alchabitius';
 const base=(s:string)=>{const p=s.split('_');return p.length>=3?p.slice(1,-1).join('_'):p.length===2?p[1]:s;};
 return rows.find(r=>{const ids=[r.promittorId,r.significatorId];
  if((params.showPdBounds===0||params.showPdBounds===false)&&ids.some(s=>s.startsWith('T_')))return false;
  return !core||ids.every(s=>!/^([TAC])_/.test(s)&&allowed.has(base(s)));
 })?.date;
}
function initialTime(chart:any,chartParams:any,params:any,saved:any){
 const rows=chart?.predictives?.primaryDirection||chart?.result?.predictives?.primaryDirection||[];
 const match=initiallyApplied(chart,chartParams,saved)&&firstDate(rows.map((r:any)=>({promittorId:String(r?.[1]||''),significatorId:String(r?.[2]||''),date:String(r?.[4]||'')})),params,saved);
 if(match&&/^-?\d{4,6}[-/]\d\d[-/]\d\d(?:\s+\d\d:\d\d(?::\d\d)?)?$/.test(match)){const [date,time='00:00:00']=match.split(/\s+/);return {date:date.replace(/\//g,'-'),time:time.length===5?time+':00':time};}
 try{return shiftAstroCivilTime(String(params.date),String(params.time),'1d',1);}catch{return {date:'',time:'00:00:00'};}
}
function DateChart({chart,chartParams}:Props){
 const verified=useMemo(()=>buildVerifiedAstroRadix(chart,chartParams),[chart,chartParams]);
 const params=verified.params;
 const saved=useMemo(()=>readOriginalPdSettings(chart,chartParams),[chart,chartParams]);
 const [current,setCurrent]=useState(()=>initialTime(chart,chartParams,params,saved));
 const [visiblePlanets,setVisiblePlanets]=useState(()=>readDisplaySelection('horosa.astro.visibleStars',AstroConst.DEFAULT_OBJECTS));
 const [visibleLots,setVisibleLots]=useState(()=>readDisplaySelection('horosa.astro.visibleLots',AstroConst.DEFAULT_LOTS));
 const displayMask=useChartDisplayMask();
 const display=useMemo(()=>readChartDisplay(),[displayMask]);
 useEffect(()=>{
  const update=()=>{setVisiblePlanets(readDisplaySelection('horosa.astro.visibleStars',AstroConst.DEFAULT_OBJECTS));setVisibleLots(readDisplaySelection('horosa.astro.visibleLots',AstroConst.DEFAULT_LOTS));};
  window.addEventListener('storage',update);window.addEventListener('horosa:astro-visible-stars-changed',update);
  return()=>{window.removeEventListener('storage',update);window.removeEventListener('horosa:astro-visible-stars-changed',update);};
 },[]);
 const toggleDisplay=(flag:number)=>{
  updateChartDisplay(flag,!display.includes(flag));
 };
 const changeSelection=(key:string,ids:string[],setter:(ids:string[])=>void)=>{
  setter(ids);try{localStorage.setItem(key,JSON.stringify(ids));window.dispatchEvent(new Event('horosa:astro-visible-stars-changed'));}catch{}
 };
 const timeTouched=useRef(false);
 const [zone,setZone]=useState('+00:00');
 const [step,setStep]=useState<AstroCivilStep>('4m');
 const [projection,setProjection]=useState<string>(saved.pdProjection);
 const [frame,setFrame]=useState<string>(saved.pdFrame);
 const [geometry,setGeometry]=useState<PdGeometry>(saved.pdGeometry);
 const [timeKey,setTimeKey]=useState(saved.pdTimeKey);
 const [customInput,setCustomInput]=useState(()=>formatCustomRate(saved.pdTimeKeyCustom??1));
 const custom=customInput.trim()===''?NaN:Number(customInput);
 const finishCustom=()=>setCustomInput(value=>{
  const n=value.trim()===''?1:Number(value);
  return formatCustomRate(Number.isFinite(n)?Math.max(0.001,Math.min(30,n)):1);
 });
 const [direction,setDirection]=useState('direct');
 const [result,setResult]=useState<Result|null>(null);
 const [resultKey,setResultKey]=useState('');
 const [timeConfirmation,setTimeConfirmation]=useState(0);
 const lastTimeConfirmation=useRef(timeConfirmation);
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 const [tableBusy,setTableBusy]=useState(false),[tableError,setTableError]=useState('');
 const mounted=useRef(true);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false};},[]);
 const [applied,setApplied]=useState(()=>readPdSessionApplied(params)?sessionApplied(params,saved):initiallyApplied(chart,chartParams,saved));
 const [appliedSettings,setAppliedSettings]=useState(()=>{
  const result=readPdSessionApplied(params),settings=result?normalizeOriginalPdSettings(result.options):readOriginalPdSettings(chart,chartParams,false);
  return {projection:settings.pdProjection,geometry:settings.pdGeometry,frame:settings.pdFrame,timeKey:settings.pdTimeKey};
 });
 const [completeMetadata,setCompleteMetadata]=useState(()=>hasAppliedMetadata(chart)||!!readPdSessionApplied(params));
 const pair={pdProjection:projection,pdFrame:frame};
 const effectiveMethod=saved.pdMethod;
 const projectionContext={pdtype:saved.pdtype,pdFrame:frame,pdParallel:saved.pdParallel};
 const projectionLabel=projectionChoiceLabel(projection,geometry,projectionContext);
 const timeKeyLabel=(PD_TIME_KEY_LABELS as Record<string,string>)[timeKey]||timeKey;
 const tableOptions=(projection:string,frame:string)=>({
  pdAspectSide:effectivePdAspectSide(saved.pdAspectSide,saved.pdtype,saved.pdFramework,projection,frame),
  pdTradConverse:effectivePdTradConverse(saved.pdTradConverse,saved.pdtype,saved.pdFramework,projection,frame),
  pdPromAspectLat:effectivePdAspectLatitude(saved.pdPromAspectLat,saved.pdtype,saved.pdFramework,projection),
  ...pdPointOptionParams(saved.pdPointOptions,supportsPdPointOptions(saved.pdtype,saved.pdFramework,projection,frame)),
 });
 // Projection and the custom rate are sent with the next actual chart request,
 // but editing either alone does not trigger that request in the reference.
 const requestKey=JSON.stringify({datetime:current.date+' '+current.time,dirZone:zone,direction,pdMethod:effectiveMethod,pdFrame:frame,pdTimeKey:timeKey,pdYearDays:saved.pdYearDays,pdSolarArcRegressive:saved.pdSolarArcRegressive?1:0,pdtype:0});
 const selectedKey=selectionKey(effectiveMethod,pair.pdProjection,pair.pdFrame,timeKey,custom,saved.pdYearDays,saved.pdSolarArcRegressive,geometry);
 const visibleResult=resultKey===requestKey?result:null;
 const validCivil=useMemo(()=>{try{shiftAstroCivilTime(current.date,current.time,'1m',1);return true;}catch{return false;}},[current]);
 const termsTable=useMemo(()=>{
  // The reference resolves this from the returned directed chart, not natal settings.
  const resultParams=visibleResult?.params||{},variant=Number(resultParams.termsVariant)||0;
  if(variant===4){
   try{const custom=parsePdCustomTerms(readSavedPdCustomTerms({params:resultParams}));
    const rows=(visibleResult?.chart.isDiurnal?custom.day:(custom.night||custom.day)) as any[];
    return Object.fromEntries(AstroConst.LIST_SIGNS.map((sign:string,index:number)=>{
     let start=0;return [sign,rows[index].map(([name,width]:[string,number])=>{
      const end=start+Number(width),owner=name.charAt(0).toUpperCase()+name.slice(1).toLowerCase(),entry=[owner,start,end];start=end;return entry;
     })];
    }));
   }catch{/* same Egyptian fallback as the reference */}
  }
  return termsTableForVariant(variant,!!visibleResult?.chart.isDiurnal,AstroConst.TERMS_TABLES_BY_VARIANT,AstroConst.EGYPTIAN_TERMS,resultParams);
 },[visibleResult]);
 const term=useMemo(()=>{
  const asc=visibleResult?.chart.objects.find(p=>p.id==='Asc');
  if(!asc||!Number.isFinite(asc.lon))return null;
  const signs=['Aries','Taurus','Gemini','Cancer','Leo','Virgo','Libra','Scorpio','Sagittarius','Capricorn','Aquarius','Pisces'];
  const signIndex=Math.floor(((asc.lon%360)+360)%360/30),degree=((asc.lon%30)+30)%30;
  const terms=termsTable?.[signs[signIndex]];
  const entry=terms?.find((t:any[])=>t[1]<=degree&&degree<t[2]);
  if(!entry)return null;
  const names:Record<string,string>={Sun:'太阳',Moon:'月亮',Mercury:'水星',Venus:'金星',Mars:'火星',Jupiter:'木星',Saturn:'土星',sun:'太阳',moon:'月亮',mercury:'水星',venus:'金星',mars:'火星',jupiter:'木星',saturn:'土星'};
  const cn=['白羊','金牛','双子','巨蟹','狮子','处女','天秤','天蝎','射手','摩羯','水瓶','双鱼'];
  return {start:signIndex*30+Number(entry[1]),end:signIndex*30+Number(entry[2]),degree:((asc.lon%360)+360)%360,ownerId:entry[0],owner:names[entry[0]]||entry[0],sign:cn[signIndex],from:entry[1],to:entry[2]};
 },[visibleResult,termsTable]);
 // The source chart normally carries the already calculated primary rows.
 // If this workspace has only the natal chart, retrieve those rows to choose
 // the same first displayed event; a manual time edit always wins the race.
 useEffect(()=>{
  const raw=chart?.predictives?.primaryDirection||chart?.result?.predictives?.primaryDirection;
  const revision=(chart?.params||chart?.result?.params||{}).pdSyncRev;
  // An unversioned empty natal placeholder has no cached event to reuse.
  // A versioned empty result is reusable only for the same current settings.
  if(!verified.hasBirth||Array.isArray(raw)&&
   (!raw.length&&!revision||cachedSettingsMatch(chart,chartParams,saved)))return;
  let cancelled=false;
  const query={...params,...saved,...tableOptions(saved.pdProjection,saved.pdFrame),date:params.date,time:params.time,zone:params.zone,lat:params.lat,lon:params.lon,pdSolarArcRegressive:saved.pdSolarArcRegressive?1:0,pdDirect:saved.pdDirect?1:0,pdConverse:saved.pdConverse?1:0,
   pdAntiscia:saved.pdAntiscia?1:0,pdTerms:saved.pdTerms?1:0,pdParallel:saved.pdParallel?1:0,pdRaptParallel:saved.pdRaptParallel?1:0};
  if((saved.pdTerms||saved.pdFramework==='bounds'||saved.pdtype===2||saved.pdtype===3)&&saved.termsVariant===4){
   try{const customTerms=parsePdCustomTerms(readSavedPdCustomTerms(chart,chartParams));Object.assign(query,{customTermsDay:customTerms.day,customTermsNight:customTerms.night});}catch{}
  }
  loadDirectionCalculation(chart?.calculationId,'predictive:primary_direction',query,
   ()=>fetchPrimaryDirections(query),{cacheable:value=>!value.error&&Array.isArray(value.rows)}).then(({rows})=>{
   if(cancelled||timeTouched.current)return;
   const first=firstDate(rows,params,saved);
   if(first){const [date,time='00:00:00']=first.trim().split(/\s+/);setCurrent({date:date.replace(/\//g,'-'),time:time.length===5?time+':00':time});}
  }).catch(()=>{});
  return()=>{cancelled=true};
 },[chart,chartParams,params,saved,verified.hasBirth]);
 useEffect(()=>{
  let cancelled=false;setResult(null);setError('');
  const bypass=timeConfirmation!==lastTimeConfirmation.current;
  lastTimeConfirmation.current=timeConfirmation;
  if(!verified.hasBirth||!validCivil||!zone||timeKey==='User'&&(!Number.isFinite(custom)||custom<0.001||custom>30)){setBusy(false);return()=>{cancelled=true};}
  setBusy(true);
  const request={method:'primary_directed_chart',params:{...params,...JSON.parse(requestKey),pdProjection:projection,pdGeometry:geometry,...(timeKey==='User'?{pdTimeKeyCustom:custom}:{})}};
  loadDirectionCalculation(chart?.calculationId,'predictive:primary_directed_chart',request,
   ()=>invokeAstroPredictiveNative<Result>('astro_predictive_native',request),{bypass,cacheable:data=>
    Array.isArray(data?.chart?.objects)&&data.chart.objects.length>0&&Array.isArray(data.chart.houses)&&data.chart.houses.length===12&&data.arc!=null&&Number.isFinite(Number(data.arc))&&!!String(data.date||'').trim()})
   .then(data=>{if(!data?.chart||!Array.isArray(data.chart.objects)||!Array.isArray(data.chart.houses)||data.chart.houses.length!==12||data.arc==null||!Number.isFinite(Number(data.arc))||!String(data.date||'').trim())throw Error('主限法盘未返回完整星体和宫位');if(!cancelled){setResultKey(requestKey);setResult(data);}})
   .catch(e=>{if(!cancelled)setError(String(e instanceof Error?e.message:e));}).finally(()=>{if(!cancelled)setBusy(false)});
  return()=>{cancelled=true};
 },[params,verified.hasBirth,requestKey,validCivil,timeConfirmation,chart?.calculationId]);
 useEffect(()=>{
  if(!visibleResult){invalidateTechniqueSnapshot('primarydirchart',sourceSignature(chart));return;}
  const save=()=>savePrimaryDirChartSnapshotFor({chart,chartParams:params,pdOptions:{...JSON.parse(requestKey),pdProjection:projection,pdGeometry:geometry,pdtype:saved.pdtype,pdParallel:saved.pdParallel},arc:visibleResult.arc,dateText:current.date+' '+current.time,dirChart:{chart:visibleResult.chart,lots:visibleResult.lots}});
  save();
  const refresh=(event:Event)=>{const detail=(event as CustomEvent).detail;if(detail?.module==='primarydirchart'){const record=save();if(record)detail.snapshotText=record.content;}};
  window.addEventListener('horosa:refresh-module-snapshot',refresh);
  return()=>window.removeEventListener('horosa:refresh-module-snapshot',refresh);
 },[visibleResult,chart,params,requestKey,projection,geometry,current.date,current.time,saved.pdtype,saved.pdParallel]);
 const calculate=async()=>{
  setTableBusy(true);setTableError('');
  const query={...params,...saved,...pair,...tableOptions(pair.pdProjection,pair.pdFrame),date:params.date,time:params.time,zone:params.zone,lat:params.lat,lon:params.lon,pdMethod:effectiveMethod,pdGeometry:geometry,pdTimeKey:timeKey,pdTimeKeyCustom:custom,
   pdSolarArcRegressive:saved.pdSolarArcRegressive?1:0,
   pdDirect:saved.pdDirect?1:0,pdConverse:saved.pdConverse?1:0,pdAntiscia:saved.pdAntiscia?1:0,
   pdTerms:saved.pdTerms?1:0,pdParallel:saved.pdParallel?1:0,pdRaptParallel:saved.pdRaptParallel?1:0};
  try{if((saved.pdTerms||saved.pdFramework==='bounds'||saved.pdtype===2||saved.pdtype===3)&&saved.termsVariant===4){
    const customTerms=parsePdCustomTerms(readSavedPdCustomTerms(chart,chartParams));Object.assign(query,{customTermsDay:customTerms.day,customTermsNight:customTerms.night});
   }
   const response=await loadDirectionCalculation(chart?.calculationId,'predictive:primary_direction',query,
    ()=>fetchPrimaryDirections(query),{bypass:true,cacheable:value=>!value.error&&Array.isArray(value.rows)});if(response.error)throw Error(response.error);
   if(mounted.current){writePdSession(params,{...query,pdAspectSide:saved.pdAspectSide,pdTradConverse:saved.pdTradConverse,pdPromAspectLat:saved.pdPromAspectLat,...saved.pdPointOptions},response.rows.length);setCompleteMetadata(true);setApplied(response.rows.length?selectedKey:'');setAppliedSettings({projection,geometry,frame,timeKey});}
  }catch(e){if(mounted.current)setTableError(String(e instanceof Error?e.message:e));}finally{if(mounted.current)setTableBusy(false);}
 };
 const move=(direction:1|-1)=>{try{
  let next=shiftAstroCivilTime(current.date,current.time,step,direction);
  const input=parseCivilInputDate(current.date);
  // The reference's month/year step rolls an overflowing day to the first
  // of the following month; changing the month selector itself clamps.
  if(input&&(step==='1mo'||step==='1y')){
   const total=astroYear(input.year)*12+input.month-1+(step==='1mo'?direction:direction*12);
   const year=displayYear(Math.floor(total/12)),month=((total%12)+12)%12+1;
   if(input.day>civilLastDayOfMonth(year,month)){
    const following=total+1,y=displayYear(Math.floor(following/12)),m=((following%12)+12)%12+1;
    next={...next,date:formatCivilDate(astroYear(y),m,1)};
   }else if(step==='1y'&&year===1582&&month===10&&input.day>=5&&input.day<=14){
    // DateTime.addYear resolves the missing October dates after the reform,
    // including when stepping backward into 1582.
    next={...next,date:formatCivilDate(astroYear(year),month,input.day+10)};
   }
  }
  const target=civilInstant(next.date,next.time,zone),birth=civilInstant(String(params.date),String(params.time),String(params.zone));
  if(direction<0&&Number.isFinite(target)&&Number.isFinite(birth)&&target<birth)return;
  timeTouched.current=true;setCurrent(next);
 }catch(e){setError(String(e instanceof Error?e.message:e));}};
 const now=()=>{timeTouched.current=true;try{setCurrent(chartZoneCurrentCivil(new Date(),zone));}catch(e){setError(String(e instanceof Error?e.message:e));}};
 const positions=visibleResult&&<ReturnMobilePositions view="doublechart" natal={chart} returned={{chart:visibleResult.chart,lots:visibleResult.lots}} second={null} returnInside={false} returnLabelOverride="主限法盘" showPlanets={display.includes(AstroConst.CHART_PLANETS)} showDegrees={display.includes(AstroConst.CHART_TXTPLANET)&&!display.includes(AstroConst.CHART_GLYPH_ONLY)} planets={visiblePlanets} lots={visibleLots}/>;
 const wheel=(showPositions:boolean)=><div className="pdchart-wheel">
    {!verified.hasBirth&&<p role="status">{verified.reason}</p>}{busy&&!visibleResult&&<TechniqueSkeleton layout="wheel" scope="stage" label="主限法盘" action="计算" />}{error&&<p role="alert">{error}</p>}
    {verified.hasBirth&&!validCivil&&<p role="status">请输入有效日期和时间。</p>}
    {timeKey==='User'&&(!Number.isFinite(custom)||custom<0.001||custom>30)&&<p role="status">自定义每年度数需在 0.001 至 30 之间。</p>}
    {visibleResult&&<AstroReturnComparisonWheel natal={chart} returned={{chart:visibleResult.chart,lots:visibleResult.lots}} returnInside={false} title="主限法双盘" insideLabel="主限" outsideLabel="本命" termHighlight={display.includes(AstroConst.CHART_TERM)?term||undefined:undefined} showDerivedPoints visibleObjects={[...visiblePlanets,...visibleLots]} showPointDegrees={display.includes(AstroConst.CHART_TXTPLANET)&&!display.includes(AstroConst.CHART_GLYPH_ONLY)} referenceGlyphs referenceLayout fillDesktopCanvas chartFlags={display} chartInfo={{params,date:visibleResult.date,position:visibleResult.pos}} showNatalAspects showAspectLines={display.includes(AstroConst.CHART_ASP_LINES)} includeOuterAspects={display.includes(AstroConst.CHART_THREEPLANETASP)} includeLots/>}
     {showPositions&&positions}
   </div>;
 const settings=<div data-workbench-settings="" className="pdchart-side-head">
     <header className="pdchart-heading"><div><h2>主限法盘</h2><p>主限法年龄：{visibleResult?degreeText(visibleResult.arc):'—'}</p></div>
      <details><summary>口径说明</summary><p>主限弧由所选时间与度数换算确定；弧算法用于主限法表。</p></details>
     </header>
     <h3>时间选择</h3><div className="pdchart-time-label">当地时间（{zone}）</div>
    <AstroPredictiveDateControls compact name="主限盘" date={current.date} time={current.time} zone={zone} step={step}
     onMoment={next=>{timeTouched.current=true;setCurrent({date:next.date,time:next.time});setZone(next.zone);setTimeConfirmation(n=>n+1);}}
     onDate={date=>{timeTouched.current=true;setCurrent(value=>({...value,date}));}} onTime={time=>{timeTouched.current=true;setCurrent(value=>({...value,time}));}}
     onZone={value=>{timeTouched.current=true;setZone(value);}} onStep={setStep} onMove={move} onNow={now}
     onUserEdit={()=>{timeTouched.current=true;}} onConfirm={()=>{timeTouched.current=true;setTimeConfirmation(n=>n+1);}}/>
    <h3>主限法设置</h3><div className="pdchart-settings">
    <div className="pdchart-setting"><span>弧算法</span><XQSelect ariaLabel="主限盘弧算法" selectClassName="pdchart-select" value={projectionChoiceValue(projection,geometry,projectionContext)} onChange={value=>{const choice=parseProjectionChoice(value);setProjection(choice.projection);setGeometry(choice.geometry);}} options={projectionChoices(projectionContext)}/>{projectionLabel.length>14&&<span className="pdchart-choice-description" aria-hidden="true">{projectionLabel}</span>}</div>
    <div className="pdchart-setting"><span>盘面宫制</span><XQSelect ariaLabel="主限盘宫制" selectClassName="pdchart-select" value={frame} onChange={setFrame} options={SUPPORTED_PD_FRAMES.map((value:string)=>({value,label:(PD_FRAME_LABELS as Record<string,string>)[value]||value}))}/></div>
    <div className="pdchart-setting"><span>度数换算</span><XQSelect ariaLabel="度数换算" selectClassName="pdchart-select" value={timeKey} onChange={setTimeKey} options={SUPPORTED_PD_TIME_KEYS.map((value:string)=>({value,label:(PD_TIME_KEY_LABELS as Record<string,string>)[value]||value}))}/>{timeKeyLabel.length>14&&<span className="pdchart-choice-description" aria-hidden="true">{timeKeyLabel}</span>}</div>
    {timeKey==='User'&&<label>每年度数 <ShadcnInput unstyled aria-label="自定义每年度数" type="number" min="0.001" max="30" step="0.01" value={customInput} onChange={e=>setCustomInput(e.target.value)} onBlur={finishCustom} onKeyDown={e=>{if(e.key==='Enter')finishCustom();}}/></label>}
    <div className="pdchart-setting"><span>向运方向</span><XQSelect ariaLabel="向运方向" selectClassName="pdchart-select" value={direction} onChange={setDirection} options={[{value:'direct',label:'顺向 Direct（随时间正推）',shortLabel:'顺向 Direct'},{value:'converse',label:'逆向 Converse（反推）',shortLabel:'逆向 Converse'}]}/><span className="pdchart-choice-description" aria-hidden="true">{direction==='converse'?'逆向 Converse（反推）':'顺向 Direct（随时间正推）'}</span></div>
    </div><div className="pdchart-calculate"><ShadcnButton unstyled type="button" disabled={tableBusy||selectedKey===applied||!verified.hasBirth||timeKey==='User'&&(!Number.isFinite(custom)||custom<0.001||custom>30)} onClick={calculate}>{tableBusy?'计算中…':selectedKey===applied?'已同步':completeMetadata?'重新计算':'计算'}</ShadcnButton></div>
    {tableError&&<p role="alert">{tableError}</p>}
    </div>;
 const details=<div className="pdchart-side-body">
     <section className="pdchart-card"><h3>当前状态</h3><div className="pdchart-card-scroll">
    <SharedTable density="compact" containerProps={{style:{overflow:"visible"}}} aria-label="主限法盘当前状态"><colgroup><col className="pdchart-status-label"/><col/></colgroup>
     <thead><tr><th scope="col">项目</th><th scope="col">当前值</th></tr></thead><tbody>
     <tr><th scope="row">弧算法</th><td>{projectionLabel}</td></tr>
     <tr><th scope="row">盘面宫制</th><td>{(PD_FRAME_LABELS as Record<string,string>)[frame]||frame}</td></tr>
     <tr><th scope="row">盘面度数换算</th><td>{timeKeyLabel}</td></tr>
     <tr><th scope="row">日期年长</th><td>{saved.pdYearDays===1?'365 / 366':'实际天数'}（随主限法表「扩展」）</td></tr>
     <tr><th scope="row">向运方向</th><td>{direction==='converse'?'逆向 Converse':'顺向 Direct'}</td></tr>
     {selectedKey!==applied&&<tr><th scope="row">主限法表格已应用</th><td>{projectionChoiceLabel(appliedSettings.projection,appliedSettings.geometry,{...projectionContext,pdFrame:appliedSettings.frame})} · {(PD_FRAME_LABELS as Record<string,string>)[appliedSettings.frame]||appliedSettings.frame} / {(PD_TIME_KEY_LABELS as Record<string,string>)[appliedSettings.timeKey]||appliedSettings.timeKey}</td></tr>}
     {pdSolarArcRegressiveApplies(timeKey)&&<tr><th scope="row">逆向弧用出生前太阳</th><td>{saved.pdSolarArcRegressive?'开':'关'}（随主限法表「扩展」）</td></tr>}
     <tr><th scope="row">主限法年龄</th><td>{visibleResult?degreeText(visibleResult.arc):'—'}</td></tr>
     <tr><th scope="row">外圈时间</th><td>{current.date&&current.time?`${current.date} ${current.time}`:'无'}</td></tr>
     {term&&<tr><th scope="row">当前上升所在界</th><td>{term.owner}界（{term.sign} {degreeText(term.from)} - {degreeText(term.to)}）</td></tr>}
    </tbody></SharedTable><AstroPrimaryObjectSelector planets={visiblePlanets} lots={visibleLots} onPlanets={ids=>changeSelection('horosa.astro.visibleStars',ids,setVisiblePlanets)} onLots={ids=>changeSelection('horosa.astro.visibleLots',ids,setVisibleLots)}/><details><summary>盘面显示</summary>{[[AstroConst.CHART_TXTPLANET,'行星度数'],[AstroConst.CHART_GLYPH_ONLY,'符号盘(隐度数)'],[AstroConst.CHART_ASP_LINES,'相位线'],[AstroConst.CHART_THREEPLANETASP,'三王星间相位线']].map(([flag,label])=><label key={flag as number} style={{display:'block',margin:'6px 0'}}><Checkbox checked={display.includes(flag as number)} onCheckedChange={()=>toggleDisplay(flag as number)}/> {label}</label>)}</details></div></section>
     <section className="pdchart-card" aria-label="说明"><div className="pdchart-card-scroll"><h3>说明</h3><p>左侧双盘内圈为本命盘，外圈为按当前主限法设置和所选时间推导出的主限法盘位置。</p><p>外圈位置：先按右侧时间与度数换算求出主限弧，再把全天各星曜与虚点在赤经上一起推进这个弧（赤纬不变），换回黄道后与本命盘套盘显示；外圈宫头按所选盘面宫制排。弧算法不影响外圈，只决定主限法表里的弧与应期。</p><p>{selectedKey===applied?'当前页面已与“主限法”同步，切换时间后会继续按当前设置推演任意时刻的外圈位置。':'左侧主限法盘会立即按右侧所选宫制、度数换算与时间重绘；点击“计算/重新计算”后，主限法表格也会同步到同一套设置（含弧算法）。'}</p>
    <details className="pdchart-precise-input" onFocusCapture={()=>{timeTouched.current=true;}} onPointerDownCapture={()=>{timeTouched.current=true;}}><summary>直接输入时间与时区</summary>
     <label>日期 <ShadcnInput unstyled aria-label="主限盘日期" type="text" value={current.date} onChange={e=>{timeTouched.current=true;setCurrent({...current,date:e.target.value})}}/></label>
     <label>时间 <ShadcnInput unstyled aria-label="主限盘时间" type="text" value={current.time} onChange={e=>{timeTouched.current=true;setCurrent({...current,time:e.target.value})}}/></label>
     <label>时区 <ShadcnInput unstyled aria-label="主限盘时区" value={zone} onChange={e=>{timeTouched.current=true;setZone(e.target.value)}}/></label>
    </details>
    </div></section>
    </div>;
 return <ResponsiveWorkbench loadingSkeleton={{ layout: "wheel" }} initialLoading={verified.hasBirth&&validCivil&&!!zone&&!visibleResult&&!error&&(timeKey!=='User'||Number.isFinite(custom)&&custom>=0.001&&custom<=30)} desktopColumns="chart-side" title="主限法盘" workspaceLabel="主限法盘"
  className="technique-sub-panel direction-pdchart" overlayClassName="pdchart-mobile-overlay"
  stage={<>{wheel(false)}<p className="pdchart-mobile-summary">{current.date} {current.time} · 主限法年龄：{visibleResult?degreeText(visibleResult.arc):'—'}</p></>}
  settings={settings} details={details} detailsLabel="资料" mobileDetails={<>{positions}{details}</>}
  desktopContent={<>{wheel(true)}<section className="pdchart-side" aria-label="主限法盘设置">{settings}{details}</section></>}/>;
}
export function PrimaryDateChartPanel(props:Props){const verified=buildVerifiedAstroRadix(props.chart,props.chartParams);return <DateChart key={JSON.stringify(verified.params)} {...props}/>;}
