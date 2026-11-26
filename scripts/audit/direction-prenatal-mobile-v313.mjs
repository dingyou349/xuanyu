// Exercise the real prenatal chart and its phone position list by touch.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const out=process.env.HOROSA_PRENATAL_MOBILE_OUT||'.artifacts/direction-prenatal-v313/mobile';
const web=process.env.HOROSA_PRENATAL_WEB||'http://127.0.0.1:5224';
const profile={id:'prenatal-mobile-v313',name:'产前朔望手机对照',gender:'male',date:'1990-05-18',time:'10:00:00',zone:'+08:00',latitude:30.25,longitude:120.16666666666667,createdAt:1,updatedAt:1};
const page=await new BrowserSession().open(),results={},failures=[];await mkdir(out,{recursive:true});
const panel=`document.querySelector('.prenatal-panel')`;
try{
 await page.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)})}`});
 await page.navigate(`${web}/#chart/direction`);await page.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});await page.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='产前朔望')).click();true`);
 await page.waitFor(`!!${panel}?.querySelector('.prenatal-chart svg')&&!!${panel}?.querySelector('.prenatal-hyleg')`,{timeout:180000});
 for(const width of [320,360,390]){
  await page.resize(width,844);await pause(160);
  await page.evaluate(`(()=>{const e=${panel}.querySelector('details');e.open=false;e.querySelector('summary').scrollIntoView({block:'center'});return true})()`);await pause(100);
  const point=await page.evaluate(`(()=>{const r=${panel}.querySelector('details summary').getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2,left:r.left,right:r.right,height:r.height}})()`);
  await page.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:point.x,y:point.y}]});await page.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await page.waitFor(`${panel}.querySelector('details').open`);await pause(100);
  const result=await page.evaluate(`(()=>{const root=${panel},d=root.querySelector('details');return{page:document.documentElement.scrollWidth,positions:[...d.querySelectorAll('li')].map(e=>e.textContent.trim()),summary:root.querySelector('.prenatal-card').innerText,point:${JSON.stringify(point)}}})()`);
  results[width]=result;await page.screenshot(`${out}/positions-${width}.png`);
  if(result.page>width||point.left<0||point.right>width||point.height<44||!result.positions.some(s=>s.includes('太阳'))||!result.summary.includes('1990-05-10 03:30:46'))failures.push({width,result});
 }
}finally{await writeFile(`${out}/report.json`,JSON.stringify({results,failures},null,2));await page.close();}
console.log(JSON.stringify({widths:Object.keys(results),failures}));if(failures.length)process.exitCode=1;
