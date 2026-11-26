// Compare year-limit input and applied request on the two live browser pages.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const source=process.env.HOROSA_REFERENCE_WEB||'http://127.0.0.1:8003';
const api=process.env.HOROSA_REFERENCE_API||'http://127.0.0.1:8899';
const localWeb=process.env.HOROSA_YEAR_WEB||'http://127.0.0.1:5332';
const output=process.env.HOROSA_YEAR_OUT||'G:/CodexTemp/horosa-progressions-verify/primary-year-input-v313';
const profile={id:'pd-year-input-v313',name:'主限年数对照',gender:'male',date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const instance=`(()=>{const e=document.querySelector('.horosa-primary-direction-toolbar');const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return)if(f.stateNode?.getSelectedPdYears)return f.stateNode;return null})()`;
const ref=await new BrowserSession().open(),local=await new BrowserSession().open();
const report={cases:[],failures:[]};
await mkdir(output,{recursive:true});
async function enter(page,selector,text){
 await page.evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});if(!e)throw Error('year input missing');e.focus();e.select();return true})()`);
 if(text==='')await page.send('Input.dispatchKeyEvent',{type:'keyDown',key:'Backspace',code:'Backspace',windowsVirtualKeyCode:8});
 else await page.send('Input.insertText',{text});
 await pause(350);
 const before=await page.evaluate(`document.querySelector(${JSON.stringify(selector)}).value`);
 await page.evaluate(`document.querySelector(${JSON.stringify(selector)}).blur();true`);await pause(400);
 return {before,after:await page.evaluate(`document.querySelector(${JSON.stringify(selector)}).value`)};
}
async function touch(selector){
 const rect=await local.evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});if(!e)throw Error('touch target missing');e.scrollIntoView({block:'center',behavior:'instant'});const r=e.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,hit=document.elementFromPoint(x,y);if(!hit||!(e===hit||e.contains(hit)))throw Error('touch target obscured');return {x,y,height:r.height}})()`);
 await local.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:rect.x,y:rect.y}]});
 await local.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});return rect;
}
async function apply(expected,button,mobile=false){
 const before=await local.evaluate('window.__yearCalls.length');
 const target=mobile?await touch(button):null;
 if(!mobile)await local.evaluate(`document.querySelector(${JSON.stringify(button)}).click();true`);
 await local.waitFor(`window.__yearCalls.slice(${before}).some(e=>e.done)&&document.querySelector('.pd-calc-btn')?.innerText.includes('已同步')`,{timeout:120000});
 const call=await local.evaluate(`window.__yearCalls.slice(${before}).findLast(e=>e.done)`);
 if(call.status!==200||call.response?.ResultCode!==0||call.params.pdYears!==expected)throw Error(`year request ${expected} failed`);
 const response=await fetch(`${api}/predict/pd`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(call.params),signal:AbortSignal.timeout(120000)});
 const original=await response.json(),a=original.pd,b=call.response?.Result?.pd||call.response?.Result?.pdlist;
 if(!response.ok||!Array.isArray(a)||!Array.isArray(b)||a.length!==b.length||a.some((row,i)=>
  row.length!==b[i].length||Math.abs(Number(row[0])-Number(b[i][0]))>1e-7||row.slice(1).some((x,j)=>x!==b[i][j+1])))throw Error(`year ${expected}: event rows differ`);
 return {years:call.params.pdYears,status:call.status,rows:b.length,...(target?{submitHeight:target.height}:{})};
}
try{
 const build=await(await fetch(`${source}/build-info.json`)).json();
 if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference version');
 await local.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(localWeb)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)});const f=window.fetch.bind(window);window.__yearCalls=[];window.fetch=async(...a)=>{let b;try{b=JSON.parse(a[1]?.body||'null')}catch{}const e=b?.method==='primary_direction'?{params:b.params,done:false}:null;if(e)window.__yearCalls.push(e);const r=await f(...a);if(e){e.status=r.status;try{e.response=await r.clone().json()}catch{}e.done=true}return r}}`});
 await ref.navigate(`${source}/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899`);
 await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:120000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-01-01 12:00:00',ad:1,zone:'+08:00',lat:'30n00',lon:'120e00',gpsLat:30,gpsLon:120,gender:1,hsys:1,zodiacal:0}});true`);
 await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-01-01 12:00:00'`,{timeout:120000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);
 await ref.waitFor(`!!document.querySelector('[data-node-key="primarydirect"] [role="tab"]')`);
 await ref.evaluate(`document.querySelector('[data-node-key="primarydirect"] [role="tab"]').click();true`);
 await ref.waitFor(`!!(${instance})&&document.querySelectorAll('.horosa-primary-direction-table tbody tr[data-row-key]').length>0`,{timeout:120000});
 await local.navigate(`${localWeb}/#chart/direction`);await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});
 await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='主限法')).click();true`);
 await local.waitFor(`document.querySelector('.pd-calc-btn')?.innerText.includes('已同步')`,{timeout:120000});
 const ri='.horosa-primary-direction-toolbar .ant-input-number-input',li='.horosa-pd-toolbar .pd-number-input';
 for(const input of ['12.4','12.5','0','-1','3001','']){
  const r=await enter(ref,ri,input),l=await enter(local,li,input);
  const value=await ref.evaluate(`(${instance}).getSelectedPdYears()`);
  const item={input,reference:r,referenceSelected:value,local:l};report.cases.push(item);console.log(JSON.stringify(item));
  if(l.before!==r.before||l.after!==String(value)||r.after!==String(value))throw Error(`desktop input ${input} differs`);
 }
 async function editSequence(page,selector){
  await enter(page,selector,'100');
  await page.evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});e.focus();e.select();return true})()`);
  await page.send('Input.dispatchKeyEvent',{type:'keyDown',key:'Backspace',code:'Backspace',windowsVirtualKeyCode:8});
  await page.send('Input.dispatchKeyEvent',{type:'keyUp',key:'Backspace',code:'Backspace',windowsVirtualKeyCode:8});
  await pause(350);
  const cleared=await page.evaluate(`document.querySelector(${JSON.stringify(selector)}).value`);
  await page.send('Input.insertText',{text:'3'});await pause(350);
  const typed=await page.evaluate(`document.querySelector(${JSON.stringify(selector)}).value`);
  await page.evaluate(`document.querySelector(${JSON.stringify(selector)}).blur();true`);await pause(350);
  const blurred=await page.evaluate(`document.querySelector(${JSON.stringify(selector)}).value`);
  return {cleared,typed,blurred};
 }
 report.editSequence={reference:await editSequence(ref,ri),local:await editSequence(local,li)};
 if(JSON.stringify(report.editSequence.reference)!==JSON.stringify(report.editSequence.local)||
   report.editSequence.local.cleared!=='1'||report.editSequence.local.typed!=='13'||report.editSequence.local.blurred!=='13')throw Error('desktop clear and continue editing differs');
 await enter(local,li,'12.5');
 report.desktopRequest=await apply(13,'.pd-calc-btn');
 report.mobile=[];
 for(const width of [320,390]){
  await local.resize(width,900);
  await touch('.mobile-filter-open-btn');
  await local.waitFor(`!!document.querySelector('[aria-label="手机主限年数"]')`);
  const field='[aria-label="手机主限年数"]';
  const value=width===320?'0':'12.5',expected=width===320?1:13;
  const entered=await enter(local,field,value);
  const metrics=await local.evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(field)}),r=e.getBoundingClientRect();return {height:r.height,width:r.width,documentWidth:document.documentElement.scrollWidth,viewport:innerWidth}})()`);
  if(entered.after!==String(expected)||metrics.height<44||metrics.documentWidth>metrics.viewport)throw Error(`mobile ${width}: input or layout mismatch`);
  const result=await apply(expected,'.drawer-submit-btn',true);
  if(result.submitHeight<44)throw Error(`mobile ${width}: submit target too small`);
  const item={width,input:value,entered,metrics,...result};report.mobile.push(item);console.log(JSON.stringify(item));
  await local.screenshot(`${output}/mobile-${width}.png`);
 }
}catch(e){report.failures.push(String(e));throw e;}
finally{await writeFile(`${output}/report.json`,JSON.stringify(report,null,2));await Promise.all([ref.close(),local.close()]);}
