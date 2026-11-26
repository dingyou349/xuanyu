import { useMediaQuery } from "@/hooks/useMediaQuery";
import { RESPONSIVE_QUERIES } from "@/design/breakpoints";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Input as ShadcnInput } from "@/components/ui/input";
import {useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import type {MouseEvent as ReactMouseEvent} from 'react';
import type {CityPickerModalProps,SelectedLocation} from '../components/CityPickerModal';
import {XQSelect} from '../components/xq-ui';
import {Dialog,DialogOverlay,DialogPopup,DialogPortal,DialogTitle} from '../components/ui/dialog';
import {Combobox,ComboboxInput,ComboboxItem,ComboboxList} from '../components/ui/combobox';
import {fixedPopupFrame} from '../platform/acg/zoomDomain.js';
import {ReturnLocationMap} from './ReturnLocationMap';
import {enrichCity,searchCities,toCityItem} from './cities/cityMatch.js';
import cities from './cities/cities.json';
import trad from './cities/cityTradSimpMap.json';
import {dstAwareZoneAt} from './cities/timezone.js';

const zones=['+00:00','+01:00','+02:00','+03:00','+04:00','+04:30','+05:00','+05:30','+06:00','+07:00','+08:00','+09:00','+10:00','+11:00','+12:00','-01:00','-02:00','-03:00','-04:00','-05:00','-05:30','-06:00','-07:00','-07:30','-08:00','-09:00','-10:00','-11:00'];
const zoneNames=['东0区','东1区','东2区','东3区','东4区','东4.5','东5区','东5.5','东6区','东7区','东8区','东9区','东10','东11','东12','西1区','西2区','西3区','西4区','西5区','西5.5','西6区','西7区','西7.5','西8区','西9区','西10','西11'];
function today(){const d=new Date(),p=(n:number)=>String(n).padStart(2,'0');return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}`;}
function dms(value:number,positive:string,negative:string){let seconds=Math.round(Math.abs(value)*3600);const degree=Math.floor(seconds/3600);seconds-=degree*3600;const minute=Math.floor(seconds/60);return `${degree}°${minute}′${seconds-minute*60}″${value<0?negative:positive}`;}
function ReturnLocationTitle({onStartDrag}:{onStartDrag:(event:ReactMouseEvent<HTMLSpanElement>,compact:boolean)=>void}){
 const compact=useMediaQuery(RESPONSIVE_QUERIES.taskSheet,false,{widthFallback:true});
 return <DialogTitle unstyled render={<span/>} className="picker-title" onMouseDown={event=>onStartDrag(event,compact)}>经纬度查找</DialogTitle>;
}

export function ReturnLocationPicker({isOpen,initialCityName='当前坐标',initialLatitude:latitudeInput,initialLongitude:longitudeInput,initialZone='+08:00',applySelectedZone=false,coordinatesOnly=false,resetOnReopen=false,timeZoneDate,onConfirm,onCancel}:CityPickerModalProps){
 const initialLatitude=latitudeInput ?? (applySelectedZone ? NaN : 39.9);
 const initialLongitude=longitudeInput ?? (applySelectedZone ? NaN : 116.4);
 // GeoCoordModal keeps its record on cancel, clears it on confirmation, and
 // only replaces it on open when the supplied latitude is truthy.
 const hasInitialLocation=applySelectedZone ? Number.isFinite(initialLatitude) && Number.isFinite(initialLongitude) : !!initialLatitude;
 const record=useRef<SelectedLocation|null>(hasInitialLocation?{city:initialCityName,fullName:initialCityName,latitude:initialLatitude,longitude:initialLongitude,zone:initialZone}:null);
 const [candidate,setCandidate]=useState<SelectedLocation|null>(record.current);
 // Confirmation clears the editable record, but the exiting sheet still needs its last visual.
 const [exitCandidate,setExitCandidate]=useState<SelectedLocation|null>(null);
 const [query,setQuery]=useState('');
 const [cityQuery,setCityQuery]=useState('');
 const [zoneOverride,setZoneOverride]=useState<string|null>(null);
 const [manualLat,setManualLat]=useState(record.current?String(record.current.latitude):''),[manualLon,setManualLon]=useState(record.current?String(record.current.longitude):'');
 const [manualError,setManualError]=useState('');
 const [full,setFull]=useState<unknown[]|null>(null);
 const [presented,setPresented]=useState(isOpen);
 const sheet=useRef<HTMLDivElement>(null),popup=useRef<HTMLDivElement>(null),offset=useRef({x:0,y:0}),stopDrag=useRef<()=>void>(()=>{});
 useLayoutEffect(()=>{if(isOpen&&resetOnReopen){offset.current={x:0,y:0};if(sheet.current)sheet.current.style.transform='translate(0px,0px)';}},[isOpen,resetOnReopen]);
 useEffect(()=>{if(isOpen)setPresented(true);},[isOpen]);
 useEffect(()=>{if(!isOpen)return;return()=>stopDrag.current();},[isOpen]);
 useLayoutEffect(()=>{if(!isOpen)return;
  setExitCandidate(null);
  if(hasInitialLocation)record.current={city:initialCityName,fullName:initialCityName,latitude:initialLatitude,longitude:initialLongitude,zone:initialZone};
  else if(resetOnReopen)record.current=null;
  const next=record.current;setCandidate(next);setManualLat(next?String(next.latitude):'');setManualLon(next?String(next.longitude):'');setQuery('');setCityQuery('');setZoneOverride(null);setManualError('');
 },[isOpen,initialCityName,initialLatitude,initialLongitude,initialZone,hasInitialLocation,resetOnReopen]);
 useEffect(()=>{if(!isOpen)return;const timer=setTimeout(()=>setCityQuery(query),180);return()=>clearTimeout(timer);},[query,isOpen]);
 useEffect(()=>{if(!isOpen||full)return;let active=true;import('./cities/citiesFull.json?raw').then(data=>{const parsed:unknown=JSON.parse(data.default);if(active&&Array.isArray(parsed))setFull(parsed);}).catch(()=>{});return()=>{active=false;};},[isOpen,full]);
 const hasPresentation=isOpen||presented;
 const results=useMemo(()=>!hasPresentation?[]:cityQuery.trim()?searchCities(cityQuery,[cities,...(full?[full]:[])],trad,80):cities.map(c=>toCityItem(enrichCity(c))),[hasPresentation,cityQuery,full]);
 const select=(latitude:number,longitude:number,name:string,updateManual:boolean)=>{
  setExitCandidate(null);
  const next={city:name,fullName:name,latitude,longitude,zone:initialZone};record.current=next;setCandidate(next);
  if(applySelectedZone){setManualError('');setZoneOverride(null);}
  if(updateManual){setManualLat(String(latitude));setManualLon(String(longitude));}
 };
 const apply=()=>{const lat=Number(manualLat),lon=Number(manualLon);
  if(applySelectedZone&&(!manualLat.trim()||!manualLon.trim()||!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180)){setManualError('请输入有效经纬度：纬度 −90 至 90，经度 −180 至 180。');return;}
  if(Number.isFinite(lat)&&Number.isFinite(lon))select(lat,lon,'',true);};
 const visibleCandidate=isOpen?candidate:exitCandidate??candidate;
 const zoneInfo=useMemo(()=>hasPresentation&&visibleCandidate?dstAwareZoneAt(visibleCandidate.latitude,visibleCandidate.longitude,timeZoneDate||today()):null,[hasPresentation,visibleCandidate?.latitude,visibleCandidate?.longitude,timeZoneDate]);
 const cancel=()=>{setExitCandidate(null);onCancel();};
 const confirm=()=>{if(applySelectedZone&&(!record.current||manualError))return;const selected=record.current??{city:'',fullName:'',latitude:0,longitude:0,zone:initialZone};setExitCandidate(candidate);record.current=null;setCandidate(null);
  onConfirm(applySelectedZone?{...selected,zone:zoneOverride||zoneInfo?.offset||selected.zone}:selected);};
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
   element.style.transform=`translate(${x}px,${y}px)`;
  };
  const stop=()=>{document.removeEventListener('mousemove',move);document.removeEventListener('mouseup',stop);stopDrag.current=()=>{};};
  stopDrag.current=stop;
  document.addEventListener('mousemove',move);
  document.addEventListener('mouseup',stop);
  event.preventDefault();
 };
 return <Dialog open={isOpen} onOpenChange={open=>{if(!open)cancel();}} onOpenChangeComplete={open=>{if(!open){setPresented(false);if(resetOnReopen)setFull(null);}}}><DialogPortal>
 <div className="wheel-picker-modal-overlay return-location-overlay">
  <DialogOverlay unstyled className="return-location-backdrop"/>
  <DialogPopup ref={popup} className="return-location-dialog" aria-label={applySelectedZone?"地点选择":"返照地点选择"}>
  <div ref={sheet} className="wheel-picker-modal-sheet return-location-sheet" style={{transform:`translate(${offset.current.x}px,${offset.current.y}px)`}}>
   <div className="return-location-header"><ReturnLocationTitle onStartDrag={startDrag}/><ShadcnButton unstyled type="button" aria-label="关闭地点选择" onClick={cancel}>×</ShadcnButton></div>
   <div className="return-location-content">
    <div className="return-location-summary"><span>{visibleCandidate?`${dms(visibleCandidate.longitude,'E','W')} · ${dms(visibleCandidate.latitude,'N','S')}`:'尚未选择地点'}</span>{!coordinatesOnly&&<div className="return-location-zone">{visibleCandidate?<>{zoneInfo?.zone||'时区'} {zoneInfo?.dst&&!zoneOverride&&<span>夏令时</span>}{zoneInfo?.advisory==='cn-unified'&&!zoneOverride&&<span>官方 +08:00 · 当地惯用 +06:00 <ShadcnButton unstyled type="button" onClick={()=>setZoneOverride('+06:00')}>按当地</ShadcnButton></span>}<XQSelect ariaLabel="地点时区" className="return-location-zone-select" selectClassName="return-location-zone-trigger" portalContainer={popup} value={zoneOverride||zoneInfo?.offset||''} onChange={setZoneOverride} options={[{value:'',label:'时区'},...(!zoneOverride&&zoneInfo?.offset&&!zones.includes(zoneInfo.offset)?[{value:zoneInfo.offset,label:zoneInfo.offset,disabled:true}]:[]),...zones.map((z,i)=>({value:z,label:`UTC${z} ${zoneNames[i]}`}))]}/><ShadcnButton unstyled type="button" disabled={!zoneOverride} onClick={()=>setZoneOverride(null)}>自动</ShadcnButton></>:'选择地点后自动推算时区'}</div>}</div>
    <div className="return-location-body">
     <section className="return-location-side">
      <label htmlFor="return-city-search">城市快搜</label>
      <Combobox<{name:string;region:string;lat:number;lng:number}> inline open items={results} value={null} inputValue={query}
       filter={null} itemToStringLabel={city=>city.name}
       onInputValueChange={(value,details)=>{if(details.reason==='input-change'||details.reason==='input-clear')setQuery(value);}}
       onValueChange={city=>{if(city)select(city.lat,city.lng,city.name,true);}}>
       <div className="return-city-search"><ComboboxInput unstyled id="return-city-search" aria-label="搜索城市地区" placeholder="搜城市（简繁 / 拼音 / 首字母 / 英文 / 地区）"/>{query&&<ShadcnButton unstyled type="button" aria-label="清除城市搜索" onClick={()=>setQuery('')}>×</ShadcnButton>}</div>
       <ComboboxList unstyled className="return-location-cities">{results.length?results.map((city,i)=><ComboboxItem unstyled nativeButton render={<button type="button"/>} value={city} key={`${city.name}-${city.lat}-${city.lng}-${i}`}><span>{city.name}</span><small>{city.region}</small></ComboboxItem>):<p>无匹配城市，可用地图或下方手输</p>}</ComboboxList>
      </Combobox>
      <span>手输经纬度（GPS 十进制）</span>
      <div className="return-location-manual"><ShadcnInput unstyled aria-label="手输经度" placeholder="经度" value={manualLon} onChange={e=>setManualLon(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')apply();}}/><ShadcnInput unstyled aria-label="手输纬度" placeholder="纬度" value={manualLat} onChange={e=>setManualLat(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')apply();}}/><ShadcnButton unstyled type="button" onClick={apply}>应用</ShadcnButton></div>
      {manualError&&<p role="alert">{manualError}</p>}
     </section>
     <section className="return-location-map"><ReturnLocationMap latitude={visibleCandidate?.latitude??39.9} longitude={visibleCandidate?.longitude??116.39} onSelect={point=>select(point.latitude,point.longitude,point.name,false)}/></section>
    </div>
   </div>
   <div className="return-location-footer"><ShadcnButton unstyled type="button" onClick={cancel}>取消</ShadcnButton><ShadcnButton unstyled type="button" disabled={applySelectedZone&&(!visibleCandidate||!!manualError)} onClick={confirm}>确定</ShadcnButton></div>
  </div>
  </DialogPopup>
 </div>
 </DialogPortal></Dialog>;
}
