// Compare asynchronously refreshed ephemeris snapshots with the installed page.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const out=process.env.HOROSA_EPHEMERIS_OUT||'.artifacts/direction-ephemeris/snapshot-v313';
const web=process.env.HOROSA_EPHEMERIS_WEB||'http://127.0.0.1:5253',refWeb=process.env.HOROSA_REFERENCE_WEB||'http://127.0.0.1:8003';
const profile={id:'ephemeris-ai-v313',name:'星历对照',gender:'male',date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
const ref=await new BrowserSession().open(),local=await new BrowserSession().open();
const rp=`document.querySelector('[id$="-panel-ephemeris"]')`,lp=`document.querySelector('[aria-label="星历"]')`;
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const state=`(()=>{const e=${rp}?.querySelector('input[type=checkbox]');const k=Object.keys(e||{}).find(x=>x.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const s=f.stateNode;if(s?.state?.startDate!==undefined&&s.state.includeTransits!==undefined)return s.state}return null})()`;
const setDate=`(e,v)=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,v);e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))}`;
const fixed=`(()=>{const R=Date,now=1793404800000;function D(...a){if(!new.target)return new R(now).toString();return a.length?new R(...a):new R(now)}D.prototype=R.prototype;Object.setPrototypeOf(D,R);D.now=()=>now;window.Date=D})();`;
const trace=`(()=>{const f=window.fetch.bind(window);window.__ephRequests=[];window.fetch=async(...a)=>{let b;try{b=JSON.parse(a[1]?.body||'{}')}catch{};const e=b?.endpoint==='astroextra/ephemeris'?{params:b.params,done:false}:null;if(e)window.__ephRequests.push(e);try{return await f(...a)}finally{if(e)e.done=true}}})();`;
const report=[],failures=[];await mkdir(out,{recursive:true});
try{
 const build=await(await fetch(`${refWeb}/build-info.json`)).json();if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference build');
 await Promise.all([ref,local].map(p=>p.send('Page.addScriptToEvaluateOnNewDocument',{source:fixed})));
 await local.send('Page.addScriptToEvaluateOnNewDocument',{source:trace});
 await local.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)})}`});
 await ref.navigate(`${refWeb}/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899`);await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:120000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-01-01 12:00:00',ad:1,zone:'+08:00',lat:'30n00',lon:'120e00',gpsLat:30,gpsLon:120,gender:1,hsys:1,zodiacal:0}});true`);await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-01-01 12:00:00'`,{timeout:120000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);await ref.waitFor(`!!document.querySelector('[data-node-key="ephemeris"] [role=tab]')`);await ref.evaluate(`document.querySelector('[data-node-key="ephemeris"] [role=tab]').click();true`);
 await local.navigate(`${web}/#chart/direction`);await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});await local.evaluate(`([...document.querySelectorAll('.sidebar-tab-item')].find(e=>e.textContent.trim()==='星历')).click();true`);
 await Promise.all([ref.waitFor(`!!${state}&&!${state}.loading`,{timeout:120000}),local.waitFor(`!!${lp}?.querySelector('[aria-label="星历开始日期"]')`,{timeout:120000})]);
 for(const [start,end,enabled] of [['2026-10-29','2026-11-08',true],['2026-03-01','2026-03-05',false],['2024-04-01','2024-04-15',true]]){
  await Promise.all([ref.evaluate(`(()=>{const s=${setDate};s(${rp}.querySelectorAll('input[type=date]')[0],${JSON.stringify(start)});s(${rp}.querySelectorAll('input[type=date]')[1],${JSON.stringify(end)});const e=${rp}.querySelector('input[type=checkbox]');if(e.checked!==${enabled})e.click();return true})()`),local.evaluate(`(()=>{const s=${setDate};s(${lp}.querySelector('[aria-label="星历开始日期"]'),${JSON.stringify(start)});s(${lp}.querySelector('[aria-label="星历结束日期"]'),${JSON.stringify(end)});const e=${lp}.querySelector('[aria-label="行运触发本命"]');if(e.checked!==${enabled})e.click();return true})()`)]);
  await Promise.all([ref.waitFor(`${state}?.startDate===${JSON.stringify(start)}&&${state}?.endDate===${JSON.stringify(end)}&&${state}?.includeTransits===${enabled}&&!${state}.loading&&${state}.requestKey?.includes(${JSON.stringify(`|${start}|${end}|${enabled?1:0}|`)})`,{timeout:120000}),local.waitFor(`(()=>{const r=window.__ephRequests.at(-1);return r?.done&&r.params.startDate===${JSON.stringify(start)}&&r.params.endDate===${JSON.stringify(end)}&&r.params.includeTransits===${enabled}&&!!${lp}.querySelector('table')&&![...${lp}.querySelectorAll('[role=status]')].some(e=>e.textContent.includes('正在计算'))})()`,{timeout:120000})]);
  for(const p of [ref,local])await p.evaluate(`window.__ephDetail={module:'ephemeris',snapshotText:''};window.dispatchEvent(new CustomEvent('horosa:refresh-module-snapshot',{detail:window.__ephDetail}));true`);
  await Promise.all([ref.waitFor(`!!window.__ephDetail.snapshotText`,{timeout:120000}),local.waitFor(`!!window.__ephDetail.snapshotText`,{timeout:120000})]);
  const [a,b,stored,request]=await Promise.all([ref.evaluate(`window.__ephDetail.snapshotText`),local.evaluate(`window.__ephDetail.snapshotText`),local.evaluate(`JSON.parse(localStorage.getItem('horosa.ai.snapshot.module.v1.ephemeris')||'{}')`),local.evaluate(`window.__ephRequests.at(-1)`)]);
  const item={start,end,enabled,reference:a,local:b,stored:stored.content,request:request.params};report.push(item);
  if(a!==b||b.trim()!==stored.content||!request.done||request.params.startDate!==start||request.params.endDate!==end||request.params.includeTransits!==enabled)failures.push({start,end,enabled,error:'snapshot or request mismatch'});
 }
}finally{await writeFile(`${out}/report.json`,JSON.stringify({report,failures},null,2));await Promise.all([ref.close(),local.close()]);}
console.log(JSON.stringify({cases:report.length,failures}));if(failures.length)process.exitCode=1;
