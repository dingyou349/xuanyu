import { Input as ShadcnInput } from "@/components/ui/input";
import { Button as ShadcnButton } from "@/components/ui/button";
import {useEffect,useMemo,useRef,useState,type ComponentProps} from 'react';
import {astroYear,displayYear,civilLastDayOfMonth,formatCivilDate,parseCivilInputDate} from '../platform/calendar/civilCalendar';
import {shiftAstroCivilTime,type AstroCivilStep} from '../renderers/astroSettings/astroCivilStep';
import {buildVerifiedAstroRadix,chartZoneCurrentCivil,predictiveNatalZodiacal} from '../renderers/astroOriginalRadixParams';
import {classicalBackendOverridesFromPlain} from '../renderers/astroClassical/classicalChartGlobals.js';
import {DISPLAY_ASPECTS,DISPLAY_OUTER_ASPECTS,DISPLAY_SU27,DISPLAY_SU28_TEXT,DISPLAY_ANGULAR_TRIAD,DISPLAY_CENTER_HOURS,DISPLAY_CENTER_RAMC,showChartDegrees,updateChartDisplay} from '../renderers/astroSettings/chartDisplayStore';
import {AstroWheel} from '../renderers/AstroWheel';
import {CityPickerModal} from '../components/CityPickerModal';
import {invalidateTechniqueSnapshot,saveTechniqueSnapshot} from '../ai/techniqueSnapshots';
import {sourceSignature} from '../ai/sourceIdentity';
import {buildPredictiveSnapshotText} from '../ai/original/predictive/predictiveAiSnapshot';
import {natalChatObjFrom} from '../ai/original/predictive/panelAdapters';
import {invokeAstroPredictiveNative} from './astroPredictiveNativeRpc';
import {loadDirectionCalculation} from './directionCalculationCache';
import {AstroReturnComparisonWheel} from './AstroReturnComparisonWheel';
import {predictiveComparisonOuter} from './astroReturnOriginalData';
import {PredictiveAspectTable} from './PredictiveAspectTable';
import {TimedPredictiveControls,TimedPredictiveTime} from './TimedPredictiveControls';
import {XQSelect} from '../components/xq-ui';
import {ResponsiveWorkbench} from '../components/workbench/ResponsiveWorkbench';
import {TechniqueSkeleton} from '../components/workbench/TechniqueSkeleton';
import {useCompactViewport} from '../pages/home/useCompactViewport';
import './TimedPredictiveV3132.css';
import './GivenYearV3132.css';
import {ReturnMobilePositions} from './ReturnMobilePositions';
import {useAstroChartDisplay} from './useAstroChartDisplay';
import {useWheelArt,writeWheelArt} from '../renderers/astroSettings/wheelArtStore';
import {primaryNatalKey} from './primaryEventSelection';
import {RETURN_ORBS,coordinateNumber,coordinateParts,coordinateText,seedReturnDate,validLocationCoordinate,validOffset} from './returnInputs';
import {useDirectionPickerCoordinates} from './useDirectionPickerCoordinates';
import {transitOrbDefault,useTransitOrb} from './transitOrbFollow';

type View='singlechart'|'nautalchart'|'doublechart';
type GivenStep=AstroCivilStep;
export type GivenYearSession={view:View;step:GivenStep;orb:number;dirLat:string;dirLon:string;natalSeed?:string;date?:string;time?:string;zone?:string};
export type GivenYearEventMoment={date:string;time:string;zone:string};
type GivenYearResult={date:string;pos?:{lat:number;lon:number};chart?:{objects?:any[];aspects?:any[]};
 dirParams?:Record<string,any>;lots?:any[];dirChart?:{params?:Record<string,any>;chart?:{objects?:any[];houses?:any[]};lots?:any[];aspects?:any;guoStarSect?:any}};
