// Verify selected release events are invalidated across algorithm revisions.
// Uses a disposable browser profile and the freshly built production preview.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';

const web=process.env.HOROSA_RELEASE_CACHE_WEB||'http://127.0.0.1:5280';
const out=process.env.HOROSA_RELEASE_CACHE_OUT||'G:/CodexTemp/horosa-progressions-verify/primary-release-cache-v313';
const profile={id:'release-cache-v313',name:'释放缓存校验',gender:'male',date:'1990-03-15',time:'12:30:00',zone:'+08:00',latitude:39.9,longitude:116+28/60,createdAt:1,updatedAt:1};
const browser=await new BrowserSession().open();
const report={cases:[],errors:[]};
const select=`(e,v)=>{if(!e)throw Error('select missing');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,String(v));e.dispatchEvent(new Event('change',{bubbles:true}))}`;
const toolbarSelect=label=>`[...document.querySelectorAll('.horosa-pd-toolbar .pd-tool-group')].find(e=>e.querySelector('label')?.innerText.trim()===${JSON.stringify(label)})?.querySelector('select')`;
const stored=`JSON.parse(sessionStorage.getItem('horosa.primary.original.event.v1')||'null')`;
try{
 await mkdir(out,{recursive:true});
 await browser.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)})}`});
 await browser.navigate(`${web}/#chart/direction`);
 await browser.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});
 await browser.evaluate(`(()=>{const f=window.fetch;window.__eventCalls=[];window.fetch=async function(input,init){let p;try{if(String(input).includes('/api/v1/predict/native')&&init?.body)p=JSON.parse(init.body)}catch{}const r=await f.apply(this,arguments);if(p?.method==='primary_directed_chart'&&p.params?.eventArc!==undefined)r.clone().json().then(response=>window.__eventCalls.push({params:p.params,response}));return r};return true})()`);
 await browser.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='主限法')).click();true`);
 await browser.waitFor(`document.querySelector('.pd-calc-btn')?.innerText.includes('已同步')`,{timeout:120000});
 for(const [label,value] of [['框架','release'],['方向',4],['弧算法','topocentric']]){
  const expr=label==='框架'?`document.querySelector('[aria-label="主限计算框架"]')`:toolbarSelect(label);
  await browser.evaluate(`(${select})(${expr},${JSON.stringify(value)});true`);await pause(150);
 }
 await browser.evaluate(`document.querySelector('.pd-calc-btn').click();true`);
 await browser.waitFor(`document.querySelector('.pd-calc-btn')?.innerText.includes('已同步')&&!!document.querySelector('button.pd-event-action')`,{timeout:120000});
 await browser.evaluate(`document.querySelector('button.pd-event-action').click();true`);
 await browser.waitFor(`window.__eventCalls.length>0&&!!document.querySelector('[aria-label="主限事件弧参数"]')`,{timeout:120000});
 const current=await browser.evaluate(`({event:${stored},call:window.__eventCalls.at(-1),text:document.querySelector('[aria-label="主限事件弧参数"]').innerText})`);
 if(current.event?.revision!=='pd_method_sync_v34'||current.event.pdOptions?.pdFramework!=='release'||current.event.pdOptions?.pdtype!==4||current.event.projection!=='topocentric'||current.call.params.eventArc!==current.event.degree||current.call.response?.Result?.eventCategory!==current.event.category)throw Error('selected release event or request differs');
 report.cases.push({name:'current',event:current.event,requestArc:current.call.params.eventArc,category:current.call.response.Result.eventCategory,text:current.text});
 for(const revision of ['pd_method_sync_v33',null]){
  const start=await browser.evaluate('window.__eventCalls.length');
  await browser.evaluate(`(()=>{const event=${stored};${revision===null?'delete event.revision':`event.revision=${JSON.stringify(revision)}`};sessionStorage.setItem('horosa.primary.original.event.v1',JSON.stringify(event));window.dispatchEvent(new Event('horosa:primary-event-changed'));return true})()`);
  await browser.waitFor(`!![...document.querySelectorAll('[role="status"]')].find(e=>e.innerText.includes('请先在「主限法」真实计算的事件列表中点击'))`,{timeout:15000});
  await pause(700);
  const stale=await browser.evaluate(`({calls:window.__eventCalls.length,shown:!!document.querySelector('[aria-label="主限事件弧参数"]')})`);
  if(stale.calls!==start||stale.shown)throw Error(`stale ${revision} event was reused`);
  report.cases.push({name:revision||'unversioned',callsBefore:start,callsAfter:stale.calls,shown:stale.shown});
  await browser.evaluate(`sessionStorage.setItem('horosa.primary.original.event.v1',${JSON.stringify(JSON.stringify(current.event))});window.dispatchEvent(new Event('horosa:primary-event-changed'));true`);
  await browser.waitFor(`window.__eventCalls.length>${start}&&!!document.querySelector('[aria-label="主限事件弧参数"]')`,{timeout:120000});
 }
 await browser.screenshot(`${out}/current-event.png`);
}catch(error){report.errors.push(String(error));report.diagnostics=await browser.evaluate(`({body:document.body?.innerText?.slice(0,5000)})`).catch(()=>null);throw error;}
finally{await writeFile(`${out}/report.json`,JSON.stringify(report,null,2));await browser.close();}
