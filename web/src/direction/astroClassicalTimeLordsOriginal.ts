/**
 * Source-parity classical time lords from Windows originals:
 * astrostudyui/src/utils/triplicityRulers.js:23-266
 * astrostudyui/src/utils/balbillus.js:22-224
 * and divination/data/hellenisticData.json -> triplicity.
 * Never synthesize missing natal longitude or replace a missing birth date.
 */
import { civilInputMomentWallMs, formatCivilMomentWallMs } from "../platform/calendar/civilCalendar";
import {civilDateAfterLocalDays} from "../platform/calendar/civilBirthMoment";
import {balbillusDistance as referenceBalbillusDistance,balbillusPeriodYears as referenceBalbillusPeriodYears,
 buildBalbillusContext,buildBalbillusRoots,buildBalbillusChildren,BALBILLUS_YEAR_TYPES}
 from "../ai/original/astro/balbillus";
import type {BalbillusYear,BalbillusSubRule} from "./balbillusSettings";
import {asRecord, extractRawChart, type AstroChartBody, type AstroPointObject, type DirectionChartLike} from "./directionTypes";
export const CLASSICAL_PLANETS=["Sun","Moon","Saturn","Jupiter","Mars","Venus","Mercury"] as const;
export type ClassicalPlanet=typeof CLASSICAL_PLANETS[number];
export const CLASSICAL_CN:Record<string,string>={Sun:"太阳",Moon:"月亮",Saturn:"土星",
 Jupiter:"木星",Mars:"火星",Venus:"金星",Mercury:"水星"};
export const SIGNS=["Aries","Taurus","Gemini","Cancer","Leo","Virgo","Libra",
 "Scorpio","Sagittarius","Capricorn","Aquarius","Pisces"] as const;
const ELEMENT=["Fire","Earth","Air","Water","Fire","Earth","Air","Water","Fire","Earth","Air","Water"];
const TRIP:Record<string,[ClassicalPlanet,ClassicalPlanet,ClassicalPlanet]>={
 Fire:["Sun","Jupiter","Saturn"],Earth:["Venus","Moon","Mars"],
 Air:["Saturn","Mercury","Jupiter"],Water:["Venus","Mars","Moon"]};
const PTOLEMY:Record<string,[ClassicalPlanet,ClassicalPlanet]>={
 Fire:["Sun","Jupiter"],Earth:["Venus","Moon"],Air:["Saturn","Mercury"],Water:["Mars","Mars"]};
export const MINOR_YEARS:Record<ClassicalPlanet,number>={
 Sun:19,Moon:25,Saturn:30,Jupiter:12,Mars:15,Venus:8,Mercury:20};
const BALBILLUS_EXALT:Record<ClassicalPlanet,number>={
 Sun:19,Moon:33,Saturn:201,Jupiter:105,Mars:298,Venus:357,Mercury:165};
