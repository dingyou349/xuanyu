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
const CONTENT_KEY='xuanyu.ai.subjectFacts.content.v1';
export const SUBJECT_FACTS_EVENT='xuanyu:subject-facts-changed';
export interface SubjectFactsContent {values:Record<string,Record<string,number>>;journal:Array<{at:string;text:string}>}
type DataRecord = Record<string, unknown>;
type SubjectFactEventCfg = { label: string; type: number; defval?: number };
const asRec = (value: unknown): DataRecord => value && typeof value === 'object' && !Array.isArray(value) ? (value as DataRecord) : {};
const read=(key:string): DataRecord=>{try{const value=JSON.parse(localStorage.getItem(key)||'{}');return asRec(value);}catch{return {};}};
export function subjectFactsKey(chart:unknown):string {
  const c = asRec(chart);
  if(!chart||c.recordType==='case'||!asRec(c.params).date)return '';
  const source=asRec(c.aiSource);
  const namespace=source.namespace==='local'||source.namespace==='cloud'?source.namespace:'current';
  const stableId=source.id||c.id;
  if(typeof stableId === 'string' && stableId)return `${namespace}:${stableId}`;
  if(typeof stableId === 'number')return `${namespace}:${stableId}`;
  // Computation signatures alone cannot distinguish twins or duplicate birth records.
  return `${namespace}:temporary:${JSON.stringify([String(c.name||'').trim(),sourceSignature(chart)])}`;
}
export function readSubjectFactsPrefs():{bySubject:Record<string,true>}{
  const raw=asRec(read(SUBJECT_FACTS_KEY).bySubject);
  return {bySubject:Object.fromEntries(Object.entries(raw).filter(([key,value])=>key&&value===true)) as Record<string,true>};
}
export function isSubjectFactsEnabled(chart:unknown){const key=subjectFactsKey(chart);return !!key&&readSubjectFactsPrefs().bySubject[key]===true;}
function emit(){window.dispatchEvent(new Event(SUBJECT_FACTS_EVENT));}
export function setSubjectFactsEnabled(chart:unknown,on:boolean){
  const key=subjectFactsKey(chart);if(!key)return;
  const prefs=readSubjectFactsPrefs();if(on)prefs.bySubject[key]=true;else delete prefs.bySubject[key];
  if(Object.keys(prefs.bySubject).length)localStorage.setItem(SUBJECT_FACTS_KEY,JSON.stringify(prefs));else localStorage.removeItem(SUBJECT_FACTS_KEY);
  emit();
}
function readSubjectFacts(chart:unknown):SubjectFactsContent {
  const key=subjectFactsKey(chart);if(!key)return {values:{},journal:[]};
  const c = asRec(chart);
  const source = asRec(c.aiSource);
  const saved=asRec(read(CONTENT_KEY)[key]);
  if(Object.keys(saved).length)return {values:(saved.values as SubjectFactsContent['values'])||{},journal:Array.isArray(saved.journal)?(saved.journal as SubjectFactsContent['journal']):[]};
  // Imported upstream questionnaires remain readable without auto-enabling.
  const legacyId=String(c.subjectFactsLegacyId||source.id||c.id||'');
  const legacy=source.namespace==='local'&&legacyId?read('HorosaLocalDeepLearn')[legacyId]:null;
  return {values:(legacy && typeof legacy === 'object' ? (legacy as SubjectFactsContent['values']) : {}),journal:Array.isArray(c.subjectFactsJournal)?(c.subjectFactsJournal as SubjectFactsContent['journal']):[]};
}
export function saveSubjectFacts(chart:unknown,content:SubjectFactsContent){
  const key=subjectFactsKey(chart);if(!key)throw Error('请先挂载有效命盘');
  const values:SubjectFactsContent['values']={};
  for(const group of SUBJECT_QUESTION_GROUPS){
    const raw=content.values?.[`Val${group.id}`];if(!raw)continue;
    const target:Record<string,number>={};
    for(const [id,cfg] of Object.entries(group.events) as [string, SubjectFactEventCfg][]){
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
export function buildSubjectFacts(chart:unknown){
  if(!subjectFactsKey(chart))return {count:0,text:''};
  const content=readSubjectFacts(chart);const lines:string[]=[];let count=0;
  for(const group of SUBJECT_QUESTION_GROUPS){
    const values=content.values[`Val${group.id}`]||{};const rows:string[]=[];
    for(const [id,cfg] of Object.entries(group.events) as [string, SubjectFactEventCfg][]){
      const raw=values[id];if(raw===undefined||raw===null||(raw as unknown)==='')continue;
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
export function subjectFactsSendText(self:unknown,partner?:unknown):string {
  return ([[self,'本人'],[partner,'对方']] as const).flatMap(([chart,role])=>{
    if(!isSubjectFactsEnabled(chart))return [];
    const facts=buildSubjectFacts(chart);return facts.text?[`【命主实况 · ${role}：${String(asRec(chart).name||role)}】\n${facts.text}`]:[];
  }).join('\n\n');
}
