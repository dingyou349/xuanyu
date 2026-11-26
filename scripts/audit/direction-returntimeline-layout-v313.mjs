// Compare 3.13 return-axis geometry and verify mobile controls and scrolling.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const out=process.env.HOROSA_TIMELINE_LAYOUT_OUT||'.artifacts/direction-returntimeline-v313-layout';
const web=process.env.HOROSA_TIMELINE_WEB||'http://127.0.0.1:5224';
const refWeb=process.env.HOROSA_REFERENCE_WEB||'http://127.0.0.1:8003';
const profile={id:'returntimeline-layout-v313',name:'回归轴布局对照',gender:'male',date:'1990-05-18',time:'10:00:00',zone:'+08:00',latitude:30.25,longitude:120.16666666666667,createdAt:1,updatedAt:1};
const ref=await new BrowserSession().open({width:1440,height:1000}),local=await new BrowserSession().open({width:1440,height:1000});
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const rp=`document.querySelector('[id$="-panel-returntimeline"]')`,lp=`document.querySelector('.direction-return-timeline')`;
const instance=`(()=>{const e=${rp}?.querySelector('.ant-spin-nested-loading');const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const s=f.stateNode;if(s?.shownResult&&s.ensureLoaded&&s.load)return s}return null})()`;
const measure=isRef=>`(()=>{
 const root=${isRef?`${rp}.querySelector('.ant-spin-container').firstElementChild`:lp};
 const toolbar=${isRef?'root.children[0]':`root.querySelector('.direction-return-toolbar')`};
 const card=${isRef?'root.children[1]':`root.querySelector('.direction-return-card')`};
 const title=${isRef?'card.firstElementChild':`card.querySelector('h3')`};
 const table=card.querySelector('table'),inputs=[...toolbar.querySelectorAll('input')],button=toolbar.querySelector('button');
 const box=e=>{const r=e.getBoundingClientRect(),b=root.getBoundingClientRect();return {x:r.x-b.x,y:r.y-b.y,w:r.width,h:r.height}};
 const style=e=>{const s=getComputedStyle(e);return {font:s.fontSize,weight:s.fontWeight,line:s.lineHeight,family:s.fontFamily,padding:s.padding,margin:s.margin,gap:s.gap,width:s.width,minWidth:s.minWidth,maxWidth:s.maxWidth,whiteSpace:s.whiteSpace,wordBreak:s.wordBreak,overflowWrap:s.overflowWrap,tableLayout:s.tableLayout}};
 return {root:box(root),toolbar:box(toolbar),inputs:inputs.map(box),button:box(button),card:box(card),title:box(title),table:box(table),header:[...table.querySelectorAll('thead th')].map(box),rows:[...table.querySelectorAll('tbody tr')].map(e=>({box:box(e),cells:[...e.children].map(box)})),styles:{root:style(root),toolbar:style(toolbar),card:style(card),title:style(title),table:style(table),header:style(table.querySelector('th')),year:style(table.querySelector('tbody tr').firstElementChild),cell:style(table.querySelector('tbody td'))},page:document.documentElement.scrollWidth};
})()`;
const report={},failures=[];await mkdir(out,{recursive:true});
function check(name,width,reference,actual){
 if(actual.page>width)failures.push({name,width,error:'page overflow'});
 for(const key of ['toolbar','button','card','title','table']){
  const a=reference[key],b=actual[key];if(['x','y','w','h'].some(k=>Math.abs(a[k]-b[k])>2))failures.push({name,width,key,reference:a,local:b});
 }
 if(reference.inputs.some((a,i)=>['x','y','w','h'].some(k=>Math.abs(a[k]-actual.inputs[i][k])>2)))failures.push({name,width,error:'input geometry',reference:reference.inputs,local:actual.inputs});
 if(reference.rows.length!==actual.rows.length)failures.push({name,width,error:'row count',reference:reference.rows.length,local:actual.rows.length});
 for(let i=0;i<Math.min(reference.rows.length,actual.rows.length);i++){
  const a=reference.rows[i],b=actual.rows[i];
  if(Math.abs(a.box.y-b.box.y)>2||Math.abs(a.box.h-b.box.h)>2||a.cells.some((c,j)=>Math.abs(c.x-b.cells[j].x)>7))failures.push({name,width,row:i+1,reference:a,local:b});
 }
}
try{
 const build=await(await fetch(`${refWeb}/build-info.json`)).json();if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference version');
 await local.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)})}`});
 await ref.navigate(`${refWeb}/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899`);await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:120000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-05-18 10:00:00',ad:1,zone:'+08:00',lat:'30n15',lon:'120e10',gpsLat:30.25,gpsLon:120.16666666666667,gender:1,hsys:1,zodiacal:0}});true`);await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-05-18 10:00:00'`,{timeout:120000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);await ref.waitFor(`!!document.querySelector('[data-node-key="returntimeline"] [role=tab]')`);await ref.evaluate(`document.querySelector('[data-node-key="returntimeline"] [role=tab]').click();true`);
 await local.navigate(`${web}/#chart/direction`);await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='回归轴')).click();true`);
 await Promise.all([ref.waitFor(`!!${instance}?.shownResult()?.rows?.length`,{timeout:180000}),local.waitFor(`!!${lp}?.querySelector('tbody tr')`,{timeout:180000})]);
 for(const width of [1024,1200,1440,1600,1920]){
  await Promise.all([ref.resize(width,1000),local.resize(width,1000)]);await pause(160);
  const [reference,actual]=await Promise.all([ref.evaluate(measure(true)),local.evaluate(measure(false))]);
  report[width]={reference,local:actual};await Promise.all([ref.screenshot(`${out}/reference-${width}.png`),local.screenshot(`${out}/local-${width}.png`)]);
  check('default',width,reference,actual);
 }
 if(process.env.HOROSA_TIMELINE_LAYOUT_LONG==='1'){
  const set=root=>`(()=>{const e=${root}.querySelectorAll('input[type=number]')[1];Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,'40');e.dispatchEvent(new Event('input',{bubbles:true}));return true})()`;
  await Promise.all([ref.evaluate(set(rp)),local.evaluate(set(lp))]);
  await Promise.all([ref.waitFor(`Number(${instance}.state.count)===40&&!${instance}.state.loading&&${instance}.shownResult()?.rows?.length===40`,{timeout:180000}),local.waitFor(`${lp}.getAttribute('aria-busy')==='false'&&${lp}.querySelectorAll('tbody tr').length===40`,{timeout:180000})]);
  for(const width of [1024,1920]){
   await Promise.all([ref.resize(width,1000),local.resize(width,1000)]);await pause(160);
   const [reference,actual]=await Promise.all([ref.evaluate(measure(true)),local.evaluate(measure(false))]);report[`long-${width}`]={reference,local:actual};check('long',width,reference,actual);
  }
  const roots=[`${rp}.querySelector('.ant-spin-container').firstElementChild`,lp];
  const points=await Promise.all([ref,local].map((p,i)=>p.evaluate(`(()=>{const r=${roots[i]}.getBoundingClientRect();return{x:r.x+Math.min(400,r.width/2),y:r.y+Math.min(500,r.height/2)}})()`)));
  await Promise.all([ref,local].map((p,i)=>p.send('Input.dispatchMouseEvent',{type:'mouseWheel',...points[i],deltaX:0,deltaY:500})));await pause(200);
  const scroll=await Promise.all([ref,local].map((p,i)=>p.evaluate(`${roots[i]}.scrollTop`)));report.scroll={reference:scroll[0],local:scroll[1]};if(scroll.some(v=>v<=0))failures.push({error:'wheel scroll',scroll});
 }
 for(const width of [320,360,390]){
  await local.resize(width,844);await pause(160);
  const controls=await local.evaluate(`(()=>{const root=${lp},box=e=>{const r=e.getBoundingClientRect();return {left:r.left,right:r.right,width:r.width,height:r.height}};return {page:document.documentElement.scrollWidth,controls:[...root.querySelectorAll('input,button')].map(box),table:box(root.querySelector('table')),container:box(root.querySelector('.desktop-table-container'))}})()`);
  report[`mobile-${width}`]=controls;await local.screenshot(`${out}/mobile-${width}.png`);
  if(controls.page>width||controls.controls.some(x=>x.left<0||x.right>width||x.height<44))failures.push({width,error:'mobile controls or page overflow',controls});
 }
}finally{await writeFile(`${out}/report.json`,JSON.stringify({report,failures},null,2));await Promise.all([ref.close(),local.close()]);}
console.log(JSON.stringify({widths:Object.keys(report),failures}));if(failures.length)process.exitCode=1;
