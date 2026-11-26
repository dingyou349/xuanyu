// Observe same-chart range changes while each real return-axis request is held.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const out=process.env.HOROSA_TIMELINE_LOADING_OUT||'.artifacts/direction-returntimeline-v313-loading';
const web=process.env.HOROSA_TIMELINE_WEB||'http://127.0.0.1:5224',refWeb=process.env.HOROSA_REFERENCE_WEB||'http://127.0.0.1:8003';
const profile={id:'returntimeline-loading-v313',name:'回归轴加载对照',gender:'male',date:'1990-05-18',time:'10:00:00',zone:'+08:00',latitude:30.25,longitude:120.16666666666667,createdAt:1,updatedAt:1};
const ref=await new BrowserSession().open({width:1440,height:1000}),local=await new BrowserSession().open({width:1440,height:1000});
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const rp=`document.querySelector('[id$="-panel-returntimeline"]')`,lp=`document.querySelector('.direction-return-timeline')`;
const instance=`(()=>{const e=${rp}?.querySelector('.ant-spin-nested-loading');const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const s=f.stateNode;if(s?.shownResult&&s.ensureLoaded&&s.load)return s}return null})()`;
const hold=`(()=>{const f=window.fetch.bind(window);window.__holdTimeline=false;window.__timelineWaiting=[];window.fetch=async(...a)=>{let body;try{body=JSON.parse(a[1]?.body||'null')}catch{};if(window.__holdTimeline&&(String(a[0]).includes('/astroextra/returns')||body?.method==='returns'))await new Promise(resolve=>window.__timelineWaiting.push(resolve));return f(...a)}})()`;
const setInput=(root,index,value)=>`(()=>{const e=${root}.querySelectorAll('input[type=number]')[${index}];Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,String(${value}));e.dispatchEvent(new Event('input',{bubbles:true}));return true})()`;
let report={};await mkdir(out,{recursive:true});
try{
 const build=await(await fetch(`${refWeb}/build-info.json`)).json();if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference version');
 await Promise.all([ref,local].map(p=>p.send('Page.addScriptToEvaluateOnNewDocument',{source:hold})));
 await local.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)})}`});
 await ref.navigate(`${refWeb}/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899`);await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:120000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-05-18 10:00:00',ad:1,zone:'+08:00',lat:'30n15',lon:'120e10',gpsLat:30.25,gpsLon:120.16666666666667,gender:1,hsys:1,zodiacal:0}});true`);await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-05-18 10:00:00'`,{timeout:120000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);await ref.waitFor(`!!document.querySelector('[data-node-key="returntimeline"] [role=tab]')`);await ref.evaluate(`document.querySelector('[data-node-key="returntimeline"] [role=tab]').click();true`);
 await local.navigate(`${web}/#chart/direction`);await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='回归轴')).click();true`);
 await Promise.all([ref.waitFor(`!!${instance}?.shownResult()?.rows?.length`,{timeout:180000}),local.waitFor(`!!${lp}?.querySelector('tbody tr')`,{timeout:180000})]);
 for(const [i,v] of [[0,2024],[1,2]])await Promise.all([ref.evaluate(setInput(rp,i,v)),local.evaluate(setInput(lp,i,v))]);
 await Promise.all([ref.waitFor(`!${instance}.state.loading&&${instance}.shownResult()?.rows?.length===2&&Number(${instance}.state.startYear)===2024`,{timeout:180000}),local.waitFor(`${lp}.querySelectorAll('tbody tr').length===2&&${lp}.innerText.includes('2024-')`,{timeout:180000})]);
 await Promise.all([ref,local].map(p=>p.evaluate(`window.__holdTimeline=true;true`)));
 await Promise.all([ref.evaluate(setInput(rp,1,3)),local.evaluate(setInput(lp,1,3))]);
 await Promise.all([ref.waitFor(`window.__timelineWaiting.length>0`),local.waitFor(`window.__timelineWaiting.length>0`)]);await pause(100);
 const state=root=>`(()=>{const p=${root};return {rows:[...p.querySelectorAll('tbody tr')].map(e=>e.innerText),text:p.innerText,busy:!!p.querySelector('.ant-spin-spinning'),ariaBusy:p.getAttribute('aria-busy')}})()`;
 report.pending={reference:await ref.evaluate(state(rp)),local:await local.evaluate(state(lp))};
 await Promise.all([ref.screenshot(`${out}/reference-pending.png`),local.screenshot(`${out}/local-pending.png`)]);
 await Promise.all([ref,local].map(p=>p.evaluate(`window.__holdTimeline=false;window.__timelineWaiting.splice(0).forEach(r=>r());true`)));
 await Promise.all([ref.waitFor(`!${instance}.state.loading&&${instance}.shownResult()?.rows?.length===3`,{timeout:180000}),local.waitFor(`${lp}.querySelectorAll('tbody tr').length===3`,{timeout:180000})]);
 report.completed={reference:await ref.evaluate(state(rp)),local:await local.evaluate(state(lp))};
}finally{await writeFile(`${out}/report.json`,JSON.stringify(report,null,2));await Promise.all([ref.close(),local.close()]);}
console.log(JSON.stringify(report));
if(!report.pending?.reference?.busy||report.pending?.local?.ariaBusy!=='true'||
 JSON.stringify(report.pending.reference.rows)!==JSON.stringify(report.pending.local.rows)||
 JSON.stringify(report.completed?.reference?.rows)!==JSON.stringify(report.completed?.local?.rows))process.exitCode=1;
