/** Source-equivalent PD sky geometry.
 * Windows astro3d/pdSphereMath.js unitOf, zenithOf, eastPointOf,
 * northPointOf, greatCircleThrough and CIRCLE_KIND_RENDER.
 * Pure functions make the geometry testable without a WebGL context.
 */
import {
  LABEL_SPOT_CANDIDATES,
  LABEL_SPOT_CLEAR,
  pickLabelSpot,
  pointObstacles,
  type PdLabelPointsInput,
  type PdLabelSpotPoint,
} from "./pdLabelSpot";
export {
  LABEL_SPOT_CANDIDATES,
  LABEL_SPOT_CLEAR,
  pickLabelSpot,
  pointObstacles,
  type PdLabelPointsInput,
  type PdLabelSpotPoint,
};

export type Vec3={x:number;y:number;z:number};
export type EqPoint={ra:number;decl:number};
export type PrimaryCircleType=
 "horizon-east"|"meridian"|"prime-vertical"|"position-circle"|
 "ecliptic-meridian"|"hour-circle"|"sampled";
const rad=(v:number)=>v*Math.PI/180;
const norm360=(v:number)=>(v%360+360)%360;
export const spherical=(ra:number,decl:number):Vec3=>({
 x:Math.cos(rad(decl))*Math.cos(rad(ra)),
 y:Math.sin(rad(decl)),
 z:-Math.cos(rad(decl))*Math.sin(rad(ra)),
});
export const dot=(a:Vec3,b:Vec3)=>a.x*b.x+a.y*b.y+a.z*b.z;
export const cross=(a:Vec3,b:Vec3):Vec3=>({
 x:a.y*b.z-a.z*b.y,
 y:a.z*b.x-a.x*b.z,
 z:a.x*b.y-a.y*b.x,
});
export const normalize=(p:Vec3):Vec3|null=>{
 const len=Math.hypot(p.x,p.y,p.z);
 return len>1e-12?{x:p.x/len,y:p.y/len,z:p.z/len}:null;
};
/** Original PDSphereEngine._buildEcliptic: true obliquity ONLY.
 * eclPoint(λ): α=atan2(cosε sinλ,cosλ),
 * δ=asin(sinε sinλ), inside original equatorial xyz basis.
 * This is not the mean-ε used by the event's ephemeris positions. */
export function originalEclipticPoint(lambda:number,trueEps:number):Vec3{
 const lam=rad(lambda),eps=rad(trueEps);
 const ra=Math.atan2(Math.cos(eps)*Math.sin(lam),Math.cos(lam))*180/Math.PI;
 const decl=Math.asin(Math.sin(eps)*Math.sin(lam))*180/Math.PI;
 return spherical(ra,decl);
}
export function originalEclipticRing(trueEps:number):Vec3[]{
 return Array.from({length:145},(_,i)=>originalEclipticPoint(i*2.5,trueEps));
}
export function originalEclipticZodiacTicks(trueEps:number):Vec3[]{
 return Array.from({length:12},(_,i)=>originalEclipticPoint(i*30,trueEps));
}
/** Exact PDSphereEngine._buildEquatorialGrid meshes: 12 complete
 * pole-to-pole hour circles (h × 15°), each 96 segments; + four ±30/±60
 * declination rings, each 120 segments. The equator is a separate line. */
