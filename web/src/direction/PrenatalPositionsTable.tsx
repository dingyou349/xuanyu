import { Table as SharedTable } from "@/components/ui/table";
import type {ReactNode} from 'react';
import {fmtDegree} from '../ai/original/astro/astroExtraFmt';
// @ts-expect-error Reference text map is a vendored JavaScript module.
import {AstroTxtMsg} from '../renderers/astroClassical/astroText';

const ORDER=['Sun','Moon','Mercury','Venus','Mars','Jupiter','Saturn','Uranus','Neptune','Pluto','North Node','Asc','MC'];

type Point={id?:string;sign?:string|null;signlon?:number|string|null;lon?:number|string|null;house?:string|number|null;lonspeed?:number|string|null};
function position(point:Point){
 if(!point.sign)return '—';
 const degree=point.signlon??(point.lon==null||point.lon===''?null:Number(point.lon)%30);
 if(degree==null||degree===''||!Number.isFinite(Number(degree)))return '—';
 return fmtDegree({...point,signlon:degree});
}
function houseLabel(house:Point['house']){
 const match=String(house??'').trim().match(/^(?:House\s*)?(\d{1,2})$/i);
 const number=match?Number(match[1]):0;
 return number>=1&&number<=12?`${number} 宫`:'—';
}
function retrograde(value:Point['lonspeed']){
 if(value==null||value==='')return '—';
 const speed=Number(value);
 return Number.isFinite(speed)&&speed<0?'逆':'—';
}

/** 以与朔望盘相同的结果显示参考端的星体顺序，不从本命盘补值。 */
export function PrenatalPositionsTable({objects,symbol}:{objects:Point[];symbol:(id:string)=>ReactNode}){
 const byId=new Map(objects.filter(item=>item?.id).map(item=>[item.id,item]));
 const rows=ORDER.map(id=>byId.get(id)).filter((item):item is Point=>!!item&&item.sign!==undefined);
 if(!rows.length)return null;
 return <section className="prenatal-card" aria-label="朔望盘位置详情">
  <h3>朔望盘位置</h3><p>左图那一刻各星的座度、宫位与逆行</p>
  <SharedTable density="compact" className="horosa-pd-pixel-table" aria-label="朔望盘位置">
   <thead><tr><th scope="col">点</th><th scope="col">位置</th><th scope="col">宫</th><th scope="col">逆行</th></tr></thead>
   <tbody>{rows.map(item=><tr key={item.id}>
    <th scope="row">{symbol(item.id!)} {AstroTxtMsg[item.id!]||item.id}</th>
    <td>{position(item)}</td><td>{houseLabel(item.house)}</td>
    <td>{retrograde(item.lonspeed)}</td>
   </tr>)}</tbody>
  </SharedTable>
 </section>;
}
