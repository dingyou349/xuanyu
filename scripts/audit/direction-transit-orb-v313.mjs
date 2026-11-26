// Compare the global transit-orb setting and each consumer in the installed and local UIs.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {chooseXQSelect} from './lib/xq-select.mjs';
import {createReferenceClient,exactDifferences} from './lib/reference-client.mjs';
import {mkdir,writeFile} from 'node:fs/promises';

const localWeb=process.env.HOROSA_ORB_WEB||'http://127.0.0.1:5245';
const refWeb=process.env.HOROSA_REFERENCE_WEB||'http://127.0.0.1:8003';
const out=process.env.HOROSA_ORB_OUT||'G:/CodexTemp/horosa-progressions-verify/transit-orb-v313';
const sidereal=process.env.HOROSA_ORB_SIDEREAL==='1';
const ayanamsa=process.env.HOROSA_ORB_AYANAMSA||'raman';
const useSaved=process.env.HOROSA_ORB_SAVED_ZODIAC==='1';
const indexedSaved=process.env.HOROSA_ORB_INDEXEDDB_SAVED==='1';
const skipSetting=process.env.HOROSA_ORB_SKIP_SETTING==='1';
const skipMobile=process.env.HOROSA_ORB_SKIP_MOBILE==='1';
const retainedKeys=process.env.HOROSA_ORB_RETAIN_TECHNIQUES?.split(',').filter(Boolean);
const profile={id:'transit-orb-v313',name:'容许度对照',gender:'male',date:'1990-05-18',time:'10:00:00',zone:'+08:00',latitude:30.25,longitude:120.16666666666667,createdAt:1,updatedAt:1};
const archiveId='11111111-1111-4111-8111-111111111111';
let savedRecord=null;
if(useSaved){
 const response=await fetch(`${process.env.HOROSA_NATIVE_API||'http://127.0.0.1:18799'}/api/v1/pc/operations`,{
  method:'POST',headers:{'content-type':'application/json'},
  body:JSON.stringify({version:1,operation:'astro.chart',params:{date:'1990/05/18',time:profile.time,zone:profile.zone,lat:'30n15',lon:'120e10',hsys:1,zodiacal:sidereal?1:0,siderealAyanamsa:ayanamsa}})});
 const envelope=await response.json();const result=envelope?.response?.Result;
 if(!response.ok||!result?.chart?.objects?.length)throw Error('real saved natal fixture unavailable');
 const params={date:profile.date,time:profile.time,zone:profile.zone,lat:'30n15',lon:'120e10',latitude:profile.latitude,longitude:profile.longitude,
  gender:profile.gender,hsys:1,zodiacal:sidereal?'Sidereal':'Tropical',siderealAyanamsa:ayanamsa};
 savedRecord={id:archiveId,name:profile.name,recordType:'birth',notes:'',settings:{},chart:{kind:'astrology',name:profile.name,params,result,coreVersion:'rust-engine'}};
}
const techniques=[
 {key:'persiandirected',name:'波斯向运',label:'波斯向运容许度',method:'persianchart',endpoint:'persianchart'},
 {key:'planetaryarc',name:'行星弧',label:'相位容许度',method:'planetary_arc',endpoint:'planetaryarc'},
 {key:'profection',name:'小限法',label:'小限相位容许度',method:'profection',endpoint:'profection'},
 {key:'solararc',name:'太阳弧',label:'太阳弧相位容许度',method:'solar_arc',endpoint:'solararc'},
 {key:'solarreturn',name:'太阳返照',label:'返照相位容许度',method:'solar_lunar_return',endpoint:'solarreturn'},
 {key:'lunarreturn',name:'月亮返照',label:'返照相位容许度',method:'solar_lunar_return',endpoint:'lunarreturn'},
 {key:'givenyear',name:'流年法',label:'流年相位容许度',method:'transits',endpoint:'givenyear'},
].filter(t=>!process.env.HOROSA_ORB_TECHNIQUES||process.env.HOROSA_ORB_TECHNIQUES.split(',').includes(t.key));
if(retainedKeys&&(!retainedKeys.length||retainedKeys.some(key=>!techniques.some(t=>t.key===key))))throw Error('Unknown or empty retained technique selection');
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const instance=key=>`(()=>{const p=document.querySelector('[id$="-panel-${key}"]');for(const e of p?.querySelectorAll('*')||[]){const k=Object.keys(e).find(x=>x.startsWith('__reactFiber'));for(let f=e[k];f;f=f.return){const s=f.stateNode;if(s?.state?.params?.asporb!==undefined&&typeof s.requestDirection==='function')return s}}return null})()`;
const refChoice=value=>`[...document.querySelectorAll('.horosa-terms-cell')].find(e=>e.textContent.includes('行运相位容许度（推运族初值）'))?.querySelector('input[value="${value}"]')`;
const localChoice=value=>`document.querySelector('[role=dialog][aria-label="星盘设置"] [role=radiogroup][aria-label="行运相位容许度（推运族初值）"] input[value="${value}"]')`;
const fixed=`(()=>{const R=Date,now=1793404800000;function D(...a){if(!new.target)return new R(now).toString();return a.length?new R(...a):new R(now)}D.prototype=R.prototype;Object.setPrototypeOf(D,R);D.now=()=>now;window.Date=D})();`;
const trace=`(()=>{const f=window.fetch.bind(window);window.__orbCalls=[];window.fetch=async(...a)=>{let body;try{body=JSON.parse(a[1]?.body||'null')}catch{};const e=body?.method?{body,done:false}:null;if(e)window.__orbCalls.push(e);const r=await f(...a);if(e){e.status=r.status;try{e.response=await r.clone().json()}catch{}e.done=true}return r}})()`;
const ref=await new BrowserSession().open({width:1440,height:1000});
const local=await new BrowserSession().open({width:1440,height:1000});
const reference=await createReferenceClient('C:/Users/mi/Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c','http://127.0.0.1:9999','http://127.0.0.1:8899');
const report={initial:[],retained:[],mobile:[],savedEditor:null,failures:[]};await mkdir(out,{recursive:true});
const fail=(condition,message)=>{if(!condition)report.failures.push(message)};
async function init(run){
 await ref.navigate(`${refWeb}/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899`);
 await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:120000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-05-18 10:00:00',ad:1,zone:'+08:00',lat:'30n15',lon:'120e10',gpsLat:30.25,gpsLon:120.16666666666667,gender:1,hsys:1,zodiacal:${sidereal?1:0},siderealAyanamsa:${JSON.stringify(ayanamsa)}}});true`);
 await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-05-18 10:00:00'&&(${props}).astro.chartObj.params.zodiacal===${JSON.stringify(sidereal?'Sidereal':'Tropical')}`,{timeout:120000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);
 await ref.waitFor(`!!document.querySelector('[data-node-key="persiandirected"] [role=tab]')`);
 if(useSaved){
  if(indexedSaved){
   // Seed only the isolated Chromium profile's browser database; the
   // candidate service may intentionally have no SQLite storage configured.
   await local.navigate(`${localWeb}/`);
   const record={...savedRecord,formatVersion:1,kind:'astrology',recordType:'chart',
    createdAt:'2026-01-01T00:00:00.000Z',updatedAt:'2026-01-01T00:00:00.000Z',
    chart:{...savedRecord.chart,calculatedAt:'2026-01-01T00:00:00.000Z'}};
   await local.evaluate(`new Promise((resolve,reject)=>{const req=indexedDB.open('horosa.archives',1);req.onupgradeneeded=()=>{const db=req.result;db.createObjectStore('records',{keyPath:'id'});const s=db.createObjectStore('summaries',{keyPath:'id'});s.createIndex('legacyIdentity','legacyIdentity')};req.onerror=()=>reject(req.error);req.onsuccess=()=>{const db=req.result,tx=db.transaction('records','readwrite');tx.objectStore('records').put(${JSON.stringify(record)});tx.oncomplete=()=>{db.close();resolve(true)};tx.onerror=()=>reject(tx.error)}})`);
  }
  await local.navigate(`${localWeb}/#chart/local/${archiveId}`);
  if(!indexedSaved)await local.waitFor('window.__orbSavedRead===true',{timeout:120000,label:'saved natal read'});
  await local.waitFor(`document.body.innerText.includes(${JSON.stringify(profile.name)})`,{timeout:120000,label:'saved natal restored'});
  await local.evaluate(`history.pushState({horosa:{page:'chart',step:'input',mode:'direction',menu:'direction'}},'', '#chart/direction');window.dispatchEvent(new PopStateEvent('popstate'));true`);
 }else await local.navigate(`${localWeb}/?orb_run=${run}#chart/direction`);
 await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});
 if(useSaved){
  await local.evaluate(`document.querySelector('[aria-label="星运工具（桌面）"]').click();true`);
  await local.waitFor(`!![...document.querySelectorAll('button')].find(e=>e.textContent.trim()==='设定本命基准'&&!e.disabled)`,{timeout:120000});
  await local.evaluate(`([...document.querySelectorAll('button')].find(e=>e.textContent.trim()==='设定本命基准')).click();true`);
  await local.waitFor(`!!document.querySelector('[aria-label="星运黄道模式"]')`);
  report.savedEditor=await local.evaluate(`({zodiac:document.querySelector('[aria-label="星运黄道模式"]').getAttribute('data-value'),ayanamsa:document.querySelector('[aria-label="星运岁差制"]')?.getAttribute('data-value')})`);
  fail(report.savedEditor.zodiac===(sidereal?'1':'0')&&(!sidereal||report.savedEditor.ayanamsa===ayanamsa),report.savedEditor);
  await local.evaluate(`document.querySelector('.pd-modal-dialog .modal-header button').click();true`);
 }else if(sidereal){
  await local.evaluate(`document.querySelector('[aria-label="星运工具（桌面）"]').click();true`);
  await local.waitFor(`!![...document.querySelectorAll('button')].find(e=>e.textContent.trim()==='设定本命基准'&&!e.disabled)`,{timeout:120000});
  await local.evaluate(`([...document.querySelectorAll('button')].find(e=>e.textContent.trim()==='设定本命基准')).click();true`);
  await local.waitFor(`!!document.querySelector('[aria-label="星运黄道模式"]')`);
  await chooseXQSelect(local,'星运黄道模式','1');
  await local.waitFor(`!!document.querySelector('[aria-label="星运岁差制"]')`);
  await chooseXQSelect(local,'星运岁差制',ayanamsa);
  await local.evaluate(`document.querySelector('.pd-modal-dialog .modal-footer button').click();true`);
  await local.waitFor(`!document.querySelector('.pd-modal-dialog.small')`,{timeout:120000});
 }
}
async function settings(value){
 await ref.evaluate(`([...document.querySelectorAll('button')].find(e=>e.innerText.trim()==='设置')).click();true`);
 await ref.waitFor(`!!document.querySelector('[role=menuitem][data-menu-id$="selectchartdisplay"]')`);
 await ref.evaluate(`document.querySelector('[role=menuitem][data-menu-id$="selectchartdisplay"]').click();true`);
 await ref.waitFor(`!!(${refChoice(value)})`);
 await local.evaluate(`document.querySelector('[aria-label="星运工具（桌面）"]').click();true`);
 await local.waitFor(`!![...document.querySelectorAll('button')].find(e=>e.textContent.trim()==='显示与样式')`);
 await local.evaluate(`([...document.querySelectorAll('button')].find(e=>e.textContent.trim()==='显示与样式')).click();true`);
 await local.waitFor(`!!(${localChoice(value)})`);
 for(const [p,choice] of [[ref,refChoice(value)],[local,localChoice(value)]]){
  await p.evaluate(`(()=>{const e=${choice};e.scrollIntoView({block:'center'});e.click();return true})()`);
  await p.waitFor(`(${choice}).checked`);
 }
 const stored=await Promise.all([ref,local].map(p=>p.evaluate(`(JSON.parse(localStorage.getItem('horosa.chart.classicalGlobals.v1')||'{}').transitOrb??1)`)));
 fail(stored.every(x=>x===value),{setting:value,stored});
 await ref.evaluate(`document.querySelector('.ant-drawer-close').click();true`);
 await local.evaluate(`document.querySelector('[role=dialog][aria-label="星盘设置"] [aria-label="关闭抽屉"]').click();true`);
}
async function visit(t,value,compareBackend){
 const previous=await local.evaluate('window.__orbCalls.length');
 await ref.evaluate(`document.querySelector('[data-node-key="${t.key}"] [role=tab]').click();true`);
 await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()===${JSON.stringify(t.name)})).click();true`);
 await Promise.all([
  ref.waitFor(`!!${instance(t.key)}?.state?.dirChart&&!${instance(t.key)}.state.updating`,{timeout:180000,label:t.key+' reference result'}),
  local.waitFor(`document.querySelector('[aria-label="${t.label}"]')&&window.__orbCalls.slice(${previous}).some(x=>x.done&&x.body.method===${JSON.stringify(t.method)})`,{timeout:180000,label:t.key+' local request'})
 ]);
 if(compareBackend){
  await ref.evaluate(`(()=>{const s=${instance(t.key)},original=s.requestDirection.bind(s);window.__orbRef=null;s.requestDirection=params=>{window.__orbRef={params,done:false};return Promise.resolve(original(params)).finally(()=>window.__orbRef.done=true)};s.requestData();return true})()`);
  await ref.waitFor(`window.__orbRef?.done`,{timeout:180000});
 }
 const [a,b]=await Promise.all([
  ref.evaluate(`(()=>{const s=${instance(t.key)};return {orb:s.state.params.asporb,params:window.__orbRef?.params}})()`),
  local.evaluate(`(()=>{const e=document.querySelector('[aria-label="${t.label}"]'),c=window.__orbCalls.slice(${previous}).findLast(x=>x.done&&x.body.method===${JSON.stringify(t.method)});return {orb:e.value,requestOrb:c?.body?.params?.asporb,params:c?.body?.params,status:c?.status,result:c?.response?.Result,resultCode:c?.response?.ResultCode,options:e.options?[...e.options].map(o=>o.value):null}})()`)
 ]);
 const expected=compareBackend?await reference(`/predict/${t.endpoint}`,a.params):undefined;
 const referenceResult=expected?.data?.Result??expected?.data;
 const backendRaw=compareBackend?exactDifferences(referenceResult,b.result):undefined;
 const item={value,technique:t.key,referenceOrb:a.orb,localOrb:Number(b.orb),requestOrb:b.requestOrb,referenceZodiac:a.params?.zodiacal,requestZodiac:b.params?.zodiacal,requestAyanamsa:b.params?.siderealAyanamsa,resultZodiac:b.result?.dirParams?.zodiacal,referenceParams:a.params,requestParams:b.params,status:b.status,resultCode:b.resultCode,options:b.options,backendRaw};
 report.initial.push(item);
 fail(Number(a.orb)===value&&Number(b.orb)===value&&Number(b.requestOrb)===value&&b.status===200&&Number(b.resultCode)===0,item);
 if(compareBackend)fail(expected.status===200&&backendRaw.count===0,item);
 if(sidereal&&['solarreturn','lunarreturn','givenyear'].includes(t.key))fail(a.params?.zodiacal==='Sidereal'&&b.params?.zodiacal==='Sidereal'&&b.params?.siderealAyanamsa===ayanamsa&&b.result?.dirParams?.zodiacal==='Sidereal',item);
 else if(sidereal)fail(Number(b.params?.zodiacal)===1&&b.params?.siderealAyanamsa===ayanamsa,item);
 if(t.key==='profection'&&value===5&&process.env.HOROSA_ORB_PROBE_OPTIONS==='1'){
  const refSelect=`[...document.querySelector('[id$="-panel-profection"]').querySelectorAll('.ant-form-item')].find(e=>e.querySelector('label')?.textContent.includes('行运星与本命星交角容许度'))?.querySelector('.ant-select')`;
  const referenceSelected=await ref.evaluate(`(${refSelect})?.innerText`);
  await ref.evaluate(`(()=>{const e=${refSelect};if(!e)throw Error('reference profection select missing');e.querySelector('.ant-select-selector').dispatchEvent(new MouseEvent('mousedown',{bubbles:true}));return true})()`);
  await ref.waitFor(`!!document.querySelector('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')`);
  const referenceOptions=await ref.evaluate(`[...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].map(e=>e.textContent.trim())`);
  const manual=[];
  for(const selected of [4,5]){
   if(selected!==4){
    await ref.evaluate(`(${refSelect}).querySelector('.ant-select-selector').dispatchEvent(new MouseEvent('mousedown',{bubbles:true}));true`);
    await ref.waitFor(`!!document.querySelector('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')`);
   }
   await ref.evaluate(`(()=>{const e=[...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(x=>x.textContent.trim()===${JSON.stringify(String(selected)+'度')});if(!e)throw Error('reference profection option missing');e.click();return true})()`);
   await ref.evaluate(`window.__orbRef=null;([...document.querySelector('[id$="-panel-profection"]').querySelectorAll('button')].find(e=>e.textContent.trim()==='提交')).click();true`);
   await ref.waitFor(`window.__orbRef?.done`,{timeout:180000});
   const referenceParams=await ref.evaluate('window.__orbRef.params');
   const count=await local.evaluate('window.__orbCalls.length');
   await local.evaluate(`(()=>{const e=document.querySelector('[aria-label="小限相位容许度"]');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,${JSON.stringify(String(selected))});e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
   await local.evaluate(`([...document.querySelectorAll('.direction-profection button')].find(e=>e.textContent.trim()==='提交')).click();true`);
   await local.waitFor(`window.__orbCalls.slice(${count}).some(x=>x.done&&x.body.method==='profection')`,{timeout:180000});
   const call=await local.evaluate(`window.__orbCalls.slice(${count}).findLast(x=>x.done&&x.body.method==='profection')`);
   const referenceResponse=await reference('/predict/profection',referenceParams);
   const entry={selected,referenceOrb:referenceParams?.asporb,referenceParams,localParams:call?.body?.params,requestOrb:call?.body?.params?.asporb,status:call?.status,resultCode:call?.response?.ResultCode,backend:exactDifferences(referenceResponse?.data?.Result??referenceResponse?.data,call?.response?.Result)};
   manual.push(entry);
   fail(entry.referenceOrb===selected&&entry.requestOrb===selected&&referenceResponse.status===200&&entry.status===200&&Number(entry.resultCode)===0&&entry.backend.count===0,entry);
  }
  report.profectionOptions={referenceSelected,referenceOptions,localOptions:b.options,manual};
 }
 console.log(JSON.stringify({value,technique:t.key,reference:a.orb,local:b.orb,request:b.requestOrb,zodiac:b.params?.zodiacal,status:b.status,backend:backendRaw?.count}));
}
async function touch(selector){
 const p=await local.evaluate(`(()=>{const e=${selector};if(!e)throw Error('missing touch target');e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return{x:r.left+r.width/2,y:r.top+r.height/2}})()`);
 await local.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[p]});await local.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
}
try{
 const build=await(await fetch(`${refWeb}/build-info.json`)).json();if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference version');
 await ref.send('Page.addScriptToEvaluateOnNewDocument',{source:fixed});
 await local.send('Page.addScriptToEvaluateOnNewDocument',{source:fixed+trace+`;if(location.origin===${JSON.stringify(localWeb)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)});${useSaved?`const f=window.fetch;window.__orbSavedRead=false;window.fetch=async function(input,init){if(String(input?.url||input).includes('/archives/${archiveId}')){window.__orbSavedRead=true;return new Response(${JSON.stringify(JSON.stringify(savedRecord))},{status:200,headers:{'content-type':'application/json'}})}return f.apply(this,arguments)}`:''}}`});
 for(const value of (process.env.HOROSA_ORB_VALUES||'1,2,3,5').split(',').map(Number)){
  await init(value);if(!skipSetting)await settings(value);
  for(const t of techniques)await visit(t,value,true);
  if(value===3){
   await settings(5);
   for(const t of techniques.filter(t=>!retainedKeys||retainedKeys.includes(t.key))){
    await ref.evaluate(`document.querySelector('[data-node-key="${t.key}"] [role=tab]').click();true`);
    await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()===${JSON.stringify(t.name)})).click();true`);
    await local.waitFor(`!!document.querySelector('[aria-label="${t.label}"]')`);await pause(150);
    const item={technique:t.key,reference:await ref.evaluate(`${instance(t.key)}.state.params.asporb`),local:Number(await local.evaluate(`document.querySelector('[aria-label="${t.label}"]').value`))};
    report.retained.push(item);fail(item.reference===3&&item.local===3,item);
   }
  }
 }
 for(const [width,value] of (skipMobile?[]:[[320,2],[390,3]])){
  await local.resize(width,844);await pause(500);
  await touch(`document.querySelector('[aria-label="星运工具（移动）"]')`);await pause(700);
  await local.waitFor(`!![...document.querySelectorAll('button')].find(e=>e.textContent.trim()==='显示与样式')`);
  await touch(`[...document.querySelector('[role=dialog][aria-label="星运工具"]').querySelectorAll('button')].find(e=>e.textContent.trim()==='显示与样式')`);await pause(700);
  await local.waitFor(`!!(${localChoice(value)})`);await touch(`(${localChoice(value)}).closest('label')`);
  await local.waitFor(`(${localChoice(value)}).checked`);
  const item=await local.evaluate(`(()=>{const g=document.querySelector('[role=radiogroup][aria-label="行运相位容许度（推运族初值）"]');return {width:innerWidth,page:document.documentElement.scrollWidth,scroll:g.scrollWidth,client:g.clientWidth,stored:JSON.parse(localStorage.getItem('horosa.chart.classicalGlobals.v1')).transitOrb,labels:[...g.querySelectorAll('label')].map(x=>{const r=x.getBoundingClientRect();return {text:x.innerText,height:r.height,left:r.left,right:r.right}})}})()`);
  report.mobile.push(item);fail(item.page<=width&&item.scroll<=item.client&&item.stored===value&&item.labels.every(x=>x.height>=44&&x.left>=0&&x.right<=width),item);
  await local.screenshot(`${out}/mobile-${width}.png`);
  await touch(`document.querySelector('[role=dialog][aria-label="星盘设置"] [aria-label="关闭抽屉"]')`);await pause(300);
 }
}finally{
 await writeFile(`${out}/report.json`,JSON.stringify(report,null,2));await Promise.all([ref.close(),local.close()]);
}
if(report.failures.length)throw Error(`${report.failures.length} transit-orb checks failed`);
