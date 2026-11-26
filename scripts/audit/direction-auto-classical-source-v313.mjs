// Exercise an automatically created natal chart with stored classical settings
// in both the installed 3.13 UI and this production build, then follow the
// resulting chart through the actual distributions panel and response.
import {BrowserSession} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';

const web=process.env.HOROSA_CLASSICAL_WEB||'http://127.0.0.1:5251';
const refWeb=process.env.HOROSA_REFERENCE_WEB||'http://127.0.0.1:8003';
const native=process.env.HOROSA_NATIVE_API||'http://127.0.0.1:18935';
const out=process.env.HOROSA_CLASSICAL_OUT||'G:/CodexTemp/horosa-progressions-verify/auto-classical-source-v313';
const profile={id:'classical-auto-v313',name:'古典设置对照',gender:'male',date:'1990-05-18',time:'10:00:00',zone:'+08:00',latitude:30.25,longitude:120.16666666666667,createdAt:1,updatedAt:1};
const row=[['jupiter',6],['venus',6],['mercury',6],['mars',6],['saturn',6]];
const day=Array.from({length:12},()=>row.map(c=>[...c]));
const night=Array.from({length:12},()=>[...row].reverse().map(c=>[...c]));
const common={triplicity:'Ptolemaic',antisciaOrb:3,fixedStarOrb:5,fixedStarOrbMode:'byMagnitude'};
const cases=[
 {name:'defaults',globals:{},expected:{}},
 {name:'ptolemaic',globals:{...common,termsVariant:1},expected:{termsVariant:1,triplicity:'Ptolemaic',antisciaOrb:3,starOrb:5,starOrbMode:'byMagnitude'}},
 {name:'custom-day-night',globals:{...common,termsVariant:4},terms:{day,night},expected:{termsVariant:4,triplicity:'Ptolemaic',antisciaOrb:3,starOrb:5,starOrbMode:'byMagnitude',customTermsDay:day,customTermsNight:night}},
 {name:'custom-invalid-night',globals:{termsVariant:4},terms:{day,night:[['invalid']]},expected:{termsVariant:4,customTermsDay:day}},
 {name:'custom-invalid-day',globals:{termsVariant:4},terms:{day:[['invalid']],night},expected:{}},
].filter(c=>!process.env.HOROSA_CLASSICAL_ONLY||c.name===process.env.HOROSA_CLASSICAL_ONLY);
if(!cases.length&&process.env.HOROSA_CLASSICAL_ONLY!=='saved-chart')throw Error('Unknown case');
const keys=['termsVariant','triplicity','antisciaOrb','starOrb','starOrbMode','customTermsDay','customTermsNight'];
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const panel=`document.querySelector('[id$="-panel-distributions"]')`;
const instance=`(()=>{const e=${panel}?.querySelector('.horosa-balbillus-shell');const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const s=f.stateNode;if(s?.shownResult&&s.requestKeyOf&&s.settings)return s}return null})()`;
function diff(a,b){
 let count=0,max=0,examples=[];
 function walk(x,y,path){
  if(x===y)return;
  if(typeof x==='number'&&typeof y==='number'&&Number.isFinite(x)&&Number.isFinite(y)){const d=Math.abs(x-y);max=Math.max(max,d);if(d<=1e-8)return;}
  if(x&&y&&typeof x==='object'&&typeof y==='object'&&Array.isArray(x)===Array.isArray(y)){
   for(const k of new Set([...Object.keys(x),...Object.keys(y)]))walk(x[k],y[k],`${path}/${k}`);return;
  }
  count++;if(examples.length<8)examples.push({path,reference:x,local:y});
 }
 walk(a,b,'');return {count,max,examples};
}
// The reference response echoes the default Egyptian variant as 0 and the
// local distributions call sends 0 explicitly; omitted means the same default.
const pick=o=>Object.fromEntries(keys.filter(k=>o?.[k]!==undefined&&o[k]!==null&&!(k==='termsVariant'&&Number(o[k])===0)).map(k=>[k,o[k]]));
const trace=`(()=>{const f=window.fetch.bind(window);window.__classicalCalls=[];window.fetch=async(...a)=>{let body;try{body=JSON.parse(a[1]?.body||'null')}catch{};if(!body&&a[0] instanceof Request){try{body=JSON.parse(await a[0].clone().text())}catch{}}const url=String(a[0]?.url||a[0]);const e=(url.includes('/chart')||url.includes('/predict/dist')||body?.operation==='astro.chart'||body?.method==='term_distributions')?{url,body,done:false}:null;if(e)window.__classicalCalls.push(e);const r=await f(...a);if(e){e.status=r.status;try{e.result=await r.clone().json()}catch{}e.done=true}return r}})()`;
const report={cases:[],failures:[]};
await mkdir(out,{recursive:true});
const build=await(await fetch(`${refWeb}/build-info.json`)).json();
if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected installed reference build');
for(const test of cases){
 const ref=await new BrowserSession().open(),local=await new BrowserSession().open();
 try{
  const seed=`localStorage.setItem('horosa.chart.classicalGlobals.v1',${JSON.stringify(JSON.stringify(test.globals))});${test.terms?`localStorage.setItem('horosa.astro.customTerms.v1',${JSON.stringify(JSON.stringify(test.terms))});`:''}`;
  await ref.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(refWeb)}){${seed}${trace}}`});
  await local.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){${seed}localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)});${trace}}`});
  await ref.navigate(`${refWeb}/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899`);
  await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:120000,label:'reference startup'});
  await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-05-18 10:00:00',ad:1,zone:'+08:00',lat:'30n15',lon:'120e10',gpsLat:30.25,gpsLon:120.16666666666667,gender:1,hsys:1,zodiacal:0}});true`);
  await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-05-18 10:00:00'`,{timeout:120000,label:'reference natal'});
  await local.navigate(`${web}/#chart/direction`);
  await local.waitFor(`window.__classicalCalls.some(c=>c.body?.operation==='astro.chart'&&c.done&&c.result?.response?.Result?.chart?.objects?.length)`,{timeout:120000,label:'local natal'});
  // The installed app encrypts its request body before fetch. Its chart model
  // contains the parameters echoed by the successful natal response.
  const refNatal=await ref.evaluate(`(${props}).astro.chartObj.params`);
  const localNatal=await local.evaluate(`window.__classicalCalls.find(c=>c.body?.operation==='astro.chart'&&c.done&&c.result?.response?.Result?.chart?.objects?.length)`);
  if(!refNatal||!localNatal?.body?.params)throw Error('Could not capture natal chart parameters');
  const refSettings=pick(refNatal),localSettings=pick(localNatal.body.params),natal=diff(refSettings,localSettings),expected=diff(test.expected,localSettings);
  await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);
  await ref.waitFor(`!!document.querySelector('[data-node-key="distributions"] [role=tab]')`,{timeout:120000});
  await ref.evaluate(`document.querySelector('[data-node-key="distributions"] [role=tab]').click();true`);
  await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});
  await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='界推运')).click();true`);
  await Promise.all([
   ref.waitFor(`!!${instance}?.shownResult()?.dist?.length`,{timeout:120000,label:'reference distributions'}),
   local.waitFor(`window.__classicalCalls.some(c=>c.body?.method==='term_distributions'&&c.done&&c.result?.Result?.dist?.length)`,{timeout:120000,label:'local distributions'}),
  ]);
  const localDist=await local.evaluate(`window.__classicalCalls.findLast(c=>c.body?.method==='term_distributions'&&c.done&&c.result?.Result?.dist?.length)`);
  const refResult=await ref.evaluate(`${instance}.shownResult()`);
  if(!localDist?.body?.params)throw Error('Could not capture distributions request');
  const request=diff(localSettings,pick(localDist.body.params)),backend=diff(refResult,localDist.result.Result);
  const item={name:test.name,natal,expected,request,backend,referenceSettings:refSettings,localSettings,
   rawDefault:{reference:refNatal.termsVariant??null,natalRequest:localNatal.body.params.termsVariant??null,distributionRequest:localDist.body.params.termsVariant??null},rows:refResult.dist.length};
  if(['ptolemaic','custom-day-night'].includes(test.name)){
   item.mobile=[];
   for(const width of [320,360,390]){
    await local.resize(width,844);
    const measure=await local.evaluate(`(()=>{const p=document.querySelector('.direction-distributions');return {width:innerWidth,pageWidth:document.documentElement.scrollWidth,summary:p.querySelector('.direction-distributions-terms summary')?.textContent,controls:[...p.querySelectorAll('select')].map(e=>{const r=e.getBoundingClientRect();return {height:r.height,left:r.left,right:r.right}}),rows:p.querySelectorAll('tbody tr').length}})()`);
    const correct=test.name==='ptolemaic'?'托勒密界·校勘本':'自定义界表';
    measure.pass=measure.width===width&&measure.pageWidth<=width&&measure.summary?.includes(correct)&&measure.rows>0&&measure.controls.length===4&&measure.controls.every(c=>c.height>=44&&c.left>=0&&c.right<=width);
    item.mobile.push(measure);
   }
  }
  report.cases.push(item);console.log(JSON.stringify({name:item.name,natal:natal.count,expected:expected.count,request:request.count,backend:backend.count,rows:item.rows}));
  if(natal.count||expected.count||request.count||backend.count||item.mobile?.some(m=>!m.pass))report.failures.push(item);
 }catch(error){report.failures.push({name:test.name,error:String(error)});console.error(`${test.name}: ${String(error)}`);}
 finally{await Promise.all([ref.close(),local.close()]);}
}
if(!process.env.HOROSA_CLASSICAL_ONLY||process.env.HOROSA_CLASSICAL_ONLY==='saved-chart'){
 const ref=await new BrowserSession().open(),local=await new BrowserSession().open();
 try{
  const selected={termsVariant:3,triplicity:'Ptolemaic',antisciaOrb:3};
  const birth={date:'1990/05/18',time:'10:00:00',zone:'+08:00',lat:'30n15',lon:'120e10',hsys:1,zodiacal:0};
  const response=await fetch(`${native}/api/v1/pc/operations`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({version:1,operation:'astro.chart',params:{...birth,...selected,guolaoLifeMode:'asc'}})});
  const result=(await response.json())?.response?.Result;
  if(!response.ok||!result?.chart?.objects?.length)throw Error('Saved chart fixture failed');
  const id='22222222-2222-4222-8222-222222222222';
  const params={...birth,date:profile.date,gender:profile.gender,latitude:profile.latitude,longitude:profile.longitude,...selected};
  const record={id,name:profile.name,recordType:'birth',notes:'',settings:{},chart:{kind:'astrology',name:profile.name,coreVersion:'rust-engine',calculatedAt:'2026-11-01T00:00:00Z',params,result}};
  const globals=JSON.stringify({termsVariant:1});
  await ref.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(refWeb)})localStorage.setItem('horosa.chart.classicalGlobals.v1',${JSON.stringify(globals)});`});
  await local.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){
   localStorage.setItem('horosa.chart.classicalGlobals.v1',${JSON.stringify(globals)});
   localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)});
   ${trace};
  }`});
  await ref.navigate(`${refWeb}/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899`);
  await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:120000});
  await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-05-18 10:00:00',ad:1,zone:'+08:00',lat:'30n15',lon:'120e10',gpsLat:30.25,gpsLon:120.16666666666667,gender:1,hsys:1,zodiacal:0,...${JSON.stringify(selected)}}});true`);
  await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-05-18 10:00:00'`,{timeout:120000});
  const refParams=await ref.evaluate(`(${props}).astro.chartObj.params`);
  await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);
  await ref.waitFor(`!!document.querySelector('[data-node-key="distributions"] [role=tab]')`);
  await ref.evaluate(`document.querySelector('[data-node-key="distributions"] [role=tab]').click();true`);
  // The web build uses IndexedDB for local archives. Insert the real native
  // calculation into this isolated browser profile before opening its route.
  await local.navigate(`${web}/#home`);
  await local.evaluate(`new Promise((resolve,reject)=>{const open=indexedDB.open('horosa.archives',1);open.onupgradeneeded=()=>{const db=open.result;db.createObjectStore('records',{keyPath:'id'});const s=db.createObjectStore('summaries',{keyPath:'id'});s.createIndex('legacyIdentity','legacyIdentity')};open.onerror=()=>reject(open.error);open.onsuccess=()=>{const db=open.result,tx=db.transaction('records','readwrite');tx.objectStore('records').put(${JSON.stringify(record)});tx.oncomplete=()=>{db.close();resolve(true)};tx.onerror=()=>reject(tx.error)}})`);
  await local.navigate(`${web}/#chart/local/${id}`);
  // The profile name is also present in the page chrome before the async
  // archive read finishes. Wait for the restored chart itself, not that label.
  await local.waitFor(`(()=>{for(const e of document.querySelectorAll('#root *')){const k=Object.keys(e).find(x=>x.startsWith('__reactFiber'));for(let f=e[k];f;f=f.return){const c=f.memoizedProps?.chart;if(c?.params?.termsVariant===3&&c?.result?.chart?.objects?.length)return true}}return false})()`,{timeout:120000,label:'saved natal chart restored'});
  const before=await local.evaluate(`window.__classicalCalls.filter(c=>c.body?.operation==='astro.chart').length`);
  await local.evaluate(`history.pushState({horosa:{page:'chart',step:'input',mode:'direction',menu:'direction'}},'', '#chart/direction');window.dispatchEvent(new PopStateEvent('popstate'));true`);
  await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});
  await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='界推运')).click();true`);
  await Promise.all([
   ref.waitFor(`!!${instance}?.shownResult()?.dist?.length`,{timeout:120000}),
   local.waitFor(`window.__classicalCalls.some(c=>c.body?.method==='term_distributions'&&c.done&&c.result?.Result?.dist?.length)`,{timeout:120000}),
  ]);
  const localResult=await local.evaluate(`window.__classicalCalls.findLast(c=>c.body?.method==='term_distributions'&&c.done&&c.result?.Result?.dist?.length)`);
  const after=await local.evaluate(`window.__classicalCalls.filter(c=>c.body?.operation==='astro.chart').length`);
  const reference=diff(selected,pick(refParams)),request=diff(selected,pick(localResult.body.params));
  const backend=diff(await ref.evaluate(`${instance}.shownResult()`),localResult.result.Result);
  const item={name:'saved-chart',reference,request,backend,additionalNatalRequests:after-before,isolatedIndexedDbFixture:true};
  report.cases.push(item);console.log(JSON.stringify({name:item.name,reference:reference.count,request:request.count,backend:backend.count,additionalNatalRequests:item.additionalNatalRequests}));
  if(reference.count||request.count||backend.count||after!==before)report.failures.push(item);
 }catch(error){report.failures.push({name:'saved-chart',error:String(error)});console.error(`saved-chart: ${String(error)}`);}
 finally{await Promise.all([ref.close(),local.close()]);}
}
await writeFile(`${out}/report.json`,JSON.stringify(report,null,2));
if(report.failures.length)process.exitCode=1;
