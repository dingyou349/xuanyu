// Exercise the Persian panel on narrow browser viewports using a real native backend.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const out=process.env.HOROSA_PERSIAN_MOBILE_OUT||'.artifacts/direction-persian-v313/mobile';
const web=process.env.HOROSA_PERSIAN_WEB||'http://127.0.0.1:5245';
const profile={id:'persian-mobile-v313',name:'波斯向运手机对照',gender:'male',date:'1990-05-18',time:'10:00:00',zone:'+08:00',latitude:30.25,longitude:120.16666666666667,createdAt:1,updatedAt:1};
const page=await new BrowserSession().open(),results={},failures=[];
const panel=`document.querySelector('.direction-persian')`;
await mkdir(out,{recursive:true});
const touch=async selector=>{
 const pt=await page.evaluate(`(()=>{const e=${selector};e.scrollIntoView({block:'center',inline:'nearest'});const r=e.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,t=document.elementFromPoint(x,y);return{x,y,target:t?.outerHTML.slice(0,180)}})()`);
 await page.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:pt.x,y:pt.y}]});
 await page.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await pause(250);return pt;
};
const select=async(label,value)=>{
 await page.evaluate(`(()=>{const e=${panel}.querySelector('[aria-label="${label}"]');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,${JSON.stringify(value)});e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
 await page.waitFor(`!!${panel}.querySelector('[aria-label^="波斯向运双盘"] [data-chart="向运"][data-body="Sun"]')`,{timeout:120000});
};
try{
 await page.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)})}`});
 await page.resize(1440,1000);await page.navigate(`${web}/#chart/direction`);
 await page.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});
 await page.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar button')].find(e=>e.textContent.trim()==='波斯向运')).click();true`);
 await page.waitFor(`!!${panel}?.querySelector('[aria-label^="波斯向运双盘"] [data-chart="向运"][data-body="Sun"]')&&!!${panel}.querySelector('.persian-full-table tbody tr')`,{timeout:120000});
 for(const width of [320,360,390]){
  await page.resize(width,844);await pause(350);
  const initial=await page.evaluate(`(()=>{const p=${panel},rect=e=>{const b=e.getBoundingClientRect();return{left:b.left,right:b.right,width:b.width,height:b.height,scroll:e.scrollWidth,client:e.clientWidth}},ctx=document.createElement('canvas').getContext('2d');return{page:document.documentElement.scrollWidth,wheel:rect(p.querySelector('.persian-wheel')),controls:[...p.querySelectorAll('.persian-side select,.persian-side input,.persian-side button')].map(e=>{const s=getComputedStyle(e);let text=null;if(e.tagName==='SELECT'){ctx.font=s.font;const options=[...e.options].map(o=>({value:o.textContent,width:ctx.measureText(o.textContent).width})).sort((a,b)=>b.width-a.width);text={...options[0],available:e.clientWidth-parseFloat(s.paddingLeft)-parseFloat(s.paddingRight)}}return{name:e.getAttribute('aria-label')||e.innerText,...rect(e),text}}),tables:[...p.querySelectorAll('.persian-side table')].map(e=>({label:e.getAttribute('aria-label'),rows:e.querySelectorAll('tbody tr').length,...rect(e.parentElement)}))}})()`);
  results[width]={initial};
  if(initial.page>width+1||initial.wheel.left<0||initial.wheel.right>width+1||initial.controls.some(e=>e.left<0||e.right>width+1||e.height<44||e.width<44)||initial.controls.some(e=>e.text&&e.text.width+2>e.text.available)||initial.tables.some(e=>e.rows<1||e.left<0||e.right>width+1))failures.push({width,error:'clipped content, option text, or touch target'});
  await touch(`${panel}.querySelector('.return-mobile-positions summary')`);
  const positions=await page.evaluate(`(()=>{const d=${panel}.querySelector('.return-mobile-positions'),a=[...d.querySelectorAll('section')].map(e=>({label:e.getAttribute('aria-label'),text:e.textContent,rows:e.querySelectorAll('li').length})),r=d.querySelector('summary').getBoundingClientRect();return{open:d.open,summaryHeight:r.height,groups:a}})()`);results[width].positions=positions;
  if(!positions.open||positions.summaryHeight<44||positions.groups.length!==2||positions.groups.some(g=>g.rows<1||!g.text.includes('太阳')))failures.push({width,error:'mobile positions'});
  await page.screenshot(`${out}/positions-${width}.png`);await page.evaluate(`${panel}.querySelector('.return-mobile-positions').open=false;true`);
  await page.evaluate(`${panel}.querySelector('.persian-settings').scrollIntoView({block:'center'});true`);await page.screenshot(`${out}/controls-${width}.png`);
  await select('波斯向运年弧口径','naibod');await select('波斯向运方向','converse');
  const values=await page.evaluate(`({rate:${panel}.querySelector('[aria-label="波斯向运年弧口径"]').value,direction:${panel}.querySelector('[aria-label="波斯向运方向"]').value,rows:${panel}.querySelectorAll('.persian-full-table tbody tr').length})`);results[width].values=values;
  if(values.rate!=='naibod'||values.direction!=='converse'||values.rows<1)failures.push({width,error:'option change'});
  const before=await page.evaluate(`${panel}.querySelector('[aria-label="波斯向运目标分钟"]').value`);
  await touch(`${panel}.querySelector('[aria-label="波斯向运向后一步"]')`);
  const after=await page.evaluate(`${panel}.querySelector('[aria-label="波斯向运目标分钟"]').value`);results[width].step={before,after};if(before===after)failures.push({width,error:'touch step'});
  await page.evaluate(`(()=>{const e=${panel}.querySelector('.persian-full-table');e.scrollTop=0;e.scrollIntoView({block:'center'});return true})()`);await pause(200);
  const pt=await page.evaluate(`(()=>{const r=${panel}.querySelector('.persian-full-table').getBoundingClientRect();return{x:r.left+r.width/2,y:Math.min(innerHeight-30,r.top+r.height-25)}})()`);
  await page.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[pt]});
  for(let dy=30;dy<=150;dy+=30){await page.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:pt.x,y:pt.y-dy}]});await pause(25);}
  await page.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await pause(300);
  const scroll=await page.evaluate(`${panel}.querySelector('.persian-full-table').scrollTop`);results[width].scroll=scroll;if(scroll<20)failures.push({width,error:'table touch scroll'});
  await pause(800);results[width].extraTouch=await touch(`${panel}.querySelector('.persian-extra summary')`);
  const extra=await page.evaluate(`({open:${panel}.querySelector('.persian-extra').open,rows:${panel}.querySelectorAll('[aria-label="波斯向运位置相位表"] tbody tr').length})`);results[width].extra=extra;if(!extra.open||extra.rows<1)failures.push({width,error:'extra data'});
  await page.screenshot(`${out}/extra-${width}.png`);
  await page.evaluate(`${panel}.querySelector('.persian-extra').open=false;true`);
 }
}finally{await writeFile(`${out}/report.json`,JSON.stringify({results,failures},null,2));await page.close()}
console.log(JSON.stringify({widths:Object.keys(results),failures}));if(failures.length)process.exitCode=1;
