// Check the declination panel's controls, results and touch scrolling on narrow viewports.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const out=process.env.HOROSA_DECLINATION_MOBILE_OUT||'.artifacts/direction-declination-v313/mobile';
const web=process.env.HOROSA_DECLINATION_WEB||'http://127.0.0.1:5224';
const profile={id:'declination-mobile-v313',name:'赤纬手机对照',gender:'male',date:'1990-05-18',time:'10:00:00',zone:'+08:00',latitude:30.25,longitude:120.16666666666667,createdAt:1,updatedAt:1};
const page=await new BrowserSession().open(),results={},failures=[];await mkdir(out,{recursive:true});
const lp=`document.querySelector('.declination-panel')`;
const navigate=async url=>{const r=await page.send('Page.navigate',{url},120000);if(r.errorText)throw Error(r.errorText);await page.waitFor(`document.readyState!=='loading'&&document.body&&document.body.innerText.trim().length>40`,{timeout:120000,label:url});};
const touch=async selector=>{
 const pos=await page.evaluate(`(()=>{const e=${selector};e.scrollIntoView({block:'center',inline:'nearest'});const r=e.getBoundingClientRect();return{x:r.left+r.width/2,y:r.top+r.height/2}})()`);
 await page.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[pos]});await page.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await pause(300);
};
try{
 await page.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)})}`});
 await navigate(`${web}/#chart/direction`);await page.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});
 await page.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='赤纬推运')).click();true`);
 await page.waitFor(`!!${lp}?.querySelector('tbody tr')`,{timeout:120000});
 for(const width of [320,360,390]){
  await page.resize(width,844);await pause(400);
  const initial=await page.evaluate(`(()=>{const p=${lp},r=e=>{const b=e.getBoundingClientRect();return{left:b.left,right:b.right,width:b.width,height:b.height,scroll:e.scrollWidth,client:e.clientWidth}},select=p.querySelector('select'),style=getComputedStyle(select),ctx=document.createElement('canvas').getContext('2d');ctx.font=style.font;return{page:document.documentElement.scrollWidth,toolbar:r(p.querySelector('.declination-toolbar')),controls:[...p.querySelectorAll('.declination-toolbar input,.declination-toolbar select,.declination-toolbar button,.declination-tabs button')].map(e=>({name:e.getAttribute('aria-label')||e.closest('label')?.innerText||e.innerText,...r(e)})),selectedText:{width:ctx.measureText(select.selectedOptions[0].textContent).width,available:select.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight)},graph:r(p.querySelector('.declination-graph-scroll')),tables:[...p.querySelectorAll('table')].map(t=>({rows:t.querySelectorAll('tbody tr').length,...r(t)}))}})()`);
  results[width]={initial};
  if(initial.page>width||initial.controls.some(e=>e.left<0||e.right>width+1||e.height<44||e.width<=0)||initial.selectedText.width>initial.selectedText.available+1||initial.graph.left<0||initial.graph.right>width+1||initial.tables.some(t=>t.rows<1||t.left<0||t.right>width+1||t.scroll>t.client+1))failures.push({width,error:'clipped controls, table, selected text, touch target or missing result'});
  await page.evaluate(`${lp}.scrollIntoView({block:'start'});true`);await pause(100);await page.screenshot(`${out}/controls-${width}.png`);
  await touch(`([...${lp}.querySelectorAll('[role="tab"]')].find(e=>e.textContent.trim()==='三次推运'))`);
  if(!await page.evaluate(`${lp}.querySelector('[role="tab"][aria-selected="true"]')?.textContent.trim()==='三次推运'`))failures.push({width,error:'method touch'});
  await touch(`([...${lp}.querySelectorAll('[role="tab"]')].find(e=>e.textContent.trim()==='小推运'))`);
  if(!await page.evaluate(`${lp}.querySelector('[role="tab"][aria-selected="true"]')?.textContent.trim()==='小推运'`))failures.push({width,error:'minor method touch'});
  await page.evaluate(`(()=>{const e=${lp}.querySelector('select');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,'sidereal');e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
  await page.waitFor(`${lp}.querySelector('select').value==='sidereal'&&${lp}.getAttribute('aria-busy')==='false'&&!!${lp}.querySelector('tbody tr')`,{timeout:120000});
  const selected=await page.evaluate(`({value:${lp}.querySelector('select').value,rows:[...${lp}.querySelectorAll('table')].map(t=>t.querySelectorAll('tbody tr').length)})`);results[width].selected=selected;
  if(selected.value!=='sidereal'||selected.rows.length!==2||selected.rows.some(n=>n<1))failures.push({width,error:'month option'});
  const scrolls=`(()=>{const a=[];for(let e=${lp};e;e=e.parentElement)if(e.scrollHeight>e.clientHeight+1)a.push({tag:e.tagName,cls:e.className,top:e.scrollTop});return a})()`;
  await page.evaluate(`${lp}.querySelector('.declination-graph-scroll').scrollIntoView({block:'center'});true`);await pause(100);
  const graphBefore=await page.evaluate(`${lp}.querySelector('.declination-graph-scroll').scrollLeft`);
  const graphBox=await page.evaluate(`(()=>{const b=${lp}.querySelector('.declination-graph-scroll').getBoundingClientRect();return{x:b.left+b.width-25,y:Math.max(150,Math.min(innerHeight-150,b.top+b.height/2))}})()`);
  await page.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[graphBox]});
  for(let dx=30;dx<=150;dx+=30){await page.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:graphBox.x-dx,y:graphBox.y}]});await pause(30);}
  await page.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await pause(300);
  const graphAfter=await page.evaluate(`${lp}.querySelector('.declination-graph-scroll').scrollLeft`);results[width].horizontal={before:graphBefore,after:graphAfter};
  if(graphAfter<=graphBefore+20)failures.push({width,error:'chart horizontal touch'});
  const before=await page.evaluate(scrolls);
  await page.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:width/2,y:650}]});
  for(let dy=40;dy<=320;dy+=40){await page.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:width/2,y:650-dy}]});await pause(30);}
  await page.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await pause(300);
  const after=await page.evaluate(scrolls);results[width].touch={before,after};
  if(!before.some((v,i)=>after[i]?.tag===v.tag&&after[i]?.cls===v.cls&&after[i].top>v.top+20))failures.push({width,error:'touch scroll'});
  await page.evaluate(`${lp}.querySelector('.declination-extra-filter').scrollIntoView({block:'center'});true`);await touch(`${lp}.querySelector('.declination-extra-filter summary')`);
  const filter=await page.evaluate(`(()=>{const e=${lp}.querySelector('[aria-label="仅看越界星"]'),r=e.getBoundingClientRect();return{open:e.closest('details').open,left:r.left,right:r.right,top:r.top,bottom:r.bottom}})()`);results[width].filter=filter;
  if(!filter.open||filter.left<0||filter.right>width+1||filter.top<0||filter.bottom>844)failures.push({width,error:'filter unavailable'});
  const unfiltered=await page.evaluate(`${lp}.querySelector('table').querySelectorAll('tbody tr').length`);
  await touch(`${lp}.querySelector('[aria-label="仅看越界星"]')`);
  const filtered=await page.evaluate(`({checked:${lp}.querySelector('[aria-label="仅看越界星"]').checked,count:${lp}.querySelector('table').querySelectorAll('tbody tr').length})`);
  results[width].filter.result={unfiltered,...filtered};if(!filtered.checked||filtered.count>unfiltered)failures.push({width,error:'filter selection'});
  await page.screenshot(`${out}/filter-${width}.png`);
  await touch(`${lp}.querySelector('[aria-label="仅看越界星"]')`);
  await page.evaluate(`${lp}.querySelector('.declination-extra-filter').open=false;true`);
  await page.evaluate(`${lp}.querySelector('.declination-graph-scroll').scrollLeft=0;true`);
 }
}finally{await writeFile(`${out}/report.json`,JSON.stringify({results,failures},null,2));await page.close();}
console.log(JSON.stringify({widths:Object.keys(results),failures}));if(failures.length)process.exitCode=1;
