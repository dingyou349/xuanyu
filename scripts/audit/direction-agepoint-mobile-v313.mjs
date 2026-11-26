// Check real option labels, age input, and touch scrolling at narrow viewport widths.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';

const out=process.env.HOROSA_AGEPOINT_MOBILE_OUT||'.artifacts/direction-agepoint-v313-mobile';
const web=process.env.HOROSA_AGEPOINT_WEB||'http://127.0.0.1:5224';
const profile={id:'agepoint-mobile-v313',name:'年龄点手机对照',gender:'male',date:'1990-05-18',time:'10:00:00',zone:'+08:00',latitude:30.25,longitude:120.16666666666667,createdAt:1,updatedAt:1};
const page=await new BrowserSession().open(),results={},failures=[];
await mkdir(out,{recursive:true});
try{
 await page.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)});localStorage.removeItem('horosa.direction.settings.v1')}`});
 await page.navigate(`${web}/#chart/direction`);
 await page.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});
 await page.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='年龄推进点')).click();true`);
 await page.waitFor(`document.querySelectorAll('.direction-agepoint tbody tr').length===73`,{timeout:120000});
 for(const width of [320,360,390]){
  await page.resize(width,844);await pause(200);
  const options=await page.evaluate(`([...document.querySelectorAll('.direction-agepoint select')].map(e=>[...e.options].map(o=>o.value)))`);
  const checks=[];
  for(let index=0;index<options.length;index++)for(const value of options[index]){
   await page.evaluate(`(()=>{const e=document.querySelectorAll('.direction-agepoint select')[${index}];Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,${JSON.stringify(value)});e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
   await page.waitFor(`document.querySelectorAll('.direction-agepoint select')[${index}].value===${JSON.stringify(value)}`);
   await page.waitFor(`!!document.querySelector('.direction-agepoint tbody tr')`,{timeout:120000});
   const check=await page.evaluate(`(()=>{const e=document.querySelectorAll('.direction-agepoint select')[${index}],s=getComputedStyle(e),ctx=document.createElement('canvas').getContext('2d'),d=e.parentElement.querySelector('.direction-agepoint-choice-description'),r=e.getBoundingClientRect();ctx.font=[s.fontStyle,s.fontWeight,s.fontSize,s.fontFamily].join(' ');const dr=d?.getBoundingClientRect();return {label:e.getAttribute('aria-label'),value:e.value,text:e.selectedOptions[0].textContent,textWidth:ctx.measureText(e.selectedOptions[0].textContent).width,available:e.clientWidth-parseFloat(s.paddingLeft)-parseFloat(s.paddingRight),left:r.left,right:r.right,height:r.height,description:d?{text:d.textContent,display:getComputedStyle(d).display,width:d.clientWidth,scrollWidth:d.scrollWidth,left:dr.left,right:dr.right}:null}})()`);
   checks.push(check);
   const desc=check.description;
   if(check.height<44||check.left<0||check.right>width||check.textWidth>check.available&&(!desc||desc.display==='none'||desc.text!==check.text||desc.scrollWidth>desc.width+1||desc.left<0||desc.right>width))failures.push({width,error:'option label or touch size',check});
  }
  await page.evaluate(`(()=>{const e=document.querySelectorAll('.direction-agepoint select')[0];Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,'koch');e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
  await page.waitFor(`!!document.querySelector('.direction-agepoint tbody tr')`,{timeout:120000});
  await page.evaluate(`document.querySelector('[aria-label="Huber 目标年龄"]').scrollIntoView({block:'center'});true`);await pause(150);
  const target=await page.evaluate(`(()=>{const r=document.querySelector('[aria-label="Huber 目标年龄"]').getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2,height:r.height}})()`);
  await page.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:target.x,y:target.y}]});
  await page.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await page.send('Input.dispatchKeyEvent',{type:'keyDown',key:'a',code:'KeyA',windowsVirtualKeyCode:65,modifiers:2});
  await page.send('Input.dispatchKeyEvent',{type:'keyUp',key:'a',code:'KeyA',windowsVirtualKeyCode:65,modifiers:2});
  for(const digit of '35')await page.send('Input.insertText',{text:digit});
  await page.waitFor(`document.querySelector('[aria-label="Huber 目标年龄"]').value==='35'`,{timeout:5000});
  await page.waitFor(`document.querySelector('.direction-agepoint-content')?.textContent.includes('35 岁：')`);
  await page.evaluate(`document.querySelector('.direction-agepoint-table').scrollIntoView({block:'center'});true`);await pause(150);
  const table=await page.evaluate(`(()=>{const e=document.querySelector('.direction-agepoint-table'),r=e.getBoundingClientRect();return{x:r.right-25,y:Math.min(innerHeight-100,Math.max(120,r.y+100)),width:e.clientWidth,scrollWidth:e.scrollWidth,scrollLeft:e.scrollLeft,hit:document.elementFromPoint(r.right-25,Math.min(innerHeight-100,Math.max(120,r.y+100)))?.outerHTML.slice(0,160),touchAction:getComputedStyle(e).touchAction}})()`);
  await page.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:table.x,y:table.y}]});
  for(let dx=20;dx<=120;dx+=20){await page.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:table.x-dx,y:table.y}]});await pause(30);}
  await page.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await pause(300);
  table.afterScroll=await page.evaluate(`document.querySelector('.direction-agepoint-table').scrollLeft`);
  const pageWidth=await page.evaluate(`document.documentElement.scrollWidth`);
  if(target.height<36||pageWidth>width||table.scrollWidth<=table.width||table.afterScroll<=table.scrollLeft)failures.push({width,error:'target or touch scroll',target,table,pageWidth});
  results[width]={checks,target,table,pageWidth};
  await page.evaluate(`document.querySelector('[aria-label="年龄推进点推进方式"]').scrollIntoView({block:'center'});true`);await pause(100);await page.screenshot(`${out}/controls-${width}.png`);
 }
}finally{await writeFile(`${out}/report.json`,JSON.stringify({results,failures},null,2));await page.close();}
console.log(JSON.stringify({widths:Object.keys(results),failures},null,2));if(failures.length)process.exitCode=1;
