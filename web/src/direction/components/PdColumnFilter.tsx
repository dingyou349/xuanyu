import { Button as ShadcnButton } from "@/components/ui/button";
import { Input as ShadcnInput } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import React,{useContext,useEffect,useRef,useState} from 'react';
import {TechniqueVisibility} from '../../pages/technique/TechniqueVisibility';
import {PdBodyGlyph} from './PdSourceText';

type Option={value:string;label:string};
interface Props{
 label:string;
 options?:Option[];
 selected:string[];
 onApply:(values:string[])=>void;
 date?:boolean;
}
export function PdColumnFilter({label,options=[],selected,onApply,date=false}:Props){
 const visible=useContext(TechniqueVisibility);
 const [open,setOpen]=useState(false),[draft,setDraft]=useState<string[]>(selected);
 const trigger=useRef<HTMLButtonElement>(null),popup=useRef<HTMLDivElement>(null);
 useEffect(()=>{if(!visible)setOpen(false);},[visible]);
 // The source table applies a star draft on pointer-down, before the outside
 // control's click runs. Base UI owns positioning, keyboard and focus.
 useEffect(()=>{
  if(!open)return;
  const outside=(event:PointerEvent)=>{
   if(event.pointerType&&event.pointerType!=='mouse')return;
   const target=event.target as Node;
   if(!trigger.current?.contains(target)&&!popup.current?.contains(target)){
    if(!date)onApply(draft);
    setOpen(false);
   }
  };
  document.addEventListener('pointerdown',outside);
  return()=>document.removeEventListener('pointerdown',outside);
 },[open,date,draft,onApply]);
 const changeOpen=(next:boolean)=>{
  if(next)setDraft(selected);
  else if(!date)onApply(draft);
  setOpen(next);
 };
 const commit=(values:string[])=>{onApply(values);setOpen(false);};
 return <Popover open={visible&&open} onOpenChange={changeOpen}>
  <PopoverTrigger render={<ShadcnButton unstyled ref={trigger} type="button" className={`pd-column-filter-trigger ${selected.length?'is-filtered':''}`}
   aria-label={`${label}筛选`}/> }>
   {date?<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="6.5" cy="6.5" r="4"/><path d="M9.5 9.5 13.5 13.5"/></svg>:
    <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 3h12L9.5 8v4l-3 1V8z"/></svg>}
  </PopoverTrigger>
  <PopoverContent unstyled ref={popup} align="end" collisionPadding={8} aria-label={`${label}筛选`}
   className="pd-column-filter-popup">
   {date?<ShadcnInput unstyled autoFocus aria-label={`${label}筛选年份`} placeholder="输入年份" value={draft[0]||''}
    onChange={e=>setDraft(e.target.value?[e.target.value]:[])}
    onKeyDown={e=>{if(e.nativeEvent.isComposing||e.keyCode===229)return;if(e.key==='Enter'){e.preventDefault();commit(draft);}}}/>:
    <div className="pd-column-filter-options">{options.map(option=><label key={option.value}>
     <Checkbox nativeButton render={<button type="button"/>} aria-label={option.label} checked={draft.includes(option.value)} onCheckedChange={checked=>{
      setDraft(checked?[...draft,option.value]:draft.filter(v=>v!==option.value));
     }}/><span><PdBodyGlyph body={option.value} label={option.label}/></span></label>)}</div>}
   <div className="pd-column-filter-actions">
    <ShadcnButton unstyled type="button" onClick={()=>setDraft([])}>重置</ShadcnButton>
    <ShadcnButton unstyled type="button" onClick={()=>commit(draft)}>{date?'搜索':'确定'}</ShadcnButton>
   </div>
  </PopoverContent>
 </Popover>;
}
