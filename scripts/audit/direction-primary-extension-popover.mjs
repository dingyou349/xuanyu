// Primary-direction extension controls: source and local browser audit.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const out='.artifacts/direction-sky/table-extension';await mkdir(out,{recursive:true});
const ref=await new BrowserSession().open(),local=await new BrowserSession().open();
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const report=[];
const capture=(source)=>`(()=>{const root=document.querySelector('${source?'.ant-popover:not(.ant-popover-hidden) .ant-popover-inner':'.pd-modal-dialog'}');const toolbar=document.querySelector('${source?'.horosa-primary-direction-toolbar':'.horosa-pd-toolbar'}');const trigger=[...toolbar.querySelectorAll('button')].find(e=>e.innerText.trim().startsWith('扩展'));const box=e=>{let r=e.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height}};return {panel:box(root),trigger:box(trigger),triggerText:trigger.innerText.trim(),compute:[...toolbar.querySelectorAll('button')].map(e=>({text:e.innerText.trim(),disabled:e.disabled})).at(-1),labels:[...root.querySelectorAll('label')].map(e=>({text:e.innerText.trim(),checked:e.querySelector('input')?.checked,disabled:e.querySelector('input')?.disabled})),buttons:[...root.querySelectorAll('button')].map(e=>e.innerText.trim())}})()`;
const selector=source=>source?'.ant-popover:not(.ant-popover-hidden) .ant-popover-inner':'.pd-extension-dialog';
async function compare(stage){
 await pause(100);const source=await ref.evaluate(capture(true)),actual=await local.evaluate(capture(false));
 report.push({stage,source,actual});console.log(JSON.stringify({stage,sourceLabels:source.labels,actualLabels:actual.labels}));
 if(JSON.stringify(source.labels)!==JSON.stringify(actual.labels)||source.triggerText!==actual.triggerText||JSON.stringify(source.compute)!==JSON.stringify(actual.compute))throw Error(`${stage}: 扩展开关或同步状态不一致`);
}
async function clickOption(browser,isSource,label){
 const point=await browser.evaluate(`(()=>{const root=document.querySelector(${JSON.stringify(selector(isSource))});const l=[...root.querySelectorAll('label')].find(e=>e.innerText.trim()===${JSON.stringify(label)});if(!l||l.querySelector('input').disabled)throw Error('选项不存在或被禁用 '+${JSON.stringify(label)});const r=l.getBoundingClientRect();return {x:r.left+Math.min(6,r.width/2),y:r.top+r.height/2}})()`);
 await browser.send('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,...point});await browser.send('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,...point});
}
async function toggle(label){
 for(const [browser,isSource] of [[ref,true],[local,false]])await clickOption(browser,isSource,label);
}
async function panel(open){
 for(const [browser,isSource] of [[ref,true],[local,false]])await browser.evaluate(`([...document.querySelectorAll('${isSource?'.horosa-primary-direction-toolbar':'.horosa-pd-toolbar'} button')].find(e=>e.innerText.trim().startsWith('扩展'))).click();true`);
 await Promise.all([ref.waitFor(`${open?'!!':'!'}document.querySelector(${JSON.stringify(selector(true))})`),local.waitFor(`${open?'!!':'!'}document.querySelector(${JSON.stringify(selector(false))})`)]);
}
async function direction(value){
 await ref.evaluate(`(()=>{const x=[...document.querySelectorAll('.horosa-primary-direction-toolbar span')].find(e=>e.textContent==='方向');x.parentElement.querySelector('.ant-select-selector').dispatchEvent(new MouseEvent('mousedown',{bubbles:true}));return true})()`);
 await ref.waitFor(`!![...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(e=>e.innerText.trim()===${JSON.stringify(value?'In Mundo':'In Zodiaco')})`);
 await ref.evaluate(`([...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(e=>e.innerText.trim()===${JSON.stringify(value?'In Mundo':'In Zodiaco')})).click();true`);
 await local.evaluate(`(()=>{const e=[...document.querySelectorAll('.horosa-pd-toolbar .pd-tool-group')].find(e=>e.querySelector('label')?.innerText.trim()==='方向').querySelector('select');e.value='${value}';e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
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
 await ref.evaluate(`([...document.querySelectorAll('.horosa-primary-direction-toolbar button')].find(e=>e.innerText.trim()==='扩展')).click();true`);
 await local.evaluate(`([...document.querySelectorAll('.horosa-pd-toolbar button')].find(e=>e.innerText.trim()==='扩展')).click();true`);
 await Promise.all([ref.waitFor(`!!document.querySelector('.ant-popover:not(.ant-popover-hidden) .ant-popover-inner')`),local.waitFor(`!!document.querySelector('.pd-modal-dialog')`)]);
 await pause(300);const source=await ref.evaluate(capture(true)),actual=await local.evaluate(capture(false));report.push({stage:'desktop',source,actual});console.log(JSON.stringify({stage:'desktop',source,actual}));
 if(Math.abs(source.panel.width-actual.panel.width)>2||Math.abs(source.panel.height-actual.panel.height)>4||Math.abs((source.panel.top-source.trigger.bottom)-(actual.panel.top-actual.trigger.bottom))>2)throw Error('桌面扩展浮层尺寸或间距不一致');
 await compare('默认选项');
 await ref.screenshot(`${out}/reference.png`);await local.screenshot(`${out}/local.png`);
 // The shipped source forgot to bind the two group callbacks. Verify the
 // reference error explicitly, while requiring the local controls to work.
 for(const label of source.labels.slice(0,10).map(l=>l.text)){
  const eventStart=ref.events.length;await toggle(label);await pause(100);
  const s=await ref.evaluate(capture(true)),a=await local.evaluate(capture(false));
  const exception=ref.events.slice(eventStart).filter(e=>e.method==='Runtime.exceptionThrown').map(e=>e.params.exceptionDetails.exception?.description||'').find(x=>/handlePd(Significators|PromissorTypes)Change/.test(x));
  const entry={stage:`${label}-参考回调异常`,source:s.labels.find(x=>x.text===label),actual:a.labels.find(x=>x.text===label),exception};report.push(entry);console.log(JSON.stringify(entry));
  if(!exception||entry.source.checked||!entry.actual.checked)throw Error(`${label}: 原版异常或本端选中未复现`);
  await clickOption(local,false,label);await compare(`${label}-本端还原`);
 }
 for(const index of [0,2]){
  const eventStart=ref.events.length;
  for(const browser of [ref,local])await browser.evaluate(`document.querySelector(${JSON.stringify(browser===ref?selector(true):selector(false))}).querySelectorAll('a')[${index}].click();true`);
  await pause(100);const s=await ref.evaluate(capture(true)),a=await local.evaluate(capture(false));
  const exception=ref.events.slice(eventStart).filter(e=>e.method==='Runtime.exceptionThrown').map(e=>e.params.exceptionDetails.exception?.description||'').find(x=>/handlePd(Significators|PromissorTypes)Change/.test(x));
  const group=index===0?[0,7]:[7,10];
  if(!exception||s.labels.slice(...group).some(x=>x.checked)||a.labels.slice(...group).some(x=>!x.checked))throw Error(`第${index/2+1}组全选不符合预期`);
  report.push({stage:`第${index/2+1}组全选`,exception,source:s.labels,actual:a.labels});
  for(const browser of [ref,local])await browser.evaluate(`document.querySelector(${JSON.stringify(browser===ref?selector(true):selector(false))}).querySelectorAll('a')[${index+1}].click();true`);
  await compare(`第${index/2+1}组清空`);
 }
 for(const label of ['映点','界','平行']){
  await toggle(label);await compare(`${label}-选中`);await toggle(label);await compare(`${label}-还原`);
 }
 await panel(false);await direction(1);await panel(true);await compare('世俗方向');
 await toggle('急动');await compare('世俗启用急动');
 await panel(false);await direction(0);await panel(true);await compare('切回黄道');
 await panel(false);await direction(1);await panel(true);await compare('返回世俗恢复急动');
 await panel(false);await direction(0);
 await ref.resize(1000,900);await local.resize(1000,900);await panel(true);await compare('1000像素桌面');
 const narrow=await local.evaluate(capture(false));
 if(narrow.panel.left<0||narrow.panel.right>1000||narrow.panel.top<0||narrow.panel.bottom>900)throw Error('1000像素扩展浮层越界');
 await local.screenshot(`${out}/desktop-1000.png`);await panel(false);
 for(const width of [320,390]){
  await local.resize(width,900);await pause(200);
  const openMobile=async()=>{
   await local.evaluate(`document.querySelector('.mobile-filter-open-btn').click();true`);
   await local.evaluate(`([...document.querySelectorAll('.mobile-drawer-sheet button')].find(e=>e.innerText.trim()==='扩展设置')).click();true`);
   await local.waitFor(`!!document.querySelector('.pd-extension-dialog')`);
  };
  await openMobile();
  await local.evaluate(`(()=>{const e=[...document.querySelectorAll('.pd-extension-dialog label')].find(x=>x.innerText.trim()==='下降 DSC');e.scrollIntoView({block:'nearest'});return true})()`);
  await clickOption(local,false,'下降 DSC');await pause(150);
  const state=await local.evaluate(`(()=>{const d=document.querySelector('.pd-extension-dialog'),r=d.getBoundingClientRect(),l=[...d.querySelectorAll('label')].find(e=>e.innerText.trim()==='下降 DSC'),lr=l.getBoundingClientRect(),button=d.querySelector('.modal-footer button'),br=button.getBoundingClientRect();return {viewport:innerWidth,documentWidth:document.documentElement.scrollWidth,modal:d.getAttribute('aria-modal'),left:r.left,right:r.right,top:r.top,bottom:r.bottom,selected:l.querySelector('input').checked,labelTop:lr.top,labelBottom:lr.bottom,buttonTop:br.top,buttonBottom:br.bottom}})()`);
  report.push({stage:`手机-${width}`,actual:state});console.log(JSON.stringify({stage:`手机-${width}`,actual:state}));
  if(state.documentWidth>width||state.modal!=='true'||state.left<0||state.right>width||state.top<0||state.bottom>900||!state.selected||state.labelTop<0||state.labelBottom>900||state.buttonTop<0||state.buttonBottom>900)throw Error(`${width}px 扩展弹窗或触控目标异常`);
  await local.screenshot(`${out}/mobile-${width}.png`);
  await local.evaluate(`document.querySelector('.pd-extension-dialog .close-btn').click();true`);
  await local.waitFor(`!!document.querySelector('.mobile-cards-stream .pd-event-stream-card button')?.disabled`);
  await openMobile();await local.evaluate(`([...document.querySelectorAll('.pd-extension-dialog label')].find(e=>e.innerText.trim()==='下降 DSC')).scrollIntoView({block:'nearest'});true`);
  await clickOption(local,false,'下降 DSC');await local.evaluate(`document.querySelector('.pd-extension-dialog .close-btn').click();true`);
  await local.waitFor(`!document.querySelector('.mobile-cards-stream .pd-event-stream-card button')?.disabled`);
 }
}finally{await writeFile(`${out}/report.json`,JSON.stringify(report,null,2));await Promise.all([ref.close(),local.close()]);}