export function originalEquatorialHourCircles():Vec3[][]{
 return Array.from({length:12},(_,h)=>Array.from({length:97},(_,i)=>{
  const a=2*Math.PI*i/96;
  const w=spherical(h*15,0);
  return {x:w.x*Math.sin(a),y:Math.cos(a),z:w.z*Math.sin(a)};
 }));
}
const ORIGINAL_EQUATOR_DECLINATIONS=[-60,-30,30,60] as const;
export function originalEquatorialDeclinationCircles():Vec3[][]{
 return ORIGINAL_EQUATOR_DECLINATIONS.map(decl=>
  Array.from({length:121},(_,i)=>spherical(i*3,decl)));
}
export const ORIGINAL_ZODIAC_GLYPHS=[
 "a","b","c","d","e","f","g","h","i","j","k","l"
] as const;
/** The response rotates the labels, not the physical ecliptic geometry. */
export function originalLabelTurn(value?:number):number{
 return typeof value==="number"&&Number.isFinite(value)?value:0;
}
export function originalZodiacGlyphs(labelTurn?:number):string[]{
 const shift=((Math.round(originalLabelTurn(labelTurn)/30)%12)+12)%12;
 return ORIGINAL_ZODIAC_GLYPHS.map((_,i)=>ORIGINAL_ZODIAC_GLYPHS[(i+shift)%12]);
}
/** Windows _buildStarfieldInner, same 260 samples, seeded LCG and
 * spherical-uniform declinations. Decorative, not natal star positions. */
export function originalPrimaryStarfield(count=260){
 let seed=20260717;
 const rand=()=>{seed=(seed*1664525+1013904223)%4294967296;
  return seed/4294967296;};
 return Array.from({length:count},()=>{
  const ra=rand()*360,decl=Math.asin(rand()*2-1)*180/Math.PI;
  const mag=rand();
  return {ra,decl,mag,position:spherical(ra,decl)};
 });
}

export function originalZodiacLabelPositions(trueEps:number):Vec3[]{
 return Array.from({length:12},(_,i)=>originalEclipticPoint(i*30+15,trueEps));
}
export const zenithOf=(armc:number,phi:number)=>spherical(armc,phi);
export const eastOf=(armc:number)=>spherical(armc+90,0);
export const northOf=(armc:number,phi:number)=>
 normalize(cross(zenithOf(armc,phi),eastOf(armc)));
/** Fixed observer-frame labels from PDSphereEngine._buildHorizonFrame.
 * Positions are unit vectors; the renderer applies the source's radial offsets. */
export function originalEclipticLabelLon(trueEps:number,points?:PdLabelPointsInput):number{
 const eclUnit=(deg:number)=>originalEclipticPoint(deg,trueEps);
 return pickLabelSpot(eclUnit,[...pointObstacles(points),eclUnit(0),eclUnit(180)],100);
}
export function originalEquatorLabelRa(armc:number,points?:PdLabelPointsInput):number{
 const obs=[...pointObstacles(points),spherical(0,0),spherical(180,0)];
 if(Number.isFinite(armc))obs.push(spherical(armc+90,0),spherical(armc-90,0));
 return pickLabelSpot(deg=>spherical(deg,0),obs,100);
}
export function originalPrimaryFrameAnnotations(armc:number,phi:number,points?:PdLabelPointsInput){
 const zen=zenithOf(armc,phi),east=eastOf(armc),north=northOf(armc,phi);
 if(!north)return [];
 const mid=(a:Vec3,b:Vec3)=>normalize({x:a.x+b.x,y:a.y+b.y,z:a.z+b.z})!;
 return [
  {text:"天赤道",point:spherical(originalEquatorLabelRa(armc,points),0),layer:"equator" as const,color:"#7fb2e0"},
  {text:"天顶",point:zen,layer:"meridian" as const,color:"#d7e3f4",mark:true},
  {text:"东点",point:east,layer:"primeVertical" as const,color:"#d7e3f4",mark:true},
  {text:"北点",point:north,layer:"horizon" as const,color:"#d7e3f4",mark:true},
  {text:"地平圈",point:mid(east,north),layer:"horizon" as const,color:"#7fd191"},
  {text:"子午圈",point:mid(zen,north),layer:"meridian" as const,color:"#c39ae0"},
  {text:"卯酉圈",point:mid(zen,east),layer:"primeVertical" as const,color:"#7fc9c2"},
  {text:"东 · 升 ↑",point:east,layer:"horizon" as const,color:"#ffd700",beacon:true},
  {text:"↓ 西 · 落",point:{x:-east.x,y:-east.y,z:-east.z},layer:"horizon" as const,color:"#ffd700",beacon:true}
 ];
}
/** Windows PDSphereEngine camera presets. */
export type OriginalPrimaryViewMode="globe"|"observer"|"center";
export const ORIGINAL_OUTER_FOV=45;
/** Keep the source camera for wide desktop stages. Fit the 2.75R sphere
 * with a margin on narrow or portrait stages, regardless of pixel width. */
