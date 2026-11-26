// @ts-expect-error source JavaScript translation table
import {AstroMsgCN} from "../renderers/astroClassical/astroText";
import {originalLabelTurn,originalSignificatorBaseId,type PrimaryCircleType} from "./astroPrimarySphereGeometry";

/** Text shown by the reference PDSphereEngine for a selected real row. */
export function originalPrimaryEventAnnotations(input:{
 promId:string;sigId:string;category:string;kind:PrimaryCircleType;
 lon:number;lat:number;ra:number;decl:number;labelTurn?:number;
}){
 const name=(id:string)=>{
  const base=originalSignificatorBaseId(id);
  const translated=(AstroMsgCN as Record<string,string>)[base];
  if(translated)return translated;
  if(base.startsWith("House"))return `${base.slice(5)}宫`;
  const cusp=/^Cusp(\d+)$/.exec(base);
  if(cusp)return `第${cusp[1]}宫头`;
  if(base==="Syzygy")return "产前朔望";
  if(base==="Spirit")return "精神点";
  if(base.startsWith("Pars "))return `${base.slice(5)}点`;
  return base;
 };
 const aspect=(id:string)=>{
  const match=/^[DSN]_.+_(\d+)$/.exec(id);
  return match?(match[1]==="0"?"合":`${match[1]}°`):null;
 };
 const format=(value:number)=>{
  let degree=Math.floor(Math.abs(value));
  let minute=Math.round((Math.abs(value)-degree)*60);
  if(minute>=60){minute=0;degree++;}
  return `${value<0?"-":""}${degree}°${String(minute).padStart(2,"0")}′`;
 };
 const promAspect=aspect(input.promId),rawAspect=promAspect||aspect(input.sigId);
 const circles:Record<PrimaryCircleType,string>={
  "meridian":"子午圈","horizon-east":"地平·升","prime-vertical":"卯酉圈",
  "hour-circle":"时圈","ecliptic-meridian":"黄道经圈",
  "sampled":"半弧位置圈","position-circle":"位置圈"
 };
 return {
  prom:`迫星·${name(input.promId)}${promAspect?`·${promAspect}`:""}`,
  sig:`应星·${name(input.sigId)}`,
  coordinates:`λ=${format(((input.lon+originalLabelTurn(input.labelTurn))%360+360)%360)} β=${format(input.lat||0)} · α=${format(input.ra)} δ=${format(input.decl)}`,
  encounter:input.category==="M"?`世俗相位 ${rawAspect||"合"}(半弧比例)`:
   `${rawAspect?`黄道取相位 ${rawAspect} · `:""}${circles[input.kind]}相遇`
 };
}
