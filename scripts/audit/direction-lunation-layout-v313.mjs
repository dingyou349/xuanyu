// Compare the 3.13 lunar-phase panel's rendered content and desktop geometry.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const out=process.env.HOROSA_LUNATION_OUT||'.artifacts/direction-lunation-v313/layout';
const web=process.env.HOROSA_LUNATION_WEB||'http://127.0.0.1:5224';
const referenceWeb=process.env.HOROSA_REFERENCE_WEB||'http://127.0.0.1:8003';
const profile={id:'lunation-layout-v313',name:'月相对照',gender:'male',date:'1990-05-18',time:'10:00:00',zone:'+08:00',latitude:30.25,longitude:120.16666666666667,createdAt:1,updatedAt:1};
const ref=await new BrowserSession().open(),local=await new BrowserSession().open();
const navigate=async(page,url)=>{const response=await page.send('Page.navigate',{url},120000);if(response.errorText)throw Error(response.errorText);await page.waitFor(`document.readyState !== 'loading' && document.body && document.body.innerText.trim().length > 40`,{timeout:120000,label:url})};
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const rp=`document.querySelector('[id$="-panel-lunationphase"]')`,lp=`document.querySelector('.lunation-panel')`;
const fixed=`(()=>{const R=Date,now=1793404800000;function D(...a){if(!new.target)return new R(now).toString();return a.length?new R(...a):new R(now)}D.prototype=R.prototype;Object.setPrototypeOf(D,R);D.now=()=>now;window.Date=D})();`;
const measure=isRef=>`(()=>{
 const root=${isRef?`${rp}.firstElementChild`:lp},body=${isRef?'root.children[2]':'root'};
 const title=${isRef?'root.children[0]':`root.querySelector('.lunation-head h3')`},desc=${isRef?'root.children[1]':`root.querySelector('.lunation-head p')`};
 const cards=${isRef?'body.children[0]':`root.querySelector('.lunation-cards')`};
 const phaseTitle=${isRef?'body.children[1]':`root.querySelectorAll('h4')[0]`},phases=${isRef?'body.children[2]':`root.querySelectorAll('.lunation-list')[0]`};
 const timeTitle=${isRef?'body.children[3]':`root.querySelectorAll('h4')[1]`},timeline=${isRef?'body.children[4]':`root.querySelectorAll('.lunation-list')[1]`};
 const box=e=>{const b=e.getBoundingClientRect();return{x:b.x,y:b.y,w:b.width,h:b.height}};
 const style=e=>{const s=getComputedStyle(e);return{font:s.fontSize,weight:s.fontWeight,line:s.lineHeight,padding:s.padding,margin:s.margin,display:s.display,gap:s.gap,color:s.color,background:s.backgroundColor,border:s.borderTopColor,opacity:s.opacity}};
 const item=e=>({text:e.textContent.trim(),box:box(e),style:style(e)});
 const rows=e=>[...e.children].map(r=>({box:box(r),style:style(r),cells:[...r.children].map(item)}));
 return{root:item(root),title:item(title),desc:item(desc),cards:item(cards),cardItems:[...cards.children].map(c=>({box:box(c),style:style(c),cells:[...c.children].map(item)})),phaseTitle:item(phaseTitle),phases:item(phases),phaseRows:rows(phases),timeTitle:item(timeTitle),timeline:item(timeline),timelineRows:rows(timeline),page:document.documentElement.scrollWidth};
})()`;
const measureRail=isRef=>`(()=>{const nav=${isRef?`document.querySelector('.horosa-direction-page > .ant-tabs > .ant-tabs-nav')`:`document.querySelector('.desktop-direction-tabs-sidebar')`},scroll=${isRef?`nav.querySelector('.ant-tabs-nav-wrap')`:`nav.querySelector('.tabs-list-vertical')`},els=${isRef?`[...nav.querySelectorAll('.ant-tabs-tab')]`:`[...nav.querySelectorAll('.sidebar-tab-item')]`};const info=e=>{const b=e.getBoundingClientRect(),s=getComputedStyle(e);return{text:e.textContent.trim(),box:{x:b.x,y:b.y,w:b.width,h:b.height},style:{font:s.fontSize,weight:s.fontWeight,color:s.color,background:s.backgroundColor,border:s.borderTopColor,borderWidth:s.borderTopWidth,radius:s.borderRadius,shadow:s.boxShadow,padding:s.padding,margin:s.margin}}};return{nav:info(nav),scroll:info(scroll),tabs:els.map(info)}})()`;
const near=(a,b,limit=2)=>['x','y','w','h'].every(k=>Math.abs(a[k]-b[k])<=limit);
const compareStyles=(a,b,label)=>{
 const fields=['font','weight','line','color','background','border','opacity'];
 const check=(x,y,path)=>{for(const key of fields)if(x?.style?.[key]!==y?.style?.[key])failures.push({theme:label,error:`${path}.${key}`,reference:x?.style?.[key],local:y?.style?.[key]})};
 for(const key of ['root','title','desc','cards','phaseTitle','phases','timeTitle','timeline'])check(a[key],b[key],key);
 for(const key of ['cardItems','phaseRows','timelineRows'])for(let i=0;i<a[key].length;i++){
  check(a[key][i],b[key][i],`${key}[${i}]`);
  for(let j=0;j<a[key][i].cells.length;j++)check(a[key][i].cells[j],b[key][i]?.cells[j],`${key}[${i}].cells[${j}]`);
 }
};
const report={},failures=[];let snapshots={};await mkdir(out,{recursive:true});
try{
 const build=await(await fetch(`${referenceWeb}/build-info.json`)).json();if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference build');
 await Promise.all([ref,local].map(p=>p.send('Page.addScriptToEvaluateOnNewDocument',{source:fixed})));
 await local.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)})}`});
 await navigate(ref,`${referenceWeb}/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899`);await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:120000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-05-18 10:00:00',ad:1,zone:'+08:00',lat:'30n15',lon:'120e10',gpsLat:30.25,gpsLon:120.16666666666667,gender:1,hsys:1,zodiacal:0}});true`);await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-05-18 10:00:00'`,{timeout:120000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);await ref.waitFor(`!!document.querySelector('[data-node-key="lunationphase"] [role=tab]')`);await ref.evaluate(`document.querySelector('[data-node-key="lunationphase"] [role=tab]').click();true`);
 await navigate(local,`${web}/#chart/direction`);await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='月相推运')).click();true`);
 await Promise.all([ref.waitFor(`!!${rp}?.firstElementChild?.children[2]?.children[4]?.children.length`,{timeout:120000}),local.waitFor(`!!${lp}?.querySelector('[data-testid="lunation-timeline"]')`,{timeout:120000})]);
 const requestSnapshot=`(()=>{const detail={module:'lunationphase',snapshotText:''};window.dispatchEvent(new CustomEvent('horosa:refresh-module-snapshot',{detail}));return detail.snapshotText})()`;
 const [referenceSnapshot,localSnapshot,stored]=await Promise.all([ref.evaluate(requestSnapshot),local.evaluate(requestSnapshot),local.evaluate(`JSON.parse(localStorage.getItem('horosa.ai.snapshot.module.v1.lunationphase')||'{}').content||''`)]);
 snapshots={referenceSnapshot,localSnapshot,stored};if(!referenceSnapshot||referenceSnapshot!==localSnapshot||referenceSnapshot.trim()!==stored)failures.push({error:'snapshot'});
 for(const width of [1024,1200,1440,1600,1920]){
  await Promise.all([ref.resize(width,1000),local.resize(width,1000)]);await pause(500);
  const [a,b]=await Promise.all([ref.evaluate(measure(true)),local.evaluate(measure(false))]);report[width]={reference:a,local:b};
  for(const key of ['title','desc','cards','phaseTitle','phases','timeTitle','timeline'])if(!near(a[key].box,b[key].box))failures.push({width,error:key});
  for(const key of ['cardItems','phaseRows','timelineRows'])if(a[key].length!==b[key].length||a[key].some((x,i)=>!near(x.box,b[key][i]?.box||{})||x.cells.some((c,j)=>c.text!==b[key][i]?.cells[j]?.text||!near(c.box,b[key][i]?.cells[j]?.box||{}))))failures.push({width,error:key});
  if(a.title.text!==b.title.text||a.desc.text!==b.desc.text)failures.push({width,error:'title/description text'});
  if(b.page>width)failures.push({width,error:'page overflow'});
  await Promise.all([ref.screenshot(`${out}/reference-${width}.png`),local.screenshot(`${out}/local-${width}.png`)]);
  const scroll=await Promise.all([ref.evaluate(`(()=>{const p=${rp}.firstElementChild;p.scrollTop=p.scrollHeight;return {top:p.scrollTop,height:p.scrollHeight,client:p.clientHeight}})()`),local.evaluate(`(()=>{const p=${lp};p.scrollTop=p.scrollHeight;return {top:p.scrollTop,height:p.scrollHeight,client:p.clientHeight}})()`)]);
  report[width].scroll=scroll;
  if(scroll.some(x=>x.top<=0)||Math.abs(scroll[0].top-scroll[1].top)>2)failures.push({width,error:'scroll'});
  await Promise.all([ref.evaluate(`${rp}.firstElementChild.scrollTop=0;true`),local.evaluate(`${lp}.scrollTop=0;true`)]);
 }
 for(const [referenceTheme,localTheme] of [['dark','ink'],['light','paper']]){
  await Promise.all([ref.resize(1440,1000),local.resize(1440,1000)]);
  for(let i=0;i<3&&await ref.evaluate(`document.documentElement.getAttribute('data-horosa-appearance')`)!==referenceTheme;i++){
   await ref.evaluate(`document.querySelector('[data-appearance-toggle="1"]').click();true`);await pause(400);
  }
  if(await ref.evaluate(`document.documentElement.getAttribute('data-horosa-appearance')`)!==referenceTheme)throw Error(`Reference could not switch to ${referenceTheme}`);
  if(await local.evaluate(`document.documentElement.getAttribute('data-theme')`)!==localTheme){
   await local.evaluate(`document.querySelector('[aria-label="切换昼夜外观"]').click();true`);
   await local.waitFor(`document.documentElement.getAttribute('data-theme')==='${localTheme}'`);
  }
  await pause(200);
  const [a,b]=await Promise.all([ref.evaluate(measure(true)),local.evaluate(measure(false))]);
  const [referenceRail,localRail]=await Promise.all([ref.evaluate(measureRail(true)),local.evaluate(measureRail(false))]);
  report[`theme-${referenceTheme}`]={reference:a,local:b,referenceRail,localRail};compareStyles(a,b,referenceTheme);
  await Promise.all([ref.screenshot(`${out}/reference-${referenceTheme}.png`),local.screenshot(`${out}/local-${referenceTheme}.png`)]);
 }
}finally{await writeFile(`${out}/report.json`,JSON.stringify({report,snapshots,failures},null,2));await Promise.all([ref.close(),local.close()]);}
console.log(JSON.stringify({widths:Object.keys(report),failures}));if(failures.length)process.exitCode=1;
