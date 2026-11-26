// Compare custom time-key stepping and placement with the installed 3.13 page.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';

const source=process.env.HOROSA_REFERENCE_WEB||'http://127.0.0.1:8003';
const api=process.env.HOROSA_REFERENCE_API||'http://127.0.0.1:8899';
const web=process.env.HOROSA_CUSTOM_WEB||'http://127.0.0.1:59882';
const out=process.env.HOROSA_CUSTOM_OUT||'G:/CodexTemp/horosa-primary-independent-verify/custom-controls-v313';
const profile={id:'pd-custom-controls-v313',name:'时钥步进对照',gender:'male',date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const instance=`(()=>{const e=document.querySelector('.horosa-primary-direction-toolbar');const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return)if(f.stateNode?.getSelectedPdTimeKeyCustom)return f.stateNode;return null})()`;
const ri='.horosa-primary-direction-toolbar .ant-input-number-input',li='[aria-label="主限自定义时钥每年度数"]';
const ref=await new BrowserSession().open(),local=await new BrowserSession().open();
const report={keys:[],mouse:[],layout:[],mobile:[],hold:[],failures:[]};await mkdir(out,{recursive:true});
async function set(page,selector,value,blur=true){
 await page.evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});e.focus();e.select();return true})()`);
 await page.send('Input.insertText',{text:value});await pause(180);
 if(blur){await page.evaluate(`document.querySelector(${JSON.stringify(selector)}).blur();true`);await pause(180);}
}
async function state(page,selector,isRef){
 return page.evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});return {display:e.value,selected:${isRef?`(${instance}).getSelectedPdTimeKeyCustom()`:`Number(e.getAttribute('aria-valuenow'))`}}})()`);
}
async function key(page,selector,key,shift=false){
 await page.evaluate(`document.querySelector(${JSON.stringify(selector)}).focus();true`);
 const arg={key,code:key,windowsVirtualKeyCode:key==='ArrowUp'?38:40,modifiers:shift?8:0};
 await page.send('Input.dispatchKeyEvent',{type:'keyDown',...arg});await page.send('Input.dispatchKeyEvent',{type:'keyUp',...arg});await pause(200);
}
async function point(page,selector){
 return page.evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});if(!e)throw Error('missing '+${JSON.stringify(selector)});e.scrollIntoView({block:'center',behavior:'instant'});const r=e.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2,width:r.width,height:r.height}})()`);
}
async function mouse(page,selector,holdMs=0){
 const p=await point(page,selector);await page.send('Input.dispatchMouseEvent',{type:'mouseMoved',...p});await pause(80);
 const press=page.send('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',buttons:1,clickCount:1,...p});
 if(holdMs)await pause(holdMs);
 await page.send('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',buttons:0,clickCount:1,...p});await press;await pause(200);
}
async function touch(selector){
 const p=await point(local,selector);
 await local.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:p.x,y:p.y,id:1}]});
 await pause(80);await local.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await pause(200);return p;
}
function compare(type,item){
 if(JSON.stringify(item.reference)!==JSON.stringify(item.local))report.failures.push({type,...item});
}
try{
 const build=await(await fetch(`${source}/build-info.json`)).json();
 if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference build');
 report.referenceBuild=build.commit;
 await local.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)});const f=window.fetch.bind(window);window.__rateCalls=[];window.fetch=async(...a)=>{let b;try{b=JSON.parse(a[1]?.body||'null')}catch{}const e=b?.method==='primary_direction'?{params:b.params,done:false}:null;if(e)window.__rateCalls.push(e);const r=await f(...a);if(e){e.status=r.status;try{e.response=await r.clone().json()}catch{}e.done=true}return r}}`});
 await ref.navigate(`${source}/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899`);
 await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:120000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-01-01 12:00:00',ad:1,zone:'+08:00',lat:'30n00',lon:'120e00',gpsLat:30,gpsLon:120,gender:1,hsys:1,zodiacal:0}});true`);
 await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-01-01 12:00:00'`,{timeout:120000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);
 await ref.waitFor(`!!document.querySelector('[data-node-key="primarydirect"] [role="tab"]')`);
 await ref.evaluate(`document.querySelector('[data-node-key="primarydirect"] [role="tab"]').click();true`);
 await ref.waitFor(`!!(${instance})&&document.querySelectorAll('.horosa-primary-direction-table tbody tr[data-row-key]').length>0`,{timeout:120000});
 await local.navigate(`${web}/#chart/direction`);await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});
 await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='主限法')).click();true`);
 await local.waitFor(`document.querySelector('.pd-calc-btn')?.innerText.includes('已同步')`,{timeout:120000});
 await ref.evaluate(`(${instance}).handlePdTimeKeyChange('User');true`);
 await local.evaluate(`(()=>{const group=[...document.querySelectorAll('.horosa-pd-toolbar .pd-tool-group')].find(e=>e.querySelector('label')?.innerText.trim()==='度数Key'),e=group.querySelector('select');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,'User');e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
 await ref.waitFor(`document.querySelectorAll(${JSON.stringify(ri)}).length===2`);await local.waitFor(`!!document.querySelector(${JSON.stringify(li)})`);
 for(const [base,draft,direction,shift] of [['2.5','2.5','ArrowUp',true],['2.5','2.5','ArrowDown',true],['0.02','0.02','ArrowDown',true],['29.99','29.99','ArrowUp',true],['2.555','2.555','ArrowUp',false],['0.123456789123','0.123456789123','ArrowUp',false],['2.123456789123','2.123456789123','ArrowDown',true],['0.001','0','ArrowDown',false],['30','31','ArrowUp',false]]){
  for(const [page,sel] of [[ref,ri],[local,li]]){await set(page,sel,base);if(base!==draft)await set(page,sel,draft,false);await key(page,sel,direction,shift);}
  const item={base,draft,direction,shift,reference:await state(ref,ri,true),local:await state(local,li,false)};report.keys.push(item);compare('key',item);
 }
 for(const [base,draft,direction] of [['2.5','2.5','up'],['2.5','2.5','down'],['2.5','31','up'],['2.5','0','down'],['2.5','-','up'],['0.001','0.001','down'],['30','30','up'],['2.555','2.555','up'],['0.123456789123','0.123456789123','up']]){
  for(const [page,sel,isRef] of [[ref,ri,true],[local,li,false]]){
   await set(page,sel,base);if(base!==draft)await set(page,sel,draft,false);
   await mouse(page,isRef?`.horosa-primary-direction-toolbar .ant-input-number-handler-${direction}`:`[aria-label="${direction==='up'?'增加':'减少'}主限自定义时钥每年度数"]`);
  }
  const item={base,draft,direction,reference:await state(ref,ri,true),local:await state(local,li,false)};report.mouse.push(item);compare('mouse',item);
 }
 for(const width of [1024,1440,1920]){
  await ref.resize(width);await local.resize(width);await pause(250);
  const box=async(page,selector,isRef)=>page.evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)}),wrap=e.closest(${JSON.stringify(isRef?'.ant-input-number':'.pd-rate-control')}),toolbar=e.closest(${JSON.stringify(isRef?'.horosa-primary-direction-toolbar':'.horosa-pd-toolbar')});const b=x=>x.getBoundingClientRect().toJSON();return{wrap:b(wrap),toolbar:b(toolbar),bodyWidth:document.documentElement.scrollWidth,viewport:innerWidth}})()`);
  const item={width,reference:await box(ref,ri,true),local:await box(local,li,false)};report.layout.push(item);
  if(Math.abs(item.reference.wrap.width-item.local.wrap.width)>2||Math.abs(item.reference.wrap.height-item.local.wrap.height)>2||item.local.wrap.top<item.local.toolbar.top||item.local.wrap.bottom>item.local.toolbar.bottom||item.local.bodyWidth>item.local.viewport)report.failures.push({type:'layout',...item});
  await ref.screenshot(`${out}/reference-${width}.png`);await local.screenshot(`${out}/local-${width}.png`);
 }
 for(const [page,sel,isRef] of [[ref,ri,true],[local,li,false]]){
  await set(page,sel,'2.5');await mouse(page,isRef?'.horosa-primary-direction-toolbar .ant-input-number-handler-up':'[aria-label="增加主限自定义时钥每年度数"]',950);
  const released=await state(page,sel,isRef);await pause(450);const stopped=await state(page,sel,isRef);
  report.hold.push({side:isRef?'reference':'local',released,stopped});
  if(released.selected<=2.5||JSON.stringify(released)!==JSON.stringify(stopped))report.failures.push({type:'hold',side:isRef?'reference':'local',released,stopped});
 }
 for(const width of [320,390]){
  await local.resize(width,900);await touch('.mobile-filter-open-btn');
  await local.waitFor(`!!document.querySelector('[aria-label="手机主限自定义时钥每年度数"]')`);
  const input='[aria-label="手机主限自定义时钥每年度数"]';await set(local,input,'2.5');
  const button=await touch('[aria-label="增加手机主限自定义时钥每年度数"]');
  const snapshot=await local.evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(input)}),r=e.getBoundingClientRect();return{display:e.value,selected:Number(e.getAttribute('aria-valuenow')),height:r.height,bodyWidth:document.documentElement.scrollWidth,viewport:innerWidth}})()`);
  const before=await local.evaluate('window.__rateCalls.length');await touch('.drawer-submit-btn');
  await local.waitFor(`window.__rateCalls.slice(${before}).some(e=>e.done)`,{timeout:120000});
  const call=await local.evaluate(`window.__rateCalls.slice(${before}).findLast(e=>e.done)`);
  const response=await fetch(`${api}/predict/pd`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(call.params),signal:AbortSignal.timeout(120000)});
  const original=await response.json(),a=original.pd,b=call.response?.Result?.pd||call.response?.Result?.pdlist;
  const matches=response.ok&&call.status===200&&call.params.pdTimeKeyCustom===2.51&&Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&!a.some((row,i)=>row.length!==b[i].length||Math.abs(Number(row[0])-Number(b[i][0]))>1e-7||row.slice(1).some((x,j)=>x!==b[i][j+1]));
  const item={width,button,snapshot,rows:b?.length,matches};report.mobile.push(item);
  if(button.width<44||button.height<44||snapshot.height<44||snapshot.bodyWidth>snapshot.viewport||snapshot.display!=='2.51'||!matches)report.failures.push({type:'mobile',...item});
  await local.screenshot(`${out}/mobile-${width}.png`);
 }
}catch(error){report.failures.push({type:'exception',message:String(error)});console.error(error);}
finally{await writeFile(`${out}/report.json`,JSON.stringify(report,null,2));await Promise.all([ref.close(),local.close()]);}
console.log(JSON.stringify(report,null,2));if(report.failures.length)process.exitCode=1;
