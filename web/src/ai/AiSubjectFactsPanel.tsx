import { FieldRow } from "@/components/shared/FieldLayout";
import { SectionHeader as SharedSectionHeader } from "@/components/shared/SectionHeader";
import { Card as SharedCard } from "@/components/ui/card";
import { INFO_CARD } from "@/components/shared/surfaces";
import { Button as ShadcnButton } from "@/components/ui/button";
import { NativeSelect as ShadcnNativeSelect } from "@/components/ui/native-select";
import { Input as ShadcnInput } from "@/components/ui/input";
import { Textarea as ShadcnTextarea } from "@/components/ui/textarea";
import {useEffect,useState} from 'react';
import {buildSubjectFacts,isSubjectFactsEnabled,readSubjectFacts,saveSubjectFacts,setSubjectFactsEnabled,subjectFactsKey,SUBJECT_FACTS_EVENT,SUBJECT_QUESTION_GROUPS,type SubjectFactsContent} from './subjectFacts';

function FactsCard({chart,role}:{chart:any;role:string}){
  const key=subjectFactsKey(chart);
  const [editing,setEditing]=useState(false);
  const [content,setContent]=useState<SubjectFactsContent>(()=>readSubjectFacts(chart));
  const [error,setError]=useState('');const [,setTick]=useState(0);
  useEffect(()=>{setEditing(false);setContent(readSubjectFacts(chart));setError('');},[key]);
  useEffect(()=>{const refresh=()=>setTick(value=>value+1);window.addEventListener(SUBJECT_FACTS_EVENT,refresh);window.addEventListener('storage',refresh);return()=>{window.removeEventListener(SUBJECT_FACTS_EVENT,refresh);window.removeEventListener('storage',refresh);};},[]);
  if(!key)return null;
  const facts=buildSubjectFacts(chart);const enabled=isSubjectFactsEnabled(chart);
  const attempt=(fn:()=>void)=>{try{fn();setError('');}catch(e){setError(e instanceof Error?e.message:'无法保存实况');}};
  return <SharedCard as="div" size="sm" className={`${INFO_CARD} ai-workspace-card`} data-testid={`subject-facts-${role}`}>
    <SharedSectionHeader title={<>命主实况 · {role}：{chart.name||role}</>} titleAs="h3" className="ai-workspace-panel-head" action={<><ShadcnButton unstyled type="button" className="ai-workspace-btn" aria-label={`${enabled?'不发送':'发送'}命主实况：${role}`} onClick={()=>attempt(()=>setSubjectFactsEnabled(chart,!enabled))}>{enabled?'不发送':'发送'}</ShadcnButton></>} />
    <p role="status">{facts.count?`此盘有命主实况 ${facts.count} 项，${enabled?'已加入本轮上下文':'未发送'}`:'尚未填写命主实况'}。默认不发给 AI。</p>
    <ShadcnButton unstyled type="button" className="ai-workspace-btn" onClick={()=>{setContent(readSubjectFacts(chart));setEditing(value=>!value);}}>{editing?'收起编辑':`编辑${role}命主实况`}</ShadcnButton>
    {enabled&&facts.text&&<details><summary>查看本轮实况正文</summary><pre className="ai-external-code">{facts.text}</pre></details>}
    {editing&&<div className="ai-subject-facts-editor">
      {SUBJECT_QUESTION_GROUPS.map(group=><details key={group.id}><summary>{group.title}</summary>
        {(Object.entries(group.events) as [string,any][]).map(([id,cfg])=><FieldRow wrapControl density="compact" className="ai-workspace-field" key={id} label={<>{cfg.label}</>}>{cfg.type===0?<ShadcnNativeSelect  aria-label={`${role}实况：${cfg.label}`} value={content.values[`Val${group.id}`]?.[id]??cfg.defval??0} onChange={event=>setContent(previous=>({...previous,values:{...previous.values,[`Val${group.id}`]:{...previous.values[`Val${group.id}`],[id]:Number(event.target.value)}}}))}><option value={0}>未填写 / 否</option><option value={1}>是</option></ShadcnNativeSelect>
          :<ShadcnInput  type="number" aria-label={`${role}实况：${cfg.label}`} value={content.values[`Val${group.id}`]?.[id]??cfg.defval??0} onChange={event=>setContent(previous=>({...previous,values:{...previous.values,[`Val${group.id}`]:{...previous.values[`Val${group.id}`],[id]:Number(event.target.value)}}}))}/>}</FieldRow>)}
      </details>)}
      <FieldRow wrapControl density="compact" className="ai-workspace-field" label={<>断事日志（每行一条，最新在前）</>}><ShadcnTextarea  aria-label={`${role}断事日志`} rows={5} value={content.journal.map(item=>item.at?`${item.at}：${item.text}`:item.text).join('\n')} onChange={event=>setContent(previous=>({...previous,journal:event.target.value.split('\n').map(text=>({at:'',text}))}))}/></FieldRow>
      <p className="ai-workspace-field-hint">只发送“是”和非默认数值；年龄 100 表示未发生，不发送。保存内容不会开启发送。</p>
      <ShadcnButton unstyled type="button" className="ai-workspace-btn primary" onClick={()=>attempt(()=>{saveSubjectFacts(chart,content);setEditing(false);})}>保存{role}实况</ShadcnButton>
    </div>}
    {error&&<p role="alert">{error}</p>}
  </SharedCard>;
}
export function AiSubjectFactsPanel({self,partner}:{self:any;partner:any}){
  return <section aria-label="命主实况按盘发送" className="ai-subject-facts"><FactsCard chart={self} role="本人"/>{partner&&<FactsCard chart={partner} role="对方"/>}</section>;
}
