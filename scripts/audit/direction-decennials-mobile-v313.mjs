// Measure the actual selected option, any complete-label fallback, and viewport boundaries.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const out='.artifacts/direction-decennials-v313';await mkdir(out,{recursive:true});
const page=await new BrowserSession().open();
const profile={id:'decennials-v313-mobile',name:'十年大运手机对照',gender:'male',date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
const measurements={},failures=[];
const widths=process.env.HOROSA_AUDIT_WIDTHS?process.env.HOROSA_AUDIT_WIDTHS.split(',').map(Number):[320,360,381,390,768,851,1000,1100,1200,1279,1280,1366,1440];
try{
 await page.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin==='http://127.0.0.1:5223'){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)});localStorage.removeItem('horosa.direction.settings.v1')}`});
 await page.navigate('http://127.0.0.1:5223/#chart/direction');await page.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});
 await page.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar button')].find(e=>e.textContent.trim()==='十年大运')).click();true`);
 await page.waitFor(`!!document.querySelector('.decennials-tree [data-decennial-level="1"]')`,{timeout:120000});
 async function select(index,value){
  await page.evaluate(`(()=>{const e=document.querySelectorAll('.decennials-settings select')[${index}];Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,${JSON.stringify(value)});e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
  await page.waitFor(`document.querySelectorAll('.decennials-settings select')[${index}].value===${JSON.stringify(value)}`);await pause(80);
 }
 await select(4,'l4_in_l3');await page.waitFor(`document.querySelectorAll('.decennials-settings select').length===8`);
 for(const width of widths){
  await page.resize(width,844);await pause(150);
  if(width===1200){
   await select(3,'calendar_360');await page.evaluate(`document.querySelectorAll('.decennials-settings select')[3].scrollIntoView({block:'center'});true`);await pause(100);
   await page.screenshot(`${out}/calendar-360-1200.png`);
  }
  // The computed right padding already reserves the custom dropdown arrow.
  const base=await page.evaluate(`(()=>{const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');return {pageWidth:document.documentElement.scrollWidth,viewport:innerWidth,controls:[...document.querySelectorAll('.decennials-settings select')].map(e=>{const s=getComputedStyle(e);ctx.font=[s.fontStyle,s.fontWeight,s.fontSize,s.fontFamily].join(' ');return {available:e.clientWidth-parseFloat(s.paddingLeft)-parseFloat(s.paddingRight),selected:e.value,options:[...e.options].map(o=>({value:o.value,label:o.textContent,textWidth:ctx.measureText(o.textContent).width}))}})}})()`);
  if(base.pageWidth>width)failures.push({width,error:'document overflow',pageWidth:base.pageWidth});
  for(let index=0;index<base.controls.length;index++){
   // A parent choice changes labels in its child selectors, so measure each control afresh.
   const control=await page.evaluate(`(()=>{const e=document.querySelectorAll('.decennials-settings select')[${index}],s=getComputedStyle(e),ctx=document.createElement('canvas').getContext('2d');ctx.font=[s.fontStyle,s.fontWeight,s.fontSize,s.fontFamily].join(' ');return {labelWidth:e.parentElement.clientWidth,selectWidth:e.clientWidth,available:e.clientWidth-parseFloat(s.paddingLeft)-parseFloat(s.paddingRight),selected:e.value,options:[...e.options].map(o=>({value:o.value,label:o.textContent,textWidth:ctx.measureText(o.textContent).width}))}})()`);
   base.controls[index]=control;control.overflowChecks=[];
   for(const option of control.options.filter(o=>o.textWidth>control.available)){
    await select(index,option.value);
    const result=await page.evaluate(`(()=>{const e=document.querySelectorAll('.decennials-settings select')[${index}],label=e.parentElement;let d=label.querySelector('.decennials-selected-label');const next=label.nextElementSibling;if(!d&&${index}===3&&next?.tagName==='P'&&next.textContent.includes(e.selectedOptions[0].textContent))d=next;if(!d)return null;const r=d.getBoundingClientRect();return {text:d.textContent,display:getComputedStyle(d).display,width:d.clientWidth,scrollWidth:d.scrollWidth,left:r.left,right:r.right}})()`);
    control.overflowChecks.push({value:option.value,label:option.label,description:result});
    if(!result||result.display==='none'||!result.text.endsWith(option.label)||result.scrollWidth>result.width+1||result.left<0||result.right>width+1)failures.push({width,index,option,result});
    if(index===4&&option.value!=='l4_in_l3')await select(4,'l4_in_l3');
   }
  }
  measurements[width]=base;
  await page.evaluate(`document.querySelector('.decennials-settings').scrollIntoView({block:'start'});true`);await pause(100);await page.screenshot(`${out}/mobile-settings-${width}.png`);
  console.log('Measured width '+width+', failures '+failures.length);
 }
 await writeFile(`${out}/${process.env.HOROSA_AUDIT_WIDTHS?'mobile-control-measurements.sample.json':'mobile-control-measurements.json'}`,JSON.stringify({measurements,failures},null,2));
 console.log(JSON.stringify({widths:Object.keys(measurements),failures:failures.length}));if(failures.length)process.exitCode=1;
}finally{await page.close();}