export function primaryOuterViewFov(baseFov:number,width:number,height:number){
 if(width<=0||height<=0||(width>=390&&width>=height))return baseFov;
 const aspect=Math.min(1,width/height);
 const apparent=Math.tan(Math.asin(1/2.75));
 return Math.max(baseFov,2*Math.atan(apparent*1.12/aspect)*180/Math.PI);
}
export function originalPrimaryViewTarget(mode:OriginalPrimaryViewMode,
 armc:number,phi:number,radius:number){
 const zen=zenithOf(armc,phi),east=eastOf(armc);
 if(mode==="center")return {pos:{x:zen.x*radius*.02,y:zen.y*radius*.02,z:zen.z*radius*.02},
  up:zen,look:{x:east.x*radius,y:east.y*radius,z:east.z*radius},fov:70};
 const d=radius*2.75;
 if(mode==="observer"){
  const north=northOf(armc,phi);
  if(north){const c=Math.cos(rad(20))*d,s=Math.sin(rad(20))*d;
   return {pos:{x:north.x*c+zen.x*s,y:north.y*c+zen.y*s,z:north.z*c+zen.z*s},
    up:zen,look:{x:0,y:0,z:0},fov:ORIGINAL_OUTER_FOV};}
 }
 const p=spherical(-58,24);
 return {pos:{x:p.x*d,y:p.y*d,z:p.z*d},
  up:{x:0,y:1,z:0},look:{x:0,y:0,z:0},fov:ORIGINAL_OUTER_FOV};
}

export const greatCircle=(a:Vec3,b:Vec3):Vec3[]=>{
 const n=normalize(cross(a,b));
 const u=normalize(a);
 const w=n&&u?normalize(cross(n,u)):null;
 if(!u||!w)return [];
 return Array.from({length:129},(_,i)=>{
  const t=Math.PI*2*i/128;
  return {x:u.x*Math.cos(t)+w.x*Math.sin(t),
   y:u.y*Math.cos(t)+w.y*Math.sin(t),
   z:u.z*Math.cos(t)+w.z*Math.sin(t)};
 });
};
export function primaryPositionCircle(kind:PrimaryCircleType,armc:number,
 phi:number,eps:number,significator:EqPoint,
 sampled?:Array<Array<EqPoint>>):Vec3[][]{
 const zen=zenithOf(armc,phi),east=eastOf(armc);
 const north=northOf(armc,phi);
 const northPole=spherical(0,90),star=spherical(significator.ra,significator.decl);
 const eclipticPole=spherical(270,90-eps);
 const positions:Record<Exclude<PrimaryCircleType,"sampled">,Vec3[]> = {
  "horizon-east":north?greatCircle(north,east):[],
  "meridian":greatCircle(zen,northPole),
  "prime-vertical":greatCircle(zen,east),
  "position-circle":north?greatCircle(north,star):[],
  "ecliptic-meridian":greatCircle(eclipticPole,star),
  "hour-circle":greatCircle(northPole,star)
 };
 if(kind==="sampled"){
  // Windows Placidus/Topocentric curves are not great circles.
  // Never approximate them with the Regiomontanus/Campanus family.
  return (sampled||[]).map(seg=>seg.filter(pt=>
   Number.isFinite(pt.ra)&&Number.isFinite(pt.decl)).map(pt=>
   spherical(pt.ra,pt.decl))).filter(seg=>seg.length>1);
 }
 const points=positions[kind];
 return points.length?[points]:[];
}
/** Windows pdSphereMath.greatCircleThrough with identical cross order. */
export type OriginalGreatBasis={u:Vec3;w:Vec3;n:Vec3};
function originalGreatCircleBasis(a:Vec3,b:Vec3):OriginalGreatBasis|null{
 const n=normalize(cross(a,b));
 if(!n)return null;
 const u=normalize(a);
 const w=u?normalize(cross(n,u)):null;
 return u&&w?{u,w,n}:null;
}
/** Unmodified algebra of original pdSphereMath.declCircleGreatIntersect.
 * A parallel or wholly equatorial circle has no unique intersection.
 */
