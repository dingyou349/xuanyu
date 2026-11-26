import { useBoundedFloating, floatingPortalContainer } from "@/components/shared/floatingPosition";
import { Button as ShadcnButton } from "@/components/ui/button";
import {useCallback,useContext,useEffect,useId,useLayoutEffect,useRef,useState,type FocusEvent,type KeyboardEvent,type PointerEvent,type MouseEvent} from 'react';
import {createPortal} from 'react-dom';
import {TechniqueVisibility} from '../../pages/technique/TechniqueVisibility';
import {useAstroMeaning} from '../astroSettings/astroMeaningStore';
import {PLANET_ZH,ZODIAC_SIGNS,splitReferenceDegree} from './astroConstants';
// @ts-expect-error reference JavaScript data module
import {appendAstroMeaningTips,buildAspectMeaningTip,buildMeaningTipByCategory,buildSignMeaningTip} from '../astroClassical/astroMeaningData';
// @ts-expect-error reference JavaScript label maps
import {AstroMsgCN} from '../astroClassical/astroText';

export type AstroMeaningTip={title?:string;tips?:string[]};
type Tip=AstroMeaningTip;
type Active={tip:Tip;anchor:Element};
const textName=(id:string)=>PLANET_ZH[id]||AstroMsgCN[id]||id;

export function planetMeaning(id:string,lon:number):Tip|null{
 if(!buildMeaningTipByCategory('planet',id)||!Number.isFinite(lon))return null;
 const value=((lon%360)+360)%360,sign=ZODIAC_SIGNS[Math.floor(value/30)];
 const [deg,min]=splitReferenceDegree(value%30),[whole,wholeMin]=splitReferenceDegree(value);
 return appendAstroMeaningTips({title:`${textName(id)}：${sign.zh}${deg}º${min}'`,tips:[`黄经：${whole}º${wholeMin}'； ${Math.round(value*10000)/10000}º`]},'planet',id);
}
export function signMeaning(id:string):Tip|null{return buildSignMeaningTip(id);}
export function houseMeaning(id:string):Tip|null{return buildMeaningTipByCategory('house',id);}
export function bodyMeaning(id:string):Tip|null{return buildMeaningTipByCategory('planet',id);}
export function aspectMeaning(degree:number,id1:string,id2:string):Tip|null{return buildAspectMeaningTip(degree,{id:id1},{id:id2});}
export function meaningLabel(id:string){return textName(id);}

function formattedLine(line:string){
 return line.split(/(\*\*[^*]+\*\*)/g).filter(Boolean).map((part,i)=>part.startsWith('**')&&part.endsWith('**')?<strong key={i}>{part.slice(2,-2)}</strong>:part);
}

/** The same source text is used by wheel tooltips and contextual readings. */
export function AstroMeaningContent({tip}:{tip:AstroMeaningTip}){
 return <>
  {tip.title&&<div className="astro-meaning-title mb-2 border-b border-xy-border-strong pb-1.5 text-[17px] leading-6 font-bold">{tip.title}</div>}
  {(tip.tips||[]).map((line,i)=>line.trim()==='=='?<hr key={i} className="astro-meaning-divider border-0 border-t border-xy-border-strong"/>:
   /^#+\s+/.test(line.trim())?<div key={i} className="astro-meaning-subtitle my-1.5 font-bold">{formattedLine(line.trim().replace(/^#+\s+/,''))}</div>:
   <p key={i} className="astro-meaning-line mt-0 mb-[3px] whitespace-pre-wrap">{formattedLine(line)}</p>)}
 </>;
}

