import "@/components/picker-styles.css";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { RESPONSIVE_QUERIES } from "@/design/breakpoints";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Input as ShadcnInput } from "@/components/ui/input";
import { Check, Compass, Crosshair, Globe, MapPin, Search, X } from "lucide-react";
import {useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import type {CSSProperties,MouseEvent as ReactMouseEvent} from 'react';
import type {CityPickerModalProps,SelectedLocation} from '../components/CityPickerModal';
import {FieldSelect} from '../components/shared';
import {Dialog,DialogOverlay,DialogPopup,DialogPortal,DialogTitle} from '../components/ui/dialog';
import {Combobox,ComboboxInput,ComboboxItem,ComboboxList} from '../components/ui/combobox';
import {haptic} from '../mobile/mobileHaptics';
import {fixedPopupFrame} from '../platform/acg/zoomDomain.js';
import {loadCitiesFull} from '../platform/loadCitiesFull';
import {ReturnLocationMap} from './ReturnLocationMap';
import {enrichCity,searchCities,toCityItem} from './cities/cityMatch.js';
import cities from './cities/cities.json';
import trad from './cities/cityTradSimpMap.json';
import {dstAwareZoneAt} from './cities/timezone.js';

const zones=['+00:00','+01:00','+02:00','+03:00','+04:00','+04:30','+05:00','+05:30','+06:00','+07:00','+08:00','+09:00','+10:00','+11:00','+12:00','-01:00','-02:00','-03:00','-04:00','-05:00','-05:30','-06:00','-07:00','-07:30','-08:00','-09:00','-10:00','-11:00'];
const zoneNames=['东0区','东1区','东2区','东3区','东4区','东4.5','东5区','东5.5','东6区','东7区','东8区','东9区','东10','东11','东12','西1区','西2区','西3区','西4区','西5区','西5.5','西6区','西7区','西7.5','西8区','西9区','西10','西11'];
const HOT_CITIES = [
  { name: "北京", lat: 39.9042, lng: 116.4074 },
  { name: "上海", lat: 31.2304, lng: 121.4737 },
  { name: "广州", lat: 23.1291, lng: 113.2644 },
  { name: "深圳", lat: 22.5431, lng: 114.0579 },
  { name: "杭州", lat: 30.2741, lng: 120.1551 },
  { name: "成都", lat: 30.5728, lng: 104.0668 },
  { name: "香港", lat: 22.3193, lng: 114.1694 },
  { name: "台北", lat: 25.033, lng: 121.5654 },
  { name: "东京", lat: 35.6762, lng: 139.6503 },
  { name: "伦敦", lat: 51.5074, lng: -0.1278 },
  { name: "纽约", lat: 40.7128, lng: -74.006 },
] as const;
type MobilePane = "city" | "map" | "coords";
function today(){const d=new Date(),p=(n:number)=>String(n).padStart(2,'0');return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}`;}
function dms(value:number,positive:string,negative:string){let seconds=Math.round(Math.abs(value)*3600);const degree=Math.floor(seconds/3600);seconds-=degree*3600;const minute=Math.floor(seconds/60);return `${degree}°${minute}′${seconds-minute*60}″${value<0?negative:positive}`;}
function shortDeg(value:number,positive:string,negative:string){return `${Math.abs(value).toFixed(2)}°${value<0?negative:positive}`;}
function formatCoordInput(value:number){return Number.isFinite(value)?String(Number(value.toFixed(6))):'';}
function ReturnLocationTitle({title,onStartDrag}:{title:string;onStartDrag:(event:ReactMouseEvent<HTMLSpanElement>,compact:boolean)=>void}){
 const compact=useMediaQuery(RESPONSIVE_QUERIES.taskSheet,false,{widthFallback:true});
 return <DialogTitle render={<span/>} className="picker-title" onMouseDown={event=>onStartDrag(event,compact)}>{title}</DialogTitle>;
}

export function ReturnLocationPicker({isOpen,staged=false,initialCityName:cityNameInput,initialLatitude:latitudeInput,initialLongitude:longitudeInput,initialZone='+08:00',applySelectedZone=false,coordinatesOnly=false,resetOnReopen=false,timeZoneDate,onConfirm,onCancel}:CityPickerModalProps){
 const initialCityName=cityNameInput ?? (staged ? '当前坐标' : '北京');
 const applyZone=applySelectedZone || !staged;
 const shouldReset=resetOnReopen || !staged;
 const initialLatitude=latitudeInput ?? (applySelectedZone ? NaN : 39.9);
 const initialLongitude=longitudeInput ?? (applySelectedZone ? NaN : 116.4);
 // GeoCoordModal keeps its record on cancel, clears it on confirmation, and
 // only replaces it on open when the supplied latitude is truthy.
 const hasInitialLocation=applyZone ? Number.isFinite(initialLatitude) && Number.isFinite(initialLongitude) : !!initialLatitude;
 const record=useRef<SelectedLocation|null>(hasInitialLocation?{city:initialCityName,fullName:initialCityName,latitude:initialLatitude,longitude:initialLongitude,zone:initialZone}:null);
 const [candidate,setCandidate]=useState<SelectedLocation|null>(record.current);
 // Confirmation clears the editable record, but the exiting sheet still needs its last visual.
 const [exitCandidate,setExitCandidate]=useState<SelectedLocation|null>(null);
 const [query,setQuery]=useState('');
 const [cityQuery,setCityQuery]=useState('');
 const [zoneOverride,setZoneOverride]=useState<string|null>(null);
 const [customName,setCustomName]=useState('');
 const [manualLat,setManualLat]=useState(record.current?formatCoordInput(record.current.latitude):''),[manualLon,setManualLon]=useState(record.current?formatCoordInput(record.current.longitude):'');
 const [manualError,setManualError]=useState('');
 const [full,setFull]=useState<unknown[]|null>(null);
 const [presented,setPresented]=useState(isOpen);
 const [mobilePane,setMobilePane]=useState<MobilePane>("city");
 const sheet=useRef<HTMLDivElement>(null),popup=useRef<HTMLDivElement>(null),manualLonRef=useRef<HTMLInputElement>(null),offset=useRef({x:0,y:0}),stopDrag=useRef<()=>void>(()=>{});
 const setSheetRef=(el:HTMLDivElement|null)=>{sheet.current=el;if(el){el.style.setProperty('--sheet-tx',`${offset.current.x}px`);el.style.setProperty('--sheet-ty',`${offset.current.y}px`);el.style.transform=`translate(${offset.current.x}px, ${offset.current.y}px)`;}};
 useLayoutEffect(()=>{if(isOpen&&shouldReset){offset.current={x:0,y:0};if(sheet.current){sheet.current.style.setProperty('--sheet-tx','0px');sheet.current.style.setProperty('--sheet-ty','0px');sheet.current.style.transform='translate(0px, 0px)';}}},[isOpen,shouldReset]);
 useEffect(()=>{if(isOpen){setPresented(true);setMobilePane("city");}},[isOpen]);
 useEffect(()=>{if(!isOpen)return;return()=>stopDrag.current();},[isOpen]);
 useLayoutEffect(()=>{if(!isOpen)return;
  setExitCandidate(null);
  if(hasInitialLocation)record.current={city:initialCityName,fullName:initialCityName,latitude:initialLatitude,longitude:initialLongitude,zone:initialZone};
  else if(shouldReset)record.current=null;
  const next=record.current;setCandidate(next);setManualLat(next?formatCoordInput(next.latitude):'');setManualLon(next?formatCoordInput(next.longitude):'');setCustomName('');setQuery('');setCityQuery('');
  if(!staged&&next&&initialZone){
   const detected=dstAwareZoneAt(next.latitude,next.longitude,timeZoneDate||today())?.offset;
   setZoneOverride(detected&&detected!==initialZone?initialZone:null);
  }else{setZoneOverride(null);}
  setManualError('');
 },[isOpen,staged,initialCityName,initialLatitude,initialLongitude,initialZone,hasInitialLocation,shouldReset,timeZoneDate]);
 useEffect(()=>{if(!isOpen)return;const timer=setTimeout(()=>setCityQuery(query),180);return()=>clearTimeout(timer);},[query,isOpen]);
 useEffect(()=>{if(!isOpen||full)return;let active=true;loadCitiesFull().then(parsed=>{if(active&&parsed)setFull(parsed);}).catch(()=>{});return()=>{active=false;};},[isOpen,full]);
 const hasPresentation=isOpen||presented;
 const results=useMemo(()=>!hasPresentation?[]:cityQuery.trim()?searchCities(cityQuery,[cities,...(full?[full]:[])],trad,80):cities.map(c=>toCityItem(enrichCity(c))),[hasPresentation,cityQuery,full]);
 const select=(latitude:number,longitude:number,name:string,updateManual:boolean)=>{
  setExitCandidate(null);
  const next={city:name,fullName:name,latitude,longitude,zone:initialZone};record.current=next;setCandidate(next);
  if(applyZone){setManualError('');setZoneOverride(null);}
  if(updateManual){setManualLat(formatCoordInput(latitude));setManualLon(formatCoordInput(longitude));}
 };
 const apply=()=>{const lat=Number(manualLat),lon=Number(manualLon);
  if(applyZone&&(!manualLat.trim()||!manualLon.trim()||!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180)){setManualError('请输入有效经纬度：纬度 −90 至 90，经度 −180 至 180。');return;}
  if(Number.isFinite(lat)&&Number.isFinite(lon))select(lat,lon,customName.trim(),true);};
 const visibleCandidate=isOpen?candidate:exitCandidate??candidate;
 const zoneInfo=useMemo(()=>hasPresentation&&visibleCandidate?dstAwareZoneAt(visibleCandidate.latitude,visibleCandidate.longitude,timeZoneDate||today()):null,[hasPresentation,visibleCandidate?.latitude,visibleCandidate?.longitude,timeZoneDate]);
 const cancel=()=>{setExitCandidate(null);onCancel();};
 const confirm=()=>{if(applyZone&&(!record.current||manualError))return;const selected=record.current??{city:'',fullName:'',latitude:0,longitude:0,zone:initialZone};setExitCandidate(candidate);if(staged){record.current=null;setCandidate(null);}
  onConfirm(applyZone?{...selected,zone:zoneOverride||zoneInfo?.offset||selected.zone}:selected);};
 const startDrag=(event:ReactMouseEvent<HTMLSpanElement>,sheetCompact:boolean)=>{
  const element=sheet.current;
  if(event.button!==0||!element||sheetCompact)return;
  stopDrag.current();
  const frame=fixedPopupFrame(),rect=frame.rect(element.getBoundingClientRect());
  if(!rect)return;
  const startX=event.clientX,startY=event.clientY,base={...offset.current};
  const initialX=rect.left-base.x,initialY=rect.top-base.y,save=80;
  // The fixed overlay covers the scrollbar as well as the document viewport.
  const viewportWidth=Math.max(frame.viewportWidth,frame.toFixed(window.innerWidth));
  const move=(e:MouseEvent)=>{
   let x=base.x+frame.toFixed(e.clientX-startX),y=base.y+frame.toFixed(e.clientY-startY);
   x=Math.max(-(rect.width-save)-initialX,Math.min(viewportWidth-save-initialX,x));
   y=Math.max(-initialY,Math.min(frame.viewportHeight-save-initialY,y));
   offset.current={x,y};
   element.style.setProperty('--sheet-tx',`${x}px`);element.style.setProperty('--sheet-ty',`${y}px`);element.style.transform=`translate(${x}px, ${y}px)`;
  };
  const stop=()=>{document.removeEventListener('mousemove',move);document.removeEventListener('mouseup',stop);stopDrag.current=()=>{};};
  stopDrag.current=stop;
  document.addEventListener('mousemove',move);
  document.addEventListener('mouseup',stop);
  event.preventDefault();
 };
 return <Dialog open={isOpen} onOpenChange={open=>{if(!open)cancel();}} onOpenChangeComplete={open=>{if(!open){setPresented(false);if(shouldReset)setFull(null);}}}><DialogPortal>
 <div className="wheel-picker-modal-overlay return-location-overlay">
  <DialogOverlay contained className="return-location-backdrop"/>
  <DialogPopup ref={popup} className="return-location-dialog relative z-1" aria-label={staged?(applySelectedZone?"地点选择":"返照地点选择"):"出生地点选择"}>
  <div ref={setSheetRef} className="wheel-picker-modal-sheet return-location-sheet" data-mobile-pane={mobilePane} style={{'--sheet-tx':`${offset.current.x}px`,'--sheet-ty':`${offset.current.y}px`} as CSSProperties}>
   <div className="return-location-handle" aria-hidden="true"/>
   <div className="return-location-header">
    <div className="return-location-title-group">
     <ReturnLocationTitle title={staged?"经纬度查找":"出生地点选择"} onStartDrag={startDrag}/>
     {visibleCandidate?.city&&<span className="return-location-title-city">{visibleCandidate.city}</span>}
    </div>
    <ShadcnButton variant="ghost" size="icon-sm" type="button" className="return-location-close-btn size-[34px] min-w-[34px] min-h-[34px] p-0" aria-label="关闭地点选择" onClick={cancel}><X size={16} aria-hidden="true"/></ShadcnButton>
   </div>
   <div className="return-location-content">
    <div className="return-location-summary">
     <div className="return-location-summary-top">
      <div className="return-location-coord-readout">
       <span className="return-location-coord-icon" aria-hidden="true"><Crosshair size={14}/></span>
       <span className="return-location-coord-text">{visibleCandidate?`${dms(visibleCandidate.longitude,'E','W')} · ${dms(visibleCandidate.latitude,'N','S')}`:'尚未选择地点'}</span>
      </div>
      {!coordinatesOnly&&visibleCandidate&&<div className="return-location-iana-group">
       <span className="return-location-iana"><Globe size={11} aria-hidden="true"/>{zoneInfo?.zone||'时区'}</span>
       {zoneInfo?.dst&&!zoneOverride&&<span className="return-location-badge">夏令时</span>}
      </div>}
     </div>
     {!coordinatesOnly&&<div className="return-location-zone">{visibleCandidate?<>{zoneInfo?.advisory==='cn-unified'&&!zoneOverride&&<span className="return-location-advisory">官方 +08:00 · 当地惯用 +06:00 <ShadcnButton variant="outline" size="compact" type="button" className="h-6 min-h-6 px-2" onClick={()=>setZoneOverride('+06:00')}>按当地</ShadcnButton></span>}<div className="return-location-zone-controls"><FieldSelect ariaLabel="地点时区" className="return-location-zone-select" selectClassName="return-location-zone-trigger h-[30px] min-h-[30px] max-md:h-8 max-md:min-h-8 px-2 text-xs" portalContainer={popup} value={zoneOverride||zoneInfo?.offset||''} onChange={setZoneOverride} options={[{value:'',label:'时区'},...(!zoneOverride&&zoneInfo?.offset&&!zones.includes(zoneInfo.offset)?[{value:zoneInfo.offset,label:zoneInfo.offset,disabled:true}]:[]),...zones.map((z,i)=>({value:z,label:`UTC${z} ${zoneNames[i]}`}))]}/><ShadcnButton variant="outline" size="compact" type="button" className="return-location-zone-auto h-[30px] min-h-[30px] max-md:h-8 max-md:min-h-8 min-w-12 px-2.5" disabled={!zoneOverride} onClick={()=>setZoneOverride(null)}>自动</ShadcnButton></div></>:<span className="return-location-zone-hint">选择地点后自动推算时区</span>}</div>}
    </div>
    <div className="return-location-mobile-seg" role="group" aria-label="选点方式切换">
     {([["city","城市",Search],["map","地图",MapPin],["coords","坐标",Compass]] as const).map(([key,label,IconComp])=>(
      <button key={key} type="button" className={`max-md:h-8 max-md:min-h-8 max-md:min-w-0 max-md:px-2${mobilePane===key?" is-active":""}`} aria-pressed={mobilePane===key}
       onClick={()=>{haptic("selection");setMobilePane(key);}}>
       <IconComp size={13} aria-hidden="true"/><span>{label}</span>
      </button>
     ))}
    </div>
    <div className="return-location-body">
     <section className="return-location-side">
      <div className="return-location-city-pane">
       <label htmlFor="return-city-search" className="return-location-section-label">城市快搜</label>
       <Combobox<{name:string;region:string;lat:number;lng:number}> inline open items={results} value={null} inputValue={query}
        filter={null} itemToStringLabel={city=>city.name}
        onInputValueChange={(value,details)=>{if(details.reason==='input-change'||details.reason==='input-clear')setQuery(value);}}
        onValueChange={city=>{if(city){haptic("selection");select(city.lat,city.lng,city.name,true);}}}>
        <div className="return-city-search">
         <Search className="return-city-search-icon" size={14} aria-hidden="true"/>
         <ComboboxInput unstyled id="return-city-search" aria-label="搜索城市地区" placeholder="搜城市（简繁 / 拼音 / 英文 / 地区）" className="h-9 min-h-9 border-0 bg-transparent shadow-none max-md:text-[13.5px]"/>
         {query&&<ShadcnButton variant="ghost" size="icon-xs" type="button" className="return-city-clear-btn" aria-label="清除城市搜索" onClick={()=>setQuery('')}><X size={13} aria-hidden="true"/></ShadcnButton>}
        </div>
        <div className="return-hot-cities" role="group" aria-label="常用城市快选">
         {HOT_CITIES.map(hc=>{
          const active=visibleCandidate?.city===hc.name;
          return <button key={hc.name} type="button" className={`return-hot-chip h-7 min-h-7 min-w-0 px-2.5${active?" is-active":""}`} aria-pressed={active}
           onClick={()=>{haptic("selection");select(hc.lat,hc.lng,hc.name,true);}}>
           {hc.name}
          </button>;
         })}
        </div>
        <ComboboxList unstyled aria-label="城市列表" className="return-location-cities">{results.length?results.map((city,i)=>{
         const isSelected=Boolean(visibleCandidate&&Math.abs(visibleCandidate.latitude-city.lat)<0.02&&Math.abs(visibleCandidate.longitude-city.lng)<0.02);
         return <ComboboxItem unstyled nativeButton render={<button type="button"/>} value={city} className={`max-md:min-h-10 max-md:py-2 max-md:px-2.5${isSelected?" is-selected":""}`} key={`${city.name}-${city.lat}-${city.lng}-${i}`}>
          <span className="return-city-main"><strong>{city.name}</strong><small>{city.region}</small></span>
          <span className="return-city-meta"><em>{shortDeg(city.lng,'E','W')} · {shortDeg(city.lat,'N','S')}</em>{isSelected&&<Check size={13} aria-hidden="true"/>}</span>
         </ComboboxItem>;
        }):<div className="return-city-empty"><p className="m-0">未找到匹配城市，你可以切至地图选点或使用自定义地址。</p><ShadcnButton variant="outline" size="xs" type="button" className="mt-2" onClick={()=>{haptic("selection");if(!customName.trim()&&query.trim())setCustomName(query.trim());setMobilePane("coords");requestAnimationFrame(()=>manualLonRef.current?.focus());}}>自定义地址</ShadcnButton></div>}</ComboboxList>
       </Combobox>
      </div>
      <div className="return-location-coords-pane">
       <span className="return-location-section-label">手输经纬度（GPS 十进制）</span>
       <div className="return-manual-field">
        <span className="return-manual-tag" aria-hidden="true">自定义地址（选填）</span>
        <ShadcnInput aria-label="地点名称" placeholder="自定义地址名称（选填，如：出生地）" className="max-md:h-[38px] max-md:min-h-[38px] max-md:text-[13.5px]" value={customName} onChange={e=>setCustomName(e.target.value)} onKeyDown={e=>{if(e.nativeEvent.isComposing||e.keyCode===229)return;if(e.key==='Enter')apply();}}/>
       </div>
       <div className="return-location-manual">
        <div className="return-manual-field">
         <span className="return-manual-tag" aria-hidden="true">东+西−</span>
         <ShadcnInput ref={manualLonRef} aria-label="手输经度" placeholder="经度 (-180~180)" className="max-md:h-[38px] max-md:min-h-[38px] max-md:text-[13.5px]" value={manualLon} onChange={e=>setManualLon(e.target.value)} onKeyDown={e=>{if(e.nativeEvent.isComposing||e.keyCode===229)return;if(e.key==='Enter')apply();}}/>
        </div>
        <div className="return-manual-field">
         <span className="return-manual-tag" aria-hidden="true">北+南−</span>
         <ShadcnInput aria-label="手输纬度" placeholder="纬度 (-90~90)" className="max-md:h-[38px] max-md:min-h-[38px] max-md:text-[13.5px]" value={manualLat} onChange={e=>setManualLat(e.target.value)} onKeyDown={e=>{if(e.nativeEvent.isComposing||e.keyCode===229)return;if(e.key==='Enter')apply();}}/>
        </div>
        <ShadcnButton variant="outline" size="sm" type="button" className="return-manual-apply max-md:h-[38px] max-md:min-h-[38px]" onClick={()=>{haptic("light");apply();}}>应用</ShadcnButton>
       </div>
       {manualError&&<p className="return-manual-error" role="alert">{manualError}</p>}
      </div>
     </section>
     <section className="return-location-map"><ReturnLocationMap latitude={visibleCandidate?.latitude??39.9} longitude={visibleCandidate?.longitude??116.39} onSelect={point=>{haptic("selection");select(point.latitude,point.longitude,point.name,false);}}/></section>
    </div>
   </div>
   <div className="return-location-footer"><ShadcnButton variant="outline" size="sm" type="button" className="return-footer-cancel max-md:h-10 max-md:min-h-10" onClick={cancel}>取消</ShadcnButton><ShadcnButton variant="default" size="sm" type="button" className="return-footer-confirm max-md:h-10 max-md:min-h-10" disabled={applyZone&&(!visibleCandidate||!!manualError)} onClick={()=>{haptic("light");confirm();}}>确定</ShadcnButton></div>
  </div>
  </DialogPopup>
 </div>
 </DialogPortal></Dialog>;
}
