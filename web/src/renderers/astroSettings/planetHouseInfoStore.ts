import {useSyncExternalStore} from 'react';
import {GLOBAL_SETTINGS_EVENT,GLOBAL_SETUP_STORAGE_KEY,readRawGlobalSetup} from '../../shell/globalSettings';

export function readPlanetHouseInfo(){
 const value=readRawGlobalSetup().showPlanetHouseInfo;
 return value===1||value===true;
}
export function writePlanetHouseInfo(enabled:boolean){
 try{localStorage.setItem(GLOBAL_SETUP_STORAGE_KEY,JSON.stringify({...readRawGlobalSetup(),showPlanetHouseInfo:enabled?1:0}));}catch{/* optional storage */}
 if(typeof window!=='undefined')window.dispatchEvent(new Event(GLOBAL_SETTINGS_EVENT));
}
function subscribePlanetHouseInfo(update:()=>void){
 if(typeof window==='undefined')return ()=>{};
 window.addEventListener(GLOBAL_SETTINGS_EVENT,update);window.addEventListener('storage',update);
 return ()=>{window.removeEventListener(GLOBAL_SETTINGS_EVENT,update);window.removeEventListener('storage',update);};
}
export function usePlanetHouseInfo(){
 return useSyncExternalStore(subscribePlanetHouseInfo,readPlanetHouseInfo,()=>false);
}
