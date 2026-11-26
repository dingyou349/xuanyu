/** Capability suite; original regression sections are tracked in scripts/test-maintenance/suite-migrations.json. */
import { expect, it, beforeEach, describe, afterEach, vi } from "vitest";
import { orchestrationCandidates } from "../src/ai/orchestrationContext";
import { sourceSignature } from "../src/ai/sourceIdentity";
import { pairComputationSignature } from "../src/ai/pairContext";
import { buildComparisonMessages, buildJudgePrompt, buildMergePrompt, loadComparisonSettings, parseComparisonJudge, planComparison, saveComparisonSettings } from "../src/ai/aiComparison";
import { findCommand, listCommandArgItems, parseSlashInput } from "../src/ai/commands";
import { commandAvailability, commandSuggestions } from "../src/ai/commandSupport";
import { buildSubjectFacts, readSubjectFactsPrefs, saveSubjectFacts, setSubjectFactsEnabled, subjectFactsSendText, subjectFactsKey, SUBJECT_QUESTION_GROUPS } from "../src/ai/subjectFacts";
import { getDefaultCustomConfig, streamChatCompletion } from "../src/aiModelService";
import { messagesAfterCompact, runUtilityTask } from "../src/ai/utilityTasks";
import { setSession } from "../src/api";

describe("ai-orchestration-context", () => {
const self:any={id:'a',name:'本人',kind:'astrology',params:{date:'2000-01-01'},result:{objects:{Sun:{sign:'Aries',signLon:1}}}};
const other:any={id:'b',name:'对方',kind:'astrology',params:{date:'2001-01-01'},result:{objects:{Moon:{sign:'Taurus',signLon:2}}}};
it('只挂载归属于当前命盘的技法结果，未提供结果会明确列出',()=>{
  const signature=sourceSignature(self);
  const snapshots=[
    {module:'firdaria',version:1 as const,content:'另一个盘的结果',createdAt:'',meta:{sourceSignature:'other'}},
    {module:'profection',version:1 as const,content:'本盘小限结果',createdAt:'',meta:{sourceSignature:signature}},
  ];
  const result=orchestrationCandidates({chart:self,partner:null,keys:['natal','firdaria','profection'],computed:null,snapshots});
  expect(result.candidates.map(item=>item.key)).toEqual(['natal','profection']);
  expect(result.candidates[1].context).toContain('本盘小限结果');
  expect(JSON.stringify(result)).not.toContain('另一个盘的结果');
  expect(result.unavailable).toHaveLength(1);
});
it('双盘每个子分析只包含本人及对方的该技法结果，过期重算数据不可复用',()=>{
  const keys=['bazi','ziwei'];
  const computed={signature:pairComputationSignature(self,other,keys),
    self:{bazi:{status:'ready' as const,content:'本人八字'},ziwei:{status:'ready' as const,content:'本人紫微'}},
    partner:{bazi:{status:'ready' as const,content:'对方八字'},ziwei:{status:'ready' as const,content:'对方紫微'}},relationships:[]};
  const result=orchestrationCandidates({chart:self,partner:other,keys,computed});
  expect(result.candidates[0].context).toContain('本人八字');
  expect(result.candidates[0].context).toContain('对方八字');
  expect(result.candidates[0].context).not.toContain('紫微');
  expect(result.candidates[1].context).toContain('本人紫微');
  expect(result.candidates[1].context).not.toContain('八字');
  const stale=orchestrationCandidates({chart:self,partner:other,keys,computed:{...computed,signature:'old'}});
  expect(JSON.stringify(stale)).not.toContain('本人八字');
  expect(JSON.stringify(stale)).not.toContain('本人紫微');
});
});

