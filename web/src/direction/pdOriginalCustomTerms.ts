/** Original WP-7 request-level bounds: 12 signs, 5 [star,width] per sign.
 * This is a transport / validation adapter, not a synthetic terms algorithm. */
import { asRecord, isRecord, type DirectionChartLike, type DirectionParamsLike } from './directionTypes';

export const PD_CUSTOM_TERMS_STORAGE='horosa.astro.customTerms.v1';
export const PD_CUSTOM_TERMS_EVENT='xuanyu:astro-custom-terms-changed';
const STAR_NAMES=new Set(['sun','moon','mercury','venus','mars','jupiter','saturn']);
export type PdCustomTerms = {day:unknown[];night:unknown[]|null};
function validTable(value:unknown):value is unknown[]{
  return Array.isArray(value)&&value.length===12&&value.every(row=>{
    if(!Array.isArray(row)||row.length!==5)return false;
    let sum=0;
    for(const cell of row){
      if(!Array.isArray(cell)||cell.length!==2||
         typeof cell[0]!=='string'||!STAR_NAMES.has(cell[0].trim().toLowerCase()))return false;
      const width=Number(cell[1]);
      if(cell[1]===null||cell[1]===''||!Number.isFinite(width)||width<=0)return false;
      sum+=width;
    }
    return Math.abs(sum-30)<1e-9;
  });
}
export function parsePdCustomTerms(input:string):PdCustomTerms {
  let obj: unknown;
  try{obj=JSON.parse(input);}catch{throw Error('自定义界表 JSON 格式不合法');}
  const rec = isRecord(obj) ? obj : undefined;
  const day=Array.isArray(obj)?obj:rec?.day;
  const night=Array.isArray(obj)?null:rec?.night??null;
  if(!validTable(day))throw Error('自定义界昼表需要12星座、每座5界且宽度合计30度');
  if(night!==null&&!validTable(night))
    throw Error('自定义界夜表需要12星座、每座5界且宽度合计30度');
  return {day,night};
}
export function readSavedPdCustomTerms(chart:DirectionChartLike,chartParams?:DirectionParamsLike):string {
  const chartRec = asRecord(chart);
  const resParams = asRecord(asRecord(chartRec.result).params);
  const ownParams = asRecord(chartRec.params);
  const cpRec = asRecord(chartParams);
  const p={...asRecord(resParams.options),...resParams,
    ...asRecord(ownParams.options),...ownParams,
    ...asRecord(cpRec.options),...cpRec};
  const saved={day:p.customTermsDay,night:p.customTermsNight??null};
  try{if(validTable(saved.day))return JSON.stringify(saved,null,2);}catch{}
  try{
    const raw=localStorage.getItem(PD_CUSTOM_TERMS_STORAGE);
    if(raw){const valid=parsePdCustomTerms(raw);return JSON.stringify(valid,null,2);}
  }catch{}
  return '';
}
export function savePdCustomTerms(terms:PdCustomTerms){
  try{
    const value=JSON.stringify(terms);
    const changed=localStorage.getItem(PD_CUSTOM_TERMS_STORAGE)!==value;
    localStorage.setItem(PD_CUSTOM_TERMS_STORAGE,value);
    if(changed&&typeof window!=='undefined')window.dispatchEvent(new Event(PD_CUSTOM_TERMS_EVENT));
  }
  catch{/* Local storage is optional; request still uses validated in-memory table. */}
}
