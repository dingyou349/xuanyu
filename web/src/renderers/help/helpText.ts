import React,{type ComponentType} from 'react';
import type {HelpBookData} from './HelpBook';
import {getHelpDoc,HELP_DOC_BY_PAGE} from './helpRegistry';
import {helpBookToText,helpElementToText} from './helpBookText';
export {helpBookToText,helpElementToText} from './helpBookText';

const cache=new Map<ComponentType,string>();
export function helpTextOf(key:string):string{
  const Doc=getHelpDoc(key);
  if(!Doc)return '';
  const cached=cache.get(Doc);if(cached!==undefined)return cached;
  try{
    const book=(Doc as ComponentType&{book?:HelpBookData}).book;
    const text=book?helpBookToText(book):helpElementToText(React.createElement(Doc));
    if(text)cache.set(Doc,text);
    return text;
  }catch{return '';}
}
export function listHelpTabs():string[]{return Object.keys(HELP_DOC_BY_PAGE);}
export function helpTitleOf(key:string):string{return helpTextOf(key).split('\n')[0]?.slice(0,60)||key.slice(0,60);}
