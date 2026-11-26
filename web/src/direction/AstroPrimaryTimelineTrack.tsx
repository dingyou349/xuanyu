import { Slider } from "@/components/ui/slider";
import { Button as ShadcnButton } from "@/components/ui/button";
/** Two original G4 lanes, source-backed using real primary-direction rows.
 * Cards remain available for dense-event drilldown. */
import React,{useEffect,useLayoutEffect,useMemo,useRef,useState} from "react";
import type {PdEventRow} from "./primaryDirectionEngine";
import {primaryTimelineRowSummary} from "./astroPrimaryTimelineSummary";
import {
 TL_ZOOM_MIN,TL_ZOOM_MAX,TL_PAD_X,TL_DIRECT_HEX,
 TL_CONVERSE_HEX,clampZoom,fitPxPerYear,layoutPrimaryTimeline
} from "./astroPrimaryTimelineLayout";

type Props={
 rows:PdEventRow[];birthMs:number;axisYears:number;selectedSeq?:number;
  disabled?:boolean;age:number;onAge:(age:number)=>void;
  onPreviewAge:(age:number)=>void;
 onSelect:(row:PdEventRow,play?:boolean)=>void;
 ageOf:(row:PdEventRow,birthMs:number)=>number;
};
type ZoomAnchor={age:number;vx:number};
export function AstroPrimaryTimelineTrack({
  rows,birthMs,axisYears,selectedSeq,disabled=false,age,onAge,onPreviewAge,onSelect,ageOf
}:Props){
 const host=useRef<HTMLDivElement>(null);
 const wheelRef=useRef<(e:WheelEvent)=>void>(()=>{});
 const pendingAnchor=useRef<ZoomAnchor|null>(null);
 const [viewportW,setViewportW]=useState(540);
 const [zoom,setZoom]=useState<number|null>(()=>{
  try{const s=localStorage.getItem("horosa.pdsphere.tlZoom");
   return s?clampZoom(Number(s)):null;}catch{return null;}
 });
 const [hoverSeq,setHoverSeq]=useState<number|null>(null);
 const pointerActive=useRef(false);
 const dragAgeRef=useRef<number|null>(null);
 const dragStartAgeRef=useRef<number|null>(null);
 const ppy=zoom??fitPxPerYear(Math.max(120,viewportW-TL_PAD_X*2),
  axisYears);
 const laid=useMemo(()=>layoutPrimaryTimeline(rows,birthMs,
  axisYears,ppy,ageOf),[rows,birthMs,axisYears,ppy,ageOf]);
 const hasRows=laid.events.length>0;
 const [dragAge,setDragAge]=useState<number|null>(null);
 const setTlZoom=(next:number|null,clientX?:number)=>{
  const el=host.current;
  if(el){
   const rect=el.getBoundingClientRect();
   const kx=rect.width>0?el.clientWidth/rect.width:1;
   const vx=clientX===undefined?el.clientWidth/2:
    (clientX-rect.left)*kx;
   pendingAnchor.current={
    age:(el.scrollLeft+vx-TL_PAD_X)/Math.max(.0001,ppy),vx};
  }
  const z=next===null?null:clampZoom(next);
  setZoom(z);
  try{localStorage.setItem("horosa.pdsphere.tlZoom",
   z===null?"":String(z));}catch{}
 };
 useLayoutEffect(()=>{
  if(pendingAnchor.current&&host.current){
   const {age:a,vx}=pendingAnchor.current;
   host.current.scrollLeft=Math.max(0,a*ppy+TL_PAD_X-vx);
   pendingAnchor.current=null;
  }
 },[ppy]);
 useEffect(()=>{
  const el=host.current;if(!el)return;
  const measure=()=>setViewportW(Math.max(120,el.clientWidth||540));
  measure();
  const observer=typeof ResizeObserver==="undefined"?null:
   new ResizeObserver(measure);
  observer?.observe(el);
  return()=>observer?.disconnect();
 },[]);
 wheelRef.current=(e:WheelEvent)=>{
  const el=host.current;if(!el)return;
  if(e.ctrlKey||e.metaKey){
   e.preventDefault();
   setTlZoom(ppy*Math.exp(-e.deltaY*.0022),e.clientX);
  }else if(Math.abs(e.deltaY)>Math.abs(e.deltaX)){
   e.preventDefault();el.scrollLeft+=e.deltaY;
  }
 };
 useEffect(()=>{
  const el=host.current;if(!el)return;
  const handle=(e:WheelEvent)=>wheelRef.current(e);
  el.addEventListener("wheel",handle,{passive:false});
  return()=>el.removeEventListener("wheel",handle);
 },[]);
 const toAge=(x:number,svg:SVGSVGElement)=>{
  const rect=svg.getBoundingClientRect();
  // PointerEvent-less test/old WebView must never poison age/state with NaN.
  const px=Number.isFinite(x)?x:(rect.left||0)+TL_PAD_X;
  const kx=rect.width>0?svg.clientWidth/rect.width:1;
  return Math.max(0,Math.min(axisYears,
   (((px-(rect.left||0))*kx-TL_PAD_X)/Math.max(1,axisYears*ppy))*
   axisYears));
 };
 const clearDrag=()=>{
  pointerActive.current=false;dragAgeRef.current=null;
  dragStartAgeRef.current=null;setDragAge(null);
 };
 const chapter=(ev:typeof laid.events[number])=>{
  if(disabled)return;
  clearDrag();onSelect(ev.row,true);
 };
 const activeSeq=selectedSeq;
 const sub=laid.chipMode?22:11;
 return <div aria-label="主限G4双泳道生命时间轴"
  style={{background:"var(--xy-surface)",borderRadius:6,marginTop:8,
   color:"var(--xy-text-secondary)",fontSize:11}}>
  <div className="primary-sky-track-controls" style={{display:"flex",alignItems:"center",gap:8,
   flexWrap:"wrap",padding:"6px 8px"}}>
   <div className="primary-sky-zoom" style={{display:"flex",alignItems:"center",gap:6}}>
    缩放
    <Slider thumbLabel="主限时间轴缩放每年像素" min={TL_ZOOM_MIN} max={TL_ZOOM_MAX} step={.5}
     value={Math.max(TL_ZOOM_MIN,Math.min(TL_ZOOM_MAX,ppy))}
     onValueChange={value=>setTlZoom(value)}/>
   </div>
   <span aria-label="主限时间轴缩放密度">{ppy.toFixed(1)} px/年</span>
   <ShadcnButton unstyled type="button" onClick={()=>setTlZoom(null)}>适配</ShadcnButton>
   <span data-lod={laid.chipMode?"chip":"dot"}>
    {laid.chipMode?"事件章":"密度色点"}
   </span>
   <span style={{color:TL_DIRECT_HEX}}>● 顺向</span>
   <span style={{color:TL_CONVERSE_HEX}}>● 逆向</span>
   <small>Ctrl/⌘＋滚轮缩放；滚轮横移</small>
  </div>
  <div ref={host} aria-label="主限时间轴横向滚动视口"
   style={{overflowX:"auto",overflowY:"hidden",width:"100%",
    touchAction:"pan-x pan-y",borderTop:"1px solid #273349"}}>
   <svg role="img" aria-label="主限顺逆双泳道三车道"
    width={laid.contentW} height={166}
    style={{display:"block",maxWidth:"none",touchAction:"pan-x pan-y",
     cursor:disabled||!hasRows?"default":"ew-resize"}}
    onPointerDown={e=>{
     if(disabled||!hasRows)return;
     e.preventDefault();pointerActive.current=true;
     dragStartAgeRef.current=age;
     try{e.currentTarget.setPointerCapture(e.pointerId);}catch{}
     const next=toAge(e.clientX,e.currentTarget);
     dragAgeRef.current=next;setDragAge(next);onPreviewAge(next);
    }}
    onPointerMove={e=>{
     if(!pointerActive.current||disabled)return;
     const next=toAge(e.clientX,e.currentTarget);
     dragAgeRef.current=next;setDragAge(next);onPreviewAge(next);
    }}
    onPointerUp={e=>{
     const at=dragAgeRef.current;
     clearDrag();
     try{e.currentTarget.releasePointerCapture(e.pointerId);}catch{}
     if(!disabled&&at!==null)onAge(at);
    }}
    onPointerCancel={()=>{
     const start=dragStartAgeRef.current;
     clearDrag();
     if(start!==null&&!disabled)onPreviewAge(start);
    }}>
    <rect x={TL_PAD_X-8} y={laid.directTop-5}
     width={laid.contentW-TL_PAD_X*2+16}
     height={laid.laneH+10} rx={6}
     fill={TL_DIRECT_HEX} fillOpacity=".06"
     stroke={TL_DIRECT_HEX} strokeOpacity=".18"/>
    <rect x={TL_PAD_X-8} y={laid.converseTop-5}
     width={laid.contentW-TL_PAD_X*2+16}
     height={laid.laneH+10} rx={6}
     fill={TL_CONVERSE_HEX} fillOpacity=".05"
     stroke={TL_CONVERSE_HEX} strokeOpacity=".16"/>
    <line x1={TL_PAD_X} x2={laid.contentW-TL_PAD_X}
     y1={laid.axisY} y2={laid.axisY} stroke="#55688a"/>
    {Array.from({length:Math.floor(axisYears/laid.tickStep)+1},
     (_,i)=>i*laid.tickStep).map(a=>{
      const x=TL_PAD_X+a*ppy;
      return <g key={"tick"+a}>
       <line x1={x} x2={x} y1={11} y2={158}
        stroke="#3d4f6e" strokeOpacity=".32"/>
       <text x={x} y={laid.axisY-7} fontSize={10.5}
        fill="#a8bcd8" textAnchor="middle">{a}</text>
      </g>;
    })}
    {Number.isFinite(birthMs)&&(()=>{
     const today=(Date.now()-birthMs)/(365.2425*86400000);
     if(today<0||today>axisYears)return null;
     const x=TL_PAD_X+today*ppy;
     return <g aria-label="主限时间轴今日位置">
      <line x1={x} x2={x} y1={4} y2={155}
       stroke="#ff6b6b" strokeDasharray="4 3"/>
      <text x={x} y={10} textAnchor="middle" fill="#ff6b6b">今</text>
     </g>;
    })()}
    {dragAge!==null&&<line
     x1={TL_PAD_X+dragAge*ppy} x2={TL_PAD_X+dragAge*ppy}
     y1={5} y2={155} stroke="#c3d3ee"/>}
    {laid.events.map(ev=>{
     const active=ev.row.seq===activeSeq;
     const hovered=ev.row.seq===hoverSeq;
     const color=ev.conv?TL_CONVERSE_HEX:TL_DIRECT_HEX;
     const dot= !laid.chipMode||(ev.overflow&&!active);
     const node=dot?
      <circle cx={ev.x} cy={ev.y+(laid.chipMode?9:0)}
       r={active?ev.r+2.4:hovered?ev.r+1.6:ev.overflow?2.2:ev.r}
       fill={color}
       fillOpacity={active||hovered?1:ev.overflow?.5:ev.op}
       stroke={active?"#fff":"none"} strokeWidth={active?1.6:0}/>:
      <g>
       <rect x={ev.x-ev.w/2} y={ev.y} rx={4} width={ev.w}
        height={18} fill={color}
        fillOpacity={active?.5:hovered?.3:.2}
        stroke={color} strokeOpacity={active?.95:.7}
        strokeWidth={active?1.6:1.1}/>
       <text x={ev.x} y={ev.y+13} textAnchor="middle"
        fill={active?"#fff":color} fontSize={12.5}>
        {ev.segs.map((seg,i)=><tspan key={i}
         style={seg.astro?{fontFamily:"ywastrochart"}:{}}>
         {seg.t}</tspan>)}
       </text>
      </g>;
     return <g key={ev.row.seq}
      data-seq={ev.row.seq}
      data-event-lane={ev.conv?"converse":"direct"}
      data-sub-lane={ev.lane}
      data-event-lod={dot?"dot":"chip"}
      role="button" aria-label={`主限事件 ${ev.row.seq} ${primaryTimelineRowSummary(ev.row)}`}
      tabIndex={disabled?-1:0} aria-disabled={disabled}
      aria-pressed={active}
      onPointerEnter={()=>setHoverSeq(ev.row.seq)}
      onPointerLeave={()=>setHoverSeq(null)}
      onPointerDown={e=>e.stopPropagation()}
      onClick={e=>{e.stopPropagation();chapter(ev);}}
      onKeyDown={e=>{
       if(e.key==="Enter"||e.key===" "){
        e.preventDefault();chapter(ev);
       }
      }} style={{cursor:disabled?"not-allowed":"pointer"}}>
      {node}
      <title>{primaryTimelineRowSummary(ev.row)}</title>
     </g>;
    })}
   </svg>
  </div>
 </div>;
}
