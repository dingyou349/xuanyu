import { Input as ShadcnInput } from "@/components/ui/input";
import {useEffect,useState} from 'react';
import {civilMonthDays,parseCivilInputDate} from '../platform/calendar/civilCalendar';
import type {AstroCivilStep} from '../renderers/astroSettings/astroCivilStep';
import {DivinationTimeField,type DivinationMoment} from '../renderers/horary/DivinationTimeField';
import {FieldSelect} from '../components/shared';
import {CivilTimeGroup,CivilTimeStepper} from '../components/time/CivilTimeControls';
import {asRecord,asString,type DirectionParamsLike} from './directionTypes';

const zones=['+00:00','+01:00','+02:00','+03:00','+04:00','+04:30','+05:00','+05:30','+06:00','+07:00','+08:00','+09:00','+10:00','+11:00','+12:00','-01:00','-02:00','-03:00','-04:00','-04:30','-05:00','-05:30','-06:00','-07:00','-07:30','-08:00','-09:00','-10:00','-11:00'];
const zoneLabel=(value:string)=>{const [hours,minutes]=value.slice(1).split(':').map(Number);return `${value[0]==='-'?'西':'东'}${hours+(minutes?minutes/60:0)}${minutes?'':'区'}`;};

/** The reference initially uses the natal era, then the edited target era. */
export function predictiveNatalEra(rawParams:DirectionParamsLike){
 const params=asRecord(rawParams);
 const ad=Number(params.ad);if(ad===1||ad===-1)return ad;
 return (parseCivilInputDate(asString(params.date))?.year??1)<0?-1:1;
}

type Props={name:string;date:string;time:string;zone:string;step:AstroCivilStep;
 onDate:(value:string)=>void;onTime:(value:string)=>void;onZone:(value:string)=>void;
 onStep:(value:AstroCivilStep)=>void;onMove:(direction:1|-1)=>void;onNow:()=>void;
 onMoment:(value:DivinationMoment)=>void;
 onConfirm?:()=>void;onUserEdit?:()=>void;compact?:boolean};

