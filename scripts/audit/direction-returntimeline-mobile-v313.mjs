// Exercise return-axis inputs, regeneration and horizontal table swipes on phone viewports.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const out=process.env.HOROSA_TIMELINE_MOBILE_OUT||'.artifacts/direction-returntimeline-v313-mobile';
const web=process.env.HOROSA_TIMELINE_WEB||'http://127.0.0.1:5224';
const profile={id:'returntimeline-mobile-v313',name:'回归轴手机对照',gender:'male',date:'1990-05-18',time:'10:00:00',zone:'+08:00',latitude:30.25,longitude:120.16666666666667,createdAt:1,updatedAt:1};
const page=await new BrowserSession().open(),results={},failures=[];await mkdir(out,{recursive:true});
const panel=`document.querySelector('.direction-return-timeline')`;
const set=(index,value)=>`(()=>{const e=${panel}.querySelectorAll('input')[${index}];Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,String(${value}));e.dispatchEvent(new Event('input',{bubbles:true}));return true})()`;
try{
 await page.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)});const f=window.fetch.bind(window);window.__timelineRequests=[];window.fetch=async(...a)=>{let b;try{b=JSON.parse(a[1]?.body||'null')}catch{};const e=b?.method==='returns'?{body:b,done:false}:null;if(e)window.__timelineRequests.push(e);const r=await f(...a);if(e){e.status=r.status;e.done=true}return r}}`});
 await page.navigate(`${web}/#chart/direction`);await page.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});await page.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='回归轴')).click();true`);
 await page.waitFor(`!!${panel}?.querySelector('tbody tr')`,{timeout:180000});
 for(const [idx,width] of [320,360,390].entries()){
  await page.resize(width,844);await pause(180);
  const count=idx+2;
  await page.evaluate(set(0,2024));await page.evaluate(set(1,count));
  await page.waitFor(`${panel}.getAttribute('aria-busy')==='false'&&${panel}.querySelectorAll('tbody tr').length===${count}&&${panel}.querySelector('tbody tr').innerText.startsWith('2024')`,{timeout:180000});
  const start=await page.evaluate(`window.__timelineRequests.length`);
  await page.evaluate(`${panel}.querySelector('button').scrollIntoView({block:'center'});true`);await pause(100);
  const button=await page.evaluate(`(()=>{const r=${panel}.querySelector('button').getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2,width:r.width,height:r.height}})()`);
  await page.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:button.x,y:button.y}]});await page.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await page.waitFor(`(()=>{const r=window.__timelineRequests.slice(${start}).findLast(x=>Number(x.body.params.startYear)===2024&&Number(x.body.params.count)===${count});return r?.done&&r.status===200})()`,{timeout:180000});
  await page.waitFor(`${panel}.getAttribute('aria-busy')==='false'&&${panel}.querySelectorAll('tbody tr').length===${count}`,{timeout:180000});
  await page.screenshot(`${out}/controls-${width}.png`);
  await page.evaluate(`(()=>{const e=${panel}.querySelector('.desktop-table-container');e.scrollLeft=0;e.scrollIntoView({block:'center'});return true})()`);await pause(140);
  const table=await page.evaluate(`(()=>{const e=${panel}.querySelector('.desktop-table-container'),r=e.getBoundingClientRect();return{x:r.right-25,y:Math.min(innerHeight-100,Math.max(120,r.y+65)),width:e.clientWidth,scrollWidth:e.scrollWidth,scrollLeft:e.scrollLeft}})()`);
  if(table.scrollWidth>table.width){
   await page.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:table.x,y:table.y}]});
   for(let dx=20;dx<=120;dx+=20){await page.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:table.x-dx,y:table.y}]});await pause(30)}
   await page.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await pause(300);
  }
  table.afterScroll=await page.evaluate(`${panel}.querySelector('.desktop-table-container').scrollLeft`);
  const controls=await page.evaluate(`(()=>{const root=${panel},box=e=>{const r=e.getBoundingClientRect();return{left:r.left,right:r.right,height:r.height}};return{page:document.documentElement.scrollWidth,controls:[...root.querySelectorAll('input,button')].map(box),rows:root.querySelectorAll('tbody tr').length}})()`);
  await page.screenshot(`${out}/table-${width}.png`);
  if(controls.page>width||controls.controls.some(c=>c.left<0||c.right>width||c.height<44))failures.push({width,error:'control size or page overflow',controls});
  if(table.scrollWidth>table.width&&table.afterScroll<=table.scrollLeft)failures.push({width,error:'table swipe',table});
  results[width]={button,controls,table};
 }
}finally{await writeFile(`${out}/report.json`,JSON.stringify({results,failures},null,2));await page.close();}
console.log(JSON.stringify({widths:Object.keys(results),failures}));if(failures.length)process.exitCode=1;
