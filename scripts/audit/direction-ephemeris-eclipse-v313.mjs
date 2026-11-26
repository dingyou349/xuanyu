// Exercise the actual setting in both web UIs, including solar and lunar eclipses.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';

const out='.artifacts/direction-ephemeris/eclipse-v313';await mkdir(out,{recursive:true});
const ref=await new BrowserSession().open(),local=await new BrowserSession().open();
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const panel=`document.querySelector('[id$="-panel-ephemeris"]')`;
const state=`(()=>{const e=${panel}?.querySelector('input[type=checkbox]');const k=Object.keys(e||{}).find(x=>x.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const s=f.stateNode;if(s?.state?.startDate!==undefined&&s.state.includeTransits!==undefined)return s.state}return null})()`;
const setDate=(selector,value)=>`(()=>{const e=${selector};Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,${JSON.stringify(value)});e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`;
const trace=`(()=>{const original=window.fetch.bind(window);window.__ephReqs=[];window.fetch=async(...args)=>{let body;try{body=JSON.parse(args[1]?.body||'{}')}catch{};const rec=body?.endpoint==='astroextra/ephemeris'?{params:body.params,done:false}:null;if(rec)window.__ephReqs.push(rec);try{return await original(...args)}finally{if(rec)rec.done=true}}})()`;
const tables=root=>`(()=>[...${root}.querySelectorAll('table')].map(t=>({head:[...t.querySelectorAll('thead th')].map(x=>x.innerText.trim()),rows:[...t.querySelectorAll('tbody tr')].map(r=>[...r.cells].map(c=>c.innerText.trim()))})).filter(t=>t.head.length))()`;
const tabs=[['事件','events',4],['行运触发','transits',1],['每日位置','daily',1],['升落现象','visibility',3]];
const localChoice=mode=>`document.querySelector('[role=dialog][aria-label="星盘设置"] input[value=${mode}]')`;
const report=[];

