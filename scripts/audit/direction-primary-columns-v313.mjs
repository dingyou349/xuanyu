// Compare the installed 3.13 primary-direction table with the native page.
// Reference services: 8000/18899/19994. Local: poles_audit on 28765 and
// Vite on 5202 with HOROSA_API_TARGET=http://127.0.0.1:28765.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const out=process.env.HOROSA_PRIMARY_COLUMNS_OUT||'G:/CodexTemp/horosa-progressions-verify/primary-columns-v313';await mkdir(out,{recursive:true});
const web=process.env.HOROSA_PRIMARY_WEB||'http://127.0.0.1:5258',reference=process.env.HOROSA_REFERENCE_WEB||'http://127.0.0.1:8003';
const profile={id:'primary-table-v313',name:'主限表对照',gender:'male',date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
const ref=await new BrowserSession().open(),local=await new BrowserSession().open();
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const snapshot=(source)=>`(()=>{const table=document.querySelector('${source?'.horosa-primary-direction-table':'.horosa-pd-pixel-table'}');
 const heads=[...table.querySelectorAll('thead th')].map(e=>e.innerText.trim());
 const keys=['顺/逆','年龄','日期(UTC)','影响期','极点'];
 const indices=keys.map(k=>heads.findIndex(h=>h.startsWith(k)));
 const rows=[...table.querySelectorAll('${source?'tbody tr[data-row-key]':'tbody tr'}')].filter(e=>e.cells.length>=4).map(row=>indices.map(i=>i<0?null:row.cells[i].innerText.trim()));
 return {heads:keys.map((k,i)=>indices[i]<0?null:heads[indices[i]]),rows};})()`;
const comparisons=[];
async function compare(stage,strict=true){
 await pause(250);const source=await ref.evaluate(snapshot(true)),actual=await local.evaluate(snapshot(false));
 comparisons.push({stage,source,actual});
 console.log(JSON.stringify({stage,sourceHeads:source.heads,localHeads:actual.heads,sourceRows:source.rows.length,localRows:actual.rows.length,firstSource:source.rows[0],firstLocal:actual.rows[0]}));
 if(strict&&JSON.stringify(source)!==JSON.stringify(actual))throw Error(`${stage}: 列标题或单元格不一致`);
}
async function open(){
 await ref.evaluate(`([...document.querySelectorAll('.horosa-primary-direction-toolbar button')].find(e=>e.innerText.trim()==='列')).click();true`);
 await ref.waitFor(`!!document.querySelector('.ant-popover:not(.ant-popover-hidden)')`);
 await local.evaluate(`([...document.querySelectorAll('.horosa-pd-toolbar button')].find(e=>e.innerText.trim()==='列')).click();true`);
 await local.waitFor(`!!document.querySelector('.pd-modal-dialog')`);
}
async function toggle(label){
 await ref.evaluate(`([...document.querySelectorAll('.ant-popover:not(.ant-popover-hidden) label')].find(e=>e.innerText.trim()===${JSON.stringify(label)})).click();true`);
 await local.evaluate(`([...document.querySelectorAll('.pd-modal-dialog label')].find(e=>e.innerText.trim()===${JSON.stringify(label)})).querySelector('input').click();true`);
}
async function setOrb(value){
 const type=async (browser,selector)=>{
  const point=await browser.evaluate(`(()=>{const r=document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`);
  await browser.send('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,...point});
  await browser.send('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,...point});
  await browser.send('Input.dispatchKeyEvent',{type:'keyDown',key:'a',code:'KeyA',windowsVirtualKeyCode:65,modifiers:2});
  await browser.send('Input.dispatchKeyEvent',{type:'keyUp',key:'a',code:'KeyA',windowsVirtualKeyCode:65,modifiers:2});
  if(String(value)==='')await browser.send('Input.dispatchKeyEvent',{type:'keyDown',key:'Backspace',code:'Backspace',windowsVirtualKeyCode:8});
  else for(const ch of String(value))await browser.send('Input.insertText',{text:ch});
  await browser.send('Input.dispatchKeyEvent',{type:'keyDown',key:'Tab',code:'Tab',windowsVirtualKeyCode:9});
  await browser.send('Input.dispatchKeyEvent',{type:'keyUp',key:'Tab',code:'Tab',windowsVirtualKeyCode:9});
 };
 await type(ref,'.ant-popover:not(.ant-popover-hidden) .ant-input-number-input');
 await type(local,'.pd-modal-dialog input[type=number]');
}
try{
 const build=await(await fetch(reference+'/build-info.json')).json();if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference build');
 await local.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)})}`});
 await ref.navigate(`${reference}/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899`);
 await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:90000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-01-01 12:00:00',ad:1,zone:'+08:00',lat:'30n00',lon:'120e00',gpsLat:30,gpsLon:120,gender:1,hsys:1,zodiacal:0}});true`);
 await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-01-01 12:00:00'`,{timeout:90000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);
 await ref.waitFor(`!!document.querySelector('[data-node-key="primarydirect"] [role="tab"]')`);
 await ref.evaluate(`document.querySelector('[data-node-key="primarydirect"] [role="tab"]').click();true`);
 await ref.waitFor(`document.querySelectorAll('.horosa-primary-direction-table tbody tr[data-row-key]').length>0`,{timeout:120000});
 await local.navigate(`${web}/#chart/direction`);
 await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:90000});
 await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(x=>x.textContent.trim()==='主限法')).click();true`);
 await local.waitFor(`!!document.querySelector('[data-event-lane] title')`,{timeout:120000});
 await compare('默认列');await open();
 // Ant Design animates popover scale/opacity. Measure the settled panel,
 // otherwise a screenshot and its immediately preceding bounding box disagree.
 await pause(350);
 await ref.evaluate(`([...document.querySelectorAll('.horosa-primary-direction-toolbar button')].find(e=>e.innerText.trim()==='列')).setAttribute('data-audit-column-trigger','');true`);
 const geometry=async (browser,panel,trigger)=>browser.evaluate(`(()=>{const box=e=>{const r=e.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height}};return {panel:box(document.querySelector(${JSON.stringify(panel)})),trigger:box(document.querySelector(${JSON.stringify(trigger)}))}})()`);
 const desktop={source:await geometry(ref,'.ant-popover:not(.ant-popover-hidden) .ant-popover-inner','[data-audit-column-trigger]'),actual:await geometry(local,'.pd-column-dialog','.pd-column-trigger')};
 console.log('desktop',JSON.stringify(desktop));
 const relative=(g)=>({right:g.panel.right-g.trigger.right,gap:g.panel.top-g.trigger.bottom});
 const sr=relative(desktop.source),lr=relative(desktop.actual);
 const geometryMismatch=Math.abs(sr.right-lr.right)>3||Math.abs(sr.gap-lr.gap)>3||Math.abs(desktop.source.panel.width-desktop.actual.panel.width)>4||Math.abs(desktop.source.panel.height-desktop.actual.panel.height)>10;
 comparisons.push({stage:'桌面列浮层',...desktop,mismatch:geometryMismatch});
 await ref.screenshot(`${out}/reference-columns.png`);await local.screenshot(`${out}/local-columns.png`);
 const click=async (browser,selector)=>{
  const pos=await browser.evaluate(`(()=>{const r=document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`);
  await browser.send('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,...pos});
  await browser.send('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,...pos});
 };
 await click(local,'.pd-column-trigger');await local.waitFor(`!document.querySelector('.pd-column-dialog')`);
 await click(local,'.pd-column-trigger');await local.waitFor(`!!document.querySelector('.pd-column-dialog')`);
 await local.send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
 await local.send('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
 await local.waitFor(`!document.querySelector('.pd-column-dialog')`);
 await click(local,'.pd-column-trigger');await local.waitFor(`!!document.querySelector('.pd-column-dialog')`);
 const outside=await local.evaluate(`(()=>{const r=document.querySelector('.horosa-pd-toolbar').getBoundingClientRect();return {x:r.left+4,y:r.top+4}})()`);
 await local.send('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,...outside});
 await local.send('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,...outside});
 await local.waitFor(`!document.querySelector('.pd-column-dialog')`);
 await click(local,'.pd-column-trigger');await local.waitFor(`!!document.querySelector('.pd-column-dialog')`);
 await toggle('顺/逆');await compare('隐藏顺逆');
 await toggle('年龄');await compare('隐藏年龄');
 await toggle('影响期');await compare('显示影响期');
 for(const orb of [0.5,1,2.5,7.5,10,0.25]){await setOrb(orb);await compare(`影响期输入${JSON.stringify(orb)}`);}
 for(const orb of [0.1,0,-1,11,'']){
  await setOrb(2.5);await setOrb(orb);await compare(`2.5年后输入${JSON.stringify(orb)}`);
  const values={orb,source:await ref.evaluate(`document.querySelector('.ant-popover:not(.ant-popover-hidden) .ant-input-number-input').value`),actual:await local.evaluate(`document.querySelector('.pd-modal-dialog input[type=number]').value`)};
  console.log('input',JSON.stringify(values));
  if(Number(values.source)!==Number(values.actual))throw Error('影响期输入失焦后数值不一致');
 }
 for(const width of [320,390]){
  await local.resize(width,900);await setOrb(0.5);await pause(200);
  const mobile=await local.evaluate(`(()=>{const e=document.querySelector('.pd-modal-dialog input[type=number]'),r=e.getBoundingClientRect();return {viewport:innerWidth,documentWidth:document.documentElement.scrollWidth,left:r.left,right:r.right,value:e.value,saved:localStorage.getItem('horosa.pd.orb.v1')}})()`);
  console.log('mobile',JSON.stringify(mobile));
  if(mobile.documentWidth>mobile.viewport||mobile.left<0||mobile.right>mobile.viewport||mobile.value!=='0.5'||Number(mobile.saved)!==0.5)throw Error(`${width}px 影响期输入异常`);
  await local.screenshot(`${out}/mobile-input-${width}.png`);
 }
 await local.resize(1000,900);await pause(250);
 const narrowDesktop=await geometry(local,'.pd-column-dialog','.pd-column-trigger');
 console.log('desktop1000',JSON.stringify(narrowDesktop));
 if(narrowDesktop.panel.left<0||narrowDesktop.panel.right>1000||Math.abs(narrowDesktop.panel.right-narrowDesktop.trigger.right)>3)throw Error('1000px 桌面列浮层溢出或脱离按钮');
 await local.resize(1440,1000);await compare('手机输入后回到桌面');
 await toggle('顺/逆');await toggle('年龄');await compare('恢复顺逆与年龄');
 await toggle('极点 Pole');
 await Promise.all([ref.waitFor(`[...document.querySelectorAll('.horosa-primary-direction-table tbody tr[data-row-key]')].some(e=>e.lastElementChild?.innerText.includes('°'))`,{timeout:90000}),local.waitFor(`[...document.querySelectorAll('.horosa-pd-pixel-table tbody tr')].some(e=>e.lastElementChild?.innerText.includes('°'))`,{timeout:90000})]);
 await compare('四列全显');
 await toggle('影响期');await toggle('极点 Pole');await compare('恢复默认列');
 if(geometryMismatch)throw Error('桌面列浮层与按钮的相对位置或尺寸不符');
}finally{
 await writeFile(`${out}/report.json`,JSON.stringify(comparisons,null,2));
 await Promise.all([ref.close(),local.close()]);
}