const STORE='horosa.direction.settings.v1';
function readInverse(){try{return JSON.parse(localStorage.getItem(STORE)||'{}')?.values?.givenYearInverse===true;}catch{return false;}}
function saveInverse(value:boolean){try{
 const old=JSON.parse(localStorage.getItem(STORE)||'{}');
 const state=old&&typeof old==='object'&&!Array.isArray(old)?old:{};
 const values=state.values&&typeof state.values==='object'&&!Array.isArray(state.values)?state.values:{};
 localStorage.setItem(STORE,JSON.stringify({...state,v:1,values:{...values,givenYearInverse:value}}));
}catch{/* Optional storage. */}}
function resultWheel(data:GivenYearResult){
 const dir=data?.dirChart;
 if(!dir?.chart||!Array.isArray(dir.chart.objects)||!dir.chart.objects.length)return null;
 return {result:{chart:dir.chart,params:dir.params||data.dirParams||{},lots:dir.lots||data.lots||[],aspects:dir.aspects,guoStarSect:dir.guoStarSect}};
}
function birthTime(params:Record<string,any>){
 const text=String(params.time||'00:00:00');return /^\d{2}:\d{2}$/.test(text)?`${text}:00`:text;
}
// Numeric profile coordinates and the native echo can represent the same
// location in different forms. Use the echo only when the values agree; a
// separately selected transit location must remain unchanged.
function snapshotCoordinate(raw:string,echo:unknown,lat:boolean){
 const canonical=String(echo??'');
 if(validLocationCoordinate(raw,lat?90:180)&&validLocationCoordinate(canonical,lat?90:180)&&
  /^\d{1,3}[nsew]\d{1,2}(?::\d{1,2}(?:\.\d+)?)?$/i.test(canonical)&&
  Math.abs(coordinateNumber(raw)-coordinateNumber(canonical))<1e-8)return canonical;
 return raw;
}
// Full natal charts round numeric profile coordinates to the reference's
// nearest arcminute. Start the transit at that calculated location too.
function initialNatalCoordinate(raw:unknown,echo:unknown,lat:boolean){
 const source=String(raw??'').trim(),canonical=String(echo??'').trim();
 const directional=/^(\d{1,3})([nsew])(\d{1,2})(?::(\d{1,2}(?:\.\d+)?))?$/i.exec(canonical);
 if(!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(source)||!directional||
  !(lat?/^[ns]$/i:/^[ew]$/i).test(directional[2])||
  !validLocationCoordinate(source,lat?90:180)||!validLocationCoordinate(canonical,lat?90:180))return source;
 const original=coordinateNumber(source),calculated=coordinateNumber(canonical);
 return Math.abs(original-calculated)<=1/120+1e-8?canonical:source;
}
function initialDate(params:Record<string,any>){
 const seed=seedReturnDate(params),target=parseCivilInputDate(seed),birth=parseCivilInputDate(String(params.date||''));
 if(target&&birth&&target.year===birth.year&&target.month===birth.month&&target.day===birth.day){
  return shiftAstroCivilTime(seed,birthTime(params),'1d',1).date;
 }
 return seed;
}

