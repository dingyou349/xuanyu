// Exercise shared square charts and their position list in mobile viewports.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const web=process.env.HOROSA_ART_WEB||'http://127.0.0.1:5332';
const out=process.env.HOROSA_ART_OUT||'G:/CodexTemp/horosa-progressions-verify/direction-wheel-art-shared-mobile-v313';
const profile={id:'direction-wheel-art-mobile-v313',name:'共享盘面手机核对',gender:'male',date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
const techniques=[
 {name:'十年大运',selector:'.decennials-panel',chart:'.decennials-chart'},
 {name:'产前朔望',selector:'.prenatal-panel',chart:'.prenatal-chart'},
 {name:'太阳返照',selector:'.direction-return',chart:'.direction-return-wheel',view:'返照盘'},
 {name:'月亮返照',selector:'.direction-return',chart:'.direction-return-wheel',view:'返照盘'},
 {name:'流年法',selector:'.direction-givenyear',chart:'.direction-return-wheel',view:'天象盘'},
];
const arts=['hellenistic','medieval','northIndian','southIndian'];
const page=await new BrowserSession().open(),report={},failures=[];await mkdir(out,{recursive:true});
const art=async value=>{await page.evaluate(`(()=>{const s=JSON.parse(localStorage.getItem('globalSetup')||'{}');s.wheelArt=${JSON.stringify(value)};localStorage.setItem('globalSetup',JSON.stringify(s));window.dispatchEvent(new Event('horosa:global-settings-changed'));return true})()`);await pause(200);};
async function touch(selector){
 const point=await page.evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});if(!e)throw Error('missing '+${JSON.stringify(selector)});e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return{x:r.left+r.width/2,y:r.top+r.height/2,w:r.width,h:r.height}})()`);
 await page.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:point.x,y:point.y}]});await page.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await pause(150);return point;
}
try{
 await page.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)})}`});
 await page.navigate(`${web}/#chart/direction`);await page.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});
 for(const tech of techniques){
  await page.resize(1440,1000);await art('classic');
  await page.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()===${JSON.stringify(tech.name)})).click();true`);
  await page.waitFor(`!!document.querySelector(${JSON.stringify(tech.chart+' svg')})`,{timeout:120000});
  if(tech.view){await page.waitFor(`!![...document.querySelectorAll(${JSON.stringify(tech.selector+' .direction-return-views [role=tab]')})].find(e=>e.textContent.trim()===${JSON.stringify(tech.view)})`);await page.evaluate(`([...document.querySelectorAll(${JSON.stringify(tech.selector+' .direction-return-views [role=tab]')})].find(e=>e.textContent.trim()===${JSON.stringify(tech.view)})).click();true`);}
  await page.settleNetwork(30000);
  for(const width of [320,390,768]){
   await page.resize(width,844);await pause(200);
   for(const style of arts){
    const before=page.events.filter(e=>e.method==='Network.requestWillBeSent'&&['Fetch','XHR'].includes(e.params.type)).length;
    await art(style);await page.waitFor(`!!document.querySelector(${JSON.stringify(tech.chart+` [data-art="${style}"] .wheelart-board`)})`);
    await page.evaluate(`document.querySelector(${JSON.stringify(tech.chart+' .wheelart-board')}).scrollIntoView({block:'center'});true`);await pause(80);
    const state=await page.evaluate(`(()=>{const root=document.querySelector(${JSON.stringify(tech.selector)}),board=root.querySelector('.wheelart-board'),r=board.getBoundingClientRect(),objects=[...board.querySelectorAll('.wheelart-obj-item')].map(e=>{const a=e.getBoundingClientRect(),holder=e.closest('.south-cell-objects'),b=holder?.getBoundingClientRect();return{title:e.title,clipped:!!b&&(a.left<b.left-1||a.right>b.right+1||a.top<b.top-1||a.bottom>b.bottom+1)}});return{pageWidth:document.documentElement.scrollWidth,board:{left:r.left,right:r.right,w:r.width,h:r.height},objects}})()`);
    const requests=page.events.filter(e=>e.method==='Network.requestWillBeSent'&&['Fetch','XHR'].includes(e.params.type)).length-before;
    const key=`${tech.name}-${width}-${style}`;report[key]={...state,requests};
    if(state.pageWidth>width+1||state.board.left<0||state.board.right>width+1||Math.abs(state.board.w-state.board.h)>1||!state.objects.length||state.objects.some(x=>x.clipped)||requests)failures.push({key,error:'board',state,requests});
    if(style==='southIndian')await page.screenshot(`${out}/${key}.png`);
    console.log(JSON.stringify({key,board:state.board,objects:state.objects.length,clipped:state.objects.filter(o=>o.clipped).length,page:state.pageWidth,requests,failures:failures.length}));
   }
   if(width<768){
    await page.evaluate(`localStorage.setItem('horosa.astro.visibleStars',JSON.stringify(['Sun','Moon']));localStorage.setItem('horosa.astro.visibleLots',JSON.stringify([]));localStorage.setItem('horosa.astro.chartDisplay',JSON.stringify([2,16,32,128,256]));window.dispatchEvent(new Event('horosa:astro-visible-stars-changed'));window.dispatchEvent(new Event('horosa:astro-chart-display-changed'));true`);await pause(150);
    const summary=await touch(tech.selector+' .return-mobile-positions summary');
    const positions=await page.evaluate(`(()=>{const d=document.querySelector(${JSON.stringify(tech.selector+' .return-mobile-positions')});return{open:d.open,rows:[...d.querySelectorAll('li')].map(e=>e.innerText)}})()`);
    if(summary.h<44||!positions.open||positions.rows.length!==4||!['太阳','月亮','上升','天顶'].every(n=>positions.rows.some(r=>r.includes(n)&&r.includes('º'))))failures.push({name:tech.name,width,error:'position list',summary,positions});
    report[`${tech.name}-${width}-touch`]={summary,positions};
    await page.evaluate(`localStorage.setItem('horosa.astro.visibleStars','[]');localStorage.setItem('horosa.astro.visibleLots','[]');window.dispatchEvent(new Event('horosa:astro-visible-stars-changed'));true`);await pause(150);
    const all=await page.evaluate(`(()=>{const root=document.querySelector(${JSON.stringify(tech.selector)});return{board:[...root.querySelectorAll('.wheelart-obj-item')].map(e=>e.title),rows:[...root.querySelectorAll('.return-mobile-positions li')].map(e=>e.innerText)}})()`);
    const normalize=s=>s.replace('°','º ').replace(/(白羊|金牛|双子|巨蟹|狮子|处女|天秤|天蝎|射手|摩羯|水瓶|双鱼)\s*/g,'').replace(/\s+/g,' ').trim();
    const titles=all.board.map(normalize).sort(),rows=all.rows.map(normalize).sort();
    if(!titles.length||JSON.stringify(titles)!==JSON.stringify(rows))failures.push({name:tech.name,width,error:'unfiltered position list does not match board',titles,rows});
    report[`${tech.name}-${width}-all`]={board:all.board,rows:all.rows};
    await page.evaluate(`localStorage.removeItem('horosa.astro.visibleStars');localStorage.removeItem('horosa.astro.visibleLots');localStorage.removeItem('horosa.astro.chartDisplay');window.dispatchEvent(new Event('horosa:astro-visible-stars-changed'));window.dispatchEvent(new Event('horosa:astro-chart-display-changed'));document.querySelector(${JSON.stringify(tech.selector+' .return-mobile-positions')}).open=false;true`);
    const before=page.events.filter(e=>e.method==='Network.requestWillBeSent'&&['Fetch','XHR'].includes(e.params.type)).length;
    const cycle=await touch(tech.chart+' [aria-label="切换星盘美术样式"]');await pause(150);
    const cycleState=await page.evaluate(`(()=>({stored:JSON.parse(localStorage.getItem('globalSetup')||'{}').wheelArt,classic:!!document.querySelector(${JSON.stringify(tech.chart+' svg.pc-astro-svg')})}))()`);
    const requests=page.events.filter(e=>e.method==='Network.requestWillBeSent'&&['Fetch','XHR'].includes(e.params.type)).length-before;
    report[`${tech.name}-${width}-cycle`]={cycle,cycleState,requests};
    if(cycle.h<44||cycle.w<44||cycleState.stored!=='classic'||!cycleState.classic||requests)failures.push({name:tech.name,width,error:'touch cycle',cycle,cycleState,requests});
   }
  }
 }
}catch(error){failures.push({error:String(error.stack||error)});}finally{await writeFile(`${out}/report.json`,JSON.stringify({report,failures},null,2));await page.close();}
if(failures.length)process.exitCode=1;
