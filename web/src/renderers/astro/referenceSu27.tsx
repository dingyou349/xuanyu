import React from "react";
import { arc } from "d3";
import { CX, CY } from "./astroWheelMath";
import { LIST_SU, LIST_SU_RELATION, SU27 } from "./astroClassicalBridge";
import { asRecord } from "./astroTypes";

type SuHouse = { id: string; category: string; sixhouse?: string | null };
export type Su27Data = { byId: Map<string, SuHouse>; lifeIndex: number };

/** The category and life mansion belong to the actual chart, not a static guess. */
export function referenceSu27Data(source: unknown): Su27Data | null {
  const houses = asRecord(source).houses;
  if (!Array.isArray(houses) || houses.length !== 27) return null;
  const byId = new Map<string, SuHouse>();
  let firstId = "";
  for (let i = 0; i < houses.length; i++) {
    const house = asRecord(houses[i]);
    const id = typeof house.id === "string" ? house.id : "";
    const category = typeof house.category === "string" ? house.category : "";
    const sixhouse = typeof house.sixhouse === "string" ? house.sixhouse : null;
    if (!id || !LIST_SU.includes(id) || !category || byId.has(id)) return null;
    if (i === 0) firstId = id;
    byId.set(id, { id, category, sixhouse });
  }
  const lifeIndex = LIST_SU.indexOf(firstId);
  return byId.size === 27 && lifeIndex >= 0 ? { byId, lifeIndex } : null;
}

type Props={data:Su27Data;houseInner:number;scale:number;ascLon:number;strokeColor:string;highlightColor:string;outerDegreeTicks:boolean};

/** Three bands and their text use the same local coordinates as the reference wheel. */
export function ReferenceSu27Rings({data,houseInner,scale,ascLon,strokeColor,highlightColor,outerDegreeTicks}:Props){
 const step=30*scale;
 const radians=Math.PI/180;
 const makePath=(lon:number,size:number,outer:number)=>arc()({innerRadius:outer-step,outerRadius:outer,startAngle:-lon*radians,endAngle:-(lon+size)*radians})||'';
 const midpoint=(lon:number,radius:number)=>({x:-radius*Math.sin(lon*radians),y:-radius*Math.cos(lon*radians)});
 const sector=(name:string,outer:number,fill:string,children:React.ReactNode)=>{
  const term=SU27[name];
  return <g key={name} data-su27-sector={name}>
   <path d={makePath(term.lon,term.size,outer)} fill={fill} fillOpacity={fill==='transparent'?undefined:0.2} stroke={strokeColor} strokeWidth={scale}/>{children}
  </g>;
 };
 const label=(text:string,lon:number,radius:number,fontSize:number,key?:string|number)=>{
  const p=midpoint(lon,radius);
  return <text key={key} transform={`translate(${p.x},${p.y}) rotate(${-lon})`} dominantBaseline="central" textAnchor="middle" fill={strokeColor} fontSize={fontSize*scale} fontWeight={100} fontFamily={'-apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif'}>{text}</text>;
 };
 const category=LIST_SU.map((name:string,i:number)=>{
  const house=data.byId.get(name)!;
  const texts=house.category.split('');
  if(house.sixhouse)texts.push(`(${house.sixhouse})`);
  const color=house.sixhouse&&['意','事','克','聚','同'].includes(house.sixhouse)?highlightColor:'transparent';
  return sector(name,houseInner,color,texts.map((text:string,index:number)=>{
   const angle=i*360/27+360/27/2-2+(texts.length/2-index)*4;
   return label(text,angle,houseInner-10*scale,11,index);
  }));
 });
 const nameOuter=houseInner-step;
 const names=LIST_SU.map((name:string)=>{
  const term=SU27[name];return sector(name,nameOuter,'transparent',label(name,term.lon+term.size/2,nameOuter-step/2,16));
 });
 const relationOuter=nameOuter-step;
 const relations=LIST_SU_RELATION.map((relation:string,i:number)=>{
  const name=LIST_SU[(data.lifeIndex+i)%27],term=SU27[name];
  return sector(name,relationOuter,i%9===0?highlightColor:'transparent',label(relation,term.lon+term.size/2,relationOuter-step/2,16));
 });
 return <g transform={`translate(${CX} ${CY}) rotate(${ascLon-90})`}>
  <g data-su27-layer="category">{category}</g>
  {outerDegreeTicks&&<g>{Array.from({length:360},(_,i)=>{
   const angle=-i*radians,r=nameOuter,length=(i%10===0?9:i%5===0?6:3)*scale;
   return <line key={i} data-degree-tick="su27-outer" x1={r*Math.sin(angle)} y1={r*Math.cos(angle)} x2={(r+length)*Math.sin(angle)} y2={(r+length)*Math.cos(angle)} stroke={strokeColor} strokeWidth={scale}/>;
  })}</g>}
  <g data-su27-layer="name">{names}</g>
  <g data-su27-layer="relation">{relations}</g>
 </g>;
}

/** Readable companion for the much smaller phone wheel. */
export function ReferenceSu27MobileList({data}:{data:Su27Data}){
 return <details className="su27-mobile-list" aria-label="二十七宿清单">
  <summary>查看二十七宿</summary>
  <ol>{LIST_SU_RELATION.map((relation:string,i:number)=>{
   const name=LIST_SU[(data.lifeIndex+i)%27],house=data.byId.get(name)!;
   return <li key={name}>{name} · {relation} · {house.category}{house.sixhouse?` · ${house.sixhouse}`:''}</li>;
  })}</ol>
 </details>;
}
