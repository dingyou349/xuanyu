// Diagnose User time-key editing against the installed Windows page.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const source=process.env.HOROSA_REFERENCE_WEB||'http://127.0.0.1:8003';
const api=process.env.HOROSA_REFERENCE_API||'http://127.0.0.1:8899';
const web=process.env.HOROSA_CUSTOM_WEB||'http://127.0.0.1:5332';
const out=process.env.HOROSA_CUSTOM_OUT||'G:/CodexTemp/horosa-progressions-verify/primary-custom-key-input-v313';
const profile={id:'pd-custom-key-v313',name:'时钥输入对照',gender:'male',date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const instance=`(()=>{const e=document.querySelector('.horosa-primary-direction-toolbar');const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return)if(f.stateNode?.getSelectedPdTimeKeyCustom)return f.stateNode;return null})()`;
const ref=await new BrowserSession().open(),local=await new BrowserSession().open();
const report={cases:[],failures:[]};await mkdir(out,{recursive:true});
async function enter(page,selector,value,individual=false){
 await page.evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});if(!e)throw Error('missing rate input');e.focus();e.select();return true})()`);
 if(value==='')await page.send('Input.dispatchKeyEvent',{type:'keyDown',key:'Backspace',code:'Backspace',windowsVirtualKeyCode:8});
 else for(const part of individual?[...value]:[value]){await page.send('Input.insertText',{text:part});await pause(80);}
 await pause(250);const before=await page.evaluate(`document.querySelector(${JSON.stringify(selector)}).value`);
 await page.evaluate(`document.querySelector(${JSON.stringify(selector)}).blur();true`);await pause(350);
 return {before,after:await page.evaluate(`document.querySelector(${JSON.stringify(selector)}).value`)};
}
async function press(page,selector,key,code){
 await page.evaluate(`document.querySelector(${JSON.stringify(selector)}).focus();true`);
 await page.send('Input.dispatchKeyEvent',{type:'keyDown',key,code:key,windowsVirtualKeyCode:code});await pause(250);
 return page.evaluate(`document.querySelector(${JSON.stringify(selector)}).value`);
}
async function replaceDraft(page,selector,value){
 await page.evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});e.focus();e.select();return true})()`);
 await page.send('Input.insertText',{text:value});await pause(250);
 return page.evaluate(`document.querySelector(${JSON.stringify(selector)}).value`);
}
async function clearAndContinue(page,selector){
 await page.evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});e.focus();e.select();return true})()`);
 await page.send('Input.dispatchKeyEvent',{type:'keyDown',key:'Backspace',code:'Backspace',windowsVirtualKeyCode:8});await pause(250);
 const cleared=await page.evaluate(`document.querySelector(${JSON.stringify(selector)}).value`);
 await page.send('Input.insertText',{text:'3'});await pause(250);
 const typed=await page.evaluate(`document.querySelector(${JSON.stringify(selector)}).value`);
 await page.evaluate(`document.querySelector(${JSON.stringify(selector)}).blur();true`);await pause(250);
 return {cleared,typed,after:await page.evaluate(`document.querySelector(${JSON.stringify(selector)}).value`)};
}
async function clearOnly(page,selector){
 await page.evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});e.focus();e.select();return true})()`);
 await page.send('Input.dispatchKeyEvent',{type:'keyDown',key:'Backspace',code:'Backspace',windowsVirtualKeyCode:8});await pause(250);
 return page.evaluate(`document.querySelector(${JSON.stringify(selector)}).value`);
}
async function touch(selector){
 const p=await local.evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});if(!e)throw Error('missing touch target');e.scrollIntoView({block:'center',behavior:'instant'});const r=e.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,h=document.elementFromPoint(x,y);if(!h||!(h===e||e.contains(h)))throw Error('touch target obscured');return {x,y,height:r.height}})()`);
 await local.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:p.x,y:p.y}]});
 await local.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});return p;
}
async function apply(expected,button,mobile=false){
 const before=await local.evaluate('window.__customCalls.length');
 const target=mobile?await touch(button):null;
 if(!mobile)await local.evaluate(`document.querySelector(${JSON.stringify(button)}).click();true`);
 await local.waitFor(`window.__customCalls.slice(${before}).some(e=>e.done)&&document.querySelector('.pd-calc-btn')?.innerText.includes('已同步')`,{timeout:120000});
 const call=await local.evaluate(`window.__customCalls.slice(${before}).findLast(e=>e.done)`),value=call.params.pdTimeKeyCustom;
 if(call.status!==200||call.response?.ResultCode!==0||call.params.pdTimeKey!=='User'||(value??null)!==expected)throw Error(`rate request mismatch: ${value} expected ${expected}`);
 const response=await fetch(`${api}/predict/pd`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(call.params),signal:AbortSignal.timeout(120000)});
 const original=await response.json(),a=original.pd,b=call.response?.Result?.pd||call.response?.Result?.pdlist;
 if(!response.ok||!Array.isArray(a)||!Array.isArray(b)||a.length!==b.length||a.some((row,i)=>row.length!==b[i].length||Math.abs(Number(row[0])-Number(b[i][0]))>1e-7||row.slice(1).some((x,j)=>x!==b[i][j+1])))throw Error(`rate ${expected}: event rows differ`);
 return {custom:value??null,customSent:value!==undefined,rows:b.length,status:call.status,...(target?{submitHeight:target.height}:{})};
}
try{
 const build=await(await fetch(`${source}/build-info.json`)).json();if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference version');
 await local.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)});const f=window.fetch.bind(window);window.__customCalls=[];window.fetch=async(...a)=>{let b;try{b=JSON.parse(a[1]?.body||'null')}catch{}const e=b?.method==='primary_direction'?{params:b.params,done:false}:null;if(e)window.__customCalls.push(e);const r=await f(...a);if(e){e.status=r.status;try{e.response=await r.clone().json()}catch{}e.done=true}return r}}`});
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
 // The reference Ant Design list virtualizes its last option; select User via its own change handler.
 await ref.evaluate(`(${instance}).handlePdTimeKeyChange('User');true`);
 await local.evaluate(`(()=>{const group=[...document.querySelectorAll('.horosa-pd-toolbar .pd-tool-group')].find(e=>e.querySelector('label')?.innerText.trim()==='度数Key'),e=group?.querySelector('select');if(!e)throw Error('missing key selector');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,'User');e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
 const ri='.horosa-primary-direction-toolbar .ant-input-number-input',li='[aria-label="主限自定义时钥每年度数"]';
 await ref.waitFor(`document.querySelectorAll(${JSON.stringify(ri)}).length===2`);await local.waitFor(`!!document.querySelector(${JSON.stringify(li)})`);
 const refInitial=await clearAndContinue(ref,ri),localInitial=await clearAndContinue(local,li);
 report.initialContinued={reference:refInitial,local:localInitial,selected:await ref.evaluate(`(${instance}).getSelectedPdTimeKeyCustom()`)};
 if(JSON.stringify(refInitial)!==JSON.stringify(localInitial)||refInitial.cleared!==''||report.initialContinued.selected!==3)throw Error('initial clear and continue differs');
 for(const [input,individual] of [['2.5',false],['0.25',true],['0.005',false],['0.0001',false],['0',false],['-1',false],['31',false],['',false]]){
  const reference=await enter(ref,ri,input,individual),actual=await enter(local,li,input,individual);
  const selected=await ref.evaluate(`(${instance}).getSelectedPdTimeKeyCustom()`);
  const item={input,individual,reference,selected,local:actual};report.cases.push(item);console.log(JSON.stringify(item));
  if(reference.before!==actual.before||reference.after!==actual.after)throw Error(`rate input ${input} differs`);
  if(input==='0.005'||input==='31'||input===''){
   item.calculation=await apply(selected,'.pd-calc-btn');
  }
 }
 await enter(ref,ri,'2.5');await enter(local,li,'2.5');
 const refUp=await press(ref,ri,'ArrowUp',38),localUp=await press(local,li,'ArrowUp',38);
 const refDown=await press(ref,ri,'ArrowDown',40),localDown=await press(local,li,'ArrowDown',40);
 report.arrows={reference:[refUp,refDown],local:[localUp,localDown]};
 if(JSON.stringify(report.arrows.reference)!==JSON.stringify(report.arrows.local))throw Error('arrow-key rate differs');
 report.invalidSteps=[];
 for(const [draft,key,code] of [['31','ArrowDown',40],['0','ArrowUp',38],['-','ArrowUp',38]]){
  const refDraft=await replaceDraft(ref,ri,draft),localDraft=await replaceDraft(local,li,draft);
  const reference=await press(ref,ri,key,code),actual=await press(local,li,key,code);
  report.invalidSteps.push({draft,reference,local:actual});
  if(refDraft!==localDraft||reference!==actual)throw Error(`arrow after ${draft} differs`);
 }
 const refContinued=await clearAndContinue(ref,ri),localContinued=await clearAndContinue(local,li);
 report.continued={reference:refContinued,local:localContinued,selected:await ref.evaluate(`(${instance}).getSelectedPdTimeKeyCustom()`)};
 if(JSON.stringify(refContinued)!==JSON.stringify(localContinued)||report.continued.selected!==13)throw Error('clear and continue differs');
 report.continued.calculation=await apply(13,'.pd-calc-btn');
 const refEmpty=await enter(ref,ri,''),localEmpty=await enter(local,li,'');
 if(JSON.stringify(refEmpty)!==JSON.stringify(localEmpty))throw Error('clear after 13 differs');
 report.continued.empty=await apply(null,'.pd-calc-btn');
 const refBlank=await clearOnly(ref,ri),localBlank=await clearOnly(local,li);
 const refBlankUp=await press(ref,ri,'ArrowUp',38),localBlankUp=await press(local,li,'ArrowUp',38);
 report.emptyArrow={reference:[refBlank,refBlankUp],local:[localBlank,localBlankUp]};
 if(JSON.stringify(report.emptyArrow.reference)!==JSON.stringify(report.emptyArrow.local))throw Error('arrow from empty differs');
 await enter(ref,ri,'');await enter(local,li,'');
 await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='主限法盘')).click();true`);
 await local.waitFor(`!!document.querySelector('[aria-label="自定义每年度数"]')`,{timeout:120000});
 report.dateChart=await local.evaluate(`(()=>({rate:document.querySelector('[aria-label="自定义每年度数"]').value,buttons:[...document.querySelectorAll('button')].filter(e=>['已同步','重新计算'].includes(e.textContent.trim())).map(e=>({text:e.textContent.trim(),disabled:e.disabled}))}))()`);
 if(report.dateChart.rate!=='1.00'||!report.dateChart.buttons.some(e=>e.text==='已同步'&&e.disabled))throw Error('date chart did not retain default-rate synchronization');
 await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='主限法')).click();true`);
 await local.waitFor(`document.querySelector('.pd-calc-btn')?.innerText.includes('已同步')`,{timeout:120000});
 report.mobile=[];
 for(const width of [320,390]){
  await local.resize(width,900);await touch('.mobile-filter-open-btn');
  await local.waitFor(`!!document.querySelector('[aria-label="手机主限自定义时钥每年度数"]')`);
  const field='[aria-label="手机主限自定义时钥每年度数"]',input=width===320?'0':'2.5',expected=width===320?0.001:2.5;
  const entered=await enter(local,field,input);
  const metrics=await local.evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(field)}),r=e.getBoundingClientRect();return {height:r.height,documentWidth:document.documentElement.scrollWidth,viewport:innerWidth}})()`);
  if(Number(entered.after)!==expected||metrics.height<44||metrics.documentWidth>metrics.viewport)throw Error(`mobile rate ${width} failed`);
  const result=await apply(expected,'.drawer-submit-btn',true);if(result.submitHeight<44)throw Error('small submit target');
  const item={width,input,entered,metrics,...result};report.mobile.push(item);console.log(JSON.stringify(item));await local.screenshot(`${out}/mobile-${width}.png`);
 }
}catch(e){
 report.failures.push(String(e));
 report.diagnostics=await ref.evaluate(`({url:location.href,ready:document.readyState,text:document.body?.innerText?.slice(0,2000),html:document.body?.innerHTML?.slice(0,1200)})`).catch(()=>null);
 report.browserErrors=ref.events.filter(e=>e.method==='Runtime.exceptionThrown'||e.method==='Log.entryAdded').slice(-8);
 throw e;
}
finally{await writeFile(`${out}/report.json`,JSON.stringify(report,null,2));await Promise.all([ref.close(),local.close()]);}
