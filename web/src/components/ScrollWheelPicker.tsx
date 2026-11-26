import React, {useMemo,useRef,useLayoutEffect,memo} from "react";
import {WheelPicker} from "./ui/wheel-picker";

export interface WheelItem<T = unknown> { label:string|number; value:T; }
export interface WheelColumnProps<T = unknown> {
 items:WheelItem<T>[]; value:T; onChange:(value:T)=>void;
 itemHeight?:number; visibleCount?:number; className?:string; ariaLabel?:string;
}

function WheelColumnInner<T>({items,value,onChange,itemHeight=44,visibleCount=5,className="",ariaLabel}:WheelColumnProps<T>){
 const visual=useRef<HTMLDivElement>(null),search=useRef({text:"",time:0});
 const selectedIndex=Math.max(0,items.findIndex(item=>item.value===value));
 const options=useMemo(()=>items.map((item,index)=>({value:index,label:item.label,textValue:String(item.label)})),[items]);
 const numericOrder=items.length>0&&items.every((item,index)=>{
  const previous=items[index-1]?.value;
  return typeof item.value==="number"&&Number.isFinite(item.value)&&(index===0||(typeof previous==="number"&&item.value>previous));
 });
 const commit=(index:number)=>{
  const next=items[Math.max(0,Math.min(items.length-1,index))];
  if(next&&next.value!==value)onChange(next.value);
 };
 // The upstream visual primitive has keyboard physics but no ARIA contract.
 // Keep one named spinbutton as the tab stop and expose actual domain values.
 useLayoutEffect(()=>{
  const inner=visual.current?.querySelector<HTMLElement>('[data-rwp]');
  if(inner)inner.tabIndex=-1;
 },[items.length]);
 const keyDown=(event:React.KeyboardEvent<HTMLDivElement>)=>{
  if(event.nativeEvent.isComposing||event.keyCode===229)return;
  const next=event.key==="ArrowUp"?selectedIndex+1:event.key==="ArrowDown"?selectedIndex-1:
   event.key==="PageUp"?selectedIndex+5:event.key==="PageDown"?selectedIndex-5:
   event.key==="Home"?0:event.key==="End"?items.length-1:null;
  if(next!==null){event.preventDefault();event.stopPropagation();commit(next);return;}
  if(event.key.length!==1||event.ctrlKey||event.metaKey||event.altKey)return;
  const now=Date.now(),previous=now-search.current.time<500?search.current.text:"";
  const query=previous+event.key;
  let index=items.findIndex(item=>String(item.label).toLocaleLowerCase().startsWith(query.toLocaleLowerCase()));
  if(index<0)index=items.findIndex(item=>String(item.label).toLocaleLowerCase().startsWith(event.key.toLocaleLowerCase()));
  search.current={text:index<0?"":query,time:now};
  if(index>=0){event.preventDefault();event.stopPropagation();commit(index);}
 };
 return <div className={`wheel-column-wrapper ${className}`} style={{height:itemHeight*visibleCount}}
  role="spinbutton" tabIndex={0} aria-label={ariaLabel}
  aria-valuemin={numericOrder?items[0].value as number:items.length?1:0}
  aria-valuemax={numericOrder?items[items.length-1].value as number:items.length}
  aria-valuenow={numericOrder?items[selectedIndex].value as number:items.length?selectedIndex+1:0}
  aria-valuetext={items.length?String(items[selectedIndex]?.label??""):"无可选项"}
  aria-disabled={!items.length||undefined} onKeyDownCapture={keyDown}
  onWheel={event=>{if(event.target===event.currentTarget&&event.deltaY){event.preventDefault();commit(selectedIndex+Math.sign(event.deltaY));}}}
  onPointerDownCapture={event=>event.currentTarget.focus({preventScroll:true})}
  onFocusCapture={event=>{if(event.target!==event.currentTarget)event.currentTarget.focus({preventScroll:true});}}>
  <div ref={visual} data-rwp-wrapper className="xy-wheel-visual" aria-hidden="true">
   {items.length?<WheelPicker options={options} value={selectedIndex} onValueChange={commit}
    infinite={false} optionItemHeight={itemHeight} visibleCount={Math.max(8,Math.ceil(visibleCount*3/4)*4)}/>:
    <span className="xy-wheel-empty">无可选项</span>}
  </div>
 </div>;
}
export const WheelColumn=memo(WheelColumnInner) as <T,>(props:WheelColumnProps<T>)=>React.ReactElement;
export interface ScrollWheelPickerProps { children:React.ReactNode; className?:string; }
export function ScrollWheelPicker({children,className=""}:ScrollWheelPickerProps){
 return <div className={`scroll-wheel-picker-container ${className}`}>{children}</div>;
}
