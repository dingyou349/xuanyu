import type {ReadOnlyToolCall,ReadOnlyToolData} from './readOnlyTools';
import {encodedToolContentLength} from './readOnlyTools';
import {parseHelpToolCall,HELP_TOOL_RUN_CHARS,type HelpToolCall} from './helpToolSchema';
import {helpElementToText,helpTextOf,listHelpTabs,helpTitleOf} from '../renderers/help/helpText';
import {getHelpDoc} from '../renderers/help/helpRegistry';
import type {HelpBookData} from '../renderers/help/HelpBook';

const source='本机操作手册 v3.14';
const cut=(text:string,end:number)=>text.slice(0,end>0&&/[\uD800-\uDBFF]/.test(text[end-1])?end-1:end);
function bookOf(tab:string){return (getHelpDoc(tab) as {book?:HelpBookData}|null)?.book;}
function detail(call:Extract<HelpToolCall,{name:'get_help'}>,budget:number):ReadOnlyToolData{
  const {tab,chapter,offset=0,maxChars=3000}=call.args,book=bookOf(tab);
  const chapters=book?.groups.flatMap(group=>group.chapters)??[];
  const selected=chapter?chapters.find(item=>item.key===chapter):null;
  const full=chapter&&selected?`### ${selected.label}\n\n${helpElementToText(selected.render())}`:chapter?'':helpTextOf(tab);
  const found=Boolean(full),start=Math.min(offset,full.length);
  if(start>0&&/[\uDC00-\uDFFF]/.test(full[start])&&/[\uD800-\uDBFF]/.test(full[start-1]))throw Error('帮助分页位置落在字符中间，请使用返回的 nextOffset。');
  const titles=chapters.map(item=>({key:item.key,title:item.label}));
  const payload=(text:string)=>({source,tab,title:book?.title??helpTitleOf(tab),found,...(chapter?{chapter}:{}),...(!chapter?{chapters:titles}:{}),offset:start,totalChars:full.length,nextOffset:start+text.length<full.length?start+text.length:null,text});
  let text=cut(full.slice(start),maxChars);
  let content=JSON.stringify(payload(text));
  if(encodedToolContentLength(content)>budget){
    let low=0,high=text.length;
    while(low<high){const mid=Math.ceil((low+high)/2);if(encodedToolContentLength(JSON.stringify(payload(cut(text,mid))))<=budget)low=mid;else high=mid-1;}
    text=cut(text,low);content=JSON.stringify(payload(text));
  }
  if(encodedToolContentLength(content)>budget||found&&start<full.length&&!text)throw Error('帮助查询结果超过剩余字符预算，请新开只读对话。');
  return {tool:call.name,label:`操作手册：${book?.title??tab}${selected?' · '+selected.label:''}`,content};
}
function directory(call:Extract<HelpToolCall,{name:'list_help'}>,budget:number):ReadOnlyToolData{
  const {query='',offset=0,limit=20}=call.args,needle=query.toLocaleLowerCase();
  const rows=listHelpTabs().map(tab=>({tab,title:helpTitleOf(tab),chapters:bookOf(tab)?.groups.reduce((sum,group)=>sum+group.chapters.length,0)??0})).filter(row=>`${row.tab} ${row.title}`.toLocaleLowerCase().includes(needle));
  const items:typeof rows=[];
  const payload=()=>({source,total:rows.length,offset,nextOffset:offset+items.length<rows.length?offset+items.length:null,items});
  for(const item of rows.slice(offset,offset+limit)){items.push(item);if(encodedToolContentLength(JSON.stringify(payload()))>budget){items.pop();break;}}
  const content=JSON.stringify(payload());
  if(encodedToolContentLength(content)>budget||offset<rows.length&&!items.length)throw Error('帮助目录超过剩余字符预算，请新开只读对话。');
  return {tool:call.name,label:'操作手册目录',content};
}
export async function readHelpToolData(calls:ReadOnlyToolCall[],remainingChars=HELP_TOOL_RUN_CHARS):Promise<ReadOnlyToolData[]>{
  let remaining=Number.isFinite(remainingChars)?Math.max(0,Math.floor(remainingChars)):0;
  const data:ReadOnlyToolData[]=[];
  for(const call of calls){
    if(call.name!=='list_help'&&call.name!=='get_help')continue;
    const checked=parseHelpToolCall(call.id,call.name,call.args),budget=Math.min(8000,remaining);
    const item=checked.name==='list_help'?directory(checked,budget):detail(checked,budget);
    remaining-=encodedToolContentLength(item.content);data.push(item);
  }
  return data;
}
