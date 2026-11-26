// Compare the four ephemeris views against the installed 3.13 desktop page.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const out=process.env.HOROSA_EPHEMERIS_OUT||'.artifacts/direction-ephemeris/layout-v313';
const web=process.env.HOROSA_EPHEMERIS_WEB||'http://127.0.0.1:5253';
const refWeb=process.env.HOROSA_REFERENCE_WEB||'http://127.0.0.1:8003';
const profile={id:'eph-layout-v313',name:'星历对照',gender:'male',date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
const ref=await new BrowserSession().open(),local=await new BrowserSession().open();
const rp=`document.querySelector('[id$="-panel-ephemeris"]')`,lp=`document.querySelector('[aria-label="星历"]')`;
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const state=`(()=>{const e=${rp}?.querySelector('input[type=checkbox]');const k=Object.keys(e||{}).find(x=>x.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const s=f.stateNode;if(s?.state?.startDate!==undefined&&s.state.includeTransits!==undefined)return s.state}return null})()`;
const set=`(e,v)=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,v);e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))}`;
const measure=isRef=>`(()=>{
 const p=${isRef?rp:lp},root=${isRef?`p.querySelector('.ant-spin-container > div')`:'p'};
 const pane=${isRef?`root.querySelector('.ant-tabs-content-holder .ant-tabs-tabpane-active')`:'root'};
 const box=e=>{const r=e.getBoundingClientRect();return{x:r.x,y:r.y,w:r.width,h:r.height}};
 const style=e=>{const s=getComputedStyle(e);return{font:s.fontSize,line:s.lineHeight,weight:s.fontWeight,padding:s.padding,color:s.color,background:s.backgroundColor,border:s.borderBottomColor}};
 const item=e=>({text:e.textContent.trim(),box:box(e),style:style(e)});
 const tables=[...pane.querySelectorAll('table')].filter(e=>e.getClientRects().length);
 const cards=tables.map(t=>${isRef?`t.closest('.horosa-small-table-scroll').closest('[style*="border-radius"]')`:`t.closest('.direction-ephemeris-card')`});
 return {toolbar:item(${isRef?'root.children[0]':`root.querySelector('.direction-ephemeris-toolbar')`}),
  nav:item(${isRef?`root.querySelector('.ant-tabs-nav')`:`root.querySelector('.direction-ephemeris-tabs')`}),
  tabs:[...${isRef?`root.querySelectorAll('.ant-tabs-nav [role=tab]')`:`root.querySelectorAll('.direction-ephemeris-tabs button span')`}].map(item),
  tables:tables.map((t,i)=>({box:box(t),card:box(cards[i]),title:(()=>{const h=cards[i].querySelector(${isRef?`'.horosa-info-card-title'`:`'h4'`});return h&&h.getClientRects().length?item(h):null})(),
   rows:[...t.querySelectorAll('tr')].map(r=>[...r.children].map(item))})),page:document.documentElement.scrollWidth};
})()`;
const near=(a,b,limit=2)=>a&&b&&['x','y','w','h'].every(k=>Math.abs(a[k]-b[k])<=limit);
const failures=[],report={};await mkdir(out,{recursive:true});
function compare(a,b,context){
 const fail=(error,details={})=>failures.push({...context,error,...details});
 for(const key of ['toolbar','nav'])if(!near(a[key]?.box,b[key]?.box))fail(key,{reference:a[key]?.box,local:b[key]?.box});
 if(a.tabs.length!==b.tabs.length||a.tabs.some((x,i)=>x.text!==b.tabs[i]?.text||!near(x.box,b.tabs[i]?.box)))fail('tabs');
 if(a.tables.length!==b.tables.length){fail('table count');return;}
 a.tables.forEach((t,i)=>{
  const other=b.tables[i];
  if(!near(t.box,other.box)||!near(t.card,other.card))fail(`table ${i} geometry`,{reference:t.box,local:other.box});
  if(Boolean(t.title)!==Boolean(other.title)||t.title&&(t.title.text!==other.title.text||!near(t.title.box,other.title.box)))fail(`table ${i} title`);
  if(t.rows.length!==other.rows.length){fail(`table ${i} row count`);return;}
  t.rows.forEach((row,j)=>{
  if(row.length!==other.rows[j]?.length||row.some((cell,k)=>cell.text!==other.rows[j][k]?.text||!near(cell.box,other.rows[j][k]?.box,4)))fail(`table ${i} row ${j}`);
  });
 });
 if(b.page>context.width)fail('page overflow');
}
try{
 const build=await(await fetch(`${refWeb}/build-info.json`)).json();if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference build');
 await local.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)})}`});
 await ref.navigate(`${refWeb}/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899`);await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:120000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-01-01 12:00:00',ad:1,zone:'+08:00',lat:'30n00',lon:'120e00',gpsLat:30,gpsLon:120,gender:1,hsys:1,zodiacal:0}});true`);await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-01-01 12:00:00'`,{timeout:120000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);await ref.waitFor(`!!document.querySelector('[data-node-key="ephemeris"] [role=tab]')`);await ref.evaluate(`document.querySelector('[data-node-key="ephemeris"] [role=tab]').click();true`);
 await local.navigate(`${web}/#chart/direction`);await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});await local.evaluate(`([...document.querySelectorAll('.sidebar-tab-item')].find(e=>e.textContent.trim()==='星历')).click();true`);
 await Promise.all([ref.waitFor(`!!${state}&&!${state}.loading`,{timeout:120000}),local.waitFor(`!!${lp}?.querySelector('[aria-label="星历开始日期"]')`,{timeout:120000})]);
 const start='2026-10-29',end='2026-11-08';
 await Promise.all([ref.evaluate(`(()=>{const s=${set};s(${rp}.querySelectorAll('input[type=date]')[0],${JSON.stringify(start)});s(${rp}.querySelectorAll('input[type=date]')[1],${JSON.stringify(end)});return true})()`),local.evaluate(`(()=>{const s=${set};s(${lp}.querySelector('[aria-label="星历开始日期"]'),${JSON.stringify(start)});s(${lp}.querySelector('[aria-label="星历结束日期"]'),${JSON.stringify(end)});return true})()`)]);
 await Promise.all([ref.waitFor(`${state}?.startDate===${JSON.stringify(start)}&&${state}?.endDate===${JSON.stringify(end)}&&!${state}.loading&&!!${rp}.querySelector('tbody tr')`,{timeout:120000}),local.waitFor(`!!${lp}?.querySelector('tbody tr')&&![...${lp}.querySelectorAll('[role=status]')].some(e=>e.textContent.includes('正在计算'))`,{timeout:120000})]);
 for(const [referenceTheme,localTheme] of [['dark','ink'],['light','paper']]){
  for(let i=0;i<3&&await ref.evaluate(`document.documentElement.getAttribute('data-horosa-appearance')`)!==referenceTheme;i++){await ref.evaluate(`document.querySelector('[data-appearance-toggle="1"]').click();true`);await pause(250);}
  if(await ref.evaluate(`document.documentElement.getAttribute('data-horosa-appearance')`)!==referenceTheme)throw Error('Reference theme unavailable');
  if(await local.evaluate(`document.documentElement.getAttribute('data-theme')`)!==localTheme){await local.evaluate(`document.querySelector('[aria-label="切换昼夜外观"]').click();true`);await local.waitFor(`document.documentElement.getAttribute('data-theme')==='${localTheme}'`);}
  for(const width of [1024,1200,1440,1600,1920]){
   await Promise.all([ref.resize(width,1000),local.resize(width,1000)]);await pause(200);
   for(const tab of ['事件','行运触发','每日位置','升落现象']){
    await Promise.all([ref.evaluate(`([...${rp}.querySelectorAll('.ant-tabs-nav [role=tab]')].find(e=>e.textContent.trim()===${JSON.stringify(tab)})).click();${rp}.querySelector('.ant-spin-container > div').scrollTop=0;true`),local.evaluate(`([...${lp}.querySelectorAll('.direction-ephemeris-tabs button')].find(e=>e.textContent.trim()===${JSON.stringify(tab)})).click();${lp}.scrollTop=0;true`)]);await pause(130);
    const [a,b]=await Promise.all([ref.evaluate(measure(true)),local.evaluate(measure(false))]);
    const key=`${referenceTheme}-${width}-${tab}`;report[key]={reference:a,local:b};compare(a,b,{theme:referenceTheme,width,tab});
    if(width===1440)await Promise.all([ref.screenshot(`${out}/reference-${key}.png`),local.screenshot(`${out}/local-${key}.png`)]);
    if(width===1440&&tab==='行运触发'){
     const targets=await Promise.all([ref.evaluate(`(()=>{const r=${rp}.querySelector('.ant-spin-container > div').getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+400}})()`),local.evaluate(`(()=>{const r=${lp}.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+400}})()`)]);
     await Promise.all([ref,local].map((p,i)=>p.send('Input.dispatchMouseEvent',{type:'mouseWheel',...targets[i],deltaX:0,deltaY:450})));await pause(250);
     const scroll=await Promise.all([ref.evaluate(`${rp}.querySelector('.ant-spin-container > div').scrollTop`),local.evaluate(`${lp}.scrollTop`)]);report[key].scroll=scroll;
     if(scroll.some(x=>x<100)||Math.abs(scroll[0]-scroll[1])>2)failures.push({theme:referenceTheme,width,tab,error:'wheel scroll',scroll});
    }
   }
  }
 }
}finally{await writeFile(`${out}/report.json`,JSON.stringify({report,failures},null,2));await Promise.all([ref.close(),local.close()]);}
console.log(JSON.stringify({cases:Object.keys(report).length,failures}));if(failures.length)process.exitCode=1;
