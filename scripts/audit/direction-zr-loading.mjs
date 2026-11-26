// Hold ZR requests to compare old-row visibility while changing the base point.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const out='.artifacts/direction-zr/loading';await mkdir(out,{recursive:true});
const ref=await new BrowserSession().open(),local=await new BrowserSession().open();
const report=[];
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const refPanel=`document.querySelector('[id$="-panel-zodialrelease"]')`;
const refState=`(()=>{const e=${refPanel}?.querySelector('.ant-tree-treenode');const k=Object.keys(e||{}).find(x=>x.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const s=f.stateNode;if(s?.state?.basePoint&&Array.isArray(s.state.list))return s.state}return null})()`;
const refRows=`[...${refPanel}.querySelectorAll('.ant-tree-treenode:not([aria-hidden]) .ant-tree-title')].map(e=>e.textContent.replace(/\\s/g,''))`;
const localRows=`[...document.querySelectorAll('.zr-tree .zr-node')].map(e=>e.textContent.replace(/\\s/g,''))`;
const gate=`(()=>{const original=window.fetch.bind(window);window.__zrWait=false;window.__zrQueue=[];window.__releaseZR=()=>{window.__zrWait=false;window.__zrQueue.splice(0).forEach(f=>f())};window.fetch=async(...args)=>{const [url,opts]=args;if(window.__zrWait&&(/\\/predict\\/zr(?:\\?|$)/.test(String(url))||String(opts?.body||'').includes('zr-level')))await new Promise(resolve=>window.__zrQueue.push(resolve));return original(...args)}})()`;
async function state(stage){
 const source=await ref.evaluate(`({rows:${refRows},busy:${refState}?.updating,held:window.__zrQueue.length})`);
 const actual=await local.evaluate(`({rows:${localRows},status:document.querySelector('.zr-periods [role=status]')?.innerText||'',held:window.__zrQueue.length})`);
 report.push({stage,source,actual});console.log(JSON.stringify({stage,source,actual}));return {source,actual};
}
try{
 await Promise.all([ref.send('Page.addScriptToEvaluateOnNewDocument',{source:gate}),local.send('Page.addScriptToEvaluateOnNewDocument',{source:gate})]);
 await ref.navigate('http://127.0.0.1:8000/?srv=http%3A%2F%2F127.0.0.1%3A19994&chartSrv=http%3A%2F%2F127.0.0.1%3A18899');
 await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:90000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-01-01 12:00:00',ad:1,zone:'+08:00',lat:'30n00',lon:'120e00',gpsLat:30,gpsLon:120,gender:1,hsys:1,zodiacal:0}});true`);
 await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-01-01 12:00:00'`,{timeout:90000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);
 await ref.waitFor(`!!document.querySelector('[data-node-key="zodialrelease"] [role="tab"]')`);
 await ref.evaluate(`document.querySelector('[data-node-key="zodialrelease"] [role="tab"]').click();true`);
 await ref.waitFor(`!!${refPanel}?.querySelector('.ant-tree-treenode')`,{timeout:120000});
 await local.navigate('http://127.0.0.1:5202/#chart/direction');
 await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:90000});
 await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='黄道星释')).click();true`);
 await local.waitFor(`!!document.querySelector('.zr-tree [data-zr-level="1"] .zr-toggle')&&!document.querySelector('.zr-periods [role="status"]')`,{timeout:120000});
 await ref.waitFor(`${refState}&&!${refState}.updating&&${refState}.list?.[0]?.sublevel?.length>0`,{timeout:120000});
 const initial=await state('initial');
 await Promise.all([ref.evaluate(`window.__zrWait=true;true`),local.evaluate(`window.__zrWait=true;true`)]);
 await ref.evaluate(`([...${refPanel}.querySelectorAll('input[type=radio]')].find(e=>e.value==='Aries')).click();true`);
 await local.evaluate(`document.querySelector('.zr-radio input[value="Aries"]').click();true`);
 await Promise.all([ref.waitFor(`window.__zrQueue.length>0`),local.waitFor(`window.__zrQueue.length>0`)]);await pause(200);
 const pending=await state('pending-Aries');
 await ref.screenshot(`${out}/reference-pending.png`);await local.screenshot(`${out}/local-pending.png`);
 if(JSON.stringify(pending.source.rows)!==JSON.stringify(initial.source.rows)||JSON.stringify(pending.actual.rows)!==JSON.stringify(initial.actual.rows))throw Error('更新中未保留上次期表');
 await Promise.all([ref.evaluate(`window.__releaseZR();true`),local.evaluate(`window.__releaseZR();true`)]);
 await ref.waitFor(`${refState}?.basePoint==='Aries'&&!${refState}.updating&&${refState}.list?.[0]?.sign==='Aries'&&${refState}.list?.[0]?.sublevel?.length>0`,{timeout:120000});
 await local.waitFor(`document.querySelector('[data-zr-level="1"]')?.getAttribute('data-zr-sign')==='Aries'&&!!document.querySelector('.zr-tree [data-zr-level="1"] .zr-toggle')&&!document.querySelector('.zr-periods [role="status"]')`,{timeout:120000});
 const done=await state('completed-Aries');
 if(JSON.stringify(done.source.rows)!==JSON.stringify(done.actual.rows))throw Error('完成后期表不一致');
 for(const [width,point] of [[320,'Taurus'],[390,'Gemini']]){
  await local.resize(width,844);
  const previous=await local.evaluate(localRows);
  await local.evaluate(`window.__zrWait=true;true`);
  const touch=await local.evaluate(`(()=>{const e=document.querySelector('.zr-radio input[value="${point}"]');e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()`);
  await local.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[touch]});
  await local.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await local.waitFor(`window.__zrQueue.length>0`);
  await local.evaluate(`document.querySelector('.zr-periods [role=status]').scrollIntoView({block:'center'});true`);
  await pause(200);
  const mobile=await local.evaluate(`(()=>{const e=document.querySelector('.zr-periods [role=status]'),r=e.getBoundingClientRect();return {rows:${localRows},status:e.innerText,width:innerWidth,page:document.documentElement.scrollWidth,statusLeft:r.left,statusRight:r.right}})()`);
  report.push({stage:`mobile-${width}`,actual:mobile});console.log(JSON.stringify({stage:`mobile-${width}`,actual:mobile}));
  await local.screenshot(`${out}/local-pending-${width}.png`);
  if(JSON.stringify(mobile.rows)!==JSON.stringify(previous)||!mobile.status.includes('更新')||mobile.page>width||mobile.statusLeft<0||mobile.statusRight>width)throw Error(`${width}px 更新期间显示异常`);
  await local.evaluate(`window.__releaseZR();true`);
  await local.waitFor(`document.querySelector('[data-zr-level="1"]')?.getAttribute('data-zr-sign')==='${point}'&&!document.querySelector('.zr-periods [role="status"]')`,{timeout:120000});
 }
}finally{await writeFile(`${out}/report.json`,JSON.stringify(report,null,2));await Promise.all([ref.close(),local.close()]);}
