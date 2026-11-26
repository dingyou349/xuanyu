// Compare actual progression requests, tables and snapshot refresh against the installed 3.13 page.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {exactDifferences} from './lib/reference-client.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const out=process.env.HOROSA_PROGRESSION_OUT||'.artifacts/direction-progressions-v313';
const web=process.env.HOROSA_PROGRESSION_WEB||'http://127.0.0.1:5245',refWeb=process.env.HOROSA_REFERENCE_WEB||'http://127.0.0.1:8003';
const profile={id:'progressions-v313',name:'推运对照',gender:'male',date:'1990-05-18',time:'10:00:00',zone:'+08:00',latitude:30.25,longitude:120.16666666666667,createdAt:1,updatedAt:1};
const ref=await new BrowserSession().open({width:1440,height:1000}),local=await new BrowserSession().open({width:1440,height:1000});
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const rp=`document.querySelector('[id$="-panel-progressions"]')`,lp=`document.querySelector('[aria-label="次限推运面板"]')`;
const instance=`(()=>{const e=${rp}?.querySelector('.ant-spin-nested-loading');const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const s=f.stateNode;if(s?.shownResult&&s.changeMethodTab&&s.load)return s}return null})()`;
const trace=`(()=>{const f=window.fetch.bind(window);window.__progRequests=[];window.fetch=async(...a)=>{let b;try{b=JSON.parse(a[1]?.body||'null')}catch{};const e=String(a[0]).includes('/astroextra/progressions')||b?.method==='progressions'?{body:b,done:false}:null;if(e)window.__progRequests.push(e);const r=await f(...a);if(e){e.status=r.status;try{e.response=await r.clone().json()}catch{}e.done=true}return r}})()`;
const fixed=`(()=>{const R=Date,now=1793404800000;function D(...a){if(!new.target)return new R(now).toString();return a.length?new R(...a):new R(now)}D.prototype=R.prototype;Object.setPrototypeOf(D,R);D.now=()=>now;window.Date=D})();`;
const variants=[['synodic','朔望月每年（标准·默认）'],['sidereal','恒星月每年'],['engine','引擎历史值（≈无推进）']];
const methods=[['secondary','二次推运'],['tertiary','三次推运'],['minor','小推运']];
const tables=root=>`[...${root}.querySelectorAll('table')].filter(e=>e.getClientRects().length).map(t=>[...t.querySelectorAll('tr')].map(r=>[...r.children].map(c=>c.textContent.trim())))`;
const report=[],failures=[];await mkdir(out,{recursive:true});
try{
 const build=await(await fetch(`${refWeb}/build-info.json`)).json();if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference version');
 await Promise.all([ref,local].map(p=>p.send('Page.addScriptToEvaluateOnNewDocument',{source:fixed+trace})));
 await local.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)})}`});
 await ref.navigate(`${refWeb}/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899`);await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:120000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-05-18 10:00:00',ad:1,zone:'+08:00',lat:'30n15',lon:'120e10',gpsLat:30.25,gpsLon:120.16666666666667,gender:1,hsys:1,zodiacal:0,name:'推运对照'}});true`);
 await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-05-18 10:00:00'`,{timeout:120000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);await ref.waitFor(`!!document.querySelector('[data-node-key="progressions"] [role=tab]')`);await ref.evaluate(`document.querySelector('[data-node-key="progressions"] [role=tab]').click();true`);
 await local.navigate(`${web}/#chart/direction`);await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});await local.evaluate(`([...document.querySelectorAll('.sidebar-tab-item')].find(e=>e.textContent.trim()==='推运')).click();true`);
 await Promise.all([ref.waitFor(`!!${instance}?.shownResult()?.methods?.length&&!${instance}.state.loading`,{timeout:180000}),local.waitFor(`!!${lp}?.querySelector('tbody tr')&&!!${lp}.querySelector('[aria-label^="推运双盘"] [data-chart="推运"][data-body="Sun"]')`,{timeout:180000})]);
 await Promise.all([ref.screenshot(`${out}/reference.png`),local.screenshot(`${out}/local.png`)]);
 for(const [variant,label] of variants){
  const before=await local.evaluate(`window.__progRequests.length`);
  await ref.evaluate(`(()=>{${rp}.querySelector('.ant-select-selector').dispatchEvent(new MouseEvent('mousedown',{bubbles:true}));return true})()`);
  await ref.waitFor(`!![...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(e=>e.offsetWidth&&e.innerText.trim()===${JSON.stringify(label)})`);
  await ref.evaluate(`([...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(e=>e.offsetWidth&&e.innerText.trim()===${JSON.stringify(label)})).click();true`);
  await local.evaluate(`(()=>{const e=${lp}.querySelector('select');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,${JSON.stringify(variant)});e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
  await ref.waitFor(`${instance}.state.minorVariant===${JSON.stringify(variant)}&&!${instance}.state.loading&&!!${instance}.shownResult()?.methods?.length`,{timeout:180000});
  if(variant!=='synodic')await local.waitFor(`window.__progRequests.slice(${before}).some(r=>r.body?.params?.minorVariant===${JSON.stringify(variant)}&&r.done&&r.status===200)`,{timeout:180000});
  const [a,b]=await Promise.all([ref.evaluate(`${instance}.shownResult()`),local.evaluate(`window.__progRequests.findLast(r=>r.body?.params?.minorVariant===${JSON.stringify(variant)}&&r.done&&r.status===200)?.response?.Result`)]);
  const diff=exactDifferences(a,b),item={variant,diff,methods:[]};if(diff.count)failures.push({variant,error:'backend',diff});
  for(const [method,tab] of methods){
   await Promise.all([ref.evaluate(`([...${rp}.querySelectorAll('[role="tab"]')].find(e=>e.textContent.trim()===${JSON.stringify(tab)})).click();true`),local.evaluate(`([...${lp}.querySelectorAll('[role="tab"]')].find(e=>e.textContent.trim()===${JSON.stringify(tab)})).click();true`)]);await pause(250);
   const entry={method,reference:await ref.evaluate(tables(rp)),local:await local.evaluate(tables(lp))};
   entry.equal=entry.reference.length===2&&JSON.stringify(entry.reference)===JSON.stringify(entry.local);
   if(!entry.equal)failures.push({variant,method,error:'visible tables'});
   item.methods.push(entry);
  }
  await Promise.all([ref,local].map(p=>p.evaluate(`window.__progSnapshot={module:'prog',snapshotText:''};window.dispatchEvent(new CustomEvent('horosa:refresh-module-snapshot',{detail:window.__progSnapshot}));true`)));
  await Promise.all([ref,local].map(p=>p.waitFor(`!!window.__progSnapshot?.snapshotText`,{timeout:180000})));
  const [rs,ls,stored]=await Promise.all([ref.evaluate(`window.__progSnapshot.snapshotText`),local.evaluate(`window.__progSnapshot.snapshotText`),local.evaluate(`JSON.parse(localStorage.getItem('horosa.ai.snapshot.module.v1.prog')||'{}')`)]);
  item.snapshot={equal:!!ls&&rs===ls,storedEqual:!!stored.content&&!stored.invalidated&&rs.trim()===stored.content,reference:rs,local:ls,stored:stored.content||''};
  if(!item.snapshot.equal||!item.snapshot.storedEqual)failures.push({variant,error:'snapshot',refLength:rs.length,localLength:ls.length,storedLength:(stored.content||'').length});
  report.push(item);console.log(JSON.stringify({variant,diff:diff.count,snapshot:item.snapshot.equal,stored:item.snapshot.storedEqual}));
 }
}finally{await writeFile(`${out}/report.json`,JSON.stringify({report,failures},null,2));await Promise.all([ref.close(),local.close()]);}
if(failures.length){console.log(JSON.stringify({failures}));process.exitCode=1;}