export function originalDeclCircleGreatIntersect(
 decl:number,basis:OriginalGreatBasis|null
):Vec3[]|null{
 if(!basis||!Number.isFinite(decl))return null;
 const sy=Math.sin(rad(decl));
 const a=basis.u.y,b=basis.w.y;
 const r=Math.hypot(a,b);
 if(r<1e-9)return null;
 const c=sy/r;
 if(c>1||c< -1)return null;
 const phase=Math.atan2(b,a);
 const delta=Math.acos(c);
 const at=(t:number):Vec3=>({
  x:basis.u.x*Math.cos(t)+basis.w.x*Math.sin(t),
  y:basis.u.y*Math.cos(t)+basis.w.y*Math.sin(t),
  z:basis.u.z*Math.cos(t)+basis.w.z*Math.sin(t)
 });
 return [at(phase+delta),at(phase-delta)];
}
/** Windows original declCirclePolylineHit: nearest sampled declination,
 * not an analytic crossing. Callers must disclose its latitude error.
 */
export function originalDeclCirclePolylineHit(
 decl:number,segs?:Array<Array<EqPoint>>
):EqPoint|null{
 if(!Number.isFinite(decl))return null;
 let best:EqPoint|null=null,bestDiff=Infinity;
 for(const seg of segs||[])for(const pt of seg||[]){
  if(!pt||!Number.isFinite(pt.decl)||!Number.isFinite(pt.ra))continue;
  const diff=Math.abs(pt.decl-decl);
  if(diff<bestDiff){bestDiff=diff;best={ra:pt.ra,decl:pt.decl};}
 }
 return best;
}
export function originalPrimaryCircleBasis(kind:PrimaryCircleType,
 armc:number,phi:number,eps:number,significator:EqPoint
):OriginalGreatBasis|null{
 const z=zenithOf(armc,phi),e=eastOf(armc),n=northOf(armc,phi);
 const star=spherical(significator.ra,significator.decl);
 const np=spherical(0,90),ep=spherical(270,90-eps);
 switch(kind){
  case "horizon-east":return n?originalGreatCircleBasis(n,e):null;
  case "meridian":return originalGreatCircleBasis(z,np);
  case "prime-vertical":return originalGreatCircleBasis(z,e);
  case "position-circle":return n?originalGreatCircleBasis(n,star):null;
  case "ecliptic-meridian":return originalGreatCircleBasis(ep,star);
  case "hour-circle":return originalGreatCircleBasis(np,star);
  case "sampled":return null;
 }
}
export type OriginalEncounter={
 point:Vec3; method:"analytic"|"sample-nearest";declError:number;
};
/** Exact source hit (two roots, select Euclidean-nearest to event path).
 * Placidus/Topocentric remains a separately labelled sampled approximation.
 * An unavailable circle has no invented encounter/connection.
 */
