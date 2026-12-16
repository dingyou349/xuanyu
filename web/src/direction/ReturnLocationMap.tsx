import "@/components/picker-styles.css";
import { Input as ShadcnInput } from "@/components/ui/input";
import { Button as ShadcnButton } from "@/components/ui/button";
import { MapPin, Search } from "lucide-react";
import {useEffect,useId,useRef,useState} from 'react';
import {GPS} from './cities/gps.js';

type Location={latitude:number;longitude:number;name:string};
interface AmapLngLat { lat?: number | string; lng?: number | string; }
interface AmapClickEvent { lnglat?: AmapLngLat; }
interface AmapSelectEvent { poi?: { location?: AmapLngLat; name?: unknown }; }
interface AmapMarkerInstance { setPosition: (point: [number, number]) => void; }
interface AmapMapInstance {
 add: (marker: AmapMarkerInstance) => void;
 on: (event: string, handler: (event: AmapClickEvent) => void) => void;
 setZoom: (zoom: number) => void;
 setCenter: (point: [number, number]) => void;
 destroy: () => void;
}
interface AmapAutoCompleteInstance {
 output?: HTMLElement | null;
 on: (event: string, handler: (event: AmapSelectEvent) => void) => void;
 closeResult?: () => void;
 clearEvents?: () => void;
}
interface AmapApi {
 Map: new (container: HTMLElement, options: { zoom: number; center: [number, number] }) => AmapMapInstance;
 Marker: new (options: { position: [number, number] }) => AmapMarkerInstance;
 AutoComplete: new (options: { input: string }) => AmapAutoCompleteInstance;
 plugin: (plugins: string[], callback: () => void) => void;
}
const consentKey='horosa.map.consent.v1';
function hasConsent(){try{return localStorage.getItem(consentKey)==='1';}catch{return false;}}

/** Reference map uses GCJ-02 on screen, GPS for the selected location. */
export function ReturnLocationMap({latitude,longitude,onSelect}:{latitude:number;longitude:number;onSelect:(v:Location)=>void}){
 const [consented,setConsented]=useState(hasConsent);
 const [error,setError]=useState('');
 const [attempt,setAttempt]=useState(0);
 const container=useRef<HTMLDivElement>(null),mapRef=useRef<AmapMapInstance|null>(null),markerRef=useRef<AmapMarkerInstance|null>(null),selectRef=useRef(onSelect);
 const locationRef=useRef({latitude,longitude});
 const inputId=`return-map-${useId().replace(/[^a-zA-Z0-9_-]/g,'')}`;
 selectRef.current=onSelect;
 locationRef.current={latitude,longitude};
 useEffect(()=>{
  if(!consented)return;
  let canceled=false,instance:AmapMapInstance|null=null,autocomplete:AmapAutoCompleteInstance|null=null;
  setError('');
  (async()=>{
   const loader=await import('@amap/amap-jsapi-loader');
   let api:AmapApi;
   try{
    api=await loader.load({key:'6a8a4bc072c3c948bf85167b66b09bfd',version:'2.0',plugins:['AMap.AutoComplete']}) as AmapApi;
   }catch(error){
    // The SDK keeps a failed status until reset; do not tear down an already loaded API.
    if(!('AMap' in window)) (loader.default as typeof loader.default & {reset?:()=>void}).reset?.();
    throw error;
   }
   if(canceled||!container.current)return;
   const current=locationRef.current;
   const gcj=GPS.gcj_encrypt(current.latitude,current.longitude);
   instance=new api.Map(container.current,{zoom:11,center:[gcj.lon,gcj.lat]});
   mapRef.current=instance;
   const marker=new api.Marker({position:[gcj.lon,gcj.lat]});markerRef.current=marker;instance.add(marker);
   const select=(location:AmapLngLat|undefined,name:string)=>{
    const lat=Number(location?.lat),lng=Number(location?.lng);
    if(!Number.isFinite(lat)||!Number.isFinite(lng))return;
    const gps=GPS.gcj_decrypt_exact(lat,lng);
    selectRef.current({latitude:gps.lat,longitude:gps.lon,name});
   };
   instance.on('click',(event:AmapClickEvent)=>select(event.lnglat,''));
   api.plugin(['AMap.AutoComplete'],()=>{
    if(canceled)return;
    autocomplete=new api.AutoComplete({input:inputId});
    if(autocomplete?.output instanceof HTMLElement)autocomplete.output.style.zIndex='var(--xy-z-modal-menu)';
    autocomplete.on('select',(event:AmapSelectEvent)=>{if(!canceled&&event?.poi?.location){instance?.setZoom(13);select(event.poi.location,String(event.poi.name||''));}});
   });
  })().catch((e:unknown)=>{if(!canceled)setError(e instanceof Error?e.message:typeof e==='string'&&e?e:'网络连接失败');});
  return()=>{
   canceled=true;
   // The SDK appends its suggestion list to body, outside this component's DOM.
   autocomplete?.closeResult?.();autocomplete?.clearEvents?.();autocomplete?.output?.remove?.();
   if(instance)instance.destroy();mapRef.current=null;markerRef.current=null;
  };
 // The map instance is kept across location changes; the following effect recenters it.
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[consented,attempt,inputId]);
 useEffect(()=>{
  if(!mapRef.current)return;
  const gcj=GPS.gcj_encrypt(latitude,longitude),point:[number,number]=[gcj.lon,gcj.lat];
  markerRef.current?.setPosition(point);mapRef.current.setCenter(point);
 },[latitude,longitude]);
 const allow=()=>{try{localStorage.setItem(consentKey,'1');}catch{/* continue for this session */}setConsented(true);};
 return <div className="return-map-wrapper">
  <div className="return-map-search-wrap">
   <Search className="return-map-search-icon" size={14} aria-hidden="true"/>
   <ShadcnInput unstyled id={inputId} placeholder="在地图上搜索地名" aria-label="地图地址搜索" className="h-9 min-h-9 border-0 bg-transparent shadow-none max-md:text-[13.5px]"/>
  </div>
  {!consented?<div className="return-map-consent">
   <span className="return-map-consent-badge" aria-hidden="true"><MapPin size={20}/></span>
   <p>在线地图由第三方「高德地图」提供。继续使用将加载其在线服务，并向其服务器（位于中国境内）发送你的 IP 地址与地图交互请求；地图仅用于选取经纬度，本软件不向其发送你的命盘等其他数据。你也可以不使用地图，直接手动输入经纬度或搜索城市。</p>
   <ShadcnButton unstyled type="button" onClick={allow}>同意并加载地图</ShadcnButton>
   <span>本选择仅需确认一次；详见「关于」内的隐私政策。</span>
  </div>:<>
   {error&&<p className="return-map-error" role="alert">地图加载失败：{error} <ShadcnButton unstyled type="button" onClick={()=>setAttempt(x=>x+1)}>重试</ShadcnButton></p>}
   <div ref={container} className="return-map-canvas" aria-label="返照地点地图"/>
  </>}
 </div>;
}
