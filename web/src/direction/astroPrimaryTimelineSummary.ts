// @ts-expect-error source JavaScript translation tables
import {AstroTxtMsg,AstroMsgCN} from '../renderers/astroClassical/astroText';
import type {PdEventRow} from './primaryDirectionEngine';
import {parsePrimaryStarPoint} from './primaryStarPoint';

/** Reference PDSphere's point short name, including meaningful parallel axes. */
export function primaryTimelinePointShort(id:string):string{
 const text=String(id||''),parts=text.split('_');
 const cn=(value:string)=>{
  if(value?.startsWith('House'))return `${value.slice(5)}宫`;
  const cusp=/^Cusp(\d+)$/.exec(value||'');
  if(cusp)return `第${cusp[1]}宫头`;
  if(value==='Syzygy')return '产前朔望';
  if(value==='Spirit')return '精神点';
  return (AstroTxtMsg as Record<string,string>)[value]||
   (AstroMsgCN as Record<string,string>)[value]||value||'';
 };
 const star=parsePrimaryStarPoint(text);
 if(star){
  const name=`★${cn(star.name)}`;
  if(star.head==='D')return `${name}右${star.degree}°`;
  if(star.head==='S')return `${name}左${star.degree}°`;
  return star.degree?`${name}${star.degree}°`:name;
 }
 if(parts.length<2)return text;
 const [prefix,body,third]=parts;
 if(prefix==='T')return `${cn(third)}的${cn(body)}界`;
 if(prefix==='A'||prefix==='C')return `${cn(body)}${prefix==='A'?'映点':'反映点'}`;
 if(prefix==='D'||prefix==='S')return `${cn(body)}${prefix==='D'?'右':'左'}${third}°`;
 if(prefix==='N')return third&&third!=='0'?`${cn(body)}${third}°`:cn(body);
 if(prefix==='PD'||prefix==='PC')return `${cn(body)}${prefix==='PD'?'平行点':'反平行点'}`;
 if(prefix==='MP'||prefix==='RP'){
  const axes:Record<string,string>={'0':'MC','90':'ASC','180':'IC','270':'DSC'};
  return `${cn(body)}${prefix==='MP'?'世平行':'急平行'}·${axes[third]||third}`;
 }
 if(prefix==='LT')return `${cn(body).replace(/^Pars /,'')}点`;
 if(prefix==='HC')return `第${/^Cusp(\d+)$/.exec(body||'')?.[1]||body}宫头`;
 return text;
}

/** A compact but complete text alternative for both chip and dot events. */
export function primaryTimelineRowSummary(row:Pick<PdEventRow,'degree'|'promittorId'|'significatorId'|'date'>):string{
 const abs=Math.abs(Number(row.degree));
 let arc=String(row.degree||'');
 if(Number.isFinite(abs)){
  let degree=Math.floor(abs),minute=Math.round((abs-degree)*60);
  if(minute>=60){degree++;minute=0;}
  arc=`${degree}°${String(minute).padStart(2,'0')}′`;
 }
 return `${Number(row.degree)<0?'逆向':'顺向'} ${arc} ${primaryTimelinePointShort(row.promittorId)} → ${primaryTimelinePointShort(row.significatorId)}${row.date?` · ${row.date}`:''}`;
}
