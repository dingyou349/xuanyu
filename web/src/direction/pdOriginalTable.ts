import {getCelestialGlyph,PD_ASPECT_GLYPHS} from './directionConstants';
import type {PdEventRow} from './primaryDirectionEngine';
import {parsePrimaryStarPoint} from './primaryStarPoint';

// AstroPrimaryDirection.js: only bodies present in the displayed row set
// are offered; the same union is used for both star columns.
const FILTER_BODIES=['Sun','Moon','Mercury','Venus','Mars','Jupiter','Saturn',
 'Uranus','Neptune','Pluto','North Node','South Node','Dark Moon','Purple Clouds',
 'Syzygy','Pars Fortuna','Intp_Apog','Intp_Perg','Chiron','Pholus','Ceres',
 'Pallas','Juno','Vesta','LifeMasterDeg74','Asc','MC','Vertex'];
export const PD_PROM_FILTER_EXTRA=[
 {label:'☌ 合相',value:'ASP:0'}, {label:'✶ 六合 60°',value:'ASP:60'},
 {label:'□ 刑 90°',value:'ASP:90'}, {label:'△ 拱 120°',value:'ASP:120'},
 {label:'☍ 冲 180°',value:'ASP:180'}, {label:'右相位',value:'HAND:dexter'},
 {label:'左相位',value:'HAND:sinister'}, {label:'映点/反映点',value:'TYPE:anti'},
 {label:'平行族',value:'TYPE:par'}, {label:'界分界',value:'TYPE:term'},
 {label:'宫始点',value:'TYPE:cusp'}, {label:'恒星',value:'TYPE:star'},
 {label:'阿拉伯点',value:'TYPE:lot'},
];
function baseId(id:string){
 const parts=id.split('_');
 return parts.length<3?id:parts.slice(1,-1).join('_').trim();
}
export function primaryStarFilterOptions(rows:PdEventRow[]){
 const keys=new Set(rows.flatMap(r=>[baseId(r.promittorId),baseId(r.significatorId)]));
 return FILTER_BODIES.filter(body=>keys.has(body)).map(body=>({value:body,label:primarySymbolText(body)}));
}
/** An antd column uses OR within its selected values, AND across columns. */
export function primaryColumnMatch(value:string,id:string){
 const parts=id.split('_'),star=parsePrimaryStarPoint(id);
 const prefix=star?.head||parts[0],aspect=star?.degree??Number(parts.length>=3?parts[2]:0);
 if(value.startsWith('ASP:')){
  const want=Number(value.slice(4));
  return want===0||want===180?prefix==='N'&&aspect===want:
   (prefix==='D'||prefix==='S')&&aspect===want;
 }
 if(value==='HAND:dexter')return prefix==='D';
 if(value==='HAND:sinister')return prefix==='S';
 if(value==='TYPE:anti')return prefix==='A'||prefix==='C';
 if(value==='TYPE:par')return ['PD','PC','MP','RP'].includes(prefix);
 if(value==='TYPE:term')return prefix==='T';
 if(value==='TYPE:cusp')return prefix==='HC';
 if(value==='TYPE:star')return !!star;
 if(value==='TYPE:lot')return prefix==='LT';
 return id.includes(value);
}

function primarySymbolText(body:string){
 return body==='Vertex'?'宿命点':getCelestialGlyph(body);
}
function bodyText(body:string){
 if(body==='Syzygy')return '产前朔望';
 if(body==='Spirit')return '精神点';
 const cusp=/^Cusp(\d+)$/.exec(body);
 if(cusp)return `第 ${cusp[1]} 宫头`;
 if(body.startsWith('Pars ')&&body!=='Pars Fortuna')return `${body.slice(5)} 点`;
 return primarySymbolText(body);
}
/** Body tokens in the source's semantic label, in visual order. */
export function primarySourceBodies(id:string):string[]{
 if(parsePrimaryStarPoint(id))return [];
 const [prefix,body='',third='0']=id.split('_');
 if(prefix==='T')return [third,body];
 if(['D','S','A','C','PD','PC','MP','RP'].includes(prefix))return [body];
 if(prefix==='N'&&third!=='0')return [body];
 if(prefix==='N'&&body!=='Syzygy'&&body!=='Spirit'&&!/^Cusp\d+$/.test(body)
  &&(!body.startsWith('Pars ')||body==='Pars Fortuna'))return [body];
 return [];
}
/** Source table renders the semantic text once, for either role. */
export function primarySourceText(id:string){
 const star=parsePrimaryStarPoint(id);
 if(star){
  const suffix=star.degree?` 的${star.degree}度${star.head==='D'?'右':star.head==='S'?'左':''}相位处`:'';
  return `恒星·${star.name}${suffix}`;
 }
 const parts=id.split('_'),prefix=parts[0],body=parts[1]||'',third=parts[2]||'0';
 const glyph=primarySymbolText(body),aspect=PD_ASPECT_GLYPHS[Number(third)]||'';
 if(prefix==='N')return third==='0'?bodyText(body):`${glyph} 的 ${aspect}${third} 度相位处`;
 if(prefix==='D'||prefix==='S')return `${glyph} 的 ${aspect}${third} 度${prefix==='D'?'右':'左'}相位处`;
 if(prefix==='A'||prefix==='C')return `${glyph} 的${prefix==='A'?'映点':'反映点'}`;
 if(prefix==='T')return `${primarySymbolText(third)} 的 ${glyph} 界`;
 if(prefix==='PD'||prefix==='PC')return `${glyph} 的${prefix==='PD'?'平行点':'反平行点'}`;
 if(prefix==='MP'||prefix==='RP'){
  const axis:Record<string,string>={'0':'MC','90':'ASC','180':'IC','270':'DSC'};
  return `${glyph} 的${prefix==='MP'?'世界平行':'急动平行'}·${axis[third]||third}`;
 }
 if(prefix==='LT')return `${body.replace(/^Pars /,'')} 点`;
 if(prefix==='HC')return `第 ${/^Cusp(\d+)$/.exec(body)?.[1]||body} 宫头`;
 return id;
}
