import { Checkbox } from "@/components/ui/checkbox";
import React,{useState} from "react";
import type {DirectedEventMarker} from "./AstroPrimaryDirectedEventPanel";
import {originalPrimaryAnimationEndpoint,originalPrimaryAngularGap} from
 "./astroPrimarySphereGeometry";
type DirectedStar={id:string;ra:number;decl:number};
const rad=(x:number)=>x*Math.PI/180;
const wrap=(x:number)=>(x%360+360)%360;
/** Same actual horizontal RA/decl to horizon geometry as the Swiss natal sky,
 * now parameterized by the chosen original primary event's directed RAMC. */
export function directedHorizontal(ra:number,decl:number,ramc:number,latitude:number){
 const ha=wrap(ramc-ra+180)-180;
 const phi=rad(latitude),d=rad(decl),h=rad(ha);
 const sinAlt=Math.sin(phi)*Math.sin(d)+Math.cos(phi)*Math.cos(d)*Math.cos(h);
 const alt=Math.asin(Math.max(-1,Math.min(1,sinAlt)));
 const zcos=Math.max(1e-12,Math.abs(Math.cos(alt)));
 const sinAz=-Math.sin(h)*Math.cos(d)/zcos;
 const cosAz=(Math.sin(d)-Math.sin(alt)*Math.sin(phi))/
  Math.max(1e-12,Math.abs(Math.cos(phi)*Math.cos(alt)));
 return {altitude:alt*180/Math.PI,azimuth:wrap(Math.atan2(sinAz,cosAz)*180/Math.PI),
  aboveHorizon:sinAlt>=0};
}
export function AstroOriginalPrimaryEventSky({objects,ramc,latitude,
 markers=[],arc,significatorId="",category="Z"}:{
 objects:DirectedStar[];ramc:number;latitude:number;
 markers?:DirectedEventMarker[];arc?:number;significatorId?:string;
 category?:string;
}){
 const [showBelow,setShowBelow]=useState(false);
 const stars=objects.filter(o=>typeof o.ra==="number"&&Number.isFinite(o.ra)&&
  typeof o.decl==="number"&&Number.isFinite(o.decl))
  .map(o=>({...o,sky:directedHorizontal(o.ra,o.decl,ramc,latitude)}))
  .filter(o=>showBelow||o.sky.aboveHorizon);
 const eventMarkers=markers.filter(p=>p?.directed&&
  Number.isFinite(p.directed.ra)&&Number.isFinite(p.directed.decl))
  .map(p=>({...p,sky:directedHorizontal(
   p.directed.ra,p.directed.decl,ramc,latitude)}))
  .filter(p=>showBelow||p.sky.aboveHorizon);
 // Native directed RA/decl is retained unchanged above. The 3D moving
 // point is a separate original projection (zero-β Z; true-β M; ±arc).
 const moving=markers.find(p=>p.role==="promittor");
 const endpoint=moving&&Number.isFinite(arc)?
   originalPrimaryAnimationEndpoint(moving.natal,arc!,
     significatorId,category):null;
 const endpointSky=endpoint?directedHorizontal(endpoint.ra,endpoint.decl,
   ramc,latitude):null;
 const endpointGap=endpoint&&moving?.directed?
   originalPrimaryAngularGap(endpoint,moving.directed):null;
 const displayEndpoint=Boolean(endpoint&&endpointSky&&
   (showBelow||endpointSky.aboveHorizon));
 return <section aria-label="主限事件赤道地平投影">
  <label><Checkbox aria-label="主限事件显示地平线下星体"
   checked={showBelow} onCheckedChange={checked =>setShowBelow(checked)}/>
   显示推进后地平线下的真实星体</label>
  <svg viewBox="0 0 440 440" role="img" aria-label="真实主限事件地平天球投影"
   className="primary-event-sky-svg">
   {[173,87].map(r=><circle key={r} cx={220} cy={220} r={r}
    className="primary-event-sky-ring"/>)}
   <path d="M220 35V405 M35 220H405" className="primary-event-sky-axis"/>
   {stars.map(o=>{
    const dist=173*(90-o.sky.altitude)/90;
    const x=220+dist*Math.sin(rad(o.sky.azimuth));
    const y=220-dist*Math.cos(rad(o.sky.azimuth));
    return <g key={o.id} data-event-body={o.id}
     data-altitude={o.sky.altitude.toFixed(6)}
     data-azimuth={o.sky.azimuth.toFixed(6)}>
     <circle cx={x} cy={y} r={3.5} fill="currentColor"/>
     <title>{o.id} altitude {o.sky.altitude.toFixed(6)}° azimuth {o.sky.azimuth.toFixed(6)}°</title>
     <text x={x+5} y={y-5} fontSize={11} fill="currentColor">{o.id}</text>
    </g>;
   })}
   {eventMarkers.map(p=>{
    const dist=173*(90-p.sky.altitude)/90;
    const x=220+dist*Math.sin(rad(p.sky.azimuth));
    const y=220-dist*Math.cos(rad(p.sky.azimuth));
    const isProm=p.role==="promittor";
    return <g key={p.role+p.id} data-event-point={p.id}
     data-event-role={p.role}
     data-kind={p.kind}
     data-event-ra={p.directed.ra.toFixed(9)}
     data-event-decl={p.directed.decl.toFixed(9)}
     data-altitude={p.sky.altitude.toFixed(6)}>
     <circle cx={x} cy={y} r={7} fill="none"
      stroke={isProm?"var(--xy-chart-lane-direct)":"var(--xy-chart-lane-converse)"} strokeWidth={2.5}/>
     <circle cx={x} cy={y} r={2.6}
      fill={isProm?"var(--xy-chart-lane-direct)":"var(--xy-chart-lane-converse)"}/>
     <text x={x+10} y={y+12} fontSize={11}
      fill="currentColor">{isProm?"迫星":"应星"} {p.id}</text>
     <title>{p.id} · {isProm?"迫星":"应星"} ·
      altitude {p.sky.altitude.toFixed(6)}° azimuth {p.sky.azimuth.toFixed(6)}°</title>
    </g>;
   })}
   {displayEndpoint&&endpoint&&endpointSky&&(()=>{
    const dist=173*(90-endpointSky.altitude)/90;
    const x=220+dist*Math.sin(rad(endpointSky.azimuth));
    const y=220-dist*Math.cos(rad(endpointSky.azimuth));
    return <g data-3d-motion-endpoint={moving!.id}
      data-3d-motion-ra={endpoint.ra.toFixed(9)}
      data-3d-motion-decl={endpoint.decl.toFixed(9)}
      data-source-category={category}
      data-native-gap-deg={Number.isFinite(endpointGap)?endpointGap!.toFixed(9):""}>
      <circle cx={x} cy={y} r={10} stroke="var(--xy-chart-aspect-150)"
       fill="none" strokeWidth={1.5} strokeDasharray="4 3"/>
      <text x={x+11} y={y-13} fontSize={10} fill="var(--xy-chart-aspect-150)">
       三维动画终点</text>
      <title>{moving!.id} · 三维动画终点 ·
       RA {endpoint.ra.toFixed(9)}° · Decl {endpoint.decl.toFixed(9)}°</title>
    </g>;
   })()}
   <text x={220} y={217} textAnchor="middle" fill="currentColor" fontSize={11}>
    主限事件
   </text>
   <text x={220} y={232} textAnchor="middle" fill="currentColor" fontSize={10}>
    地平投影
   </text>
  </svg>
  {endpoint&&endpointGap!==null&&Number.isFinite(endpointGap)&&
   <p aria-label="主限二维三维动画坐标口径与角距">
    紫色虚圈为三维迫星动画终点：赤经 {endpoint.ra.toFixed(6)}°，
    赤纬 {endpoint.decl.toFixed(6)}°；与 Swiss 法盘推进迫星真纬坐标的
    球面角距为 {endpointGap.toFixed(6)}°。
    {category==="M"?
     "世俗 M 类采用真实黄纬并依反转旋转号序。":
     "黄道 Z 类采用迫星零黄纬坐标，轴类仍依反转旋转号序。"}
    这是两个坐标口径的差值，不据此判定预测事件计算错误。
   </p>}
  <small>推进迫星（顺向色）与应星（逆向色）不被动画修改；虚圈是由所选主限弧推得的独立三维运动终点。地平线下星体需勾选显示；二维地平投影与三维视图互为参考。</small>
 </section>;
}
