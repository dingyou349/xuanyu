// Compare the installed 3.13 primary-direction table with the native page.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const out=process.env.HOROSA_PRIMARY_TABLE_OUT||'G:/CodexTemp/horosa-progressions-verify/primary-table-v313';await mkdir(out,{recursive:true});
const web=process.env.HOROSA_PRIMARY_WEB||'http://127.0.0.1:5258',reference=process.env.HOROSA_REFERENCE_WEB||'http://127.0.0.1:8003';
const profile={id:'primary-table-v313',name:'主限表对照',gender:'male',date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
const ref=await new BrowserSession().open(),local=await new BrowserSession().open();
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const instance=`(()=>{const e=document.querySelector('.horosa-primary-direction-toolbar');const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){if(f.stateNode?.getSelectedPdFramework)return f.stateNode}return null})()`;
const sourceSnapshot=`(()=>({total:document.querySelector('.ant-pagination-total-text')?.innerText||'共 0 条',dates:[...document.querySelectorAll('.horosa-primary-direction-table tbody tr[data-row-key]')].map(e=>e.cells[5]?.innerText)}))()`;
const localSnapshot=`(()=>({total:document.querySelector('.horosa-pd-pagination-bar .total-counter')?.innerText,dates:[...document.querySelectorAll('.horosa-pd-pixel-table tbody tr')].filter(e=>e.cells.length>5).map(e=>e.cells[5]?.innerText)}))()`;
const snapshots=[];
async function compare(stage){
 await pause(250);
 const source=await ref.evaluate(sourceSnapshot),actual=await local.evaluate(localSnapshot);
 const result={stage,source,actual};snapshots.push(result);console.log(JSON.stringify(result));
 if(source.total!==actual.total||JSON.stringify(source.dates)!==JSON.stringify(actual.dates))throw Error(`${stage}: 表格总数或当页日期不一致`);
}
async function sourceOpen(name){
 await ref.evaluate(`([...document.querySelectorAll('.horosa-primary-direction-table thead th')].find(e=>e.innerText.includes(${JSON.stringify(name)})).querySelector('.ant-table-filter-trigger')).click();true`);
 await ref.waitFor(`!!document.querySelector('.ant-dropdown:not(.ant-dropdown-hidden) .ant-table-filter-dropdown')`);
}
async function localOpen(name){
 await local.evaluate(`document.querySelector(${JSON.stringify(`[aria-label="${name}筛选"]`)}).click();true`);
 await local.waitFor(`!!document.querySelector(${JSON.stringify(`[role="dialog"][aria-label="${name}筛选"]`)})`);
}
async function applyStars(name,values,labels){
 await sourceOpen(name);await localOpen(name);
 await ref.evaluate(`(()=>{const d=document.querySelector('.ant-dropdown:not(.ant-dropdown-hidden) .ant-table-filter-dropdown');for(const v of ${JSON.stringify(values)})d.querySelector('li[data-menu-id$="-'+v+'"]').click();[...d.querySelectorAll('button')].find(e=>e.innerText.replace(/\\s/g,'')==='确定').click();return true})()`);
 await local.evaluate(`(()=>{const d=document.querySelector(${JSON.stringify(`[role="dialog"][aria-label="${name}筛选"]`)});for(const text of ${JSON.stringify(labels)})[...d.querySelectorAll('label')].find(e=>e.innerText.trim()===text).querySelector('input').click();[...d.querySelectorAll('button')].find(e=>e.innerText==='确定').click();return true})()`);
}
async function dateAction(value){
 await sourceOpen('日期');await localOpen('日期');
 if(value===null){
  await ref.evaluate(`([...document.querySelector('input[placeholder="输入年份"]').closest('.ant-dropdown').querySelectorAll('button')].find(e=>e.innerText.replace(/\\s/g,'')==='重置')).click();true`);
  await local.evaluate(`document.querySelector('[role="dialog"][aria-label="日期筛选"] .pd-column-filter-actions button').click();true`);
 }else{
  for(const browser of [ref,local])await browser.evaluate(`(()=>{const e=document.querySelector('input[placeholder="输入年份"]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,${JSON.stringify(value)});e.dispatchEvent(new Event('input',{bubbles:true}));return true})()`);
  await ref.evaluate(`([...document.querySelector('input[placeholder="输入年份"]').closest('.ant-dropdown').querySelectorAll('button')].find(e=>e.innerText.replace(/\\s/g,'')==='搜索')).click();true`);
  await local.evaluate(`([...document.querySelectorAll('[role="dialog"][aria-label="日期筛选"] button')].find(e=>e.innerText==='搜索')).click();true`);
 }
}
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
 await ref.waitFor(`!!(${instance})&&document.querySelectorAll('.horosa-primary-direction-table tbody tr[data-row-key]').length>0`,{timeout:120000});
 await local.navigate(`${web}/#chart/direction`);
 await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:90000});
 await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(x=>x.textContent.trim()==='主限法')).click();true`);
 await local.waitFor(`!!document.querySelector('[data-event-lane] title')`,{timeout:120000});
 await compare('未筛选');
 await applyStars('迫星',['Saturn','ASP:60'],['♄','✶ 六合 60°']);await compare('迫星土星或六合');
 await applyStars('应星',['Sun'],['☉']);await compare('叠加应星太阳');
 await dateAction('2002');await compare('叠加年份2002');
 await dateAction(null);await compare('重置年份草稿');
 await ref.evaluate(`([...document.querySelector('input[placeholder="输入年份"]').closest('.ant-dropdown').querySelectorAll('button')].find(e=>e.innerText.replace(/\\s/g,'')==='搜索')).click();true`);
 await local.evaluate(`([...document.querySelectorAll('[role="dialog"][aria-label="日期筛选"] button')].find(e=>e.innerText==='搜索')).click();true`);
 await compare('提交重置后的年份');
 await dateAction('2000');await compare('无匹配年份');
 await dateAction(null);
 await ref.evaluate(`([...document.querySelector('input[placeholder="输入年份"]').closest('.ant-dropdown').querySelectorAll('button')].find(e=>e.innerText.replace(/\\s/g,'')==='搜索')).click();true`);
 await local.evaluate(`([...document.querySelectorAll('[role="dialog"][aria-label="日期筛选"] button')].find(e=>e.innerText==='搜索')).click();true`);
 await compare('空结果后提交重置');
 await local.resize(320,900);
 await local.evaluate(`([...document.querySelectorAll('.mobile-view-toggle-bar button')].find(e=>e.innerText.includes('数据表'))).click();true`);
 await local.evaluate(`document.querySelector('[aria-label="迫星筛选"]').scrollIntoView({block:'center',inline:'center'});true`);
 await localOpen('迫星');await pause(200);
 const mobile=await local.evaluate(`(()=>{const d=document.querySelector('[role="dialog"][aria-label="迫星筛选"]'),r=d.getBoundingClientRect();return {viewport:innerWidth,height:innerHeight,documentWidth:document.documentElement.scrollWidth,left:r.left,right:r.right,top:r.top,bottom:r.bottom}})()`);
 console.log(JSON.stringify({mobile}));
 if(mobile.documentWidth>mobile.viewport||mobile.left<0||mobile.right>mobile.viewport||mobile.bottom>mobile.height)throw Error('手机筛选菜单溢出');
 await local.screenshot(`${out}/mobile-320.png`);
}finally{
 await writeFile(`${out}/report.json`,JSON.stringify(snapshots,null,2));
 await Promise.all([ref.close(),local.close()]);
}
