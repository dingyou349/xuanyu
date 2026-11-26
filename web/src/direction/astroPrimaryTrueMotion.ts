/** Original Windows astro3d/pdSphereMath.js C1 composite daily motion.
 * The primary-direction event arc remains computed from FROZEN natal
 * objects. This is a separate visual estimate, not a Swiss re-ephemeris.
 * Instant natal lonspeed (including negative retrograde) takes precedence.
 */
export const SIDEREAL_ROTATION_DEG_PER_DAY=360.98564736629;
const DEG=Math.PI/180;
const norm=(v:number)=>(v%360+360)%360;
export const MEAN_DAILY_MOTION:Readonly<Record<string,number>>={
 Sun:0.98565,Moon:13.17640,Mercury:0.98565,Venus:0.98565,
 Mars:0.52403,Jupiter:0.08309,Saturn:0.03346,
 Uranus:0.01176,Neptune:0.00602,Pluto:0.00396,
 "North Node":-0.05295,"South Node":-0.05295,
 NNode:-0.05295,SNode:-0.05295,
 Lilith:0.11140,Chiron:0.01800,Ceres:0.21400,Earth:0.98565
};
export const elapsedDaysForArc=(arc:number)=>{
 const a=Number(arc);
 return Number.isFinite(a)?a/SIDEREAL_ROTATION_DEG_PER_DAY:0;
};
export const basePointId=(pid:string)=>{
 const fields=String(pid||"").split("_");
 if(fields.length<2)return pid;
 if(fields[0]==="T")return fields[1];
 if(fields.length===2&&["A","C"].includes(fields[0]))return fields[1];
 return fields.slice(1,-1).join("_").trim();
};
export type SpeedLookup=(base:string)=>number|undefined;
export function properSpeedOfPoint(
 pid:string,kind:string,speedOf:SpeedLookup
):number{
 if(kind==="term"||kind==="star")return 0;
 const base=basePointId(pid);
 if(/^(MC|Asc|Vertex|House\d+|Cusp\d+|Syzygy|Spirit)$/i.test(base)
  ||base.startsWith("Pars "))return 0;
 const mu=Number(speedOf(base));
 // NOTE: Number(undefined) must be NaN (not Number(null)=0).
 const value=Number.isFinite(mu)?mu:(MEAN_DAILY_MOTION[base]||0);
 return kind==="antiscia"?-value:value;
}
export type SpeedBody={id:string;lon?:number;lat?:number;
 ra?:number;decl?:number;lonspeed?:number};
export function bodySpeedMapOf(
 chartObj:{objects?:SpeedBody[];angles?:SpeedBody[];
 chart?:{objects?:SpeedBody[];angles?:SpeedBody[]}}|null
):Record<string,number>{
 const inner=chartObj?.objects?chartObj:chartObj?.chart;
 const result:Record<string,number>={};
 for(const o of [...(inner?.objects||[]),...(inner?.angles||[])]){
  if(o?.id&&typeof o.lonspeed==="number"&&Number.isFinite(o.lonspeed))
   result[o.id]=o.lonspeed;
 }
 return result;
}
export function eclToEqTrue(lon:number,lat:number,eps:number){
 const l=(Number(lon)||0)*DEG,b=(Number(lat)||0)*DEG,
  e=(Number(eps)||0)*DEG;
 const ra=Math.atan2(Math.sin(l)*Math.cos(e)-
  Math.tan(b)*Math.sin(e),Math.cos(l))/DEG;
 const decl=Math.asin(Math.sin(b)*Math.cos(e)+
  Math.cos(b)*Math.sin(e)*Math.sin(l))/DEG;
 return {ra:norm(ra),decl};
}
export function trueMotionDeltaLon(mu:number,arc:number,fraction:number){
 const f=Math.max(0,Math.min(1,Number(fraction)||0));
 return (Number(mu)||0)*elapsedDaysForArc(arc)*f;
}
export function formatElapsedHM(days:number){
 const d=Number(days)||0,neg=d<0,totalMin=Math.round(Math.abs(d)*1440);
 const dd=Math.floor(totalMin/1440);
 const hh=Math.floor((totalMin%1440)/60),mm=totalMin%60;
 const core=dd>0?`${dd}日${hh}时`:`${hh}时${mm}分`;
 return `${neg?"前":""}≈${core}`;
}
export function trueMotionPoint(
 lon:number,lat:number,eps:number,mu:number,arc:number,fraction:number){
 return eclToEqTrue(lon+trueMotionDeltaLon(mu,arc,fraction),lat,eps);
}
export type MotionEntry={id:string;lon:number;lat:number;
 mu:number;speedSource:"instant"|"mean";isProm:boolean};
export function sourceTrueMotionEntries(
 bodies:SpeedBody[],selectedProm?:
 {id:string;kind:string;lon:number;lat:number},
 category="Z"
):MotionEntry[]{
 const speedMap=bodySpeedMapOf({objects:bodies});
 const entries:MotionEntry[]=[];
 const seen=new Set<string>();
 const promBase=selectedProm?basePointId(selectedProm.id):"";
 const promAtBody=selectedProm&&selectedProm.id.endsWith("_0")&&
  (selectedProm.kind==="body"||selectedProm.kind==="planet"||
   selectedProm.kind==="node");
 for(const b of bodies){
  if(!b?.id||seen.has(b.id)||!Number.isFinite(b.lon))continue;
  seen.add(b.id);
  if(promAtBody&&promBase===b.id)continue;
  const mu=properSpeedOfPoint(`N_${b.id}_0`,"planet",key=>speedMap[key]);
  if(!mu)continue;
  entries.push({id:b.id,lon:b.lon!,lat:b.lat||0,mu,
   speedSource:Object.hasOwn(speedMap,b.id)?"instant":"mean",isProm:false});
 }
 if(selectedProm&&Number.isFinite(selectedProm.lon)){
  const mu=properSpeedOfPoint(selectedProm.id,selectedProm.kind,
   key=>speedMap[key]);
  if(mu)entries.push({id:selectedProm.id,lon:selectedProm.lon,
   lat:category==="M"?selectedProm.lat:0,mu,
   speedSource:Object.hasOwn(speedMap,promBase)?"instant":"mean",
   isProm:true});
 }
 return entries;
}
/** Original Windows _trailAppend keeps at most 420 world samples. */
export type TrailPoint={x:number;y:number;z:number};
export function appendOriginalTrail(
 points:TrailPoint[],next:TrailPoint,max=420):TrailPoint[]{
 if(![next.x,next.y,next.z].every(Number.isFinite))return points;
 return [...points.slice(Math.max(0,points.length-(max-1))),next];
}
/** Original vertex colors: oldest tail black, newest head full brightness. */
export function originalTrailGradient(n:number):number[]{
 return Array.from({length:n},(_,i)=>n>1?i/(n-1):1);
}
/** Original 900ms linear fade, opacity starts at 0.9 on completion. */
export function originalTrailFade(elapsed:number){
 return .9*(1-Math.max(0,Math.min(1,elapsed/900)));
}

