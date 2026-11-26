// Verify all lunar-phase content and the end of the timeline on narrow browser viewports.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const out=process.env.HOROSA_LUNATION_MOBILE_OUT||'.artifacts/direction-lunation-v313/mobile';
const web=process.env.HOROSA_LUNATION_WEB||'http://127.0.0.1:5224';
const profile={id:'lunation-mobile-v313',name:'月相手机对照',gender:'male',date:'1990-05-18',time:'10:00:00',zone:'+08:00',latitude:30.25,longitude:120.16666666666667,createdAt:1,updatedAt:1};
const page=await new BrowserSession().open(),results={},failures=[];await mkdir(out,{recursive:true});
const navigate=async(url)=>{const response=await page.send('Page.navigate',{url},120000);if(response.errorText)throw Error(response.errorText);await page.waitFor(`document.readyState !== 'loading' && document.body && document.body.innerText.trim().length > 40`,{timeout:120000,label:url})};
try{
 await page.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)})}`});
 await navigate(`${web}/#chart/direction`);await page.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});await page.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='月相推运')).click();true`);await page.waitFor(`!!document.querySelector('[data-testid="lunation-timeline"]')`,{timeout:120000});
 for(const width of [320,360,390]){
  await page.resize(width,844);await pause(400);
  const result=await page.evaluate(`(()=>{const p=document.querySelector('.lunation-panel'),els=[...p.querySelectorAll('.lunation-card,.lunation-phase-row,.lunation-time-row,.lunation-phase-row > span,.lunation-time-row > span')];return{width:innerWidth,page:document.documentElement.scrollWidth,phases:p.querySelectorAll('[data-testid="lunation-phase"]').length,rows:p.querySelectorAll('[data-testid="lunation-timeline"]').length,items:els.map(e=>{const r=e.getBoundingClientRect();return{left:r.left,right:r.right,w:r.width,client:e.clientWidth,scroll:e.scrollWidth}})}})()`);
  results[width]=result;
  if(result.page>width||result.phases!==8||result.rows!==25||result.items.some(e=>e.left<0||e.right>width+1||!e.w||e.scroll>e.client+1))failures.push({width,error:'missing or clipped content'});
  await page.evaluate(`document.querySelector('.lunation-panel').scrollIntoView({block:'start'});true`);await pause(100);await page.screenshot(`${out}/phase-${width}.png`);
  const scrollPositions=`(()=>{const result=[];for(let e=document.querySelector('.lunation-panel');e;e=e.parentElement)if(e.scrollHeight>e.clientHeight+1)result.push({tag:e.tagName,cls:e.className,top:e.scrollTop});return result})()`;
  const before=await page.evaluate(scrollPositions);
  await page.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:width/2,y:650}]});
  for(let dy=40;dy<=320;dy+=40){await page.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:width/2,y:650-dy}]});await pause(30);}
  await page.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await pause(300);
  const after=await page.evaluate(scrollPositions);result.touch={before,after};
  if(!before.some((item,i)=>after[i]?.tag===item.tag&&after[i]?.cls===item.cls&&after[i].top>item.top+20))failures.push({width,error:'touch scroll'});
  await page.evaluate(`document.querySelector('[data-testid="lunation-timeline"]:last-child').scrollIntoView({block:'center'});true`);await pause(100);await page.screenshot(`${out}/timeline-end-${width}.png`);
  const last=await page.evaluate(`(()=>{const r=document.querySelector('[data-testid="lunation-timeline"]:last-child').getBoundingClientRect();return{top:r.top,bottom:r.bottom,viewport:innerHeight}})()`);result.last=last;
  if(last.top<100||last.bottom>last.viewport-64)failures.push({width,error:'timeline end obscured'});
 }
}finally{await writeFile(`${out}/report.json`,JSON.stringify({results,failures},null,2));await page.close();}
console.log(JSON.stringify({widths:Object.keys(results),failures}));if(failures.length)process.exitCode=1;
