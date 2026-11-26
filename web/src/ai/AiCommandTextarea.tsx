import { Button as ShadcnButton } from "@/components/ui/button";
import { Textarea as ShadcnTextarea } from "@/components/ui/textarea";
import {useRef,useState,useEffect,useId,type RefObject} from 'react';
import {commandSuggestions,type CommandContext} from './commandSupport';

export function AiCommandTextarea({
  value, onChange, onSend, disabled, context, enterSends = true,
  label = "输入研判问题", placeholder = "输入问题…", submitWithModifier = false, inputRef,
}: {
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  disabled: boolean;
  context: CommandContext;
  enterSends?: boolean;
  label?: string;
  placeholder?: string;
  submitWithModifier?: boolean;
  inputRef?: RefObject<HTMLTextAreaElement | null>;
}) {
  const localRef = useRef<HTMLTextAreaElement>(null);
  const ref = inputRef ?? localRef;
  const composing = useRef(false);
  const listId=useId();
  const [index,setIndex]=useState(0);const [closedValue,setClosedValue]=useState<string|null>(null);
  const items=closedValue===value?[]:commandSuggestions(value,context);
  const availableIndices=items.flatMap((item,at)=>item.available?[at]:[]);
  const activeIndex=availableIndices.includes(index)?index:(availableIndices[0]??-1);
  useEffect(()=>{setIndex(0);if(closedValue!==null&&closedValue!==value)setClosedValue(null);if(ref.current){ref.current.style.height='auto';ref.current.style.height=`${Math.min(ref.current.scrollHeight,120)}px`;}},[value,closedValue]);
  useEffect(()=>{if(activeIndex>=0&&ref.current===document.activeElement)document.getElementById(`${listId}-option-${activeIndex}`)?.scrollIntoView?.({block:'nearest'});},[activeIndex,listId,value]);
  const pick=(at:number)=>{const item=items[at];if(item?.available){setClosedValue(item.value);onChange(item.value);ref.current?.focus();}};
  return <div className="ai-command-composer">
    {items.length>0&&<div id={listId} role="listbox" aria-label="斜杠命令与参数补全" className="ai-command-list">
      {items.map((item,at)=><ShadcnButton unstyled type="button" role="option" id={`${listId}-option-${at}`} tabIndex={-1} aria-selected={at===activeIndex} aria-disabled={!item.available} key={item.value} className={at===activeIndex?'is-selected':''} onMouseDown={event=>event.preventDefault()} onClick={()=>pick(at)}>
        <strong>{item.label}</strong><small>{item.hint}</small>{!item.available&&<span>不可用</span>}
      </ShadcnButton>)}
    </div>}
    <ShadcnTextarea  ref={ref} className="ai-input-textarea" aria-label={label} aria-autocomplete="list" aria-controls={items.length?listId:undefined} aria-activedescendant={activeIndex>=0?`${listId}-option-${activeIndex}`:undefined} placeholder={placeholder} rows={1} maxLength={2000} value={value}
      aria-keyshortcuts={submitWithModifier ? "Control+Enter Meta+Enter" : undefined}
      onChange={event=>{setClosedValue(null);onChange(event.target.value);}} onCompositionStart={()=>{composing.current=true;}} onCompositionEnd={()=>{composing.current=false;}}
      onKeyDown={event=>{
        if(composing.current||event.nativeEvent.isComposing||event.keyCode===229)return;
        if(event.key==='Escape'&&items.length){event.preventDefault();setClosedValue(value);return;}
        if(items.length&&['ArrowDown','ArrowUp'].includes(event.key)){if(availableIndices.length){event.preventDefault();const next=(availableIndices.indexOf(activeIndex)+(event.key==='ArrowDown'?1:-1)+availableIndices.length)%availableIndices.length;setIndex(availableIndices[next]);}return;}
        if(items.length&&['Tab','Enter'].includes(event.key)&&!event.shiftKey){if(activeIndex>=0){event.preventDefault();pick(activeIndex);}else if(event.key==='Enter'){event.preventDefault();}return;}
        if (event.key === 'Enter' && !event.shiftKey && (enterSends || (submitWithModifier && (event.ctrlKey || event.metaKey)))) {
          event.preventDefault();
          if (!disabled && value.trim()) onSend();
        }
      }}/>
  </div>;
}
