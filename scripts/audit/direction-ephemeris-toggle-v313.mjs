// Compare the reference and mobile ephemeris views with transit triggers on/off.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const out='.artifacts/direction-ephemeris/toggle-v313';await mkdir(out,{recursive:true});
const ref=await new BrowserSession().open(),local=await new BrowserSession().open();
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const panel=`document.querySelector('[id$="-panel-ephemeris"]')`;
const state=`(()=>{const e=${panel}?.querySelector('input[type=checkbox]');const k=Object.keys(e||{}).find(x=>x.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const s=f.stateNode;if(s?.state?.startDate!==undefined&&s.state.includeTransits!==undefined)return s.state}return null})()`;
const setDate=(selector,value)=>`(()=>{const e=${selector};Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,${JSON.stringify(value)});e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`;
const start='2026-10-29',end='2026-11-08';
const tabs=['事件','行运触发','每日位置','升落现象'];const tableCount={'事件':4,'行运触发':1,'每日位置':1,'升落现象':3};
const tabKeys={'事件':'events','行运触发':'transits','每日位置':'daily','升落现象':'visibility'};
const tables=root=>`(()=>[...${root}.querySelectorAll('table')].map(t=>({head:[...t.querySelectorAll('thead th')].map(x=>x.innerText.trim()),rows:[...t.querySelectorAll('tbody tr')].map(r=>[...r.cells].map(c=>c.innerText.trim()))})).filter(t=>t.head.length))()`;
const trace=`(()=>{const original=window.fetch.bind(window);window.__ephReqs=[];window.fetch=async(...args)=>{let body;try{body=JSON.parse(args[1]?.body||'{}')}catch{};const rec=body?.endpoint==='astroextra/ephemeris'?{params:body.params,done:false}:null;if(rec)window.__ephReqs.push(rec);try{return await original(...args)}finally{if(rec)rec.done=true}}})()`;
const report=[];
async function settledLocal(enabled){
 await local.evaluate(`([...document.querySelectorAll('[aria-label="星历视图"] button')].find(e=>e.innerText.trim()==='事件')).click();true`);
 await local.waitFor(`(()=>{const r=window.__ephReqs?.at(-1);return r?.done&&r.params.startDate===${JSON.stringify(start)}&&r.params.endDate===${JSON.stringify(end)}&&r.params.includeTransits===${enabled}&&document.querySelector('[aria-label="行运触发本命"]')?.checked===${enabled}&&!!document.querySelector('table[aria-label="入座"]')&&![...document.querySelectorAll('[aria-label="星历"] [role=status]')].some(e=>e.textContent.includes('正在计算'))})()`,{timeout:90000});
}
async function settled(enabled){
 try{
  await Promise.all([
   ref.waitFor(`${state}?.includeTransits===${enabled}&&!${state}.loading&&${state}.requestKey?.includes(${JSON.stringify(`|${start}|${end}|${enabled?1:0}|`)})`,{timeout:90000}),
   settledLocal(enabled)
  ]);
 }catch(error){
  console.log(JSON.stringify({diagnostic:await local.evaluate(`({requests:window.__ephReqs?.map(x=>({start:x.params.startDate,end:x.params.endDate,enabled:x.params.includeTransits,done:x.done})),inputs:[...document.querySelectorAll('[aria-label="星历"] input')].map(e=>({label:e.getAttribute('aria-label'),value:e.value,checked:e.checked})),status:[...document.querySelectorAll('[aria-label="星历"] [role=status]')].map(e=>e.innerText),tables:document.querySelectorAll('table[aria-label="入座"]').length})`)}));
  throw error;
 }
}
async function capture(stage){
 const item={stage,reference:{},local:{}};
 for(const tab of tabs){
  await ref.evaluate(`([...${panel}.querySelectorAll('[role=tab]')].find(e=>e.innerText.trim()===${JSON.stringify(tab)})).click();true`);
  await local.evaluate(`([...document.querySelectorAll('[aria-label="星历视图"] button')].find(e=>e.innerText.trim()===${JSON.stringify(tab)})).click();true`);
  await ref.waitFor(`${state}?.viewTab===${JSON.stringify(tabKeys[tab])}&&!!${panel}.querySelector('[id$="-panel-${tabKeys[tab]}"] table')`);
  await pause(150);
  item.reference[tab]=(await ref.evaluate(tables(`${panel}.querySelector('[id$="-panel-${tabKeys[tab]}"]')`))).slice(-tableCount[tab]);
  item.local[tab]=(await local.evaluate(tables(`document.querySelector('[aria-label="星历"]')`))).slice(-tableCount[tab]);
 }
 report.push(item);
 for(const tab of tabs){
  const a=item.reference[tab],b=item.local[tab];
  const equal=JSON.stringify(a)===JSON.stringify(b);
  console.log(JSON.stringify({stage,tab,equal,reference:a.map(t=>t.rows.length),local:b.map(t=>t.rows.length)}));
  if(!equal)throw Error(`${stage}/${tab}: 双端表格不一致`);
 }
}
async function touch(selector){
 const point=await local.evaluate(`(()=>{const e=${selector};if(!e)throw Error('missing touch target');e.scrollIntoView({block:'center',inline:'center'});const r=e.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()`);
 await local.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
 await local.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
}
try{
 const build=await (await fetch('http://127.0.0.1:8003/build-info.json')).json();
 if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference version');
 const profile={id:'ephemeris-v313-audit',name:'星历对照',gender:'male',date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
 await local.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin==='http://127.0.0.1:5223'){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)});}`});
 await local.send('Page.addScriptToEvaluateOnNewDocument',{source:trace});
 await ref.navigate('http://127.0.0.1:8003/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899');
 await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:90000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-01-01 12:00:00',ad:1,zone:'+08:00',lat:'30n00',lon:'120e00',gpsLat:30,gpsLon:120,gender:1,hsys:1,zodiacal:0}});true`);
 await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-01-01 12:00:00'`,{timeout:90000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);
 await ref.waitFor(`!!document.querySelector('[data-node-key="ephemeris"] [role="tab"]')`);
 await ref.evaluate(`document.querySelector('[data-node-key="ephemeris"] [role="tab"]').click();true`);
 await ref.waitFor(`!!${state}&&!${state}.loading`,{timeout:120000});
 await ref.evaluate(setDate(`${panel}.querySelectorAll('input[type=date]')[0]`,start));
 await ref.evaluate(setDate(`${panel}.querySelectorAll('input[type=date]')[1]`,end));
 await local.navigate('http://127.0.0.1:5223/#chart/direction');
 await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:90000});
 await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='星历')).click();true`);
 await local.waitFor(`!!document.querySelector('table[aria-label="入座"]')&&![...document.querySelectorAll('[aria-label="星历"] [role=status]')].some(e=>e.textContent.includes('正在计算'))`,{timeout:120000});
 await local.evaluate(setDate(`document.querySelector('[aria-label="星历开始日期"]')`,start));
 await local.evaluate(setDate(`document.querySelector('[aria-label="星历结束日期"]')`,end));
 await settled(true);await capture('on');
 await ref.evaluate(`${panel}.querySelector('input[type=checkbox]').click();true`);
 await local.evaluate(`document.querySelector('[aria-label="行运触发本命"]').click();true`);
 await settled(false);await capture('off');
 await ref.evaluate(`document.querySelector('[data-node-key="returntimeline"] [role="tab"]').click();true`);
 await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='回归轴')).click();true`);
 await ref.evaluate(`document.querySelector('[data-node-key="ephemeris"] [role="tab"]').click();true`);
 await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='星历')).click();true`);
 await Promise.all([ref.waitFor(`!!${state}&&!${state}.loading`,{timeout:120000}),local.waitFor(`!!document.querySelector('[aria-label="星历开始日期"]')`,{timeout:120000})]);
 const reopen={stage:'reopen',reference:await ref.evaluate(`({start:${state}.startDate,end:${state}.endDate,enabled:${state}.includeTransits,tab:${state}.viewTab})`),local:await local.evaluate(`({start:document.querySelector('[aria-label="星历开始日期"]').value,end:document.querySelector('[aria-label="星历结束日期"]').value,enabled:document.querySelector('[aria-label="行运触发本命"]').checked,tab:${JSON.stringify(tabKeys)}[document.querySelector('[aria-label="星历视图"] [aria-pressed="true"]')?.innerText.trim()]})`)};
 report.push(reopen);console.log(JSON.stringify(reopen));
 if(JSON.stringify(reopen.reference)!==JSON.stringify(reopen.local))throw Error('切换技法后星历设置或区间未保持一致');
 await settled(false);
 await ref.evaluate(`${panel}.querySelector('input[type=checkbox]').click();true`);
 await local.evaluate(`document.querySelector('[aria-label="行运触发本命"]').click();true`);
 await settled(true);await capture('on-again');
 for(const [width,enabled] of [[320,false],[390,true]]){
  await local.resize(width,844);
  await local.waitFor(`!!document.querySelector('[aria-label="手机星历"] [aria-label="星历开始日期"]')`,{timeout:120000});
  await touch(`document.querySelector('[aria-label="行运触发本命"]')`);
  await settledLocal(enabled);
  const mobileButton=name=>`[...document.querySelectorAll('.mobile-ribbon-scroll button')].find(e=>e.textContent.trim()===${JSON.stringify(name)})`;
  await touch(mobileButton('回归轴'));await touch(mobileButton('星历'));
  await local.waitFor(`document.querySelector('[aria-label="星历开始日期"]')?.value===${JSON.stringify(start)}&&document.querySelector('[aria-label="星历结束日期"]')?.value===${JSON.stringify(end)}&&document.querySelector('[aria-label="行运触发本命"]')?.checked===${enabled}`,{timeout:120000});
  const mobile=await local.evaluate(`({width:innerWidth,page:document.documentElement.scrollWidth,start:document.querySelector('[aria-label="星历开始日期"]').value,end:document.querySelector('[aria-label="星历结束日期"]').value,enabled:document.querySelector('[aria-label="行运触发本命"]').checked,tab:document.querySelector('[aria-label="星历视图"] [aria-pressed="true"]')?.innerText.trim()})`);
  report.push({stage:`mobile-${width}`,local:mobile});console.log(JSON.stringify({stage:`mobile-${width}`,local:mobile}));
  await local.screenshot(`${out}/mobile-${width}.png`);
  if(mobile.page>width||mobile.tab!=='事件')throw Error(`${width}px 星历切换或页面边界异常`);
 }
}finally{await writeFile(`${out}/report.json`,JSON.stringify(report,null,2));await Promise.all([ref.close(),local.close()]);}
