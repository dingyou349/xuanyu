/** Multi-technique analysis uses only data supplied by the caller; no tool execution. */
export interface OrchestrationCandidate { key: string; label: string; context: string }
export interface OrchestrationPlanItem { technique: string; question: string; why: string }
export interface OrchestrationPlan { subtasks: OrchestrationPlanItem[]; note: string; fallback: boolean }
export interface OrchestrationSubtask extends OrchestrationPlanItem {
  label: string; text: string; status: 'queued'|'running'|'done'|'error'|'stopped'; error?: string; truncated?: boolean;
}
export interface OrchestrationSynthesis {
  answer: string; confidence: 'high'|'medium'|'low'; fallback: boolean;
  disagreements: Array<{topic:string; technique:string; claim:string; basis:string; note:string}>;
}
export interface OrchestrationData {
  question: string; status: 'planning'|'running'|'synthesizing'|'done'|'error'|'stopped';
  plan: OrchestrationPlan|null; subtasks: OrchestrationSubtask[]; synthesis: OrchestrationSynthesis|null; content: string;
}
type Io = {
  plan: (question:string, candidates:Array<{key:string;label:string}>, signal:AbortSignal) => Promise<string>;
  subtask: (candidate:OrchestrationCandidate, question:string, onChunk:(delta:string)=>void, signal:AbortSignal) => Promise<string>;
  synthesize: (question:string, results:OrchestrationSubtask[], signal:AbortSignal) => Promise<string>;
};

