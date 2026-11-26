/** Original PDSphereEngine._initPicking and AstroPDSphere.onPickPoint.
 * Only choose a row from the genuine already-computed PD event table.
 * This does not synthesize an aspect, event date or natal coordinate. */
import type {Vec3} from "./astroPrimarySphereGeometry";
export type PrimaryPickEvent={promittorId:string;significatorId:string;
 ageNum:number;degree:number;date:string};
export function originalPrimarySourceIdOfBody(id:string):string{
 const raw=String(id||"").trim();
 if(!raw)return "";
 if(/^(?:N|D|S|A|C|PD|PC|FS|LT|HC|T)_/.test(raw))return raw;
 return "N_"+raw+"_0";
}
export function originalPrimaryPickRow<T extends PrimaryPickEvent>(
 rows:readonly T[],pid:string,currentAge?:number):T|null{
 const candidates=rows.filter(row=>row&&
  (row.promittorId===pid||row.significatorId===pid)&&
  Number.isFinite(row.degree)&&Boolean(row.date));
 if(!candidates.length)return null;
 if(!Number.isFinite(currentAge))return candidates[0];
 let best=candidates[0],distance=Infinity;
 for(const row of candidates){
  const diff=Number.isFinite(row.ageNum)?
   Math.abs(row.ageNum-currentAge!):Infinity;
  if(diff<distance){distance=diff;best=row;}
 }
 return best;
}
export type OriginalPrimaryPickable={id:string;position:Vec3;
 isVirtual?:boolean;visible?:boolean};
export type OriginalPrimaryProjected={x:number;y:number;z:number};
/** Windows 14px projected-nearest screen picking with back-face rejection.
 * In observer-center mode the camera is INSIDE the sphere, so applying
 * outside-sphere culling would incorrectly reject every real point. */
export function originalPrimaryPickScreen(
 points:readonly OriginalPrimaryPickable[],camera:Vec3,
 project:(point:Vec3)=>OriginalPrimaryProjected,px:number,py:number,
 width:number,height:number,centerView=false
):string|null{
 if(![px,py,width,height,camera.x,camera.y,camera.z].every(
   Number.isFinite)||width<=0||height<=0)return null;
 const cameraD2=camera.x**2+camera.y**2+camera.z**2;
 let best:string|null=null,distance=14;
 for(const point of points){
  if(!point?.id||point.isVirtual||point.visible===false)continue;
  const v=point.position;
  if(![v.x,v.y,v.z].every(Number.isFinite))continue;
  if(!centerView&&((v.x-camera.x)**2+(v.y-camera.y)**2+
     (v.z-camera.z)**2)>cameraD2)continue;
  const q=project(v);
  if(![q.x,q.y,q.z].every(Number.isFinite)||q.z < -1||q.z>1)continue;
  const d=Math.hypot((q.x+1)*width/2-px,(1-q.y)*height/2-py);
  if(d<distance){distance=d;best=point.id;}
 }
 return best;
}
export type OriginalPrimaryFocusRole="ambient"|"promissor"|"significator";
export function originalPrimaryFocusStyle(role:OriginalPrimaryFocusRole,
 focus:boolean):{visible:boolean;opacity:number;scale:number}{
 if(role==="promissor")return {visible:false,opacity:0,scale:1};
 if(role==="significator")return {visible:true,opacity:1,scale:1.45};
 return focus?{visible:false,opacity:0,scale:1}:
  {visible:true,opacity:.55,scale:1};
}