describe("ai-comparison", () => {
beforeEach(() => localStorage.clear());

it('默认同一模型的两个视角，不允许把固定服务端模型伪装成不同模型', () => {
  const settings = loadComparisonSettings();
  const plans = planComparison(settings, 'server', 'server-model');
  expect(plans.map(item => item.angle)).toEqual(['classic', 'cautious']);
  expect(plans.every(item => item.model === 'server-model')).toBe(true);
  expect(() => planComparison({ mode:'models', models:['model-a','model-b'], angles:[] }, 'server', 'server-model')).toThrow(/服务端/);
});

it('自定义接口的不同模型须明确输入两个至四个去重模型并可恢复设置', () => {
  const settings = { mode:'models' as const, models:['alpha','beta'], angles:[] };
  saveComparisonSettings(settings);
  expect(loadComparisonSettings()).toEqual(settings);
  expect(planComparison(settings, 'custom', 'base').map(item => item.model)).toEqual(['alpha','beta']);
  expect(() => saveComparisonSettings({ ...settings, models:['alpha','alpha'] })).toThrow(/2.*4/);
});

it('候选只附加本视角说明，评审严格限定候选编号并标注超长节选', () => {
  const plan = planComparison(loadComparisonSettings(), 'custom', 'base');
  const original = [{ role:'system' as const, content:'完整系统上下文' },{ role:'user' as const, content:'问题' }];
  const messages = buildComparisonMessages(original, plan[0]);
  expect(messages[0].content).toContain('完整系统上下文');
  expect(messages[0].content).toContain('经典');
  expect(original[0].content).toBe('完整系统上下文');
  const candidates = [{ ...plan[0], text:'甲'.repeat(6100), status:'done' as const }, { ...plan[1], text:'乙', status:'done' as const }];
  expect(buildJudgePrompt('问题', candidates)[1].content).toContain('已截断');
  expect(buildMergePrompt('问题', candidates)[1].content).toContain('已截断');
  expect(parseComparisonJudge('{"best":"unknown","ranking":[]}', ['c1','c2'])).toBeNull();
  expect(parseComparisonJudge('{"best":"c2","ranking":["c2","bad","c2"],"reasons":[]}', ['c1','c2'])?.ranking).toEqual(['c2','c1']);
});
});

describe("ai-v312-commands", () => {
describe('v3.12 命令帮助与参数',()=>{
  it('只在首字符识别命令，保留普通文字/双斜杠及原参数语义',()=>{
    expect(parseSlashInput('/help compact')).toMatchObject({name:'help',argsText:'compact'});
    for(const text of [' /help','正文 /help','//help'])expect(parseSlashInput(text)).toBeNull();
    expect(findCommand('帮助')).toMatchObject({name:'help'});
  });
  it('可选参数空时不抢默认回车，年份相对词与help命令按源码补全',()=>{
    const year=findCommand('流年');
    expect(listCommandArgItems({cmd:year,argsText:'',ctx:{now:new Date(2026,9,29)}}).items).toEqual([]);
    expect(listCommandArgItems({cmd:year,argsText:'明',ctx:{now:new Date(2026,9,29)}}).items).toContainEqual({value:'2027',label:'2027',hint:'明年'});
    expect(listCommandArgItems({cmd:findCommand('help'),argsText:'压',ctx:{}}).items).toContainEqual({value:'compact',label:'/compact',hint:'压缩对话'});
  });
  it('目标分析入口可用，未接入的工具计划仍不可用',()=>{
    expect(commandAvailability(findCommand('goal'),{})).toMatchObject({available:true});
    expect(commandAvailability(findCommand('plan'),{})).toMatchObject({available:false});
    expect(commandAvailability(findCommand('compact'),{hasChart:true,custom:true,messageCount:8})).toMatchObject({available:true});
    expect(commandAvailability(findCommand('compact'),{server:true,messageCount:8})).toMatchObject({available:true});
    expect(commandAvailability(findCommand('init'),{server:true,messageCount:2})).toMatchObject({available:true});
    expect(commandAvailability(findCommand('init'),{messageCount:2})).toMatchObject({available:false});
    expect(commandSuggestions('/help 压',{hasChart:true,custom:true,messageCount:8})[0]).toMatchObject({value:'/help compact',kind:'argument'});
  });
  it('流年引用补全保留已输入的年份，并能明确选择同名存档',()=>{
    const pairSources=[{key:'local:p1',id:'p1',name:'李四',label:'本机',birth:'1992-03-07'}];
    expect(commandSuggestions('/流年 2027 @李',{hasChart:true,pairSources})[0]).toMatchObject({
      value:'/流年 2027 @[命盘:李四#local:p1]',label:'李四',kind:'argument',
    });
  });
});
});