async function settled(start,end,mode){
 try{
  await Promise.all([
   ref.waitFor(`${state}&&!${state}.loading&&${state}.requestKey?.includes(${JSON.stringify(`|${start}|${end}|0|${mode==='max'?'':mode}`)})`,{timeout:90000}),
   local.waitFor(`(()=>{const r=window.__ephReqs?.at(-1);return r?.done&&r.params.startDate===${JSON.stringify(start)}&&r.params.endDate===${JSON.stringify(end)}&&r.params.includeTransits===false&&(r.params.eclipseTimeMode||'max')===${JSON.stringify(mode)}&&!!document.querySelector('[aria-label="星历"] table')&&![...document.querySelectorAll('[aria-label="星历"] [role=status]')].some(e=>e.textContent.includes('正在计算'))})()`,{timeout:90000})
  ]);
 }catch(error){
  console.log(JSON.stringify({diagnostic:{reference:await ref.evaluate(`({state:${state},stored:localStorage.getItem('horosa.chart.classicalGlobals.v1')})`),local:await local.evaluate(`({requests:window.__ephReqs?.slice(-5),status:[...document.querySelectorAll('[aria-label="星历"] [role=status],[aria-label="星历"] [role=alert]')].map(e=>e.innerText),stored:localStorage.getItem('horosa.chart.classicalGlobals.v1')})`)}}));throw error;
 }
}
async function range(start,end){
 for(const [browser,first,last] of [[ref,`${panel}.querySelectorAll('input[type=date]')[0]`,`${panel}.querySelectorAll('input[type=date]')[1]`],[local,`document.querySelector('[aria-label="星历开始日期"]')`,`document.querySelector('[aria-label="星历结束日期"]')`]]){
  await browser.evaluate(setDate(first,start));await browser.evaluate(setDate(last,end));
 }
}
async function settings(mode){
 await ref.evaluate(`([...document.querySelectorAll('button')].find(e=>e.innerText.trim()==='设置')).click();true`);
 await ref.waitFor(`!!document.querySelector('[role=menuitem][data-menu-id$="selectchartdisplay"]')`);
 await ref.evaluate(`document.querySelector('[role=menuitem][data-menu-id$="selectchartdisplay"]').click();true`);
 await ref.waitFor(`!![...document.querySelectorAll('.horosa-terms-cell')].find(e=>e.textContent.includes('食时刻口径（星历食相表）'))`);
 await local.evaluate(`document.querySelector('[aria-label="星运工具（桌面）"]').click();true`);
 await local.waitFor(`!![...document.querySelectorAll('button')].find(e=>e.textContent.trim()==='显示与样式')`);
 await local.evaluate(`([...document.querySelectorAll('button')].find(e=>e.textContent.trim()==='显示与样式')).click();true`);
 await local.waitFor(`!!document.querySelector('[role=dialog][aria-label="星盘设置"] [role=radiogroup][aria-label="食时刻口径（星历食相表）"]')`);
 const refInput=`[...document.querySelectorAll('.horosa-terms-cell')].find(e=>e.textContent.includes('食时刻口径（星历食相表）')).querySelector('input[value=${mode}]')`;
 const localInput=localChoice(mode);
 await ref.evaluate(`(()=>{const e=${refInput};e.scrollIntoView({block:'center'});e.click();return true})()`);
 await local.evaluate(`(()=>{const e=${localInput};e.scrollIntoView({block:'center'});e.click();return true})()`);
 await Promise.all([ref.waitFor(`${refInput}.checked`),local.waitFor(`${localInput}.checked`)]);
 const saved=await Promise.all([ref,local].map(b=>b.evaluate(`JSON.parse(localStorage.getItem('horosa.chart.classicalGlobals.v1')).eclipseTimeMode`)));
 if(saved.some(value=>value!==mode))throw Error(`Mode was not persisted: ${saved}`);
 if(mode==='syzygy'){await pause(300);await Promise.all([ref.screenshot(`${out}/reference-setting.png`),local.screenshot(`${out}/local-setting.png`)]);}
 await ref.evaluate(`document.querySelector('.ant-drawer-open .ant-drawer-close').click();true`);
 await local.evaluate(`document.querySelector('[role=dialog][aria-label="星盘设置"] [aria-label="关闭抽屉"]').click();true`);
}
async function capture(name,mode){
 const item={name,mode,reference:{},local:{}};
 for(const [label,key,count] of tabs){
  await ref.evaluate(`([...${panel}.querySelectorAll('[role=tab]')].find(e=>e.innerText.trim()===${JSON.stringify(label)})).click();true`);
  await local.evaluate(`([...document.querySelectorAll('[aria-label="星历视图"] button')].find(e=>e.innerText.trim()===${JSON.stringify(label)})).click();true`);
  await ref.waitFor(`${state}.viewTab===${JSON.stringify(key)}&&!!${panel}.querySelector('[id$="-panel-${key}"] table')`);
  await local.waitFor(`!!document.querySelector('[aria-label="星历视图"] [aria-pressed="true"]')`);await pause(100);
  item.reference[label]=(await ref.evaluate(tables(`${panel}.querySelector('[id$="-panel-${key}"]')`))).slice(-count);
  item.local[label]=(await local.evaluate(tables(`document.querySelector('[aria-label="星历"]')`))).slice(-count);
  const a=item.reference[label],b=item.local[label];const equal=JSON.stringify(a)===JSON.stringify(b);
  console.log(JSON.stringify({name,mode,label,equal,reference:a.map(x=>x.rows.length),local:b.map(x=>x.rows.length)}));
  if(!equal){report.push(item);throw Error(`${name}/${mode}/${label} 双端表格不一致`);}
 }
 const eclipse=item.local['事件'][3]?.rows||[];
 if(eclipse.length!==1)throw Error(`${name}/${mode} 应显示一条食相`);
 report.push(item);console.log(JSON.stringify({name,mode,eclipse:eclipse[0]}));
}
async function touch(selector){
 const point=await local.evaluate(`(()=>{const e=${selector};if(!e)throw Error('missing touch target');e.scrollIntoView({block:'center',inline:'center'});const r=e.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()`);
 await local.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});await local.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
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
 await local.navigate('http://127.0.0.1:5223/#chart/direction');
 await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:90000});
 await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='星历')).click();true`);
 await local.waitFor(`!!document.querySelector('table[aria-label="入座"]')&&![...document.querySelectorAll('[aria-label="星历"] [role=status]')].some(e=>e.textContent.includes('正在计算'))`,{timeout:120000});
 await ref.evaluate(`${panel}.querySelector('input[type=checkbox]').click();true`);
 await local.evaluate(`document.querySelector('[aria-label="行运触发本命"]').click();true`);
 for(const [name,start,end] of [['solar','2026-02-15','2026-02-19'],['lunar','2026-03-01','2026-03-05']]){
  await range(start,end);await settled(start,end,'max');await capture(name,'max');
  await settings('syzygy');await settled(start,end,'syzygy');await capture(name,'syzygy');
  await settings('max');await settled(start,end,'max');
 }
 // Use real touch at two narrow widths and verify the changed mode reaches the displayed eclipse.
 await local.evaluate(`([...document.querySelectorAll('[aria-label="星历视图"] button')].find(e=>e.innerText.trim()==='事件')).click();true`);
 for(const [width,mode,expected] of [[320,'syzygy','2026-03-03 19:37:54'],[390,'max','2026-03-03 19:33:41']]){
  await local.resize(width,844);await pause(700);
  await touch(`document.querySelector('[aria-label="星运工具（移动）"]')`);
  await local.waitFor(`!![...document.querySelectorAll('button')].find(e=>e.textContent.trim()==='显示与样式')`);
  await pause(700); // Wait for the sheet transition before dispatching a real touch.
  await touch(`[...document.querySelectorAll('button')].find(e=>e.textContent.trim()==='显示与样式')`);
  await local.waitFor(`!!(${localChoice(mode)})`);await pause(700);
  await touch(`(${localChoice(mode)}).closest('label')`);
  await local.waitFor(`(${localChoice(mode)}).checked`);await pause(300);
  await local.screenshot(`${out}/mobile-${width}-setting.png`);
  await touch(`document.querySelector('[role=dialog][aria-label="星盘设置"] [aria-label="关闭抽屉"]')`);
  await local.waitFor(`(()=>{const r=window.__ephReqs?.at(-1);return r?.done&&(r.params.eclipseTimeMode||'max')===${JSON.stringify(mode)}&&!!document.querySelector('table[aria-label="食相"]')&&document.querySelector('table[aria-label="食相"]').innerText.includes(${JSON.stringify(expected)})})()`,{timeout:90000});
  const mobile=await local.evaluate(`({width:innerWidth,page:document.documentElement.scrollWidth,stored:JSON.parse(localStorage.getItem('horosa.chart.classicalGlobals.v1')).eclipseTimeMode,eclipse:document.querySelector('table[aria-label="食相"]').innerText})`);
  report.push({name:`mobile-${width}`,mode,...mobile});console.log(JSON.stringify({name:`mobile-${width}`,mode,...mobile}));
  if(mobile.page>width||mobile.stored!==mode)throw Error(`${width}px 设置或页面边界异常`);
  await pause(700); // Let the sheet overlay finish closing before the next touch.
 }
}finally{await writeFile(`${out}/browser.json`,JSON.stringify(report,null,2));await Promise.all([ref.close(),local.close()]);}