export function originalPrimaryEncounter(
 kind:PrimaryCircleType,armc:number,phi:number,eps:number,
 significator:EqPoint,promissor:EqPoint,arc:number,
 significatorId:string,category:string,
 sampled?:Array<Array<EqPoint>>
):OriginalEncounter|null{
 if(![armc,phi,eps,significator.ra,significator.decl,
  promissor.ra,promissor.decl,arc].every(Number.isFinite))return null;
 const ending=rotateByArc(promissor,originalPromissorSpin(
  arc,significatorId,category));
 const target=spherical(ending.ra,ending.decl);
 if(kind==="sampled"){
  const hit=originalDeclCirclePolylineHit(promissor.decl,sampled);
  return hit?{point:spherical(hit.ra,hit.decl),method:"sample-nearest",
   declError:Math.abs(hit.decl-promissor.decl)}:null;
 }
 const basis=originalPrimaryCircleBasis(kind,armc,phi,eps,significator);
 const hits=originalDeclCircleGreatIntersect(promissor.decl,basis);
 if(!hits?.length)return null;
 let point=hits[0],dist=Infinity;
 for(const h of hits){
  const d=(h.x-target.x)**2+(h.y-target.y)**2+(h.z-target.z)**2;
  if(d<dist){dist=d;point=h;}
 }
 return {point,method:"analytic",declError:Math.abs(
  Math.asin(Math.max(-1,Math.min(1,point.y)))*180/Math.PI-promissor.decl)};
}
/** Direct mirror of Windows pdSphereMath.sigBaseIdOf, including
 *  A_Asc/C_MC shorthand, T_Jupiter_Aries terms and FS/HC/LT IDs. */
export function originalSignificatorBaseId(pid:string):string{
 const parts=String(pid||"").split("_");
 if(parts.length<2)return String(pid||"").trim();
 if(parts[0]==="T")return String(parts[1]||"").trim();
 if(parts.length===2&&(parts[0]==="A"||parts[0]==="C"))
  return parts[1].trim();
 return parts.slice(1,-1).join("_").trim();
}
export function originalCircleKind(sigId:string,projection:string):PrimaryCircleType{
 const base=originalSignificatorBaseId(sigId);
 if(base==="Asc")return "horizon-east";
 if(base==="MC")return "meridian";
 if(base==="Vertex")return "prime-vertical";
 if(["placidus","topocentric","placidus_under_pole","horizontal","koch"].includes(projection))
  return "sampled";
 if(["regiomontanus","campanus"].includes(projection))
  return "position-circle";
 if(projection==="in_zodiaco_lon")return "ecliptic-meridian";
 return "hour-circle";
}
/** Windows pdSphereMath.promRotationRad: planet/+arc, axis/M/T/-arc.
 * The original event arc is signed; converse is not inverted twice.
 */
export function originalPromissorSpin(arc:number,sigId:string,category:string){
 const base=originalSignificatorBaseId(sigId);
 const axial=category==="M"||category==="T"||
  /^(MC|Asc|Vertex|House\d+)$/i.test(base);
 return axial?-arc:arc;
}
/** Original pdSphereMath.effectiveEq:
 * In-Zodiaco follows the promissor's zero-ecliptic-latitude ray;
 * In-Mundo follows its actual equatorial latitude. Significator always
 * stays at true ra/decl, so this must NOT be used for the target star.
 */
export function originalPromissorEq(
 p:EqPoint&{raZ?:number;declZ?:number},category:string
):EqPoint{
 const mundo=category==="M";
 return {
  ra:!mundo&&Number.isFinite(p.raZ)?p.raZ!:p.ra,
  decl:!mundo&&Number.isFinite(p.declZ)?p.declZ!:p.decl
 };
}
/** Exact source of truth for the three-dimensional moving promissor's
 *  endpoint: Windows effectiveEq + promRotationRad. It is distinct from
 *  Swiss's true-latitude directed chart position in many Z/M/axis rows. */
