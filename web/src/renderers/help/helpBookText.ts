import React,{type ReactNode} from 'react';
import HelpBook,{type HelpBookData} from './HelpBook';

/** Expand every chapter without mounting a dialog or running an arbitrary hook. */
const HELP_TEXT_MAX_DEPTH=60;
const blocks=new Set(['div','p','li','ul','ol','h1','h2','h3','h4','h5','h6','table','tr','section','aside','blockquote','pre']);
type PureHelpFunction=((props:Record<string,unknown>)=>ReactNode)&{__helpPure?:boolean;prototype?:{isReactComponent?:unknown}};
function walk(node:ReactNode,out:string[],depth:number):void{
  if(node==null||typeof node==='boolean'||depth>HELP_TEXT_MAX_DEPTH)return;
  if(typeof node==='string'||typeof node==='number'){out.push(String(node));return;}
  if(Array.isArray(node)){node.forEach(child=>walk(child,out,depth+1));return;}
  if(!React.isValidElement(node))return;
  const type=node.type,props=node.props as Record<string,unknown>;
  if(type===HelpBook){bookToText(props.book as HelpBookData,out,depth+1);return;}
  if(typeof type==='function'){
    const component=type as PureHelpFunction;
    if(component.__helpPure){walk(component(props),out,depth+1);return;}
    if(component.prototype?.isReactComponent){
      const Constructor=component as unknown as new(props:Record<string,unknown>)=>{render():ReactNode};
      walk(new Constructor(props).render(),out,depth+1);return;
    }
    const heading=props.tab??props.header??props.title;
    if(typeof heading==='string')out.push(`\n\n## ${heading}\n`);
    walk(props.children as ReactNode,out,depth+1);return;
  }
  const className=typeof props.className==='string'?props.className:'';
  if(type==='div'&&/(?:^|\s)(?:help-book-kv|xuanyu-help-kv)(?:\s|$)/.test(className)){
    out.push('\n');
    React.Children.toArray(props.children as ReactNode).forEach((child,index)=>{if(index)out.push(':');walk(child,out,depth+1);});
    out.push('\n');return;
  }
  if(type==='ol'){
    out.push('\n');
    React.Children.toArray(props.children as ReactNode).forEach((child,index)=>{
      out.push(`\n${index+1}. `);
      if(React.isValidElement(child)&&child.type==='li')walk((child.props as {children?:ReactNode}).children,out,depth+1);
      else walk(child,out,depth+1);
    });out.push('\n');return;
  }
  if(type==='td'||type==='th'){walk(props.children as ReactNode,out,depth+1);out.push(' | ');return;}
  if(type==='br'){out.push('\n');return;}
  const block=typeof type==='string'&&blocks.has(type);
  if(block)out.push('\n');
  if(type==='li')out.push('· ');
  walk(props.children as ReactNode,out,depth+1);
  if(block)out.push('\n');
}
function bookToText(book:HelpBookData,out:string[],depth:number){
  if(!book||depth>HELP_TEXT_MAX_DEPTH)return;
  out.push(`${book.title}\n`);
  for(const group of book.groups){
    out.push(`\n## ${group.label}\n`);
    if(group.hint)out.push(`${group.hint}\n`);
    for(const chapter of group.chapters){out.push(`\n### ${chapter.label}\n`);walk(chapter.render(),out,depth+1);}
  }
}
const tidy=(text:string)=>text.replace(/[ \t\u00a0]+\n/g,'\n').replace(/\n[ \t\u00a0]+/g,'\n').replace(/\n{3,}/g,'\n\n').trim();
export function helpElementToText(node:ReactNode):string{const out:string[]=[];walk(node,out,0);return tidy(out.join(''));}
export function helpBookToText(book:HelpBookData):string{const out:string[]=[];bookToText(book,out,0);return tidy(out.join(''));}

export function helpChapterText(book: HelpBookData | undefined, chapter: string): string {
  const match = book?.groups.flatMap(group => group.chapters).find(item => item.key === chapter);
  return match ? `### ${match.label}\n\n${helpElementToText(match.render())}` : '';
}
