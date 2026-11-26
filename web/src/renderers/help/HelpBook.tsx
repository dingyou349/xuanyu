import {createContext,useContext,useEffect,useId,useRef,useState,type ReactNode} from 'react';
import {Button} from '../../components/ui/button';
import {Select,SelectTrigger,SelectContent,SelectGroup,SelectLabel,SelectItem} from '../../components/ui/select';
import './help-book.css';

export type HelpContext={currentTab?:string;currentSubTab?:string;hostTechnique?:string;innerTab?:string};
export type HelpDocProps={ctx?:HelpContext;compact?:boolean};
export const HelpBookContext=createContext<HelpContext>({});
export type HelpChapter={key:string;label:string;aliases?:string[];render:()=>ReactNode};
export type HelpGroup={key:string;label:string;hint?:string;chapters:HelpChapter[]};
export type HelpBookData={title:string;groups:HelpGroup[];resolveActive?:(ctx:HelpContext)=>string|undefined};
export function bookChapters(book:HelpBookData){return book.groups.flatMap(group=>group.chapters.map(chapter=>({...chapter,groupKey:group.key,groupLabel:group.label,groupHint:group.hint})));}
export function resolveChapterKey(book:HelpBookData,ctx:HelpContext={}){
  const chapters=bookChapters(book),choices=[book.resolveActive?.(ctx),ctx.currentSubTab,ctx.hostTechnique];
  return choices.map(key=>typeof key==='string'?chapters.find(chapter=>chapter.key===key||chapter.aliases?.includes(key))?.key:undefined).find(Boolean)??chapters[0]?.key??'';
}
export default function HelpBook({book,ctx,compact=false}:{book:HelpBookData}&HelpDocProps){
  const inherited=useContext(HelpBookContext);
  const chapters=bookChapters(book),here=resolveChapterKey(book,ctx??inherited),[key,setKey]=useState(here),id=useId();
  const main=useRef<HTMLDivElement>(null),nav=useRef<HTMLElement>(null);
  useEffect(()=>{
    const viewport=nav.current,item=viewport?.querySelector<HTMLElement>('button[aria-current="page"]');
    if(!viewport?.clientHeight||!item)return;
    const outer=viewport.getBoundingClientRect(),inner=item.getBoundingClientRect();
    const scale=outer.height/viewport.clientHeight||1;
    if(inner.top<outer.top)viewport.scrollTop+=(inner.top-outer.top)/scale;
    else if(inner.bottom>outer.bottom)viewport.scrollTop+=(inner.bottom-outer.bottom)/scale;
  },[key,here]);
  useEffect(()=>{setKey(here);},[here,book]);
  useEffect(()=>{if(main.current)main.current.scrollTop=0;},[key]);
  const index=Math.max(0,chapters.findIndex(chapter=>chapter.key===key)),chapter=chapters[index];
  if(!chapter)return null;
  return <div className={`help-book${compact?' is-compact':''}`}>
    <nav ref={nav} className="help-book-nav" aria-label="手册章节">{book.groups.map(group=><div key={group.key}><strong>{group.label}</strong>{group.chapters.map(item=><Button key={item.key} variant="ghost" aria-current={item.key===chapter.key?'page':undefined}
      onClick={()=>setKey(item.key)}>{item.label}{item.key===here?'（当前）':''}</Button>)}</div>)}</nav>
    <div className="help-book-select"><label htmlFor={id}>手册章节</label><Select value={chapter.key} onValueChange={value=>{if(value)setKey(value);}}>
      <SelectTrigger id={id}><span>{chapter.label}</span></SelectTrigger><SelectContent>{book.groups.map(group=><SelectGroup key={group.key}><SelectLabel>{group.label}</SelectLabel>{group.chapters.map(item=><SelectItem key={item.key} value={item.key}>{item.label}</SelectItem>)}</SelectGroup>)}</SelectContent></Select></div>
    <div ref={main} className="help-book-main" role="region" aria-label={`${chapter.label}章节正文`} tabIndex={0}><p className="help-book-crumb">{book.title}</p><h2>{chapter.label}</h2>{chapter.render()}
      <div className="help-book-pager">{chapters[index-1]?<Button variant="outline" onClick={()=>setKey(chapters[index-1].key)}>‹ {chapters[index-1].label}</Button>:<span/>}
        {chapters[index+1]&&<Button variant="outline" onClick={()=>setKey(chapters[index+1].key)}>{chapters[index+1].label} ›</Button>}</div>
    </div>
  </div>;
}
