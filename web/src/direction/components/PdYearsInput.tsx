import { Button as ShadcnButton } from "@/components/ui/button";
import { Input as ShadcnInput } from "@/components/ui/input";
import React,{useEffect,useRef} from 'react';
import {normalizePdYears} from '../pdYears';
import './PdYearsInput.css';

type Props={value:number;onChange:(value:number)=>void;onDirty:()=>void;className?:string;label?:string};

/** Preserve in-progress number text while applying the reference's range rules on commit. */
export function PdYearsInput({value,onChange,onDirty,className,label}:Props){
  const input=useRef<HTMLInputElement>(null);
  const initial=useRef(String(value));
  const focused=useRef(false);
  const latestValue=useRef(value);
  const repeatTimer=useRef<number|undefined>(undefined);
  latestValue.current=value;

  useEffect(()=>{if(!focused.current&&input.current)input.current.value=String(value);},[value]);
  useEffect(()=>()=>window.clearTimeout(repeatTimer.current),[]);

  const apply=(next:number)=>{latestValue.current=next;onChange(next);onDirty();};
  const stopRepeat=()=>{
    window.clearTimeout(repeatTimer.current);
    repeatTimer.current=undefined;
  };
  const step=(amount:number)=>{
    const next=normalizePdYears(latestValue.current+amount);
    if(next===latestValue.current){stopRepeat();return false;}
    if(input.current)input.current.value=String(next);
    apply(next);
    return true;
  };
  const startRepeat=(event:React.PointerEvent<HTMLButtonElement>,direction:1|-1)=>{
    if(event.button!==0&&event.button!==undefined)return;
    event.preventDefault();
    stopRepeat();
    try{event.currentTarget.setPointerCapture(event.pointerId);}catch{/* Pointer capture is optional. */}
    const amount=direction*(event.shiftKey?10:1);
    if(!step(amount))return;
    const repeat=()=>{
      if(step(amount))repeatTimer.current=window.setTimeout(repeat,200);
    };
    repeatTimer.current=window.setTimeout(repeat,600);
  };
  const commit=(element:HTMLInputElement)=>{
    const next=element.validity.badInput?latestValue.current:normalizePdYears(element.value);
    element.value=String(next);
    if(next!==latestValue.current)apply(next);
  };
  const stepper=(direction:1|-1)=><ShadcnButton unstyled type="button" className="pd-years-stepper-button"
    aria-label={`${direction===1?'增加':'减少'}${label||'年数'}`}
    disabled={direction===1?value>=3000:value<=1}
    onPointerDown={event=>startRepeat(event,direction)} onPointerUp={stopRepeat}
    onPointerCancel={stopRepeat} onLostPointerCapture={stopRepeat}
    onPointerMove={event=>{
      const rect=event.currentTarget.getBoundingClientRect();
      if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)stopRepeat();
    }}
    onClick={event=>{if(event.detail===0)step(direction);}}>
    <span aria-hidden="true">{direction===1?'▲':'▼'}</span>
  </ShadcnButton>;

  return <span className={`pd-years-control${className?' pd-years-control--compact':''}`}>
    <ShadcnInput unstyled ref={input} type="number" min={1} max={3000} step={1}
      className={`${className||''} pd-years-field`} aria-label={label}
      defaultValue={initial.current} onFocus={()=>{focused.current=true;}}
      onChange={event=>{
        const element=event.currentTarget;
        // A native number input reports an empty value while "-" or "." is being typed.
        if(element.validity.badInput)return;
        const raw=element.value,n=Number(raw);
        // Like InputNumber, keep out-of-range drafts without applying them until commit.
        if(raw!==''&&(n<1||n>3000))return;
        const next=normalizePdYears(raw);
        if(next!==latestValue.current&&(raw===''||n!==next))element.value=String(next);
        apply(next);
      }}
      onKeyDown={event=>{
        if(event.nativeEvent.isComposing)return;
        if(event.key==='Enter'){commit(event.currentTarget);return;}
        if(event.key!=='ArrowUp'&&event.key!=='ArrowDown')return;
        event.preventDefault();step((event.key==='ArrowUp'?1:-1)*(event.shiftKey?10:1));
      }}
      onBlur={event=>{focused.current=false;commit(event.currentTarget);}}/>
    <span className="pd-years-stepper">{stepper(1)}{stepper(-1)}</span>
  </span>;
}
