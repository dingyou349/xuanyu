import {useEffect,useMemo,useState} from 'react';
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

export function writeChartAspectSelection(aspects: string[]) {
 try {
  localStorage.setItem('aspects', JSON.stringify(aspects));
  window.dispatchEvent(new Event('horosa:astro-visible-stars-changed'));
 } catch { /* Keep the last persisted selection if storage is unavailable. */ }
}

function selection(key:string,fallback:string[]):string[]{
 try{const raw=localStorage.getItem(key);if(raw!==null){const value=JSON.parse(raw);if(Array.isArray(value)&&value.every(x=>typeof x==='string'))return value;}}catch{}
 return [...fallback];
}
export function useAstroChartDisplay(){
 const read=()=>({planets:selection('horosa.astro.visibleStars',DEFAULT_OBJECTS),lots:selection('horosa.astro.visibleLots',DEFAULT_LOTS),aspects:selection('aspects',DEFAULT_ASPECTS)});
 const [state,setState]=useState(read);
 const mask=useChartDisplayMask();
 const flags=useMemo(()=>readChartDisplay(),[mask]);
 useEffect(()=>{const update=()=>setState(read());window.addEventListener('storage',update);window.addEventListener('horosa:astro-visible-stars-changed',update);window.addEventListener(CHART_DISPLAY_EVENT,update);return()=>{window.removeEventListener('storage',update);window.removeEventListener('horosa:astro-visible-stars-changed',update);window.removeEventListener(CHART_DISPLAY_EVENT,update);};},[]);
 return {...state,flags};
}
