import sixKin from './data/subjectFacts/10000.json';
import wealth from './data/subjectFacts/20000.json';
import work from './data/subjectFacts/30000.json';
import death from './data/subjectFacts/40000.json';
import {sourceSignature} from './pairContext';

export const SUBJECT_QUESTION_GROUPS=[
  {id:'10000',title:'六亲',events:sixKin},{id:'20000',title:'富贵程度',events:wealth},
  {id:'30000',title:'职业',events:work},{id:'40000',title:'死亡方式',events:death},
];
export const SUBJECT_FACTS_KEY='horosa.ai.subjectFacts.v1';
const CONTENT_KEY='horosa.ai.subjectFacts.content.v1';
export const SUBJECT_FACTS_EVENT='horosa:subject-facts-changed';
export interface SubjectFactsContent {values:Record<string,Record<string,number>>;journal:Array<{at:string;text:string}>}
const read=(key:string)=>{try{const value=JSON.parse(localStorage.getItem(key)||'{}');return value&&typeof value==='object'&&!Array.isArray(value)?value:{};}catch{return {};}};
export function subjectFactsKey(chart:any):string {
  if(!chart||chart.recordType==='case'||!chart.params?.date)return '';
  const source=chart.aiSource;
  const namespace=source?.namespace==='local'||source?.namespace==='cloud'?source.namespace:'current';
  const stableId=source?.id||chart.id;
  if(stableId)return `${namespace}:${stableId}`;
  // Computation signatures alone cannot distinguish twins or duplicate birth records.
  return `${namespace}:temporary:${JSON.stringify([String(chart.name||'').trim(),sourceSignature(chart)])}`;
}
export function readSubjectFactsPrefs():{bySubject:Record<string,true>}{
  const raw=read(SUBJECT_FACTS_KEY).bySubject;
  return {bySubject:Object.fromEntries(Object.entries(raw&&typeof raw==='object'?raw:{}).filter(([key,value])=>key&&value===true)) as Record<string,true>};
}
export function isSubjectFactsEnabled(chart:any){const key=subjectFactsKey(chart);return !!key&&readSubjectFactsPrefs().bySubject[key]===true;}
function emit(){window.dispatchEvent(new Event(SUBJECT_FACTS_EVENT));}
export function setSubjectFactsEnabled(chart:any,on:boolean){
  const key=subjectFactsKey(chart);if(!key)return;
  const prefs=readSubjectFactsPrefs();if(on)prefs.bySubject[key]=true;else delete prefs.bySubject[key];
  if(Object.keys(prefs.bySubject).length)localStorage.setItem(SUBJECT_FACTS_KEY,JSON.stringify(prefs));else localStorage.removeItem(SUBJECT_FACTS_KEY);
  emit();
}
export function readSubjectFacts(chart:any):SubjectFactsContent {
  const key=subjectFactsKey(chart);if(!key)return {values:{},journal:[]};
  const saved=read(CONTENT_KEY)[key];
  if(saved&&typeof saved==='object')return {values:saved.values||{},journal:Array.isArray(saved.journal)?saved.journal:[]};
  // Imported upstream questionnaires remain readable without auto-enabling.
  const legacyId=chart.subjectFactsLegacyId||chart.aiSource?.id||chart.id;
  const legacy=chart.aiSource?.namespace==='local'&&legacyId?read('HorosaLocalDeepLearn')[legacyId]:null;
  return {values:legacy||{},journal:Array.isArray(chart.subjectFactsJournal)?chart.subjectFactsJournal:[]};
}
export function saveSubjectFacts(chart:any,content:SubjectFactsContent){
  const key=subjectFactsKey(chart);if(!key)throw Error('请先挂载有效命盘');
  const values:SubjectFactsContent['values']={};
  for(const group of SUBJECT_QUESTION_GROUPS){
    const raw=content.values?.[`Val${group.id}`];if(!raw)continue;
    const target:Record<string,number>={};
    for(const [id,cfg] of Object.entries(group.events) as [string,any][]){
      const value=raw[id];if(value===undefined||value===null||!Number.isFinite(Number(value)))continue;
      if(cfg.type===0&&![0,1].includes(Number(value)))continue;
      target[id]=Number(value);
    }
    values[`Val${group.id}`]=target;
  }
  const journal=(content.journal||[]).filter(item=>item&&String(item.text||'').trim()).slice(0,200)
    .map(item=>({at:String(item.at||'').slice(0,60),text:String(item.text).trim().slice(0,4000)}));
  const all=read(CONTENT_KEY);all[key]={values,journal};localStorage.setItem(CONTENT_KEY,JSON.stringify(all));emit();
}
export function buildSubjectFacts(chart:any){
  if(!subjectFactsKey(chart))return {count:0,text:''};
  const content=readSubjectFacts(chart);const lines:string[]=[];let count=0;
  for(const group of SUBJECT_QUESTION_GROUPS){
    const values=content.values[`Val${group.id}`]||{};const rows:string[]=[];
    for(const [id,cfg] of Object.entries(group.events) as [string,any][]){
      const raw=values[id];if(raw===undefined||raw===null||(raw as any)==='')continue;
      const value=Number(raw);if(!Number.isFinite(value))continue;
      if(cfg.type===0?value!==1:cfg.type!==1||value===Number(cfg.defval??0))continue;
      rows.push(`${cfg.label}：${cfg.type===0?'是':value}`);count++;
    }
    if(rows.length)lines.push(`[命主实况·${group.title}]\n${rows.join('\n')}`);
  }
  const journal=content.journal.filter(item=>String(item.text||'').trim());count+=journal.length;
  const clip=(value:string,limit:number)=>value.length>limit?`${value.slice(0,limit)}…[截断,原 ${value.length} 字]`:value;
  if(journal.length)lines.push(`[命主实况·断事日志]${journal.length>20?`(共 ${journal.length} 条,只列最近 20 条)`:''}(新在前)\n${journal.slice(0,20).map(item=>`${item.at?item.at+'：':''}${clip(item.text.trim(),400)}`).join('\n')}`);
  return {count,text:lines.length?clip('以下是用户本人填写的命主真实情况。分析时用来核对、校准盘面判断;不要复述其中的隐私细节,除非用户问到。\n'+lines.join('\n'),8000):''};
}
export function subjectFactsSendText(self:any,partner?:any):string {
  return [[self,'本人'],[partner,'对方']].flatMap(([chart,role])=>{
    if(!isSubjectFactsEnabled(chart))return [];
    const facts=buildSubjectFacts(chart);return facts.text?[`【命主实况 · ${role}：${chart.name||role}】\n${facts.text}`]:[];
  }).join('\n\n');
}
