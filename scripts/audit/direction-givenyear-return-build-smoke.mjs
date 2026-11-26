// Smoke the final CSS-minified bundle against the isolated Rust service.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const base=process.env.HOROSA_BUILD_URL||'http://127.0.0.1:5229';
const out='.artifacts/direction-givenyear-return-build';await mkdir(out,{recursive:true});
const profile={id:'givenyear-return-build-v313',name:'流年返照构建验证',gender:'male',date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
const page=await new BrowserSession().open(),report=[];
async function touch(selector){
 const point=await page.evaluate(`(()=>{const e=${selector};if(!e)throw Error('missing touch target');e.scrollIntoView({block:'center',inline:'center'});const r=e.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()`);
 await page.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});await page.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await pause(300);
}
try{
 await page.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(base)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)});for(const k of ['givenyear','solarreturn','lunarreturn'])localStorage.removeItem('horosa.ai.snapshot.module.v1.'+k)}`});
 await page.resize(1440,1000);await page.navigate(`${base}/#chart/direction`);await page.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});
 for(const [label,key,prefix] of [['流年法','givenyear','流年'],['太阳返照','solarreturn','返照'],['月亮返照','lunarreturn','返照']]){
  await page.resize(1440,1000);await page.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()===${JSON.stringify(label)})).click();true`);
  await page.waitFor(`!!document.querySelector('.direction-return-result svg')&&!!JSON.parse(localStorage.getItem('horosa.ai.snapshot.module.v1.${key}')||'null')?.content`,{timeout:120000});
  const desktop=await page.evaluate(`(()=>{const p=document.querySelector('.direction-return'),r=p.querySelector('.direction-return-result svg').getBoundingClientRect(),s=JSON.parse(localStorage.getItem('horosa.ai.snapshot.module.v1.${key}'));return {wheelWidth:r.width,sideWidth:p.querySelector('.direction-return-side').getBoundingClientRect().width,rows:p.querySelectorAll('[data-direct]').length,snapshot:s.content.length,lat:p.querySelector('[aria-label="${prefix}纬度度数"]').value,lon:p.querySelector('[aria-label="${prefix}经度度数"]').value}})()`);
  if(desktop.wheelWidth<500||desktop.sideWidth<250||!desktop.rows||!desktop.snapshot||desktop.lat!=='30'||desktop.lon!=='120')throw Error(`${label} desktop: ${JSON.stringify(desktop)}`);
  const mobile=[];
  for(const width of [320,390]){
   await page.resize(width,844);await pause(300);
   await touch(`([...document.querySelectorAll('.direction-return-views [role=tab]')].find(e=>e.textContent.trim()==='对比盘'))`);
   await page.waitFor(`!!document.querySelector('.direction-return-comparison svg')`);
   const data=await page.evaluate(`(()=>{const p=document.querySelector('.direction-return'),s=p.querySelector('.direction-return-comparison svg').getBoundingClientRect(),step=p.querySelector('[aria-label="${prefix}步长"]').getBoundingClientRect(),button=p.querySelector('[aria-label="${prefix}向后一步"]').getBoundingClientRect();return {viewport:innerWidth,page:document.documentElement.scrollWidth,wheel:{left:s.left,right:s.right,width:s.width},step:{width:step.width,height:step.height,text:p.querySelector('[aria-label="${prefix}步长"]').selectedOptions[0].textContent},button:{width:button.width,height:button.height},tab:p.querySelector('.direction-return-views [aria-selected=true]').textContent.trim()}})()`);
   if(data.page>width||data.wheel.left<0||data.wheel.right>width+0.5||data.button.width<44||data.button.height<44||data.tab!=='对比盘'||(key==='givenyear'&&data.step.width<80))throw Error(`${label} ${width}px: ${JSON.stringify(data)}`);
   await page.screenshot(`${out}/${key}-${width}.png`);mobile.push(data);
  }
  report.push({label,key,desktop,mobile});console.log(JSON.stringify(report.at(-1)));
 }
}finally{await writeFile(`${out}/report.json`,JSON.stringify({base,report},null,2));await page.close()}
