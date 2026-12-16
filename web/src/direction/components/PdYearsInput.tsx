import { Button as ShadcnButton } from "@/components/ui/button";
import { Input as ShadcnInput } from "@/components/ui/input";
import React,{useEffect,useRef} from 'react';
import {normalizePdYears} from '../pdYears';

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
  const compact=Boolean(className);
  const stepper=(direction:1|-1)=><ShadcnButton unstyled type="button"
    className={`pd-years-stepper-button box-border m-0 min-h-0 min-w-0 flex-1 w-full cursor-pointer rounded-none border-0 border-l border-xy-border-strong bg-xy-surface-raised p-0 text-[6px] leading-none text-xy-text-secondary shadow-none disabled:cursor-default disabled:opacity-35${direction===-1?' border-t border-t-xy-border-strong':''}${compact?'':' max-[767px]:min-h-[44px] max-[767px]:min-w-[44px] max-[767px]:text-[11px] max-[767px]:border-t-0'}`}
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

  return <span className={`pd-years-control relative mt-[7px] inline-flex w-full min-w-0${compact?' pd-years-control--compact w-[68px]':''}`}>
    <ShadcnInput unstyled ref={input} type="number" min={1} max={3000} step={1}
      className={`${className||''} pd-years-field mt-0 box-border w-full min-w-0 pr-[25px]${compact?'':' max-[767px]:pr-[94px]'}`} aria-label={label}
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
    <span className={`pd-years-stepper absolute top-px right-px bottom-px flex w-[21px] flex-col overflow-hidden rounded-r-[5px] focus-within:opacity-100${compact?'':' max-[767px]:top-0 max-[767px]:right-0 max-[767px]:bottom-0 max-[767px]:w-[88px] max-[767px]:flex-row-reverse max-[767px]:opacity-100'}`}>{stepper(1)}{stepper(-1)}</span>
  </span>;
}
