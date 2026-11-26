import {DIRECTED_FIGURES_SETTINGS_EVENT} from './directedFigureSettings';
export type KeypointsMode='soul'|'body';
const key='horosa.direction.settings.v1';
function readValues():Record<string,unknown>{
 try{
  const raw=localStorage.getItem(key),value=raw?JSON.parse(raw)?.values:null;
  return value&&typeof value==='object'&&!Array.isArray(value)?value:{};
 }catch{return {};}
}
export function loadKeypointsMode():KeypointsMode{
 return readValues().keypointsMode==='body'?'body':'soul';
}
export function saveKeypointsMode(mode:KeypointsMode):void{
 if(mode!=='soul'&&mode!=='body')return;
 try{localStorage.setItem(key,JSON.stringify({v:1,values:{...readValues(),keypointsMode:mode}}));window.dispatchEvent(new Event(DIRECTED_FIGURES_SETTINGS_EVENT));}catch{/* Keep the choice in the mounted view. */}
}
