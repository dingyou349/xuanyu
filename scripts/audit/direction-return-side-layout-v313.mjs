import {BrowserSession,pause} from './lib/browser-session.mjs';
import {writeFile} from 'node:fs/promises';

const web=process.env.HOROSA_RETURN_WEB||'http://127.0.0.1:5368';
const out=process.env.HOROSA_SIDE_OUT||'C:/Users/mi/AppData/Local/Temp/horosa-return-side-1024.json';
const profile={id:'return-side-1024',name:'1024 布局核对',gender:'male',date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
const page=await new BrowserSession().open(),report={},failures=[];
try {
 await page.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)})}`});
 await page.resize(1024,1000);await page.navigate(`${web}/#chart/direction`);
 await page.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});
 for(const name of ['太阳返照','月亮返照','流年法'].filter(x=>!process.env.HOROSA_SIDE_TECHNIQUE||x===process.env.HOROSA_SIDE_TECHNIQUE)){
  await page.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()===${JSON.stringify(name)})).click();true`);
  const view=name==='流年法'?'天象盘':'返照盘';
  await page.waitFor(`!![...document.querySelectorAll('.direction-return-views [role=tab]')].find(e=>e.textContent.trim()===${JSON.stringify(view)})`,{timeout:120000});
  await page.evaluate(`([...document.querySelectorAll('.direction-return-views [role=tab]')].find(e=>e.textContent.trim()===${JSON.stringify(view)})).click();true`);
  await page.waitFor(`!!document.querySelector('.direction-return-wheel svg.pc-astro-svg')`,{timeout:120000});await page.settleNetwork(30000);await pause(200);
  const data=await page.evaluate(`(()=>{const side=document.querySelector('.direction-return-side'),box=side.getBoundingClientRect();const controls=[...side.querySelectorAll('input,select,button')].map(e=>{const s=getComputedStyle(e),r=e.getBoundingClientRect();return{label:e.getAttribute('aria-label')||e.textContent.trim(),visible:s.display!=='none'&&s.visibility!=='hidden'&&r.width>0&&r.height>0,left:r.left,right:r.right,width:r.width}}).filter(x=>x.visible);return{viewport:innerWidth,pageWidth:document.documentElement.scrollWidth,side:{left:box.left,right:box.right,width:box.width,clientWidth:side.clientWidth,scrollWidth:side.scrollWidth},controls,clipped:controls.filter(x=>x.left<box.left-1||x.right>box.right+1)}})()`);
  report[name]=data;if(data.pageWidth>data.viewport+1||data.side.scrollWidth>data.side.clientWidth+1||data.clipped.length)failures.push({name,...data});
  console.log(JSON.stringify({name,side:data.side,pageWidth:data.pageWidth,clipped:data.clipped}));
 }
}catch(error){
 const state=await page.evaluate(`({active:[...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item.active')].map(e=>e.textContent.trim()),head:document.querySelector('.direction-stage-main')?.innerText?.slice(0,1600),wheels:document.querySelectorAll('.direction-return-wheel svg.pc-astro-svg').length})`).catch(()=>null);
 failures.push({error:String(error.stack||error),state});
}finally{await writeFile(out,JSON.stringify({report,failures},null,2));await page.close();}
if(failures.length)process.exitCode=1;