describe("ai-v312-subject-facts", () => {
const self:any={id:'self',aiSource:{namespace:'local',id:'self'},name:'张三',kind:'bazi',recordType:'chart',params:{date:'1990-01-01'},result:{}};
const partner:any={...self,id:'partner',aiSource:{namespace:'local',id:'partner'},name:'李四'};
beforeEach(()=>localStorage.clear());
describe('v3.12 命主实况按盘发送',()=>{
  it('默认关，开启本人不会发送对方；角色交换仍按命盘隔离',()=>{
    saveSubjectFacts(self,{values:{},journal:[{at:'2026-10-29',text:'本人真实事件'}]});
    saveSubjectFacts(partner,{values:{},journal:[{at:'2026-10-28',text:'对方真实事件'}]});
    expect(subjectFactsSendText(self,partner)).toBe('');
    setSubjectFactsEnabled(self,true);
    expect(subjectFactsSendText(self,partner)).toContain('本人真实事件');
    expect(subjectFactsSendText(self,partner)).not.toContain('对方真实事件');
    expect(subjectFactsSendText(partner,self)).toContain('对方：张三');
    setSubjectFactsEnabled(self,false);
    expect(readSubjectFactsPrefs()).toEqual({bySubject:{}});
  });
  it('只发送是和非默认数值，年龄100/无生辰/事盘均不进入',()=>{
    const booleanEntry=SUBJECT_QUESTION_GROUPS.flatMap(group=>Object.entries(group.events).map(([id,cfg]:any)=>({group:group.id,id,cfg}))).find(entry=>entry.cfg.type===0)!;
    const ageEntry=SUBJECT_QUESTION_GROUPS.flatMap(group=>Object.entries(group.events).map(([id,cfg]:any)=>({group:group.id,id,cfg}))).find(entry=>entry.cfg.type===1&&Number(entry.cfg.defval)===100)!;
    saveSubjectFacts(self,{values:{[`Val${booleanEntry.group}`]:{[booleanEntry.id]:1},[`Val${ageEntry.group}`]:{[ageEntry.id]:100}},journal:[]});
    expect(buildSubjectFacts(self).count).toBe(1);
    expect(buildSubjectFacts(self).text).toContain(booleanEntry.cfg.label);
    expect(buildSubjectFacts(self).text).not.toContain(ageEntry.cfg.label);
    expect(buildSubjectFacts({...self,params:{}}).count).toBe(0);
    expect(buildSubjectFacts({...self,recordType:'case'}).count).toBe(0);
  });
  it('本机与云端相同 ID 不串用，临时盘按生辰与参数签名隔离',()=>{
    const cloud={...self,aiSource:{namespace:'cloud',id:'self'}};
    expect(subjectFactsKey(cloud)).not.toBe(subjectFactsKey(self));
    saveSubjectFacts(self,{values:{},journal:[{at:'',text:'本机独有'}]});setSubjectFactsEnabled(self,true);
    expect(buildSubjectFacts(cloud).count).toBe(0);expect(subjectFactsSendText(cloud)).toBe('');
    const temporary={...self,aiSource:undefined,id:undefined};const different={...temporary,params:{date:'2001-01-01'}};
    expect(subjectFactsKey(temporary)).not.toBe(subjectFactsKey(different));
  });
  it('导入档案按原 cid 读取既有问卷，但不会自动启用发送',()=>{
    const entry=SUBJECT_QUESTION_GROUPS.flatMap(group=>Object.entries(group.events).map(([id,cfg]:any)=>({group:group.id,id,cfg}))).find(entry=>entry.cfg.type===0)!;
    localStorage.setItem('HorosaLocalDeepLearn',JSON.stringify({'old-cid':{[`Val${entry.group}`]:{[entry.id]:1}}}));
    const imported={...self,subjectFactsLegacyId:'old-cid'};
    expect(buildSubjectFacts(imported).text).toContain(entry.cfg.label);expect(subjectFactsSendText(imported)).toBe('');
  });
  it('current 稳定 ID 优先；无 ID 临时盘同生辰不同姓名仍隔离',()=>{
    const a={...self,aiSource:undefined,id:'a'},b={...a,id:'b',name:'同生辰乙'};
    expect(subjectFactsKey(a)).not.toBe(subjectFactsKey(b));
    const temporaryA={...a,id:undefined},temporaryB={...temporaryA,name:'同生辰临时乙'};
    expect(subjectFactsKey(temporaryA)).not.toBe(subjectFactsKey(temporaryB));
    expect(subjectFactsKey({...a,params:{date:'2001-01-01'}})).toBe(subjectFactsKey(a));
  });
});
});

