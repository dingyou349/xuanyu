import { Button as ShadcnButton } from "@/components/ui/button";
import { Input as ShadcnInput } from "@/components/ui/input";
import React,{useEffect,useRef,useState} from 'react';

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
 const stepper=(direction:1|-1)=><ShadcnButton unstyled type="button"
  className={`pd-rate-stepper-button box-border m-0 min-h-0 min-w-0 flex-1 w-full cursor-pointer rounded-none border-0 border-l border-xy-border-strong bg-xy-surface-raised p-0 text-[6px] leading-none text-xy-text-secondary shadow-none disabled:cursor-default disabled:opacity-35${direction===-1?' border-t border-t-xy-border-strong':''}${compact?'':' max-[767px]:min-h-[44px] max-[767px]:min-w-[44px] max-[767px]:text-[11px] max-[767px]:border-t-0'}`}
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
 return <span className={`pd-rate-control relative inline-flex w-full min-w-0${compact?' pd-rate-control--compact flex-none w-[86px] md:max-[1200px]:w-[76px]':''}`}>
  <ShadcnInput unstyled className={`pd-rate-field m-0 box-border h-[34px] min-h-[34px] w-full min-w-0 rounded-[4px] border border-xy-border-strong bg-xy-surface-sunken pr-[25px] pl-2 text-sm text-xy-text outline-none focus:border-xy-accent${compact?'':' max-[767px]:h-[44px] max-[767px]:min-h-[44px] max-[767px]:pr-[94px]'}`} aria-label={label} role="spinbutton" aria-valuemin={minRate} aria-valuemax={maxRate}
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
  <span className={`pd-rate-stepper absolute top-px right-px bottom-px flex w-[21px] flex-col overflow-hidden rounded-r-[4px] focus-within:opacity-100${compact?'':' max-[767px]:top-0 max-[767px]:right-0 max-[767px]:bottom-0 max-[767px]:w-[88px] max-[767px]:flex-row-reverse max-[767px]:opacity-100'}`}>{stepper(1)}{stepper(-1)}</span>
 </span>;
}
