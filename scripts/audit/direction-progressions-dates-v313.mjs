// Compare date/time edits, including before birth, against 3.13 on desktop or mobile.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {exactDifferences} from './lib/reference-client.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const mode=process.env.HOROSA_PROGRESSION_MODE||'tropical',mobile=process.env.HOROSA_PROGRESSION_VIEW==='mobile';
if(!['tropical','sidereal'].includes(mode))throw Error('Unknown progression mode');
const sidereal=mode==='sidereal',module=sidereal?'vedicprog':'prog',refKey=sidereal?'vedicprog':'progressions';
const title=sidereal?'恒星推运':'推运',localLabel=sidereal?'恒星推运面板':'次限推运面板';
const out=process.env.HOROSA_PROGRESSION_DATES_OUT||`.artifacts/direction-progressions-v313/dates-${mode}-${mobile?'mobile':'desktop'}`;
const web=process.env.HOROSA_PROGRESSION_WEB||'http://127.0.0.1:5249',refWeb=process.env.HOROSA_REFERENCE_WEB||'http://127.0.0.1:8003';
const profile={id:'progression-dates-v313',name:'推运日期对照',gender:'male',date:'1990-05-18',time:'10:00:00',zone:'+08:00',latitude:30.25,longitude:120.16666666666667,createdAt:1,updatedAt:1};
const cases=[['1980-01-01','00:00:01'],['1990-05-18','10:00:00'],['2000-02-29','23:59:59'],['2030-06-15','06:47:19']];
const methods=[['secondary','二次推运'],['tertiary','三次推运'],['minor','小推运']];
const ref=await new BrowserSession().open(),local=await new BrowserSession().open();
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const rp=`document.querySelector('[id$="-panel-${refKey}"]')`;
const desktopLp=`document.querySelector('[aria-label="${localLabel}"]')`;
const lp=mobile?(sidereal?`document.querySelector('[aria-label="恒星制推运盘"]')`:`document.querySelector('.direction-mobile-progression')`):desktopLp;
const instance=`(()=>{const e=${rp}?.querySelector('.ant-spin-nested-loading');const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const s=f.stateNode;if(s?.shownResult&&s.changeMethodTab&&s.load)return s}return null})()`;
const fixed=`(()=>{const R=Date,now=1793404800000;function D(...a){if(!new.target)return new R(now).toString();return a.length?new R(...a):new R(now)}D.prototype=R.prototype;Object.setPrototypeOf(D,R);D.now=()=>now;window.Date=D})();`;
const trace=`(()=>{const f=window.fetch.bind(window);window.__progRequests=[];window.fetch=async(...a)=>{let b;try{b=JSON.parse(a[1]?.body||'null')}catch{};const e=String(a[0]).includes('/astroextra/progressions')||b?.method==='progressions'?{body:b,done:false}:null;if(e)window.__progRequests.push(e);const r=await f(...a);if(e){e.status=r.status;try{e.response=await r.clone().json()}catch{}e.done=true}return r}})()`;
const set=`(e,v)=>{if(!e)throw Error('input missing');const p=e instanceof HTMLSelectElement?HTMLSelectElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(p,'value').set.call(e,String(v));e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))}`;
const tables=root=>`[...${root}.querySelectorAll('table')].filter(e=>e.getClientRects().length).map(t=>[...t.querySelectorAll('tr')].map(r=>[...r.children].map(c=>c.textContent.trim())))`;
const report=[],failures=[];await mkdir(out,{recursive:true});
try{
 const build=await(await fetch(`${refWeb}/build-info.json`)).json();if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference version');
 await Promise.all([ref,local].map(p=>p.send('Page.addScriptToEvaluateOnNewDocument',{source:fixed+trace})));
 await local.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)})}`});
 await ref.navigate(`${refWeb}/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899`);await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:120000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-05-18 10:00:00',ad:1,zone:'+08:00',lat:'30n15',lon:'120e10',gpsLat:30.25,gpsLon:120.16666666666667,gender:1,hsys:1,zodiacal:0}});true`);
 await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-05-18 10:00:00'`,{timeout:120000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);await ref.waitFor(`!!document.querySelector('[data-node-key="${refKey}"] [role=tab]')`);await ref.evaluate(`document.querySelector('[data-node-key="${refKey}"] [role=tab]').click();true`);
 await local.navigate(`${web}/#chart/direction`);await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});await local.evaluate(`([...document.querySelectorAll('.sidebar-tab-item')].find(e=>e.textContent.trim()===${JSON.stringify(title)})).click();true`);
 await Promise.all([ref.waitFor(`!!${instance}?.shownResult()?.methods?.length&&!${instance}.state.loading`,{timeout:180000}),local.waitFor(`!!${desktopLp}?.querySelector('tbody tr')`,{timeout:180000})]);
 if(mobile){
  await local.resize(390,844);await local.waitFor(`!!${lp}?.querySelector('[data-chart="推运"][data-body="Sun"]')`,{timeout:180000});
  if(!sidereal)await local.evaluate(`(${set})(${lp}.querySelector('[aria-label="推运目标定位方式"]'),'date');true`);
  await local.waitFor(`!!${lp}?.querySelector('input[type="time"]')`);
  const step=await local.evaluate(`${lp}.querySelector('input[type="time"]').getAttribute('step')`);
  if(step!=='1')failures.push({error:'mobile time input does not allow second precision',step});
 }
 for(const [date,time] of cases){
  const before=await local.evaluate(`window.__progRequests.length`);
  await Promise.all([ref,local].map((page,i)=>page.evaluate(`(()=>{const p=${i===0?rp:lp},s=${set};s(p.querySelector('input[type="date"]'),${JSON.stringify(date)});s(p.querySelector('input[type="time"]'),${JSON.stringify(time)});return true})()`)));
  await Promise.all([
   ref.waitFor(`!!${instance}?.shownResult()?.methods?.length&&!${instance}.state.loading&&${instance}.state.requestKey.includes(${JSON.stringify('|'+date+'|'+time+'|')})`,{timeout:180000}),
   local.waitFor(`window.__progRequests.slice(${before}).some(r=>r.done&&r.status===200&&r.body?.params?.targetDate===${JSON.stringify(date)}&&r.body?.params?.targetTime===${JSON.stringify(time)})`,{timeout:180000}),
  ]);
  const [a,b]=await Promise.all([ref.evaluate(`${instance}.shownResult()`),local.evaluate(`window.__progRequests.slice(${before}).findLast(r=>r.done&&r.status===200&&r.body?.params?.targetDate===${JSON.stringify(date)}&&r.body?.params?.targetTime===${JSON.stringify(time)})?.response?.Result`)]);
  const item={date,time,ageDays:a.ageDays,diff:exactDifferences(a,b),methods:[]};if(item.diff.count)failures.push({date,time,error:'backend',diff:item.diff});
  for(const [method,tab] of methods){
   await ref.evaluate(`([...${rp}.querySelectorAll('[role="tab"]')].find(e=>e.textContent.trim()===${JSON.stringify(tab)})).click();true`);
   if(mobile&&!sidereal)await local.evaluate(`(${set})(${lp}.querySelector('[aria-label="推运方法"]'),${JSON.stringify(method)});true`);
   else await local.evaluate(`([...${lp}.querySelectorAll('[role="tab"]')].find(e=>e.textContent.includes(${JSON.stringify(tab)}))).click();true`);
   const expected=a.methods.find(m=>m.method===method)?.positions.find(p=>p.id==='Sun')?.lon;
   await local.waitFor(`(()=>{const e=${lp}?.querySelector('[data-chart="推运"][data-body="Sun"]');return e&&Math.abs(Number(e.getAttribute('data-longitude'))-${expected})<0.00001})()`,{timeout:180000});
   await pause(100);
   const entry={method,sun:expected};
   if(!mobile){const [x,y]=await Promise.all([ref.evaluate(tables(rp)),local.evaluate(tables(lp))]);entry.tablesEqual=x.length===2&&JSON.stringify(x)===JSON.stringify(y);if(!entry.tablesEqual)failures.push({date,time,method,error:'visible tables'});}
   item.methods.push(entry);
  }
  await Promise.all([ref,local].map(p=>p.evaluate(`window.__snap={module:${JSON.stringify(module)},snapshotText:''};window.dispatchEvent(new CustomEvent('horosa:refresh-module-snapshot',{detail:window.__snap}));true`)));
  await Promise.all([ref,local].map(p=>p.waitFor(`!!window.__snap?.snapshotText`,{timeout:180000})));
  const [rs,ls]=await Promise.all([ref.evaluate(`window.__snap.snapshotText`),local.evaluate(`window.__snap.snapshotText`)]);
  item.snapshot={equal:rs===ls,referenceLength:rs.length,localLength:ls.length};if(!item.snapshot.equal)failures.push({date,time,error:'snapshot',reference:rs,local:ls});
  report.push(item);console.log(JSON.stringify({mode,mobile,date,time,ageDays:item.ageDays,diff:item.diff.count,methods:item.methods.length,snapshot:item.snapshot.equal}));
 }
}finally{await writeFile(`${out}/report.json`,JSON.stringify({mode,mobile,report,failures},null,2));await Promise.all([ref.close(),local.close()]);}
if(failures.length)process.exitCode=1;
