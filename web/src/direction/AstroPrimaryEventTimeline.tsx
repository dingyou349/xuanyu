import { Slider } from "@/components/ui/slider";
import { Button as ShadcnButton } from "@/components/ui/button";
/** Compact original-source primary direction lifecycle selector.
 * Inputs are ONLY genuine rows produced by fetchPrimaryDirections; the
 * timeline never constructs event dates/angles by interpolation.
 * Source: Windows pdSphereMath.js rowDateMs/rowAgeYears/
 * nearestRowIndexByAge and AstroPDSphere.handleTimelineUp (300ms).
 */
import React,{useEffect,useMemo,useRef,useState} from "react";
import {FieldSelect} from "../components/shared/FieldSelect";
import type {PdEventRow} from "./primaryDirectionEngine";
import type {PdQueryParams} from "./primaryDirectionEngine";
import {AstroPrimaryTimelineTrack} from "./AstroPrimaryTimelineTrack";
import {TL_YEAR_OPTIONS} from "./astroPrimaryTimelineLayout";
const YEAR_MS=365.2425*86400000;
export const ORIGINAL_PRIMARY_TIMELINE_DEBOUNCE_MS=300;
function primaryRowDateMs(text:string):number{
 const raw=String(text||"").trim().replace(/\//g,"-");
 return raw?Date.parse(raw):NaN;
}
export function originalPrimaryRowAge(row:{date:string;degree:number},
 birthMs:number):number{
 const arcAbs=Math.abs(Number(row?.degree))||0;
 const t=primaryRowDateMs(row?.date);
 if(Number.isFinite(t)&&Number.isFinite(birthMs)){
  const age=(t-birthMs)/YEAR_MS;
  if(Number.isFinite(age)&&age>=0)return age;
 }
 return arcAbs;
}
export function originalNearestPrimaryRowIndex(
 rows:ReadonlyArray<{date:string;degree:number}>,age:number,birthMs:number
):number{
 if(!Array.isArray(rows)||rows.length===0||!Number.isFinite(age))return -1;
 let best=-1,distance=Infinity;
 rows.forEach((r,i)=>{
  const d=Math.abs(originalPrimaryRowAge(r,birthMs)-age);
  if(d<distance){best=i;distance=d;}
 });
 return best;
}
export function originalPrimaryBirthMs(params:PdQueryParams|null):number{
 if(!params)return NaN;
 const birth=String(params.birth||`${params.date} ${params.time}`);
 return primaryRowDateMs(birth);
}
type Props={
 rows:PdEventRow[];
 selectedSeq?:number;
 params:PdQueryParams|null;
 axisYears:number;
 baseYears?:number;
 axisYearsOverride?:number|null;
 onAxisYearsChange?:(years:number|null)=>void;
 disabled?:boolean;
 onSelect:(row:PdEventRow,play?:boolean)=>void;
 collapsible?:boolean;
 collapsed?:boolean;
 onToggleCollapsed?:()=>void;
};
export function AstroPrimaryEventTimeline({
 rows,selectedSeq,params,axisYears,baseYears=axisYears,
 axisYearsOverride=null,onAxisYearsChange,disabled=false,onSelect,
 collapsible=false,collapsed=false,onToggleCollapsed,
}:Props){
 const birthMs=useMemo(()=>originalPrimaryBirthMs(params),[params]);
 const [age,setAge]=useState(0);
 const timer=useRef<ReturnType<typeof setTimeout>|null>(null);
 const ordered=useMemo(()=>[...rows].filter(r=>Number.isFinite(r.degree))
  .sort((a,b)=>originalPrimaryRowAge(a,birthMs)-
   originalPrimaryRowAge(b,birthMs)||a.seq-b.seq),[rows,birthMs]);
 const selected=ordered.find(r=>r.seq===selectedSeq);
 const selectedAge=selected?originalPrimaryRowAge(selected,birthMs):null;
 const current=originalNearestPrimaryRowIndex(ordered,age,birthMs);
 const preview=current>=0?ordered[current]:null;
 const ageMax=Math.max(1,Number.isFinite(axisYears)?axisYears:100);
 useEffect(()=>{
  if(selectedAge!==null)setAge(Math.max(0,Math.min(ageMax,selectedAge)));
 },[selectedSeq,selectedAge,ageMax]);
 useEffect(()=>()=>{if(timer.current)clearTimeout(timer.current);},[]);
 useEffect(()=>{
  if(timer.current){clearTimeout(timer.current);timer.current=null;}
 },[rows,params,disabled]);

 const commit=(row:PdEventRow,play=false)=>{
  if(timer.current){clearTimeout(timer.current);timer.current=null;}
   if(!disabled){setAge(Math.max(0,Math.min(ageMax,
    originalPrimaryRowAge(row,birthMs))));onSelect(row,play);}
 };
 const chooseAge=(nextAge:number)=>{
  if(disabled||!Number.isFinite(nextAge))return;
  const next=Math.max(0,Math.min(ageMax,nextAge));setAge(next);
  if(timer.current)clearTimeout(timer.current);
  timer.current=setTimeout(()=>{
   timer.current=null;
   const i=originalNearestPrimaryRowIndex(ordered,next,birthMs);
   if(i>=0)onSelect(ordered[i]);
  },ORIGINAL_PRIMARY_TIMELINE_DEBOUNCE_MS);
 };
 const previous=selected?ordered.findIndex(r=>r.seq===selected.seq):current;
 const disabledControl=disabled||ordered.length===0;
 return <section aria-label="主限真实事件生命时间轴"
  className={`primary-sky-timeline${collapsed?" is-collapsed":""}`}>
  <div className="pd-timeline-head">
   <div className="pd-timeline-head-main">
    <strong>主限生命时间轴</strong>
    <span className="pd-timeline-count xy-telemetry-num">{ordered.length} 条已计算事件 · {ageMax} 年</span>
    {onAxisYearsChange&&<div className="primary-sky-axis-label">
     <span>年龄轴 0–</span>
     <FieldSelect ariaLabel="主限年龄轴真实计算上限" disabled={disabled}
      value={axisYearsOverride===null?"follow":String(axisYearsOverride)}
      onChange={value=>onAxisYearsChange(value==="follow"?null:Number(value))}
      options={[
       {value:"follow",label:`跟随主限（${baseYears}）`},
       ...(axisYearsOverride!==null&&!TL_YEAR_OPTIONS.some(y=>y===axisYearsOverride)
        ?[{value:String(axisYearsOverride),label:`${axisYearsOverride}（已保存）`}]:[]),
       ...TL_YEAR_OPTIONS.map(year=>({value:String(year),label:String(year)}))
      ]}/>
     <span>岁</span>
    </div>}
    {onAxisYearsChange&&<small className="pd-timeline-axis-note">更改年限重新运行主限原生计算。</small>}
   </div>
   <div className="pd-timeline-head-actions">
    <div className="primary-sky-step-buttons">
     <ShadcnButton unstyled type="button" className="pd-timeline-step-btn" disabled={disabledControl||previous<=0}
      onClick={()=>ordered[previous-1]&&commit(ordered[previous-1])}>
      上一实际事件
     </ShadcnButton>
     <ShadcnButton unstyled type="button" className="pd-timeline-step-btn" disabled={disabledControl||
      previous>=ordered.length-1}
      onClick={()=>ordered[previous+1]&&commit(ordered[previous+1])}>
      下一实际事件
     </ShadcnButton>
    </div>
    {collapsible&&onToggleCollapsed&&<ShadcnButton variant="outline" size="compact" type="button"
     className="pd-timeline-collapse-btn"
     aria-expanded={!collapsed}
     aria-label={collapsed?"展开主限时间轴":"收起主限时间轴"}
     onClick={onToggleCollapsed}>
     {collapsed?"展开时间轴":"收起"}
    </ShadcnButton>}
   </div>
  </div>
  <div className="pd-timeline-status-row">
   <div aria-label="主限时间轴最近真实事件" role="status" className="pd-timeline-preview xy-telemetry-num">
    {preview?<>最近已计算应期：{preview.date}（
     {originalPrimaryRowAge(preview,birthMs).toFixed(2)} 岁） ·
     {preview.isConverse?"逆向":"顺向"} · {preview.promittorId}
     {" → "}{preview.significatorId} · 弧 {preview.degree.toFixed(6)}°
    </>:"当前尚无可定位的真实主限事件。"}
   </div>
   {disabled&&<span role="status" className="pd-timeline-stale-note">参数已变化或正在计算，请先刷新真实年表。</span>}
  </div>
  {!collapsed&&<div className="pd-timeline-body">
   <div className="pd-timeline-scrubber">
    <span className="pd-timeline-scrubber-label xy-telemetry-num">年龄定位（约 {age.toFixed(2)} 岁）</span>
    <Slider thumbLabel="主限真实事件年龄定位" min={0} max={ageMax} step={0.01}
     value={age} disabled={disabledControl} className="pd-timeline-age-slider"
     onValueChange={chooseAge}/>
   </div>
   <AstroPrimaryTimelineTrack
    rows={rows} birthMs={birthMs} axisYears={ageMax}
    selectedSeq={selectedSeq} disabled={disabledControl}
    age={age} onAge={chooseAge} onPreviewAge={next=>{
     if(timer.current){clearTimeout(timer.current);timer.current=null;}
     setAge(next);
    }}
    ageOf={originalPrimaryRowAge}
    onSelect={commit}/>
   <small className="pd-timeline-footer-note">按应期日期与出生时刻计算年龄（365.2425天/年）；
    拖动年龄滑杆、用鼠标拖动或点击轨道后，停顿300ms定位到最近真实事件；
    触屏横滑用于浏览轨道。不对年份、主限弧或星体位置插值。</small>
  </div>}
 </section>;
}
