// Exercise every native select choice and the long reverse-pass list at phone widths.
import { BrowserSession, pause } from './lib/browser-session.mjs';
import { mkdir, writeFile } from 'node:fs/promises';
const out=process.env.HOROSA_RETURNS_MOBILE_OUT||'.artifacts/direction-extrareturns-v313-mobile';
const web=process.env.HOROSA_EXTRA_RETURNS_WEB||'http://127.0.0.1:5224';
const profile={id:'extrareturns-mobile-v313',name:'多重回归手机对照',gender:'male',date:'1990-05-18',time:'10:00:00',zone:'+08:00',latitude:30.25,longitude:120.16666666666667,createdAt:1,updatedAt:1};
const page=await new BrowserSession().open(),results={},failures=[];await mkdir(out,{recursive:true});
const panel=`document.querySelector('.extra-returns-panel')`;
try{
 await page.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)});const f=window.fetch.bind(window);window.__returnsRequests=[];window.fetch=async(...a)=>{let b;try{b=JSON.parse(a[1]?.body||'null')}catch{};const e=b?.method==='planetreturn'?{body:b,done:false}:null;if(e)window.__returnsRequests.push(e);const r=await f(...a);if(e){e.status=r.status;e.done=true}return r}}`});
 await page.navigate(`${web}/#chart/direction`);await page.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});
 await page.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='多重回归')).click();true`);
 await page.waitFor(`!!${panel}?.querySelector('.extra-returns-foot')`,{timeout:120000});
 for(const width of [320,360,390]){
  await page.resize(width,844);await pause(200);
  const choices=await page.evaluate(`[...${panel}.querySelectorAll('select')].map(e=>[...e.options].map(o=>o.value))`),checks=[];
  for(let index=0;index<choices.length;index++)for(const value of choices[index]){
   const previous=await page.evaluate(`({body:${panel}.querySelectorAll('select')[0].value,count:Number(${panel}.querySelectorAll('select')[1].value),start:window.__returnsRequests.length})`);
   await page.evaluate(`(()=>{const e=${panel}.querySelectorAll('select')[${index}];Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,${JSON.stringify(value)});e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
   const body=index===0?value:previous.body,count=index===1?Number(value):previous.count;
   await page.waitFor(`${panel}.querySelectorAll('select')[${index}].value===${JSON.stringify(value)}`);
   if((index===0&&value!==previous.body)||(index===1&&Number(value)!==previous.count))await page.waitFor(`(()=>{const r=window.__returnsRequests.slice(${previous.start}).findLast(x=>x.body.params.body===${JSON.stringify(body)}&&Number(x.body.params.count)===${count});return r?.done&&r.status===200&&${panel}.querySelectorAll('.extra-returns-item').length===${count}})()`,{timeout:180000});
   const check=await page.evaluate(`(()=>{const e=${panel}.querySelectorAll('select')[${index}],s=getComputedStyle(e),r=e.getBoundingClientRect(),ctx=document.createElement('canvas').getContext('2d');ctx.font=[s.fontStyle,s.fontWeight,s.fontSize,s.fontFamily].join(' ');return {label:e.getAttribute('aria-label'),value:e.value,text:e.selectedOptions[0].textContent,textWidth:ctx.measureText(e.selectedOptions[0].textContent).width,available:e.clientWidth-parseFloat(s.paddingLeft)-parseFloat(s.paddingRight),left:r.left,right:r.right,height:r.height}})()`);
   checks.push(check);if(check.height<44||check.left<0||check.right>width||check.textWidth>check.available+1)failures.push({width,error:'option label or touch size',check});
  }
  const start=await page.evaluate(`window.__returnsRequests.length`);
  await page.evaluate(`(()=>{const e=${panel}.querySelectorAll('select')[0];Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,'Mercury');e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
  await page.waitFor(`(()=>{const r=window.__returnsRequests.slice(${start}).findLast(x=>x.body.params.body==='Mercury'&&Number(x.body.params.count)===12);return r?.done&&r.status===200&&${panel}.querySelectorAll('.extra-returns-item').length===12&&!!${panel}.querySelector('.extra-returns-pass')})()`,{timeout:180000});
  const layout=await page.evaluate(`(()=>{const p=${panel},box=e=>{const r=e.getBoundingClientRect();return {left:r.left,right:r.right,width:r.width,scrollWidth:e.scrollWidth,clientWidth:e.clientWidth}},passes=[...p.querySelectorAll('.extra-returns-pass')].map(e=>[...e.children].map(box));return {page:document.documentElement.scrollWidth,panel:box(p),rows:[...p.querySelectorAll('.extra-returns-item')].map(box),passes}})()`);
  if(layout.page>width||layout.rows.some(x=>x.scrollWidth>x.clientWidth+1)||layout.passes.some(row=>row.some(x=>x.scrollWidth>x.clientWidth+1)||row.some((x,i)=>i&&x.left<row[i-1].right-1)))failures.push({width,error:'result overflow or overlapping pass',layout});
  await page.evaluate(`${panel}.querySelector('.extra-returns-pass').scrollIntoView({block:'center'});true`);await pause(150);await page.screenshot(`${out}/passes-${width}.png`);
  const before=await page.evaluate(`(()=>{const e=${panel}.querySelector('.extra-returns-list'),r=e.getBoundingClientRect();return {y:r.y,scrollTop:document.scrollingElement.scrollTop}})()`);
  const point={x:Math.round(width/2),y:Math.min(700,Math.round(844*.78))};
  await page.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
  for(let dy=40;dy<=320;dy+=40){await page.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:point.x,y:point.y-dy}]});await pause(30);}
  await page.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await pause(300);
  const after=await page.evaluate(`(()=>{const e=${panel}.querySelector('.extra-returns-list'),r=e.getBoundingClientRect();return {y:r.y,scrollTop:document.scrollingElement.scrollTop}})()`);
  if(after.y>=before.y-5)failures.push({width,error:'touch scroll',before,after});
  results[width]={checks,layout,touch:{before,after}};
  await page.evaluate(`${panel}.querySelector('select').scrollIntoView({block:'center'});true`);await pause(120);await page.screenshot(`${out}/controls-${width}.png`);
 }
}finally{await writeFile(`${out}/report.json`,JSON.stringify({results,failures},null,2));await page.close();}
console.log(JSON.stringify({widths:Object.keys(results),failures}));if(failures.length)process.exitCode=1;
