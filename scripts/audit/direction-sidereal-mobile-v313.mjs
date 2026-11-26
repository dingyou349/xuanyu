// Exercise real sidereal progression controls and chart in narrow browser viewports.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const out=process.env.HOROSA_SIDEREAL_MOBILE_OUT||'.artifacts/direction-progressions-v313/sidereal-mobile';
const web=process.env.HOROSA_PROGRESSION_WEB||'http://127.0.0.1:5245';
const profile={id:'progressions-mobile-v313',name:'推运手机对照',gender:'male',date:'1990-05-18',time:'10:00:00',zone:'+08:00',latitude:30.25,longitude:120.16666666666667,createdAt:1,updatedAt:1};
const page=await new BrowserSession().open(),results={},failures=[];
const panel=`document.querySelector('.direction-sidereal-progression')`;
const trace=`(()=>{const f=window.fetch.bind(window);window.__mobileProgRequests=[];window.fetch=async(...a)=>{let b;try{b=JSON.parse(a[1]?.body||'null')}catch{};const e=b?.method==='progressions'?{body:b,done:false}:null;if(e)window.__mobileProgRequests.push(e);const r=await f(...a);if(e){e.status=r.status;try{e.response=await r.clone().json()}catch{}e.done=true}return r}})()`;
await mkdir(out,{recursive:true});
const touch=async selector=>{
 const pt=await page.evaluate(`(()=>{const e=${selector};e.scrollIntoView({block:'center',inline:'nearest'});const r=e.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,t=document.elementFromPoint(x,y);return{x,y,target:t?.outerHTML.slice(0,180)}})()`);
 await page.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:pt.x,y:pt.y}]});
 await page.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await pause(300);return pt;
};
const select=async(label,value)=>page.evaluate(`(()=>{const e=${panel}.querySelector('[aria-label="${label}"]');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,${JSON.stringify(value)});e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
try{
 await page.send('Page.addScriptToEvaluateOnNewDocument',{source:trace});
 await page.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)})}`});
 await page.navigate(`${web}/#chart/direction`);await page.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')&&!!document.querySelector('.direction-stage-main tbody tr')`,{timeout:120000});
 await page.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar button')].find(e=>e.textContent.trim()==='恒星推运')).click();true`);
 await page.waitFor(`!!document.querySelector('[aria-label="恒星推运面板"] [data-chart="推运"][data-body="Sun"]')`,{timeout:120000});
 for(const width of [320,360,390]){
  await page.resize(width,844);
  await page.waitFor(`!!${panel}?.querySelector('[aria-label^="推运双盘"] [data-chart="推运"][data-body="Sun"]')&&!!${panel}.querySelector('tbody tr')`,{timeout:120000});await pause(300);
  const initial=await page.evaluate(`(()=>{const p=${panel},rect=e=>{const b=e.getBoundingClientRect();return{left:b.left,right:b.right,width:b.width,height:b.height,scroll:e.scrollWidth,client:e.clientWidth}},ctx=document.createElement('canvas').getContext('2d');return{page:document.documentElement.scrollWidth,wheel:rect(p.querySelector('[aria-label^="推运双盘"]')),controls:[...p.querySelectorAll('select,input:not([type=checkbox]),button,.pd-checkbox-wrap')].filter(e=>e.getClientRects().length).map(e=>{const s=getComputedStyle(e);let text=null;if(e.tagName==='SELECT'){ctx.font=s.font;const options=[...e.options].map(o=>({value:o.textContent,width:ctx.measureText(o.textContent).width})).sort((a,b)=>b.width-a.width);text={...options[0],available:e.clientWidth-parseFloat(s.paddingLeft)-parseFloat(s.paddingRight)}}return{name:e.getAttribute('aria-label')||e.innerText,...rect(e),text}}),table:rect(p.querySelector('table').parentElement)}})()`);
  results[width]={initial};
  if(initial.page>width+1||initial.wheel.left<0||initial.wheel.right>width+1||initial.controls.some(e=>e.left<0||e.right>width+1||e.height<44)||initial.controls.some(e=>e.text&&e.text.width+2>e.text.available))failures.push({width,error:'clipped content, option text, or touch target'});
  await page.evaluate(`${panel}.querySelector('.horosa-pd-toolbar').scrollIntoView({block:'start'});true`);await page.screenshot(`${out}/controls-${width}.png`);
  await touch(`${panel}.querySelector('.return-mobile-positions summary')`);
  const positions=await page.evaluate(`(()=>{const d=${panel}.querySelector('.return-mobile-positions');return{open:d.open,groups:[...d.querySelectorAll('section')].map(e=>({label:e.getAttribute('aria-label'),rows:e.querySelectorAll('li').length,text:e.textContent}))}})()`);results[width].positions=positions;
  if(!positions.open||positions.groups.length!==2||positions.groups.some(g=>g.rows<1||!g.text.includes('太阳')))failures.push({width,error:'mobile positions'});
  await page.screenshot(`${out}/positions-${width}.png`);await page.evaluate(`${panel}.querySelector('.return-mobile-positions').open=false;true`);
  await touch(`${panel}.querySelector('.pd-checkbox-wrap')`);
  const checked=await page.evaluate(`${panel}.querySelector('[aria-label="恒星推运相位0度"]').checked`);
  if(checked)failures.push({width,error:'checkbox touch'});
  await touch(`${panel}.querySelector('.pd-checkbox-wrap')`);
  await page.waitFor(`${panel}?.querySelectorAll('[role=tab]').length===3`,{timeout:120000});
  await touch(`${panel}.querySelectorAll('[role=tab]')[2]`);await select('小推运月长算法','synodic');
  await page.waitFor(`window.__mobileProgRequests.some(r=>r.done&&r.body.params.minorVariant==='synodic'&&r.status===200)`,{timeout:120000});
  const before=await page.evaluate(`window.__mobileProgRequests.length`);
  await select('小推运月长算法','sidereal');
  await page.waitFor(`window.__mobileProgRequests.slice(${before}).some(r=>r.done&&r.body.params.minorVariant==='sidereal'&&r.status===200)`,{timeout:120000});
  await page.waitFor(`(()=>{const r=window.__mobileProgRequests.findLast(r=>r.done&&r.body.params.minorVariant==='sidereal'&&r.status===200)?.response?.Result;const expected=r?.methods.find(m=>m.method==='minor')?.positions.find(p=>p.id==='Sun')?.lon;const node=${panel}?.querySelector('[data-chart="推运"][data-body="Sun"]');const actual=node?Number(node.getAttribute('data-longitude')):NaN;return Number.isFinite(expected)&&Math.abs(expected-actual)<0.00001})()`,{timeout:120000});
  results[width].selection=await page.evaluate(`({method:(${panel}.querySelector('[role=tab][aria-selected=true]')?.textContent.includes('小推运')?'minor':'other'),variant:${panel}.querySelector('[aria-label="小推运月长算法"]').value,rows:${panel}.querySelectorAll('tbody tr').length})`);
  if(results[width].selection.method!=='minor'||results[width].selection.variant!=='sidereal'||results[width].selection.rows<1)failures.push({width,error:'method or month selection'});
  const speed=await page.evaluate(`(()=>{const r=window.__mobileProgRequests.findLast(r=>r.done&&r.body.params.minorVariant==='sidereal'&&r.status===200).response.Result;const value=r.methods.find(m=>m.method==='minor').positions.find(p=>p.id==='Sun').lonspeed;const row=[...${panel}.querySelectorAll('tbody tr')].find(e=>e.textContent.includes('太阳'));return{value,text:row?.textContent||''}})()`);results[width].speed=speed;
  if(typeof speed.value!=='number'||!speed.text.includes(speed.value.toFixed(5)+'°/日'))failures.push({width,error:'actual speed'});
  await page.evaluate(`window.__mobileSnapshot={module:'vedicprog',snapshotText:''};window.dispatchEvent(new CustomEvent('horosa:refresh-module-snapshot',{detail:window.__mobileSnapshot}));true`);
  await page.waitFor(`!!window.__mobileSnapshot?.snapshotText`,{timeout:120000});
  const snapshot=await page.evaluate(`(()=>{const stored=JSON.parse(localStorage.getItem('horosa.ai.snapshot.module.v1.vedicprog')||'{}');return{length:window.__mobileSnapshot.snapshotText.length,equal:stored.content===window.__mobileSnapshot.snapshotText.trim(),invalidated:!!stored.invalidated,method:stored.meta?.method}})()`);results[width].snapshot=snapshot;
  if(!snapshot.equal||snapshot.invalidated||snapshot.method!=='minor')failures.push({width,error:'snapshot refresh'});
  await page.evaluate(`(()=>{const e=${panel}.querySelector('.desktop-table-container');e.scrollTop=0;e.scrollLeft=0;e.scrollIntoView({block:'center'});return true})()`);await pause(200);
  const point=await page.evaluate(`(()=>{const r=${panel}.querySelector('.desktop-table-container').getBoundingClientRect();return{x:r.left+r.width/2,y:Math.min(innerHeight-100,r.bottom-35)}})()`);
  await page.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
  for(let dy=30;dy<=150;dy+=30){await page.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:point.x,y:point.y-dy}]});await pause(25);}
  await page.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await pause(250);
  results[width].tableScroll=await page.evaluate(`(()=>{const e=${panel}.querySelector('.desktop-table-container');return{top:e.scrollTop,width:e.scrollWidth,client:e.clientWidth}})()`);
  if(results[width].tableScroll.top<20)failures.push({width,error:'table touch scroll'});
  await page.screenshot(`${out}/table-${width}.png`);
 }
}finally{await writeFile(`${out}/report.json`,JSON.stringify({results,failures},null,2));await page.close()}
console.log(JSON.stringify({widths:Object.keys(results),failures}));if(failures.length)process.exitCode=1;