function parseJson(text:string): Record<string, unknown> | null {
  const clean=text.replace(/```(?:json)?/gi,'').trim();
  let parsed: unknown = null;
  try { parsed = JSON.parse(clean); } catch {
    const start=clean.indexOf('{'),end=clean.lastIndexOf('}');
    try { parsed = start>=0&&end>start ? JSON.parse(clean.slice(start,end+1)) : null; } catch { return null; }
  }
  return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : null;
}
function parsePlan(text:string,candidates:OrchestrationCandidate[]):OrchestrationPlan|null {
  const value=parseJson(text), allowed=new Set(candidates.map(item=>item.key)), seen=new Set<string>();
  if(!value || !Array.isArray(value.subtasks))return null;
  const subtasks:OrchestrationPlanItem[]=[];
  for(const rawItem of value.subtasks){
    const item = rawItem && typeof rawItem === 'object' ? (rawItem as Record<string, unknown>) : null;
    if(!item || typeof item.technique!=='string' || typeof item.question!=='string')continue;
    const technique=item.technique.trim(), question=item.question.trim().slice(0,500);
    if(!allowed.has(technique)||!question||seen.has(technique))continue;
    seen.add(technique);subtasks.push({technique,question,why:typeof item.why==='string'?item.why.trim().slice(0,300):''});
    if(subtasks.length===4)break;
  }
  return subtasks.length?{subtasks,note:typeof value.note==='string'?value.note.trim().slice(0,300):'',fallback:false}:null;
}
function parseSynthesis(text:string,allowed:Set<string>):OrchestrationSynthesis|null {
  const value=parseJson(text);
  if(!value||typeof value.answer!=='string'||!value.answer.trim())return null;
  const confidence=value.confidence==='high'||value.confidence==='low'?value.confidence:'medium';
  const disagreements:OrchestrationSynthesis['disagreements']=[];
  for(const item of Array.isArray(value.disagreements)?value.disagreements:[]){
    if(!item||typeof item.topic!=='string'||typeof item.technique!=='string'||typeof item.claim!=='string'||
      !item.topic.trim()||!item.claim.trim()||!allowed.has(item.technique))continue;
    disagreements.push({topic:item.topic.trim().slice(0,120),technique:item.technique,claim:item.claim.trim().slice(0,300),
      basis:typeof item.basis==='string'?item.basis.trim().slice(0,300):'',note:typeof item.note==='string'?item.note.trim().slice(0,300):''});
    if(disagreements.length===24)break;
  }
  return {answer:value.answer.trim().slice(0,24000),confidence,disagreements,fallback:false};
}
function compose(synthesis:OrchestrationSynthesis,labels:Map<string,string>):string {
  if(!synthesis.disagreements.length)return synthesis.answer;
  const groups=new Map<string,OrchestrationSynthesis['disagreements']>();
  for(const item of synthesis.disagreements){const group=groups.get(item.topic)||[];group.push(item);groups.set(item.topic,group);}
  const lines=['## 分歧标注'];
  for(const [topic,items] of groups){
    lines.push(`- **${topic}**`);
    for(const item of items)lines.push(`  - ${labels.get(item.technique)||item.technique}：${item.claim}${item.basis?`（依据：${item.basis}）`:''}${item.note?`；${item.note}`:''}`);
  }
  return `${synthesis.answer}\n\n${lines.join('\n')}`;
}

/** At most one planning request, four subtasks in a 3-worker pool, and one synthesis. */
export async function runOrchestration({question,candidates,io,signal,onProgress}: {
  question:string; candidates:OrchestrationCandidate[]; io:Io; signal:AbortSignal; onProgress?:(data:OrchestrationData)=>void;
}):Promise<OrchestrationData> {
  const selected=[...new Map(candidates.filter(c=>c.key&&c.label&&c.context.trim()).map(c=>[c.key,c])).values()].slice(0,4);
  if(!question.trim()||!selected.length)throw Error('请填写问题并选择至少一项有真实结果的技法。');
  const data:OrchestrationData={question:question.trim().slice(0,2000),status:'planning',plan:null,subtasks:[],synthesis:null,content:''};
  const publish=()=>onProgress?.(structuredClone(data));
  const stopped=()=>{data.status='stopped';data.subtasks=data.subtasks.map(item=>item.status==='queued'||item.status==='running'?{...item,status:'stopped'}:item);publish();return data;};
  publish();
  if(signal.aborted)return stopped();
  let planned:OrchestrationPlan|null=null;
  try {planned=parsePlan(await io.plan(data.question,selected.map(({key,label})=>({key,label})),signal),selected);} catch { /* fall back only if not stopped */ }
  if(signal.aborted)return stopped();
  data.plan=planned||{note:'规划不可用，按所选技法分别回答。',fallback:true,
    subtasks:selected.map(item=>({technique:item.key,question:data.question.slice(0,500),why:'按所选技法回答'}))};
  const labels=new Map(selected.map(item=>[item.key,item.label]));
  data.subtasks=data.plan.subtasks.map(item=>({...item,label:labels.get(item.technique)!,text:'',status:'queued'}));
  data.status='running';publish();
  let next=0;
  const worker=async()=>{
    while(!signal.aborted && next<data.subtasks.length){
      const index=next++, item=data.subtasks[index], candidate=selected.find(c=>c.key===item.technique)!;
      item.status='running';publish();
      try {
        const result=await io.subtask(candidate,item.question,delta=>{
          if(signal.aborted||item.status!=='running')return;
          const combined=item.text+delta;item.truncated ||= combined.length>24000;item.text=combined.slice(0,24000);publish();
        },signal);
        if(signal.aborted)break;
        const text=(result||item.text).trim();item.truncated ||= text.length>24000;item.text=text.slice(0,24000);
        if(!item.text){item.status='error';item.error='模型没有返回正文。';}else item.status='done';
      } catch { if(!signal.aborted){item.status='error';item.error='子分析请求失败，请检查模型配置。';} }
      publish();
    }
  };
  await Promise.all(Array.from({length:Math.min(3,data.subtasks.length)},()=>worker()));
  if(signal.aborted)return stopped();
  const completed=data.subtasks.filter(item=>item.status==='done'&&item.text);
  if(!completed.length){data.status='error';publish();return data;}
  data.status='synthesizing';publish();
  let synthesis:OrchestrationSynthesis|null=null;
  try {synthesis=parseSynthesis(await io.synthesize(data.question,completed.map(item=>({...item})),signal),new Set(completed.map(item=>item.technique)));} catch { /* retain successful outputs below */ }
  if(signal.aborted)return stopped();
  data.synthesis=synthesis||{answer:completed.map(item=>`### ${item.label}\n${item.text}`).join('\n\n'),confidence:'low',fallback:true,disagreements:[]};
  data.content=compose(data.synthesis,labels);data.status='done';publish();return data;
}
