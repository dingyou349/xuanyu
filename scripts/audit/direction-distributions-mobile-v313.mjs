// Check every option label, term settings and table touch scrolling on phones.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';

const out=process.env.HOROSA_DISTRIBUTIONS_MOBILE_OUT||'.artifacts/direction-distributions-v313-mobile';
const web=process.env.HOROSA_DISTRIBUTIONS_WEB||'http://127.0.0.1:5224';
const profile={id:'distributions-mobile-v313',name:'界推运手机对照',gender:'male',date:'1990-05-18',time:'10:00:00',zone:'+08:00',latitude:30.25,longitude:120.16666666666667,createdAt:1,updatedAt:1};
const page=await new BrowserSession().open(),results={},failures=[];
await mkdir(out,{recursive:true});
try{
 await page.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)});localStorage.removeItem('horosa.direction.settings.v1');const f=window.fetch.bind(window);window.__distRequests=[];window.fetch=async(...a)=>{let b;try{b=JSON.parse(a[1]?.body||'null')}catch{};const e=b?.method==='term_distributions'?{body:b,done:false}:null;if(e)window.__distRequests.push(e);const r=await f(...a);if(e){e.status=r.status;e.done=true}return r}}`});
 await page.navigate(`${web}/#chart/direction`);
 await page.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});
 await page.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='界推运')).click();true`);
 await page.waitFor(`document.querySelectorAll('.direction-distributions table').length===2`,{timeout:120000});
 for(const width of [320,360,390]){
  await page.resize(width,844);await pause(200);
  const options=await page.evaluate(`([...document.querySelectorAll('.direction-distributions select')].map(e=>[...e.options].map(o=>o.value)))`),checks=[];
  for(let index=0;index<options.length;index++)for(const value of options[index]){
   await page.evaluate(`(()=>{const e=document.querySelectorAll('.direction-distributions select')[${index}];Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,${JSON.stringify(value)});e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
   await page.waitFor(`document.querySelectorAll('.direction-distributions select')[${index}].value===${JSON.stringify(value)}`);
   await page.waitFor(`document.querySelectorAll('.direction-distributions table').length===2`,{timeout:120000});
   const check=await page.evaluate(`(()=>{const e=document.querySelectorAll('.direction-distributions select')[${index}],s=getComputedStyle(e),ctx=document.createElement('canvas').getContext('2d'),d=e.parentElement.querySelector('.direction-distributions-choice-description'),r=e.getBoundingClientRect();ctx.font=[s.fontStyle,s.fontWeight,s.fontSize,s.fontFamily].join(' ');const dr=d?.getBoundingClientRect();return {label:e.getAttribute('aria-label'),value:e.value,text:e.selectedOptions[0].textContent,textWidth:ctx.measureText(e.selectedOptions[0].textContent).width,available:e.clientWidth-parseFloat(s.paddingLeft)-parseFloat(s.paddingRight),left:r.left,right:r.right,height:r.height,description:d?{text:d.textContent,display:getComputedStyle(d).display,width:d.clientWidth,scrollWidth:d.scrollWidth,left:dr.left,right:dr.right}:null}})()`);
   checks.push(check);const d=check.description;
   if(check.height<44||check.left<0||check.right>width||check.textWidth>check.available&&(!d||d.display==='none'||d.text!==check.text||d.scrollWidth>d.width+1||d.left<0||d.right>width))failures.push({width,error:'option label or touch size',check});
  }
  await page.evaluate(`document.querySelector('.direction-distributions-terms summary').scrollIntoView({block:'center'});document.querySelector('.direction-distributions-terms summary').click();true`);await pause(100);
  const terms=await page.evaluate(`(()=>{const e=document.querySelector('.direction-distributions-terms-content'),r=e.getBoundingClientRect();return {left:r.left,right:r.right,buttons:[...e.querySelectorAll('button')].map(x=>({label:x.textContent,width:x.getBoundingClientRect().width,height:x.getBoundingClientRect().height}))}})()`);
  if(terms.left<0||terms.right>width||terms.buttons.length!==5||terms.buttons.some(b=>b.height<44))failures.push({width,error:'term controls',terms});
  await page.screenshot(`${out}/terms-${width}.png`);
  for(const index of [1,2,3,4,0]){
   await page.evaluate(`document.querySelectorAll('.direction-distributions-terms-content button')[${index}].scrollIntoView({block:'center'});true`);await pause(80);
   const point=await page.evaluate(`(()=>{const r=document.querySelectorAll('.direction-distributions-terms-content button')[${index}].getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}})()`);
   await page.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
   await page.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   await page.waitFor(`document.querySelector('.direction-distributions-terms summary').textContent.includes(${JSON.stringify(terms.buttons[index].label)})`);
   if(index===4)await page.waitFor(`!!document.querySelector('[aria-label="界推运自定义界表JSON"]')`);
   else await page.waitFor(`(()=>{const r=window.__distRequests.at(-1);return r?.done&&r.status===200&&r.body.params.termsVariant===${index}&&document.querySelectorAll('.direction-distributions table').length===2})()`,{timeout:120000});
  }
  await page.evaluate(`document.querySelector('.direction-distributions-terms summary').click();true`);
  const tables=[];
  for(let index=0;index<2;index++){
   await page.evaluate(`document.querySelectorAll('.direction-distributions-table')[${index}].scrollIntoView({block:'center'});true`);await pause(150);
   const table=await page.evaluate(`(()=>{const e=document.querySelectorAll('.direction-distributions-table')[${index}],r=e.getBoundingClientRect();return{x:r.right-25,y:Math.min(innerHeight-100,Math.max(120,r.y+100)),width:e.clientWidth,scrollWidth:e.scrollWidth,scrollLeft:e.scrollLeft}})()`);
   if(table.scrollWidth>table.width){
    await page.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:table.x,y:table.y}]});
    for(let dx=20;dx<=120;dx+=20){await page.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:table.x-dx,y:table.y}]});await pause(30);}
    await page.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await pause(300);
   }
   table.afterScroll=await page.evaluate(`document.querySelectorAll('.direction-distributions-table')[${index}].scrollLeft`);tables.push(table);
   if(table.scrollWidth>table.width&&table.afterScroll<=table.scrollLeft)failures.push({width,error:'table touch scroll',index,table});
  }
  const pageWidth=await page.evaluate(`document.documentElement.scrollWidth`);if(pageWidth>width)failures.push({width,error:'page overflow',pageWidth});
  results[width]={checks,terms,tables,pageWidth};
  await page.evaluate(`(()=>{const e=document.querySelector('[aria-label="界推运时间算法"]');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,'classical');e.dispatchEvent(new Event('change',{bubbles:true}));e.scrollIntoView({block:'center'});return true})()`);await pause(100);await page.screenshot(`${out}/controls-${width}.png`);
 }
}finally{await writeFile(`${out}/report.json`,JSON.stringify({results,failures},null,2));await page.close();}
console.log(JSON.stringify({widths:Object.keys(results),failures},null,2));if(failures.length)process.exitCode=1;