export function originalPrimaryAnimationEndpoint(
 promissor:EqPoint&{raZ?:number;declZ?:number},
 arc:number,significatorId:string,category:string
):EqPoint|null{
 if(!Number.isFinite(arc))return null;
 const source=originalPromissorEq(promissor,category);
 if(!Number.isFinite(source.ra)||!Number.isFinite(source.decl))return null;
 return rotateByArc(source,originalPromissorSpin(arc,significatorId,category));
}
export function originalPrimaryAngularGap(a:EqPoint,b:EqPoint):number{
 if(![a.ra,a.decl,b.ra,b.decl].every(Number.isFinite))return NaN;
 const v1=spherical(a.ra,a.decl),v2=spherical(b.ra,b.decl);
 const cosine=Math.max(-1,Math.min(1,dot(v1,v2)));
 return Math.acos(cosine)*180/Math.PI;
}
/** The 3D-circle hit is a geometric position-circle target, not
 *  automatically identical to the row's angular animation endpoint. */
export function originalPrimaryEncounterGap(endpoint:EqPoint,
 encounter:OriginalEncounter|null):number|null{
 if(!encounter)return null;
 const e=spherical(endpoint.ra,endpoint.decl);
 return Math.acos(Math.max(-1,Math.min(1,dot(e,encounter.point))))*180/Math.PI;
}
/** Windows pdSphereMath.playDurationMs + easeInOutCubic. */
export const originalPlayDuration=(arc:number)=>
 Math.abs(arc)>60?4000:2500;
export const originalEaseInOutCubic=(t:number)=>{
 const x=Math.max(0,Math.min(1,t));
 return x<0.5?4*x*x*x:1-Math.pow(-2*x+2,3)/2;
};
/** Original PDSphereEngine autoResetAfterPlay: hold 600ms, recover 900ms. */
export function originalAutoResetSpin(spin:number,elapsedMs:number){
 if(elapsedMs<=600)return spin;
 return spin*(1-originalEaseInOutCubic((elapsedMs-600)/900));
}
/** Windows PDSphereEngine._pulseSelection: two peaks in 1100ms.
 * Pure unit envelope; line materials use color rather than emissive.
 */
export const ORIGINAL_PULSE_MS=1100;
export function originalPrimaryPulseEnvelope(elapsedMs:number):number{
 const t=Math.max(0,Math.min(1,elapsedMs/ORIGINAL_PULSE_MS));
 return Math.sin(2*Math.PI*t)**2;
}
export function originalPrimaryPulseLineMix(elapsedMs:number):number{
 return originalPrimaryPulseEnvelope(elapsedMs)*.85;
}
export function originalPrimaryPulseEmissive(elapsedMs:number):number{
 return 1+1.8*originalPrimaryPulseEnvelope(elapsedMs);
}
/** Original PDSphereEngine.rotateToRow: 600ms ease-in-out cubic
 * without playback trail or pulse; fraction belongs to a real event arc.
 */
export const ORIGINAL_SCRUB_MS=600;
export function originalPrimaryScrubFraction(
 from:number,to:number,elapsedMs:number):number{
 const fromSafe=Math.max(0,Math.min(1,from));
 const toSafe=Math.max(0,Math.min(1,to));
 return fromSafe+(toSafe-fromSafe)*originalEaseInOutCubic(
  elapsedMs/ORIGINAL_SCRUB_MS);
}
export const originalPrimaryDrawRange=(fraction:number,segments=96)=>
 Math.max(0,Math.floor(Math.max(0,Math.min(1,fraction))*segments)+1);
/** Original 96-segment event arc, used for the dashed path & trail.
 * Never replace real selected event arc with elapsed-calendar math.
 */
export function originalPrimaryArcPath(
 origin:EqPoint,arc:number,significatorId:string,category:string
):Vec3[]{
 const spin=originalPromissorSpin(arc,significatorId,category);
 return Array.from({length:97},(_,i)=>{
  const at=rotateByArc(origin,spin*i/96);
  return spherical(at.ra,at.decl);
 });
}
export const rotateByArc=(p:EqPoint,arc:number):EqPoint=>({
 ra:norm360(p.ra+arc),decl:p.decl
});
