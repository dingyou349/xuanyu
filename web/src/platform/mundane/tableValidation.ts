import {civilYmdExists} from '../calendar/civilCalendar';
export type TableData=Record<string,unknown>;
export type TableSource={date:string;time:string;zone:string;lat:string|number;lon:string|number;[key:string]:unknown};
export const CLASSICAL_PLANETS=['Sun','Moon','Mercury','Venus','Mars','Jupiter','Saturn'];
const TABLE_POINTS=[...CLASSICAL_PLANETS,'North Node','South Node','Asc','MC','Desc','IC','Fortune','Spirit','Syzygy',
  'Uranus','Neptune','Pluto','Vertex','Antivertex','Pars Fortuna'];
export function validTableDate(value:unknown):string{
  const m=/^(-?\d{1,7})[-/](\d{1,2})[-/](\d{1,2})$/.exec(String(value??''));
  if(!m||!Number(m[1])||Math.abs(Number(m[1]))>1000000||!civilYmdExists(Number(m[1]),Number(m[2]),Number(m[3])))throw Error('日期无效或不存在');
  return `${Number(m[1])<0?'-':''}${String(Math.abs(Number(m[1]))).padStart(4,'0')}/${m[2]!.padStart(2,'0')}/${m[3]!.padStart(2,'0')}`;
}
const validTableTime=(v:unknown):v is string=>typeof v==='string'&&/^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(v);
export function tableStamp(v:unknown):boolean{
  if(typeof v!=='string')return false;const [d,t,...extra]=v.split(/[ T]/);
  try{return !extra.length&&!!validTableDate(d)&&validTableTime(t);}catch{return false;}
}
export function tableCoordinate(value:unknown,axis:'lat'|'lon'):number{
  const text=String(value??'').trim();const m=/^(\d{1,3})([nsew])(\d{1,2})(?::(\d{1,2}(?:\.\d+)?))?$/i.exec(text);
  let n:number;
  if(m){
    if(!(axis==='lat'?/[ns]/i:/[ew]/i).test(m[2]!)||Number(m[3])>=60||Number(m[4]||0)>=60)throw Error('地点经纬度无效');
    n=(Number(m[1])+Number(m[3])/60+Number(m[4]||0)/3600)*(/[sw]/i.test(m[2]!)?-1:1);
  }else if(/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(text))n=Number(text);
  else throw Error('缺少有效地点经纬度');
  if(!Number.isFinite(n)||Math.abs(n)>(axis==='lat'?90:180))throw Error('地点经纬度超出范围');return n;
}
/** Validate the actual clock and location; never fill missing source fields. */
export function tableSource(input:TableData):TableSource{
  const opts=input.options&&typeof input.options==='object'&&!Array.isArray(input.options)?(input.options as TableData):{};
  const p:TableData={...opts,...input},birth=String(p.birth??'').split(/[ T]/);
  if(p.ad!==undefined&&p.ad!==null&&![1,0,-1].includes(Number(p.ad)))throw Error('纪年无效');
  let rawDate=String(p.date??birth[0]??'');
  if((Number(p.ad)===0&&p.ad!=null||Number(p.ad)===-1)&&!rawDate.startsWith('-'))rawDate=`-${rawDate}`;
  const date=validTableDate(rawDate);
  const time=p.time??birth[1],zone=String(p.zone??''),z=/^([+-])(\d{2}):(\d{2})$/.exec(zone);
  if(!validTableTime(time)||!z||Number(z[2])>14||Number(z[3])>59||Number(z[2])===14&&Number(z[3])!==0)throw Error('缺少有效时间或时区');
  const lat=p.latitude??p.lat,lon=p.longitude??p.lon;tableCoordinate(lat,'lat');tableCoordinate(lon,'lon');
  return {date,time:time.length===5?`${time}:00`:time,zone,lat:lat as string|number,lon:lon as string|number};
}
/** Decimal archive coordinates and the page's DMS strings identify the same source. */
export function tableSourceKey(input:TableData):string{
  const p=tableSource(input);
  return JSON.stringify([p.date,p.time,p.zone,tableCoordinate(p.lat,'lat'),tableCoordinate(p.lon,'lon')]);
}
export const finite=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v);
export const integer=(v:unknown,lo=-1000000,hi=1000000):v is number=>finite(v)&&Number.isInteger(v)&&v>=lo&&v<=hi;
export const longitude=(v:unknown):v is number=>finite(v)&&v>=0&&v<360;
export const signIndex=(v:unknown):v is number=>integer(v,0,11);
export const text=(v:unknown):v is string=>typeof v==='string'&&v.length>0;
export const point=(v:unknown):v is string=>typeof v==='string'&&(TABLE_POINTS.includes(v)||/^House(?:[1-9]|1[0-2])$/.test(v)||/^Lot:/.test(v)||/^Star:/.test(v));
