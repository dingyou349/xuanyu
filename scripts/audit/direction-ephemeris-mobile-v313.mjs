// Exercise all ephemeris views and actual touch scrolling in narrow browser viewports.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const out=process.env.HOROSA_EPHEMERIS_OUT||'.artifacts/direction-ephemeris/mobile-v313';
const web=process.env.HOROSA_EPHEMERIS_WEB||'http://127.0.0.1:5253';
const profile={id:'ephemeris-mobile-v313',name:'星历手机对照',gender:'male',date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
const page=await new BrowserSession().open(),results={},failures=[];await mkdir(out,{recursive:true});
const setDate=(selector,value)=>`(()=>{const e=${selector};Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,${JSON.stringify(value)});e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`;
async function touch(selector){
 const pt=await page.evaluate(`(()=>{const e=${selector};if(!e)throw Error('missing touch target');e.scrollIntoView({block:'center',inline:'nearest'});const r=e.getBoundingClientRect();return{x:r.left+r.width/2,y:r.top+r.height/2}})()`);
 await page.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[pt]});await page.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await pause(200);
}
const root=`document.querySelector('[aria-label="手机星历"] [aria-label="星历"]')`;
try{
 await page.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)})}`});
 await page.navigate(`${web}/#chart/direction`);await page.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});await page.evaluate(`([...document.querySelectorAll('.sidebar-tab-item')].find(e=>e.textContent.trim()==='星历')).click();true`);await page.waitFor(`!!document.querySelector('[aria-label="星历开始日期"]')`,{timeout:120000});
 await page.evaluate(setDate(`document.querySelector('[aria-label="星历开始日期"]')`,'2026-10-29'));await page.evaluate(setDate(`document.querySelector('[aria-label="星历结束日期"]')`,'2026-11-08'));
 await page.waitFor(`!!document.querySelector('table[aria-label="入座"] tbody tr')&&![...document.querySelectorAll('[aria-label="星历"] [role=status]')].some(e=>e.textContent.includes('正在计算'))`,{timeout:120000});
 for(const width of [320,360,390]){
  await page.resize(width,844);await touch(`document.querySelector('[aria-label="星历类型"] button:nth-child(1)')`);await page.waitFor(`!!${root}?.querySelector('[aria-label="星历视图"]')`,{timeout:120000});
  const entry=results[width]={views:{}};
  for(const [name,counts] of [['事件',[5,0,1,0]],['行运触发',[38]],['每日位置',[11]],['升落现象',[10,10,5]]]){
   await touch(`[...${root}.querySelectorAll('[aria-label="星历视图"] button')].find(e=>e.textContent.trim()===${JSON.stringify(name)})`);
   await page.waitFor(`[...${root}.querySelectorAll('[aria-label="星历视图"] button')].some(e=>e.textContent.trim()===${JSON.stringify(name)}&&e.getAttribute('aria-pressed')==='true')`,{label:`${width}px ${name} touch selection`});
   const value=await page.evaluate(`(()=>{const p=${root},buttons=[...p.querySelectorAll('[aria-label="星历视图"] button')],tables=[...p.querySelectorAll('table')],info=e=>{const r=e.getBoundingClientRect();return{x:r.x,y:r.y,w:r.width,h:r.height,client:e.clientWidth,scroll:e.scrollWidth}};return{page:document.documentElement.scrollWidth,buttons:buttons.map(e=>({text:e.textContent.trim(),...info(e)})),tables:tables.map(t=>({name:t.getAttribute('aria-label'),rows:t.querySelectorAll('tbody tr').length,visible:!!t.getClientRects().length,scroll:info(t.parentElement)}))}})()`);
   entry.views[name]=value;
   if(value.page>width||value.buttons.some(b=>b.w<43.9||b.h<43.9)||JSON.stringify(value.tables.map(t=>t.rows))!==JSON.stringify(counts)||value.tables.some(t=>!t.visible))failures.push({width,view:name,error:'clipped controls or incorrect tables'});
   if(name==='每日位置'){
    const scroll=`${root}.querySelector('table[aria-label="每日位置"]').parentElement`;
    const before=await page.evaluate(`(()=>{const e=${scroll};e.scrollLeft=0;const r=e.getBoundingClientRect();return{x:r.left+r.width*.8,y:r.top+Math.min(30,r.height/2),max:e.scrollWidth-e.clientWidth}})()`);
    if(before.max>1){await page.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:before.x,y:before.y}]});for(let dx=35;dx<=175;dx+=35){await page.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:before.x-dx,y:before.y}]});await pause(30)}await page.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await pause(200);const after=await page.evaluate(`${scroll}.scrollLeft`);entry.horizontal={...before,after};if(after<10)failures.push({width,view:name,error:'horizontal touch scroll'});}
   }
  }
  await touch(`document.querySelector('[aria-label="星历类型"] button:nth-child(2)')`);await page.waitFor(`!!document.querySelector('[aria-label="手机星历"] [role=tabpanel]:not([hidden])')`);
  entry.month=await page.evaluate(`(()=>{const p=document.querySelector('#mobile-ephemeris-month');return{visible:!p.hidden,text:p.innerText.slice(0,150),page:document.documentElement.scrollWidth}})()`);
  if(!entry.month.visible||entry.month.page>width)failures.push({width,error:'month view'});
  await touch(`document.querySelector('[aria-label="星历类型"] button:nth-child(1)')`);
  await page.screenshot(`${out}/mobile-${width}.png`);
 }
}finally{await writeFile(`${out}/report.json`,JSON.stringify({results,failures},null,2));await page.close();}
console.log(JSON.stringify({widths:Object.keys(results),failures}));if(failures.length)process.exitCode=1;
