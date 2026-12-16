import {useEffect,useState} from 'react';
import {CHART_DISPLAY_EVENT,readChartDisplay,useChartDisplayMask} from '../renderers/astroSettings/chartDisplayStore';
// @ts-expect-error source JS module
import {DEFAULT_OBJECTS,DEFAULT_LOTS} from '../renderers/astroClassical/astroConst';

export const ASTRO_ASPECT_CHOICES = [
 { id: 'Asp0', degree: 0, glyph: '☌', name: '合' },
 { id: 'Asp60', degree: 60, glyph: '⚹', name: '六合' },
 { id: 'Asp90', degree: 90, glyph: '□', name: '刑' },
 { id: 'Asp120', degree: 120, glyph: '△', name: '拱' },
 { id: 'Asp180', degree: 180, glyph: '☍', name: '冲' },
 { id: 'Asp45', degree: 45, glyph: '∠', name: '半刑' },
] as const;
const DEFAULT_ASPECTS = ASTRO_ASPECT_CHOICES.slice(0, 5).map(({ id }) => id);

export function writeChartObjectSelection(key: string, ids: string[]) {
 try {
  localStorage.setItem(key, JSON.stringify(ids));
  window.dispatchEvent(new Event('xuanyu:astro-visible-stars-changed'));
 } catch { /* Keep the last persisted selection if storage is unavailable. */ }
}

export const writeChartAspectSelection = (aspects: string[]) => writeChartObjectSelection('aspects', aspects);

function selection(key:string,fallback:string[]):string[]{
 try{const raw=localStorage.getItem(key);if(raw!==null){const value=JSON.parse(raw);if(Array.isArray(value)&&value.every(x=>typeof x==='string'))return value;}}catch{}
 return [...fallback];
}
export function useAstroChartDisplay(){
 const read=()=>({planets:selection('xuanyu.astro.visibleStars',DEFAULT_OBJECTS),lots:selection('xuanyu.astro.visibleLots',DEFAULT_LOTS),aspects:selection('aspects',DEFAULT_ASPECTS),flags:readChartDisplay()});
 const [state,setState]=useState(read);
 useChartDisplayMask();
 useEffect(()=>{const update=()=>setState(read());window.addEventListener('storage',update);window.addEventListener('xuanyu:astro-visible-stars-changed',update);window.addEventListener(CHART_DISPLAY_EVENT,update);return()=>{window.removeEventListener('storage',update);window.removeEventListener('xuanyu:astro-visible-stars-changed',update);window.removeEventListener(CHART_DISPLAY_EVENT,update);};},[]);
 return state;
}
