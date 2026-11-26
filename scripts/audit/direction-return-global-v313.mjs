// Exercise the return settings in the installed v3.13 and local desktop UIs.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const out='.artifacts/direction-return-v313';await mkdir(out,{recursive:true});
const ref=await new BrowserSession().open(),local=await new BrowserSession().open();
const localUrl=process.env.HOROSA_AUDIT_LOCAL_URL||'http://127.0.0.1:5224/#chart/direction';
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const refPanel=`(()=>{const e=document.querySelector('[id$="-panel-solarreturn"] svg');const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const s=f.stateNode;if(s?.state?.dirChart&&s.requestDirection&&s.genNatalParams)return s}return null})()`;
const trace=`(()=>{const original=window.fetch.bind(window);window.__requests=[];window.fetch=async(...args)=>{const url=String(args[0]?.url||args[0]);let raw='';try{raw=args[1]?.body||((args[0] instanceof Request)?await args[0].clone().text():'')}catch{};let body=raw;try{body=JSON.parse(raw)}catch{};const relevant=url.includes('/predict/solarreturn')||body?.method==='solar_lunar_return';const entry=relevant?{url,body:typeof body==='object'?body:undefined,done:false}:null;if(entry)window.__requests.push(entry);const response=await original(...args);if(entry){entry.status=response.status;if(typeof body==='object')try{entry.result=await response.clone().json()}catch(e){entry.error=String(e)};entry.done=true}return response}})()`;
const refChoice=(title,value)=>`[...document.querySelectorAll('.horosa-terms-cell')].find(e=>e.textContent.includes(${JSON.stringify(title)}))?.querySelector('input[value=${value}]')`;
const localChoice=(title,value)=>`document.querySelector('[role=dialog][aria-label="星盘设置"] [role=radiogroup][aria-label="${title}"] input[value=${value}]')`;
const report=[],mobileReport=[];
async function openSettings(){
 await ref.evaluate(`([...document.querySelectorAll('button')].find(e=>e.innerText.trim()==='设置')).click();true`);
 await ref.waitFor(`!!document.querySelector('[role=menuitem][data-menu-id$="selectchartdisplay"]')`);
 await ref.evaluate(`document.querySelector('[role=menuitem][data-menu-id$="selectchartdisplay"]').click();true`);
 await ref.waitFor(`!!(${refChoice('太阳返照法','precise')})`);
 await local.evaluate(`document.querySelector('[aria-label="星运工具（桌面）"]').click();true`);
 await local.waitFor(`!![...document.querySelectorAll('button')].find(e=>e.textContent.trim()==='显示与样式')`);
 await local.evaluate(`([...document.querySelectorAll('button')].find(e=>e.textContent.trim()==='显示与样式')).click();true`);
 await local.waitFor(`!!(${localChoice('太阳返照法','precise')})`);
}
async function choose(title,value){
 const a=refChoice(title,value),b=localChoice(title,value);
 await Promise.all([[ref,a],[local,b]].map(async([page,selector])=>{
  await page.evaluate(`(()=>{const e=${selector};e.scrollIntoView({block:'center'});e.click();return true})()`);
  await page.waitFor(`(${selector}).checked`);
 }));
}
async function touch(selector){
 const point=await local.evaluate(`(()=>{const e=${selector};if(!e)throw Error('missing touch target');e.scrollIntoView({block:'center',inline:'center'});const r=e.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()`);
 await local.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
 await local.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
}
async function settled(variant,latitude){
 await Promise.all([
  ref.waitFor(`(()=>{const c=${refPanel},p=c?.state?.params||{};return c&&!c.state.updating&&(p.solarReturnVariant||'precise')===${JSON.stringify(variant)}&&(p.returnLatitudeMode||'ecliptic')===${JSON.stringify(latitude)}&&window.__requests.at(-1)?.done})()`,{timeout:120000}),
  local.waitFor(`(()=>{const s=JSON.parse(localStorage.getItem('horosa.ai.snapshot.module.v1.solarreturn')||'null'),r=window.__requests.at(-1);return s&&!s.invalidated&&s.meta.variant===${JSON.stringify(variant)}&&s.meta.latitudeMode===${JSON.stringify(latitude)}&&r?.done&&r.body?.params?.solarReturnVariant===${JSON.stringify(variant)}&&r.body?.params?.returnLatitudeMode===${JSON.stringify(latitude)}})()`,{timeout:120000})
 ]);
 await pause(500);
 const refState=await ref.evaluate(`(()=>{const c=${refPanel};return {chart:(${props}).astro.chartObj.params,params:c.state.params,result:c.state.dirChart,requests:window.__requests.slice(-2)}})()`);
 const localState=await local.evaluate(`({snapshot:JSON.parse(localStorage.getItem('horosa.ai.snapshot.module.v1.solarreturn')),requests:window.__requests.slice(-2),variant:document.querySelector('select[aria-label="太阳返照流派"]')?.value,latitude:document.querySelector('select[aria-label="返照落宫投影"]')?.value})`);
 report.push({variant,latitude,reference:refState,local:localState});
 console.log(JSON.stringify({variant,latitude,refKeys:Object.keys(refState.result||{}),refParams:{datetime:refState.params.datetime,solarReturnVariant:refState.params.solarReturnVariant,returnLatitudeMode:refState.params.returnLatitudeMode},localKeys:Object.keys(localState.requests.at(-1)?.result?.Result||{}),localDate:localState.requests.at(-1)?.result?.Result?.date,localMeta:{variant:localState.snapshot.meta.variant,latitudeMode:localState.snapshot.meta.latitudeMode}}));
 if(localState.variant!==variant||localState.latitude!==latitude)throw Error('本端下拉和共享设置不一致');
}
try{
 const version=await (await fetch('http://127.0.0.1:8003/build-info.json')).json();if(version.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference version');
 const profile={id:'return-v313',name:'返照对照',gender:'male',date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
 await local.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin==='http://127.0.0.1:5224'){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)})}`});
 await Promise.all([ref,local].map(p=>p.send('Page.addScriptToEvaluateOnNewDocument',{source:trace})));
 await ref.navigate('http://127.0.0.1:8003/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899');
 await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:90000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-01-01 12:00:00',ad:1,zone:'+08:00',lat:'30n00',lon:'120e00',gpsLat:30,gpsLon:120,gender:1,hsys:1,zodiacal:0}});true`);
 await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-01-01 12:00:00'`,{timeout:90000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);
 await ref.waitFor(`!!document.querySelector('[data-node-key="solarreturn"] [role=tab]')`);
 await ref.evaluate(`document.querySelector('[data-node-key="solarreturn"] [role=tab]').click();true`);
 await local.navigate(localUrl);
 await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:90000});
 await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='太阳返照')).click();true`);
 await Promise.all([ref.waitFor(`window.__requests.at(-1)?.done`,{timeout:120000}),local.waitFor(`!!document.querySelector('.direction-return svg')`,{timeout:120000})]);
 const coordinates=await Promise.all([
  ref.evaluate(`(()=>{const p=${refPanel}.state.params;return {lat:p.dirLat,lon:p.dirLon}})()`),
  local.evaluate(`({lat:document.querySelector('[aria-label="返照纬度度数"]').value,lon:document.querySelector('[aria-label="返照经度度数"]').value})`),
 ]);
 console.log(JSON.stringify({stage:'natal-location',reference:coordinates[0],local:coordinates[1]}));
 if(coordinates[0].lat!=='30n00'||coordinates[0].lon!=='120e00'||coordinates[1].lat!=='30'||coordinates[1].lon!=='120')throw Error('返照地点控件没有显示本命坐标');
 await openSettings();
 await settled('precise','ecliptic');
 for(const [title,value,variant,latitude] of [['返照落宫投影','withLatitude','precise','withLatitude'],['太阳返照法','hellenistic','hellenistic','withLatitude'],['返照落宫投影','ecliptic','hellenistic','ecliptic'],['太阳返照法','precise','precise','ecliptic']]){await choose(title,value);await settled(variant,latitude)}
 await Promise.all([ref.screenshot(`${out}/reference.png`),local.screenshot(`${out}/local.png`)]);
 await Promise.all([
  ref.evaluate(`document.querySelector('.ant-drawer-open .ant-drawer-close').click();true`),
  local.evaluate(`document.querySelector('[role=dialog][aria-label="星盘设置"] [aria-label="关闭抽屉"]').click();true`),
 ]);await pause(700);
 await Promise.all([ref.screenshot(`${out}/reference-page.png`),local.screenshot(`${out}/local-page.png`)]);
 for(const [width,variant,latitude] of [[320,'hellenistic','withLatitude'],[390,'precise','ecliptic']]){
  await local.resize(width,844);await pause(700);
  await touch(`document.querySelector('[aria-label="星运工具（移动）"]')`);
  await local.waitFor(`!![...document.querySelectorAll('button')].find(e=>e.textContent.trim()==='显示与样式')`);await pause(700);
  await touch(`[...document.querySelectorAll('button')].find(e=>e.textContent.trim()==='显示与样式')`);
  await local.waitFor(`!!(${localChoice('太阳返照法',variant)})`);await pause(700);
  for(const [title,value] of [['太阳返照法',variant],['返照落宫投影',latitude]]){
   const choice=localChoice(title,value);await touch(`(${choice}).closest('label')`);await local.waitFor(`(${choice}).checked`);
  }
  await local.screenshot(`${out}/mobile-${width}-settings.png`);
  const layout=await local.evaluate(`(()=>{const d=document.querySelector('[role=dialog][aria-label="星盘设置"]');const groups=[...d.querySelectorAll('[role=radiogroup]')].filter(e=>['太阳返照法','返照落宫投影'].includes(e.getAttribute('aria-label')));return {width:innerWidth,page:document.documentElement.scrollWidth,groups:groups.map(e=>({name:e.getAttribute('aria-label'),scroll:e.scrollWidth,client:e.clientWidth,labels:[...e.querySelectorAll('label')].map(x=>{const r=x.getBoundingClientRect();return {text:x.innerText,height:r.height,left:r.left,right:r.right}})}))}})()`);
  await touch(`document.querySelector('[role=dialog][aria-label="星盘设置"] [aria-label="关闭抽屉"]')`);
  await local.waitFor(`(()=>{const s=JSON.parse(localStorage.getItem('horosa.ai.snapshot.module.v1.solarreturn')||'null'),r=window.__requests.at(-1);return s&&!s.invalidated&&s.meta.variant===${JSON.stringify(variant)}&&s.meta.latitudeMode===${JSON.stringify(latitude)}&&r?.done&&r.body?.params?.solarReturnVariant===${JSON.stringify(variant)}&&r.body?.params?.returnLatitudeMode===${JSON.stringify(latitude)}})()`,{timeout:120000});
  const data=await local.evaluate(`(()=>{const r=window.__requests.at(-1),s=JSON.parse(localStorage.getItem('horosa.ai.snapshot.module.v1.solarreturn'));return {date:r.result.Result.date,stored:JSON.parse(localStorage.getItem('horosa.chart.classicalGlobals.v1')),meta:s.meta}})()`);
  mobileReport.push({width,variant,latitude,layout,date:data.date,stored:{variant:data.stored.solarReturnVariant,latitude:data.stored.returnLatitudeMode},meta:{variant:data.meta.variant,latitude:data.meta.latitudeMode}});
  if(layout.page>width||layout.groups.some(g=>g.scroll>g.client||g.labels.some(l=>l.height<44||l.left<0||l.right>width))||data.stored.solarReturnVariant!==variant||data.stored.returnLatitudeMode!==latitude)throw Error(`${width}px 设置、触摸目标或页面边界异常`);
  console.log(JSON.stringify(mobileReport.at(-1)));await pause(700);
 }
}finally{await writeFile(`${out}/report.json`,JSON.stringify(report,null,2));await writeFile(`${out}/mobile.json`,JSON.stringify(mobileReport,null,2));await Promise.all([ref.close(),local.close()])}