/** The reference's given-year chart is a real chart at a chosen local moment. */
export function AstroGivenYearOriginalPanel({chart,chartParams,savedSession,onSessionChange,initialEvent}:{chart?:any;chartParams?:Record<string,any>;
 savedSession?:GivenYearSession;onSessionChange?:(session:GivenYearSession)=>void;initialEvent?:GivenYearEventMoment}){
 const {params,hasBirth,reason}=useMemo(()=>buildVerifiedAstroRadix(chart,chartParams),[chart,chartParams]);
 const natalSeed=JSON.stringify([primaryNatalKey(params),params.gpsLat,params.gpsLon]);
 const initialMoment=initialEvent??(savedSession?.natalSeed===natalSeed?savedSession:undefined);
 const phone=useCompactViewport('(max-width: 767px)');
 const initialLat=validLocationCoordinate(savedSession?.dirLat??'',90)?savedSession!.dirLat:initialNatalCoordinate(params.lat??params.latitude,chart?.result?.params?.lat,true);
 const initialLon=validLocationCoordinate(savedSession?.dirLon??'',180)?savedSession!.dirLon:initialNatalCoordinate(params.lon??params.longitude,chart?.result?.params?.lon,false);
 const savedTime=initialMoment?.time;
 const savedTimeValid=!!savedTime&&/^\d{2}:\d{2}(?::\d{2})?$/.test(savedTime)&&
  Number(savedTime.slice(0,2))<24&&Number(savedTime.slice(3,5))<60&&Number(savedTime.slice(6,8)||0)<60;
 const [date,setDate]=useState(()=>initialMoment?.date&&parseCivilInputDate(initialMoment.date)?initialMoment.date:initialDate(params));
 const [time,setTime]=useState(()=>savedTimeValid?savedTime!:birthTime(params));
 const [zone,setZone]=useState(()=>initialMoment?.zone&&validOffset(initialMoment.zone)?initialMoment.zone:String(params.zone||''));
 const [view,setView]=useState<View>(()=>initialEvent?'singlechart':savedSession?.view??'doublechart');
 const [step,setStep]=useState<GivenStep>(()=>savedSession?.step??'4m');
 const [orb,setOrb,onOrbFollow]=useTransitOrb('givenyear',()=>{
  const value=savedSession?.orb??transitOrbDefault();
  return Number.isFinite(value)&&(value>0||value===-1)?value:1;
 });
 const [dirLat,setDirLat]=useState(()=>initialLat);
 const [dirLon,setDirLon]=useState(()=>initialLon);
 const hostLocation=useRef({dirLat,dirLon});
 const picker=useDirectionPickerCoordinates({latitude:coordinateNumber(params.gpsLat??params.lat??params.latitude),longitude:coordinateNumber(params.gpsLon??params.lon??params.longitude)});
 const [pickerOpen,setPickerOpen]=useState(false);
 const commitPicker=()=>{if(picker.pending)hostLocation.current={dirLat,dirLon};picker.commit();};
 const [inverse,setInverse]=useState(readInverse);
 const [applied,setApplied]=useState(()=>({orb,dirLat,dirLon,natalSeed,revision:0}));
 const previousAppliedRevision=useRef(applied.revision);
 onOrbFollow.current=value=>setApplied(previous=>({...previous,...hostLocation.current,orb:value,revision:previous.revision+1}));
 const [committed,setCommitted]=useState<{params:typeof params;chart:any;sourceKey:string;result:GivenYearResult;wheel:any;requestKey:string;orb:number;zone:string}|null>(null);
 const [error,setError]=useState<{key:string;chart:any;params:typeof params;message:string}|null>(null);
 const previousNatal=useRef(natalSeed),seenNatal=useRef(hasBirth),sessionCallback=useRef(onSessionChange);sessionCallback.current=onSessionChange;
 useEffect(()=>{if(!picker.pending&&hasBirth&&validLocationCoordinate(dirLat,90)&&validLocationCoordinate(dirLon,180)&&applied.natalSeed===natalSeed)sessionCallback.current?.({view,step,orb,dirLat,dirLon,natalSeed,date,time,zone});},[view,step,orb,dirLat,dirLon,picker.pending,hasBirth,applied.natalSeed,natalSeed,date,time,zone]);
 useEffect(()=>{
  if(previousNatal.current===natalSeed)return;
  previousNatal.current=natalSeed;setDate(!seenNatal.current&&hasBirth?initialDate(params):seedReturnDate(params));seenNatal.current=seenNatal.current||hasBirth;setTime(birthTime(params));setZone(String(params.zone||''));
  const lat=validLocationCoordinate(dirLat,90)?dirLat:String(params.lat??params.latitude??'');
  const lon=validLocationCoordinate(dirLon,180)?dirLon:String(params.lon??params.longitude??'');
  hostLocation.current={dirLat:lat,dirLon:lon};setDirLat(lat);setDirLon(lon);picker.reset({latitude:coordinateNumber(params.gpsLat??params.lat??params.latitude),longitude:coordinateNumber(params.gpsLon??params.lon??params.longitude)});
  setApplied(previous=>({...previous,orb,dirLat:lat,dirLon:lon,natalSeed,revision:previous.revision+1}));
 },[natalSeed]);
 const parsed=parseCivilInputDate(date),year=parsed?.year??0,month=parsed?.month??0;
 const validTime=/^\d{2}:\d{2}(?::\d{2})?$/.test(time)&&Number(time.slice(0,2))<24&&Number(time.slice(3,5))<60&&Number(time.slice(6,8)||0)<60;
 const validDate=!!parsed&&validTime,validZone=validOffset(zone);
 const validLocation=validLocationCoordinate(dirLat,90)&&validLocationCoordinate(dirLon,180);
 const appliedValid=validLocationCoordinate(applied.dirLat,90)&&validLocationCoordinate(applied.dirLon,180);
 const apply=()=>{hostLocation.current={dirLat,dirLon};picker.discard();setApplied(previous=>({orb,dirLat,dirLon,natalSeed,revision:previous.revision+1}));};
 // The last chart is reusable only for the same natal birth, zone and place.
 // Full request identity also includes settings so stale charts cannot become AI snapshots.
 const sourceKey=JSON.stringify([chart?.calculationId??null,params.date,params.time,params.zone,params.lat,params.lon]);
 const key=JSON.stringify([params,date,time,zone,applied]);
 useEffect(()=>{
  if(!hasBirth||!validDate||!validZone||!appliedValid||applied.natalSeed!==natalSeed)return;
  let gone=false;setError(null);
  // Preserve an explicit natal null instead of reviving an older nested option.
  const classical=classicalBackendOverridesFromPlain({...params.options,...Object.fromEntries(Object.entries(params).filter(([,value])=>value!==undefined))});
  const bypass=applied.revision!==previousAppliedRevision.current;
  previousAppliedRevision.current=applied.revision;
  const request={method:'transits',params:{
   ...params,...classical,zodiacal:predictiveNatalZodiacal(chart,params.zodiacal),datetime:`${date} ${time}`,dirZone:zone,dirLat:applied.dirLat,dirLon:applied.dirLon,asporb:applied.orb,
  }};
  loadDirectionCalculation(chart?.calculationId,'predictive:transits',request,
   ()=>invokeAstroPredictiveNative<GivenYearResult>('astro_predictive_native',request),
   {bypass,cacheable:value=>!!value?.date&&!!resultWheel(value)}).then(result=>{
   if(gone)return;const wheel=resultWheel(result);
   if(!wheel||!result.date)throw Error('流年法未返回有效的天象盘');
   setCommitted({params,chart,sourceKey,result,wheel,requestKey:key,orb:applied.orb,zone});
  }).catch(e=>{if(!gone)setError({key,chart,params,message:e instanceof Error?e.message:String(e)});});
  return()=>{gone=true;};
 },[params,chart,hasBirth,date,time,zone,applied,validDate,validZone,appliedValid,natalSeed]);
 const visible=committed&&hasBirth&&validDate&&validZone&&appliedValid&&committed.sourceKey===sourceKey?committed:null;
 const result=visible?.result,wheel=visible?.wheel;
 const current=!!visible&&visible.chart===chart&&visible.params===params&&visible.requestKey===key&&applied.natalSeed===natalSeed;
 const currentError=error&&error.key===key&&error.chart===chart&&error.params===params?error.message:'';
 const updating=hasBirth&&validDate&&validZone&&appliedValid&&!currentError&&!current;
 useEffect(()=>{
  // A chart opened from the ephemeris is a temporary view, not the saved
  // given-year session or its AI snapshot.
  if(initialEvent)return;
  if(!chart||!visible||!result||!wheel||!current){invalidateTechniqueSnapshot('givenyear',sourceSignature(chart));return;}
  const natal=natalChatObjFrom(chart);
  saveTechniqueSnapshot('givenyear',buildPredictiveSnapshotText(natal,{
   // The reference exports the submitted degree/minute fields, rather than
   // converting them back from numeric positions (which loses zero values).
   // Its legacy tmType stays 'y' even when the visible step is changed.
   ...params,datetime:result.date,dirZone:result.dirParams?.zone||visible.zone,
   dirLat:snapshotCoordinate(applied.dirLat,natal.params.lat,true),dirLon:snapshotCoordinate(applied.dirLon,natal.params.lon,false),asporb:visible.orb,tmType:'y',nodeRetrograde:false,
  },result,'givenyear'),{tab:'givenyear',sourceSignature:sourceSignature(chart),target:date});
 },[chart,visible,result,wheel,key,params,applied.natalSeed,natalSeed,date,initialEvent]);
 const setCoordinate=(lat:boolean,patch:Partial<{direction:string;degree:number;minute:number}>)=>{
  const p={...coordinateParts(lat?dirLat:dirLon,lat),...patch},maximum=lat?90:180;
  const degree=Math.max(0,Math.min(maximum,Math.trunc(p.degree))),minute=degree===maximum?0:Math.max(0,Math.min(59,Math.trunc(p.minute)));
  const value=`${degree}${p.direction}${String(minute).padStart(2,'0')}`;
  hostLocation.current={...hostLocation.current,[lat?'dirLat':'dirLon']:value};
  (lat?setDirLat:setDirLon)(value);
 };
 const move=(direction:1|-1)=>{try{
  let next=shiftAstroCivilTime(date,time,step as AstroCivilStep,direction);
  if(parsed&&(step==='1mo'||step==='1y')){
   const total=astroYear(year)*12+month-1+(step==='1mo'?direction:direction*12);
   const y=displayYear(Math.floor(total/12)),m=((total%12)+12)%12+1;
   if(parsed.day>civilLastDayOfMonth(y,m)){
    const following=total+1,ny=displayYear(Math.floor(following/12)),nm=((following%12)+12)%12+1;
    next={...next,date:formatCivilDate(astroYear(ny),nm,1)};
   }
  }
  setDate(next.date);setTime(next.time);apply();
 }catch{/* Keep invalid drafts editable. */}};
 const now=()=>{try{const next=chartZoneCurrentCivil(new Date(),zone);setDate(next.date);setTime(next.time);apply();}catch{/* Keep invalid drafts editable. */}};
 const display=useAstroChartDisplay();
 const wheelArt=useWheelArt(),square=wheelArt!=='classic'&&view!=='doublechart';
 const chartSettings={wheelStyle:wheelArt,referencePalette:true,showPlanets:display.flags.includes(1),showHouses:true,showAngles:true,showCuspDegrees:display.flags.includes(32),referenceAngleLines:display.flags.includes(1)&&display.flags.includes(128),showBounds:display.flags.includes(1024),boundsColorWithSign:display.flags.includes(16),referencePointStyle:{colorWithSign:display.flags.includes(16),textForward:display.flags.includes(256)},outerDegreeTicks:display.flags.includes(2048),innerDegreeTicks:display.flags.includes(1)&&display.flags.includes(4096),showDegrees:showChartDegrees(display.flags),showSu27:display.flags.includes(DISPLAY_SU27),showSu28Text:display.flags.includes(DISPLAY_SU28_TEXT),showAngularTriad:display.flags.includes(DISPLAY_ANGULAR_TRIAD),showCenterHours:display.flags.includes(DISPLAY_CENTER_HOURS),showCenterRamc:display.flags.includes(DISPLAY_CENTER_RAMC),showAspectLines:display.flags.includes(DISPLAY_ASPECTS),referenceAspects:{enabled:display.aspects,includeOuter:display.flags.includes(DISPLAY_OUTER_ASPECTS)},visibleStars:display.planets,visibleLots:display.lots};
 const compareSettings={showDerivedPoints:true,includeLots:true,referenceGlyphs:true,referenceLayout:true,chartFlags:display.flags,visibleObjects:[...display.planets,...display.lots],showPointDegrees:showChartDegrees(display.flags),showNatalAspects:true,showAspectLines:display.flags.includes(DISPLAY_ASPECTS),includeOuterAspects:display.flags.includes(DISPLAY_OUTER_ASPECTS)};
 const natalLabels={...natalChatObjFrom(chart),lots:chart?.result?.lots||chart?.lots||[]};
 const feedback=<>
   {!hasBirth&&<p role="status">{reason||'缺少完整真实本命资料'}</p>}
   {!validDate&&<p role="alert">请输入有效民用日期和时间。</p>}
   {!validLocation&&<p role="alert">请输入有效经纬度。</p>}
   {!validZone&&<p role="alert">请输入有效地点时区。</p>}
   {updating&&<p role="status">{visible?'天象盘更新中，当前显示上次结果。':'正在计算天象盘…'}</p>}
   {currentError&&<p role="alert"><span>{currentError}</span>{visible?'，当前显示上次结果。':''}</p>}
 </>;
 const aspects=<div className="timed-predictive-content"><div className="timed-predictive-card"><h4>相位</h4><PredictiveAspectTable result={result} natal={natalLabels} label="流年本命相位" moverTitle="流年星"/></div></div>;
 const timeControls:ComponentProps<typeof TimedPredictiveTime>={
  name:'流年',date,time,zone,step,valid:validDate&&validZone&&validLocation,
  onMoment:next=>{setDate(next.date);setTime(next.time);setZone(next.zone);apply();},
  onStep:value=>{commitPicker();setStep(value);},
  onMove:move,onNow:now,onConfirm:apply,nowLabel:'流年此刻',confirmLabel:'确认流年时间',
 };
 const controls=<section data-workbench-settings="" className="direction-return-side givenyear-side timed-predictive-side" aria-label="流年设置与相位" aria-busy={updating}>
   <div onChangeCapture={commitPicker}>
    <TimedPredictiveControls {...timeControls} showTime={false} title="流年法" description="所选时刻的天象盘与本命对照；地点可改为当时所在地。"/>
    <div className="givenyear-settings">
     <div className="givenyear-option"><span>显示</span><XQSelect<View> ariaLabel="流年显示" value={view} onChange={value=>{commitPicker();setView(value);}} options={[{value:'singlechart',label:'天象盘'},{value:'nautalchart',label:'原命盘'},{value:'doublechart',label:'对比盘'}]}/></div>
     <div className="givenyear-option"><span>内外盘</span><XQSelect ariaLabel="流年双盘内外圈" value={inverse?'transit':'natal'} disabled={view!=='doublechart'} title={view!=='doublechart'?'仅在对比盘视图生效':undefined} onChange={value=>{commitPicker();const next=value==='transit';setInverse(next);saveInverse(next);}} options={[{value:'natal',label:'原命盘在内盘'},{value:'transit',label:'天象盘在内盘'}]}/></div>
     <div className="givenyear-option givenyear-orb"><span>交角容许度（行运星与本命星）</span><XQSelect ariaLabel="流年相位容许度" value={String(orb)} onChange={selected=>{commitPicker();const value=Number(selected);setOrb(value);setApplied(previous=>({orb:value,dirLat,dirLon,natalSeed,revision:previous.revision+1}));}} options={[...(!RETURN_ORBS.includes(orb)?[{value:String(orb),label:`${orb}度`,disabled:true}]:[]),{value:'-1',label:'双星容许度相加除以2'},...[0.5,1,1.5,2,2.5,3,4,5].map(value=>({value:String(value),label:`${value}度`}))]}/></div>
    </div>
   </div>
   <div className="timed-predictive-caption">天象盘地点</div>
   <div className="return-coordinate-fields" onChangeCapture={()=>{if(!pickerOpen)commitPicker();}}>{([true,false] as const).map(lat=>{const name=lat?'纬度':'经度',p=coordinateParts(lat?dirLat:dirLon,lat);return <div className="return-coordinate-row" key={name}>
    <span>{name}</span><XQSelect ariaLabel={`流年${name}方向`} value={p.direction} onChange={value=>{commitPicker();setCoordinate(lat,{direction:value});}} options={lat?[{value:'n',label:'北纬'},{value:'s',label:'南纬'}]:[{value:'e',label:'东经'},{value:'w',label:'西经'}]}/>
    <ShadcnInput unstyled aria-label={`流年${name}度数`} type="number" min={0} max={lat?90:180} value={p.degree} onChange={e=>{if(e.target.value!==''&&Number.isFinite(e.target.valueAsNumber))setCoordinate(lat,{degree:e.target.valueAsNumber});}}/><span>度</span>
    <XQSelect ariaLabel={`流年${name}分数`} value={String(p.minute).padStart(2,'0')} onChange={value=>{commitPicker();setCoordinate(lat,{minute:Number(value)});}} options={Array.from({length:60},(_,i)=>{const value=String(i).padStart(2,'0');return {value,label:value};})}/><span>分</span>
   </div>})}
    <div className="return-location-actions">
     <ShadcnButton unstyled type="button" aria-label="流年地点选择" onClick={()=>setPickerOpen(true)}>经纬度选择</ShadcnButton>
     <ShadcnButton unstyled type="button" className="action-pill-btn" aria-label="提交流年设置" disabled={!validLocation||!validDate||!validZone} onClick={apply}>按此地点重算</ShadcnButton>
    </div>
    <CityPickerModal staged isOpen={pickerOpen} initialCityName="当前坐标" initialLatitude={picker.coordinates.latitude} initialLongitude={picker.coordinates.longitude} initialZone={zone} onCancel={()=>setPickerOpen(false)} onConfirm={location=>{setDirLat(coordinateText(location.latitude,true));setDirLon(coordinateText(location.longitude,false));picker.stage({latitude:location.latitude,longitude:location.longitude});setPickerOpen(false);}}/>
   </div>
   {feedback}
   {!phone&&aspects}
  </section>;
 const stage=<div className="direction-return-result">
  {phone&&<div className="givenyear-workbench-feedback">{feedback}</div>}
  {updating&&!visible&&<TechniqueSkeleton className="xy-chart-side-stage" label="流年盘" action="计算" layout="wheel" scope="stage"/>}
  {result&&wheel&&<>
   {view==='singlechart'&&<div aria-label="天象盘" className="direction-return-wheel"><AstroWheel chartData={wheel} settings={chartSettings} onToggleAspectLines={enabled=>updateChartDisplay(DISPLAY_ASPECTS,enabled)} onCycleWheelStyle={writeWheelArt}/></div>}
   {view==='nautalchart'&&<div aria-label="原命盘" className="direction-return-wheel"><AstroWheel chartData={chart} settings={chartSettings} onToggleAspectLines={enabled=>updateChartDisplay(DISPLAY_ASPECTS,enabled)} onCycleWheelStyle={writeWheelArt}/></div>}
   {view==='doublechart'&&<div className="direction-return-wheel direction-return-comparison"><AstroReturnComparisonWheel natal={chart} returned={wheel} returnedOuter={predictiveComparisonOuter(result)} returnInside={inverse} chartInfo={{params:visible?.params||params,date:result.date,position:result.pos}} fillDesktopCanvas {...compareSettings}/></div>}
  </>}
  <section className="givenyear-timebar" aria-label="流年时间条" onChangeCapture={commitPicker}>
   <TimedPredictiveTime {...timeControls} label="天象时间"/>
   {result&&<p className={`givenyear-moment${current?' sr-only':''}`} aria-live="polite">
    {!current&&'上次结果 · '}天象时间：{result.date}（UTC{result.dirParams?.zone||visible?.zone}）
   </p>}
   {result?.pos&&<p className="givenyear-coordinates">天象盘坐标 卫度 {Number(result.pos.lat).toFixed(4)}° · 经度 {Number(result.pos.lon).toFixed(4)}°</p>}
  </section>
  {phone&&result&&wheel&&<ReturnMobilePositions view={view} natal={chart} returned={wheel} second={null} returnedOuter={predictiveComparisonOuter(result)} returnInside={inverse} returnLabelOverride="天象盘" referenceSquare={square} showPlanets={square||chartSettings.showPlanets} showDegrees={square||chartSettings.showDegrees} showSu28Text={!square&&chartSettings.showSu28Text} planets={display.planets} lots={display.lots}/>}
 </div>;
 return <ResponsiveWorkbench title="流年法" detailsLabel="相位" workspaceLabel="流年法"
  className="technique-sub-panel direction-return direction-givenyear" overlayClassName="givenyear-workbench-overlay"
  preserveStage settings={controls} stage={stage} details={phone?aspects:null}/>;
}
