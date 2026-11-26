// Compare the installed 3.13 primary-direction table with the native page.
// Reference services: 8000/18899/19994. Local: poles_audit on 28765 and
// Vite on 5202 with HOROSA_API_TARGET=http://127.0.0.1:28765.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const out=process.env.HOROSA_PRIMARY_PAGINATION_OUT||'G:/CodexTemp/horosa-progressions-verify/primary-pagination-v313';await mkdir(out,{recursive:true});
const web=process.env.HOROSA_PRIMARY_WEB||'http://127.0.0.1:5258',reference=process.env.HOROSA_REFERENCE_WEB||'http://127.0.0.1:8003';
const profile={id:'primary-table-v313',name:'主限表对照',gender:'male',date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
const ref=await new BrowserSession().open(),local=await new BrowserSession().open();
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const sourceSnapshot=`(()=>{const p=document.querySelector('.horosa-primary-direction-table .ant-pagination');return {
 total:p.querySelector('.ant-pagination-total-text')?.innerText,
 current:Number(p.querySelector('.ant-pagination-item-active')?.innerText),
 size:Number(p.querySelector('.ant-select-selection-item')?.title?.match(/\\d+/)?.[0]),
 items:[...p.children].filter(e=>e.matches('.ant-pagination-item,.ant-pagination-jump-prev,.ant-pagination-jump-next')).map(e=>e.classList.contains('ant-pagination-jump-prev')?'prev5':e.classList.contains('ant-pagination-jump-next')?'next5':Number(e.innerText)),
 dates:[...document.querySelectorAll('.horosa-primary-direction-table tbody tr[data-row-key]')].map(e=>e.cells[5]?.innerText)
 }})()`;
const localSnapshot=`(()=>{const p=document.querySelector('.horosa-pd-pagination-bar');return {
 total:p.querySelector('.total-counter')?.innerText,
 current:Number(p.querySelector('.page-num-btn.active')?.innerText),
 size:Number(p.querySelector('[aria-label="每页显示条数"]')?.getAttribute('data-value')),
 items:[...p.querySelectorAll('.desktop-page-numbers button')].map(e=>e.getAttribute('aria-label')==='向前5页'?'prev5':e.getAttribute('aria-label')==='向后5页'?'next5':Number(e.innerText)),
 dates:[...document.querySelectorAll('.horosa-pd-pixel-table tbody tr')].filter(e=>e.cells.length>5).map(e=>e.cells[5]?.innerText)
 }})()`;
const snapshots=[];
async function compare(stage){
 await pause(300);
 const source=await ref.evaluate(sourceSnapshot),actual=await local.evaluate(localSnapshot);
 snapshots.push({stage,source,actual});
 console.log(JSON.stringify({stage,source:{...source,dates:source.dates.length},actual:{...actual,dates:actual.dates.length}}));
 if(JSON.stringify(source)!==JSON.stringify(actual))throw Error(`${stage}: 分页项目或当前页日期不一致`);
}
async function page(number){
 await ref.evaluate(`document.querySelector('.ant-pagination-item-${number}').click();true`);
 await local.evaluate(`document.querySelector('[aria-label="第${number}页"]').click();true`);
}
async function jump(back){
 await ref.evaluate(`document.querySelector('.ant-pagination-jump-${back?'prev':'next'}').click();true`);
 await local.evaluate(`document.querySelector('[aria-label="向${back?'前':'后'}5页"]').click();true`);
}
async function size(value){
 await ref.evaluate(`document.querySelector('.horosa-primary-direction-table .ant-pagination .ant-select-selector').dispatchEvent(new MouseEvent('mousedown',{bubbles:true}));true`);
 await ref.waitFor(`[...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].some(e=>e.innerText.trim()==='${value} 条/页')`);
 await ref.evaluate(`([...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(e=>e.innerText.trim()==='${value} 条/页')).click();true`);
 await local.evaluate(`document.querySelector('[aria-label="每页显示条数"]').click();true`);
 await local.waitFor(`!!document.querySelector('[role="option"][data-value="${value}"]')`);
 await local.evaluate(`(()=>{const e=document.querySelector('[role="option"][data-value="${value}"]');e.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerType:'mouse'}));e.click();return true})()`);
 await local.waitFor(`document.querySelector('[aria-label="每页显示条数"]').getAttribute('data-value')==='${value}'`);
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
 await ref.waitFor(`document.querySelectorAll('.horosa-primary-direction-table tbody tr[data-row-key]').length>0`,{timeout:120000});
 await local.navigate(`${web}/#chart/direction`);
 await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:90000});
 await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(x=>x.textContent.trim()==='主限法')).click();true`);
 await local.waitFor(`!!document.querySelector('[data-event-lane] title')`,{timeout:120000});
 await compare('50条第一页');await page(14);await compare('50条末页');
 await jump(true);await compare('向前五页');await jump(false);await compare('向后五页');
 await size(100);await compare('末页改100条并收敛');
 await size(20);await compare('改20条保留第7页');await page(34);await compare('20条末页');
 await size(200);await compare('末页改200条并收敛');await page(2);await compare('200条第二页');
 await size(50);await compare('改50条保留第二页');
 await jump(false);await page(9);await compare('中间页');
 for(const width of [320,390,768,1000]){
  await local.resize(width,900);await pause(250);
  const layout=await local.evaluate(`(()=>{const p=document.querySelector('.horosa-pd-pagination-bar'),r=p.getBoundingClientRect(),children=[...p.children].map(e=>{const b=e.getBoundingClientRect();return {left:b.left,right:b.right}});return {viewport:innerWidth,documentWidth:document.documentElement.scrollWidth,left:r.left,right:r.right,children,indicator:p.querySelector('.mobile-page-indicator').innerText}})()`);
  console.log(JSON.stringify({layout}));
  if(layout.documentWidth>width||layout.left<0||layout.right>width||layout.children.some(e=>e.left<layout.left-1||e.right>layout.right+1))throw Error(`${width}px 分页栏溢出`);
  if(width<768){
   await local.evaluate(`document.querySelector('.horosa-pd-pagination-bar [aria-label="下一页"]').click();true`);
   await local.waitFor(`document.querySelector('.mobile-page-indicator').innerText==='10 / 14'`);
   await local.evaluate(`document.querySelector('.horosa-pd-pagination-bar [aria-label="上一页"]').click();true`);
   await local.waitFor(`document.querySelector('.mobile-page-indicator').innerText==='9 / 14'`);
  }
  await local.screenshot(`${out}/width-${width}.png`);
 }
 await local.resize(1440,1000);
 // Filter while on a later page; both tables must reset to the first match.
 await ref.evaluate(`([...document.querySelectorAll('.horosa-primary-direction-table thead th')].find(e=>e.innerText.includes('日期')).querySelector('.ant-table-filter-trigger')).click();true`);
 await ref.waitFor(`!!document.querySelector('input[placeholder="输入年份"]')`);
 await local.evaluate(`document.querySelector('[aria-label="日期筛选"]').click();true`);
 await local.waitFor(`!!document.querySelector('[role="dialog"][aria-label="日期筛选"]')`);
 for(const browser of [ref,local])await browser.evaluate(`(()=>{const e=document.querySelector('input[placeholder="输入年份"]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,'2000');e.dispatchEvent(new Event('input',{bubbles:true}));return true})()`);
 await ref.evaluate(`([...document.querySelector('input[placeholder="输入年份"]').closest('.ant-dropdown').querySelectorAll('button')].find(e=>e.innerText.replace(/\\s/g,'')==='搜索')).click();true`);
 await local.evaluate(`([...document.querySelectorAll('[role="dialog"][aria-label="日期筛选"] button')].find(e=>e.innerText==='搜索')).click();true`);
 await compare('筛选返回第一页');
 await local.resize(320,900);await pause(300);
 const mobile=await local.evaluate(`(()=>{const p=document.querySelector('.horosa-pd-pagination-bar'),r=p.getBoundingClientRect();return {viewport:innerWidth,documentWidth:document.documentElement.scrollWidth,left:r.left,right:r.right,indicator:p.querySelector('.mobile-page-indicator').innerText,selector:p.querySelector('[aria-label="每页显示条数"]').getBoundingClientRect().right}})()`);
 console.log(JSON.stringify({mobile}));
 if(mobile.documentWidth>mobile.viewport||mobile.left<0||mobile.right>mobile.viewport||mobile.selector>mobile.viewport||mobile.indicator!=='1 / 1')throw Error('手机分页栏溢出或页码错误');
 await local.screenshot(`${out}/mobile-320.png`);
}finally{
 await writeFile(`${out}/report.json`,JSON.stringify(snapshots,null,2));
 await Promise.all([ref.close(),local.close()]);
}
