import {useSyncExternalStore} from 'react';
import {GLOBAL_SETTINGS_EVENT,GLOBAL_SETUP_STORAGE_KEY,readRawGlobalSetup} from '../../shell/globalSettings';

export type PlanetListStyle = 'full' | 'degreeOnly' | 'glyphOnly';
export function readPlanetListStyle():PlanetListStyle {
 const value=readRawGlobalSetup().planetListStyle;
 return value==='degreeOnly'||value==='glyphOnly'?value:'full';
}
export function readOnlyRulerExaltReception():boolean {
 const value=readRawGlobalSetup().showOnlyRulExaltReception;
 return value===1||value===true;
}
export function readVoidClassical():boolean {
 const value=readRawGlobalSetup().voidClassical;
 return value===1||value==='1'||value===true;
}
function writeField(key:string,value:unknown){
 try{localStorage.setItem(GLOBAL_SETUP_STORAGE_KEY,JSON.stringify({...readRawGlobalSetup(),[key]:value}));}catch{/* Storage may be unavailable. */}
 if(typeof window!=='undefined')window.dispatchEvent(new Event(GLOBAL_SETTINGS_EVENT));
}
export function writePlanetListStyle(value:PlanetListStyle){writeField('planetListStyle',value);}
export function writeOnlyRulerExaltReception(value:boolean){writeField('showOnlyRulExaltReception',value?1:0);}
export function writeVoidClassical(value:boolean){writeField('voidClassical',value?1:0);}
function subscribe(update:()=>void){
 if(typeof window==='undefined')return ()=>{};
 window.addEventListener(GLOBAL_SETTINGS_EVENT,update);window.addEventListener('storage',update);
 return ()=>{window.removeEventListener(GLOBAL_SETTINGS_EVENT,update);window.removeEventListener('storage',update);};
}
export function usePlanetListStyle():PlanetListStyle{return useSyncExternalStore(subscribe,readPlanetListStyle,()=> 'full');}
export function useOnlyRulerExaltReception(){return useSyncExternalStore(subscribe,readOnlyRulerExaltReception,()=>false);}
export function useVoidClassical(){return useSyncExternalStore(subscribe,readVoidClassical,()=>false);}
