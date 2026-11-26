import { Button as ShadcnButton } from "@/components/ui/button";
import { Input as ShadcnInput } from "@/components/ui/input";
import React,{useEffect,useRef,useState} from 'react';
import './PdCustomRateInput.css';

const minRate=0.001,maxRate=30;
function formatRate(value:number|null){
 const n=value??1,text=String(n);
 return (text.split('.')[1]||'').length<2?n.toFixed(2):text;
}
function clamped(value:number){return Math.max(minRate,Math.min(maxRate,value));}
function stepRate(value:number,direction:1|-1,shift:boolean){
 // Number#toString may use exponent notation; retain every significant digit
 // while adding the decimal step before converting back to the API's number.
 const [mantissa,exponentText='0']=String(value).toLowerCase().split('e');
 const [whole,fraction='']=mantissa.split('.');
 const exponent=Number(exponentText);
 const precision=Math.max(2,fraction.length-exponent);
 const integer=BigInt(whole+fraction)*10n**BigInt(exponent-fraction.length+precision);
 const increment=(shift?10n:1n)*10n**BigInt(precision-2)*BigInt(direction);
 const sum=integer+increment;
 if(sum<=0n)return minRate;
 const digits=sum.toString().padStart(precision+1,'0');
 return clamped(Number(`${digits.slice(0,-precision)}.${digits.slice(-precision)}`));
}

type Props={value:number|null;onChange:(value:number|null)=>void;onDirty:()=>void;label:string;compact?:boolean};

/** Keep the reference's editable text separate from its selected numeric rate. */
export function PdCustomRateInput({value,onChange,onDirty,label,compact=false}:Props){
 const [draft,setDraft]=useState(()=>formatRate(value));
 const focused=useRef(false);
 const implicitDefault=useRef(value===null);
 const latestValue=useRef(value);
 const repeatTimer=useRef<number|undefined>(undefined);
 latestValue.current=value;
 useEffect(()=>{if(!focused.current){setDraft(formatRate(value));implicitDefault.current=value===null;}},[value]);
 useEffect(()=>()=>window.clearTimeout(repeatTimer.current),[]);
 const stopRepeat=()=>{window.clearTimeout(repeatTimer.current);repeatTimer.current=undefined;};
 const step=(direction:1|-1,shift=false)=>{
  const base=latestValue.current??1;
  const next=stepRate(base,direction,shift);
  if(next===base){stopRepeat();return false;}
  latestValue.current=next;implicitDefault.current=false;setDraft(formatRate(next));onChange(next);onDirty();
  return true;
 };
 const startRepeat=(event:React.PointerEvent<HTMLButtonElement>,direction:1|-1)=>{
  if(event.button!==0&&event.button!==undefined)return;
  event.preventDefault();stopRepeat();
  try{event.currentTarget.setPointerCapture(event.pointerId);}catch{/* Pointer capture is optional. */}
  const shift=event.shiftKey;
  if(!step(direction,shift))return;
  const repeat=()=>{if(step(direction,shift))repeatTimer.current=window.setTimeout(repeat,200);};
  repeatTimer.current=window.setTimeout(repeat,600);
 };
 const finish=(raw:string)=>{
  if(raw.trim()===''||implicitDefault.current){latestValue.current=null;setDraft(formatRate(null));implicitDefault.current=true;onChange(null);return;}
  const n=Number(raw),next=Number.isFinite(n)?clamped(n):latestValue.current;
  latestValue.current=next;
  setDraft(formatRate(next));onChange(next);
 };
 const stepper=(direction:1|-1)=><ShadcnButton unstyled type="button" className="pd-rate-stepper-button"
  aria-label={`${direction===1?'增加':'减少'}${label}`}
  disabled={direction===1?(value??1)>=maxRate:(value??1)<=minRate}
  onPointerDown={event=>startRepeat(event,direction)} onPointerUp={stopRepeat}
  onPointerCancel={stopRepeat} onLostPointerCapture={stopRepeat}
  onPointerMove={event=>{
   const rect=event.currentTarget.getBoundingClientRect();
   if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)stopRepeat();
  }} onClick={event=>{if(event.detail===0)step(direction,event.shiftKey);}}>
  <span aria-hidden="true">{direction===1?'▲':'▼'}</span>
 </ShadcnButton>;
 return <span className={`pd-rate-control${compact?' pd-rate-control--compact':''}`}>
  <ShadcnInput unstyled className="pd-rate-field" aria-label={label} role="spinbutton" aria-valuemin={minRate} aria-valuemax={maxRate}
  aria-valuenow={value??1} type="text" inputMode="decimal" value={draft}
  onFocus={()=>{focused.current=true;}}
  onChange={event=>{
   const raw=event.currentTarget.value;
   if(raw.trim()===''){
    // When a previously selected rate becomes empty, the reference's
    // controlled default reappears immediately; an already-empty value stays empty.
    implicitDefault.current=true;setDraft(latestValue.current===null?'':'1');latestValue.current=null;onChange(null);
   }else{
    implicitDefault.current=false;setDraft(raw);
    const n=Number(raw);
    if(Number.isFinite(n)&&n>=minRate&&n<=maxRate){latestValue.current=n;onChange(n);}
   }
   onDirty();
  }}
  onBlur={event=>{focused.current=false;finish(event.currentTarget.value);}}
  onKeyDown={event=>{
   if(event.key==='Enter'){finish(event.currentTarget.value);return;}
   if(event.key!=='ArrowUp'&&event.key!=='ArrowDown')return;
   event.preventDefault();
   // The reference steps from the last accepted value, even while an
   // out-of-range or incomplete draft is visible.
   step(event.key==='ArrowUp'?1:-1,event.shiftKey);
  }}/>
  <span className="pd-rate-stepper">{stepper(1)}{stepper(-1)}</span>
 </span>;
}