/** Shared reference-style date/time selector for target-based predictive panels. */
export function AstroPredictiveDateControls({name,date,time,zone,step,onDate,onTime,onZone,onStep,onMove,onNow,onMoment,onConfirm,onUserEdit,compact=false}:Props){
 const current=parseCivilInputDate(date);
 const [yearDraft,setYearDraft]=useState(()=>String(Math.abs(current?.year||1)));
 useEffect(()=>{if(current)setYearDraft(String(Math.abs(current.year)));},[date]);
 const [hour,minute,second=0]=time.split(':').map(Number);
 const updateDate=(year:number,month:number,day:number)=>{
  if(!Number.isInteger(year)||year===0||year < -12999||year>16799||month<1||month>12)return;
  const days=civilMonthDays(year,month);if(!days.length)return;
  const selected=days.includes(day)?day:days.filter(d=>d<=day).at(-1)??days[0];
  onDate(`${year<0?'-':''}${String(Math.abs(year)).padStart(4,'0')}-${String(month).padStart(2,'0')}-${String(selected).padStart(2,'0')}`);
 };
 const flushYear=()=>{
  const year=Number(yearDraft);
  if(current&&Number.isInteger(year)&&year>=1&&year<=(current.year<0?12999:16799))updateDate((current.year<0?-1:1)*year,current.month,current.day);
  else if(current)setYearDraft(String(Math.abs(current.year)));
 };
 const updateTime=(h:number,m:number,s:number)=>onTime([h,m,s].map(v=>String(v).padStart(2,'0')).join(':'));
 const fields=<>
  <div className="profection-date-fields">
   <FieldSelect ariaLabel={`${name}纪元`} selectClassName="pdchart-time-select" value={current&&current.year<0?'-1':'1'} onChange={value=>current&&updateDate(Math.abs(current.year)*Number(value),current.month,current.day)} options={[{value:'1',label:'AD'},{value:'-1',label:'BC'}]}/>
   <ShadcnInput unstyled aria-label={`${name}目标年份`} type="number" min={1} max={current&&current.year<0?12999:16799} value={yearDraft} onChange={e=>{onUserEdit?.();setYearDraft(e.target.value);}} onBlur={flushYear} onKeyDown={e=>{if(e.nativeEvent.isComposing||e.keyCode===229)return;if(e.key==='Enter')flushYear();}}/>
   <FieldSelect ariaLabel={`${name}目标月`} selectClassName="pdchart-time-select" value={current?String(current.month):''} onChange={value=>current&&updateDate(current.year,Number(value),current.day)} options={[...(!current?[{value:'',label:'—',disabled:true}]:[]),...Array.from({length:12},(_,i)=>({value:String(i+1),label:`${i+1}月`}))]}/>
   <FieldSelect ariaLabel={`${name}目标日`} selectClassName="pdchart-time-select" value={current?String(current.day):''} onChange={value=>current&&updateDate(current.year,current.month,Number(value))} options={current?civilMonthDays(current.year,current.month).map(day=>({value:String(day),label:String(day)})):[{value:'',label:'—',disabled:true}]}/>
  </div>
  <div className="profection-clock-fields">
   <FieldSelect ariaLabel={`${name}目标时区`} selectClassName="pdchart-time-select" value={zone} onChange={onZone} options={[...(!zones.includes(zone)?[{value:zone,label:zone}]:[]),...zones.map(value=>({value,label:zoneLabel(value)}))]}/>
   <FieldSelect ariaLabel={`${name}目标小时`} selectClassName="pdchart-time-select" value={Number.isFinite(hour)?String(hour):''} onChange={value=>updateTime(Number(value),minute,second)} options={[...(!Number.isFinite(hour)?[{value:'',label:'—',disabled:true}]:[]),...Array.from({length:24},(_,i)=>({value:String(i),label:`${i}点${i%2===0?'子丑寅卯辰巳午未申酉戌亥'[i/2]:''}`}))]}/>
   <FieldSelect ariaLabel={`${name}目标分钟`} selectClassName="pdchart-time-select" value={Number.isFinite(minute)?String(minute):''} onChange={value=>updateTime(hour,Number(value),second)} options={[...(!Number.isFinite(minute)?[{value:'',label:'—',disabled:true}]:[]),...Array.from({length:60},(_,i)=>({value:String(i),label:`${i}分`}))]}/>
   <FieldSelect ariaLabel={`${name}目标秒`} selectClassName="pdchart-time-select" value={Number.isFinite(second)?String(second):''} onChange={value=>updateTime(hour,minute,Number(value))} options={[...(!Number.isFinite(second)?[{value:'',label:'—',disabled:true}]:[]),...Array.from({length:60},(_,i)=>({value:String(i),label:`${i}秒`}))]}/>
  </div>
 </>;
 const actions=<CivilTimeStepper label={name} step={step} onStepChange={onStep} onShift={onMove}
  backwardLabel={`${name}向前一步`} forwardLabel={`${name}向后一步`} stepLabel={`${name}步长`}
  onNow={onNow} onApply={()=>{flushYear();onConfirm?.();}}/>;
 const timeField=<div className="pdchart-time-trigger" style={compact?undefined:{flex:"1 1 100%",width:"100%",minWidth:0}} onFocusCapture={compact?onUserEdit:undefined} onPointerDownCapture={compact?onUserEdit:undefined}>
  <DivinationTimeField label={name} triggerLabel={`${name}时间选择`} value={{date,time,zone}} onCommit={onMoment}
   {...(compact?{step,onStepChange:onStep,onShift:onMove,onNow,stepOptions:['1y','1mo','1d','1h','4m'] as AstroCivilStep[]}:{})}/>
 </div>;
 if(compact)return <>
  <CivilTimeGroup label={null}><div className="pdchart-compact-time">{timeField}{actions}</div></CivilTimeGroup>
  <details className="pdchart-advanced-time" onFocusCapture={onUserEdit} onPointerDownCapture={onUserEdit}><summary>更多日期字段</summary>{fields}</details>
 </>;
 return <CivilTimeGroup label={null} stepper={actions}>{timeField}{fields}</CivilTimeGroup>;
}
