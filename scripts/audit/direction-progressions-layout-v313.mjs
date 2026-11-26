// Compare progression desktop geometry and both themes against the installed reference.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const out=process.env.HOROSA_PROGRESSION_LAYOUT_OUT||'.artifacts/direction-progressions-v313/layout';
const web=process.env.HOROSA_PROGRESSION_WEB||'http://127.0.0.1:5245',refWeb=process.env.HOROSA_REFERENCE_WEB||'http://127.0.0.1:8003';
const profile={id:'progressions-layout-v313',name:'推运布局',gender:'male',date:'1990-05-18',time:'10:00:00',zone:'+08:00',latitude:30.25,longitude:120.16666666666667,createdAt:1,updatedAt:1};
const ref=await new BrowserSession().open(),local=await new BrowserSession().open();
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const rp=`document.querySelector('[id$="-panel-progressions"]')`,lp=`document.querySelector('[aria-label="次限推运面板"]')`;
const fixed=`(()=>{const R=Date,now=1793404800000;function D(...a){if(!new.target)return new R(now).toString();return a.length?new R(...a):new R(now)}D.prototype=R.prototype;Object.setPrototypeOf(D,R);D.now=()=>now;window.Date=D})();`;
const measure=isRef=>`(()=>{
 const p=${isRef?rp:lp},tables=[...p.querySelectorAll('table')].filter(e=>e.getClientRects().length),wheel=${isRef?`p.querySelector('.ant-tabs-tabpane-active .ant-col-17 svg')`:`p.querySelector('[aria-label^="推运双盘"]')`};
 const toolbar=p.querySelector('input[type=date]')?.parentElement.parentElement,nav=${isRef?`p.querySelector('.ant-tabs-nav')`:`p.querySelector('[role=tablist]')`},side=${isRef?`p.querySelector('.ant-tabs-tabpane-active .ant-col-7')`:`p.querySelector('.progression-side')`};
 const info=e=>{if(!e)return null;const r=e.getBoundingClientRect(),s=getComputedStyle(e);return{text:e.textContent.trim(),box:{x:r.x,y:r.y,w:r.width,h:r.height},style:{font:s.fontSize,line:s.lineHeight,weight:s.fontWeight,color:s.color,background:s.backgroundColor,border:s.borderTopColor,padding:s.padding,margin:s.margin}}};
 return {toolbar:info(toolbar),nav:info(nav),wheel:info(wheel),side:info(side),page:document.documentElement.scrollWidth,
  tables:tables.map(t=>({table:info(t),card:info(t.parentElement.parentElement),heads:[...t.querySelectorAll('th')].map(info),rows:[...t.querySelectorAll('tbody tr')].map(r=>({row:info(r),cells:[...r.children].map(info)}))}))};
})()`;
const near=(a,b,n=2)=>!!a&&!!b&&['x','y','w','h'].every(k=>Math.abs(a[k]-b[k])<=n);
const report={},failures=[];await mkdir(out,{recursive:true});
function compare(a,b,label){
 const bad=(what,extra={})=>failures.push({case:label,error:what,...extra});
 for(const k of ['toolbar','nav','wheel','side'])if(!near(a[k]?.box,b[k]?.box))bad(k,{reference:a[k]?.box,local:b[k]?.box});
 for(const k of ['toolbar'])for(const f of ['font','line','weight','color','background','border'])if(a[k]?.style[f]!==b[k]?.style[f])bad(`${k}.${f}`,{reference:a[k]?.style[f],local:b[k]?.style[f]});
 if(a.tables.length!==2||b.tables.length!==2)bad('table count');else a.tables.forEach((t,i)=>{
  const u=b.tables[i];if(!near(t.table.box,u.table.box)||!near(t.card.box,u.card.box))bad(`table ${i} geometry`);
  for(const f of ['font','line','weight','color','background','border'])if(t.card.style[f]!==u.card.style[f])bad(`card ${i}.${f}`);
  if(t.heads.length!==u.heads.length||t.heads.some((v,j)=>v.text!==u.heads[j]?.text||!near(v.box,u.heads[j]?.box)))bad(`table ${i} headers`);
  if(t.rows.length!==u.rows.length||t.rows.some((v,j)=>!near(v.row.box,u.rows[j]?.row.box)||v.cells.some((c,k)=>c.text!==u.rows[j]?.cells[k]?.text||!near(c.box,u.rows[j]?.cells[k]?.box))))bad(`table ${i} rows`);
 });
}
try{
 const build=await(await fetch(`${refWeb}/build-info.json`)).json();if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference build');
 await Promise.all([ref,local].map(p=>p.send('Page.addScriptToEvaluateOnNewDocument',{source:fixed})));
 await local.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)})}`});
 await ref.navigate(`${refWeb}/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899`);await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:120000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-05-18 10:00:00',ad:1,zone:'+08:00',lat:'30n15',lon:'120e10',gpsLat:30.25,gpsLon:120.16666666666667,gender:1,hsys:1,zodiacal:0,name:'推运布局'}});true`);
 await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-05-18 10:00:00'`,{timeout:120000});await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);
 await ref.waitFor(`!!document.querySelector('[data-node-key="progressions"] [role=tab]')`);await ref.evaluate(`document.querySelector('[data-node-key="progressions"] [role=tab]').click();true`);
 await local.navigate(`${web}/#chart/direction`);await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});await local.evaluate(`([...document.querySelectorAll('.sidebar-tab-item')].find(e=>e.textContent.trim()==='推运')).click();true`);
 await Promise.all([ref.waitFor(`!!${rp}?.querySelector('.ant-tabs-tabpane-active .ant-col-17 svg')&&!!${rp}.querySelector('tbody tr')`,{timeout:180000}),local.waitFor(`!!${lp}?.querySelector('[aria-label^="推运双盘"] [data-chart="推运"][data-body="Sun"]')`,{timeout:180000})]);
 for(const width of [1024,1200,1440,1600,1920]){
  await Promise.all([ref.resize(width,1000),local.resize(width,1000)]);await pause(500);
  const [a,b]=await Promise.all([ref.evaluate(measure(true)),local.evaluate(measure(false))]);report[width]={reference:a,local:b};compare(a,b,String(width));if(b.page>width+1)failures.push({case:width,error:'page overflow'});
  await Promise.all([ref.screenshot(`${out}/reference-${width}.png`),local.screenshot(`${out}/local-${width}.png`)]);
 }
 for(const [rTheme,lTheme] of [['dark','ink'],['light','paper']]){
  await Promise.all([ref.resize(1440,1000),local.resize(1440,1000)]);
  for(let i=0;i<3&&await ref.evaluate(`document.documentElement.getAttribute('data-horosa-appearance')`)!==rTheme;i++){await ref.evaluate(`document.querySelector('[data-appearance-toggle="1"]').click();true`);await pause(400);}
  if(await ref.evaluate(`document.documentElement.getAttribute('data-horosa-appearance')`)!==rTheme)throw Error(`Cannot select ${rTheme}`);
  if(await local.evaluate(`document.documentElement.getAttribute('data-theme')`)!==lTheme){await local.evaluate(`document.querySelector('[aria-label="切换昼夜外观"]').click();true`);await local.waitFor(`document.documentElement.getAttribute('data-theme')==='${lTheme}'`);}
  await pause(500);const [a,b]=await Promise.all([ref.evaluate(measure(true)),local.evaluate(measure(false))]);report[`theme-${rTheme}`]={reference:a,local:b};compare(a,b,`theme-${rTheme}`);
  await Promise.all([ref.screenshot(`${out}/reference-${rTheme}.png`),local.screenshot(`${out}/local-${rTheme}.png`)]);
 }
}finally{await writeFile(`${out}/report.json`,JSON.stringify({report,failures},null,2));await Promise.all([ref.close(),local.close()]);}
console.log(JSON.stringify({cases:Object.keys(report),failures}));if(failures.length)process.exitCode=1;