export const norm360=(x:number)=>((x%360)+360)%360;
export type NatalChartEnvelope = { c: AstroChartBody & { objects: AstroPointObject[]; isDiurnal: boolean }; birthDay: number; sect: boolean };
export function natalChart(data: DirectionChartLike): NatalChartEnvelope | null {
  const c = extractRawChart(data);
  if (!c || !Array.isArray(c.objects)) return null;
  const p = asRecord(asRecord(data).params);
  const birth = String(p.birth || ((p.date || "") + (p.time ? " " + p.time : ""))).trim().replace(/\//g, "-");
  const day = civilInputMomentWallMs(birth.split(/[ T]/)[0] + " 12:00:00");
  if (!Number.isFinite(day)) return null;
  if (typeof c.isDiurnal !== "boolean") return null;
  return { c: c as AstroChartBody & { objects: AstroPointObject[]; isDiurnal: boolean }, birthDay: day, sect: c.isDiurnal };
}
export function realLon(c: AstroChartBody | null | undefined, id: string): number | null {
  const rows = [...(c?.objects || []), ...(c?.angles || [])];
  const o = rows.find((p) => p.id === id);
  if (!o) return null;
  const lon = Number(o.lon);
  if (o.lon !== undefined && o.lon !== null && Number.isFinite(lon)) return norm360(lon);
  const n = typeof o.sign === "string" ? (SIGNS as readonly string[]).indexOf(o.sign) : -1;
  return n >= 0 && Number.isFinite(Number(o.signlon)) ? n * 30 + Number(o.signlon) : null;
}
function fmtDay(origin:number,days:number):string{
 return formatCivilMomentWallMs(origin+Math.round(days*86400000)).split(' ')[0];
}
export type TriplicitySystem="Dorothean"|"Ptolemaic"|"PtolemaicWaterVariant";
export type TriplicityDivision="thirds"|"halves";
export function originalTriplicity(chartObj:DirectionChartLike,opts:{
 system?:TriplicitySystem;division?:TriplicityDivision;lifespan?:number}={}){
 const n=natalChart(chartObj);
 if(!n)return null;
 const lum=n.sect?"Sun":"Moon",l=realLon(n.c,lum);
 if(l===null)return null;
 const sign=SIGNS[Math.floor(l/30)],element=ELEMENT[Math.floor(l/30)];
 const system=opts.system||"Dorothean",division=opts.division||"thirds";
 const life=Math.min(130,Math.max(1,opts.lifespan||75));
 const pair=system==="Dorothean"?TRIP[element]:PTOLEMY[element];
 let rulers:ClassicalPlanet[]=n.sect?[pair[0],pair[1]]:[pair[1],pair[0]];
 if(system==="Dorothean")rulers.push(TRIP[element][2]);
 else if(element==="Water"){
  rulers=system==="PtolemaicWaterVariant"?
   (n.sect?["Mars","Venus"]:["Mars","Moon"]):["Mars"];
 }
 const L=life;
 const periods=rulers.map((ruler,index)=>{
  let fromAge:number,toAge:number;
  if(index===2){fromAge=division==="halves"?0:2*L/3;toAge=L;}
  else if(rulers.length===1){fromAge=0;toAge=L;}
  else if(division==="thirds"&&rulers.length===3){
   fromAge=index*L/3;toAge=(index+1)*L/3;
  }else{fromAge=index*L/2;toAge=(index+1)*L/2;}
  const o=n.c.objects.find((p)=>p.id===ruler);
  const h=Number(String(o?.house||"").match(/\d+/)?.[0]);
  const angularity=h?[1,4,7,10].includes(h)?"角宫·旺":
   [2,5,8,11].includes(h)?"续宫·中":"果宫·衰":"缺原始宫位";
  return {ruler,fromAge,toAge,fromDate:fmtDay(n.birthDay,Math.round(fromAge*365.2422)),
   toDate:fmtDay(n.birthDay,Math.round(toAge*365.2422)),
   period:MINOR_YEARS[ruler],quality:{house:h||null,angularity,
    retro:o?.movedir==="Retrograde"||o?.retrograde===true}};
 });
 return {sect:n.sect,lum,sign,element,system,division,life,periods};
}
export type BalbillusMode="nearest"|"forward";
function balbillusDistance(lon:number,exalt:number,mode:BalbillusMode){
 return referenceBalbillusDistance(lon,exalt,mode) as number;
}
function balbillusPeriodYears(planet:ClassicalPlanet,lon:number,mode:BalbillusMode){
 return referenceBalbillusPeriodYears(planet,lon,mode) as number;
}
export type BalbillusNode={planet:ClassicalPlanet;level:number;startDays:number;
 durDays:number;startDate:string;endDate:string;durYears:number};
type BalbillusReferenceContext = ReturnType<typeof buildBalbillusContext>;
type BalbillusRawNode = Omit<BalbillusNode, "endDate"> & { endDate?: string };
export type BalbillusContext={origin:number|null;order:ClassicalPlanet[];
 lons:Record<ClassicalPlanet,number>;mode:BalbillusMode;year:BalbillusYear;
 subRule:BalbillusSubRule;maxDepth:number;maxAge:number;yearDays:number;reference:BalbillusReferenceContext};
export function originalBalbillus(chartObj:DirectionChartLike,opts:{
 startPlanet?:ClassicalPlanet;mode?:BalbillusMode;year?:BalbillusYear;
 subRule?:BalbillusSubRule;maxDepth?:number;maxAge?:number}={}):{ctx:BalbillusContext;roots:BalbillusNode[]}|null{
 const n=natalChart(chartObj);if(!n)return null;
 const lons={} as Record<ClassicalPlanet,number>;
 for(const p of CLASSICAL_PLANETS){
  const lon=realLon(n.c,p);
  if(lon===null)return null; lons[p]=lon;
 }
 const p=asRecord(asRecord(chartObj).params);
 const birth=String(p.birth||((p.date||"")+(p.time?" "+p.time:""))).trim();
 const reference=buildBalbillusContext({chart:n.c,params:{...p,birth}},{
  startPlanet:opts.startPlanet||"Sun",mode:opts.mode||"nearest",yearType:opts.year||"solar",
  subRule:opts.subRule||"once",maxDepth:opts.maxDepth||5,maxAge:opts.maxAge||120,
 });
 const o=reference.opts,year=o.yearType as BalbillusYear;
 const ctx:BalbillusContext={origin:reference.birthMs,order:reference.order,lons,mode:o.mode,year,
  subRule:o.subRule,maxDepth:o.maxDepth,maxAge:o.maxAge,yearDays:BALBILLUS_YEAR_TYPES[year].days,reference};
 return {ctx,roots:(buildBalbillusRoots(reference) as BalbillusRawNode[]).map((node)=>makeNode(ctx,node))};
}
function makeNode(ctx:BalbillusContext,node:BalbillusRawNode):BalbillusNode{
 return {...node,endDate:ctx.origin===null?'':civilDateAfterLocalDays(ctx.origin,node.startDays+node.durDays)};
}
export function balbillusChildren(ctx:BalbillusContext,node:BalbillusNode):BalbillusNode[]{
 return (buildBalbillusChildren(ctx.reference,node) as BalbillusRawNode[]).map((child)=>makeNode(ctx,child));
}
