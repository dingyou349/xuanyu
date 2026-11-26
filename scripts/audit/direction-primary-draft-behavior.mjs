// Compare applied results while editing and reverting primary-direction settings.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const out='.artifacts/direction-sky/table-draft';await mkdir(out,{recursive:true});
const ref=await new BrowserSession().open(),local=await new BrowserSession().open();
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const report=[];
const snap=source=>`(()=>{const root=document.querySelector('${source?'.horosa-primary-direction-table':'.horosa-pd-pixel-table'}');const rows=[...root.querySelectorAll('${source?'tbody tr[data-row-key]':'tbody tr'}')].filter(e=>e.cells.length>5);const toolbar=document.querySelector('${source?'.horosa-primary-direction-toolbar':'.horosa-pd-toolbar'}');const buttons=[...toolbar.querySelectorAll('button')].map(e=>({text:e.innerText.trim(),disabled:e.disabled}));return {count:rows.length,dates:rows.map(e=>e.cells[5].innerText.trim()),total:document.querySelector('${source?'.ant-pagination-total-text':'.total-counter'}')?.innerText,buttons,years:toolbar.querySelector('${source?'.ant-input-number-input':'.pd-number-input'}')?.value,actionDisabled:${source?'null':'rows[0]?.querySelector(".pd-event-action")?.disabled'}}})()`;
async function snapshot(stage){
 await pause(300);let source=await ref.evaluate(snap(true)),actual=await local.evaluate(snap(false));
 report.push({stage,source,actual});console.log(JSON.stringify({stage,source,actual}));
 if(source.count<1||source.count!==actual.count||source.total!==actual.total||source.years!==actual.years||JSON.stringify(source.dates)!==JSON.stringify(actual.dates)||JSON.stringify(source.buttons)!==JSON.stringify(actual.buttons))throw Error(`${stage}: 年表或同步状态不一致`);
 const unsynced=source.buttons.at(-1)?.text==='重新计算';
 if(actual.actionDisabled!==unsynced)throw Error(`${stage}: 事件操作的同步状态不正确`);
}
async function input(browser,selector,text){
 const p=await browser.evaluate(`(()=>{let r=document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`);
 await browser.send('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,...p});await browser.send('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,...p});
 await browser.send('Input.dispatchKeyEvent',{type:'keyDown',key:'a',code:'KeyA',windowsVirtualKeyCode:65,modifiers:2});await browser.send('Input.dispatchKeyEvent',{type:'keyUp',key:'a',code:'KeyA',windowsVirtualKeyCode:65,modifiers:2});
 for(const c of text)await browser.send('Input.insertText',{text:c});
 await browser.send('Input.dispatchKeyEvent',{type:'keyDown',key:'Tab',code:'Tab',windowsVirtualKeyCode:9});await browser.send('Input.dispatchKeyEvent',{type:'keyUp',key:'Tab',code:'Tab',windowsVirtualKeyCode:9});
}
try{
 await ref.navigate('http://127.0.0.1:8000/?srv=http%3A%2F%2F127.0.0.1%3A19994&chartSrv=http%3A%2F%2F127.0.0.1%3A18899');
 await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:90000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-01-01 12:00:00',ad:1,zone:'+08:00',lat:'30n00',lon:'120e00',gpsLat:30,gpsLon:120,gender:1,hsys:1,zodiacal:0}});true`);
 await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-01-01 12:00:00'`,{timeout:90000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);
 await ref.waitFor(`!!document.querySelector('[data-node-key="primarydirect"] [role="tab"]')`);
 await ref.evaluate(`document.querySelector('[data-node-key="primarydirect"] [role="tab"]').click();true`);
 await ref.waitFor(`document.querySelectorAll('.horosa-primary-direction-table tbody tr[data-row-key]').length>0`,{timeout:120000});
 await local.navigate('http://127.0.0.1:5202/#chart/direction');
 await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:90000});
 await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(x=>x.textContent.trim()==='主限法')).click();true`);
 await local.waitFor(`!!document.querySelector('[data-event-lane] title')`,{timeout:120000});
 await snapshot('initial');
 await input(ref,'.horosa-primary-direction-toolbar .ant-input-number-input','120');await input(local,'.pd-number-input','120');await snapshot('years-120');
 await input(ref,'.horosa-primary-direction-toolbar .ant-input-number-input','100');await input(local,'.pd-number-input','100');await snapshot('years-reverted');
 await ref.evaluate(`([...document.querySelectorAll('.horosa-primary-direction-toolbar label')].find(e=>e.innerText.trim()==='逆')).click();true`);
 await local.evaluate(`([...document.querySelectorAll('.horosa-pd-toolbar label')].find(e=>e.innerText.trim()==='逆')).click();true`);await snapshot('converse-on');
 await ref.evaluate(`([...document.querySelectorAll('.horosa-primary-direction-toolbar label')].find(e=>e.innerText.trim()==='逆')).click();true`);
 await local.evaluate(`([...document.querySelectorAll('.horosa-pd-toolbar label')].find(e=>e.innerText.trim()==='逆')).click();true`);await snapshot('converse-reverted');
 await input(ref,'.horosa-primary-direction-toolbar .ant-input-number-input','120');await input(local,'.pd-number-input','120');
 await ref.evaluate(`([...document.querySelectorAll('.horosa-primary-direction-toolbar button')].find(e=>e.innerText.trim()==='重新计算')).click();true`);
 await local.evaluate(`([...document.querySelectorAll('.horosa-pd-toolbar button')].find(e=>e.innerText.trim()==='重新计算')).click();true`);
 await Promise.all([ref.waitFor(`!!([...document.querySelectorAll('.horosa-primary-direction-toolbar button')].find(e=>e.innerText.trim()==='已同步'))`,{timeout:120000}),local.waitFor(`!!([...document.querySelectorAll('.horosa-pd-toolbar button')].find(e=>e.innerText.trim()==='已同步'))`,{timeout:120000})]);await snapshot('recomputed');
 for(const width of [320,390]){
  await local.resize(width,900);await pause(200);
  await local.evaluate(`document.querySelector('.mobile-filter-open-btn').click();true`);
  await local.evaluate(`(()=>{const e=document.querySelector('[aria-label="手机主限年数"]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,'100');e.dispatchEvent(new Event('input',{bubbles:true}));return true})()`);
  await local.evaluate(`document.querySelector('[aria-label="关闭主限参数"]').click();true`);await pause(200);
  const state=await local.evaluate(`(()=>{const card=document.querySelector('.mobile-cards-stream .pd-event-stream-card');const btn=card.querySelector('button');const rect=btn.getBoundingClientRect();return {viewport:innerWidth,documentWidth:document.documentElement.scrollWidth,disabled:btn.disabled,cardDate:card.querySelector('.card-utc-date').innerText,status:document.querySelector('.primary-sky-step-buttons [role=status]')?.innerText,buttonRight:rect.right}})()`);
  report.push({stage:`mobile-${width}`,actual:state});console.log(JSON.stringify({stage:`mobile-${width}`,actual:state}));
  if(state.documentWidth>width||!state.disabled||!state.cardDate||!state.status||state.buttonRight>width)throw Error(`${width}px 修改后卡片或提示异常`);
  await local.screenshot(`${out}/mobile-${width}.png`);
  await local.evaluate(`document.querySelector('.mobile-filter-open-btn').click();true`);
  await local.evaluate(`(()=>{const e=document.querySelector('[aria-label="手机主限年数"]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,'120');e.dispatchEvent(new Event('input',{bubbles:true}));return true})()`);
  await local.evaluate(`document.querySelector('[aria-label="关闭主限参数"]').click();true`);
  await local.waitFor(`!document.querySelector('.mobile-cards-stream .pd-event-stream-card button').disabled`);
 }
}finally{await writeFile(`${out}/report.json`,JSON.stringify(report,null,2));await Promise.all([ref.close(),local.close()]);}
