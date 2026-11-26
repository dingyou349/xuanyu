/** Fixed local help resources; model input never supplies a URL or file path. */
export type HelpToolCall=
  |{id:string;name:'list_help';args:{query?:string;offset?:number;limit?:number}}
  |{id:string;name:'get_help';args:{tab:string;chapter?:string;offset?:number;maxChars?:number}};
export const HELP_TOOL_RUN_CHARS=20_000;
const key=(value:unknown):value is string=>typeof value==='string'&&/^[A-Za-z][A-Za-z0-9_.-]{0,59}$/.test(value);
const integer=(value:unknown,min:number,max:number)=>typeof value==='number'&&Number.isInteger(value)&&value>=min&&value<=max;
export function parseHelpToolCall(id:string,name:HelpToolCall['name'],args:Record<string,unknown>):HelpToolCall{
  const list=name==='list_help';
  if(Object.keys(args).some(value=>!(list?['query','offset','limit']:['tab','chapter','offset','maxChars']).includes(value))||
    args.offset!==undefined&&!integer(args.offset,0,100_000))throw Error('帮助查询参数无效，本轮未执行。');
  if(list){
    if(args.query!==undefined&&(typeof args.query!=='string'||args.query.length>60||/[\x00-\x1f\x7f]/.test(args.query))||args.limit!==undefined&&!integer(args.limit,1,40))throw Error('帮助目录参数无效，本轮未执行。');
    return {id,name,args:{...(typeof args.query==='string'?{query:args.query.trim()}:{}),...(typeof args.offset==='number'?{offset:args.offset}:{}),...(typeof args.limit==='number'?{limit:args.limit}:{})}};
  }
  if(!key(args.tab)||args.chapter!==undefined&&!key(args.chapter)||args.maxChars!==undefined&&!integer(args.maxChars,500,6000))throw Error('帮助章节参数无效，本轮未执行。');
  return {id,name,args:{tab:args.tab,...(typeof args.chapter==='string'?{chapter:args.chapter}:{}),...(typeof args.offset==='number'?{offset:args.offset}:{}),...(typeof args.maxChars==='number'?{maxChars:args.maxChars}:{})}};
}
