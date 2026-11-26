// Exercise all built-in ayanamsas and custom epochs through the natal editor.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {chooseXQSelect,listXQSelectOptions} from './lib/xq-select.mjs';
import {exactDifferences} from './lib/reference-client.mjs';
import {mkdir,readFile,writeFile} from 'node:fs/promises';

const out=process.env.HOROSA_SIDEREAL_OPTIONS_OUT||'G:/CodexTemp/horosa-progressions-verify/sidereal-all-options-ui-v313';
const web=process.env.HOROSA_PROGRESSION_WEB||'http://127.0.0.1:5245';
const refWeb=process.env.HOROSA_REFERENCE_WEB||'http://127.0.0.1:8003';
const profile={id:'sidereal-options-v313',name:'岁差对照',gender:'male',date:'1990-05-18',time:'10:00:00',zone:'+08:00',latitude:30.25,longitude:120.16666666666667,createdAt:1,updatedAt:1};
const source=await readFile('web/src/renderers/astroSettings/astroOriginalSettingsOptions.ts','utf8');
const block=source.match(/ASTRO_SIDEREAL_AYANAMSA_KEYS\s*=\s*\[([\s\S]*?)\]\s*as const/)?.[1];
if(!block)throw Error('Ayanamsa option list not found');
const keys=[...block.matchAll(/'([^']+)'/g)].map(m=>m[1]);
if(keys.length!==47||new Set(keys).size!==47)throw Error('Unexpected built-in ayanamsa roster');
const allCases=[...keys.map(siderealAyanamsa=>({siderealAyanamsa})),
 {siderealAyanamsa:'user',userAyanT0:2451545,userAyanDeg:23.85},
 {siderealAyanamsa:'user',userAyanT0:2433282.5,userAyanDeg:22.5}];
