import {useSyncExternalStore} from 'react';
import {GLOBAL_SETTINGS_EVENT,GLOBAL_SETUP_STORAGE_KEY,readRawGlobalSetup} from '../../shell/globalSettings';

export const WHEEL_ART_OPTIONS=[
 {value:'classic',label:'经典圆盘'},
 {value:'hellenistic',label:'希腊盘'},
 {value:'medieval',label:'中世纪盘'},
 {value:'northIndian',label:'北印度盘'},
 {value:'southIndian',label:'南印度盘'},
] as const;
export type SharedWheelArt=typeof WHEEL_ART_OPTIONS[number]['value'];
export type SharedRingStyle='current'|'original';

export function readWheelArt():SharedWheelArt{
 const value=readRawGlobalSetup().wheelArt;
 return WHEEL_ART_OPTIONS.some(option=>option.value===value)?value as SharedWheelArt:'classic';
}
export function writeWheelArt(value:SharedWheelArt){
 const wheelArt=WHEEL_ART_OPTIONS.some(option=>option.value===value)?value:'classic';
 try{localStorage.setItem(GLOBAL_SETUP_STORAGE_KEY,JSON.stringify({...readRawGlobalSetup(),wheelArt}));}catch{/* storage may be unavailable */}
 if(typeof window!=='undefined')window.dispatchEvent(new Event(GLOBAL_SETTINGS_EVENT));
}
export function readRingStyle():SharedRingStyle{
 return readRawGlobalSetup().chartStyle==='original'?'original':'current';
}
export function writeRingStyle(value:SharedRingStyle){
 const chartStyle=value==='original'?'original':'current';
 try{localStorage.setItem(GLOBAL_SETUP_STORAGE_KEY,JSON.stringify({...readRawGlobalSetup(),chartStyle}));}catch{/* storage may be unavailable */}
 if(typeof window!=='undefined')window.dispatchEvent(new Event(GLOBAL_SETTINGS_EVENT));
}
function subscribe(update:()=>void){
 if(typeof window==='undefined')return ()=>{};
 window.addEventListener(GLOBAL_SETTINGS_EVENT,update);window.addEventListener('storage',update);
 return ()=>{window.removeEventListener(GLOBAL_SETTINGS_EVENT,update);window.removeEventListener('storage',update);};
}
export function useWheelArt():SharedWheelArt{return useSyncExternalStore(subscribe,readWheelArt,()=> 'classic' as const);}
export function useRingStyle():SharedRingStyle{return useSyncExternalStore(subscribe,readRingStyle,()=> 'current' as const);}
