// Exercise the three month lengths and method tabs against the installed 3.13 page.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {exactDifferences} from './lib/reference-client.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const out=process.env.HOROSA_DECLINATION_OUT||'.artifacts/direction-declination-v313';
const web=process.env.HOROSA_DECLINATION_WEB||'http://127.0.0.1:5224',refWeb=process.env.HOROSA_REFERENCE_WEB||'http://127.0.0.1:8003';
const profile={id:'declination-v313',name:'赤纬推运对照',gender:'male',date:'1990-05-18',time:'10:00:00',zone:'+08:00',latitude:30.25,longitude:120.16666666666667,createdAt:1,updatedAt:1};
const ref=await new BrowserSession().open({width:1440,height:1000}),local=await new BrowserSession().open({width:1440,height:1000});
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const rp=`document.querySelector('[id$="-panel-jaynesprog"]')`,lp=`document.querySelector('[aria-label="赤纬推运面板"]')`;
const instance=`(()=>{const e=${rp}?.querySelector('.ant-spin-nested-loading');const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const s=f.stateNode;if(s?.shownResult&&s.changeMethodTab&&s.load)return s}return null})()`;
const trace=`(()=>{const f=window.fetch.bind(window);window.__declRequests=[];window.fetch=async(...a)=>{let b;try{b=JSON.parse(a[1]?.body||'null')}catch{};const e=String(a[0]).includes('/astroextra/jaynesprog')||b?.method==='jaynesprog'?{body:b,done:false}:null;if(e)window.__declRequests.push(e);const r=await f(...a);if(e){e.status=r.status;try{e.response=await r.clone().json()}catch{};e.done=true}return r}})()`;
const fixed=`(()=>{const R=Date,now=1793404800000;function D(...a){if(!new.target)return new R(now).toString();return a.length?new R(...a):new R(now)}D.prototype=R.prototype;Object.setPrototypeOf(D,R);D.now=()=>now;window.Date=D})();`;
const variants=[['synodic','朔望月每年（标准·默认）'],['sidereal','恒星月每年'],['engine','引擎历史值（≈无推进）']];
const methods=[['secondary','二次推运'],['tertiary','三次推运'],['minor','小推运']];
const tables=root=>`[...${root}.querySelectorAll('table')].filter(e=>e.getClientRects().length).map(t=>[...t.querySelectorAll('tr')].map(r=>[...r.children].map(c=>c.textContent.trim())))`;
const navigate=async (page,url)=>{
 const result=await page.send('Page.navigate',{url},120000);
 if(result.errorText)throw Error(result.errorText);
 await page.waitFor(`document.readyState !== 'loading' && !!document.body && document.body.innerText.trim().length > 40`,{timeout:120000,label:url});
};
const report=[],dateCases=[],failures=[];let layout={};await mkdir(out,{recursive:true});
try{
 const build=await(await fetch(`${refWeb}/build-info.json`)).json();if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference version');
 await Promise.all([ref,local].map(p=>p.send('Page.addScriptToEvaluateOnNewDocument',{source:fixed+trace})));
 await local.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)})}`});
 console.log('navigate reference');
 await navigate(ref,`${refWeb}/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899`);await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:120000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-05-18 10:00:00',ad:1,zone:'+08:00',lat:'30n15',lon:'120e10',gpsLat:30.25,gpsLon:120.16666666666667,gender:1,hsys:1,zodiacal:0}});true`);await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-05-18 10:00:00'`,{timeout:120000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);await ref.waitFor(`!!document.querySelector('[data-node-key="jaynesprog"] [role=tab]')`);await ref.evaluate(`document.querySelector('[data-node-key="jaynesprog"] [role=tab]').click();true`);
 console.log('navigate local');
 await navigate(local,`${web}/#chart/direction`);await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});await local.evaluate(`([...document.querySelectorAll('.sidebar-tab-item')].find(e=>e.textContent.trim()==='赤纬推运')).click();true`);
 await Promise.all([ref.waitFor(`!!${instance}?.shownResult()?.methods?.length&&!${instance}.state.loading`,{timeout:180000}),local.waitFor(`!!${lp}?.querySelector('tbody tr')`,{timeout:180000})]);
 await Promise.all([ref.screenshot(`${out}/reference.png`),local.screenshot(`${out}/local.png`)]);
 const measure=(root,isRef)=>`(()=>{const p=${root},info=e=>{if(!e)return null;const b=e.getBoundingClientRect(),s=getComputedStyle(e);return{box:{x:b.x,y:b.y,w:b.width,h:b.height},style:{font:s.fontSize,line:s.lineHeight,weight:s.fontWeight,color:s.color,background:s.backgroundColor,border:s.borderTopColor,radius:s.borderRadius,padding:s.padding,margin:s.margin,overflow:s.overflowY},text:e.textContent.trim().slice(0,100)}};const graph=${isRef?`p.querySelector('.ant-col-17 svg')`:`p.querySelector('.declination-ladder svg')`},tables=[...p.querySelectorAll('table')].filter(e=>e.getClientRects().length),s=getComputedStyle(document.documentElement),variables=Object.fromEntries(['border','surface-solid','text','text-soft','text-secondary','muted','decl-oob','ziwei-period-month','ziwei-period-hour'].map(k=>[k,s.getPropertyValue('--horosa-'+k).trim()]));return{variables,panel:info(p),toolbar:info(${isRef?`[...p.querySelectorAll('span')].find(e=>e.textContent.trim()==='赤纬推运（平行 / 反平行）')?.parentElement`:`p.querySelector('label')?.parentElement`}),nav:info(${isRef?`p.querySelector('.ant-tabs-nav')`:`[...p.querySelectorAll('button')].find(e=>e.textContent.trim()==='二次推运')?.parentElement`}),graph:info(graph?.parentElement),svg:info(graph),right:info(${isRef?`p.querySelector('.ant-col-7')`:`tables[0]?.parentElement?.parentElement?.parentElement`}),tables:tables.map(t=>({table:info(t),card:info(t.parentElement?.parentElement),head:info(t.querySelector('thead tr')),rows:[...t.querySelectorAll('tbody tr')].map(info)}))}})()`;
 layout={reference:await ref.evaluate(measure(rp,true)),local:await local.evaluate(measure(lp,false))};
 const details=(root,isRef)=>`(()=>{const p=${root},b=e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return{tag:e.tagName,text:e.textContent.trim().slice(0,60),box:{x:r.x,y:r.y,w:r.width,h:r.height},font:s.fontSize,line:s.lineHeight,minHeight:s.minHeight,minWidth:s.minWidth,padding:s.padding,margin:s.margin,whiteSpace:s.whiteSpace,tableLayout:s.tableLayout,letterSpacing:s.letterSpacing,color:s.color,background:s.backgroundColor,stroke:s.stroke,strokeWidth:s.strokeWidth,paintOrder:s.paintOrder,weight:s.fontWeight}};const toolbar=${isRef?`[...p.querySelectorAll('span')].find(e=>e.textContent.trim()==='赤纬推运（平行 / 反平行）').parentElement`:`p.querySelector('.declination-toolbar')`},graph=${isRef?`p.querySelector('.ant-col-17 svg')`:`p.querySelector('.declination-ladder svg')`};return{toolbar:[...toolbar.children].map(b),controls:[...toolbar.querySelectorAll('input,select,button,.ant-select')].map(b),graphText:[...graph.querySelectorAll('text')].slice(0,8).map(b),firstTable:b(p.querySelector('table')),firstHeads:[...p.querySelectorAll('table:first-of-type th')].map(b),firstCell:b(p.querySelector('table tbody td'))}})()`;
 layout.reference.details=await ref.evaluate(details(rp,true));layout.local.details=await local.evaluate(details(lp,false));
 for(const [variant,label] of process.env.HOROSA_DECLINATION_LAYOUT_ONLY ? [] : variants){
  const start=await local.evaluate(`window.__declRequests.length`);
  await ref.evaluate(`(()=>{${rp}.querySelector('.ant-select-selector').dispatchEvent(new MouseEvent('mousedown',{bubbles:true}));return true})()`);
  await ref.waitFor(`!![...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(e=>e.offsetWidth&&e.innerText.trim()===${JSON.stringify(label)})`);
  await ref.evaluate(`([...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(e=>e.offsetWidth&&e.innerText.trim()===${JSON.stringify(label)})).click();true`);
  await local.evaluate(`(()=>{const e=${lp}.querySelector('select');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,${JSON.stringify(variant)});e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
  await ref.waitFor(`${instance}.state.minorVariant===${JSON.stringify(variant)}&&!${instance}.state.loading&&!!${instance}.shownResult()?.methods?.length`,{timeout:180000});
  if(variant!=='synodic')await local.waitFor(`window.__declRequests.slice(${start}).some(r=>r.body?.params?.minorVariant===${JSON.stringify(variant)}&&r.done&&r.status===200)`,{timeout:180000});
  await pause(300);
  const [a,b]=await Promise.all([ref.evaluate(`${instance}.shownResult()`),local.evaluate(`window.__declRequests.findLast(r=>r.body?.params?.minorVariant===${JSON.stringify(variant)}&&r.done&&r.status===200)?.response?.Result`)]);
  const diff=exactDifferences(a,b);const item={variant,diff,methods:[]};if(diff.count)failures.push({variant,error:'backend',diff});
  for(const [method,tab] of methods){
   await Promise.all([ref.evaluate(`([...${rp}.querySelectorAll('[role="tab"]')].find(e=>e.textContent.trim()===${JSON.stringify(tab)})).click();true`),local.evaluate(`([...${lp}.querySelectorAll('button')].find(e=>e.textContent.trim()===${JSON.stringify(tab)})).click();true`)]);await pause(150);
   const methodTables={method,reference:await ref.evaluate(tables(rp)),local:await local.evaluate(tables(lp))};
   if(methodTables.reference.length!==2 || JSON.stringify(methodTables.reference)!==JSON.stringify(methodTables.local)) failures.push({variant,method,error:'visible tables'});
   item.methods.push(methodTables);
  }
  await Promise.all([ref,local].map(p=>p.evaluate(`window.__declSnapshot={module:'jaynesprog',snapshotText:''};window.dispatchEvent(new CustomEvent('horosa:refresh-module-snapshot',{detail:window.__declSnapshot}));true`)));
  await Promise.all([ref,local].map(p=>p.waitFor(`!!window.__declSnapshot?.snapshotText`,{timeout:180000})));
  const [rs,ls,stored]=await Promise.all([ref.evaluate(`window.__declSnapshot.snapshotText`),local.evaluate(`window.__declSnapshot.snapshotText`),local.evaluate(`JSON.parse(localStorage.getItem('horosa.ai.snapshot.module.v1.jaynesprog')||'{}').content||''`)]);
  item.snapshot={equal:rs===ls,storedEqual:rs.trim()===stored,reference:rs,local:ls,stored};
  if(!item.snapshot.equal||!item.snapshot.storedEqual)failures.push({variant,error:'snapshot',refLength:rs.length,localLength:ls.length,storedLength:stored.length});
  report.push(item);console.log(JSON.stringify({variant,diff:diff.count,snapshot:item.snapshot.equal,stored:item.snapshot.storedEqual}));
 }
 for(const [date,time] of process.env.HOROSA_DECLINATION_LAYOUT_ONLY ? [] : [['2030-06-15','06:47:19'],['2000-02-29','23:59:59'],['1980-01-01','00:00:01']]){
  const setInputs=root=>`(()=>{for(const [kind,value] of [['date',${JSON.stringify(date)}],['time',${JSON.stringify(time)}]]){const e=${root}.querySelector('input[type="'+kind+'"]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,value);e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));}return true})()`;
  const starts=await Promise.all([ref,local].map(p=>p.evaluate(`window.__declRequests.length`)));
  await Promise.all([ref.evaluate(setInputs(rp)),local.evaluate(setInputs(lp))]);
  const localRequest=`window.__declRequests.slice(${starts[1]}).findLast(r=>r.body?.params?.targetDate===${JSON.stringify(date)}&&r.body?.params?.targetTime===${JSON.stringify(time)}&&r.done&&r.status===200)`;
  await Promise.all([
   ref.waitFor(`${instance}.state.requestKey.includes(${JSON.stringify(`jaynesprog|${date}|${time}|engine`)})&&!${instance}.state.loading&&!!${instance}.shownResult()?.methods?.length`,{timeout:180000}),
   local.waitFor(`!!${localRequest}&&${lp}.getAttribute('aria-busy')==='false'`,{timeout:180000}),
  ]);
  const [a,b]=await Promise.all([ref.evaluate(`${instance}.shownResult()`),local.evaluate(`${localRequest}.response.Result`)]),diff=exactDifferences(a,b),item={date,time,diff,methods:[]};
  if(diff.count)failures.push({date,time,error:'backend',diff});
  for(const [method,tab] of methods){
   await Promise.all([ref.evaluate(`([...${rp}.querySelectorAll('[role="tab"]')].find(e=>e.textContent.trim()===${JSON.stringify(tab)})).click();true`),local.evaluate(`([...${lp}.querySelectorAll('[role="tab"]')].find(e=>e.textContent.trim()===${JSON.stringify(tab)})).click();true`)]);await pause(150);
   const entry={method,reference:await ref.evaluate(tables(rp)),local:await local.evaluate(tables(lp))};
   if(entry.reference.length!==2||JSON.stringify(entry.reference)!==JSON.stringify(entry.local))failures.push({date,time,method,error:'visible tables'});item.methods.push(entry);
  }
  await Promise.all([ref,local].map(p=>p.evaluate(`window.__declSnapshot={module:'jaynesprog',snapshotText:''};window.dispatchEvent(new CustomEvent('horosa:refresh-module-snapshot',{detail:window.__declSnapshot}));true`)));
  await Promise.all([ref,local].map(p=>p.waitFor(`!!window.__declSnapshot?.snapshotText`,{timeout:180000})));
  const [rs,ls]=await Promise.all([ref.evaluate(`window.__declSnapshot.snapshotText`),local.evaluate(`window.__declSnapshot.snapshotText`)]);item.snapshotEqual=rs===ls;if(!item.snapshotEqual)failures.push({date,time,error:'snapshot'});
  dateCases.push(item);console.log(JSON.stringify({date,time,diff:diff.count,snapshot:item.snapshotEqual}));
 }
 if(!process.env.HOROSA_DECLINATION_LAYOUT_ONLY){
  const starts=await Promise.all([ref,local].map(p=>p.evaluate(`window.__declRequests.length`)));
  const sequence=await ref.evaluate(`${instance}._loadSeq`);
  await Promise.all([ref.evaluate(`([...${rp}.querySelectorAll('button')].find(e=>e.textContent.trim()==='计算推运')).click();true`),local.evaluate(`([...${lp}.querySelectorAll('button')].find(e=>e.textContent.trim()==='计算推运')).click();true`)]);
  // The reference request helper can satisfy an identical reload from cache.
  await Promise.all([ref.waitFor(`${instance}._loadSeq>${sequence}&&!${instance}.state.loading`,{timeout:180000}),local.waitFor(`window.__declRequests.slice(${starts[1]}).some(r=>r.done&&r.status===200)&&${lp}.getAttribute('aria-busy')==='false'`,{timeout:180000})]);
  console.log('manual recalculation requested on both pages');
 }
}finally{await writeFile(`${out}/report.json`,JSON.stringify({report,dateCases,layout,failures},null,2));await Promise.all([ref.close(),local.close()]);}
if(failures.length){console.log(JSON.stringify({failures}));process.exitCode=1;}
