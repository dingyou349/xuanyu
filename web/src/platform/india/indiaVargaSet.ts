import {createSharedPageSettingsStore} from '../sharedPageSettingsStore';

// Starque 3.14 components/astro/indiaMain/optionState.js, VARGA_GRID_OPTIONS.
export const INDIA_VARGA_GRID_OPTIONS = [
  [1,'命盘'],[2,'财产'],[3,'兄妹'],[4,'资质'],[5,'世俗'],[6,'疾病'],[7,'子嗣'],[8,'困难'],
  [9,'合作'],[10,'事业'],[11,'增长'],[12,'父辈'],[16,'座驾'],[20,'灵魂'],[24,'教育'],
  [27,'生命'],[30,'厄运'],[40,'母系'],[45,'父系'],[60,'业力'],
].map(([fractal,name])=>({fractal:Number(fractal),name:String(name)}));
export const INDIA_VARGA_GRID_DEFAULT = [1,9,10,12];
export const INDIA_VARGA_GRID_MAX = 4;
export function normalizeIndiaVargaSet(value:unknown):number[]{
  const allowed=new Set(INDIA_VARGA_GRID_OPTIONS.map(v=>v.fractal));
  const selected=Array.isArray(value)?[...new Set(value.filter((n):n is number=>typeof n==='number'&&allowed.has(n)))].slice(0,INDIA_VARGA_GRID_MAX):[];
  return selected.length?selected:INDIA_VARGA_GRID_DEFAULT.slice();
}
export const indiaVargaSetStore=createSharedPageSettingsStore<{fractals:number[]}>('horosa.india.varga-set.v1',{
  fractals:{label:'并列分盘',type:'list',def:INDIA_VARGA_GRID_DEFAULT,oneOf:INDIA_VARGA_GRID_OPTIONS.map(v=>v.fractal)},
});
export function saveIndiaVargaSet(value:unknown){return indiaVargaSetStore.save({fractals:normalizeIndiaVargaSet(value)}).fractals;}
