// Compare the installed reference and production UI while the local clock crosses age boundaries.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const web=process.env.HOROSA_AGES_WEB||'http://127.0.0.1:5338';
const out=process.env.HOROSA_AGES_OUT||'G:/CodexTemp/horosa-progressions-verify/planetary-ages-boundary-v313';
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const profile={id:'planetary-ages-boundary-v313',name:'行星年龄边界对照',gender:'male',date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
const clock=`(()=>{const NativeDate=Date;window.__auditNow=NativeDate.parse('1994-01-01T03:59:59Z');window.Date=class extends NativeDate{constructor(...args){super(...(args.length?args:[window.__auditNow]))}static now(){return window.__auditNow}}})()`;
const referenceRead=`(()=>{const root=document.querySelector('[id$="-panel-planetaryages"]');return {age:[...root.querySelectorAll('div')].find(e=>/^当前年龄：约/.test(e.textContent.trim())&&e.children.length===0)?.textContent.trim(),bands:[...root.querySelectorAll('.horosa-age-band')].map(e=>({text:e.innerText.trim(),active:e.classList.contains('horosa-age-band--active')}))}})()`;
const localRead=`(()=>{const root=document.querySelector('.planetary-ages');return {age:root.querySelector('.planetary-ages-current')?.textContent.trim(),bands:[...root.querySelectorAll('.planetary-ages-bands li')].map(e=>({text:e.innerText.trim(),active:e.classList.contains('is-active')}))}})()`;
const refresh=`(()=>{const detail={module:'planetaryages'};window.dispatchEvent(new CustomEvent('horosa:refresh-module-snapshot',{detail}));return detail.snapshotText||''})()`;
const ref=await new BrowserSession().open(),local=await new BrowserSession().open();
const report=[],failures=[];await mkdir(out,{recursive:true});
try{
 const build=await(await fetch('http://127.0.0.1:8003/build-info.json')).json();if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference build');
 await Promise.all([ref.send('Page.addScriptToEvaluateOnNewDocument',{source:clock}),local.send('Page.addScriptToEvaluateOnNewDocument',{source:clock+`;if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)})}`})]);
 await ref.navigate('http://127.0.0.1:8003/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899');await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:120000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-01-01 12:00:00',ad:1,zone:'+08:00',lat:'30n00',lon:'120e00',gpsLat:30,gpsLon:120,gender:1,hsys:1,zodiacal:0}});true`);await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-01-01 12:00:00'`,{timeout:120000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);await ref.waitFor(`!!document.querySelector('[data-node-key="planetaryages"] [role="tab"]')`);await ref.evaluate(`document.querySelector('[data-node-key="planetaryages"] [role="tab"]').click();true`);
 await local.navigate(`${web}/#chart/direction`);await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='行星年龄')).click();true`);
 await Promise.all([ref.waitFor(`document.querySelectorAll('.horosa-age-band').length===7`),local.waitFor(`document.querySelectorAll('.planetary-ages-bands li').length===7&&!!document.querySelector('.planetary-ages-current')&&!!document.querySelector('.planetary-ages-chart svg')`,{timeout:120000})]);
 let step=0;
 for(const age of [4,14,22,41,56,68]){
  for(const second of [59,60]){
   const now=new Date(Date.UTC(1990+age,0,1,3,59,second)).getTime();
   await Promise.all([ref.evaluate(`window.__auditNow=${now};true`),local.evaluate(`window.__auditNow=${now};true`)]);
   const [value,label]=step++%2?['least','小年']:['mean','中年'];
   await ref.evaluate(`document.querySelector('input[value="${value}"]').click();true`);await local.evaluate(`([...document.querySelectorAll('.planetary-year-options button')].find(e=>e.textContent==='${label}')).click();true`);await pause(150);
   const [reference,actual,referenceSnapshot,localSnapshot]=await Promise.all([ref.evaluate(referenceRead),local.evaluate(localRead),ref.evaluate(refresh),local.evaluate(refresh)]);
   const r=reference.bands.findIndex(b=>b.active),l=actual.bands.findIndex(b=>b.active);
   const result={age,side:second===59?'before':'at',reference,local:actual,referenceSnapshot,localSnapshot};report.push(result);
   if(reference.age!==actual.age||r!==l||referenceSnapshot!==localSnapshot)failures.push({age,side:result.side,referenceAge:reference.age,localAge:actual.age,referenceBand:r,localBand:l,snapshotEqual:referenceSnapshot===localSnapshot});
   console.log(JSON.stringify({age,side:result.side,referenceAge:reference.age,localAge:actual.age,referenceBand:r,localBand:l,snapshotEqual:referenceSnapshot===localSnapshot}));
  }
 }
}finally{await writeFile(`${out}/report.json`,JSON.stringify({report,failures},null,2));await Promise.all([ref.close(),local.close()]);}
if(failures.length)process.exitCode=1;
