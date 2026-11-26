import {useSyncExternalStore} from 'react';
import {GLOBAL_SETTINGS_EVENT,GLOBAL_SETUP_STORAGE_KEY,readRawGlobalSetup} from '../../shell/globalSettings';

export function readAstroMeaning(){
 const value=readRawGlobalSetup().showAstroMeaning;
 return value===1||value===true;
}
export function writeAstroMeaning(enabled:boolean){
 try{localStorage.setItem(GLOBAL_SETUP_STORAGE_KEY,JSON.stringify({...readRawGlobalSetup(),showAstroMeaning:enabled?1:0}));}catch{/* Storage may be unavailable. */}
 if(typeof window!=='undefined')window.dispatchEvent(new Event(GLOBAL_SETTINGS_EVENT));
}
function subscribe(update:()=>void){
 if(typeof window==='undefined')return ()=>{};
 window.addEventListener(GLOBAL_SETTINGS_EVENT,update);
 window.addEventListener('storage',update);
 return ()=>{window.removeEventListener(GLOBAL_SETTINGS_EVENT,update);window.removeEventListener('storage',update);};
}
export function useAstroMeaning(){return useSyncExternalStore(subscribe,readAstroMeaning,()=>false);}
