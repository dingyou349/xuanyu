// Check readable single-wheel themes and touch controls in narrow browser viewports.
import { BrowserSession, pause } from './lib/browser-session.mjs';
import { mkdir, writeFile } from 'node:fs/promises';
const web=process.env.HOROSA_RETURN_WEB||'http://127.0.0.1:5368';
const out=process.env.HOROSA_RETURN_MOBILE_OUT||'C:/Users/mi/AppData/Local/Temp/horosa-return-single-mobile-v313';
const widths=(process.env.HOROSA_RETURN_MOBILE_WIDTHS||'320,360,390').split(',').map(Number);
const techniques=[{name:'太阳返照',view:'返照盘'},{name:'月亮返照',view:'返照盘'},{name:'流年法',view:'天象盘'}].filter(t=>!process.env.HOROSA_RETURN_MOBILE_TECHNIQUE||t.name===process.env.HOROSA_RETURN_MOBILE_TECHNIQUE);
const profile={id:'return-single-mobile-v313',name:'返照单盘手机核对',gender:'male',date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
const page=await new BrowserSession().open(),report={},failures=[];await mkdir(out,{recursive:true});
const touch=async selector=>{const point=await page.evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});if(!e)throw Error('Missing touch target');e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return{x:r.left+r.width/2,y:r.top+r.height/2,width:r.width,height:r.height}})()`);await page.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:point.x,y:point.y}]});await page.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await pause(180);return point;};
try{
 await page.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)})}`});
 await page.navigate(`${web}/#chart/direction`);await page.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});
 for(const tech of techniques){
  await page.resize(1440,1000);await page.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()===${JSON.stringify(tech.name)})).click();true`);
  await page.waitFor(`!![...document.querySelectorAll('.direction-return-views [role=tab]')].find(e=>e.textContent.trim()===${JSON.stringify(tech.view)})`,{timeout:120000});
  await page.evaluate(`([...document.querySelectorAll('.direction-return-views [role=tab]')].find(e=>e.textContent.trim()===${JSON.stringify(tech.view)})).click();true`);await page.waitFor(`!!document.querySelector('.direction-return-wheel svg.pc-astro-svg')`,{timeout:120000});await page.settleNetwork(30000);
  for(const width of widths){
   await page.resize(width,844);await pause(200);
   for(const [theme,color] of [['ink','rgb(168, 136, 85)'],['paper','rgb(59, 59, 59)']]){
    if(await page.evaluate(`document.documentElement.getAttribute('data-theme')`)!==theme){await page.evaluate(`document.querySelector('[aria-label="切换昼夜外观"]').click();true`);await page.waitFor(`document.documentElement.getAttribute('data-theme')===${JSON.stringify(theme)}`);}
    await pause(800);await page.evaluate(`document.querySelector('.direction-return-wheel').scrollIntoView({block:'center'});true`);
    const state=await page.evaluate(`(()=>{const root=document.querySelector('.direction-return-wheel'),svg=root.querySelector('svg.pc-astro-svg'),ring=svg.querySelector('circle'),box=root.getBoundingClientRect(),s=getComputedStyle(svg),shell=getComputedStyle(root.querySelector('.pc-astro-wheel-container')),buttons=[...root.querySelectorAll('.wheel-toolbar button')].map(e=>{const r=e.getBoundingClientRect();return{label:e.getAttribute('aria-label'),visible:getComputedStyle(e).display!=='none',width:r.width,height:r.height}});return{pageWidth:document.documentElement.scrollWidth,box:{left:box.left,right:box.right,width:box.width},stroke:getComputedStyle(ring).stroke,backgroundImage:s.backgroundImage,filter:s.filter,shellColor:shell.backgroundColor,buttons}})()`);
    const key=`${tech.name}-${width}-${theme}`;report[key]=state;
    const expectedShell=theme==='paper'?'rgba(254, 252, 248, 0.97)':'rgb(9, 11, 14)';
    if(state.pageWidth>width+1||state.box.left<0||state.box.right>width+1||state.stroke!==color||state.backgroundImage!=='none'||state.filter!=='none'||state.shellColor!==expectedShell||!state.buttons.some(b=>b.label==='切换星盘美术样式'&&b.visible))failures.push({key,state});
    await page.screenshot(`${out}/${key}.png`);console.log(JSON.stringify({key,...state}));
   }
   const button=await touch('.direction-return-wheel [aria-label="切换星盘美术样式"]');
   await page.waitFor(`!!document.querySelector('.direction-return-wheel [data-art="hellenistic"]')`);
   const style=await page.evaluate(`JSON.parse(localStorage.getItem('globalSetup')||'{}').wheelArt`);report[`${tech.name}-${width}-cycle`]={button,style};
   if(button.width<44||button.height<44||style!=='hellenistic')failures.push({technique:tech.name,width,button,style});
   await page.evaluate(`(()=>{const s=JSON.parse(localStorage.getItem('globalSetup')||'{}');s.wheelArt='classic';localStorage.setItem('globalSetup',JSON.stringify(s));window.dispatchEvent(new Event('horosa:global-settings-changed'));return true})()`);
   await page.waitFor(`!!document.querySelector('.direction-return-wheel svg.pc-astro-svg')`);
  }
 }
}catch(error){failures.push({error:String(error.stack||error)});}finally{await writeFile(`${out}/report.json`,JSON.stringify({report,failures},null,2));await page.close();}
if(failures.length)process.exitCode=1;
