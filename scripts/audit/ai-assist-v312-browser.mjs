import assert from 'node:assert/strict';
import http from 'node:http';
import path from 'node:path';
import {mkdir,writeFile} from 'node:fs/promises';
import {BrowserSession,pause} from './lib/browser-session.mjs';
const base=process.env.HOROSA_AUDIT_URL||'http://127.0.0.1:5173';
const out=path.resolve('.artifacts/v312-ai-assist-browser');
const requests=[];let failNext=false;
const server=http.createServer(async(req,res)=>{
  res.setHeader('Access-Control-Allow-Origin','*');res.setHeader('Access-Control-Allow-Headers','Content-Type, Authorization');
  if(req.method==='OPTIONS'){res.writeHead(204);res.end();return;}
  let raw='';for await(const part of req)raw+=part;
  const body=JSON.parse(raw);requests.push(body);
  if(failNext){failNext=false;res.writeHead(503,{'Content-Type':'application/json'});res.end(JSON.stringify({error:{message:'审计短调用失败'}}));return;}
  const system=body.messages[0].content;
  const content=system.includes('对话压缩器')?'审计压缩摘要：保留未决问题':system.includes('口径」草稿撰写器')?'审计个人口径：输出依据并标明缺失':'审计主模型回复';
  res.writeHead(200,{'Content-Type':'text/event-stream'});res.end(`data: ${JSON.stringify({choices:[{delta:{content}}]})}\n\ndata: [DONE]\n\n`);
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const endpoint=`http://127.0.0.1:${server.address().port}/v1`;
const browser=await new BrowserSession().open();
const click=label=>browser.evaluate(`(()=>{const e=[...document.querySelectorAll('button')].find(e=>e.getClientRects().length&&(e.getAttribute('aria-label')===${JSON.stringify(label)}||e.textContent.trim()===${JSON.stringify(label)}));if(!e)throw Error('Button missing '+${JSON.stringify(label)});e.click();return true})()`);
const fill=text=>browser.evaluate(`(()=>{const e=document.querySelector('textarea[aria-label="输入研判问题"]');Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(e,${JSON.stringify(text)});e.dispatchEvent(new Event('input',{bubbles:true}));return true})()`);
const send=async text=>{await fill(text);await browser.waitFor(`!!document.querySelector('button[aria-label="发送消息"]:not(:disabled)')`,{label:'send enabled: '+text});await click('发送消息');await browser.waitFor(`!document.querySelector('button[aria-label="停止生成"]')`,{label:'generation completed: '+text});await pause(120);console.log('sent:',text);};
const select=async(label,value)=>{await browser.waitFor(`!!document.querySelector('select[aria-label=${JSON.stringify(label)}]:not(:disabled)')`,{label:'select enabled: '+label});await browser.evaluate(`(()=>{const e=document.querySelector('select[aria-label=${JSON.stringify(label)}]');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,${JSON.stringify(value)});e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);await pause(150);};
const checks=[];let recordIds=[];
try{
  await browser.navigate(base+'/#home');
  await browser.waitFor(`!!document.querySelector('.app-shell,main')`);
  const ids=await browser.evaluate(`(async()=>{
    const {api}=await import('/src/api.ts');const {archiveRepository}=await import('/src/archive/repository.ts');
    const params={date:'1990-05-18',time:'10:00:00',zone:'+08:00',gender:'male',longitude:116.4,latitude:39.9,options:{}};
    const records=[];for(const [name,date]of [['审计本人','1990-05-18'],['审计对方','1992-03-07']]){const chart=await api('/charts/calculate','POST',{kind:'bazi',name,params:{...params,date}});records.push(await archiveRepository.saveLocal(chart,{name,recordType:'chart'}));}
    const {saveSubjectFacts}=await import('/src/ai/subjectFacts.ts');for(const rec of records)saveSubjectFacts({...rec.chart,id:rec.id,name:rec.name,aiSource:{namespace:'local',id:rec.id}},{values:{},journal:[{at:'2026-10-29',text:rec.name+'独有实况'}]});
    localStorage.setItem('horosa.ai.mode','custom');localStorage.setItem('horosa.ai.custom_config',JSON.stringify({providerPreset:'custom',endpoint:${JSON.stringify(endpoint)},apiKey:'',model:'audit-main',temperature:.7,maxTokens:4096,utility:{model:'audit-utility',temperature:.2,maxTokens:512}}));
    localStorage.setItem('horosa.ai.sessions.v2',JSON.stringify([{id:'audit',title:'审计原会话',createdAt:0,updatedAt:0,messages:Array.from({length:4},(_,i)=>({id:'old'+i,role:i%2?'assistant':'user',content:'原会话独有'+i,createdAt:i}))}]));
    return records.map(rec=>rec.id);
  })()`);
  recordIds=ids;await mkdir(out,{recursive:true});await writeFile(path.join(out,'created-records.json'),JSON.stringify(ids));
  await browser.navigate(base+'/#ai');
  await browser.waitFor(`!!document.querySelector('select[aria-label="本人命盘"] option[value="local:${ids[0]}"]')`);
  await select('本人命盘','local:'+ids[0]);await browser.waitFor(`!!document.querySelector('[data-testid="subject-facts-本人"]')`,{label:'self chart mounted'});console.log('self mounted');await select('合盘对方','local:'+ids[1]);
  await browser.waitFor(`!!document.querySelector('[data-testid="subject-facts-对方"]')`);
  await send('默认实况关闭的提问');assert.equal(requests.at(-1).model,'audit-main');assert(!JSON.stringify(requests.at(-1)).includes('独有实况'));
  checks.push('本人及对方实况默认关闭');
  await click('发送命主实况：本人');await click('发送命主实况：对方');
  await send('请结合两人的实况');assert(JSON.stringify(requests.at(-1)).includes('审计本人独有实况'));assert(JSON.stringify(requests.at(-1)).includes('审计对方独有实况'));
  checks.push('实况独立开启后实际进入主模型请求');
  const beforeHelp=requests.length;await send('/help goal');assert.equal(requests.length,beforeHelp);assert((await browser.evaluate('document.body.innerText')).includes('目标任务运行时尚未接入'));
  assert(await browser.evaluate(`document.querySelector('[aria-label="斜杠命令帮助"]').getBoundingClientRect().height>180`));
  await mkdir(out,{recursive:true});await browser.screenshot(path.join(out,'desktop-help.png'));checks.push('/help 真实可用性且不调用模型');await click('收起帮助');
  const oldCount=await browser.evaluate(`JSON.parse(localStorage.getItem('horosa.ai.sessions.v2'))[0].messages.length`);
  await send('/compact 保留未决问题');assert.equal(requests.at(-1).model,'audit-utility');assert.equal(requests.at(-1).temperature,.2);assert.equal(requests.at(-1).max_tokens,512);
  assert.equal(await browser.evaluate(`JSON.parse(localStorage.getItem('horosa.ai.sessions.v2'))[0].messages.length`),oldCount);checks.push('压缩辅助槽及参数真实路由，完整消息保留');
  await click('收起状态');
  await send('/init');await browser.waitFor(`document.body.innerText.includes('审计个人口径')`);await click('采用个人口径');await click('对话');
  await send('采用摘要和口径继续');assert.equal(requests.at(-1).model,'audit-main');assert(JSON.stringify(requests.at(-1)).includes('审计压缩摘要'));assert(JSON.stringify(requests.at(-1)).includes('审计个人口径'));assert(!JSON.stringify(requests.at(-1)).includes('原会话独有'));
  checks.push('摘要和已采用口径进入后续主回答');
  const beforeFailure=await browser.evaluate(`localStorage.getItem('horosa.ai.sessions.v2')`);failNext=true;await send('/compact');assert.equal(await browser.evaluate(`localStorage.getItem('horosa.ai.sessions.v2')`),beforeFailure);assert((await browser.evaluate('document.body.innerText')).includes('审计短调用失败'));checks.push('短调用失败保留会话与旧摘要');
  await select('合盘对方','');await send('卸载对方后的提问');assert(!requests.at(-1).messages[0].content.includes('审计对方独有实况'));checks.push('卸载对方后不再注入其实况');
  await browser.resize(390,844);
  assert(await browser.evaluate(`document.querySelector('.xy-ai-stage').getBoundingClientRect().height>100`));
  await click('命盘与实况 · 审计本人');assert(await browser.evaluate(`getComputedStyle(document.querySelector('.ai-mounted-sources-content')).display==='grid'`));
  await browser.evaluate(`document.querySelector('.ai-mounted-sources-content').scrollTop=10000`);await browser.screenshot(path.join(out,'mobile-facts.png'));await click('收起命盘与实况 · 审计本人');
  await send('/help');assert.equal(await browser.evaluate('document.documentElement.scrollWidth>innerWidth+1'),false);assert(await browser.evaluate(`document.querySelector('[aria-label="斜杠命令帮助"]').getBoundingClientRect().height>200`));await browser.screenshot(path.join(out,'mobile-help.png'));
  await click('收起帮助');await fill('/择日 奇');await browser.waitFor(`!!document.querySelector('[aria-label="斜杠命令与参数补全"]')`);assert((await browser.evaluate(`document.querySelector('[aria-label="斜杠命令与参数补全"]').innerText`)).includes('奇门'));await browser.screenshot(path.join(out,'mobile-completion.png'));checks.push('390px 帮助与参数补全无横向溢出');
  const runtimeExceptions=browser.events.filter(e=>e.method==='Runtime.exceptionThrown').map(e=>e.params.exceptionDetails.exception?.description||e.params.exceptionDetails.text);assert.deepEqual(runtimeExceptions,[]);
  await writeFile(path.join(out,'report.json'),JSON.stringify({passed:true,base,checkedAt:new Date().toISOString(),modelEndpoint:'local audit SSE fixture; no paid model calls',checks,requests,runtimeExceptions},null,2)+'\n');console.log(JSON.stringify({passed:true,checks:checks.length,requests:requests.length}));
}catch(error){console.error(await browser.evaluate(`({url:location.href,text:document.body.innerText.slice(0,1800)+'\\n...\\n'+document.body.innerText.slice(-1600),fields:[...document.querySelectorAll('select[aria-label],textarea[aria-label],button[aria-label="发送消息"]')].map(e=>({tag:e.tagName,label:e.getAttribute('aria-label'),value:e.value,disabled:e.disabled,title:e.title}))})`).catch(String));throw error;}
finally{
  if(recordIds.length)await browser.evaluate(`(async()=>{const {archiveRepository}=await import('/src/archive/repository.ts');for(const id of ${JSON.stringify(recordIds)}){const record=await archiveRepository.getLocal(id);if(record?.name==='审计本人'||record?.name==='审计对方'){await archiveRepository.deleteLocal(id);await archiveRepository.purgeLocal(id);}}return true})()`).catch(error=>console.error('Audit record cleanup failed:',String(error)));
  await browser.close();await new Promise(resolve=>server.close(resolve));
}
