// Compare every rendered Pole cell and its event date with installed 3.13.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const out=process.env.HOROSA_PRIMARY_POLES_OUT||'G:/CodexTemp/horosa-progressions-verify/primary-poles-v313';await mkdir(out,{recursive:true});
const web=process.env.HOROSA_PRIMARY_WEB||'http://127.0.0.1:5263',reference=process.env.HOROSA_REFERENCE_WEB||'http://127.0.0.1:8003';
const profile={id:'primary-poles-v313',name:'主限极点对照',gender:'male',date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
const ref=await new BrowserSession().open(),local=await new BrowserSession().open();
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const snap=source=>`(()=>{const table=document.querySelector('${source?'.horosa-primary-direction-table':'.horosa-pd-pixel-table'}');
 const heads=[...table.querySelectorAll('thead th')].map(e=>e.innerText.trim());
 const d=heads.findIndex(x=>x.startsWith('日期(UTC)')),p=heads.findIndex(x=>x.startsWith('极点')),s=heads.findIndex(x=>x.startsWith('应星'));
 if(d<0||p<0||s<0)throw Error('缺少主限表列');
 return [...table.querySelectorAll('${source?'tbody tr[data-row-key]':'tbody tr'}')].filter(e=>e.cells.length>p).map(e=>({date:e.cells[d].innerText.trim(),pole:e.cells[p].innerText.trim(),sig:e.cells[s].innerText.trim()}));})()`;
const records=[];
try{
 const build=await(await fetch(reference+'/build-info.json')).json();if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference build');
 await local.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)})}`});
 await ref.navigate(`${reference}/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899`);
 await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:90000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-01-01 12:00:00',ad:1,zone:'+08:00',lat:'30n00',lon:'120e00',gpsLat:30,gpsLon:120,gender:1,hsys:1,zodiacal:0}});true`);
 await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-01-01 12:00:00'`,{timeout:90000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);
 await ref.waitFor(`!!document.querySelector('[data-node-key="primarydirect"] [role="tab"]')`);
 await ref.evaluate(`document.querySelector('[data-node-key="primarydirect"] [role="tab"]').click();true`);
 await ref.waitFor(`document.querySelectorAll('.horosa-primary-direction-table tbody tr[data-row-key]').length>0`,{timeout:120000});
 await local.navigate(`${web}/#chart/direction`);
 await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:90000});
 await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='主限法')).click();true`);
 await local.waitFor(`!!document.querySelector('[data-event-lane] title')`,{timeout:120000});
 await ref.evaluate(`([...document.querySelectorAll('.horosa-primary-direction-toolbar button')].find(e=>e.innerText.trim()==='列')).click();true`);
 await ref.waitFor(`[...document.querySelectorAll('.ant-popover:not(.ant-popover-hidden) label')].some(e=>e.innerText.includes('极点'))`);
 await ref.evaluate(`([...document.querySelectorAll('.ant-popover:not(.ant-popover-hidden) label')].find(e=>e.innerText.includes('极点'))).click();true`);
 await local.evaluate(`document.querySelector('.pd-column-trigger').click();true`);
 await local.waitFor(`!!document.querySelector('.pd-column-dialog')`);
 await local.evaluate(`([...document.querySelectorAll('.pd-column-dialog label')].find(e=>e.innerText.includes('极点'))).querySelector('input').click();true`);
 await Promise.all([ref.waitFor(`[...document.querySelectorAll('.horosa-primary-direction-table tbody tr[data-row-key]')].some(e=>e.lastElementChild?.innerText.includes('°'))`,{timeout:90000}),local.waitFor(`[...document.querySelectorAll('.horosa-pd-pixel-table tbody tr')].some(e=>e.lastElementChild?.innerText.includes('°'))`,{timeout:90000})]);
 await local.evaluate(`document.querySelector('.pd-column-trigger').click();true`);
 await ref.evaluate(`([...document.querySelectorAll('.horosa-primary-direction-toolbar button')].find(e=>e.innerText.trim()==='列')).click();true`);
 for(let page=1;page<=14;page++){
  await pause(150);
  const source=await ref.evaluate(snap(true)),actual=await local.evaluate(snap(false));
  const pairs=x=>x.map(({date,pole})=>({date,pole}));
  if(JSON.stringify(pairs(source))!==JSON.stringify(pairs(actual)))throw Error(`第 ${page} 页日期或极点不一致: ${JSON.stringify({source,actual})}`);
  records.push({page,source,actual});console.log(`page ${page}: ${source.length} rows`);
  if(page===1)await local.screenshot(`${out}/desktop.png`);
  if(page<14){
   await ref.evaluate(`document.querySelector('.horosa-primary-direction-table .ant-pagination-next').click();true`);
   await local.evaluate(`document.querySelector('.horosa-pd-pagination-bar [aria-label="下一页"]').click();true`);
  }
 }
 const count=records.reduce((n,r)=>n+r.source.length,0);if(count!==680)throw Error(`预期 680 条, 实际 ${count}`);
 await local.resize(320,900);await pause(300);
 const mobile=await local.evaluate(`(()=>({width:innerWidth,documentWidth:document.documentElement.scrollWidth,table:!!document.querySelector('.horosa-pd-pixel-table')}))()`);
 if(mobile.documentWidth>mobile.width||!mobile.table)throw Error(`手机主限表溢出: ${JSON.stringify(mobile)}`);
 await local.screenshot(`${out}/mobile-320.png`);
 console.log(JSON.stringify({rows:count,significators:[...new Set(records.flatMap(r=>r.source.map(x=>x.sig)))]}));
}finally{
 await writeFile(`${out}/report.json`,JSON.stringify(records,null,2));
 await Promise.all([ref.close(),local.close()]);
}
