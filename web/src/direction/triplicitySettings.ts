import {DIRECTED_FIGURES_SETTINGS_EVENT} from './directedFigureSettings';
export type TriplicityDivision='thirds'|'halves';
export type TriplicitySystem='Dorothean'|'Ptolemaic'|'PtolemaicWaterVariant';
export type TriplicitySettings={division:TriplicityDivision;lifespan:number};
const key='horosa.direction.settings.v1';
const validDivision=(value:unknown):value is TriplicityDivision=>value==='thirds'||value==='halves';
const validLifespan=(value:unknown):value is number=>typeof value==='number'&&Number.isFinite(value)&&value>=30&&value<=120;

function readValues():Record<string,unknown>{
 try{
  const raw=localStorage.getItem(key),value=raw?JSON.parse(raw)?.values:null;
  return value&&typeof value==='object'&&!Array.isArray(value)?value:{};
 }catch{return {};}
}
export function loadTriplicitySettings():TriplicitySettings{
 const value=readValues();
 return {division:validDivision(value.triplicityDivision)?value.triplicityDivision:'thirds',
  lifespan:validLifespan(value.triplicityLifespan)?value.triplicityLifespan:75};
}
export function saveTriplicitySetting(field:keyof TriplicitySettings,value:TriplicityDivision|number):void{
 if(field==='division'?!validDivision(value):!validLifespan(value))return;
 const name=field==='division'?'triplicityDivision':'triplicityLifespan';
 try{localStorage.setItem(key,JSON.stringify({v:1,values:{...readValues(),[name]:value}}));window.dispatchEvent(new Event(DIRECTED_FIGURES_SETTINGS_EVENT));}catch{/* Current UI state remains usable without storage. */}
}