describe("ai-v312-utility-model", () => {
afterEach(()=>vi.unstubAllGlobals());
describe('v3.12 辅助短调用模型',()=>{
  it('压缩后保留主线中尚未覆盖的消息，包括压缩之后的重写',()=>{
    const messages = [
      {id:'question',role:'user' as const,content:'问题',createdAt:1},
      {id:'original',role:'assistant' as const,content:'原回答',createdAt:2,supersededBy:'rewrite'},
      {id:'next',role:'user' as const,content:'继续',createdAt:3},
      {id:'rewrite',role:'assistant' as const,content:'修订回答',createdAt:4,rewriteOf:'original'},
    ];
    const compact={summary:'先前摘要',throughId:'original',coveredCount:2,model:'test'};
    expect(messagesAfterCompact(messages,compact).map(message=>message.id)).toEqual(['next','rewrite']);
    expect(messagesAfterCompact(messages,null).map(message=>message.id)).toEqual(['question','next','rewrite']);
  });
  it('compact/init实际请求走utility模型，常规问答仍走主模型',async()=>{
    const bodies:any[]=[];
    vi.stubGlobal('fetch',vi.fn(async(_url,init)=>{bodies.push(JSON.parse(init.body));return new Response('data: {"choices":[{"delta":{"content":"摘要"}}]}\n\ndata: [DONE]\n\n');}));
    const config={...getDefaultCustomConfig(),model:'main-model',utility:{model:'small-model',temperature:0.2,maxTokens:512}};
    for(const task of ['utility','final'] as const)await streamChatCompletion({mode:'custom',customConfig:config,task,messages:[{role:'user',content:'short task'}],onChunk:()=>{}});
    expect(bodies[0]).toMatchObject({model:'small-model',temperature:0.2,max_tokens:512});
    expect(bodies[1]).toMatchObject({model:'main-model',temperature:0.7,max_tokens:4096});
    await streamChatCompletion({mode:'custom',customConfig:{...config,utility:{model:'',temperature:99,maxTokens:-1}},task:'utility',messages:[{role:'user',content:'follow current'}],onChunk:()=>{}});
    expect(bodies[2]).toMatchObject({model:'main-model',temperature:0.7,max_tokens:4096});
  });
  it('服务端短调用刷新登录并使用服务端配置，不发送浏览器自定义模型或密钥',async()=>{
    const user={id:'owner',email:'test@example.test',displayName:'test',role:'USER' as const,status:'ACTIVE' as const};
    setSession({accessToken:'short-lived',refreshToken:'refresh',expiresIn:900,user});
    const calls:Array<{url:string;init:RequestInit}>=[];
    vi.stubGlobal('fetch',vi.fn(async(url:string,init:RequestInit)=>{
      calls.push({url,init});
      if(url.endsWith('/me'))return Response.json(user);
      if(url.endsWith('/ai/mode'))return Response.json({mode:'legacy',paused:false});
      return new Response('data: {"choices":[{"delta":{"content":"摘要"}}]}\n\ndata: [DONE]\n\n');
    }));
    try {
      const result=await runUtilityTask('compact',{mode:'server',messages:[{id:'m',role:'user',content:'问题',createdAt:1}],
        config:{...getDefaultCustomConfig(),model:'browser-model',apiKey:'browser-secret'},signal:new AbortController().signal});
      expect(result).toBe('摘要');
      const call=calls.find(item=>item.url.endsWith('/ai/chat/stream'))!;
      expect((call.init.headers as Record<string,string>).Authorization).toBe('Bearer short-lived');
      const body=JSON.parse(String(call.init.body));
      expect(body.messages[0].content).toContain('对话压缩器');
      expect(JSON.stringify(body)).not.toMatch(/browser-model|browser-secret/);
    } finally {setSession(null);}
  });
});
});