/** Shared for SVG and HTML: one viewport-bounded, scrollable explanation at a time. */
export function useAstroMeaningTooltip(){
 const enabled=useAstroMeaning();
 const visible=useContext(TechniqueVisibility);
 const [active,setActive]=useState<Active|null>(null);
 const tooltipId=useId();
 const popup=useRef<HTMLDivElement>(null);
 const position=useBoundedFloating(popup,active?.anchor??null,{margin:14,gapY:8,flipY:true},active?.tip);
 const timer=useRef<ReturnType<typeof setTimeout>|null>(null);
 const pinned=useRef(false);
 const suppressFocus=useRef(false);
 const focusAnchor=useCallback((anchor:Element)=>{
  if(!anchor.isConnected||!(anchor instanceof HTMLElement||anchor instanceof SVGElement))return;
  suppressFocus.current=true;anchor.focus();suppressFocus.current=false;
 },[]);
 const cancelClose=useCallback(()=>{if(timer.current!==null){clearTimeout(timer.current);timer.current=null;}},[]);
 const close=useCallback(()=>{cancelClose();pinned.current=false;setActive(null);},[cancelClose]);
 const scheduleClose=useCallback(()=>{cancelClose();if(!pinned.current)timer.current=setTimeout(()=>setActive(null),140);},[cancelClose]);
 const show=useCallback((anchor:Element,tip:Tip)=>{cancelClose();setActive({anchor,tip});},[cancelClose]);
 useEffect(()=>{if(!enabled)close();},[enabled,close]);
 useEffect(()=>{if(!visible)close();},[visible,close]);
 useEffect(()=>()=>cancelClose(),[cancelClose]);
 useEffect(()=>{
  if(!active)return;
  const key=(e:globalThis.KeyboardEvent)=>{if(e.key==='Escape'){
   const restore=popup.current?.contains(document.activeElement);
   close();if(restore)focusAnchor(active.anchor);
  }};
  const outside=(e:globalThis.PointerEvent)=>{const target=e.target as Node;if(!active.anchor.contains(target)&&!popup.current?.contains(target))close();};
  document.addEventListener('keydown',key);document.addEventListener('pointerdown',outside);
  return ()=>{document.removeEventListener('keydown',key);document.removeEventListener('pointerdown',outside);};
 },[active,close,focusAnchor]);
 useLayoutEffect(()=>{
  if(!active||!enabled||!visible)return;
  const anchor=active.anchor;
  const ids=(anchor.getAttribute('aria-describedby')||'').split(/\s+/).filter(Boolean);
  if(!ids.includes(tooltipId))anchor.setAttribute('aria-describedby',[...ids,tooltipId].join(' '));
  return ()=>{
   const remaining=(anchor.getAttribute('aria-describedby')||'').split(/\s+/).filter(id=>id&&id!==tooltipId);
   if(remaining.length)anchor.setAttribute('aria-describedby',remaining.join(' '));
   else anchor.removeAttribute('aria-describedby');
  };
 },[active,enabled,visible,tooltipId]);
 const trigger=<T extends Element = SVGElement>(tip:Tip|null,label:string)=>{
  if(!enabled||!tip)return {};
  return {
   role:'button' as const,tabIndex:0,'aria-label':`${label}释义`,style:{cursor:'help'},
   onPointerDown:(e:PointerEvent<T>)=>{if(e.pointerType!=='touch')return;e.stopPropagation();pinned.current=true;show(e.currentTarget,tip);},
   onPointerOver:(e:PointerEvent<T>)=>{if(e.pointerType==='touch')return;e.stopPropagation();pinned.current=false;show(e.currentTarget,tip);},
   onPointerOut:(e:PointerEvent<T>)=>{if(e.pointerType==='touch'||e.currentTarget.contains(e.relatedTarget as Node))return;e.stopPropagation();scheduleClose();},
   onFocus:(e:FocusEvent<T>)=>{e.stopPropagation();if(!suppressFocus.current)show(e.currentTarget,tip);},
   onBlur:(e:FocusEvent<T>)=>{e.stopPropagation();if(!popup.current?.contains(e.relatedTarget as Node))scheduleClose();},
   onClick:(e:MouseEvent<T>)=>{e.stopPropagation();pinned.current=true;show(e.currentTarget,tip);},
   onKeyDown:(e:KeyboardEvent<T>)=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();pinned.current=true;show(e.currentTarget,tip);}},
  };
 };
 const tooltip=visible&&enabled&&active&&typeof document!=='undefined'?createPortal(
  <div ref={popup} className="astro-meaning-tooltip" data-glassy-float onPointerEnter={cancelClose} onPointerLeave={e=>{if(e.pointerType!=='touch')scheduleClose();}}
   style={{position:'fixed',left:position.left,top:position.top,zIndex:"var(--xy-z-tooltip)"}}>
   <div className="astro-meaning-tooltip-scroll">
   <ShadcnButton unstyled type="button" className="astro-meaning-tooltip-close" aria-label="关闭释义" onClick={()=>{const anchor=active.anchor;close();focusAnchor(anchor);}}>×</ShadcnButton>
   <div role="tooltip" id={tooltipId}>
   <AstroMeaningContent tip={active.tip}/>
   </div>
   </div>
  </div>,floatingPortalContainer(active.anchor)):null;
 return {enabled,trigger,tooltip,close};
}