const cases=process.env.HOROSA_SIDEREAL_CUSTOM_ONLY==='1'?allCases.slice(-2):allCases;
const methods=[['secondary','二次推运'],['tertiary','三次推运'],['minor','小推运']];
const ref=await new BrowserSession().open(),local=await new BrowserSession().open();
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const rp=`document.querySelector('[id$="-panel-vedicprog"]')`,lp=`document.querySelector('[aria-label="恒星推运面板"]')`;
const instance=`(()=>{const e=${rp}?.querySelector('.ant-spin-nested-loading');const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const s=f.stateNode;if(s?.shownResult&&s.changeMethodTab&&s.load)return s}return null})()`;
const refWheel=`(()=>{const e=[...${rp}?.querySelectorAll('.ant-col-17 svg')||[]].find(x=>x.getClientRects().length);const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const v=f.stateNode?.props?.value;if(v?.natualChart&&v?.dirChart){const sun=c=>(c.chart||c.result?.chart)?.objects?.find(o=>o.id==='Sun')?.lon;return{natal:sun(v.natualChart),progressed:sun(v.dirChart)}}}return null})()`;
const fixed=`(()=>{const R=Date,now=1793404800000;function D(...a){if(!new.target)return new R(now).toString();return a.length?new R(...a):new R(now)}D.prototype=R.prototype;Object.setPrototypeOf(D,R);D.now=()=>now;window.Date=D})();`;
const trace=`(()=>{const f=window.fetch.bind(window);window.__progRequests=[];window.fetch=async(...a)=>{let b;try{b=JSON.parse(a[1]?.body||'null')}catch{};const e=String(a[0]).includes('/astroextra/progressions')||b?.method==='progressions'?{body:b,done:false}:null;if(e)window.__progRequests.push(e);const r=await f(...a);if(e){e.status=r.status;try{e.response=await r.clone().json()}catch{}e.done=true}return r}})()`;
const set=`(e,v)=>{const p=e instanceof HTMLSelectElement?HTMLSelectElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(p,'value').set.call(e,String(v));e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))}`;
const tables=root=>`[...${root}.querySelectorAll('table')].filter(e=>e.getClientRects().length).map(t=>[...t.querySelectorAll('tr')].map(r=>[...r.children].map(c=>c.textContent.trim())))`;
const report=[],failures=[];await mkdir(out,{recursive:true});
try{
 const build=await(await fetch(`${refWeb}/build-info.json`)).json();if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference version');
 await Promise.all([ref,local].map(p=>p.send('Page.addScriptToEvaluateOnNewDocument',{source:fixed+trace})));
 await local.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)})}`});
 await ref.navigate(`${refWeb}/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899`);await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:120000});
 await local.navigate(`${web}/#chart/direction`);await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});
 for(const [index,choice] of cases.entries()){
  const refCount=await ref.evaluate(`window.__progRequests.length`),locCount=await local.evaluate(`window.__progRequests.length`);
  await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-05-18 10:00:00',ad:1,zone:'+08:00',lat:'30n15',lon:'120e10',gpsLat:30.25,gpsLon:120.16666666666667,gender:1,hsys:1,zodiacal:1,...${JSON.stringify(choice)}}});true`);
  await ref.waitFor(`(${props})?.astro?.chartObj?.params?.siderealAyanamsa===${JSON.stringify(choice.siderealAyanamsa)}${choice.siderealAyanamsa==='user'?`&&Number((${props}).astro.chartObj.params.userAyanT0)===${choice.userAyanT0}&&Number((${props}).astro.chartObj.params.userAyanDeg)===${choice.userAyanDeg}`:''}`,{timeout:120000});
  if(index===0){await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);await ref.waitFor(`!!document.querySelector('[data-node-key="vedicprog"] [role=tab]')`);await ref.evaluate(`document.querySelector('[data-node-key="vedicprog"] [role=tab]').click();true`);}
  await local.evaluate(`document.querySelector('[aria-label="星运工具（桌面）"]').click();true`);
  await local.waitFor(`!![...document.querySelectorAll('button')].find(e=>e.textContent.trim()==='设定本命基准'&&!e.disabled)`,{timeout:120000});
  await local.evaluate(`([...document.querySelectorAll('button')].find(e=>e.textContent.trim()==='设定本命基准')).click();true`);
  await local.waitFor(`!!document.querySelector('[aria-label="星运黄道模式"]')`);
  await chooseXQSelect(local,'星运黄道模式','1');
  await local.waitFor(`!!document.querySelector('[aria-label="星运岁差制"]')`);
  const options=await listXQSelectOptions(local,'星运岁差制');
  if(options.length!==48||new Set(options).size!==48||!options.includes(choice.siderealAyanamsa))failures.push({choice,error:'ayanamsa menu',options});
  await chooseXQSelect(local,'星运岁差制',choice.siderealAyanamsa,{alreadyOpen:true});
  if(choice.siderealAyanamsa==='user'){
   await local.waitFor(`!!document.querySelector('[aria-label="星运自定义岁差参考历元JD"]')`);
   await local.evaluate(`(()=>{const s=${set};s(document.querySelector('[aria-label="星运自定义岁差参考历元JD"]'),${choice.userAyanT0});s(document.querySelector('[aria-label="星运自定义岁差基准角度"]'),${choice.userAyanDeg});return true})()`);
  }
  await local.evaluate(`document.querySelector('.pd-modal-dialog .modal-footer button').click();true`);
  await local.waitFor(`!document.querySelector('.pd-modal-dialog.small')`,{timeout:120000});
  if(index===0)await local.evaluate(`([...document.querySelectorAll('.sidebar-tab-item')].find(e=>e.textContent.trim()==='恒星推运')).click();true`);
  await local.waitFor(`window.__progRequests.slice(${locCount}).some(r=>r.done&&r.status===200&&r.body?.params?.siderealAyanamsa===${JSON.stringify(choice.siderealAyanamsa)}${choice.siderealAyanamsa==='user'?`&&Number(r.body.params.userAyanT0)===${choice.userAyanT0}&&Number(r.body.params.userAyanDeg)===${choice.userAyanDeg}`:''})&&!!${lp}?.querySelector('tbody tr')`,{timeout:180000});
  let referenceCache=null;
  if(index>0&&choice.siderealAyanamsa==='user'&&cases[index-1].siderealAyanamsa==='user'){
   // Installed 3.13's chartRequestKey omits both custom values.  Record the
   // stale automatic result, then explicitly reload its component to obtain an
   // independent fresh comparison; do not count this as automatic UI parity.
   await pause(1200);
   const before=await ref.evaluate(`({requestCount:window.__progRequests.length,sun:${instance}.shownResult()?.methods?.[0]?.positions?.find(p=>p.id==='Sun')?.lon,key:${instance}.state.requestKey})`);
   const fresh=await local.evaluate(`window.__progRequests.findLast(r=>r.done&&r.status===200&&r.body?.params?.siderealAyanamsa==='user')?.response?.Result?.methods?.[0]?.positions?.find(p=>p.id==='Sun')?.lon`);
   if(before.requestCount===refCount){
    if(!Number.isFinite(before.sun)||!Number.isFinite(fresh)||Math.abs(before.sun-fresh)<1e-5)throw Error('Unable to establish stale reference custom result');
    referenceCache={before,localFreshSun:fresh,reloadedMethods:[]};
    await ref.evaluate(`${instance}.load();true`);
   }
  }
  await ref.waitFor(`window.__progRequests.slice(${refCount}).some(r=>r.done&&r.status===200)&&!!${instance}?.shownResult()?.methods?.length&&!${instance}.state.loading&&${instance}.state.requestKey.includes(${JSON.stringify('|'+choice.siderealAyanamsa+'|')})`,{timeout:180000});
  const [a,b]=await Promise.all([ref.evaluate(`${instance}.shownResult()`),local.evaluate(`window.__progRequests.findLast(r=>r.done&&r.status===200&&r.body?.params?.siderealAyanamsa===${JSON.stringify(choice.siderealAyanamsa)})?.response?.Result`)]);
  const item={choice,options:options.length,diff:exactDifferences(a,b),methods:[],referenceCache};if(item.diff.count)failures.push({choice,error:'backend',diff:item.diff});
  for(const [method,tab] of methods){
   await Promise.all([ref.evaluate(`([...${rp}.querySelectorAll('[role="tab"]')].find(e=>e.textContent.trim()===${JSON.stringify(tab)})).click();true`),local.evaluate(`([...${lp}.querySelectorAll('[role="tab"]')].find(e=>e.textContent.trim()===${JSON.stringify(tab)})).click();true`)]);
   const expected=a.methods.find(m=>m.method===method)?.positions.find(p=>p.id==='Sun')?.lon;
   await local.waitFor(`(()=>{const e=${lp}?.querySelector('[data-chart="推运"][data-body="Sun"]');return e&&Math.abs(Number(e.getAttribute('data-longitude'))-${expected})<0.00001})()`,{timeout:180000});
   if(referenceCache){
    await ref.waitFor(`!!${refWheel}`,{timeout:180000});
    const wheel=await ref.evaluate(refWheel);
    if(Math.abs(wheel.progressed-expected)>=0.00001){
     const reloaded=await ref.evaluate(`(()=>{const e=[...${rp}.querySelectorAll('.ant-col-17 svg')].find(x=>x.getClientRects().length),k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const s=f.stateNode;if(s?.renderChart&&s?.buildKey&&s?.load){s.load();return true}}return false})()`);
     if(!reloaded)throw Error('Cannot refresh stale reference wheel');
     referenceCache.reloadedMethods.push(method);
    }
   }
   await ref.waitFor(`!!${refWheel}&&Number.isFinite(${refWheel}.progressed)&&Math.abs(${refWheel}.progressed-${expected})<0.00001`,{timeout:180000});
   const [rt,lt,rw,lw]=await Promise.all([ref.evaluate(tables(rp)),local.evaluate(tables(lp)),ref.evaluate(refWheel),local.evaluate(`(()=>{const s=${lp}.querySelector('[aria-label^="推运双盘"]');const n=k=>Number(s.querySelector('[data-chart="'+k+'"][data-body="Sun"]')?.getAttribute('data-longitude'));return{natal:n('本命'),progressed:n('推运')}})()`)]);
   const entry={method,tablesEqual:rt.length===2&&JSON.stringify(rt)===JSON.stringify(lt),referenceWheel:rw,localWheel:lw};
   if(!entry.tablesEqual||Math.abs(rw.natal-lw.natal)>0.000001||Math.abs(rw.progressed-lw.progressed)>0.000001)failures.push({choice,method,error:'tables or wheel',entry});
   item.methods.push(entry);
  }
  await Promise.all([ref,local].map(p=>p.evaluate(`window.__snap={module:'vedicprog',snapshotText:''};window.dispatchEvent(new CustomEvent('horosa:refresh-module-snapshot',{detail:window.__snap}));true`)));
  await Promise.all([ref,local].map(p=>p.waitFor(`!!window.__snap?.snapshotText`,{timeout:180000})));
  const [rs,ls]=await Promise.all([ref.evaluate(`window.__snap.snapshotText`),local.evaluate(`window.__snap.snapshotText`)]);
  item.snapshot={equal:rs===ls,referenceLength:rs.length,localLength:ls.length};if(!item.snapshot.equal)failures.push({choice,error:'snapshot',reference:rs,local:ls});
  report.push(item);await writeFile(`${out}/report.json`,JSON.stringify({report,failures},null,2));
  console.log(JSON.stringify({choice,diff:item.diff.count,methods:item.methods.length,snapshot:item.snapshot.equal}));
  if(failures.length)throw Error(`Ayanamsa mismatch: ${choice.siderealAyanamsa}`);
 }
}finally{await writeFile(`${out}/report.json`,JSON.stringify({report,failures},null,2));await Promise.all([ref.close(),local.close()]);}
if(failures.length)process.exitCode=1;
