// Exercise the real native service from an isolated browser profile.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const origin=process.env.HOROSA_AGEPOINT_WEB||'http://127.0.0.1:5208';
const output='.artifacts/direction-agepoint-v313';
await mkdir(output,{recursive:true});
const profile={id:'agepoint-audit',name:'年龄点对照',gender:'male',date:'1990-05-18',time:'10:00:00',zone:'+08:00',latitude:30.25,longitude:120.16666666666667,createdAt:1,updatedAt:1};
const set=`(e,v)=>{Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,v);e.dispatchEvent(new Event('change',{bubbles:true}))}`;
const page=await new BrowserSession().open();const report={states:[],mobile:[]};
try{
 await page.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(origin)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)});}`});
 await page.navigate(`${origin}/#chart/direction`);
 await page.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:90000});
 await page.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='年龄推进点')).click();true`);
 await page.waitFor(`!!document.querySelector('.direction-agepoint table tbody tr')`,{timeout:120000,label:'native agepoint rows'});
 async function capture(stage,expectedRows,needle){
  const state=await page.evaluate(`(()=>{const p=document.querySelector('.direction-agepoint'),r=JSON.parse(localStorage.getItem('horosa.ai.snapshot.module.v1.agepoint')||'{}');return {rows:p.querySelectorAll('tbody tr').length,settings:p.querySelector('.direction-agepoint-note')?.textContent,first:p.querySelector('tbody tr')?.innerText,summary:p.querySelector('.direction-agepoint-crossings')?.innerText,snapshot:r.content,invalidated:!!r.invalidated,source:!!r.meta?.sourceSignature}})()`);
  report.states.push({stage,...state,snapshot:undefined});console.log(JSON.stringify(report.states.at(-1)));
  if(state.rows!==expectedRows||!state.settings?.includes(needle)||!state.snapshot?.includes(needle)||state.invalidated||!state.source)throw Error(`${stage}: rows/settings/snapshot mismatch`);
 }
 await capture('default',73,'推进方式=Koch');
 for(const [label,value] of [['年龄推进点推进方式','equal5'],['年龄推进点事件','conj'],['年龄推进点年长','sidereal'],['年龄推进点年限','100']]){
  await page.evaluate(`(${set})(document.querySelector('[aria-label=${JSON.stringify(label)}]'),${JSON.stringify(value)});true`);
 }
 await page.waitFor(`document.querySelectorAll('.direction-agepoint tbody tr').length===101&&document.querySelector('.direction-agepoint-note')?.textContent.includes('恒星年')`,{timeout:120000,label:'changed settings result'});
 await capture('changed',101,'推进方式=等速');
 await page.screenshot(`${output}/desktop.png`);
 for(const width of [320,390]){
  await page.resize(width,844);await pause(300);
  const measure=await page.evaluate(`(()=>{const p=document.querySelector('.direction-agepoint');return {width:innerWidth,document:document.documentElement.scrollWidth,selects:[...p.querySelectorAll('select')].map(e=>({width:e.getBoundingClientRect().width,height:e.getBoundingClientRect().height})),tableWidth:p.querySelector('.direction-agepoint-table').scrollWidth,tableBox:p.querySelector('.direction-agepoint-table').clientWidth}})()`);
  report.mobile.push(measure);console.log(JSON.stringify(measure));
  if(measure.document>width||measure.selects.some(c=>c.width<44||c.height<44))throw Error(`${width}px mobile overflow or small controls`);
  await page.screenshot(`${output}/mobile-${width}.png`);
 }
}catch(error){
 report.failure={message:String(error),state:await page.evaluate(`({text:document.querySelector('.direction-agepoint')?.innerText?.slice(0,1200),url:location.href})`).catch(()=>null)};
 console.error(JSON.stringify(report.failure));throw error;
}finally{await writeFile(`${output}/report.json`,JSON.stringify(report,null,2));await page.close();}
