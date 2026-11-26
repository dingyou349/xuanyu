import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const web=process.env.HOROSA_AGES_WEB||'http://127.0.0.1:5332';
const out=process.env.HOROSA_AGES_OUT||'G:/CodexTemp/horosa-progressions-verify/planetary-ages-wheel-art-mobile-v313';
const profile={id:'planetary-ages-wheel-art-mobile-v313',name:'手机方盘对照',gender:'male',date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
const arts=['hellenistic','medieval','northIndian','southIndian'];
const local=await new BrowserSession().open();const report={},failures=[];await mkdir(out,{recursive:true});
try{
 await local.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)})}`});
 await local.navigate(`${web}/#chart/direction`);await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='行星年龄')).click();true`);await local.waitFor(`!!document.querySelector('.planetary-ages-chart svg.pc-astro-svg')`,{timeout:120000});
 for(const width of [320,390,768]){
  await local.resize(width,844);await pause(200);
  for(const art of arts){
   await local.evaluate(`(()=>{const s=JSON.parse(localStorage.getItem('globalSetup')||'{}');s.wheelArt=${JSON.stringify(art)};localStorage.setItem('globalSetup',JSON.stringify(s));window.dispatchEvent(new Event('horosa:global-settings-changed'));return true})()`);
   await local.waitFor(`!!document.querySelector('.planetary-ages-chart [data-art="${art}"] .wheelart-board')`,{timeout:10000});
   await local.evaluate(`document.querySelector('.wheelart-board').scrollIntoView({block:'center'});true`);await pause(150);
   const state=await local.evaluate(`(()=>{const b=document.querySelector('.wheelart-board'),r=b.getBoundingClientRect(),objs=[...b.querySelectorAll('.wheelart-obj-item')].map(e=>{const x=e.getBoundingClientRect(),p=e.closest('.south-cell-objects'),q=p?.getBoundingClientRect();return{title:e.title,x:x.left,y:x.top,w:x.width,h:x.height,clipped:!!q&&(x.left<q.left-1||x.right>q.right+1||x.top<q.top-1||x.bottom>q.bottom+1)}});return{pageWidth:document.documentElement.scrollWidth,board:{left:r.left,right:r.right,top:r.top,bottom:r.bottom,w:r.width,h:r.height},objects:objs}})()`);
   report[`${width}-${art}`]=state;await local.screenshot(`${out}/${width}-${art}.png`);
   if(state.pageWidth>width+1||state.board.left<0||state.board.right>width+1||Math.abs(state.board.w-state.board.h)>1||state.objects.length!==12||state.objects.some(o=>o.clipped))failures.push({width,art,state});
   console.log(JSON.stringify({width,art,board:state.board,objects:state.objects.length,clipped:state.objects.filter(o=>o.clipped).length,pageWidth:state.pageWidth}));
  }
  if(width<768){
   const touch=async(selector)=>{
    const point=await local.evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return{x:r.left+r.width/2,y:r.top+r.height/2,height:r.height}})()`);
    await local.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:point.x,y:point.y}]});await local.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});return point;
   };
   await local.evaluate(`localStorage.setItem('horosa.astro.visibleStars',JSON.stringify(['Sun','Moon']));localStorage.setItem('horosa.astro.visibleLots',JSON.stringify([]));localStorage.setItem('horosa.astro.chartDisplay',JSON.stringify([2,16,32,128,256]));window.dispatchEvent(new Event('horosa:astro-visible-stars-changed'));window.dispatchEvent(new Event('horosa:astro-chart-display-changed'));true`);
   const summary=await touch('.return-mobile-positions summary');await pause(150);
   const positions=await local.evaluate(`(()=>({open:document.querySelector('.return-mobile-positions').open,rows:[...document.querySelectorAll('.return-mobile-positions li')].map(e=>e.innerText)}))()`);
   if(summary.height<44||!positions.open||positions.rows.length!==4||!['太阳','月亮','上升','天顶'].every(name=>positions.rows.some(row=>row.includes(name)&&row.includes('º'))))failures.push({width,error:'square position list',summary,positions});
   await local.evaluate(`localStorage.removeItem('horosa.astro.visibleStars');localStorage.removeItem('horosa.astro.visibleLots');localStorage.removeItem('horosa.astro.chartDisplay');window.dispatchEvent(new Event('horosa:astro-visible-stars-changed'));window.dispatchEvent(new Event('horosa:astro-chart-display-changed'));document.querySelector('.return-mobile-positions').open=false;true`);
   const cycle=await touch('.planetary-ages-chart [aria-label="切换星盘美术样式"]');await local.waitFor(`!!document.querySelector('.planetary-ages-chart svg.pc-astro-svg')`);
   const stored=await local.evaluate(`JSON.parse(localStorage.getItem('globalSetup')).wheelArt`);
   if(cycle.height<44||stored!=='classic')failures.push({width,error:'touch cycle',cycle,stored});
   report[`${width}-touch`]={summary,positions,cycle,stored};
  }
 }
}finally{await writeFile(`${out}/report.json`,JSON.stringify({report,failures},null,2));await local.close();}
if(failures.length)process.exitCode=1;
