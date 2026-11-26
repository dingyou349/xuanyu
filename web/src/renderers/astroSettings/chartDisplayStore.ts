import {useSyncExternalStore} from 'react';

// Reference chart-display bit values shared by natal and predictive views.
export const CHART_DISPLAY_KEY='horosa.astro.chartDisplay';
export const CHART_DISPLAY_EVENT='horosa:astro-chart-display-changed';
export const DISPLAY_PLANETS=1;
export const DISPLAY_ASPECTS=2;
export const DISPLAY_SU27=4;
export const DISPLAY_TRIPLICITY=8;
export const DISPLAY_COLOR_WITH_SIGN=16;
export const DISPLAY_HOUSE_DEGREES=32;
export const DISPLAY_ANGLE_LINES=128;
export const DISPLAY_TEXT_FORWARD=256;
export const DISPLAY_SIGN_RULERS=512;
export const DISPLAY_TERMS=1024;
export const DISPLAY_OUTER_TICKS=2048;
export const DISPLAY_INNER_TICKS=4096;
export const DISPLAY_PLANET_DEGREES=8192;
export const DISPLAY_GLYPH_ONLY=33554432;
export const DISPLAY_OUTER_ASPECTS=16384;
export const DISPLAY_SU28_TEXT=32768;
export const DISPLAY_ANGULAR_TRIAD=4194304;
export const DISPLAY_CENTER_HOURS=8388608;
export const DISPLAY_CENTER_RAMC=16777216;
const DEFAULT_DISPLAY=[1,2,16,32,128,8192,256];

export function readChartDisplay():number[]{
 try{const raw=localStorage.getItem(CHART_DISPLAY_KEY);if(raw!==null){const parsed=JSON.parse(raw);if(Array.isArray(parsed)&&parsed.every(x=>Number.isInteger(x)&&x>0))return parsed;}}catch{}
 return [...DEFAULT_DISPLAY];
}
export function writeChartDisplay(flags:number[]){
 try{localStorage.setItem(CHART_DISPLAY_KEY,JSON.stringify(flags));window.dispatchEvent(new Event(CHART_DISPLAY_EVENT));}catch{}
}
export function updateChartDisplay(flag:number,enabled:boolean,remove:number[]=[]){
 const next=readChartDisplay().filter(x=>x!==flag&&!remove.includes(x));
 if(enabled)next.push(flag);
 writeChartDisplay(next);
}
export function showChartDegrees(flags:number[]){return flags.includes(DISPLAY_PLANET_DEGREES)&&!flags.includes(DISPLAY_GLYPH_ONLY);}

function subscribeChartDisplay(update:()=>void){
 if(typeof window==='undefined')return ()=>{};
 window.addEventListener(CHART_DISPLAY_EVENT,update);window.addEventListener('storage',update);
 return ()=>{window.removeEventListener(CHART_DISPLAY_EVENT,update);window.removeEventListener('storage',update);};
}
function displayMask(flags:number[]){return flags.reduce((mask,flag)=>mask|flag,0);}
function readDisplayMask(){return displayMask(readChartDisplay());}
export function useChartDisplayMask(){
 return useSyncExternalStore(subscribeChartDisplay,readDisplayMask,()=>displayMask(DEFAULT_DISPLAY));
}
