// Exercise the date-chart controls and measure their selected labels at mobile widths.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const out=process.env.HOROSA_PDCHART_MOBILE_OUT||'G:/CodexTemp/horosa-progressions-verify/pdchart-mobile-v313';
const web=process.env.HOROSA_PDCHART_WEB||'http://127.0.0.1:5253';
const profile={id:'pdchart-mobile-v313',name:'主限法盘手机对照',gender:'male',date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
const page=await new BrowserSession().open(),report={widths:[],failures:[]};
await mkdir(out,{recursive:true});
try{
 await page.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)});}`});
 await page.navigate(`${web}/#chart/direction`);
 await page.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});
 await page.evaluate(`([...document.querySelectorAll('.sidebar-tab-item')].find(e=>e.textContent.trim()==='主限法盘')).click();true`);
 await page.waitFor(`!!document.querySelector('[aria-label="主限法盘"] [data-chart="主限"][data-body]')`,{timeout:120000});
 for(const width of [320,360,390]){
  await page.resize(width,844);await pause(300);
  await page.waitFor(`!!document.querySelector('[aria-label="主限法盘"] svg[role="img"]')`,{timeout:120000});
  await page.evaluate(`document.querySelector('[aria-label="主限法盘"]').scrollIntoView({block:'start'});true`);await pause(150);
  await page.screenshot(`${out}/wheel-${width}.png`);
  await page.evaluate(`document.querySelector('.pdchart-side').scrollIntoView({block:'start'});true`);await pause(150);
  await page.screenshot(`${out}/controls-${width}.png`);
  const state=await page.evaluate(`(()=>{
   const panel=document.querySelector('[aria-label="主限法盘"]'),ctx=document.createElement('canvas').getContext('2d');
   const rect=e=>{const r=e.getBoundingClientRect();return {left:r.left,right:r.right,width:r.width,height:r.height}};
   const controls=[...panel.querySelectorAll('.pdchart-side select,.pdchart-side input,.pdchart-side button,.pdchart-side summary')].filter(e=>e.getClientRects().length).map(e=>{
    const s=getComputedStyle(e),r=rect(e);ctx.font=[s.fontStyle,s.fontWeight,s.fontSize,s.fontFamily].join(' ');
    return {...r,label:e.getAttribute('aria-label')||e.textContent.trim(),tag:e.tagName,
     available:e.clientWidth-parseFloat(s.paddingLeft)-parseFloat(s.paddingRight),
     options:e.tagName==='SELECT'?[...e.options].map(o=>({value:o.value,label:o.textContent,disabled:o.disabled,textWidth:ctx.measureText(o.textContent).width})):[]};
   });
   return {width:innerWidth,document:document.documentElement.scrollWidth,controls,wheel:rect(panel.querySelector('svg[role="img"]')),positions:!!panel.querySelector('[aria-label="手机星体位置"]')};
  })()`);
  report.widths.push(state);
  if(state.document>width||state.wheel.left<0||state.wheel.right>width||!state.positions)report.failures.push({width,error:'page, chart, or mobile positions',state});
  state.clippedOptions=[];
  for(const control of state.controls){
   if(control.left<0||control.right>width||control.height<44)report.failures.push({width,error:'control boundary or touch size',control});
   for(const option of control.options.filter(o=>!o.disabled&&o.textWidth>control.available+1)){
    await page.evaluate(`(()=>{const e=document.querySelector('[aria-label="主限法盘"] [aria-label='+JSON.stringify(${JSON.stringify(control.label)})+']');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,${JSON.stringify(option.value)});e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
    const description=await page.evaluate(`(()=>{const e=document.querySelector('[aria-label="主限法盘"] [aria-label='+JSON.stringify(${JSON.stringify(control.label)})+']').parentElement.querySelector('.pdchart-choice-description'),r=e?.getBoundingClientRect();return e?{text:e.textContent,display:getComputedStyle(e).display,left:r.left,right:r.right,width:e.clientWidth,scrollWidth:e.scrollWidth}:null})()`);
    state.clippedOptions.push({label:control.label,option,description});
    if(!description||description.display==='none'||description.text!==option.label||description.left<0||description.right>width||description.scrollWidth>description.width+1)report.failures.push({width,error:'option label clipped',label:control.label,option,description});
   }
  }
 }
}finally{await writeFile(`${out}/report.json`,JSON.stringify(report,null,2));await page.close();}
console.log(JSON.stringify({widths:report.widths.map(x=>x.width),failures:report.failures},null,2));if(report.failures.length)process.exitCode=1;
