import {BrowserSession,pause} from './lib/browser-session.mjs';
import {writeFile} from 'node:fs/promises';
const web=process.env.HOROSA_RETURN_WEB||'http://127.0.0.1:5377';
const out=process.env.HOROSA_DESKTOP_CONTROLS_OUT||'C:/Users/mi/AppData/Local/Temp/horosa-return-desktop-controls-v313.json';
const profile={id:'return-controls',name:'返照盘控制',gender:'male',date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
const page=await new BrowserSession().open(),report={},failures=[];
try{
 await page.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)})}`});
 await page.resize(1024,1000);await page.navigate(`${web}/#chart/direction`);await page.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});
 for(const name of ['太阳返照','月亮返照','流年法']){
  await page.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()===${JSON.stringify(name)})).click();true`);
  const view=name==='流年法'?'天象盘':'返照盘';await page.waitFor(`!![...document.querySelectorAll('.direction-return-views [role=tab]')].find(e=>e.textContent.trim()===${JSON.stringify(view)})`,{timeout:120000});
  await page.evaluate(`([...document.querySelectorAll('.direction-return-views [role=tab]')].find(e=>e.textContent.trim()===${JSON.stringify(view)})).click();true`);await page.waitFor(`!!document.querySelector('.direction-return-wheel svg.pc-astro-svg')`,{timeout:120000});
  const controls={};
  for(const label of ['日夜盘切换','相位线切换']){
   const sel=`.direction-return-wheel [aria-label="${label}"]`;
   const before=await page.evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect(),s=getComputedStyle(e),x=r.left+r.width/2,y=r.top+r.height/2;return {text:e.textContent.trim(),visible:s.display!=='none'&&s.visibility!=='hidden'&&r.width>0&&r.height>0,width:r.width,height:r.height,x,y,hit:e.contains(document.elementFromPoint(x,y))}})()`);
   if(!before.visible){failures.push({name,label,reason:'not visible'});controls[label]={before};continue;}
   if(!before.hit){failures.push({name,label,reason:'obscured'});controls[label]={before};continue;}
   await page.send('Input.dispatchMouseEvent',{type:'mousePressed',x:before.x,y:before.y,button:'left',clickCount:1});
   await page.send('Input.dispatchMouseEvent',{type:'mouseReleased',x:before.x,y:before.y,button:'left',clickCount:1});await pause(150);
   const after=await page.evaluate(`document.querySelector(${JSON.stringify(sel)}).textContent.trim()`);controls[label]={before,after};
   if(before.text===after)failures.push({name,label,reason:'did not change state'});
  }
  report[name]=controls;console.log(JSON.stringify({name,controls}));
 }
}catch(error){failures.push({error:String(error.stack||error)});}finally{await writeFile(out,JSON.stringify({report,failures},null,2));await page.close();}
if(failures.length)process.exitCode=1;
