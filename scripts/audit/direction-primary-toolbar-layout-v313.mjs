import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const origin=process.env.HOROSA_PRIMARY_WEB||'http://127.0.0.1:5351',refUrl='http://127.0.0.1:8003';
const out=process.env.HOROSA_PRIMARY_OUT||'G:/CodexTemp/horosa-progressions-verify/primary-toolbar-layout-v313';await mkdir(out,{recursive:true});
const profile={id:'pd-toolbar-scan',name:'工具栏对照',gender:'male',date:'1990-01-01',time:'02:15:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
const ref=await new BrowserSession().open({width:1440,height:900}),local=await new BrowserSession().open({width:1440,height:900});
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const report=[];
try{
 const build=await(await fetch(refUrl+'/build-info.json')).json();
 if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference build');
 await ref.navigate(`${refUrl}/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899`);await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:120000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-01-01 02:15:00',ad:1,zone:'+08:00',lat:'30n00',lon:'120e00',gpsLat:30,gpsLon:120,gender:1,hsys:1,zodiacal:0}});true`);
 await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-01-01 02:15:00'`,{timeout:120000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);
 await ref.waitFor(`!!document.querySelector('[data-node-key="primarydirect"] [role=tab]')`);await ref.evaluate(`document.querySelector('[data-node-key="primarydirect"] [role=tab]').click();true`);
 await local.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(origin)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)})}`});
 await local.navigate(`${origin}/#chart/direction`);await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});
 await Promise.all([ref.waitFor(`!!document.querySelector('.horosa-primary-direction-toolbar')&&document.querySelectorAll('.horosa-primary-direction-table tbody tr').length>0`,{timeout:120000}),local.waitFor(`document.querySelector('.pd-calc-btn')?.innerText.includes('已同步')&&document.querySelector('.horosa-pd-pixel-table tbody tr')?.cells.length>5`,{timeout:120000})]);
 for(const [theme,localTheme] of [['dark','ink'],['light','paper']]){
  if(await ref.evaluate(`document.documentElement.getAttribute('data-horosa-appearance')`)!==theme){await ref.evaluate(`document.querySelector('[data-appearance-toggle="1"]').click();true`);await pause(600)}
  if(await local.evaluate(`document.documentElement.getAttribute('data-theme')`)!==localTheme){await local.evaluate(`document.querySelector('[aria-label="切换昼夜外观"]').click();true`);await pause(600)}
 for(const width of [1024,1200,1440,1920]){
  await Promise.all([ref.resize(width,1000),local.resize(width,1000)]);await pause(500);
  const inspect=sel=>`(()=>{const p=document.querySelector(${JSON.stringify(sel)}),rect=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height}},els=[...p.querySelectorAll('label,select,input,button,.ant-select')].filter(e=>e.getClientRects().length);return {rect:rect(p),text:p.innerText,controls:els.map(e=>({tag:e.tagName,aria:e.getAttribute('aria-label'),text:(e.innerText||e.getAttribute('title')||'').trim().slice(0,70),value:e.value,rect:rect(e)}))}})()`;
  const [a,b]=await Promise.all([ref.evaluate(inspect('.horosa-primary-direction-toolbar')),local.evaluate(inspect('.horosa-pd-toolbar'))]);
  const table=sel=>`(()=>{const p=document.querySelector(${JSON.stringify(sel)}),s=e=>{const r=e.getBoundingClientRect(),c=getComputedStyle(e);return {rect:{x:r.x,y:r.y,width:r.width,height:r.height},color:c.color,background:c.backgroundColor,border:c.borderColor,font:c.font,lineHeight:c.lineHeight,padding:c.padding}},q=[...p.querySelectorAll('tbody tr')].filter(x=>x.cells.length>5&&x.getBoundingClientRect().height>0);return {table:s(p),head:s(p.querySelector('thead th')),odd:s(q[0].cells[0]),even:s(q[1].cells[0]),rows:q.length}})()`;
  const [ta,tb]=await Promise.all([ref.evaluate(table('.horosa-primary-direction-table')),local.evaluate(table('.horosa-pd-pixel-table'))]);
  report.push({theme,width,reference:a,local:b,referenceTable:ta,localTable:tb});await ref.screenshot(`${out}/reference-${theme}-${width}.png`);await local.screenshot(`${out}/local-${theme}-${width}.png`);
 }
 }
}finally{await writeFile(`${out}/report.json`,JSON.stringify(report,null,2));await Promise.all([ref.close(),local.close()]);}
console.log(JSON.stringify(report.map(x=>({width:x.width,reference:x.reference.text,local:x.local.text}))));
